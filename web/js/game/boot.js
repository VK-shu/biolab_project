// 正式遊戲的入口。訊號測試在 lab.html，不跟這份選單混在一起。

import { connect } from '../signal.js';
import { clearSave, loadSave, writeSave } from './save.js';
import { mountRoom, roomTitle } from './room.js';
import { ENDINGS } from './shared/clues.js';

const app = document.getElementById("app");
const STEPS = [
  { part: "emg_rest", need: "emg", seconds: 5, title: "手臂放鬆", text: "手不要用力。" },
  { part: "emg_grip", need: "emg", seconds: 5, title: "最大力握拳", text: "用最大力氣握住。", grip: true },
  { part: "blink_rest", need: "eeg", seconds: 8, title: "睜眼，先不要眨", text: "眼睛自然張開。" },
  { part: "blink", need: "eeg", seconds: 12, title: "用力眨眼五次", text: "在這段時間裡明顯地眨五下。" },
  { part: "eeg_relax", need: "eeg", seconds: 22, title: "閉眼放鬆", text: "閉上眼睛，什麼都不要想。" },
  { part: "eeg_focus", need: "eeg", seconds: 22, title: "睜眼專注", text: "看著蠟燭，專心數自己的呼吸。" },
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
    ? `上次玩到${roomTitle(save.roomId)}，存於 ${save.savedAt.slice(0, 16).replace("T", " ")}`
    : "一臥室 → 二節奏 → 三追擊 → 四玄關（暫緩）。模擬用 F／R／空白。"));
  root.append(title, panel);
  app.replaceChildren(root);
  start.addEventListener("click", () => {
    if (save && !confirm("開始新的一局會蓋過目前的存檔。")) return;
    clearSave();
    const player = save?.player || "p01";
    enterRoom(writeSave({ player, roomId: "bedroom", x: 0, z: 0.35, yaw: Math.PI, pitch: 0.16, flags: {}, clues: [] }));
  });
  cont.addEventListener("click", () => enterRoom(loadSave()));
  const named = info?.profile && !String(info.profile).startsWith("_") ? info.profile : "p01";
  cal.addEventListener("click", () => showCalibrate(save?.player || named));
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
  const steps = STEPS.filter((step) => !info || info[step.need]);
  if (!info) {
    status.textContent = "沒有連到電腦端。請先執行 python -m src.hub.web，校正結果才寫得進檔案。";
  } else if (!steps.length) {
    status.textContent = "這次沒有接上肌電或腦波，沒有可以校正的項目。";
  } else {
    const named = info.profile && !String(info.profile).startsWith("_");
    status.textContent = named ? `目前已載入 ${info.profile}。再做一次會更新同一份。` : "做完會存成個人校正檔，之後關卡直接沿用。";
  }
  const rows = steps.map((step) => {
    const li = el("li");
    li.append(el("span", "mark"), el("span", null, `${step.title}　${step.seconds} 秒`));
    list.append(li);
    return li;
  });
  const go = el("button", "btn primary", "開始校正");
  go.type = "button";
  go.disabled = !info || !steps.length;
  const back = el("button", "btn", "回選單");
  back.type = "button";
  const live = el("p", "cal-live", "準備好再按空白鍵，才會開始錄。");
  panel.append(status, list, live, go, back);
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
      index += 1;
      paintSteps();
      if (index >= steps.length) {
        const done = await cmd({ cmd: "cal_finish" });
        writeSave({ player: name.value.trim() || "p01" });
        live.textContent = done.warnings?.length ? done.warnings.join(" ") : "校正已存好，可以開始遊戲。";
        armed = false;
        removeEventListener("keydown", onSpace);
      } else {
        const next = steps[index];
        live.textContent = `這段完成。下一項是${next.title}。準備好按空白鍵。`;
      }
    } catch (err) {
      clearInterval(timer);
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
    try {
      await cmd({ cmd: "cal_begin", name: name.value.trim() || "p01" });
    } catch (err) {
      live.textContent = err.message;
      go.disabled = false;
      name.disabled = false;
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
  const root = el("section", "title-screen ending");
  const panel = el("div", "menu-panel wide ending-panel");
  panel.append(el("p", "eyebrow", spec.eyebrow(loops)));
  panel.append(el("h2", null, spec.title));
  for (const para of spec.body(loops)) {
    panel.append(el("p", "menu-note", para));
  }
  panel.append(el("p", "ending-sys", `[系統提示]：${spec.system}`));
  const btns = [];
  if (spec.canContinue) {
    const retry = el("button", "btn primary", "繼續遊戲（回到臥室）");
    retry.type = "button";
    retry.addEventListener("click", () => {
      enterRoom(writeSave({
        player: save.player,
        roomId: "bedroom",
        x: 0,
        z: 0.35,
        yaw: Math.PI,
        pitch: 0.16,
        loops,
        ending: null,
        flags: {},
        clues: save.clues || [],
      }));
    });
    btns.push(retry);
  }
  const again = el("button", spec.canContinue ? "btn" : "btn primary", "重新開始");
  again.type = "button";
  again.addEventListener("click", () => {
    clearSave();
    enterRoom(writeSave({ player: save.player, roomId: "bedroom", x: 0, z: 0.35, yaw: Math.PI, pitch: 0.16, loops: 0, ending: null, flags: {}, clues: [] }));
  });
  const menu = el("button", "btn", "結束遊戲（回主選單）");
  menu.type = "button";
  menu.addEventListener("click", showMenu);
  btns.push(again, menu);
  panel.append(...btns);
  root.append(panel);
  app.replaceChildren(root);
}

async function boot() {
  try {
    source = await connect();
    info = source.info;
  } catch { /* 沒有電腦端也能看選單；房間裡改用鍵盤模擬 */ }
  showMenu();
}

boot();
