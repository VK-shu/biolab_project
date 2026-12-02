// 第一人稱殼：四關由 levels/ 各自負責建場與通關條件。
// 模擬與實機同一套判斷；模擬用 F／R／空白，實機走 EMG／EEG／眨眼事件。

import { writeSave } from "./save.js";
import { FLOW, LEVELS, roomTitle as titleOf } from "./levels/registry.js";
import * as bedroom from "./levels/01_bedroom/index.js";
import * as rhythm from "./levels/02_rhythm/index.js";
import * as chase from "./levels/03_chase/index.js";
import * as gate from "./levels/04_gate/index.js";
import { bindSignals, readSense } from "./shared/sense.js";
import { BOOKS, CLUES, HOMEWORK, P1_STORY, PYTHON_MANUAL, clueOf, renderClueMedia } from "./shared/clues.js";
import {
  EYE, HALF, M, SPEED, WALL, aim, axis, clamp, hits, look,
} from "./shared/space.js";

export function roomTitle(id) {
  return titleOf(id);
}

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
    stuck: !!save.flags?.stuck,
    door: !!save.flags?.door,
    lid: !!save.flags?.lid,       // 走廊螢幕的蓋子打開了
    beat: !!save.flags?.beat,
    hid: !!save.flags?.hid,
    caughtCount: Number(save.flags?.caughtCount || 0),
    // 玄關：green 是電子鎖的綠燈（""／"A"／"B"）、gateFails 是密碼輸錯次數、
    // baked 是三片碎片已經拼好並在客廳香爐上烤出字（客廳還沒做，先留著欄位）
    green: save.flags?.green || "",
    gateFails: Number(save.flags?.gateFails || 0),
    baked: !!save.flags?.baked,
  };
  const clues = new Set(Array.isArray(save.clues) ? save.clues : []);
  let activeMedia = null;
  function stopMedia() {
    activeMedia?.stop?.();
    activeMedia = null;
  }
  function collectClue(id) {
    if (!clueOf(id) || clues.has(id)) return false;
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
  gear.textContent = "設定";
  hud.append(title, clock, pocket, gear);
  const panel = document.createElement("div");
  panel.className = "settings-panel";
  panel.hidden = true;
  const bagBtn = button("背包");
  const saveBtn = button("存檔");
  const resumeBtn = button("繼續");
  const leaveBtn = button("離開");
  const panelNote = document.createElement("p");
  panelNote.className = "settings-note";
  panel.append(bagBtn, saveBtn, resumeBtn, leaveBtn, panelNote);
  const eegMeter = meter("腦波");
  const emgMeter = meter("握力");
  const sig = document.createElement("aside");
  sig.className = "sig";
  if (source?.sim?.eeg) eegMeter.name.textContent = "腦波 F/R";
  if (source?.sim?.emg) emgMeter.name.textContent = "握力 空白";
  const blinkTag = document.createElement("p");
  blinkTag.className = "sig-blink";
  blinkTag.textContent = roomId === "parlor" ? `眨眼：0 / ${chase.BLINK_LIMIT}` : "眨眼：待機";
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
    zoom = clamp(Math.round(next * 20) / 20, 0.75, 2.5);
    persp = Math.round((window.innerHeight / 2 / Math.tan(FOV_V / 2)) * zoom);
    view.style.perspective = `${persp}px`;
    zoomResetBtn.textContent = `${zoom.toFixed(1)}×`;
  }
  function onResize() { setZoom(zoom); }
  setZoom(1);
  zoomOutBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(zoom - 0.2); });
  zoomInBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(zoom + 0.2); });
  zoomResetBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(1); });

  root.replaceChildren(view, omen, gazeDot, cross, prompt, task, act, sheet, sig, hud, panel, zoomBar);

  const pose = {
    x: save.x ?? spec.arrive.x,
    z: save.z ?? spec.arrive.z,
    yaw: save.yaw ?? spec.arrive.yaw,
    pitch: save.pitch ?? spec.arrive.pitch,
  };
  // 可以走動的範圍：預設是房間內緣；長條形的房間用 meta.hx／hz，關卡也可以用 walkBounds(flags) 再收窄
  // （例如走廊兩端的鬼打牆，條件達成前走不過去）。
  const hx = spec.hx ?? HALF;
  const hz = spec.hz ?? HALF;
  function bounds() {
    const b = level.walkBounds?.(flags) || {};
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
    see: flags.seen ? 1 : 0,
    dial: 0,
    dialHold: 0,
    dialLocked: false,
    rhythm: flags.beat ? "done" : "",
    caught: false,
    passed: flags.hid,
    open: 0,          // 玄關：開門已經累積幾秒
    loud: false,      // 玄關：轉鎖時正在用力過頭
  };
  const DIAL_CONFIRM_S = 5.0;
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
      if (sheetKind === "stand" || sheetKind === "drawer") {
        if (!source?.sim?.eeg && ev?.data?.hard === false) {
          updateDialStatus(`偵測到輕眨（用力眨眼才切換位數，目前第 ${ui.activeDigit + 1} 位）`);
          return;
        }
        ui.activeDigit = (ui.activeDigit + 1) % ui.digits.length;
        syncDialDom();
        tone(660, 0.06, "sine", 0.03);
        return;
      }
      if (roomId !== "parlor" || sheetKind || caught || flags.hid) return;
      if (chase.onBlink(mood).caught) killedByBlinks();
      else chase.paintMonster(built.monster, mood.threat, flags.hid);
    }));
  }

  const ui = { digits: [0, 0, 0], activeDigit: 0, flip: false, lidDigits: [0, 0, 0], gateEntry: "", gateShake: false, gateOutside: "", gateHint: "" };
  let lampWasOff = false;   // 走廊頂燈上一幀是不是熄的（每熄一次喀一聲）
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
  let overlayBusy = false;
  // 玄關收尾：門全開之後不直接切結局，先讓鏡頭自己慢慢往門外推、畫面一路泛白
  let outro = null;

  // 走廊的節奏遊戲不再一進來就自動開始：要玩家自己按「開始節奏」（之後改成點牆上的螢幕）。
  // 這一下點擊也讓瀏覽器允許播放音樂。剛踏進走廊時，身後的房門砰一聲自己鎖上。
  if (roomId === "corridor" && !flags.beat) {
    setTimeout(() => { if (running) { tone(52, 0.45, "sine", 0.16); tone(110, 0.12, "triangle", 0.05); } }, 250);
  }
  // 剛走進玄關：門外本來就有很輕的啜泣聲。只是氣氛，不是關卡。
  if (roomId === "altar" && !flags.green) {
    setTimeout(() => {
      if (!running) return;
      sob();
      if (!sheetKind) { announced = ""; prompt.textContent = gate.ARRIVE_LINE; }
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
    const frozen = !!outro || menuOpen || sheetKind || overlayBusy || (roomId === "bedroom" && !flags.lit);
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
    mood.age = (mood.age || 0) + dt;   // 進這個房間多久了（剛進來時的提示用）
    if (!hits(nx, pose.z, spec.solids)) pose.x = nx;
    if (!hits(pose.x, nz, spec.solids)) pose.z = nz;
    // 收尾的鏡頭要穿過門口走到門外，所以放在走動與邊界夾限之後，直接覆寫 pose
    const outroDone = outro ? tickOutro(dt) : false;
    world.style.transform = `translateZ(${persp}px) rotateX(${pose.pitch}rad) rotateY(${pose.yaw}rad) translate3d(${-pose.x * M}px, ${EYE * M}px, ${-pose.z * M}px)`;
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
      : roomId === "corridor" ? rhythm.target(pose)
        : roomId === "altar" ? gate.target(pose, gaze) : "";
    let changed = false;

    if (roomId === "bedroom" && !sheetKind) {
      if (!flags.read) {
        mood.ink = clamp(mood.ink + (focusing ? dt / 3.2 : -dt / 5), 0, 1);
        if (mood.ink >= 1) { flags.read = true; changed = true; }
      } else if (!flags.lit) {
        mood.grip = gripping ? mood.grip + dt : 0;
        if (mood.grip >= 1) { flags.lit = true; changed = true; chime(); }
      } else if (flags.stuck && flags.seen && target === "door" && gripping) {
        mood.push = clamp(mood.push + dt / 1.25, 0, 1);
        if (mood.push >= 1 && !flags.door) { flags.door = true; changed = true; }
      } else if (!gripping) {
        mood.push = Math.max(0, mood.push - dt);
      }
    }

    if (sheetKind === "door" && !flags.seen && focusing) {
      mood.see = clamp(mood.see + dt / 2.4, 0, 1);
      if (mood.see >= 1) {
        flags.seen = true;
        collectClue("peephole_p1");
        changed = true;
        scrape();
        renderDoor();
      }
    } else if (sheetKind !== "door" && !flags.seen) {
      mood.see = Math.max(0, mood.see - dt / 3);
    }

    const onDial = sheetKind === "stand" || sheetKind === "drawer";
    if (onDial) {
      if (gripping) {
        if (!mood.dialLocked) {
          mood.dialHold += dt;
          mood.dial = Math.min(1, mood.dialHold / DIAL_CONFIRM_S);
          updateDialStatus(`用力中：${mood.dialHold.toFixed(1)} / ${DIAL_CONFIRM_S.toFixed(0)} 秒（放開＝數字 +1，滿 5 秒＝確認解鎖）`);
          if (mood.dialHold >= DIAL_CONFIRM_S) {
            mood.dialLocked = true;
            mood.dialHold = 0;
            mood.dial = 0;
            tryLock();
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
        updateDialStatus(`目前位置：第 ${ui.activeDigit + 1} 位（眨眼切位 · 短握 +1 · 連握 5 秒解鎖）`);
      }
    } else {
      mood.dial = 0;
      mood.dialHold = 0;
      mood.dialLocked = false;
    }

    if (roomId === "parlor") {
      if (!flags.hid && !caught && !overlayBusy) {
        const result = chase.tick(mood, {
          dt,
          relaxing,
          frozen: menuOpen || sheetKind,
        });
        if (result.passed) {
          flags.hid = true;
          changed = true;
          chime();
        }
        if (mood.threat > 0.2 && now > nextBeat) {
          heartbeat(0.4 + mood.threat * 0.8);
          nextBeat = now + (mood.threat > 0.7 ? 420 : 780);
        }
      }
      chase.paintMonster(built.monster, mood.threat, flags.hid);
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
      };
      const exit = spec.exits.find((item) => atExit[item.dir]);
      if (exit) {
        const allowed = level.canExit ? level.canExit(flags, exit.dir) : true;
        if (allowed) {
          leaving = true;
          if (exit.to === "ending") {
            goEnding(gate.endingKind(flags));
          } else {
            const next = (LEVELS[exit.to] || LEVELS.bedroom).meta.arrive;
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
    view.classList.toggle("drawer-open", roomId === "bedroom" && flags.charm);
    view.classList.toggle("cloth-lifted", roomId === "bedroom" && flags.photo);
    // 走廊：蓋子掀開；頂燈用閃法打出蓋子的密碼，熄的時候整條走廊跟著黑，每熄一下有很輕的喀聲
    view.classList.toggle("lid-open", roomId === "corridor" && flags.lid);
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
    pocket.textContent = heldItems.join(" · ");
    const mark = view.querySelector(".door-mark.green");
    if (mark) mark.classList.toggle("on", flags.stuck);
    const northDoor = view.querySelector(".door.north");
    if (roomId === "bedroom" && northDoor) {
      const z = -HALF * M + 14;
      northDoor.style.transform = flags.door
        ? `translate(-50%, -108%) translateX(130px) translateZ(${z}px)`
        : `translate(-50%, -108%) translateZ(${z}px)`;
    }

    let line = "";
    if (roomId === "bedroom") line = bedroom.line(flags, mood, target, focusing, source);
    else if (roomId === "corridor") line = rhythm.line(flags, mood, target);
    else if (roomId === "parlor") line = chase.line(flags, mood, relaxing, [...clues]);
    else line = gate.line(flags, mood, target);

    let actLabel = "";
    if (roomId === "bedroom") actLabel = bedroom.actLabel(flags, target);
    else if (roomId === "corridor") {
      if (target === "panel" && !flags.lid) actLabel = "查看螢幕的蓋子";
      else if (target === "panel" && !flags.beat) actLabel = "觸碰螢幕";
      else if (flags.beat && !clues.has("corridor_note")) actLabel = "查看走廊紙條";
    } else if (roomId === "parlor" && flags.hid) {
      // 暫時的做法：三片碎片都先放在客廳讓玩家撿，好結局才測得到。
      // 之後走廊的牆洞、客廳的茶壺與香爐各自做好之後，這段就拆掉。
      const next = gate.SHARDS.find((id) => !clues.has(id));
      if (next) actLabel = `撿取全家福碎片（${"一二三"[gate.SHARDS.indexOf(next)]}）`;
    } else if (roomId === "altar") {
      actLabel = gate.actLabel(flags, target);
    }
    act.hidden = !actLabel || !!sheetKind || overlayBusy;
    if (actLabel) act.textContent = actLabel;
    if (line !== announced) {
      announced = line;
      prompt.textContent = line;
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
      blinkTag.textContent = flags.hid ? "眨眼：已安全" : `眨眼：${mood.blinks} / ${chase.BLINK_LIMIT}`;
    }
    const need = roomId === "bedroom" ? bedroom.senseNeed(flags, sheetKind, target)
      : roomId === "corridor" ? rhythm.senseNeed(flags, mood)
        : roomId === "parlor" ? chase.senseNeed(flags)
          : gate.senseNeed(flags, target);
    sig.classList.toggle("need-eeg", !!need.eeg);
    sig.classList.toggle("need-emg", !!need.emg);
    let prog = null;
    if (roomId === "bedroom" && !flags.read) prog = mood.ink;
    else if (roomId === "bedroom" && !flags.lit) prog = Math.min(1, mood.grip);
    else if (sheetKind === "door" && !flags.seen) prog = mood.see;
    else if (sheetKind === "stand" || sheetKind === "drawer") prog = mood.dial;
    else if (need.emg && target === "door") prog = mood.push;
    else if (roomId === "parlor" && mood.pray > 0) prog = mood.pray / chase.PRAY_S;
    else if (roomId === "altar" && flags.green && mood.open > 0) prog = mood.open / gate.PUSH_S;
    task.hidden = prog == null || prog < 0.02;
    if (prog != null) taskFill.style.width = `${Math.round(prog * 100)}%`;
  }

  // 被怪物殺掉：退回客廳入口，眨眼次數歸零；累計達上限觸發壞結局。
  function killedByBlinks() {
    flags.caughtCount = (flags.caughtCount || 0) + 1;
    caught = true;
    mood.caught = true;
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
    }, 900);
  }

  function startRhythm() {
    if (flags.beat || overlayBusy) return;
    overlayBusy = true;
    mood.rhythm = "play";
    announced = "";
    held.clear();
    if (source?.sim?.emg) source.clenchOff();
    rhythmSession = rhythm.openRhythm(root, source, {
      onPass() {
        flags.beat = true;
        mood.rhythm = "done";
        overlayBusy = false;
        rhythmSession = null;
        snapshot();
        chime();
        announced = "";
      },
      onLeave() {
        overlayBusy = false;
        rhythmSession = null;
        mood.rhythm = "";
        announced = "";
      },
      onSkip() {
        rhythmSession = null;
        quickPass();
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
        closeSheet();
      },
    });
  }

  function openBag() {
    setMenu(false);
    sheetKind = "bag";
    sheet.hidden = false;
    announced = "";
    const owned = CLUES.filter((c) => clues.has(c.id));
    const list = document.createElement("div");
    list.className = "bag-list";
    if (!owned.length) {
      list.append(note("背包裡還沒有線索。探索各房間的物品、照片與錄音，就會自動收入這裡。"));
    } else {
      for (const c of owned) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "bag-item";
        item.innerHTML = `<small>${c.level}</small><b>${c.title}</b><span>${c.summary}</span>`;
        item.addEventListener("click", () => openClueDetail(c.id, true));
        list.append(item);
      }
    }
    fillSheet(
      [head(`背包（${owned.length} / ${CLUES.length}）`), list],
      [press("關閉背包", closeSheet)],
    );
  }

  function openClueDetail(id, fromBag = false, onBack = null) {
    const clue = clueOf(id);
    if (!clue) return;
    if (id === "python_manual") { renderManual(fromBag ? true : null); return; }
    if (id === "homework") { renderHomework(fromBag ? true : null); return; }
    if (BOOKS.some((b) => b.id === id)) { renderBook(id, fromBag ? true : null); return; }
    collectClue(id);
    sheetKind = "clue";
    sheet.hidden = false;
    announced = "";
    const bits = [head(clue.title), note(clue.level)];
    const media = renderClueMedia(clue);
    bits.push(media.el);
    for (const para of clue.text.split("\n\n")) {
      bits.push(note(para));
    }
    const buttons = [];
    if (fromBag) buttons.push(press("返回背包", openBag));
    else if (onBack) buttons.push(press("返回玄關", onBack));
    buttons.push(press("關閉", closeSheet));
    fillSheet(bits, buttons);
    activeMedia = media;
  }

  function openSheet(kind) {
    sheetKind = kind;
    sheet.hidden = false;
    announced = "";
    if (kind === "door") renderDoor();
    else if (kind === "window" || kind === "photo") renderPhoto();
    else if (kind === "stand" || kind === "drawer") renderDrawer();
    else if (kind === "lid") renderLid();
    else if (kind === "shelf") renderShelf();
    else renderDesk();
  }
  // 走廊螢幕的蓋子：三位數密碼鎖，點數字轉動，按「打開」試。密碼藏在頂燈的閃法裡。
  function renderLid() {
    const dial = document.createElement("div");
    dial.className = "dial";
    ui.lidDigits.forEach((n, i) => {
      const key = document.createElement("button");
      key.type = "button";
      key.className = "digit";
      key.textContent = String(n);
      key.addEventListener("click", () => {
        ui.lidDigits[i] = (ui.lidDigits[i] + 1) % 10;
        key.textContent = String(ui.lidDigits[i]);
        dial.classList.remove("shake");
        tone(440, 0.04, "triangle", 0.02);
      });
      dial.append(key);
    });
    fillSheet(
      [
        head("螢幕的蓋子"),
        note("蓋子是塑膠的，邊緣用螺絲鎖死在牆上，正面掛著一個三位數的密碼鎖。頭頂的燈一直斷斷續續地閃。"),
        dial,
        note("點數字可以轉動。"),
      ],
      [press("打開", () => tryLid(dial)), press("放下", closeSheet)],
    );
  }
  function tryLid(dial) {
    if (ui.lidDigits.join("") === rhythm.LID_CODE) {
      flags.lid = true;
      snapshot();
      closeSheet();
      tone(1800, 0.03, "square", 0.03);
      setTimeout(() => chime(), 120);
      return;
    }
    dial.classList.remove("shake");
    void dial.offsetWidth;
    dial.classList.add("shake");
    sting();
  }
  function closeSheet() {
    stopMedia();
    sheetKind = "";
    sheet.hidden = true;
    sheet.replaceChildren();
    announced = "";
  }
  function fillSheet(nodes, buttons) {
    stopMedia();
    const body = document.createElement("div");
    body.className = "sheet-body";
    body.append(...nodes);
    sheet.replaceChildren(body, actions(...buttons));
  }
  function renderDoor() {
    const bits = [head("房門"), eyeBox()];
    if (flags.seen) {
      // 劇情 p1：黑影拖過 → 很輕的孩童聲音慢慢浮現 → 主角的獨白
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
    let media = null;
    if (flags.seen) {
      media = renderClueMedia(clueOf("peephole_p1"));
      bits.push(media.el);
    }
    const buttons = [];
    if (flags.charm && !flags.stuck) buttons.push(press("把綠色符紙貼上", stickCharm));
    else if (flags.stuck && !flags.seen) bits.push(note("綠符貼上了。貓眼還沒看清楚。"));
    else if (flags.stuck && flags.seen) bits.push(note("符紙對上了。退回來，看著門，握緊把它推開。"));
    else bits.push(note("門從外面卡住。黃符上只寫著「才」。"));
    buttons.push(press("放下", closeSheet));
    fillSheet(bits, buttons);
    activeMedia = media;
  }
  function renderPhoto() {
    const card = document.createElement("div");
    card.className = ui.flip ? "portrait back" : "portrait";
    if (!ui.flip) {
      const sofa = document.createElement("i");
      sofa.className = "sofa";
      // 不認識的小孩：一手指著「我」，另一手比二朝照片右邊指（客廳茶几的方向、茶壺要點兩下的暗示）
      const stranger = fig("stranger");
      const toMe = document.createElement("i");
      toMe.className = "arm to-me";
      const two = document.createElement("i");
      two.className = "arm two";
      two.append(document.createElement("b"), document.createElement("b"));
      stranger.append(toMe, two);
      card.append(sofa, fig("dad"), fig("mom"), fig("me"), stranger);
    } else {
      const num = document.createElement("b");
      num.textContent = "20260605";
      const scribble = document.createElement("em");
      scribble.textContent = "pyth";
      card.append(num, scribble);
    }
    const media = renderClueMedia(clueOf("family_photo"));
    const buttons = [press(ui.flip ? "看正面" : "翻到背面", () => { ui.flip = !ui.flip; renderPhoto(); })];
    const bits = [head("全家福"), card, media.el];
    if (!flags.photo) {
      bits.splice(1, 0, note("掀開黑布，玻璃上貼滿了舊報紙。報紙和玻璃中間夾著一張照片。"));
      buttons.unshift(press("收進背包", () => {
        flags.photo = true;
        collectClue("family_photo");
        snapshot();
        closeSheet();
      }));
    } else {
      bits.push(note("已收入背包（可在「設定 → 背包」隨時查看）。"));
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
  function renderDrawer() {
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
    const status = note(`目前位置：第 ${ui.activeDigit + 1} 位（眨眼切位 · 短握 +1 · 連握 5 秒解鎖）`);
    status.className = "sheet-note dial-status";
    fillSheet(
      [
        head("床頭櫃密碼鎖"),
        note("眨眼（模擬 B）：切換密碼位置｜短握拳（模擬 空白）：數字 +1｜連續握拳 5 秒：確認解鎖。"),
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
    collectClue("homework");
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
    if (fromBag) buttons.push(press("返回背包", openBag));
    else buttons.push(press("返回書桌", () => openSheet("desk")));
    buttons.push(press("關閉", closeSheet));
    fillSheet([head("家庭作業"), paper], buttons);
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
  // 書櫃：塞滿了書，其中三本的書背特別舊，看得出常被拿出來。點書背就能讀。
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
      [head("書櫃"), note("滿滿一櫃子的書，大多是爸爸的。其中三本的書背磨得特別舊，看得出最近常被拿出來翻。"), spines, note("點書背可以翻開來看。")],
      [press("放下", closeSheet)],
    );
  }
  // 一本書的內頁：書的外觀一句、內文；有紅筆底線與潦草字跡的照樣畫出來；日記一天一段。
  function renderBook(id, fromBag) {
    const book = BOOKS.find((b) => b.id === id);
    if (!book) return;
    collectClue(id);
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
    if (book.end) {
      const p = document.createElement("p");
      p.className = "book-end";
      p.textContent = book.end;
      page.append(p);
    }
    const buttons = [];
    if (fromBag) buttons.push(press("返回背包", openBag));
    else buttons.push(press("放回書櫃", () => openSheet("shelf")));
    buttons.push(press("關閉", closeSheet));
    fillSheet([head(`《${book.title}》`), note(book.look), page], buttons);
  }
  function takePencil() {
    collectClue("pencil");
    tone(1400, 0.03, "triangle", 0.02);
    renderDesk(true);
  }
  // Python 手冊：教幾條語法，折角那頁是密碼切片的提示。從書桌開啟可返回書桌，從背包開啟可返回背包。
  function renderManual(fromBag) {
    collectClue("python_manual");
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
      if (item.hint) {
        const hint = document.createElement("p");
        hint.className = "py-hint";
        hint.textContent = item.hint;
        box.append(hint);
      }
      bits.push(box);
    }
    const buttons = [];
    if (fromBag) buttons.push(press("返回背包", openBag));
    else buttons.push(press("返回書桌", () => openSheet("desk")));
    buttons.push(press("關閉", closeSheet));
    fillSheet(bits, buttons);
  }
  function tryLock() {
    if (ui.digits.join("") === "260") {
      flags.charm = true;
      collectClue("green_charm");
      snapshot();
      chime();
      closeSheet();
      announced = "";
      prompt.textContent = "抽屜開了。裡面是一張綠色符紙，寫著「开」（已收入背包）。";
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
  // 門邊的電燈開關：喀喀兩聲，燈不會亮（提示文字由 bedroom.line 依 mood.switchTries 換掉）
  function flickSwitch() {
    mood.switchTries = (mood.switchTries || 0) + 1;
    tone(2400, 0.015, "square", 0.02);
    setTimeout(() => tone(2100, 0.015, "square", 0.02), 110);
  }
  function stickCharm() {
    flags.stuck = true;
    snapshot();
    chime();
    renderDoor();
  }
  function eyeBox() {
    const eye = document.createElement("div");
    eye.className = "eye";
    eye.style.setProperty("--see", String(mood.see));
    const dot = document.createElement("i");
    dot.className = "dot";
    const shade = document.createElement("i");
    shade.className = flags.seen ? "shade passed" : "shade";
    eye.append(dot, shade);
    return eye;
  }

  // 開發用快速通關（按 P，任何狀態都可用）：直接通過目前關卡並進下一關；
  // 最後一關（大門）直接進結局（線索齊全為好結局，否則為普通結局）。
  function quickPass() {
    if (leaving) return;
    if (menuOpen) setMenu(false);
    if (sheetKind) closeSheet();
    if (rhythmSession) { rhythmSession.stop(); rhythmSession = null; }
    overlayBusy = false;
    held.clear();
    leaving = true;
    if (roomId === "bedroom") {
      Object.assign(flags, { read: true, lit: true, charm: true, seen: true, stuck: true, door: true });
    } else if (roomId === "corridor") {
      flags.lid = true;
      flags.beat = true;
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
    const k = e.key.toLowerCase();
    if (k === "p" && e.type === "keydown" && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      quickPass();
      return;
    }
    if (k === "escape") {
      e.preventDefault();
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
      gain.gain.value = volume;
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
      const spot = rhythm.target(pose);
      if (spot === "panel" && !flags.lid) { openSheet("lid"); return; }
      if (spot === "panel" && !flags.beat) { startRhythm(); return; }
      if (flags.beat && !clues.has("corridor_note")) { openClueDetail("corridor_note"); return; }
      return;
    }
    if (roomId === "parlor" && flags.hid) {
      const next = gate.SHARDS.find((id) => !clues.has(id));
      if (next) openClueDetail(next);
      return;
    }
    if (roomId === "altar") {
      const spot = gate.target(pose, aim(pose));
      if (spot === "painting") { openClueDetail("foyer_painting"); return; }
      if (!flags.green && spot === "lock") openLock();
      return;
    }
    openCurrent();
  });

  function openCurrent() {
    const spot = bedroom.target(pose, flags, aim(pose));
    if (spot === "switch") { flickSwitch(); return; }
    if (spot === "door" && flags.seen && flags.charm && !flags.stuck) { stickCharm(); return; }
    if (spot === "window") { ui.flip = false; openSheet("window"); return; }
    if (spot) openSheet(spot);
  }

  function onPointerDown(e) {
    if (e.target.closest("button") || menuOpen || sheetKind || overlayBusy || (roomId === "bedroom" && !flags.lit)) return;
    ensureAudio();
    view.setPointerCapture?.(e.pointerId);
    view.requestPointerLock?.();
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
  bagBtn.addEventListener("click", openBag);
  saveBtn.addEventListener("click", () => { snapshot(); panelNote.textContent = "已存檔"; });
  resumeBtn.addEventListener("click", () => setMenu(false));
  leaveBtn.addEventListener("click", () => { snapshot(); onLeave(); });
  view.focus();
  if (roomId === "parlor") chase.paintMonster(built.monster, mood.threat, flags.hid);
  paint(look(pose), false, false, "", false);
  requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      held.clear();
      clearTimeout(blinkFlashTimer);
      stopMedia();
      rhythmSession?.stop();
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
