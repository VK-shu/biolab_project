const nowS = () => performance.now() / 1000;

class ClockSync {
  constructor() { this.samples = []; this.offset = null; }
  push(serverNow, localNow) {
    this.samples.push([localNow, localNow - serverNow]);
    while (this.samples.length && localNow - this.samples[0][0] > 5) this.samples.shift();
    this.offset = Math.min(...this.samples.map((s) => s[1]));
  }
  toLocal(serverT) { return this.offset === null ? nowS() : serverT + this.offset; }
  reset() { this.samples = []; this.offset = null; }
}

class Judge {
  constructor(cues, windowS, offsetS, holdNeedS) {
    this.cues = cues;
    this.windowS = windowS;
    this.offsetS = offsetS;
    this.holdNeedS = holdNeedS;
    this.errors = cues.map(() => null);
    this.holdOn = cues.map(() => 0);
    this.extra = 0;
  }
  windowOf(cue) { return cue.late ?? cue.window ?? this.windowS; }
  hit(audioT) {
    const t = audioT - this.offsetS;
    let best = -1;
    let bestErr = Infinity;
    this.cues.forEach((cue, i) => {
      if (cue.kind !== "tap" || this.errors[i] !== null) return;
      const err = t - cue.t;
      const early = cue.early ?? this.windowOf(cue);
      const late = cue.late ?? this.windowOf(cue);
      if (err < -early || err > late) return;
      if (Math.abs(err) < Math.abs(bestErr)) {
        best = i;
        bestErr = err;
      }
    });
    if (best < 0) {
      if (this.insideHold(t)) return { hold: true };
      const echo = this.cues.some((cue, i) => {
        if (cue.kind !== "tap" || this.errors[i] === null || Number.isNaN(this.errors[i])) return false;
        return Math.abs(t - cue.t) <= (cue.late ?? 0.4) + 0.2;
      });
      if (echo) return { echo: true };
      this.extra += 1;
      return null;
    }
    this.errors[best] = bestErr;
    return { index: best, error: bestErr };
  }
  holdSpan(cue) {
    return [cue.t - 0.15, cue.t + cue.dur + 0.3];
  }
  needOf(cue) { return Math.min(this.holdNeedS, cue.dur * 0.85); }
  /** 長拍：抓住並維持一小段即可，不必整條都壓在嚴格門檻上。 */
  cover(audioT, dt, active) {
    let graded = null;
    this.cues.forEach((cue, i) => {
      if (cue.kind !== "hold" || this.errors[i] !== null) return;
      const [start, end] = this.holdSpan(cue);
      if (active && audioT >= start && audioT <= end) this.holdOn[i] += dt;
      if (audioT > end) {
        const ok = this.holdOn[i] >= this.needOf(cue);
        this.errors[i] = ok ? 0 : Number.NaN;
        graded = { index: i, ok };
      }
    });
    return graded;
  }
  holdProgress(audioT) {
    let best = null;
    this.cues.forEach((cue, i) => {
      if (cue.kind !== "hold" || this.errors[i] !== null) return;
      const [start, end] = this.holdSpan(cue);
      if (audioT < start || audioT > end) return;
      best = { index: i, ratio: this.holdOn[i] / this.needOf(cue) };
    });
    return best;
  }
  insideHold(audioT) {
    return this.cues.some((cue) => {
      if (cue.kind !== "hold") return false;
      const [start, end] = this.holdSpan(cue);
      return audioT >= start && audioT <= end;
    });
  }
  get hits() { return this.errors.filter((e) => e !== null && !Number.isNaN(e)).length; }
  get done() { return this.errors.filter((e) => e !== null).length; }
  get net() { return Math.max(0, this.hits - this.extra); }
  get accuracy() { return this.net / this.cues.length; }
}

const menu = document.querySelector("#menu");
const play = document.querySelector("#play");
const result = document.querySelector("#result");
const lane = document.querySelector("#lane");
const live = document.querySelector("#live");
const statusEl = document.querySelector("#status");
const hint = document.querySelector("#hint");

const chart = await fetch("beats.json").then((r) => r.json());
document.querySelector("h1").textContent = chart.title;
const audio = new Audio(chart.audio);
audio.preload = "auto";

let source = null;
let running = false;
let judge = null;
let notes = [];
let emgActive = false;
let emgLevel = 0;
let holdLatch = false;
let spaceHeld = false;
let prevAudioT = 0;

async function connect() {
  try {
    const info = await fetch("/info").then((r) => {
      if (!r.ok) throw new Error("no info");
      return r.json();
    });
    const clock = new ClockSync();
    const handlers = new Map();
    const on = (type, fn) => {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
    };
    const es = new EventSource("/events");
    es.onopen = () => { clock.reset(); statusEl.textContent = info.sim_emg ? "模擬訊號" : "肌電已連線"; };
    es.onerror = () => { statusEl.textContent = "與電腦端中斷"; };
    es.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      clock.push(msg.now, nowS());
      if (msg.kind === "state") {
        emgActive = !!msg.emg_active;
        emgLevel = typeof msg.emg_level === "number" ? msg.emg_level : 0;
        return;
      }
      if (msg.kind !== "event") return;
      const ev = { type: msg.type, t: clock.toLocal(msg.t), data: msg.data ?? {} };
      handlers.get(ev.type)?.forEach((fn) => fn(ev));
    };
    const cmd = (body) => fetch("/cmd", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return {
      sim: !!info.sim_emg,
      offsetS: info.latency_offset_s || 0,
      on,
      clenchOn: () => { if (info.sim_emg) cmd({ cmd: "clench_on" }); },
      clenchOff: () => { if (info.sim_emg) cmd({ cmd: "clench_off" }); },
    };
  } catch {
    statusEl.textContent = "只有鍵盤，沒有接到肌電";
    const handlers = new Map();
    return {
      sim: false,
      local: true,
      offsetS: 0,
      on: (type, fn) => {
        if (!handlers.has(type)) handlers.set(type, new Set());
        handlers.get(type).add(fn);
      },
      emit(type, payload) { handlers.get(type)?.forEach((fn) => fn(payload)); },
      clenchOn() {},
      clenchOff() {},
    };
  }
}

function show(which) {
  menu.hidden = which !== "menu";
  play.hidden = which !== "play";
  result.hidden = which !== "result";
}

let playbackBegun = false;

function audioTimeAt(browserT) {
  return audio.currentTime - (nowS() - browserT);
}

function onClench(ev) {
  if (!running || !judge || !playbackBegun) return;
  if (ev.t < playbackBegun) return;
  const heardAt = audioTimeAt(ev.t);
  const mark = judge.hit(heardAt);
  if (!mark || mark.index === undefined) {
    if (mark && mark.hold) live.textContent = "長拍有偵測到";
    else if (!(mark && mark.echo)) live.textContent = `誤打，倒扣 1　淨分 ${judge.net} / ${chart.cues.length}`;
    return;
  }
  notes[mark.index].dataset.grade = "hit";
  const late = mark.error >= 0;
  live.textContent = `${late ? "晚" : "早"} ${Math.abs(mark.error * 1000).toFixed(0)} 毫秒　淨分 ${judge.net} / ${chart.cues.length}`;
}

function holdEngaged() {
  if (source.sim || source.local) return spaceHeld;
  const on = chart.hold_on ?? 0.42;
  const off = chart.hold_off ?? 0.22;
  if (emgLevel >= on || (emgActive && emgLevel >= off)) holdLatch = true;
  if (emgLevel < off) holdLatch = false;
  return holdLatch;
}

function frame() {
  if (!running) return;
  const t = audio.currentTime;
  const step = Math.min(0.1, Math.max(0, t - prevAudioT));
  prevAudioT = t;
  if (playbackBegun) {
    const graded = judge.cover(t, step, holdEngaged());
    if (graded) {
      live.textContent = graded.ok
        ? `長拍成功　淨分 ${judge.net} / ${chart.cues.length}`
        : "長拍不夠";
    } else {
      const prog = judge.holdProgress(t);
      if (prog) {
        const pct = Math.min(100, Math.round(prog.ratio * 100));
        live.textContent = holdEngaged() ? `長拍出力中 ${pct}%` : `長拍 ${pct}%`;
      }
    }
  }
  const width = lane.clientWidth;
  const hitX = width * 0.14;
  const pxPerS = (width - hitX) / 2.1;
  notes.forEach((note, i) => {
    const cue = chart.cues[i];
    const dt = cue.t - t;
    const head = hitX + dt * pxPerS;
    if (cue.kind === "hold") note.style.width = `${(cue.dur * pxPerS).toFixed(1)}px`;
    note.style.transform = `translate(${head.toFixed(1)}px, -50%)`;
    note.hidden = dt > 2.3;
    const err = judge.errors[i];
    if (err === 0 || (typeof err === "number" && !Number.isNaN(err))) note.dataset.grade = "hit";
    else if (Number.isNaN(err)) note.dataset.grade = "miss";
    else if (cue.kind === "tap" && t > cue.t + (cue.late ?? cue.window ?? chart.window_s)) {
      judge.errors[i] = Number.NaN;
      note.dataset.grade = "miss";
    }
  });
  const last = chart.cues.at(-1);
  const lastEnd = last.t + (last.dur || 0);
  const reachedEnd = playbackBegun && t > 0.5 && (audio.ended || t > lastEnd + chart.window_s + 0.6);
  if (reachedEnd) finish();
  else requestAnimationFrame(frame);
}

function finish() {
  if (!running) return;
  running = false;
  const passed = judge.hits > 0 && judge.accuracy >= chart.pass_accuracy;
  const percent = Math.round(judge.accuracy * 100);
  const need = Math.round(chart.pass_accuracy * 100);
  document.querySelector("#verdict").textContent = passed ? "通過" : "未通過";
  const taps = chart.cues.filter((c) => c.kind === "tap").length;
  const holds = chart.cues.length - taps;
  if (judge.hits === 0) {
    document.querySelector("#score").textContent = `沒有成功的出力。誤打 ${judge.extra} 次。0 / ${chart.cues.length}（單拍 ${taps}、連續 ${holds}），未通過。`;
    show("result");
    return;
  }
  document.querySelector("#score").textContent =
    `打中 ${judge.hits}，誤打 ${judge.extra} 次各倒扣 1，淨分 ${judge.net} / ${chart.cues.length}`
    + `（單拍 ${taps}、連續 ${holds}，${percent}%，${need}% 過關）。`;
  show("result");
}

function startGame() {
  judge = new Judge(chart.cues, chart.window_s, source.offsetS, chart.hold_need_s ?? 0.65);
  holdLatch = false;
  lane.querySelectorAll(".note").forEach((n) => n.remove());
  notes = chart.cues.map((cue) => {
    const note = document.createElement("span");
    note.className = cue.kind === "hold" ? "note hold" : "note";
    if (cue.off) note.classList.add("off");
    note.hidden = true;
    lane.append(note);
    return note;
  });
  live.textContent = "聽前奏";
  show("play");
  playbackBegun = false;
  prevAudioT = 0;
  audio.currentTime = 0;
  running = true;
  audio.play().then(() => { playbackBegun = nowS(); }).catch(() => {
    running = false;
    live.textContent = "音樂沒有播起來，請再按一次開始";
    show("play");
  });
  requestAnimationFrame(frame);
}

source = await connect();
if (!source.sim) source.on("emg_on", onClench);
hint.textContent = source.local
  ? "現在沒有接到電腦端。空白鍵點一下是單拍，按住是連續震動。"
  : (source.sim ? "模擬：空白鍵點一下是單拍，按住才算長拍。完全沒對到才倒扣。" : "單拍出力一下，稍晚仍算打中。連打對準音效或重音。完全沒對到才倒扣。");

document.querySelector("#start").addEventListener("click", startGame);
document.querySelector("#again").addEventListener("click", () => show("menu"));

window.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.repeat) return;
  e.preventDefault();
  spaceHeld = true;
  if (source.local || source.sim) onClench({ t: nowS() });
  else source.clenchOn();
});
window.addEventListener("keyup", (e) => {
  if (e.code !== "Space") return;
  spaceHeld = false;
  source.clenchOff();
});
