// 第二關：走廊的音樂盒。判定沿用 rhythm_game/web/app.js（夜禱）那一版：
// 單拍碰圈時出力，稍晚仍算打中；長拍抓住一段；完全沒對到的握拳才倒扣；淨分達到譜上的過關線才通過。
// 模擬：空白鍵點一下＝單拍，按住＝長拍（直接用鍵盤，不經過電腦端的肌電事件）。
// 實機：肌電事件（rhythm_on）判單拍，肌電狀態（rhythm_level／rhythm_active）判長拍。
// rhythm_* 是電腦端專給這一關的偵測結果，用 EMG 校正的放鬆基準、最大握力與門檻；沒校正就用預設。
// 其他關卡的握拳判定（emg_*）不受影響。

import { nowS } from "../../../clock.js";
import { h } from "../../../ui.js";
import { M, box, face, shell, wrap } from "../../shared/space.js";

const CHART_URL = "/rhythm/beats.json";
const AUDIO_URL = "/rhythm/track";

// 實機 EMG 的固定補償（秒）：包絡線濾波加上藍牙傳輸，使 rhythm_on 比實際出力晚一點。
// 以模擬量到的偵測延遲約 20～30 毫秒為準；結果畫面會顯示平均偏差，據此微調這個值（偏晚就調大）。
const EMG_LAG_S = 0.03;

// 單拍判定窗在譜上原本是「早 0.24 / 晚 0.40 秒」。這裡再微調：早的收緊、晚的放寬。
// 放寬後的「晚」不會超過下一拍的「早」起點，以免兩拍的判定窗重疊。
const EARLY_SCALE = 0.7;
const LATE_SCALE = 1.3;
function reshapeWindows(chart) {
  const cues = chart.cues;
  const base = cues.map((c) => ({ e: c.early ?? c.window ?? chart.window_s, l: c.late ?? c.window ?? chart.window_s }));
  cues.forEach((cue, i) => {
    if (cue.kind !== "tap") return;
    const early = base[i].e * EARLY_SCALE;
    let late = base[i].l * LATE_SCALE;
    const next = cues[i + 1];
    if (next) {
      const nextEarly = next.kind === "tap" ? base[i + 1].e * EARLY_SCALE : 0.15;
      late = Math.min(late, Math.max(base[i].l, next.t - cue.t - nextEarly - 0.05));
    }
    cue.early = Math.round(early * 1000) / 1000;
    cue.late = Math.round(late * 1000) / 1000;
    cue.window = Math.max(cue.early, cue.late);
  });
}

// 走廊：東西向的長條，約 2 公尺寬、32 公尺長。正中間一盞頂燈，燈下的北牆之後要放智慧家庭螢幕；
// 只有燈下一小塊是亮的，三公尺外幾乎全黑。臥室的門在南牆偏東、離燈 9 公尺的黑暗裡，
// 玩家從那裡出來，只看得到遠處那一點燈光，背後的門已經反鎖。
// 鬼打牆：往左或往右走到 WALK 公尺就被黑暗擋住。看完螢幕裡的電子日記後，左邊（西）放行，
// 走到盡頭進客廳（黑暗散開的畫面與另一頭的鏡子之後再做）。
const HX = 16;         // 走廊東西向半長（公尺）；牆會一直延伸進黑暗裡
const HZ = 1.0;        // 南北向半寬
const WALK = 11;       // 鬼打牆的位置
const DOOR_X = 9;      // 臥室的門在南牆上的位置

export const meta = {
  id: "corridor",
  folder: "02_rhythm",
  title: "走廊",
  mood: "hall",
  clock: "3:33",
  hx: HX,
  hz: HZ,
  arrive: { x: DOOR_X, z: 0.4, yaw: -Math.PI / 2, pitch: 0 },
  exits: [{ dir: "west", to: "parlor" }],
  solids: [],
};

// 燈下北牆上的智慧家庭中控螢幕，外面罩著一個上鎖的蓋子（三位數密碼）。
export const LID_CODE = "312";
const PANEL = { y: 1.28, w: 0.36, h: 0.25 };   // 螢幕下緣離地高度與大小（公尺）

export function build(world) {
  shell(world, { southDoor: true, northDoor: false, southDoorX: DOOR_X, marks: 0, hx: HX, hz: HZ });
  // 頂燈：天花板正中間一盞圓形吸頂燈
  world.append(face("ceiling-lamp", 46, 46, `translate(-50%, -50%) rotateX(-90deg) translateZ(${-3 * M + 3}px)`));

  // 螢幕本體：嵌在牆上，蓋子打開後看得到微弱的雪花
  box(world, "smart-panel", 0, -HZ + 0.02, PANEL.w, PANEL.h, 0.04, PANEL.y);
  // 蓋子：上緣是鉸鏈，解開後往上掀（.lid-open）；正面掛著三位數密碼鎖
  const lidLift = PANEL.y - 0.02;
  const lidH = PANEL.h + 0.04;
  const lidZ = -HZ + 0.065;
  const lid = box(world, "panel-lid", 0, lidZ, PANEL.w + 0.05, lidH, 0.03, lidLift);
  lid.classList.add("lid-prop");
  lid.style.transformOrigin = `0px ${-(lidLift + lidH) * M}px ${(lidZ - 0.015) * M}px`;
  const lock = document.createElement("span");
  lock.className = "drawer-lock lid-lock";
  lid.querySelector(".panel-lid.south").append(lock);
  return {};
}

// 頂燈的密碼：一進走廊先亮 2 秒，接著「暗亮」3 下、停 2 秒、1 下、停 2 秒、2 下，
// 再穩定亮 5 秒才重來（最後一段比較長，看得出哪裡是開頭，不會讀成 123 或 231）。
const BLINK_OFF = 0.35;
const BLINK_ON = 0.4;
const LEAD_S = 2;
const CODE_CYCLE = (() => {
  const steps = [];
  const groups = LID_CODE.split("").map(Number);
  groups.forEach((n, i) => {
    for (let k = 0; k < n; k++) steps.push([true, BLINK_OFF], [false, BLINK_ON]);
    steps.push([false, i === groups.length - 1 ? 5 : 2]);
  });
  return steps;
})();
const CYCLE_S = CODE_CYCLE.reduce((sum, [, d]) => sum + d, 0);

/** 頂燈現在是不是熄的（age：進走廊幾秒）。蓋子打開後就不再打密碼。 */
export function lampOff(age, flags) {
  if (flags.lid || age < LEAD_S) return false;
  let t = (age - LEAD_S) % CYCLE_S;
  for (const [off, d] of CODE_CYCLE) {
    if (t < d) return off;
    t -= d;
  }
  return false;
}

/** 面向北牆、站在燈下附近時，看的是螢幕。 */
export function target(pose) {
  return Math.abs(wrap(pose.yaw)) < 0.75 && Math.abs(pose.x) < 1.0 ? "panel" : "";
}

// 鬼打牆：左右都只能走到 WALK；看完電子日記後左邊放行，可以一路走到西端的出口
export function walkBounds(flags) {
  return { minX: flags.diary ? undefined : -WALK, maxX: WALK };
}

export function canExit(flags, dir) {
  if (dir === "west") return !!flags.diary;
  return false;
}

export function line(flags, mood, spot = "") {
  if (mood.rhythm === "play") return "跟著節拍握拳。圓點出力，長條要抓住。";
  if (mood.rhythm === "fail") return "沒過。再來一次。";
  if (mood.bump > 0) return "再往前全是黑的。走了幾步，好像又回到原地。";
  if (!flags.beat && (mood.age || 0) < 4) return "身後的房門「砰」地一聲，自己鎖上了。";
  if (flags.diary) return "左邊的黑暗散開了一些，好像可以走過去了。";
  if (flags.beat) return spot === "panel" ? "螢幕解鎖了，桌面上只有三個資料夾。" : "螢幕解鎖了。";
  if (spot === "panel") {
    return flags.lid
      ? "蓋子掀開了。底下的螢幕閃著微弱的雪花。"
      : "牆上嵌著家裡的中控螢幕，被一個蓋子罩住，蓋子上掛著三位數的鎖。";
  }
  if (flags.lid) return "螢幕的蓋子已經打開了。";
  return "走廊只有一盞燈，一直在閃。燈下的牆上好像嵌著什麼。";
}

export function senseNeed(flags, mood) {
  return { eeg: false, emg: !flags.beat || mood.rhythm === "play" };
}

// 判定邏輯與 rhythm_game/web/app.js 的 Judge 相同。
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
  /** 離這次出力最近、還沒打中的單拍：回傳誤差（秒，負的是早）。誤打時用來說明差多少。 */
  nearest(audioT, maxS = 1.0) {
    const t = audioT - this.offsetS;
    let best = null;
    this.cues.forEach((cue, i) => {
      if (cue.kind !== "tap" || this.errors[i] !== null) return;
      const err = t - cue.t;
      if (Math.abs(err) <= maxS && (best === null || Math.abs(err) < Math.abs(best))) best = err;
    });
    return best;
  }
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
  holdSpan(cue) { return [cue.t - 0.15, cue.t + cue.dur + 0.3]; }
  needOf(cue) { return Math.min(this.holdNeedS, cue.dur * 0.85); }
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
  get net() { return Math.max(0, this.hits - this.extra); }
  get accuracy() { return this.net / this.cues.length; }
}

/**
 * 走廊牆上的中控螢幕：觸碰後畫面先閃一下雜訊、轉成全黑，浮出往下滴的紅字「你知道家規，對吧」，
 * 接著在同一塊螢幕上玩節奏遊戲。整首歌最多玩 maxTries 次（fails 是之前已經失敗的次數）；
 * 每失敗一次呼叫 onFail(失敗次數)，用完次數時螢幕爆出刺耳雜訊，再呼叫 onBreak（進壞結局）。
 * 過關呼叫 onPass；中途離開呼叫 onLeave；按 P 呼叫 onSkip。回傳 { stop }，房間離開時要呼叫。
 * 測試用網址參數：auto＝模擬時自動照譜打拍；short＝只留前幾拍，一輪十幾秒就結束。
 */
export function openRhythm(host, source, { onPass, onLeave, onSkip, onFail, onBreak, fails: failsBefore = 0, maxTries = 3 }) {
  const sim = !!source?.sim?.emg;
  // 時間補償固定：模擬（鍵盤）不補償；實機扣掉固定的 EMG 延遲。握力判定另外用 EMG 校正（見檔頭）。
  const offsetS = sim ? 0 : EMG_LAG_S;
  const params = new URLSearchParams(location.search);
  const auto = sim && params.has("auto");     // 只給開發測試：自動在譜上打拍
  const short = params.has("short");          // 只給開發測試：只留前幾拍
  let fails = failsBefore;

  const overlay = h("section", { class: "level-overlay rhythm-overlay on-screen intro" });
  const bezel = h("div", { class: "screen-bezel" });
  const screen = h("div", { class: "screen static" });
  const card = h("section", { class: "challenge rhythm" });
  const title = h("h2", {}, "家規第二條");
  const rule = h("p", { class: "screen-rule" }, "若聽見規律的敲擊與念誦聲，必須跟著節奏敲打回應，以示虔誠。");
  const hint = h("p", { class: "hint" }, sim
    ? "模擬：空白鍵點一下是單拍，按住是長拍。完全沒對到才倒扣。請用有線耳機或喇叭。"
    : "單拍出力一下，稍晚仍算打中。長條要抓住並持續出力。完全沒對到才倒扣。請用有線耳機或喇叭。");
  const lane = h("div", { class: "lane" }, h("span", { class: "hit-zone" }));
  const live = h("p", { class: "verdict", "aria-live": "polite" }, "");
  const tally = h("p", { class: "remain" });
  // 背景是音樂盒的圖（assets/images/rhythm_bg.png）：標題放右上角，節奏條、判定與次數放在圖下方的黑帶裡
  card.append(
    h("div", { class: "rhythm-head" }, title, rule),
    h("div", { class: "rhythm-foot" }, lane, live, tally, hint),
  );
  const result = h("div", { class: "level-result" });
  result.hidden = true;
  const { el: intro, dropTimes } = dripText("你知道家規，對吧");
  screen.append(intro, card, result);
  bezel.append(screen);
  overlay.append(bezel);
  host.append(overlay);

  // 開場約 15 秒（INTRO_S）：雜訊閃一下 → 全黑、低沉的嗡鳴慢慢變大 → 血字一個個暈開、往下流、有的滴落
  // → 最後兩下心跳、字閃一下 → 切進節奏遊戲（譜讀好了才開始）
  let introDone = false;
  const introSound = playIntroSound(dropTimes, INTRO_S);
  const introTimers = [
    setTimeout(() => screen.classList.remove("static"), 400),
    setTimeout(() => intro.classList.add("glitch"), (INTRO_S - 0.6) * 1000),
    setTimeout(() => {
      introDone = true;
      overlay.classList.remove("intro");
      intro.remove();
      if (chart && !closed) start();
    }, INTRO_S * 1000),
  ];
  const tryLabel = () => `第 ${fails + 1} 次，共 ${maxTries} 次`;

  let chart = null;
  let judge = null;
  let notes = [];
  let audio = null;
  let running = false;
  let playbackBegun = 0;
  let holdLatch = false;
  let spaceHeld = false;
  let prevAudioT = 0;
  let raf = 0;
  let timers = [];
  let unsubs = [];
  let closed = false;

  const audioTimeAt = (browserT) => audio.currentTime - (nowS() - browserT);

  function onTap(ev) {
    if (!running || !judge || !playbackBegun) return;
    if (ev.t < playbackBegun) return;
    const audioT = audioTimeAt(ev.t);
    const mark = judge.hit(audioT);
    if (!mark || mark.index === undefined) {
      if (mark?.hold) live.textContent = "長拍有偵測到";
      else if (!mark?.echo) {
        const near = judge.nearest(audioT);
        const why = near === null ? "" : `（離最近的拍${near < 0 ? "早" : "晚"} ${Math.abs(near * 1000).toFixed(0)} 毫秒）`;
        live.textContent = `誤打${why}，倒扣 1　淨分 ${judge.net} / ${chart.cues.length}`;
      }
      return;
    }
    notes[mark.index].dataset.grade = "hit";
    const late = mark.error >= 0;
    live.textContent = `${late ? "晚" : "早"} ${Math.abs(mark.error * 1000).toFixed(0)} 毫秒　淨分 ${judge.net} / ${chart.cues.length}`;
  }

  function holdEngaged() {
    if (sim) return spaceHeld;
    const st = source?.state || {};
    const level = st.rhythm_level ?? st.emg_level ?? 0;
    const active = !!(st.rhythm_active ?? st.emg_active);
    const on = chart.hold_on ?? 0.42;
    const off = chart.hold_off ?? 0.22;
    if (level >= on || (active && level >= off)) holdLatch = true;
    if (level < off) holdLatch = false;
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
        live.textContent = graded.ok ? `長拍成功　淨分 ${judge.net} / ${chart.cues.length}` : "長拍不夠";
      } else {
        const prog = judge.holdProgress(t);
        if (prog) {
          const pct = Math.min(100, Math.round(prog.ratio * 100));
          live.textContent = holdEngaged() ? `長拍出力中 ${pct}%` : `長拍 ${pct}%`;
        }
      }
    }
    const width = lane.clientWidth;
    // 拍點抵達判定圈圓心的那一刻就是答案時間，所以位置要取圈的圓心（CSS 把圈放在 16%），不能另外寫死。
    const ring = lane.querySelector(".hit-zone");
    const hitX = ring ? ring.offsetLeft + ring.offsetWidth / 2 : width * 0.16;
    const pxPerS = (width - hitX) / 2.1;
    notes.forEach((note, i) => {
      const cue = chart.cues[i];
      const dt = cue.t - t;
      if (cue.kind === "hold") note.style.width = `${(cue.dur * pxPerS).toFixed(1)}px`;
      note.style.transform = `translate(${(hitX + dt * pxPerS).toFixed(1)}px, -50%)`;
      note.hidden = dt > 2.3;
      const err = judge.errors[i];
      if (err === 0 || (typeof err === "number" && !Number.isNaN(err))) note.dataset.grade = "hit";
      else if (Number.isNaN(err)) note.dataset.grade = "miss";
      else if (cue.kind === "tap" && t > cue.t + (cue.late ?? cue.window ?? chart.window_s)) {
        judge.errors[i] = Number.NaN;
        note.dataset.grade = "miss";
      }
    });
    const emgWarn = sim ? "" : !source?.state?.emg_connected ? "　（EMG 未連線）"
      : source?.info?.rhythm_calibrated ? "　（EMG：校正值）" : "　（EMG：未校正，用預設）";
    tally.textContent = `${tryLabel()}　淨分 ${judge.net} / ${chart.cues.length}${emgWarn}`;
    const last = chart.cues.at(-1);
    const lastEnd = last.t + (last.dur || 0);
    const reachedEnd = playbackBegun && t > 0.5 && (audio.ended || t > lastEnd + chart.window_s + 0.6);
    if (reachedEnd) finish();
    else raf = requestAnimationFrame(frame);
  }

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    audio.pause();
    const passNeed = chart.pass_accuracy ?? 0.75;
    const passed = judge.hits > 0 && judge.accuracy >= passNeed;
    const taps = chart.cues.filter((c) => c.kind === "tap").length;
    const holds = chart.cues.length - taps;
    const percent = Math.round(judge.accuracy * 100);
    const need = Math.round(passNeed * 100);
    const tapErrs = judge.errors.filter((e, i) => chart.cues[i].kind === "tap" && typeof e === "number" && !Number.isNaN(e));
    const meanMs = tapErrs.length ? (tapErrs.reduce((a, b) => a + b, 0) / tapErrs.length) * 1000 : null;
    source?.log?.({ what: "note", rhythm_mean_error_ms: meanMs, rhythm_hits: judge.hits, rhythm_extra: judge.extra, rhythm_offset_ms: offsetS * 1000, rhythm_calibrated: !!source?.info?.rhythm_calibrated });
    // 結算：一列一項，左邊標籤、右邊數字
    const rows = [
      ["淨分", `${judge.net} / ${chart.cues.length}（${percent}%）`],
      ["過關", `${need}%`],
      ["打中", judge.hits === 0 ? "沒有成功的出力" : `${judge.hits}（譜上單拍 ${taps}、長拍 ${holds}）`],
      ["誤打", `${judge.extra} 次（各倒扣 1）`],
    ];
    if (meanMs !== null) {
      rows.push(["時間", `單拍平均${meanMs >= 0 ? "晚" : "早"} ${Math.abs(meanMs).toFixed(0)} 毫秒（已扣補償 ${(offsetS * 1000).toFixed(0)} 毫秒）`]);
    }
    const stats = h("dl", { class: "result-stats" }, ...rows.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
    if (!passed) {
      fails += 1;
      onFail?.(fails);
      if (fails >= maxTries) {
        breakScreen();
        return;
      }
    }
    const buttons = passed
      ? [h("button", { type: "button", class: "btn primary", onclick: () => { close(); onPass?.(); } }, "繼續")]
      : [
        h("button", { type: "button", class: "btn primary", onclick: () => { result.hidden = true; start(); } }, "再試一次"),
        h("button", { type: "button", class: "btn", onclick: () => { close(); onLeave?.(); } }, "先離開"),
      ];
    result.replaceChildren(h("div", { class: "result-card" },
      h("h2", {}, passed ? "節奏對上了" : "節奏沒對上"),
      passed
        ? h("p", { class: "result-sub" }, "詭異的音樂停了。螢幕閃了一下，解鎖了")
        : h("p", { class: "result-sub tries-left" }, `還剩 ${maxTries - fails} 次機會`),
      stats,
      h("div", { class: "result-actions" }, ...buttons)));
    result.hidden = false;
  }

  // 第三次失敗：螢幕爆出刺耳雜訊、整片花掉，約 2 秒後進壞結局
  function breakScreen() {
    overlay.classList.add("breaking");
    live.textContent = "";
    playNoise();
    introTimers.push(setTimeout(() => { close(); onBreak?.(); }, 1900));
  }
  function playNoise() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const len = Math.floor(ctx.sampleRate * 1.7);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - (i / len) * 0.4);
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 1600;
      const gain = ctx.createGain();
      gain.gain.value = 0.18;
      noise.connect(filter).connect(gain).connect(ctx.destination);
      noise.onended = () => ctx.close();
      noise.start();
    } catch { /* 瀏覽器還沒允許出聲 */ }
  }

  function scheduleAuto() {
    if (!auto) return;
    chart.cues.forEach((cue) => {
      const delayMs = Math.max(0, (cue.t + offsetS - audio.currentTime) * 1000);
      if (cue.kind === "hold") {
        timers.push(setTimeout(() => { spaceHeld = true; onTap({ t: nowS() }); }, delayMs));
        timers.push(setTimeout(() => { spaceHeld = false; }, delayMs + cue.dur * 0.9 * 1000));
      } else {
        timers.push(setTimeout(() => onTap({ t: nowS() }), delayMs));
      }
    });
  }

  function start() {
    timers.forEach(clearTimeout);
    timers = [];
    judge = new Judge(chart.cues, chart.window_s, offsetS, chart.hold_need_s ?? 0.65);
    holdLatch = false;
    spaceHeld = false;
    prevAudioT = 0;
    playbackBegun = 0;
    lane.querySelectorAll(".note").forEach((n) => n.remove());
    notes = chart.cues.map((cue) => {
      const note = h("span", { class: cue.kind === "hold" ? "note hold" : "note" });
      if (cue.off) note.classList.add("off");
      note.hidden = true;
      lane.append(note);
      return note;
    });
    live.textContent = "聽前奏";
    tally.textContent = `${tryLabel()}　淨分 0 / ${chart.cues.length}`;
    audio.currentTime = 0;
    running = true;
    audio.play().then(() => {
      playbackBegun = nowS();
      scheduleAuto();
    }).catch(() => {
      // 瀏覽器常常要等玩家點過畫面才肯出聲；按「再試一次」本身就算點擊，通常第二次就播得起來
      running = false;
      stuck("音樂沒有播起來。", true);
    });
    raf = requestAnimationFrame(frame);
  }

  // 卡住時（音樂播不起來、譜讀不到）給玩家按鈕，不會整個卡在覆蓋層裡
  function stuck(text, canRetry) {
    live.textContent = text;
    const buttons = [h("button", { type: "button", class: "btn", onclick: () => { close(); onLeave?.(); } }, "先離開")];
    if (canRetry) {
      buttons.unshift(h("button", { type: "button", class: "btn primary", onclick: () => { result.hidden = true; start(); } }, "再試一次"));
    }
    result.replaceChildren(h("div", { class: "result-card" }, h("h2", {}, text), h("div", { class: "result-actions" }, ...buttons)));
    result.hidden = false;
  }

  function onKeyDown(e) {
    if (e.key.toLowerCase() === "p" && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
      onSkip?.();
      return;
    }
    if (e.code !== "Space") return;
    e.preventDefault();
    if (!sim || e.repeat) return;
    spaceHeld = true;
    onTap({ t: nowS() });
  }
  function onKeyUp(e) {
    if (e.code !== "Space") return;
    e.preventDefault();
    spaceHeld = false;
  }

  function close() {
    if (closed) return;
    closed = true;
    running = false;
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    timers = [];
    introTimers.forEach(clearTimeout);
    introSound.stop();
    audio?.pause();
    unsubs.forEach((drop) => drop());
    unsubs = [];
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    overlay.remove();
  }

  // 實機才用肌電事件判單拍；模擬用空白鍵，避免和電腦端的模擬肌電重複計算。
  if (!sim && source?.on) unsubs.push(source.on("rhythm_on", onTap));
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  fetch(CHART_URL)
    .then((r) => { if (!r.ok) throw new Error("no chart"); return r.json(); })
    .then((c) => {
      if (closed) return;
      chart = c;
      if (short) chart.cues = chart.cues.slice(0, 6);
      reshapeWindows(chart);
      audio = new Audio(AUDIO_URL);
      audio.preload = "auto";
      if (introDone) start();
    })
    .catch(() => {
      if (!closed) stuck("節拍譜沒有讀到。請確認電腦端還在執行。", false);
    });

  return { stop: close };
}

const INTRO_S = 15;    // 觸碰螢幕後的開場長度（秒）：字約 10 秒才全部浮出來，之後再讓血流一陣子

// 滴血字：字和血痕放在同一層，整層套上「黏液」濾鏡（先模糊、再把透明度收緊；邊緣加一點不規則的扭曲；
// 最後打一點濕潤的反光），血痕就會跟筆畫黏在一起、尾端鼓成血珠，滴落時先拉長再斷開。
// 每個字從一團血慢慢收成字（稍微歪斜、高低不齊）；每個字底下一到三道血從筆畫裡往下流，
// 粗細、長度、速度每次隨機，流的時候會停頓一下再繼續；有的流到底還會滴落。
// 回傳 { el, dropTimes }：dropTimes 是每一滴落下的時間（秒），開場音效在那時候加一聲輕響。
const GOO_FILTER = `
  <svg class="goo-defs" width="0" height="0" aria-hidden="true">
    <filter id="blood-goo" x="-10%" y="-10%" width="120%" height="125%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G" result="wobble"/>
      <feGaussianBlur in="wobble" stdDeviation="2.6" result="blur"/>
      <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -7" result="goo"/>
      <feGaussianBlur in="goo" stdDeviation="2.2" result="bump"/>
      <feSpecularLighting in="bump" surfaceScale="3" specularConstant="0.8" specularExponent="22" lighting-color="#ff8f80" result="shine">
        <fePointLight x="-150" y="-260" z="260"/>
      </feSpecularLighting>
      <feComposite in="shine" in2="goo" operator="in" result="shineIn"/>
      <feComposite in="goo" in2="shineIn" operator="arithmetic" k1="0" k2="1" k3="0.45" k4="0"/>
    </filter>
  </svg>`;

// 黏液濾鏡會吃掉細的筆畫，所以上面再疊一層沒有濾鏡的同樣的字（.blood-crisp），
// 讀起來清楚，暈開、黏稠的邊緣和血痕則由下面那層提供。兩層的字用同樣的歪斜、高低與浮現時間。
function dripText(text) {
  const box = h("div", { class: "screen-intro" });
  box.insertAdjacentHTML("afterbegin", GOO_FILTER);
  const wrap = h("div", { class: "blood-wrap" });
  const blood = h("div", { class: "blood" });
  const crisp = h("div", { class: "blood-crisp", "aria-hidden": "true" });
  const line = h("p", { class: "drip-text" });
  const crispLine = h("p", { class: "drip-text" });
  const dropTimes = [];
  [...text].forEach((ch, i) => {
    const appear = 1.6 + i * 0.75;
    const tilt = `${(Math.random() * 8 - 4).toFixed(1)}deg`;
    const lift = `${(Math.random() * 8 - 4).toFixed(1)}px`;
    const span = h("span", { class: "drip-char" }, ch);
    const twin = h("span", { class: "drip-char" }, ch);
    for (const el of [span, twin]) {
      el.style.animationDelay = `${appear.toFixed(2)}s`;
      el.style.setProperty("--tilt", tilt);
      el.style.setProperty("--lift", lift);
    }
    crispLine.append(twin);
    if (ch !== "，") {
      const n = 1 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) {
        const start = appear + 0.5 + Math.random() * 1.8;
        const dur = 2.6 + Math.random() * 2.6;
        const drip = h("i", { class: "drip" });
        drip.style.left = `${(18 + Math.random() * 64).toFixed(0)}%`;
        drip.style.setProperty("--len", `${Math.round(45 + Math.random() * 120)}px`);
        drip.style.setProperty("--w", `${(5 + Math.random() * 6).toFixed(1)}px`);
        drip.style.animationDelay = `${start.toFixed(2)}s`;
        drip.style.animationDuration = `${dur.toFixed(2)}s`;
        if (Math.random() < 0.45 && start + dur < INTRO_S - 0.4) {
          const drop = h("b", { class: "drop" });
          drop.style.animationDelay = `${(start + dur - 0.05).toFixed(2)}s`;
          drip.append(drop);
          dropTimes.push(start + dur);
        }
        span.append(drip);
      }
    }
    line.append(span);
  });
  blood.append(line);
  crisp.append(crispLine);
  wrap.append(blood, crisp);
  box.append(wrap);
  return { el: box, dropTimes };
}

// 開場音效：低沉的嗡鳴慢慢變大，血滴落下時一聲輕響，結尾兩下心跳。瀏覽器還不允許出聲時就安靜跳過。
function playIntroSound(dropTimes, totalS) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const t0 = ctx.currentTime + 0.05;
    const drone = ctx.createGain();
    drone.gain.setValueAtTime(0, t0);
    drone.gain.linearRampToValueAtTime(0.12, t0 + 3.5);
    drone.gain.setValueAtTime(0.12, t0 + totalS - 0.8);
    drone.gain.linearRampToValueAtTime(0, t0 + totalS);
    drone.connect(ctx.destination);
    for (const f of [41, 43.6, 82.5, 87]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = f;
      osc.connect(drone);
      osc.start(t0);
      osc.stop(t0 + totalS + 0.1);
    }
    for (const t of dropTimes) plink(ctx, t0 + t);
    thump(ctx, t0 + totalS - 1.5);
    thump(ctx, t0 + totalS - 1.1);
    const done = setTimeout(() => ctx.close().catch(() => {}), (totalS + 0.6) * 1000);
    return { stop() { clearTimeout(done); ctx.close().catch(() => {}); } };
  } catch {
    return { stop() {} };
  }
}
function plink(ctx, at) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.setValueAtTime(1500 + Math.random() * 500, at);
  osc.frequency.exponentialRampToValueAtTime(700, at + 0.12);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.035, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
  osc.connect(g).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + 0.2);
}
function thump(ctx, at) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.setValueAtTime(75, at);
  osc.frequency.exponentialRampToValueAtTime(40, at + 0.2);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  osc.connect(g).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + 0.32);
}
