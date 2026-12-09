// 正式遊戲的入口。訊號測試在 lab.html，不跟這份選單混在一起。

import { connect } from '../signal.js';
import { clearSave, loadSave, writeSave } from './save.js';
import { mountRoom, roomTitle } from './room.js';
import { ENDINGS, PROLOGUE } from './shared/clues.js';
import { FLOW, LEVELS } from './levels/registry.js';

// 新的一局從臥室的起始位置與視角開始
const FRESH = { roomId: "bedroom", ...LEVELS.bedroom.meta.arrive, loops: 0, ending: null, endingCause: null, flags: {}, clues: [] };

const app = document.getElementById("app");
// 校正項目分四組，可以只勾其中幾組重測（沒勾的沿用校正檔裡原本的值）。
const GROUPS = [
  { id: "emg", need: "emg", label: "肌電（握拳）" },
  { id: "blink", need: "eeg", label: "用力眨眼（密碼鎖）" },
  { id: "soft", need: "eeg", label: "自然眨眼（怪物追擊）" },
  { id: "eeg", need: "eeg", label: "腦波（放鬆／專注）" },
];
const STEPS = [
  { group: "emg", part: "emg_rest", need: "emg", seconds: 5, title: "手臂放鬆", text: "手不要用力。" },
  { group: "emg", part: "emg_grip", need: "emg", seconds: 5, title: "最大力握拳", text: "用最大力氣握住。", grip: true },
  { group: "blink", part: "blink_rest", need: "eeg", seconds: 8, title: "睜眼，先不要眨", text: "眼睛自然張開。" },
  { group: "blink", part: "blink", need: "eeg", seconds: 12, title: "用力眨眼五次", text: "在這段時間裡明顯地眨五下。" },
  { group: "soft", part: "blink_soft", need: "eeg", seconds: 12, title: "自然眨眼五次", text: "像平常那樣輕輕眨，不用用力；大約每兩秒一次，眨五下。" },
  { group: "eeg", part: "eeg_relax", need: "eeg", seconds: 22, title: "閉眼放鬆", text: "閉上眼睛，什麼都不要想。" },
  { group: "eeg", part: "eeg_idle", need: "eeg", seconds: 16, title: "睜眼放空（不專注）", text: "自然睜開眼睛隨意看，不要特別盯著某一點。" },
  { group: "eeg", part: "eeg_focus", need: "eeg", seconds: 22, title: "盯著紅點專注", text: "視線鎖死下方紅點，專心數自己的呼吸。", fixate: true },
];

let info = null;
let source = null;
let room = null;

async function cmd(body) {
  const r = await fetch("/cmd", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({ ok: false, error: "沒有回應" }));
  if (!r.ok || data.ok === false) throw new Error(data.error || "校正沒有完成");
  return data;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// 存檔時間：存的是 UTC 的 ISO 字串，選單上要換成這台電腦的當地時間
function savedLabel(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `，存於 ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function showMenu() {
  room?.stop();
  room = null;
  const save = loadSave();
  const root = el("section", "title-screen");
  const title = el("h1", "game-title");
  for (const ch of "異變之家") title.append(el("span", null, ch));
  const panel = el("div", "menu-panel");
  panel.append(el("p", "eyebrow", "第一人稱"));
  const start = el("button", "btn primary", "開始遊戲");
  start.type = "button";
  const cont = el("button", "btn", "繼續遊戲");
  cont.type = "button";
  cont.disabled = !save;
  const cal = el("button", "btn", "校正");
  cal.type = "button";
  const lab = el("a", "btn ghost", "訊號測試");
  lab.href = "lab.html";
  panel.append(start, cont, cal, lab);
  panel.append(el("p", "menu-note", save
    ? `上次玩到${save.roomId === "ending" ? "結局" : roomTitle(save.roomId)}${savedLabel(save.savedAt)}`
    : "臥室 → 走廊 → 客廳 → 玄關。按鈕用鍵盤：C、D 選，Q 按下；E 背包、Esc 設定。沒接生醫訊號時用鍵盤模擬：F 專注、R 放鬆、空白 握拳、B 眨眼。"));
  root.append(title, panel);
  app.replaceChildren(root);
  const begin = () => {
    clearSave();
    const player = save?.player || "p01";
    const fresh = writeSave({ ...FRESH, player });
    showOpeningVideos(() => showPrologue(() => enterRoom(fresh)));
  };
  // 已經有存檔時先問一聲。用畫面裡的確認框，不用瀏覽器的 confirm（鍵盤 C、D、Q 才按得到）
  start.addEventListener("click", () => {
    if (!save) { begin(); return; }
    const box = el("div", "kb-modal");
    const yes = el("button", "btn primary", "開始新的一局");
    yes.type = "button";
    const no = el("button", "btn", "取消");
    no.type = "button";
    const row = el("div", "actions");
    row.append(yes, no);
    box.append(el("p", null, "開始新的一局會蓋過目前的存檔。"), row);
    root.append(box);
    yes.addEventListener("click", () => { box.remove(); begin(); });
    no.addEventListener("click", () => box.remove());
  });
  cont.addEventListener("click", () => enterRoom(loadSave()));
  const named = info?.profile && !String(info.profile).startsWith("_") ? info.profile : "p01";
  cal.addEventListener("click", () => showCalibrate(save?.player || named));
}

// 開場影片：按「開始遊戲」之後依序播 assets/videos/1.mp4、2.mp4、3.mp4，全部播完才接背景故事文字。
// 點「跳過」或按 Esc 直接跳到文字；某一段載不到就跳下一段，不會卡住。「繼續遊戲」不播。
const OPENING_VIDEOS = ["/assets/videos/1.mp4", "/assets/videos/2.mp4", "/assets/videos/3.mp4"];

function showOpeningVideos(done) {
  room?.stop();
  room = null;
  const root = el("section", "opening-video");
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  const skip = el("button", "btn ghost prologue-skip", "跳過");
  skip.type = "button";
  root.append(video, skip);
  app.replaceChildren(root);
  let index = -1;
  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    removeEventListener("keydown", onKey);
    video.pause();
    root.classList.add("fade-out");
    setTimeout(done, 900);
  }
  function playNext() {
    if (finished) return;
    index += 1;
    if (index >= OPENING_VIDEOS.length) { finish(); return; }
    video.src = OPENING_VIDEOS[index];
    video.play().catch(() => {
      // 被瀏覽器擋下有聲自動播放時改成靜音再試一次；還是不行就跳下一段
      if (finished) return;
      video.muted = true;
      video.play().catch(playNext);
    });
  }
  function onKey(e) { if (e.key === "Escape") { e.preventDefault(); finish(); } }
  video.addEventListener("ended", playNext);
  video.addEventListener("error", playNext);
  skip.addEventListener("click", finish);
  addEventListener("keydown", onKey);
  playNext();
}

// 開場的背景故事：一頁一頁顯示，段落依序浮現。按 Q（或點一下、空白鍵、Enter、→）：還在浮現就全部顯示，
// 已經顯示完就換下一頁；右上角可以跳過。最後一頁的「驚醒」之後淡出，接著醒在全黑的臥室。
function showPrologue(done) {
  room?.stop();
  room = null;
  const root = el("section", "prologue");
  root.dataset.kb = "off";   // 開場故事自己處理按鍵：Q（或空白鍵）繼續、Esc 跳過
  const skip = el("button", "btn ghost prologue-skip", "跳過");
  skip.type = "button";
  const stage = el("div", "prologue-page");
  const hint = el("p", "prologue-hint", "按 Q 繼續　Esc 跳過");
  root.append(stage, skip, hint);
  app.replaceChildren(root);
  let page = -1;
  let timers = [];
  let finished = false;
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const reveal = (node, delay) => {
    node.classList.add("waiting");
    timers.push(setTimeout(() => node.classList.remove("waiting"), delay));
  };
  function show(i) {
    clearTimers();
    page = i;
    const spec = PROLOGUE[i];
    stage.replaceChildren();
    stage.className = spec.rules ? "prologue-page rules" : "prologue-page";
    let delay = 150;
    if (spec.title) {
      const t = el("h2", "prologue-title", spec.title);
      stage.append(t);
      reveal(t, delay);
      delay += 700;
    }
    for (const text of spec.lines || []) {
      const p = el("p", "prologue-line", text);
      stage.append(p);
      reveal(p, delay);
      delay += 1100;
    }
    if (spec.rules) {
      const list = el("ol", "prologue-rules");
      for (const rule of spec.rules) {
        const li = el("li", null, rule);
        list.append(li);
        reveal(li, delay);
        delay += 1300;
      }
      stage.append(list);
    }
    if (spec.end) {
      const e = el("p", "prologue-end", spec.end);
      stage.append(e);
      reveal(e, delay + 600);
    }
  }
  function finish() {
    if (finished) return;
    finished = true;
    clearTimers();
    removeEventListener("keydown", onKey);
    root.classList.add("fade-out");
    setTimeout(done, 900);
  }
  function next() {
    const waiting = stage.querySelectorAll(".waiting");
    if (waiting.length) {   // 還在一段一段浮現：先全部顯示
      clearTimers();
      waiting.forEach((n) => n.classList.remove("waiting"));
      return;
    }
    if (page + 1 < PROLOGUE.length) show(page + 1);
    else finish();
  }
  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); finish(); return; }
    if (e.key === "q" || e.key === "Q" || e.key === " " || e.key === "Enter" || e.key === "ArrowRight") { e.preventDefault(); next(); }
  }
  root.addEventListener("click", (e) => { if (e.target !== skip) next(); });
  skip.addEventListener("click", finish);
  addEventListener("keydown", onKey);
  show(0);
}

function enterRoom(save) {
  room?.stop();
  room = null;
  if (save.roomId === "ending") {
    showEnding(save);
    return;
  }
  app.replaceChildren();
  app.classList.add("in-room");
  room = mountRoom(app, save, {
    source,
    onLeave() {
      room?.stop();
      room = null;
      app.classList.remove("in-room");
      showMenu();
    },
    onEnter(latest) { enterRoom(latest); },
  });
}

function showCalibrate(playerName) {
  const root = el("section", "title-screen cal-screen");
  const panel = el("div", "menu-panel wide");
  panel.append(el("p", "eyebrow", "開局校正"));
  panel.append(el("h2", null, "先對上你的訊號"));
  const name = el("input", "name-field");
  name.value = String(playerName || "p01").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || "p01";
  name.maxLength = 32;
  name.setAttribute("aria-label", "玩家代號");
  panel.append(name);
  const status = el("p", "menu-note");
  const list = el("ol", "cal-steps");
  const available = STEPS.filter((step) => !info || info[step.need]);
  const groups = GROUPS.filter((g) => available.some((s) => s.group === g.id));
  const picked = new Set(groups.map((g) => g.id));
  let steps = available;
  let rows = [];
  if (!info) {
    status.textContent = "沒有連到電腦端。請先執行 python -m src.hub.web，校正結果才寫得進檔案。";
  } else if (!available.length) {
    status.textContent = "這次沒有接上肌電或腦波，沒有可以校正的項目。";
  } else {
    const named = info.profile && !String(info.profile).startsWith("_");
    status.textContent = named
      ? `目前已載入 ${info.profile}。勾選要重測的項目，沒勾的沿用原本的校正。`
      : "做完會存成個人校正檔，之後關卡直接沿用。可以只勾選要校正的項目。";
  }
  const go = el("button", "btn primary", "開始校正");
  go.type = "button";
  go.disabled = !info || !available.length;

  function rebuild() {
    steps = available.filter((s) => picked.has(s.group));
    rows = steps.map((step) => {
      const li = el("li");
      li.append(el("span", "mark"), el("span", null, `${step.title}　${step.seconds} 秒`));
      return li;
    });
    list.replaceChildren(...rows);
    go.disabled = !info || !steps.length;
  }
  const pickBox = el("div", "cal-pick");
  const pickInputs = groups.map((g) => {
    const label = el("label", "cal-pick-item");
    const box = el("input");
    box.type = "checkbox";
    box.checked = true;
    box.addEventListener("change", () => {
      if (box.checked) picked.add(g.id);
      else picked.delete(g.id);
      rebuild();
    });
    label.append(box, el("span", null, g.label));
    pickBox.append(label);
    return box;
  });
  rebuild();
  const back = el("button", "btn", "回選單");
  back.type = "button";
  const live = el("p", "cal-live", "準備好再按空白鍵，才會開始錄。");
  const focusTarget = el("div", "cal-target");
  focusTarget.hidden = true;
  focusTarget.append(el("i", "cal-dot"), el("span", null, "盯住這個紅點"));
  panel.append(status, ...(groups.length > 1 ? [pickBox] : []), list, focusTarget, live, go, back);
  root.append(panel);
  app.replaceChildren(root);

  let armed = false;
  let recording = false;
  let index = 0;
  let gone = false;

  function paintSteps() {
    rows.forEach((li, i) => {
      li.classList.toggle("done", i < index);
      li.classList.toggle("now", armed && i === index);
    });
  }

  function onSpace(e) {
    if (!armed || recording || gone || e.code !== "Space" || e.repeat) return;
    if (e.target === name) return;
    e.preventDefault();
    recordStep();
  }

  async function recordStep() {
    const step = steps[index];
    if (!step) return;
    recording = true;
    back.disabled = true;
    focusTarget.hidden = !step.fixate;
    const started = performance.now();
    live.textContent = `${step.title}　${step.text}`;
    const pending = cmd({ cmd: "cal_record", part: step.part, seconds: step.seconds, grip: !!step.grip });
    const timer = setInterval(() => {
      const left = Math.max(0, step.seconds - (performance.now() - started) / 1000);
      live.textContent = `${step.title}　剩下 ${left.toFixed(0)} 秒。${step.text}`;
    }, 200);
    try {
      await pending;
      clearInterval(timer);
      focusTarget.hidden = true;
      index += 1;
      paintSteps();
      if (index >= steps.length) {
        const done = await cmd({ cmd: "cal_finish" });
        if (info && done.info) {
          // 只更新有值的欄位，避免校正沒算出的項目（null）把原本的校正值蓋回預設
          for (const [k, v] of Object.entries(done.info)) {
            if (v !== null && v !== undefined) info[k] = v;
          }
        } else if (info && typeof done.eeg_focus_thr === "number") info.eeg_focus_thr = done.eeg_focus_thr;
        writeSave({ player: name.value.trim() || "p01" });
        const thrMsg = typeof done.eeg_focus_thr === "number"
          ? `（個人專注門檻已設為 ${Math.round(done.eeg_focus_thr * 100)}%）`
          : "";
        live.textContent = done.warnings?.length
          ? `${done.warnings.join(" ")} ${thrMsg}`
          : `校正已存好${thrMsg}，可以開始遊戲。`;
        armed = false;
        removeEventListener("keydown", onSpace);
      } else {
        const next = steps[index];
        focusTarget.hidden = !next.fixate;
        live.textContent = `這段完成。下一項是${next.title}。準備好按空白鍵。`;
      }
    } catch (err) {
      clearInterval(timer);
      focusTarget.hidden = true;
      live.textContent = `${err.message}　再按空白鍵重錄這一項。`;
    }
    recording = false;
    back.disabled = false;
  }

  back.addEventListener("click", () => {
    gone = true;
    removeEventListener("keydown", onSpace);
    showMenu();
  });
  go.addEventListener("click", async () => {
    if (armed || recording) return;
    go.disabled = true;
    name.disabled = true;
    pickInputs.forEach((box) => { box.disabled = true; });
    try {
      await cmd({ cmd: "cal_begin", name: name.value.trim() || "p01" });
    } catch (err) {
      live.textContent = err.message;
      go.disabled = false;
      name.disabled = false;
      pickInputs.forEach((box) => { box.disabled = false; });
      return;
    }
    armed = true;
    go.hidden = true;
    paintSteps();
    const first = steps[0];
    live.textContent = `${first.title}：${first.text}　按空白鍵開始`;
    addEventListener("keydown", onSpace);
  });
}

function showEnding(save) {
  app.classList.remove("in-room");
  const kind = ENDINGS[save.ending] ? save.ending : "normal";
  const spec = ENDINGS[kind];
  const loops = Math.max(1, save.loops || 1);
  const root = el("section", `title-screen ending ending-${kind}`);
  const panel = el("div", "menu-panel wide ending-panel");
  if (kind === "good") {
    // 好結局：那張臉被塗掉的異常全家福在陽光下燒掉
    const burn = el("img", "ending-art");
    burn.src = "/assets/images/ending_burning_photo.png";
    burn.alt = "在陽光下燒起來的異常全家福";
    panel.append(burn);
  } else if (kind === "bad") {
    // 壞結局：床頭櫃的電子鬧鐘停在 n:02:05，最前面的數字是輪迴次數，底下是半殘的 ON
    const clock = el("div", "ending-alarm");
    clock.append(el("b", null, `${loops}:02:05`));
    const mode = el("small");
    mode.append(el("i", null, "M"), "ON");
    clock.append(mode);
    panel.append(clock);
  }
  if (kind !== "bad") panel.append(el("p", "eyebrow", spec.eyebrow(loops)));   // 壞結局上面的鬧鐘已經寫了時間
  panel.append(el("h2", null, spec.title));
  spec.body(loops, save.endingCause).forEach((para, i) => {
    panel.append(el("p", "menu-note", para));
    // 好結局：讀到「拼好的正常全家福完好無損地留在手中」時，放那張全家福
    if (kind === "good" && i === 1) {
      const whole = el("img", "ending-photo");
      whole.src = "/assets/clues/l3_photo_whole.png";
      whole.alt = "拼好的正常全家福";
      panel.append(whole);
    }
  });
  panel.append(el("p", "ending-sys", `[系統提示]：${spec.system}`));
  const btns = [];
  if (spec.canContinue) {
    const retry = el("button", "btn primary", "繼續遊戲（回到臥室）");
    retry.type = "button";
    // 輪迴：回到臥室重來，保留已經拿到的線索與輪迴次數，其他進度（含走廊節奏失敗次數）歸零
    retry.addEventListener("click", () => {
      enterRoom(writeSave({ ...FRESH, player: save.player, loops, clues: save.clues || [] }));
    });
    btns.push(retry);
  }
  const again = el("button", spec.canContinue ? "btn" : "btn primary", "重新開始");
  again.type = "button";
  again.addEventListener("click", () => {
    clearSave();
    enterRoom(writeSave({ ...FRESH, player: save.player }));
  });
  const menu = el("button", "btn", "結束遊戲（回主選單）");
  menu.type = "button";
  menu.addEventListener("click", showMenu);
  btns.push(again, menu);
  panel.append(...btns);
  root.append(panel);
  app.replaceChildren(root);
}

// 測試用：網址加 ?room=corridor（或 bedroom、parlor、altar）就直接進那一關，不經過選單。
// 前面的關卡當作都過了，拿得到的線索（含鉛筆）都放進背包。會蓋掉目前的存檔。
// 走廊另外可以加 &unlocked：螢幕的蓋子已開、節奏已過，直接測螢幕桌面之後的部分；
// &diary：連電子日記都看過了（西邊散開、東邊出現鏡子）。
// 客廳可以加 &shards：走廊牆洞與茶壺的兩片碎片已經在背包；&hid：已經跪下躲過黑影（香爐裡有碎片（三））；
// &incense：手上已經拿著點好的香（跪墊要拿著點著的香才能跪）。
// 任何一關都可以加 &at=x,z,yaw,pitch 指定出生的位置與方向（公尺、弧度），例如走廊的鏡子前 &at=11.8,0,1.5708,0。
function jumpTo(id) {
  const order = FLOW.indexOf(id);
  const flags = {};
  const clues = [];
  if (order >= 1) {
    Object.assign(flags, { read: true, lit: true, seen: true, photo: true, charm: true, stuck: true, door: true });
    clues.push("family_photo", "python_manual", "green_charm", "pencil");
  }
  if (order >= 2) {
    flags.lid = true;
    flags.beat = true;
    flags.diary = true;
  }
  if (order >= 3) Object.assign(flags, { shade: true, hid: true });
  const params = new URLSearchParams(location.search);
  if (id === "parlor" && params.has("shards")) clues.push("photo_shard_1", "photo_shard_2");
  if (id === "parlor" && params.has("hid")) Object.assign(flags, { shade: true, hid: true });
  if (id === "parlor" && params.has("incense")) {
    Object.assign(flags, { holding: "incense", incenseLit: true });
    clues.push("incense");
  }
  if (id === "corridor" && (params.has("unlocked") || params.has("diary"))) {
    flags.lid = true;
    flags.beat = true;
  }
  if (id === "corridor" && params.has("diary")) flags.diary = true;
  const pose = { ...LEVELS[id].meta.arrive };
  const at = (params.get("at") || "").split(",").map(Number);
  if (at.length === 4 && at.every(Number.isFinite)) [pose.x, pose.z, pose.yaw, pose.pitch] = at;
  const player = loadSave()?.player || "p01";
  clearSave();
  return writeSave({ ...FRESH, player, roomId: id, ...pose, flags, clues });
}

async function boot() {
  try {
    source = await connect();
    info = source.info;
  } catch { /* 沒有電腦端也能看選單；房間裡改用鍵盤模擬 */ }
  const jump = new URLSearchParams(location.search).get("room");
  if (jump && LEVELS[jump]) {
    enterRoom(jumpTo(jump));
    return;
  }
  showMenu();
}

boot();
