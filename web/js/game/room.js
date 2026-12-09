// 第一人稱殼：四關由 levels/ 各自負責建場與通關條件。
// 模擬與實機同一套判斷；模擬用 F／R／空白，實機走 EMG／EEG／眨眼事件。

import { writeSave } from "./save.js";
import { FLOW, LEVELS, roomTitle as titleOf } from "./levels/registry.js";
import * as bedroom from "./levels/01_bedroom/index.js";
import * as rhythm from "./levels/02_rhythm/index.js";
import * as desktop from "./levels/02_rhythm/desktop.js";
import * as chase from "./levels/03_chase/index.js";
import * as gate from "./levels/04_gate/index.js";
import { bindSignals, readSense } from "./shared/sense.js";
import {
  BAG_CLUES, BOOKS, CLUES, FATHER_NOTE, FATHER_NOTE_RED, HOMEWORK, HOUSE_RULES, MOTHER_DIARY, P1_STORY, PYTHON_MANUAL, SHARD_IDS,
  clueOf, hasAllShards, renderClueMedia,
} from "./shared/clues.js";
import { getVolume, setVolume, track } from "./shared/volume.js";
import { decorate } from "./shared/decor.js";
import { refreshKeys } from "./shared/keynav.js";
import {
  EYE, HALF, M, SPEED, WALL, aim, axis, clamp, hits, look,
} from "./shared/space.js";

export function roomTitle(id) {
  return titleOf(id);
}

// 開門錄音放在房間外面。走進走廊時房間會拆掉，錄音要繼續播到「爸爸」結束。
let doorClip = null;

// 一打開就自動收進背包的紙類（家規、作業紙、Python 手冊、爸爸的便條）。
// 其他東西要玩家自己按「收進背包」；不是實物的（貓眼的景象、螢幕裡的日記、牆上的畫）不會進背包。
const AUTO_BAG = new Set(["house_rules", "homework", "python_manual", "father_note"]);
// 湊到香爐上方時，紙類會差點燒起來
const PAPERS = new Set(["house_rules", "homework", "python_manual", "father_note", "mother_diary", "book_revival", "book_taboo", "father_diary"]);

export function mountRoom(root, save, { source, onLeave, onEnter }) {
  const roomId = normalize(save.roomId);
  const level = LEVELS[roomId] || LEVELS.bedroom;
  const spec = level.meta;
  const flags = {
    read: !!save.flags?.read,
    lit: !!save.flags?.lit,
    seen: !!save.flags?.seen,
    photo: !!save.flags?.photo,
    charm: !!save.flags?.charm,
    drawer: !!save.flags?.drawer,   // 抽屜已解開，綠符還沒收進背包
    stuck: !!save.flags?.stuck,
    door: !!save.flags?.door,
    lid: !!save.flags?.lid,       // 走廊螢幕的蓋子打開了
    rhythmFails: Number(save.flags?.rhythmFails || 0),   // 走廊節奏已經失敗幾次（3 次進壞結局）
    beat: !!save.flags?.beat,
    diary: !!save.flags?.diary,   // 看完螢幕裡的電子日記（走廊左邊放行）
    folderHits: { ...(save.flags?.folderHits || {}) },   // 螢幕桌面上每個錯的資料夾點過幾次（同一個 3 次進隱藏壞結局）
    holeTries: Number(save.flags?.holeTries || 0),       // 走廊牆上的破洞摸過幾次（第 3 次必定摸到全家福碎片）
    hid: !!save.flags?.hid,
    caughtCount: Number(save.flags?.caughtCount || 0),
    shade: !!save.flags?.shade,   // 客廳：第一次進門時站在中央的黑影已經散掉了
    tvSeen: !!save.flags?.tvSeen, // 客廳：電視亮過一次了（之後再也打不開）
    baked: !!save.flags?.baked,   // 客廳：三片全家福碎片拼好、在香爐上烤出了字（玄關的密碼 B 要用）
    holding: save.flags?.holding === "incense" ? "incense" : "",   // 手上拿著的東西（目前只有香）
    incenseLit: !!save.flags?.incenseLit,                          // 手上那炷香點著了
    planted: !!save.flags?.planted,                                // 拜完之後那炷香插進香爐了
    // 玄關：green 是電子鎖的綠燈（""／"A"／"B"）、gateFails 是密碼輸錯次數
    green: save.flags?.green || "",
    gateFails: Number(save.flags?.gateFails || 0),
  };
  const clues = new Set(Array.isArray(save.clues) ? save.clues : []);
  if (clues.delete("photo_shard_dad")) clues.add("photo_shard_1");
  // 背包只放拿得走的東西：貓眼看到的景象、螢幕裡的電子日記、牆上的畫不放（舊存檔裡有的也拿掉）。
  // 那張家規是爸媽硬塞進書包的，開局就在。
  for (const c of CLUES) if (c.carry === false) clues.delete(c.id);
  clues.add("house_rules");
  // 壞結局輪迴回到臥室時背包會保留線索：已經在背包裡的東西，房間裡對應的地方也要是「拿過了」，
  // 不然會出現背包裡有綠符、抽屜卻又鎖著，或全家福在口袋裡、黑布還蓋著的情況
  if (clues.has("green_charm")) { flags.drawer = true; flags.charm = true; }
  if (clues.has("family_photo")) flags.photo = true;
  if (clues.has("photo_whole")) flags.baked = true;   // 烤過的全家福還在背包裡：玄關的密碼 B 照樣認得
  let activeMedia = null;
  function stopMedia() {
    activeMedia?.stop?.();
    activeMedia = null;
  }
  // 收進背包。回傳 true 表示這次才放進去（本來沒有）。
  function collectClue(id) {
    const clue = clueOf(id);
    if (!clue || clue.carry === false || clues.has(id)) return false;
    clues.add(id);
    snapshot();
    return true;
  }

  const view = document.createElement("div");
  view.className = `fp room-${roomId}`;
  view.tabIndex = 0;
  const world = document.createElement("div");
  world.className = "world";
  const veil = document.createElement("div");
  veil.className = "veil";
  const flash = document.createElement("div");
  flash.className = "caught-flash";
  // 玄關收尾用的泛白層（其他房間的 --gate-flash 沒設過，opacity 就是 0，不影響）
  const glare = document.createElement("div");
  glare.className = "gate-glare";
  view.append(world, veil, flash, glare);
  const built = level.build(world);
  decorate(roomId, world);   // 古早家的佈景（純裝飾，不影響互動）

  const omen = document.createElement("p");
  omen.className = "omen";
  omen.textContent = "握緊拳頭，戰勝恐懼";
  const gazeDot = document.createElement("span");
  gazeDot.className = "gaze-dot";
  gazeDot.hidden = true;
  const prompt = document.createElement("p");
  prompt.className = "fp-prompt";
  const act = document.createElement("button");
  act.type = "button";
  act.className = "btn act";
  act.hidden = true;
  const sheet = document.createElement("section");
  sheet.className = "sheet";
  sheet.hidden = true;
  const cross = document.createElement("span");
  cross.className = "crosshair";
  const hud = document.createElement("div");
  hud.className = "fp-hud";
  const title = document.createElement("span");
  title.textContent = spec.title;
  const clock = document.createElement("span");
  clock.className = "clock";
  clock.textContent = spec.clock || "";
  const pocket = document.createElement("span");
  pocket.className = "pocket";
  if (roomId === "bedroom") {
    const time = document.createElement("b");
    time.textContent = save.loops > 0 ? `${save.loops}:02:05` : "02:05";
    const sub = document.createElement("small");
    const ghost = document.createElement("i");
    ghost.textContent = "M";
    sub.append(ghost, document.createTextNode("ON"));
    clock.append(time, sub);
    clock.hidden = true;
    const alarmTime = world.querySelector(".alarm-time");     // 床頭櫃上的鬧鐘跟畫面上方的時間一致（輪迴後會多一個次數）
    if (alarmTime) {
      alarmTime.textContent = time.textContent;
      alarmTime.classList.toggle("long", save.loops > 0);
    }
  }
  const gear = document.createElement("button");
  gear.type = "button";
  gear.className = "btn";
  gear.innerHTML = "設定<kbd>Esc</kbd>";   // 按鍵標在按鈕上：設定 Esc、背包 E
  // 背包獨立在設定旁邊：布背包的圖示加上目前收了幾樣線索，收到新東西時亮一下
  const bagBtn = document.createElement("button");
  bagBtn.type = "button";
  bagBtn.className = "btn hud-bag";
  bagBtn.setAttribute("aria-label", "背包");
  bagBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7V5.5a3 3 0 0 1 6 0V7"/><path d="M5.5 9.5A2.5 2.5 0 0 1 8 7h8a2.5 2.5 0 0 1 2.5 2.5V19a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2Z"/><path d="M8.5 13.5h7v4h-7z"/></svg><span>背包</span><kbd>E</kbd><b class="bag-count" hidden></b>`;
  const bagCount = bagBtn.querySelector(".bag-count");
  const hudRight = document.createElement("div");
  hudRight.className = "hud-right";
  hudRight.append(bagBtn, gear);
  hud.append(title, clock, pocket, hudRight);
  const panel = document.createElement("div");
  panel.className = "settings-panel";
  panel.hidden = true;
  const saveBtn = button("存檔");
  const resumeBtn = button("繼續");
  const leaveBtn = button("離開");
  const volRow = document.createElement("label");
  volRow.className = "settings-volume";
  volRow.append("音量");
  const volSlider = document.createElement("input");
  volSlider.type = "range";
  volSlider.min = "0";
  volSlider.max = "100";
  volSlider.value = String(Math.round(getVolume() * 100));
  const volNum = document.createElement("span");
  volNum.textContent = volSlider.value;
  volSlider.addEventListener("input", () => {
    setVolume(Number(volSlider.value) / 100);
    volNum.textContent = volSlider.value;
    nudgeBgm();
  });
  // 音量也要能用鍵盤調：滑桿兩邊各一顆「－」「＋」，用 C、D 選到再按 Q，一次 10
  const volStep = (d) => {
    volSlider.value = String(Math.max(0, Math.min(100, Number(volSlider.value) + d)));
    volSlider.dispatchEvent(new Event("input"));
  };
  const volDown = button("－");
  const volUp = button("＋");
  volDown.classList.add("vol-step");
  volUp.classList.add("vol-step");
  volDown.setAttribute("aria-label", "音量小一點");
  volUp.setAttribute("aria-label", "音量大一點");
  volDown.addEventListener("click", () => volStep(-10));
  volUp.addEventListener("click", () => volStep(10));
  volRow.append(volDown, volSlider, volUp, volNum);
  const panelNote = document.createElement("p");
  panelNote.className = "settings-note";
  panel.append(volRow, saveBtn, resumeBtn, leaveBtn, panelNote);
  const eegMeter = meter("腦波");
  const emgMeter = meter("握力");
  const sig = document.createElement("aside");
  sig.className = "sig";
  if (source?.sim?.eeg) eegMeter.name.textContent = "腦波 F/R";
  if (source?.sim?.emg) emgMeter.name.textContent = "握力 空白";
  const blinkTag = document.createElement("p");
  blinkTag.className = "sig-blink";
  blinkTag.textContent = "眨眼：待機";
  const sigHint = document.createElement("p");
  sigHint.className = "sig-hint";
  const hasSim = !!(source?.sim?.eeg || source?.sim?.emg);
  sigHint.textContent = hasSim
    ? "模擬：F 專注 · R 放鬆 · 空白 握力 · B 眨眼"
    : "實機：EEG／EMG／眨眼即時訊號";
  sig.append(eegMeter.row, emgMeter.row, blinkTag, sigHint);
  const task = document.createElement("div");
  task.className = "task";
  task.hidden = true;
  const taskFill = document.createElement("i");
  task.append(taskFill);

  // 鏡頭放在玩家眼睛的位置（第一人稱）。perspective 由垂直視角換算，視窗大小改變時重算；
  // 縮放只改變視角寬窄，鏡頭位置不動。
  const FOV_V = (60 * Math.PI) / 180;
  let persp = 600;
  let zoom = 1;
  const zoomBar = document.createElement("div");
  zoomBar.className = "zoom-bar";
  const zoomOutBtn = button("－");
  const zoomResetBtn = button("1.0×");
  const zoomInBtn = button("＋");
  zoomOutBtn.title = "縮小畫面 (-)";
  zoomResetBtn.title = "重設縮放 (0)";
  zoomInBtn.title = "放大畫面 (+)";
  zoomBar.append(zoomOutBtn, zoomResetBtn, zoomInBtn);
  function setZoom(next) {
    setZoomRaw(Math.round(next * 20) / 20);
  }
  function setZoomRaw(next) {
    zoom = clamp(next, 0.75, 2.5);
    persp = Math.round((window.innerHeight / 2 / Math.tan(FOV_V / 2)) * zoom);
    view.style.perspective = `${persp}px`;
    zoomResetBtn.textContent = `${zoom.toFixed(1)}×`;
  }
  function onResize() {
    setZoom(zoom);
    markLineEnds(prompt);   // 視窗變寬變窄時，換行的位置會變，句點要重新判斷
  }
  setZoom(1);
  zoomOutBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(zoom - 0.2); });
  zoomInBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(zoom + 0.2); });
  zoomResetBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(1); });

  // 畫面正中央的系統提示（例如破洞摸到什麼、媽媽說不要亂畫牆壁），幾秒後自己淡掉
  const toast = document.createElement("p");
  toast.className = "fp-toast";
  let toastTimer = null;
  function showToast(text, ms = 2800) {
    setPromptText(toast, text);   // 跟下方提示一樣只在句子之間換行、行尾不加句點
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), ms);
  }
  // 拿在手上的香：從畫面右下角伸進來，看不到手；點著時香頭發紅、冒一縷細煙；跪下時移到正中間
  const heldItem = document.createElement("div");
  heldItem.className = "held-incense";
  heldItem.hidden = true;
  heldItem.innerHTML = `<i class="stick"></i><svg class="held-smoke" viewBox="0 0 40 200" preserveAspectRatio="none" aria-hidden="true">
    <path class="wisp" d="M20 200c-5-20 7-36 1-56s6-30-1-50 5-32-1-48 3-26 1-46"/>
    <path class="wisp thin" d="M20 200c4-18-6-34 0-54s-5-28 2-48-4-30 1-46-2-28-1-52"/></svg>`;
  root.replaceChildren(view, heldItem, omen, gazeDot, cross, prompt, task, act, sheet, sig, hud, panel, zoomBar, toast);

  const pose = {
    x: save.x ?? spec.arrive.x,
    z: save.z ?? spec.arrive.z,
    yaw: save.yaw ?? spec.arrive.yaw,
    pitch: save.pitch ?? spec.arrive.pitch,
  };
  // 可以走動的範圍：預設是房間內緣；長條形的房間用 meta.hx／hz，關卡也可以用 walkBounds(flags, pose) 再收窄
  // （例如走廊兩端的鬼打牆，條件達成前走不過去；走廊盡頭的轉角則依現在的位置給不同的範圍）。
  const hx = spec.hx ?? HALF;
  const hz = spec.hz ?? HALF;
  function bounds() {
    const b = level.walkBounds?.(flags, pose) || {};
    return {
      minX: b.minX ?? -(hx - WALL),
      maxX: b.maxX ?? hx - WALL,
      minZ: b.minZ ?? -(hz - WALL),
      maxZ: b.maxZ ?? hz - WALL,
    };
  }
  const start = bounds();
  pose.x = clamp(pose.x, start.minX, start.maxX);
  pose.z = clamp(pose.z, start.minZ, start.maxZ);
  if (hits(pose.x, pose.z, spec.solids)) {
    pose.x = spec.arrive.x;
    pose.z = spec.arrive.z;
  }

  const mood = {
    threat: 0,
    calm: 0,
    peak: 0,
    blinks: 0,
    pray: 0,
    ink: flags.read ? 1 : 0,
    grip: 0,
    push: 0,
    see: 0,
    peek: false,
    dial: 0,
    dialHold: 0,
    dialLocked: false,
    rhythm: flags.beat ? "done" : "",
    // 走廊：剛從臥室的門走出來（站在出生點上）才有「身後的門砰一聲鎖上」；讀檔接著玩不會再響一次
    slam: roomId === "corridor" && !flags.beat && Math.hypot(pose.x - spec.arrive.x, pose.z - spec.arrive.z) < 0.05,
    caught: false,
    passed: flags.hid,
    shade: roomId === "parlor" && !flags.shade ? "show" : "",   // 客廳門口的黑影：show → gone
    kneel: "",                                                   // 客廳跪墊：scratch（沙沙聲）→ chase（黑影浮現）
    open: 0,          // 玄關：開門已經累積幾秒
    loud: false,      // 玄關：轉鎖時正在用力過頭
  };
  const DIAL_CONFIRM_S = 1.5;   // 連續握拳多久算確認（12/09 從 5 秒改成 1.5 秒）
  const sigState = { emg: false, p: null };
  const dropSig = bindSignals(source, sigState);
  let blinkFlashTimer = null;
  if (source?.on) {
    // 眨眼事件（實機與模擬共用）：
    //   1. 密碼鎖開啟時：需「用力眨眼」（hard=true）才切換位數，避免思考時輕眨誤切
    //   2. 客廳追擊時：一般眨眼就會讓怪物靠近一步，累積到上限就被殺
    dropSig.push(source.on("blink", (ev) => {
      blinkTag.classList.add("flash");
      clearTimeout(blinkFlashTimer);
      blinkFlashTimer = setTimeout(() => blinkTag.classList.remove("flash"), 360);
      if (menuOpen || overlayBusy) return;
      if (dialOpen()) {
        if (!source?.sim?.eeg && ev?.data?.hard === false) {
          updateDialStatus(`偵測到輕眨（用力眨眼才切換位數，目前第 ${ui.activeDigit + 1} 位）`);
          return;
        }
        ui.activeDigit = (ui.activeDigit + 1) % ui.digits.length;
        syncDialDom();
        tone(660, 0.06, "sine", 0.03);
        return;
      }
      if (roomId !== "parlor") return;
      if (mood.shade === "show") { vanishShade(); return; }
      if (mood.kneel !== "chase" || sheetKind || caught || flags.hid) return;
      if (chase.onBlink(mood).caught) killedByBlinks();
      else chase.paintMonster(built.monster, mood.threat, true);
    }));
  }

  const ui = { digits: [0, 0, 0], activeDigit: 0, flip: false, backOf: "", gateEntry: "", gateShake: false, gateOutside: "", gateHint: "", gateAsk: false };
  // 三位數密碼鎖（第一關床頭櫃抽屜、第二關走廊螢幕蓋子）共用：眨眼切位、短握 +1、連握 1.5 秒確認。
  function dialOpen() {
    if (sheetKind === "stand" || sheetKind === "drawer") return !flags.drawer && !flags.charm;
    if (sheetKind === "lid") return !flags.lid;
    return false;
  }
  let lastTarget = "";      // 這一幀準心對著的東西（點兩下茶壺、動作按鈕用）
  let teapotTap = 0;       // 上一次點茶壺的時間（點兩下才打開）
  let lampWasOff = false;   // 走廊頂燈上一幀是不是熄的（每熄一次喀一聲）
  const mirrorLook = { yaw: pose.yaw, pitch: pose.pitch };   // 上一幀的視線，用來判斷盯著鏡子時有沒有在轉頭
  let sheetKind = "";
  // 模擬器一開始預設是專注，玩家還沒按 F／R 之前不算專注或放鬆。
  let askedFocus = !source?.sim?.eeg;
  if (source?.sim?.eeg) source.setEeg("relax");
  const held = new Set();
  let running = true;
  let leaving = false;
  let caught = false;
  let last = performance.now();
  let announced = "";
  let menuOpen = false;
  let audio = null;
  let nextBeat = 0;
  let rhythmSession = null;
  let desktopSession = null;
  let overlayBusy = false;
  let bagShown = -1;   // 背包按鈕上目前顯示的數字（-1：剛進房間還沒畫過）
  let bagUse = "";      // 背包怎麼打開的："burner" 是從香爐那邊（點東西就是湊上去烤），其他都是 ""
  // 玄關收尾：門全開之後不直接切結局，先讓鏡頭自己慢慢往門外推、畫面一路泛白
  let outro = null;

  // 走廊的節奏遊戲不再一進來就自動開始：要玩家自己按「開始節奏」（之後改成點牆上的螢幕）。
  // 這一下點擊也讓瀏覽器允許播放音樂。剛踏進走廊時，身後的房門砰一聲自己鎖上。
  if (mood.slam) {
    setTimeout(() => { if (running) { tone(52, 0.45, "sine", 0.16); tone(110, 0.12, "triangle", 0.05); } }, 250);
  }
  // 剛走進玄關：門外本來就有很輕的啜泣聲。只是氣氛，不是關卡。
  if (roomId === "altar" && !flags.green) {
    setTimeout(() => {
      if (!running) return;
      sob();
      // 下方提示每一幀都會照 gate.line() 重寫，所以這句改用浮動提示，才不會一閃就被蓋掉
      if (!sheetKind) showToast(gate.ARRIVE_LINE, 4500);
    }, 700);
  }

  function snapshot(patch = {}) {
    return writeSave({
      player: save.player,
      roomId,
      x: pose.x,
      z: pose.z,
      yaw: pose.yaw,
      pitch: pose.pitch,
      flags: { ...flags },
      clues: [...clues],
      ...patch,
    });
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const frozen = !!outro || menuOpen || sheetKind || overlayBusy || (roomId === "bedroom" && !flags.lit) || !!mood.kneel || !!mood.tv;
    const up = frozen ? 0 : axis(held, "w", "arrowup", "s", "arrowdown");
    const side = frozen ? 0 : axis(held, "d", "arrowright", "a", "arrowleft");
    const sin = Math.sin(pose.yaw);
    const cos = Math.cos(pose.yaw);
    const lim = bounds();
    const wantX = pose.x + (sin * up + cos * side) * SPEED * dt;
    const wantZ = pose.z + (-cos * up + sin * side) * SPEED * dt;
    const nx = clamp(wantX, lim.minX, lim.maxX);
    const nz = clamp(wantZ, lim.minZ, lim.maxZ);
    // 頂到邊界時記一下，關卡可以據此顯示提示（走廊：黑暗擋住去路）
    mood.bump = nx !== wantX || nz !== wantZ ? 1.8 : Math.max(0, (mood.bump || 0) - dt);
    mood.bumpX = nx !== wantX ? 1.8 : Math.max(0, (mood.bumpX || 0) - dt);   // 只算東西向（走廊兩端的黑暗）
    mood.age = (mood.age || 0) + dt;   // 進這個房間多久了（剛進來時的提示用）
    // 走廊的鏡子：正對鏡子、身體沒在走、視線也沒在轉，累積 4 秒就浮現超音波照片（一離開或一動就重算）；
    // 照片消失後繼續盯著，再 4 秒又會浮現
    if (roomId === "corridor" && !frozen) {
      const still = !up && !side && Math.abs(pose.yaw - mirrorLook.yaw) < 0.003 && Math.abs(pose.pitch - mirrorLook.pitch) < 0.003;
      if (rhythm.facingMirror(pose, flags) && still) {
        mood.mirrorStill = (mood.mirrorStill || 0) + dt;
        if (mood.mirrorStill >= rhythm.MIRROR_STARE_S) revealMirror();
      } else {
        mood.mirrorStill = 0;
      }
      mirrorLook.yaw = pose.yaw;
      mirrorLook.pitch = pose.pitch;
    }
    if (!hits(nx, pose.z, spec.solids)) pose.x = nx;
    if (!hits(pose.x, nz, spec.solids)) pose.z = nz;
    // 客廳：黑影浮現時「抬頭一看」、打開電視時轉向電視並推近，視線與縮放都慢慢過去
    if (mood.pitchTo != null) {
      pose.pitch += (mood.pitchTo - pose.pitch) * Math.min(1, dt * 3.5);
      if (Math.abs(mood.pitchTo - pose.pitch) < 0.01) mood.pitchTo = null;
    }
    if (mood.yawTo != null) {
      const turn = Math.atan2(Math.sin(mood.yawTo - pose.yaw), Math.cos(mood.yawTo - pose.yaw));
      pose.yaw += turn * Math.min(1, dt * 3.5);
      if (Math.abs(turn) < 0.01) mood.yawTo = null;
    }
    if (mood.zoomTo != null) {
      const next = zoom + (mood.zoomTo - zoom) * Math.min(1, dt * 3);
      if (Math.abs(mood.zoomTo - next) < 0.01) { setZoom(mood.zoomTo); mood.zoomTo = null; } else setZoomRaw(next);
    }
    // 玄關收尾的鏡頭要穿過門口走到門外，所以放在走動與邊界夾限之後，直接覆寫 pose
    const outroDone = outro ? tickOutro(dt) : false;
    const eye = mood.kneel ? chase.KNEEL_EYE : EYE;   // 客廳跪在跪墊上時眼睛比較低
    world.style.transform = `translateZ(${persp}px) rotateX(${pose.pitch}rad) rotateY(${pose.yaw}rad) translate3d(${-pose.x * M}px, ${eye * M}px, ${-pose.z * M}px)`;
    if (outro) {
      gate.paintGate(view, flags.green, mood);
      if (outroDone) { const kind = outro.kind; outro = null; goEnding(kind); return; }
      requestAnimationFrame(frame);
      return;
    }

    const facing = look(pose);
    const gaze = aim(pose);
    const sense = readSense(source, askedFocus, menuOpen || overlayBusy, sigState);
    const { focusing, relaxing, gripping } = sense;
    const target = roomId === "bedroom" ? bedroom.target(pose, flags, gaze)
      : roomId === "corridor" ? rhythm.target(pose, flags)
        : roomId === "parlor" ? chase.target(pose, flags, mood, { eye, diaryTaken: clues.has("mother_diary") })
          : roomId === "altar" ? gate.target(pose, gaze) : "";
    lastTarget = target;
    let changed = false;

    if (roomId === "bedroom" && !sheetKind) {
      if (!flags.read) {
        mood.ink = clamp(mood.ink + (focusing ? dt / 3.2 : -dt / 5), 0, 1);
        if (mood.ink >= 1) {
          flags.read = true;
          changed = true;
          // 開局的專注用完就放下。貓眼要再盯一次，不能沿用剛才那次。
          if (source?.sim?.eeg) source.setEeg("relax");
        }
      } else if (!flags.lit) {
        mood.grip = gripping ? mood.grip + dt : 0;
        if (mood.grip >= 1) { flags.lit = true; changed = true; chime(); }
      } else if (flags.stuck && flags.seen && (target === "door" || target === "paper") && gripping) {
        mood.push = clamp(mood.push + dt / 1.25, 0, 1);
        if (mood.push >= 1 && !flags.door) { flags.door = true; changed = true; }
      } else if (!gripping) {
        mood.push = Math.max(0, mood.push - dt);
      }
    }

    // 貓眼：眼睛離開紅點，進度就退。盯到滿才看得到走廊。flags.seen 只記「至少看清楚過一次」，推門仍用它。
    if (sheetKind === "door" && !mood.peek) {
      if (focusing) {
        mood.see = clamp(mood.see + dt / 2.4, 0, 1);
        if (mood.see >= 1) {
          mood.peek = true;
          const first = !flags.seen;
          flags.seen = true;
          collectClue("peephole_p1");
          if (first) changed = true;
          scrape();
          renderDoor();
        }
      } else {
        mood.see = Math.max(0, mood.see - dt / 1.6);
      }
    }

    if (dialOpen()) {
      if (gripping) {
        if (!mood.dialLocked) {
          mood.dialHold += dt;
          mood.dial = Math.min(1, mood.dialHold / DIAL_CONFIRM_S);
          updateDialStatus(`用力中：${mood.dialHold.toFixed(1)} / ${DIAL_CONFIRM_S} 秒（放開＝數字 +1，握滿 ${DIAL_CONFIRM_S} 秒＝確認解鎖）`);
          if (mood.dialHold >= DIAL_CONFIRM_S) {
            mood.dialLocked = true;
            mood.dialHold = 0;
            mood.dial = 0;
            if (sheetKind === "lid") tryLid(); else tryLock();
          }
        }
      } else {
        if (!mood.dialLocked && mood.dialHold >= 0.03) {
          ui.digits[ui.activeDigit] = (ui.digits[ui.activeDigit] + 1) % 10;
          syncDialDom();
          tone(440, 0.05, "triangle", 0.025);
        }
        mood.dialHold = 0;
        mood.dial = 0;
        mood.dialLocked = false;
        updateDialStatus(`目前位置：第 ${ui.activeDigit + 1} 位（眨眼切位 · 短握 +1 · 連握 ${DIAL_CONFIRM_S} 秒解鎖）`);
      }
    } else {
      mood.dial = 0;
      mood.dialHold = 0;
      mood.dialLocked = false;
    }

    if (roomId === "parlor") {
      if (mood.kneel === "chase" && !flags.hid && !caught && !overlayBusy) {
        const result = chase.tick(mood, {
          dt,
          relaxing,
          frozen: menuOpen || sheetKind,
        });
        if (result.passed) {
          flags.hid = true;
          mood.kneel = "";
          pose.pitch = 0;   // 站起來，視線回到前方
          stopMonsterBgm();
          // 拜完把手上那炷香插進香爐（香就用掉了）
          if (flags.holding === "incense") {
            flags.holding = "";
            flags.incenseLit = false;
            flags.planted = true;
            clues.delete("incense");
            showToast(chase.TOUCH_TEXT.plant, 3600);
          }
          changed = true;
          chime();
        }
        if (mood.threat > 0.2 && now > nextBeat) {
          heartbeat(0.4 + mood.threat * 0.8);
          nextBeat = now + (mood.threat > 0.7 ? 420 : 780);
        }
      }
      chase.paintMonster(built.monster, mood.threat, mood.kneel === "chase" && !flags.hid);
    }

    // 玄關：綠燈亮了之後，看著門握拳就開始累積開門時間。
    // A、B 兩個結局都是同一套：握力夠大並維持幾秒就把門推開。
    if (roomId === "altar") {
      if (!leaving && !caught && !menuOpen && !sheetKind && !overlayBusy) {
        const turn = gate.tick(mood, { dt, gripping, spot: target, green: flags.green });
        if (turn.opened) startOutro(gate.endingKind(flags));
      }
      gate.paintGate(view, flags.green, mood);
    }

    paint(facing, focusing, relaxing, target, gripping, sense);
    heldItem.hidden = flags.holding !== "incense";
    heldItem.classList.toggle("lit", flags.incenseLit);
    heldItem.classList.toggle("praying", !!mood.kneel);
    heldItem.classList.toggle("moving", !!(up || side));
    if (changed) snapshot();
    if (!leaving && !caught && !menuOpen && !sheetKind && !overlayBusy) {
      // 南北的出口是牆正中間的門；東西的出口是走到那一端的盡頭（走廊）
      const throughDoor = Math.abs(pose.x) < 0.48;
      const edge = bounds();
      const atExit = {
        north: throughDoor && facing.north && pose.z < -hz + 1.05,
        south: throughDoor && facing.south && pose.z > hz - 1.05,
        west: gaze.west && pose.x < edge.minX + 0.4,
        east: gaze.east && pose.x > edge.maxX - 0.4,
        ...level.atExit?.(pose, flags),   // 關卡自己定的出口（走廊盡頭的轉角）
      };
      const exit = spec.exits.find((item) => atExit[item.dir] && !item.door);   // 有 door 的出口要按「開門」
      if (exit) {
        const allowed = level.canExit ? level.canExit(flags, exit.dir) : true;
        if (allowed) {
          leaving = true;
          if (exit.to === "ending") {
            goEnding(gate.endingKind(flags));
          } else {
            const next = exit.at || (LEVELS[exit.to] || LEVELS.bedroom).meta.arrive;
            onEnter(snapshot({ roomId: exit.to, ...next }));
          }
          return;
        }
      }
    }
    requestAnimationFrame(frame);
  }

  function paint(facing, focusing, relaxing, target, gripping, sense) {
    view.classList.toggle("focusing", focusing);
    view.classList.toggle("hunted", roomId === "parlor" && mood.threat > 0.2);
    view.classList.toggle("wake", roomId === "bedroom" && !flags.lit);
    view.classList.toggle("looking", !!sheetKind || overlayBusy);
    view.classList.toggle("lit", roomId === "bedroom" && flags.lit);
    view.classList.toggle("open", roomId === "bedroom" && flags.door);
    view.classList.toggle("took-pencil", clues.has("pencil"));
    view.classList.toggle("incense-planted", roomId === "parlor" && !!flags.planted);
    view.classList.toggle("drawer-open", roomId === "bedroom" && (flags.drawer || flags.charm));
    view.classList.toggle("cloth-lifted", roomId === "bedroom" && flags.photo);
    // 走廊：蓋子掀開；頂燈用閃法打出蓋子的密碼，熄的時候整條走廊跟著黑，每熄一下有很輕的喀聲
    view.classList.toggle("lid-open", roomId === "corridor" && flags.lid);
    view.classList.toggle("west-open", roomId === "corridor" && flags.diary);   // 看完日記：西邊散開、東邊出現鏡子
    const lampOff = roomId === "corridor" && rhythm.lampOff(mood.age || 0, flags);
    view.classList.toggle("lamp-off", lampOff);
    if (lampOff && !lampWasOff) tone(95, 0.05, "square", 0.025);
    lampWasOff = lampOff;
    omen.style.opacity = roomId === "bedroom" && !flags.lit ? String(mood.ink) : "0";
    gazeDot.hidden = !(roomId === "bedroom" && !flags.read && !menuOpen && !sheetKind);
    gazeDot.classList.toggle("hot", focusing);
    if (roomId === "bedroom") clock.hidden = !flags.lit;
    const heldItems = [];
    if (flags.photo) heldItems.push("全家福");
    if (flags.charm && !flags.stuck) heldItems.push("綠符");
    if (clues.has("pencil")) heldItems.push("鉛筆");
    // 只在臥室、走廊顯示（客廳之後東西都在背包裡，手上的香另外畫出來；這裡的「全家福」是臥室那張偽全家福，容易跟碎片搞混）
    pocket.textContent = roomId === "bedroom" || roomId === "corridor" ? heldItems.join(" · ") : "";
    // 背包按鈕上的數字；收到新東西時按鈕亮一下（剛進房間那一次不算）
    const owned = BAG_CLUES.reduce((n, c) => n + (clues.has(c.id) ? 1 : 0), 0);
    if (owned !== bagShown) {
      if (bagShown >= 0 && owned > bagShown) {
        bagBtn.classList.remove("new");
        void bagBtn.offsetWidth;
        bagBtn.classList.add("new");
      }
      bagShown = owned;
      bagCount.textContent = String(owned);
      bagCount.hidden = !owned;
    }
    const mark = view.querySelector(".door-mark.green");
    if (mark) mark.classList.toggle("on", flags.stuck);
    const northDoor = view.querySelector(".door.north");
    if (roomId === "bedroom" && northDoor) {
      const z = -hz * M + 14;
      northDoor.style.transform = flags.door
        ? `translate(-50%, -108%) translateX(130px) translateZ(${z}px)`
        : `translate(-50%, -108%) translateZ(${z}px)`;
    }

    let line = "";
    if (roomId === "bedroom") line = bedroom.line(flags, mood, target, focusing, source);
    else if (roomId === "corridor") line = rhythm.line(flags, mood, target, clues.has("pencil"));
    else if (roomId === "parlor") line = chase.line(flags, mood, target, relaxing, [...clues]);
    else line = gate.line(flags, mood, target);

    let actLabel = "";
    if (roomId === "bedroom") actLabel = bedroom.actLabel(flags, target);
    else if (roomId === "corridor") {
      if (target === "panel" && !flags.lid) actLabel = "查看螢幕的蓋子";
      else if (target === "panel" && !flags.beat) actLabel = "觸碰螢幕";
      else if (target === "panel") actLabel = "使用螢幕";
      else if (target === "hole") actLabel = "伸手進裂縫裡摸";
      else if (target === "wall" && clues.has("pencil")) actLabel = "用鉛筆在牆上畫";
    } else if (roomId === "parlor") {
      actLabel = mood.baking ? "" : chase.actLabel(flags, target, { has: (id) => clues.has(id) });
    } else if (roomId === "altar") {
      actLabel = gate.actLabel(flags, target);
    }
    act.hidden = !actLabel || !!sheetKind || overlayBusy || menuOpen;
    if (actLabel) act.textContent = actLabel;
    if (line !== announced) {
      announced = line;
      setPromptText(prompt, line);
    }
    const ring = sheet.querySelector(".eye");
    if (ring) ring.style.setProperty("--see", String(mood.see));
    paintSense(sense || readSense(source, askedFocus, menuOpen || overlayBusy, sigState), target);
  }

  function paintSense(live, target) {
    eegMeter.fill.style.width = live.eegOn && live.hasP ? `${Math.round(live.p * 100)}%` : "0%";
    emgMeter.fill.style.width = live.emgOn ? `${Math.round(live.level * 100)}%` : "0%";
    // 刻線 = 目前實際使用的專注門檻（校正後的個人門檻；沒校正才是預設）
    eegMeter.tick.hidden = !live.eegOn;
    eegMeter.tick.style.left = `${Math.round(live.focusThr * 100)}%`;
    eegMeter.tick.title = `專注門檻 ${Math.round(live.focusThr * 100)}%${live.focusCalibrated ? "（校正）" : "（預設）"}`;
    eegMeter.row.classList.toggle("hot", live.focusing);
    eegMeter.row.classList.toggle("calm", live.relaxing);
    eegMeter.row.classList.toggle("off", !live.eegOn);
    emgMeter.row.classList.toggle("hot", live.gripping);
    emgMeter.row.classList.toggle("off", !live.emgOn);
    if (live.focusing) eegMeter.name.textContent = source?.sim?.eeg ? "專注中 F" : "專注中";
    else if (live.relaxing) eegMeter.name.textContent = source?.sim?.eeg ? "放鬆中 R" : "放鬆中";
    else eegMeter.name.textContent = source?.sim?.eeg ? "腦波 F/R" : "腦波";
    if (roomId === "parlor") {
      blinkTag.textContent = mood.kneel === "chase" && !flags.hid ? `眨眼：${mood.blinks} / ${chase.BLINK_LIMIT}` : "眨眼：待機";
    }
    const need = roomId === "bedroom" ? bedroom.senseNeed(flags, sheetKind, target, mood.peek)
      : roomId === "corridor" ? rhythm.senseNeed(flags, mood, sheetKind)
        : roomId === "parlor" ? chase.senseNeed(flags, mood)
          : gate.senseNeed(flags, target);
    sig.classList.toggle("need-eeg", !!need.eeg);
    sig.classList.toggle("need-emg", !!need.emg);
    let prog = null;
    if (roomId === "bedroom" && !flags.read) prog = mood.ink;
    else if (roomId === "bedroom" && !flags.lit) prog = Math.min(1, mood.grip);
    else if (sheetKind === "door" && !mood.peek) prog = mood.see;
    else if (dialOpen()) prog = mood.dial;
    else if (need.emg && target === "door") prog = mood.push;
    else if (roomId === "parlor" && mood.kneel === "chase" && mood.pray > 0) prog = mood.pray / chase.PRAY_S;
    else if (roomId === "altar" && flags.green && mood.open > 0) prog = mood.open / gate.PUSH_S;
    task.hidden = prog == null || prog < 0.02;
    if (prog != null) taskFill.style.width = `${Math.round(prog * 100)}%`;
  }

  // 被怪物殺掉：退回客廳入口，眨眼次數歸零；累計達上限觸發壞結局。
  function killedByBlinks() {
    flags.caughtCount = (flags.caughtCount || 0) + 1;
    caught = true;
    mood.caught = true;
    mood.kneel = "";
    stopMonsterBgm();
    pose.x = spec.arrive.x;
    pose.z = spec.arrive.z;
    pose.yaw = spec.arrive.yaw;
    pose.pitch = spec.arrive.pitch;
    sting();
    view.classList.add("caught");
    snapshot();
    if (flags.caughtCount >= chase.MAX_CAUGHT) {
      setTimeout(() => {
        leaving = true;
        onEnter(snapshot({
          roomId: "ending",
          ending: "bad",
          endingCause: "parlor",
          loops: (save.loops || 0) + 1,
        }));
      }, 900);
      return;
    }
    setTimeout(() => {
      caught = false;
      mood.caught = false;
      view.classList.remove("caught");
      announced = "";
      // 下方那句只亮不到一秒，被退回門口之後再留一下，讓玩家看得懂發生什麼事
      showToast(`祂抓住你了（失誤 ${flags.caughtCount} / ${chase.MAX_CAUGHT}）。你被退回客廳門口。`, 4000);
    }, 900);
  }

  function startRhythm() {
    if (flags.beat || overlayBusy) return;
    overlayBusy = true;
    mood.rhythm = "play";
    pauseBgm();
    announced = "";
    held.clear();
    if (source?.sim?.emg) source.clenchOff();
    rhythmSession = rhythm.openRhythm(root, source, {
      fails: flags.rhythmFails,
      maxTries: 3,
      onFail(n) {
        flags.rhythmFails = n;
        snapshot();
      },
      // 第三次失敗：螢幕爆出雜訊之後進壞結局（開頭文字用走廊節奏這一版）
      onBreak() {
        rhythmSession = null;
        overlayBusy = false;
        leaving = true;
        onEnter(snapshot({ roomId: "ending", ending: "bad", endingCause: "rhythm", loops: (save.loops || 0) + 1 }));
      },
      onPass() {
        flags.beat = true;
        mood.rhythm = "done";
        overlayBusy = false;
        rhythmSession = null;
        snapshot();
        chime();
        announced = "";
        resumeBgm();
        openScreenDesktop();   // 螢幕解鎖，直接進中控系統桌面
      },
      onLeave() {
        overlayBusy = false;
        rhythmSession = null;
        mood.rhythm = "";
        announced = "";
        resumeBgm();
      },
      onSkip() {
        rhythmSession = null;
        quickPass();
      },
    });
  }

  // 走廊中控螢幕的桌面：點錯的資料夾次數記在存檔；同一個錯的點三次進隱藏壞結局；看完日記左邊放行
  function openScreenDesktop() {
    if (overlayBusy) return;
    overlayBusy = true;
    held.clear();
    if (source?.sim?.emg) source.clenchOff();
    announced = "";
    desktopSession = desktop.openDesktop(root, {
      hits: flags.folderHits,
      diaryRead: flags.diary,
      onWrong(name, n) {
        flags.folderHits[name] = n;
        snapshot();
      },
      onBreak() {
        desktopSession = null;
        overlayBusy = false;
        leaving = true;
        onEnter(snapshot({ roomId: "ending", ending: "bad", endingCause: "folder", loops: (save.loops || 0) + 1 }));
      },
      onDiary() {
        flags.diary = true;
        collectClue("father_ediary");
        snapshot();
        chime();
        announced = "";
      },
      onClose() {
        desktopSession = null;
        overlayBusy = false;
        announced = "";
      },
    });
  }

  // 玄關收尾：門全開之後，鏡頭自己慢慢往門外推、畫面一路泛白，白到底才進結局。
  const OUTRO_S = 2.2;      // 整段多長
  const OUTRO_Z = -3.25;    // 鏡頭最後推到哪（穿過門口、停在門外那片光前面）

  function startOutro(kind) {
    if (outro) return;
    leaving = true;
    outro = { t: 0, kind, x0: pose.x, z0: pose.z, yaw0: pose.yaw, pitch0: pose.pitch };
    prompt.textContent = "";
    // 收尾是一段過場，介面整層淡出，不然泛白之後 HUD 還浮在上面會像破圖
    for (const el of [prompt, task, act, cross, gazeDot, omen, sig, hud, zoomBar]) {
      el.style.transition = "opacity 0.55s ease";
      el.style.opacity = "0";
      el.style.pointerEvents = "none";
    }
  }

  /** 每幀推進收尾。回傳 true 表示跑完了。 */
  function tickOutro(dt) {
    outro.t = Math.min(OUTRO_S, outro.t + dt);
    const k = outro.t / OUTRO_S;
    const ease = k * k * (3 - 2 * k);              // 慢起步、慢收尾
    pose.x = outro.x0 * (1 - ease);                 // 一邊往前，一邊把視線擺正對著門
    pose.z = outro.z0 + (OUTRO_Z - outro.z0) * ease;
    pose.yaw = outro.yaw0 * (1 - ease);
    pose.pitch = outro.pitch0 * (1 - ease);
    mood.open = gate.PUSH_S;                        // 門維持全開
    view.style.setProperty("--gate-flash", (ease * ease).toFixed(3));
    return outro.t >= OUTRO_S;
  }

  function goEnding(kind) {
    leaving = true;
    onEnter(snapshot({
      roomId: "ending",
      ending: kind,
      loops: kind === "bad" ? (save.loops || 0) + 1 : (save.loops || 0),
    }));
  }

  // 玄關電子鎖：手機式鍵盤，* 清除、# 送出。
  // 密碼 A（5225121）→ 綠燈 A → 用力推門 → 普通好結局；
  // 密碼 B（5683 = LOVE，要三片碎片烤過）→ 綠燈 B → 用力推門 → 好結局；
  // 輸錯三次 → 壞結局。
  function openLock() {
    sheetKind = "gate";
    sheet.hidden = false;
    announced = "";
    gate.openLock(fillSheet, {
      entry: ui.gateEntry,
      fails: flags.gateFails,
      green: flags.green,
      shake: ui.gateShake,
      outside: ui.gateOutside,
      hint: ui.gateHint,
      ask: ui.gateAsk,
      // 全家福湊齊了還輸入密碼 A：問完「你只要自己出去嗎？」，選「就這樣出去」才亮綠燈 A（普通好結局）
      onGo() {
        ui.gateAsk = false;
        flags.green = "A";
        snapshot();
        tone(1760, 0.05, "square", 0.035);
        setTimeout(() => chime(), 130);
        openLock();
      },
      onStay() {
        ui.gateAsk = false;
        tone(300, 0.05, "triangle", 0.02);
        openLock();
      },
      onDigit(ch) {
        ui.gateShake = false;
        if (ui.gateEntry.length >= gate.MAX_LEN) return;
        ui.gateEntry += ch;
        tone(520 + ui.gateEntry.length * 40, 0.04, "triangle", 0.025);
        openLock();
      },
      onClear() {
        ui.gateEntry = "";
        ui.gateShake = false;
        tone(300, 0.05, "triangle", 0.02);
        openLock();
      },
      onSubmit() {
        const tried = ui.gateEntry;
        const result = gate.submit(tried, flags, [...clues]);
        ui.gateEntry = "";
        if (result.ok && result.green === "A" && hasAllShards([...clues])) {
          ui.gateAsk = true;
          ui.gateShake = false;
          ui.gateOutside = "";
          ui.gateHint = "";
          tone(1320, 0.05, "square", 0.03);
          openLock();
          return;
        }
        if (result.ok) {
          flags.green = result.green;
          ui.gateShake = false;
          ui.gateOutside = "";
          ui.gateHint = "";
          snapshot();
          tone(1760, 0.05, "square", 0.035);
          setTimeout(() => chime(), 130);
          openLock();
          return;
        }
        if (!tried) { openLock(); return; }                 // 什麼都沒按就按 # 不算失誤
        flags.gateFails = (flags.gateFails || 0) + 1;
        ui.gateShake = true;
        ui.gateOutside = gate.OUTSIDE[Math.min(flags.gateFails, gate.MAX_FAILS) - 1];
        ui.gateHint = gate.hintFor(tried, flags.gateFails, [...clues]);
        snapshot();
        sting();
        if (flags.gateFails >= gate.MAX_FAILS) {
          leaving = true;
          openLock();
          view.classList.add("caught");
          setTimeout(() => goEnding("bad"), 1200);
          return;
        }
        openLock();
        setTimeout(() => { if (running) scrape(); }, 420);
      },
      onClose() {
        ui.gateOutside = "";
        ui.gateHint = "";
        ui.gateAsk = false;
        closeSheet();
      },
    });
  }

  // 背包。use = "burner" 是從香爐那邊打開的：點一樣東西就是把它湊到香爐上方（不另外提示該拿哪一樣）。
  function openBag(use = bagUse) {
    setMenu(false);
    bagUse = use;
    sheetKind = "bag";
    sheet.hidden = false;
    announced = "";
    const owned = BAG_CLUES.filter((c) => clues.has(c.id));
    const list = document.createElement("div");
    list.className = "bag-list";
    if (!owned.length) {
      list.append(note("背包是空的。"));
    } else {
      for (const c of owned) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "bag-item";
        item.innerHTML = `<small>${c.level}</small><b>${c.title}</b><span>${c.summary}</span>`;
        item.addEventListener("click", () => {
          if (use === "burner") { holdOverBurner(c.id); return; }
          ui.backOf = "";
          openClueDetail(c.id, true);
        });
        list.append(item);
      }
    }
    const bits = [head(`背包（${owned.length} / ${BAG_CLUES.length}）`)];
    if (use === "burner") bits.push(note("要拿哪一樣湊到香爐上方？"));
    bits.push(list);
    fillSheet(bits, [press(use === "burner" ? "不拿了" : "關閉背包", closeSheet)]);
  }

  function openClueDetail(id, fromBag = false, onBack = null, backLabel = "返回玄關") {
    const clue = clueOf(id);
    if (!clue) return;
    if (id === "python_manual") { renderManual(fromBag ? true : null); return; }
    if (id === "homework") { renderHomework(fromBag ? true : null); return; }
    if (BOOKS.some((b) => b.id === id)) { renderBook(id, fromBag ? true : null); return; }
    // 紙條一打開就收進背包；其他東西要玩家自己按「收進背包」（撿到碎片、硬幣這類是當場就拿走了）
    const justBagged = AUTO_BAG.has(id) && collectClue(id);
    sheetKind = "clue";
    sheet.hidden = false;
    announced = "";
    const bits = [head(clue.title), note(clue.level)];
    // 有背面的照片（拼好的全家福）：翻到背面就只看背面那兩行字
    const showBack = !!clue.back && ui.backOf === id;
    const media = showBack ? { el: photoBack(clue.back), stop() {} } : renderClueMedia(clue);
    bits.push(media.el);
    if (showBack) {
      // 背面只有字，說明文字不用再重複
    } else if (id === "father_note") {
      // 爸爸的便條：一張摺過的便條紙，上緣撕過，摺痕還在，字是匆匆寫的；最後一句底下另外用紅筆寫了兩句
      const paper = document.createElement("div");
      paper.className = "note-paper";
      paper.append(...FATHER_NOTE.map((t) => { const p = document.createElement("p"); p.textContent = t; return p; }));
      const red = document.createElement("p");
      red.className = "note-red";
      red.textContent = FATHER_NOTE_RED;
      paper.append(red);
      bits.push(paper);
    } else if (id === "house_rules") {
      // 爸媽硬塞進書包的家規：一張對折過的白紙，三條用原子筆寫的
      const paper = document.createElement("div");
      paper.className = "note-paper rules-paper";
      const title = document.createElement("b");
      title.textContent = "新家規";
      const list = document.createElement("ol");
      list.append(...HOUSE_RULES.map((t) => { const li = document.createElement("li"); li.textContent = t; return li; }));
      paper.append(title, list);
      bits.push(note("被爸媽硬塞進書包的家規。"), paper);
    } else if (id === "mother_diary") {
      // 媽媽的日記：一頁橫線日記紙，日期寫在右上角，字是手寫的
      const [date, ...lines] = MOTHER_DIARY;
      const page = document.createElement("div");
      page.className = "diary-page";
      const day = document.createElement("p");
      day.className = "diary-date";
      day.textContent = date;
      page.append(day, ...lines.map((t) => { const p = document.createElement("p"); p.textContent = t; return p; }));
      bits.push(page);
    } else {
      for (const para of clue.text.split("\n\n")) {
        bits.push(note(para));
      }
    }
    if (justBagged) bits.push(note("已收進背包。"));
    const buttons = [];
    if (clue.back) {
      buttons.push(press(showBack ? "看正面" : "翻到背面", () => {
        ui.backOf = showBack ? "" : id;
        openClueDetail(id, fromBag, onBack, backLabel);
      }));
    }
    // 媽媽的日記：撿起來看完，要不要帶走由玩家決定
    if (id === "mother_diary" && !clues.has(id)) {
      buttons.push(press("收進背包", () => {
        collectClue(id);
        built.diary?.classList.add("taken");
        tone(700, 0.08, "triangle", 0.02);
        openClueDetail(id, fromBag, onBack, backLabel);
      }));
    }
    if (fromBag && id === "incense") {
      buttons.push(press(flags.holding === "incense" ? "收起來" : "拿在手上", () => { toggleHold(); openClueDetail("incense", true); }));
    }
    if (fromBag) buttons.push(press("返回背包", () => openBag()));
    else if (onBack) buttons.push(press(backLabel, onBack));
    buttons.push(press(id === "mother_diary" && !fromBag && !clues.has(id) ? "放回去" : "關閉", closeSheet));
    fillSheet(bits, buttons);
    activeMedia = media;
  }
  // 照片背面：泛黃的相紙，烤出來的淡褐色字
  function photoBack(lines) {
    const card = document.createElement("div");
    card.className = "photo-back";
    card.append(...lines.map((t) => { const p = document.createElement("p"); p.textContent = `「${t}」`; return p; }));
    return card;
  }

  function openPeephole() {
    mood.see = 0;
    mood.peek = false;
    playPeepholeRecording();
    openSheet("door");
  }
  function openSheet(kind) {
    sheetKind = kind;
    sheet.hidden = false;
    announced = "";
    if (kind === "door") renderDoor();
    else if (kind === "paper") renderPaper();
    else if (kind === "window" || kind === "photo") renderPhoto();
    else if (kind === "stand" || kind === "drawer") renderDrawer();
    else if (kind === "lid") renderLid();
    else if (kind === "shelf") renderShelf();
    else if (kind === "altarDrawer") renderAltarDrawer();
    else if (kind === "incensePot") renderIncensePot();
    else renderDesk();
  }
  // 客廳神明桌的香筒：抽一炷香，拿在手上或收進背包
  function renderIncensePot() {
    const take = (hold) => {
      collectClue("incense");
      if (hold) flags.holding = "incense";
      snapshot();
      tone(900, 0.05, "triangle", 0.02);
      closeSheet();
      showToast(hold ? chase.TOUCH_TEXT.hold : chase.TOUCH_TEXT.incense);
    };
    fillSheet(
      [head("香筒"), note("香筒裡插著一把還沒點的長香，香腳是紅色的。")],
      [press("拿一炷在手上", () => take(true)), press("收進背包", () => take(false)), press("放下", closeSheet)],
    );
  }
  // 手上的香：拿出來／收起來（從背包裡的「一炷香」操作）
  function toggleHold() {
    flags.holding = flags.holding === "incense" ? "" : "incense";
    snapshot();
    tone(flags.holding ? 760 : 520, 0.05, "triangle", 0.018);
  }
  // 拿著香對著神明桌的蠟燭：點香
  function lightIncense() {
    flags.incenseLit = true;
    snapshot();
    hiss(0.5, 0.025);
    tone(320, 0.4, "sine", 0.015);
    showToast(chase.TOUCH_TEXT.light);
  }
  // 客廳神明桌的抽屜：左邊放著爸爸的便條；右邊拉不開（要放什麼待討論、待設計，見 docs/UI待辦與素材清單.md）
  function renderAltarDrawer() {
    const read = () => openClueDetail("father_note", false, () => openSheet("altarDrawer"), "返回抽屜");
    fillSheet(
      [
        head("神明桌的抽屜"),
        note("左邊的抽屜一拉就開了，裡面壓著一張摺起來的便條，是爸爸的字。"),
        note("右邊的抽屜卡得很緊，怎麼拉都拉不開。"),
      ],
      [press(clues.has("father_note") ? "再看一次便條" : "讀便條", read), press("放下", closeSheet)],
    );
  }
  // 走廊螢幕的蓋子：三位數密碼鎖，和第一關抽屜同一套操作（眨眼切位、短握 +1、連握 1.5 秒確認）。密碼藏在頂燈的閃法裡。
  function renderLid() {
    ui.digits = [0, 0, 0];
    ui.activeDigit = 0;
    const dial = document.createElement("div");
    dial.className = "dial";
    ui.digits.forEach((n, i) => {
      const key = document.createElement("button");
      key.type = "button";
      key.className = i === ui.activeDigit ? "digit active" : "digit";
      key.textContent = String(n);
      key.addEventListener("click", () => {
        ui.activeDigit = i;
        ui.digits[i] = (ui.digits[i] + 1) % 10;
        syncDialDom();
        dial.classList.remove("shake");
        tone(440, 0.04, "triangle", 0.02);
      });
      dial.append(key);
    });
    const status = note(`目前位置：第 ${ui.activeDigit + 1} 位（眨眼切位 · 短握 +1 · 連握 ${DIAL_CONFIRM_S} 秒解鎖）`);
    status.className = "sheet-note dial-status";
    fillSheet(
      [
        head("螢幕的蓋子"),
        note("蓋子是塑膠的，邊緣用螺絲鎖死在牆上，正面掛著一個三位數的密碼鎖。頭頂的燈一直斷斷續續地閃。"),
        note(`眨眼（模擬 B）：切換密碼位置｜短握拳（模擬 空白）：數字 +1｜連續握拳 ${DIAL_CONFIRM_S} 秒：確認解鎖。`),
        dial,
        status,
      ],
      [press("確認", tryLid), press("放下", closeSheet)],
    );
  }
  function tryLid() {
    if (ui.digits.join("") === rhythm.LID_CODE) {
      flags.lid = true;
      snapshot();
      closeSheet();
      tone(1800, 0.03, "square", 0.03);
      setTimeout(() => chime(), 120);
      return;
    }
    const dial = sheet.querySelector(".dial");
    if (dial) {
      dial.classList.remove("shake");
      void dial.offsetWidth;
      dial.classList.add("shake");
    }
    sting();
  }
  function closeSheet() {
    stopMedia();
    sheetKind = "";
    bagUse = "";
    sheet.hidden = true;
    sheet.replaceChildren();
    refreshKeys();
    announced = "";
  }
  function fillSheet(nodes, buttons) {
    stopMedia();
    const body = document.createElement("div");
    body.className = "sheet-body";
    body.append(...nodes);
    sheet.replaceChildren(body, actions(...buttons));
    refreshKeys();   // 換了一組按鈕：C、D、Q 的選取跟著更新
  }
  function paperShot(src, alt) {
    const img = document.createElement("img");
    img.className = "paper-shot";
    img.src = src;
    img.alt = alt;
    return img;
  }
  // 貓眼：只看貓眼。貼符紙是另一個動作（往下看門上的符紙），不在這裡。
  function renderDoor() {
    const bits = [head("貓眼"), eyeBox()];
    if (mood.peek) {
      // 劇情 p1：黑影拖過 → 很輕的孩童聲音慢慢浮現 → 主角的獨白。每次都要先專注通過才看得到。
      bits.push(note(P1_STORY.narration));
      P1_STORY.voices.forEach((v, i) => {
        const voice = note(`「${v}」`);
        voice.classList.add("voice-line");
        voice.style.animationDelay = `${1.2 + i * 1.6}s`;
        bits.push(voice);
      });
      for (const t of P1_STORY.thoughts) {
        const thought = note(`「${t}」`);
        thought.classList.add("thought-line");
        bits.push(thought);
      }
    } else {
      bits.push(note("湊近貓眼。正中間有個小紅點。看著它，把注意力放上去。"));
    }
    const media = null;
    if (mood.peek && flags.stuck) bits.push(note("符紙已經貼好了。退回來，看著門，握緊把它推開。"));
    else if (mood.peek) bits.push(note("門從外面卡住。門上的黃符只寫著「才」。"));
    fillSheet(bits, [press("放下", closeSheet)]);
    activeMedia = media;
  }
  // 門上的符紙：只有「才」，或是綠色的「开」整張蓋在上面
  function renderPaper() {
    const papers = document.createElement("div");
    papers.className = "paper-row";
    papers.append(flags.stuck
      ? paperShot("/assets/clues/l1_paper_kai.png", "綠符，寫著开，整張蓋住底下的才")
      : paperShot("/assets/clues/l1_paper_cai.png", "黃符，寫著才"));
    const text = flags.stuck
      ? "綠色的「开」對準「才」貼上去，整張蓋住了。底下的黃符一點也看不到。"
      : "黃符上只寫著一個「才」。門從外面卡住，怎麼拉都拉不開。";
    fillSheet([head("門上的符紙"), papers, note(text)], [press("放下", closeSheet)]);
  }
  function renderPhoto() {
    const card = document.createElement("div");
    card.className = ui.flip ? "portrait back" : "portrait photo-shot";
    if (!ui.flip) {
      // 正面：全家福原圖（父母臉被塗掉，不認識的小孩一手指著「我」、另一手比二）
      const shot = document.createElement("img");
      shot.src = clueOf("family_photo").image;
      shot.alt = "全家福照片";
      card.append(shot);
    } else {
      const num = document.createElement("b");
      num.textContent = "20260605";
      const scribble = document.createElement("em");
      scribble.textContent = "pyth";
      card.append(num, scribble);
    }
    const media = { el: null };
    const buttons = [press(ui.flip ? "看正面" : "翻到背面", () => { ui.flip = !ui.flip; renderPhoto(); })];
    const bits = [head("全家福"), card];
    if (!flags.photo) {
      bits.splice(1, 0, note("掀開黑布，玻璃上貼滿了舊報紙。報紙和玻璃中間夾著一張照片。"));
      buttons.unshift(press("收進背包", () => {
        flags.photo = true;
        collectClue("family_photo");
        snapshot();
        closeSheet();
      }));
    } else {
      bits.push(note("已收入背包（右上角的「背包」可以隨時查看）。"));
    }
    buttons.push(press("放下", closeSheet));
    fillSheet(bits, buttons);
    activeMedia = media;
  }
  function syncDialDom() {
    const keys = sheet.querySelectorAll(".digit");
    keys.forEach((key, i) => {
      key.textContent = String(ui.digits[i]);
      key.classList.toggle("active", i === ui.activeDigit);
    });
  }
  function updateDialStatus(text) {
    const el = sheet.querySelector(".dial-status");
    if (el && el.textContent !== text) el.textContent = text;
  }
  function takeCharm() {
    flags.charm = true;
    collectClue("green_charm");
    snapshot();
    chime();
    renderDrawer();   // 抽屜畫面會改成「綠色符紙已經在背包裡」，不另外跳提示
  }
  function renderDrawer() {
    if (flags.drawer || flags.charm) {
      const bits = [head("床頭櫃抽屜")];
      if (!flags.charm) {
        bits.push(note("抽屜拉開了。底上躺著一張綠色符紙，寫著「开」。"));
        bits.push(paperShot("/assets/clues/l1_paper_kai.png", "綠色符紙，寫著开"));
        fillSheet(bits, [press("收進背包", takeCharm), press("放下", closeSheet)]);
      } else {
        bits.push(note("抽屜是空的。綠色符紙已經在背包裡。"));
        fillSheet(bits, [press("放下", closeSheet)]);
      }
      return;
    }
    const dial = document.createElement("div");
    dial.className = "dial";
    ui.digits.forEach((n, i) => {
      const key = document.createElement("button");
      key.type = "button";
      key.className = i === ui.activeDigit ? "digit active" : "digit";
      key.textContent = String(n);
      key.addEventListener("click", () => {
        ui.activeDigit = i;
        ui.digits[i] = (ui.digits[i] + 1) % 10;
        syncDialDom();
        dial.classList.remove("shake");
      });
      dial.append(key);
    });
    const status = note(`目前位置：第 ${ui.activeDigit + 1} 位（眨眼切位 · 短握 +1 · 連握 ${DIAL_CONFIRM_S} 秒解鎖）`);
    status.className = "sheet-note dial-status";
    fillSheet(
      [
        head("床頭櫃密碼鎖"),
        note(`眨眼（模擬 B）：切換密碼位置｜短握拳（模擬 空白）：數字 +1｜連續握拳 ${DIAL_CONFIRM_S} 秒：確認解鎖。`),
        dial,
        status,
      ],
      [press("確認", tryLock), press("放下", closeSheet)],
    );
  }
  function renderDesk(justTook = false) {
    if (sheetKind === "wardrobe") {
      fillSheet([head("衣櫃"), note("兩扇門關死。縫裡夾著一角黃紙，抽不出來。")], [press("放下", closeSheet)]);
      return;
    }
    const hasPencil = clues.has("pencil");
    const buttons = [
      press(clues.has("python_manual") ? "再翻 Python 手冊" : "翻開 Python 手冊", () => renderManual(null)),
      press(clues.has("homework") ? "再看一次作業紙" : "看那張作業紙", () => renderHomework(null)),
    ];
    if (!hasPencil) buttons.push(press("拿走鉛筆", takePencil));
    buttons.push(press("放下", closeSheet));
    fillSheet(
      [
        head("書桌"),
        note("螢幕是黑的。按了桌下主機的電源鍵沒有反應，延長線的開關也不亮，牆上的插座完全沒電。"),
        note("鍵盤旁壓著一本舊的 Python 手冊，內頁折了一角。另一邊攤著一張泛黃的作業紙，是小學時寫的。"),
        note(justTook ? "鉛筆收進口袋了。" : hasPencil ? "筆筒空了。" : "螢幕旁的筆筒裡插著一支 HB 鉛筆。"),
      ],
      buttons,
    );
  }
  // 小學的家庭作業「我們這一家」：稚嫩的字、全家人的插畫，日期用紅筆圈起來（也是走廊蓋子密碼的提示）。
  // 從書桌開啟可返回書桌，從背包開啟可返回背包。
  function renderHomework(fromBag) {
    const justBagged = collectClue("homework");   // 紙條：一打開就收進背包
    sheetKind = fromBag === null ? "desk" : "clue";
    sheet.hidden = false;
    announced = "";
    const paper = document.createElement("div");
    paper.className = "homework-paper";
    const top = document.createElement("div");
    top.className = "homework-top";
    const title = document.createElement("b");
    title.className = "homework-title";
    title.textContent = HOMEWORK.title;
    const date = document.createElement("span");
    date.className = "homework-date";
    date.textContent = HOMEWORK.date;
    top.append(title, date);
    paper.append(top);
    HOMEWORK.rows.forEach(([who, say], i) => {
      const row = document.createElement("p");
      row.className = "homework-row";
      row.style.transform = `rotate(${[-0.6, 0.5, -0.3][i]}deg)`;
      const name = document.createElement("b");
      name.textContent = who;
      row.append(name, document.createElement("br"), say);
      paper.append(row);
    });
    const end = document.createElement("p");
    end.className = "homework-row homework-end";
    end.textContent = HOMEWORK.ending;
    paper.append(end, homeworkDrawing());
    const buttons = [];
    if (fromBag) buttons.push(press("返回背包", () => openBag()));
    else buttons.push(press("返回書桌", () => openSheet("desk")));
    buttons.push(press("關閉", closeSheet));
    fillSheet([head("家庭作業"), paper, ...(justBagged ? [note("已收進背包。")] : [])], buttons);
  }
  // 作業紙下方的蠟筆畫：三個牽著手的人（爸爸、我、媽媽），旁邊一棟小房子。之後可以換成組員畫的圖。
  function homeworkDrawing() {
    const wrapEl = document.createElement("div");
    wrapEl.className = "homework-drawing";
    wrapEl.innerHTML = `
      <svg viewBox="0 0 300 130" aria-label="三個牽著手的人，旁邊是一棟小房子">
        <g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">
          <circle cx="32" cy="24" r="11" stroke="#e0a33a"/>
          <path d="M32 6v-4M32 46v-4M14 24h-4M54 24h-4M19 11l-3-3M45 37l3 3M45 11l3-3M19 37l-3 3" stroke="#e0a33a" stroke-width="2"/>
          <circle cx="70" cy="48" r="9" stroke="#3a6bb0"/>
          <path d="M70 57l1 30M71 87l-8 26M71 87l9 26M70 66l-14 12M70 66l26 6" stroke="#3a6bb0"/>
          <circle cx="112" cy="66" r="7" stroke="#3f8f4a"/>
          <path d="M112 73l-1 22M111 95l-6 18M111 95l7 18M112 80l-16 -8M112 80l18 -6" stroke="#3f8f4a"/>
          <circle cx="152" cy="50" r="9" stroke="#c4456b"/>
          <path d="M152 59l-1 26M151 85l-10 28h22l-10 -28M152 68l-22 6M152 68l13 12" stroke="#c4456b"/>
          <path d="M205 70l35 -30 36 30" stroke="#c0392b"/>
          <path d="M212 70v43h58v-43" stroke="#8e5a2b"/>
          <path d="M233 113v-24h15v24" stroke="#8e5a2b" stroke-width="2.5"/>
          <path d="M8 116q140 -6 286 0" stroke="#5a9a3c" stroke-width="2"/>
        </g>
      </svg>`;
    return wrapEl;
  }
  // 書櫃：塞滿了書，其中三本的書背特別舊，看得出常被拿出來。點書背就能讀（不另外寫提示）。
  function renderShelf() {
    sheetKind = "shelf";
    const spines = document.createElement("div");
    spines.className = "shelf-books";
    for (const b of BOOKS) {
      const spine = document.createElement("button");
      spine.type = "button";
      spine.className = `shelf-book ${b.id}`;
      spine.textContent = b.title;
      if (clues.has(b.id)) spine.classList.add("read");
      spine.addEventListener("click", () => renderBook(b.id, null));
      spines.append(spine);
    }
    fillSheet(
      [head("書櫃"), note("滿滿一櫃子的書，大多是爸爸的。其中三本的書背磨得特別舊，看得出最近常被拿出來翻。"), spines],
      [press("放下", closeSheet)],
    );
  }
  // 一本書的內頁：書的外觀一句、內文；有紅筆底線與潦草字跡的照樣畫出來；日記一天一段。
  function renderBook(id, fromBag) {
    const book = BOOKS.find((b) => b.id === id);
    if (!book) return;
    sheetKind = fromBag === null ? "shelf" : "clue";
    sheet.hidden = false;
    announced = "";
    const page = document.createElement("div");
    page.className = `book-page ${id}`;
    for (const text of book.lines || []) {
      const p = document.createElement("p");
      p.textContent = text;
      page.append(p);
    }
    if (book.underline) {
      const p = document.createElement("p");
      const mark = document.createElement("u");
      mark.className = "book-underline";
      mark.textContent = book.underline;
      p.append(mark);
      page.append(p);
    }
    if (book.scribble) {
      const s = document.createElement("p");
      s.className = "book-scribble";
      s.textContent = `「${book.scribble}」`;
      page.append(s);
    }
    for (const [day, text] of book.entries || []) {
      const entry = document.createElement("div");
      entry.className = "diary-entry";
      const d = document.createElement("b");
      d.textContent = day;
      entry.append(d);
      for (const lineText of text.split("\n")) {
        const p = document.createElement("p");
        p.textContent = lineText;
        entry.append(p);
      }
      page.append(entry);
    }
    const bits = [head(`《${book.title}》`), note(book.look), page];
    // 翻完日記時主角心裡的話：不是印在日記上的，放在頁面外面
    if (book.thought) {
      const t = note(`「${book.thought}」`);
      t.classList.add("thought-line");
      bits.push(t);
    }
    const buttons = [];
    // 書要不要帶走由玩家決定
    if (!clues.has(id)) {
      buttons.push(press("收進背包", () => {
        collectClue(id);
        tone(1100, 0.04, "triangle", 0.02);
        renderBook(id, fromBag);
      }));
    } else if (fromBag === null) {
      bits.push(note("已收進背包。"));
    }
    if (fromBag) buttons.push(press("返回背包", () => openBag()));
    else buttons.push(press("放回書櫃", () => openSheet("shelf")));
    buttons.push(press("關閉", closeSheet));
    fillSheet(bits, buttons);
  }
  function takePencil() {
    collectClue("pencil");
    tone(1400, 0.03, "triangle", 0.02);
    renderDesk(true);
  }
  // Python 手冊：教幾條語法，折角那頁是密碼切片的提示。從書桌開啟可返回書桌，從背包開啟可返回背包。
  function renderManual(fromBag) {
    const justBagged = collectClue("python_manual");   // 一打開就收進背包
    sheetKind = fromBag === null ? "desk" : "clue";
    sheet.hidden = false;
    announced = "";
    const bits = [head("Python 手冊"), note("入門語法。方格是範例，箭頭後面是執行結果。")];
    for (const item of PYTHON_MANUAL) {
      const box = document.createElement("div");
      box.className = "py-entry";
      const title = document.createElement("b");
      title.textContent = item.title;
      const code = document.createElement("pre");
      code.className = "py-code";
      code.textContent = item.code;
      const out = document.createElement("pre");
      out.className = "py-out";
      out.textContent = `→ ${item.out.replace(/\n/g, "\n   ")}`;
      const desc = document.createElement("p");
      desc.textContent = item.note;
      box.append(title, code, out, desc);
      bits.push(box);
    }
    if (justBagged) bits.push(note("已收進背包。"));
    const buttons = [];
    if (fromBag) buttons.push(press("返回背包", () => openBag()));
    else buttons.push(press("返回書桌", () => openSheet("desk")));
    buttons.push(press("關閉", closeSheet));
    fillSheet(bits, buttons);
  }
  function tryLock() {
    if (ui.digits.join("") === "260") {
      flags.drawer = true;
      snapshot();
      chime();
      announced = "";
      renderDrawer();
    } else {
      const dial = sheet.querySelector(".dial");
      if (dial) {
        dial.classList.remove("shake");
        void dial.offsetWidth;
        dial.classList.add("shake");
      }
      sting();
    }
  }
  // 走廊牆上的破洞：伸手進去摸，窸窸窣窣一會兒才知道摸到什麼（機率見 02_rhythm 的 holeOutcome）。
  // 第三次必定摸到全家福碎片：馬上收進背包，再打開碎片的說明。
  function reachHole() {
    if (mood.reaching) return;
    mood.reaching = true;
    tone(140, 0.12, "triangle", 0.03);
    setTimeout(() => tone(110, 0.15, "triangle", 0.03), 180);
    setTimeout(() => tone(160, 0.1, "triangle", 0.025), 380);
    setTimeout(() => {
      mood.reaching = false;
      if (!running) return;
      flags.holeTries += 1;
      const got = rhythm.holeOutcome(flags.holeTries, { hasCoins: clues.has("coins"), hasShard: clues.has("photo_shard_1") });
      if (got.kind === "coins") {
        collectClue("coins");
        tone(2400, 0.08, "triangle", 0.03);
        setTimeout(() => tone(2900, 0.1, "triangle", 0.025), 90);
      }
      if (got.kind === "web") {
        view.classList.remove("shake");
        void view.offsetWidth;
        view.classList.add("shake");
      }
      if (got.kind === "shard") {
        collectClue("photo_shard_1");
        chime();
        showToast(got.text, 900);
        setTimeout(() => { if (running && !sheetKind && !overlayBusy) openClueDetail("photo_shard_1"); }, 900);
      } else {
        showToast(got.text);
      }
      snapshot();
    }, 700);
  }
  // 拿鉛筆畫走廊的白牆：沙沙兩聲，什麼也沒畫上去
  function scribble() {
    tone(3200, 0.04, "square", 0.012);
    setTimeout(() => tone(2900, 0.05, "square", 0.012), 70);
    showToast("媽媽說不要亂畫牆壁。");
  }
  // 客廳門口的黑影：眨眼或站 SHADE_S 秒後像煙一樣散掉，只散一次
  function vanishShade() {
    if (mood.shade !== "show") return;
    mood.shade = "gone";
    mood.age = 0;   // 散掉之後那句「只留下線香和霉味」從這裡開始算
    built.shade?.classList.add("vanish");
    setTimeout(() => built.shade?.classList.add("gone"), 1800);
    flags.shade = true;
    snapshot();
    tone(110, 0.5, "sine", 0.03);
  }
  // 跪墊：跪下、面向神明桌，四周沙沙作響，接著黑影從牌位後面浮出來，開始追擊
  function kneelDown() {
    if (mood.kneel || flags.hid) return;
    // 一定要手上拿著點著的香才能跪下祈禱（沒拿、還在背包、還沒點，各給一句提示）
    if (flags.holding !== "incense") {
      showToast(clues.has("incense") ? chase.TOUCH_TEXT.kneelBag : chase.TOUCH_TEXT.kneelEmpty, 3200);
      return;
    }
    if (!flags.incenseLit) {
      showToast(chase.TOUCH_TEXT.kneelUnlit, 3200);
      return;
    }
    Object.assign(pose, chase.KNEEL);
    mood.kneel = "scratch";
    mood.blinks = 0;
    mood.threat = 0;
    mood.pray = 0;
    mood.passed = false;
    announced = "";
    chase.playScratch();
    setTimeout(() => {
      if (!running || mood.kneel !== "scratch") return;
      mood.kneel = "chase";
      mood.pitchTo = chase.LOOK_UP;
      announced = "";
      startMonsterBgm();
      sting();
    }, chase.SCRATCH_S * 1000);
  }
  // 電視：轉過去對著電視、推近，雪花（1 秒）→ 客廳的畫面（約 4.6 秒，黑影在第 1.2 秒起花 2.4 秒從你身後飄過）
  // → 黑影過去一秒後「啪」自己斷電。只會亮這一次
  function playTv() {
    if (mood.tv) return;
    if (flags.tvSeen) {
      tone(2200, 0.02, "square", 0.02);
      showToast(chase.TOUCH_TEXT.tvDead);
      return;
    }
    const screen = built.tvScreen;
    const before = zoom;
    const dx = chase.TV_AIM.x - pose.x;
    const dz = chase.TV_AIM.z - pose.z;
    const dist = Math.hypot(dx, dz);
    mood.yawTo = Math.atan2(dx, -dz);
    mood.pitchTo = Math.atan2(chase.TV_AIM.y - EYE, dist);
    mood.zoomTo = clamp(dist * 0.6, 1.2, 2.4);
    mood.tv = "snow";
    announced = "";
    tone(1400, 0.03, "square", 0.02);   // 按下開關
    const later = (ms, fn) => setTimeout(() => { if (running) fn(); }, ms);
    // 有 opentv.mp4 就播影片（影片裡自己有雪花、黑影和斷電），播完才算看過；載不到就用下面的備用畫面
    const video = screen?.querySelector(".tv-video");
    if (video && video.error == null) {
      let done = false;
      const endVideo = () => {
        if (done) return;
        done = true;
        video.pause();
        screen.classList.remove("video");
        mood.tv = "off";
        announced = "";
        flags.tvSeen = true;
        snapshot();
        later(1200, () => {
          mood.tv = "";
          mood.zoomTo = before;
          announced = "";
        });
      };
      const fallback = () => {
        if (done) return;
        done = true;
        screen.classList.remove("video");
        playTvFallback(screen, before, later);
      };
      video.currentTime = 0;
      video.volume = clamp(getVolume(), 0, 1);
      video.addEventListener("ended", endVideo, { once: true });
      video.addEventListener("error", fallback, { once: true });
      screen.classList.add("video");
      mood.tv = "feed";
      video.play().catch(() => {
        video.muted = true;   // 瀏覽器不讓有聲播放時改成靜音再試
        video.play().catch(fallback);
      });
      return;
    }
    playTvFallback(screen, before, later);
  }
  // 備用的電視畫面（沒有影片時）：雪花 1 秒 → 客廳畫面 → 黑影過去一秒後「啪」斷電
  function playTvFallback(screen, before, later) {
    mood.tv = "snow";
    announced = "";
    hiss(1.0, 0.05);
    screen?.classList.add("snow");
    later(1000, () => {
      screen?.classList.replace("snow", "feed");
      mood.tv = "feed";
      announced = "";
      tone(60, 4.6, "sine", 0.03);
    });
    later(5600, () => {
      screen?.classList.add("off");
      mood.tv = "off";
      announced = "";
      tone(1900, 0.03, "square", 0.05);
      tone(80, 0.25, "sine", 0.08);
    });
    later(6000, () => {
      screen?.classList.remove("feed", "off");
      flags.tvSeen = true;
      snapshot();
    });
    later(7200, () => {
      mood.tv = "";
      mood.zoomTo = before;
      announced = "";
    });
  }
  function hiss(seconds, volume) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = volume * getVolume();
      src.connect(gain).connect(ctx.destination);
      src.start();
    } catch { /* 瀏覽器還沒允許出聲 */ }
  }
  // 茶壺：沒有提示，對著茶壺點兩下才會把它提起來，底下壓著全家福碎片（二）
  function openTeapot() {
    if (clues.has("photo_shard_2")) return;
    built.teapot?.classList.add("lifted");
    built.photoCorner?.classList.add("taken");
    tone(900, 0.06, "triangle", 0.02);
    showToast(chase.TOUCH_TEXT.teapot, 1100);
    collectClue("photo_shard_2");
    snapshot();
    setTimeout(() => { if (running && !sheetKind && !overlayBusy) openClueDetail("photo_shard_2"); }, 1200);
    setTimeout(() => built.teapot?.classList.remove("lifted"), 1500);
  }
  // 香爐：躲過黑影之前只有香灰；之後灰裡埋著碎片（三）。
  // 拿到碎片（三）之後，香爐只說「灰還是熱的」，可以從背包拿任何一樣東西湊上去——
  // 不提示要拿碎片、也不提示要拼起來；三片都在身上時拿其中一片湊上去，才會拼起來烤出背面的字。
  function touchBurner() {
    if (mood.baking) return;
    if (!flags.hid) { showToast(chase.TOUCH_TEXT.burnerEmpty); return; }
    if (!clues.has("photo_shard_3")) {
      collectClue("photo_shard_3");
      snapshot();
      tone(700, 0.08, "triangle", 0.02);
      showToast(chase.TOUCH_TEXT.burnerShard, 1000);
      setTimeout(() => { if (running && !sheetKind && !overlayBusy) openClueDetail("photo_shard_3"); }, 1100);
      return;
    }
    sheetKind = "burner";
    sheet.hidden = false;
    announced = "";
    fillSheet(
      [head("香爐"), note(chase.TOUCH_TEXT.burnerDone)],
      [press("從背包拿東西出來", () => openBag("burner")), press("放下", closeSheet)],
    );
  }
  // 從背包挑一樣東西湊到香爐上方
  function holdOverBurner(id) {
    closeSheet();
    if (SHARD_IDS.includes(id) && !flags.baked) {
      if (!hasAllShards([...clues])) { showToast(chase.TOUCH_TEXT.bakeOne, 4200); return; }
      mood.baking = true;
      showToast(chase.TOUCH_TEXT.bake, 3000);
      tone(180, 1.8, "sine", 0.02);
      setTimeout(() => {
        if (!running) return;
        mood.baking = false;
        flags.baked = true;
        collectClue("photo_whole");
        snapshot();
        chime();
        ui.backOf = "";
        openClueDetail("photo_whole");
      }, 2600);
      return;
    }
    if (SHARD_IDS.includes(id) || id === "photo_whole") { showToast(chase.TOUCH_TEXT.bakeDone, 3600); return; }
    if (id === "incense") { showToast(chase.TOUCH_TEXT.bakeIncense, 3600); return; }
    if (id === "family_photo") { showToast(chase.TOUCH_TEXT.bakeFamily, 3600); return; }
    showToast(PAPERS.has(id) ? chase.TOUCH_TEXT.bakePaper : chase.TOUCH_TEXT.bakeOther, 3600);
  }
  // 鏡子浮現雙胞胎的超音波照片：約 1 秒慢慢浮現、停 2 秒，然後一下子消失；繼續盯著，再 4 秒又會出現
  function revealMirror() {
    mood.mirrorStill = -rhythm.MIRROR_SHOW_S;   // 照片在的這 3 秒不算，消失後再從 0 累積
    view.classList.add("mirror-reveal");
    rhythm.playUltrasoundBeat(3.2);
    setTimeout(() => view.classList.remove("mirror-reveal"), rhythm.MIRROR_SHOW_S * 1000);
  }
  // 門邊的電燈開關：喀喀兩聲，燈不會亮（提示文字由 bedroom.line 依 mood.switchTries 換掉）
  function flickSwitch() {
    mood.switchTries = (mood.switchTries || 0) + 1;
    tone(2400, 0.015, "square", 0.02);
    setTimeout(() => tone(2100, 0.015, "square", 0.02), 110);
  }
  // 把綠符貼上門：直接貼，畫面上「开」整張蓋住「才」
  function stickCharm() {
    flags.stuck = true;
    snapshot();
    chime();
    showToast("你把綠色的「开」對準「才」貼上去，整張蓋住了。", 3600);
  }
  function eyeBox() {
    const eye = document.createElement("div");
    eye.className = mood.peek ? "eye seen" : "eye";
    eye.style.setProperty("--see", String(mood.see));
    if (mood.peek) {
      const img = document.createElement("img");
      img.className = "vision";
      img.alt = "貓眼看出去的走廊";
      img.src = clueOf("peephole_p1").image;
      eye.append(img);
    } else {
      const dot = document.createElement("i");
      dot.className = "dot";
      eye.append(dot);
    }
    const shade = document.createElement("i");
    shade.className = mood.peek ? "shade passed" : "shade";
    eye.append(shade);
    return eye;
  }

  // 開發用快速通關（按 P，任何狀態都可用）：直接通過目前關卡並進下一關；
  // 最後一關（大門）直接進結局（線索齊全為好結局，否則為普通結局）。
  function quickPass() {
    if (leaving) return;
    if (menuOpen) setMenu(false);
    if (sheetKind) closeSheet();
    if (rhythmSession) { rhythmSession.stop(); rhythmSession = null; }
    if (desktopSession) { desktopSession.stop(); desktopSession = null; }
    overlayBusy = false;
    held.clear();
    leaving = true;
    if (roomId === "bedroom") {
      Object.assign(flags, { read: true, lit: true, charm: true, seen: true, stuck: true, door: true });
    } else if (roomId === "corridor") {
      flags.lid = true;
      flags.beat = true;
      flags.diary = true;
      mood.rhythm = "done";
    } else if (roomId === "parlor") {
      flags.hid = true;
      mood.passed = true;
      mood.caught = false;
    } else if (roomId === "altar") {
      goEnding(gate.endingKind(flags));
      return;
    }
    const nextId = FLOW[FLOW.indexOf(roomId) + 1] || "altar";
    onEnter(snapshot({ roomId: nextId, ...LEVELS[nextId].meta.arrive }));
  }

  function onKey(e) {
    if (e.type === "keydown") nudgeBgm();
    const k = e.key.toLowerCase();
    // E：打開／關上背包（跟右上角的背包按鈕一樣）
    if (k === "e" && e.type === "keydown" && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      bagBtn.click();
      return;
    }
    // 茶壺：沒有提示，準心對著茶壺連按兩下 Q 才打開（滑鼠點兩下也可以）
    if (k === "q" && e.type === "keydown" && !e.repeat && roomId === "parlor" && lastTarget === "teapot"
      && !clues.has("photo_shard_2") && !menuOpen && !sheetKind && !overlayBusy) {
      const t = performance.now();
      if (t - teapotTap < 450) { teapotTap = 0; openTeapot(); } else { teapotTap = t; tone(2500, 0.025, "triangle", 0.012); }
      return;
    }
    if (k === "p" && e.type === "keydown" && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      quickPass();
      return;
    }
    if (k === "escape") {
      e.preventDefault();
      // 只在按下時算一次（onKey 也收 keyup，不擋的話放開時又會再切一次：選單開了馬上關、關掉視窗又跳出選單）
      if (e.type !== "keydown" || e.repeat) return;
      if (sheetKind) closeSheet();
      else if (!overlayBusy) setMenu(!menuOpen);
      return;
    }
    if (e.code === "Space") {
      if (overlayBusy) return;
      e.preventDefault();
      if (source?.sim?.emg) {
        if (e.type === "keydown" && !e.repeat) source.clenchOn();
        if (e.type === "keyup") source.clenchOff();
      }
      return;
    }
    if (!menuOpen && !overlayBusy && source?.sim?.eeg && e.type === "keydown" && !e.repeat) {
      if (k === "f") { askedFocus = true; source.setEeg("focus"); announced = ""; }
      if (k === "r") { askedFocus = true; source.setEeg("relax"); announced = ""; }
      if (k === "b") { source.blink(); }
    }
    if (menuOpen || sheetKind || overlayBusy) return;
    if (e.type === "keydown") {
      if (k === "=" || k === "+") { e.preventDefault(); setZoom(zoom + 0.2); return; }
      if (k === "-" || k === "_") { e.preventDefault(); setZoom(zoom - 0.2); return; }
      if (k === "0") { e.preventDefault(); setZoom(1); return; }
    }
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      e.preventDefault();
      if (e.type === "keydown") held.add(k);
      else held.delete(k);
    }
  }

  function setMenu(open) {
    menuOpen = open;
    panel.hidden = !open;
    held.clear();
    if (source?.sim?.emg) source.clenchOff();
    if (open && document.pointerLockElement === view) document.exitPointerLock?.();
    panelNote.textContent = "";
    refreshKeys();
  }

  // 各關循環背景音樂。節拍遊戲／怪物追擊進行時先停掉，結束再繼續。
  const BGM = {
    bedroom: "/assets/audio/l1_bgm.mp3",
    corridor: "/assets/audio/l2_bgm.mp3",
    parlor: "/assets/audio/l3_bgm.mp3",
    altar: "/assets/audio/l4_bgm.mp3",
  };
  const MONSTER_BGM = "/assets/audio/l3_monster.mp3";
  let bgm = null;
  let bgmHeld = false;
  let monsterBgm = null;
  function startBgm() {
    const src = BGM[roomId];
    if (!src) return;
    bgm = track(new Audio(src));
    bgm.loop = true;
    bgm.play().catch(() => {});
  }
  function pauseBgm() {
    bgmHeld = true;
    bgm?.pause();
  }
  function resumeBgm() {
    bgmHeld = false;
    nudgeBgm();
  }
  function nudgeBgm() {
    if (!bgm || bgmHeld) return;
    bgm.volume = getVolume();
    if (bgm.paused) bgm.play().catch(() => {});
  }
  // 跪下後黑影浮現：改播怪物曲；祈禱擊退或被抓到再切回原本 BGM。
  function startMonsterBgm() {
    pauseBgm();
    if (!monsterBgm) {
      monsterBgm = track(new Audio(MONSTER_BGM));
      monsterBgm.loop = true;
    }
    monsterBgm.currentTime = 0;
    monsterBgm.volume = getVolume();
    monsterBgm.play().catch(() => {});
  }
  function stopMonsterBgm() {
    if (monsterBgm) {
      monsterBgm.pause();
      monsterBgm.currentTime = 0;
    }
    resumeBgm();
  }

  // 打開貓眼的那一下就播。必須寫在點擊當下，瀏覽器才允許出聲。
  function playPeepholeRecording() {
    const src = clueOf("peephole_p1")?.audio;
    if (!src) return;
    if (!doorClip) doorClip = track(new Audio(src));
    doorClip.muted = false;
    doorClip.volume = getVolume();
    doorClip.currentTime = 0;
    doorClip.play().catch(() => {});
  }
  function ensureAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audio) audio = new Ctx();
    if (audio.state === "suspended") audio.resume();
    return audio;
  }
  function tone(freq, dur, type, volume) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const loud = volume * getVolume();
      if (loud <= 0) return;
      gain.gain.value = loud;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.stop(ctx.currentTime + dur);
    } catch { /* 瀏覽器還沒允許出聲 */ }
  }
  function heartbeat(volume) { tone(48, 0.18, "sine", 0.05 * volume); tone(90, 0.08, "triangle", 0.03 * volume); }
  function chime() { tone(520, 0.35, "sine", 0.04); }
  function sting() { tone(70, 0.45, "sawtooth", 0.06); }
  function scrape() {
    tone(70, 0.3, "sine", 0.08);
    setTimeout(() => tone(240, 0.45, "sawtooth", 0.025), 180);
  }
  // 玄關：門外很輕的啜泣
  function sob() {
    tone(300, 0.5, "sine", 0.022);
    setTimeout(() => tone(255, 0.45, "sine", 0.018), 620);
  }

  act.addEventListener("click", (e) => {
    e.stopPropagation();
    if (roomId === "corridor") {
      const spot = rhythm.target(pose, flags);
      if (spot === "hole") { reachHole(); return; }
      if (spot === "wall" && clues.has("pencil")) { scribble(); return; }
      if (spot === "panel" && !flags.lid) { openSheet("lid"); return; }
      if (spot === "panel" && !flags.beat) { startRhythm(); return; }
      if (spot === "panel") { openScreenDesktop(); return; }
      return;
    }
    if (roomId === "parlor") {
      const spot = lastTarget;
      if (spot === "cushion" && !flags.hid) { kneelDown(); return; }
      if (spot === "burner") { touchBurner(); return; }
      if (spot === "incense" && !clues.has("incense")) { openSheet("incensePot"); return; }
      if (spot === "candle" && flags.holding === "incense" && !flags.incenseLit) { lightIncense(); return; }
      if (spot === "drawer") { openSheet("altarDrawer"); return; }
      if (spot === "diary") {
        // 撿起來看；要「收進背包」才會從桌底下消失
        tone(700, 0.08, "triangle", 0.02);
        openClueDetail("mother_diary");
        return;
      }
      if (spot === "tv") { playTv(); return; }
      if (spot === "back") { leaveBy("back"); return; }
      if (chase.TOUCH_TEXT[spot]) showToast(chase.TOUCH_TEXT[spot], 3600);
      return;
    }
    if (roomId === "altar") {
      const spot = gate.target(pose, aim(pose));
      if (spot === "painting") { openClueDetail("foyer_painting"); return; }
      if (spot === "back") { leaveBy("south"); return; }
      if (!flags.green && spot === "lock") openLock();
      return;
    }
    openCurrent();
  });

  // 按「開門」走出去（玄關回客廳、客廳回走廊）：門開的聲音，再換場景
  function leaveBy(dir) {
    const exit = spec.exits.find((item) => item.dir === dir);
    if (!exit || leaving) return;
    if (level.canExit && !level.canExit(flags, dir)) return;
    leaving = true;
    tone(140, 0.25, "sawtooth", 0.012);
    const next = exit.at || (LEVELS[exit.to] || LEVELS.bedroom).meta.arrive;
    onEnter(snapshot({ roomId: exit.to, ...next }));
  }

  function openCurrent() {
    const spot = bedroom.target(pose, flags, aim(pose));
    if (spot === "switch") { flickSwitch(); return; }
    if (spot === "door") { openPeephole(); return; }
    if (spot === "paper") {
      if (flags.charm && !flags.stuck) stickCharm();
      else openSheet("paper");
      return;
    }
    if (spot === "window") { ui.flip = false; openSheet("window"); return; }
    if (spot) openSheet(spot);
  }

  function onPointerDown(e) {
    nudgeBgm();
    if (e.target.closest("button") || menuOpen || sheetKind || overlayBusy || (roomId === "bedroom" && !flags.lit)) return;
    ensureAudio();
    if (roomId === "parlor" && lastTarget === "teapot" && !clues.has("photo_shard_2")) {
      const t = performance.now();
      if (t - teapotTap < 450) { teapotTap = 0; openTeapot(); } else { teapotTap = t; tone(2500, 0.025, "triangle", 0.012); }
    }
    view.setPointerCapture?.(e.pointerId);
    view.requestPointerLock?.()?.catch?.(() => {});   // 瀏覽器不讓鎖滑鼠時（例如不是真的點擊）就算了
  }
  function onPointerMove(e) {
    const locked = document.pointerLockElement === view;
    if (!locked && e.buttons !== 1) return;
    if (menuOpen || overlayBusy) return;
    pose.yaw -= (e.movementX || 0) * 0.0022;
    pose.pitch = clamp(pose.pitch - (e.movementY || 0) * 0.0014, -0.85, 0.65);   // 上下比左右鈍一點，比較不會晃
  }
  function onWheel(e) {
    if (menuOpen || sheetKind || overlayBusy) return;
    e.preventDefault();
    setZoom(zoom + (e.deltaY < 0 ? 0.15 : -0.15));
  }

  addEventListener("keydown", onKey);
  addEventListener("keyup", onKey);
  addEventListener("resize", onResize);
  view.addEventListener("pointerdown", onPointerDown);
  view.addEventListener("pointermove", onPointerMove);
  view.addEventListener("wheel", onWheel, { passive: false });
  gear.addEventListener("click", () => setMenu(!menuOpen));
  // 背包開著時再按一次就關掉；節奏遊戲、電腦桌面、離開房間的過場中不開
  bagBtn.addEventListener("click", () => {
    if (overlayBusy || leaving) return;
    if (sheetKind === "bag") {
      closeSheet();
      if (menuOpen) setMenu(false);
    } else openBag("");
  });
  saveBtn.addEventListener("click", () => { snapshot(); panelNote.textContent = "已存檔"; });
  resumeBtn.addEventListener("click", () => setMenu(false));
  leaveBtn.addEventListener("click", () => { snapshot(); onLeave(); });
  startBgm();
  view.focus();
  if (roomId === "parlor") {
    chase.paintMonster(built.monster, 0, false);
    if (clues.has("photo_shard_2")) built.photoCorner?.classList.add("taken");
    if (clues.has("mother_diary")) built.diary?.classList.add("taken");
    built.shade?.classList.toggle("show", mood.shade === "show");
    // 門口的黑影：站一下子就自己散掉（用實際的時間，不受畫面更新快慢影響）
    if (mood.shade === "show") {
      // 一進門：低沉、互相打架的兩個音，加一絲很高的耳鳴
      tone(55, 1.3, "sawtooth", 0.05);
      tone(58.3, 1.3, "sawtooth", 0.04);
      tone(1760, 0.7, "sine", 0.006);
      view.classList.add("shade-dip");   // 燭光一起暗一下
      setTimeout(() => view.classList.remove("shade-dip"), 260);
      setTimeout(() => { if (running) vanishShade(); }, chase.SHADE_S * 1000);
    }
  }
  paint(look(pose), false, false, "", false);
  requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      held.clear();
      clearTimeout(blinkFlashTimer);
      stopMedia();
      rhythmSession?.stop();
      desktopSession?.stop();
      pauseBgm();
      bgm = null;
      if (monsterBgm) {
        monsterBgm.pause();
        monsterBgm = null;
      }
      dropSig.forEach((drop) => drop());
      removeEventListener("keydown", onKey);
      removeEventListener("keyup", onKey);
      removeEventListener("resize", onResize);
      view.removeEventListener("wheel", onWheel);
      if (source?.sim?.emg) source.clenchOff();
      if (document.pointerLockElement === view) document.exitPointerLock?.();
    },
  };
}

// 畫面下方的提示：只在句子之間換行，不把一句話從中間切開。整句放得下就留在同一行，
// 放不下就整句移到下一行；一句本身就比畫面寬時，才在逗號之類的地方斷。
// 句點只留在同一行的兩句之間：整段最後的句點拿掉，換行處上一句結尾的句點也不顯示（markLineEnds）。
function setPromptText(el, text) {
  el.replaceChildren();
  const sentences = text.replace(/。+$/, "").match(/[^。！？]+[。！？」』）]*|[。！？]+/g) || [];
  for (const sentence of sentences) {
    const s = document.createElement("span");
    s.className = "sentence";
    const body = sentence.endsWith("。") ? sentence.slice(0, -1) : sentence;
    for (const clause of body.match(/[^，、；：]+[，、；：]?|[，、；：]/g) || []) {
      const c = document.createElement("span");
      c.className = "clause";
      c.textContent = clause;
      s.append(c);
    }
    if (body !== sentence) {
      const mark = document.createElement("span");
      mark.className = "end-mark";
      mark.textContent = "。";
      s.append(mark);
    }
    el.append(s);
  }
  requestAnimationFrame(() => markLineEnds(el));
}
// 找出每一行最後一句，把它的句點拿掉（連寬度一起拿掉，兩行才會各自置中）。
// 先把句點都放回來量一次換行位置，再藏行尾的，避免上一次的結果影響這一次的判斷；
// 行尾後面補一個換行，免得句點拿掉後空出的寬度剛好讓下一句擠回同一行（變成兩句之間沒有句點）。
function markLineEnds(el) {
  el.querySelectorAll("br.line-break").forEach((br) => br.remove());
  const parts = [...el.querySelectorAll(".sentence")];
  parts.forEach((s) => s.classList.remove("line-end"));
  const ends = parts.map((s, i) => {
    const next = parts[i + 1];
    return !next || next.offsetTop > s.offsetTop + 2;
  });
  parts.forEach((s, i) => {
    s.classList.toggle("line-end", ends[i]);
    if (ends[i] && parts[i + 1]) {
      const br = document.createElement("br");
      br.className = "line-break";
      s.after(br);
    }
  });
}

function head(text) {
  const node = document.createElement("h2");
  node.textContent = text;
  return node;
}
function note(text) {
  const node = document.createElement("p");
  node.className = "sheet-note";
  node.textContent = text;
  return node;
}
function press(text, onClick) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "btn";
  node.textContent = text;
  node.addEventListener("click", onClick);
  return node;
}
function fig(who) {
  const node = document.createElement("i");
  node.className = `person ${who}`;
  return node;
}
function actions(...nodes) {
  const row = document.createElement("div");
  row.className = "sheet-actions";
  row.append(...nodes);
  return row;
}
function meter(label) {
  const row = document.createElement("div");
  row.className = "meter";
  const name = document.createElement("span");
  name.textContent = label;
  const track = document.createElement("i");
  const fill = document.createElement("b");
  const tick = document.createElement("u");     // 判定門檻的刻線（只有腦波條會用到）
  tick.hidden = true;
  track.append(fill, tick);
  row.append(name, track);
  return { row, fill, name, tick };
}
function button(text) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "btn";
  node.textContent = text;
  return node;
}
function normalize(id) {
  if (id === "entrance") return "bedroom";
  return LEVELS[id] ? id : "bedroom";
}
