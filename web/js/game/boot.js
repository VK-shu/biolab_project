// 正式遊戲的入口。訊號測試在 lab.html，不跟這份選單混在一起。

import { clearSave, loadSave, writeSave } from './save.js';
import { mountRoom } from './room.js';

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
    ? `上次玩到入口，存於 ${save.savedAt.slice(0, 16).replace("T", " ")}`
    : "房間的陳設與線索會等故事確定後再放進來。人物與色調跟現在這間暗房同一套。"));
  root.append(title, panel);
  app.replaceChildren(root);
  start.addEventListener("click", () => {
    if (save && !confirm("開始新的一局會蓋過目前的存檔。")) return;
    clearSave();
    const player = save?.player || "p01";
    enterRoom(writeSave({ player, roomId: "entrance", x: 0, z: 0.8, yaw: Math.PI, pitch: 0.22, flags: {}, clues: [] }));
  });
  cont.addEventListener("click", () => enterRoom(loadSave()));
  cal.addEventListener("click", () => showCalibrate(save?.player || info?.profile || "p01"));
}

function enterRoom(save) {
  room?.stop();
  app.replaceChildren();
  app.classList.add("in-room");
  room = mountRoom(app, save, {
    onPause(latest) {
      room?.stop();
      room = null;
      app.classList.remove("in-room");
      showPause(latest);
    },
  });
}

function showPause(save) {
  const root = el("section", "title-screen");
  const panel = el("div", "menu-panel");
  panel.append(el("h2", null, "暫停"));
  panel.append(el("p", "menu-note", "位置已經記下。"));
  const back = el("button", "btn primary", "回到房間");
  back.type = "button";
  const menu = el("button", "btn", "主選單");
  menu.type = "button";
  panel.append(back, menu);
  root.append(panel);
  app.replaceChildren(root);
  back.addEventListener("click", () => enterRoom(save));
  menu.addEventListener("click", showMenu);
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
  steps.forEach((step) => list.append(el("li", null, `${step.title}　${step.seconds} 秒`)));
  const go = el("button", "btn primary", "開始校正");
  go.type = "button";
  go.disabled = !info || !steps.length;
  const back = el("button", "btn", "回選單");
  back.type = "button";
  const live = el("p", "cal-live", "");
  panel.append(status, list, live, go, back);
  root.append(panel);
  app.replaceChildren(root);
  back.addEventListener("click", showMenu);
  go.addEventListener("click", () => runCalibration(name.value.trim() || "p01", steps, live, go, back));
}

async function runCalibration(player, steps, live, go, back) {
  go.disabled = true;
  back.disabled = true;
  try {
    await cmd({ cmd: "cal_begin", name: player });
    for (const step of steps) {
      live.textContent = `${step.title}：${step.text}`;
      const started = performance.now();
      const pending = cmd({ cmd: "cal_record", part: step.part, seconds: step.seconds, grip: !!step.grip });
      await new Promise((resolve, reject) => {
        const timer = setInterval(() => {
          const left = Math.max(0, step.seconds - (performance.now() - started) / 1000);
          live.textContent = `${step.title}　剩下 ${left.toFixed(0)} 秒。${step.text}`;
          if (left <= 0) clearInterval(timer);
        }, 200);
        pending.then((result) => { clearInterval(timer); resolve(result); }, (err) => { clearInterval(timer); reject(err); });
      });
    }
    const done = await cmd({ cmd: "cal_finish" });
    writeSave({ player });
    live.textContent = done.warnings?.length ? done.warnings.join(" ") : "校正已存好，可以開始遊戲。";
  } catch (err) {
    live.textContent = err.message;
  }
  go.disabled = false;
  back.disabled = false;
  go.textContent = "再做一次";
}

async function boot() {
  try {
    const r = await fetch("/info");
    if (r.ok) info = await r.json();
  } catch { /* 沒有電腦端也能看選單、在房間裡走 */ }
  showMenu();
}

boot();
