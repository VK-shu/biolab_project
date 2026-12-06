// 走廊中控螢幕解鎖後的桌面：只有三個以日期命名的資料夾。
//   點錯（20250606、20050308）：畫面瞬間變黑，扭曲的鬼臉加尖叫閃現，再彈回桌面。
//   同一個錯的資料夾點到第 3 次：螢幕碎裂黑屏，黑影從走廊深處的黑暗急速逼近，昏過去（隱藏壞結局，呼叫 onBreak）。
//   點對（20260605）：裡面只有一篇電子日記（劇情 p2）；第一次關掉日記時呼叫 onDiary（走廊一側的黑暗散開）。
// hits 是每個錯的資料夾已經點過幾次（存在存檔裡，關掉螢幕再打開也會累計），每點一次呼叫 onWrong(資料夾, 次數)。
// 鬼臉目前用程式畫，之後有美術圖可以換掉 .ghost-face。

import { h } from "../../../ui.js";
import { audioOut } from "../../shared/volume.js";
import { EDIARY } from "../../shared/clues.js";

export const FOLDERS = ["20260605", "20250606", "20050308"];
const RIGHT = "20260605";
const BREAK_AT = 3;

export function openDesktop(host, { hits = {}, diaryRead = false, onWrong, onBreak, onDiary, onClose }) {
  const overlay = h("section", { class: "level-overlay desktop-overlay" });
  const bezel = h("div", { class: "screen-bezel" });
  const screen = h("div", { class: "screen desktop" });
  const bar = h("div", { class: "desk-bar" },
    h("span", {}, "家庭中控系統"),
    h("span", { class: "desk-status" }, "訊號　×"),
    h("span", { class: "desk-clock" }, "02:05"));   // 跟鬧鐘、HUD 一樣停在 02:05
  const icons = h("div", { class: "desk-icons" });
  FOLDERS.forEach((name, i) => {
    const [x, y] = folderSpots()[i];
    const icon = h("button", { type: "button", class: "desk-folder", onclick: () => openFolder(name) },
      h("i", { class: "folder-shape" }),
      h("span", {}, name));
    icon.style.left = `${x}%`;
    icon.style.top = `${y}%`;
    icons.append(icon);
  });
  const foot = h("div", { class: "desk-foot" },
    h("button", { type: "button", class: "btn", onclick: () => close(true) }, "關閉螢幕"));
  const layer = h("div", { class: "desk-layer" });
  screen.append(bar, icons, foot, layer);
  bezel.append(screen);
  overlay.append(bezel);
  host.append(overlay);

  let busy = false;
  let closed = false;
  let read = diaryRead;
  checkScareImage();
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function openFolder(name) {
    if (busy || closed) return;
    if (name === RIGHT) {
      showDiary();
      return;
    }
    const n = (hits[name] || 0) + 1;
    hits[name] = n;
    onWrong?.(name, n);
    if (n >= BREAK_AT) breakDown();
    else jumpScare();
  }

  // 點錯：畫面瞬間全黑，安靜了快兩秒，只聽得到很輕的呼吸聲 → 鬼臉猛地撲到眼前、扭曲、尖叫 →
  // 雜訊爆開、畫面撕裂、閃紅 → 慢慢回到桌面
  function jumpScare() {
    busy = true;
    screen.classList.add("blackout");
    breath();
    later(() => {
      const face = ghostFace();
      layer.append(face);
      scream();
      later(() => {
        face.classList.add("leave");
        staticBurst();
      }, 1000);
      later(() => {
        face.remove();
        screen.classList.remove("blackout");
        screen.classList.add("come-back");
        later(() => screen.classList.remove("come-back"), 600);
        busy = false;
      }, 1500);
    }, 1800);
  }

  // 同一個錯的點到第三次：螢幕碎成蛛網、黑掉 → 黑影從走廊深處急速逼近，填滿整個視線 → 昏過去
  function breakDown() {
    busy = true;
    layer.append(cracks());
    shatter();
    overlay.classList.add("shatter");
    later(() => {
      overlay.classList.add("rush");
      overlay.append(rushFigure());
      rumble();
    }, 900);
    later(() => overlay.classList.add("faint"), 2500);
    later(() => {
      close(false);
      onBreak?.();
    }, 3300);
  }

  // 點對：日記視窗。第一次關掉時通知外面（走廊一側的黑暗散開）
  function showDiary() {
    busy = true;
    const body = h("div", { class: "diary-body" }, h("b", {}, EDIARY.date), ...EDIARY.lines.map((t) => h("p", {}, t)));
    const win = h("div", { class: "desk-window" },
      h("div", { class: "desk-window-bar" },
        h("span", {}, `${RIGHT}／${EDIARY.file}`),
        h("button", { type: "button", class: "desk-x", "aria-label": "關閉日記", onclick: closeDiary }, "×")),
      body);
    layer.append(win);
    function closeDiary() {
      win.remove();
      busy = false;
      if (!read) {
        read = true;
        onDiary?.();
      }
    }
  }

  function onKey(e) {
    if (e.key !== "Escape" || busy) return;
    e.preventDefault();
    close(true);
  }
  window.addEventListener("keydown", onKey);

  function close(byPlayer) {
    if (closed) return;
    closed = true;
    timers.forEach(clearTimeout);
    window.removeEventListener("keydown", onKey);
    overlay.remove();
    if (byPlayer) onClose?.();
  }

  return { stop: () => close(false) };
}

// 三個資料夾散落在桌面上：桌面切成 4×3 格，隨機挑三格、在格子裡再隨機偏一點，所以不會重疊。
// 每次載入遊戲挑一次，同一局裡開關螢幕位置不變。回傳每個資料夾左上角的百分比位置。
let spots = null;
function folderSpots() {
  if (spots) return spots;
  const cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) cells.push([c, r]);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  spots = cells.slice(0, FOLDERS.length).map(([c, r]) => [
    Math.round(c * 25 + 2 + Math.random() * 9),
    Math.round(r * 33 + 1 + Math.random() * 6),
  ]);
  return spots;
}

// 鬼臉：如果放了美術圖（assets/images/jumpscare.png）就用圖，沒有就用程式畫的臉：
// 慘白拉長的臉、凹陷的臉頰、黑洞般的眼窩裡兩點白色瞳孔直直盯著你、流下的黑淚、
// 張到不自然的嘴和參差的牙；整張臉一直扭曲蠕動，邊緣有紅藍錯位。
const SCARE_IMAGE = "/assets/images/jumpscare.png";
let scareImageOk = null;
function checkScareImage() {
  if (scareImageOk !== null) return;
  scareImageOk = false;
  const img = new Image();
  img.onload = () => { scareImageOk = true; };
  img.src = SCARE_IMAGE;
}
const GHOST_SVG = `
  <svg class="ghost-face" viewBox="0 0 300 400" aria-hidden="true">
    <defs>
      <radialGradient id="ghost-skin" cx="50%" cy="38%" r="62%">
        <stop offset="0" stop-color="#ece7dc"/><stop offset="0.5" stop-color="#a7a194"/><stop offset="1" stop-color="#141210"/>
      </radialGradient>
      <radialGradient id="ghost-socket" cx="50%" cy="45%" r="55%">
        <stop offset="0" stop-color="#000"/><stop offset="0.72" stop-color="#060403"/><stop offset="1" stop-color="#3a3530" stop-opacity="0"/>
      </radialGradient>
      <filter id="ghost-warp">
        <feTurbulence type="fractalNoise" baseFrequency="0.018 0.05" numOctaves="2" seed="4">
          <animate attributeName="baseFrequency" dur="0.5s" values="0.018 0.05;0.03 0.08;0.018 0.05" repeatCount="indefinite"/>
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" scale="16"/>
      </filter>
    </defs>
    <g filter="url(#ghost-warp)">
      <path d="M150 10 C232 12 270 92 263 182 C256 272 220 362 150 394 C80 362 44 272 37 182 C30 92 68 12 150 10 Z" fill="url(#ghost-skin)"/>
      <ellipse cx="86" cy="238" rx="34" ry="62" fill="#2a2420" opacity="0.5"/>
      <ellipse cx="214" cy="238" rx="34" ry="62" fill="#2a2420" opacity="0.5"/>
      <ellipse cx="100" cy="160" rx="44" ry="54" fill="url(#ghost-socket)" transform="rotate(-10 100 160)"/>
      <ellipse cx="202" cy="154" rx="48" ry="58" fill="url(#ghost-socket)" transform="rotate(14 202 154)"/>
      <circle cx="108" cy="168" r="4" fill="#f6f3ea"/>
      <circle cx="194" cy="160" r="4.5" fill="#f6f3ea"/>
      <path d="M94 208 C92 240 98 264 90 304" stroke="#0b0807" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M210 210 C214 236 206 276 214 322" stroke="#0b0807" stroke-width="7" fill="none" stroke-linecap="round"/>
      <path d="M82 270 C108 246 192 246 220 270 C216 342 188 384 150 386 C112 384 86 342 82 270 Z" fill="#040101"/>
      <path d="M88 272 Q150 250 214 272 L206 280 L198 296 L190 280 L182 298 L174 280 L166 300 L158 280 L150 304 L142 280 L134 300 L126 280 L118 298 L110 280 L102 296 L94 280 Z" fill="#d6cfbe"/>
      <path d="M104 362 L112 346 L122 364 L134 344 L146 368 L156 344 L168 366 L180 346 L190 362 Q150 382 104 362 Z" fill="#c9c1ae"/>
      <path d="M150 18 L142 58 L156 90 L146 118 M246 120 L228 140 L236 168" stroke="#3a332c" stroke-width="2" fill="none"/>
    </g>
  </svg>`;
function ghostFace() {
  const box = h("div", { class: "scare" });
  const face = h("div", { class: "scare-ghost" });
  if (scareImageOk) face.append(h("img", { class: "ghost-face", src: SCARE_IMAGE, alt: "" }));
  else face.innerHTML = GHOST_SVG;
  box.append(face);
  return box;
}

// 螢幕碎裂的裂痕：從一點往外放射的線
function cracks() {
  const box = h("div", { class: "cracks" });
  box.innerHTML = `
    <svg viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="rgba(230,240,238,0.85)" stroke-width="1.4" stroke-linecap="round">
        <path d="M232 104 L300 30 L330 4"/><path d="M232 104 L360 80 L400 70"/><path d="M232 104 L380 170 L400 200"/>
        <path d="M232 104 L290 240 L300 260"/><path d="M232 104 L180 210 L160 260"/><path d="M232 104 L90 160 L0 190"/>
        <path d="M232 104 L120 60 L0 40"/><path d="M232 104 L200 20 L190 0"/>
        <path d="M262 72 L280 96 L270 122 L248 128" /><path d="M210 140 L190 120 L196 92 L220 82"/>
        <path d="M300 30 L320 60"/><path d="M180 210 L215 222"/><path d="M90 160 L110 130"/>
      </g>
    </svg>`;
  return box;
}

// 從走廊深處衝過來的黑影：類人形的輪廓、兩點紅光的眼睛
function rushFigure() {
  return h("div", { class: "rush-scene" },
    h("div", { class: "rush-figure" },
      h("i", { class: "rush-eye left" }),
      h("i", { class: "rush-eye right" })));
}

// ---- 音效（WebAudio，瀏覽器還不允許出聲時就安靜跳過） ----
function withAudio(build) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const out = audioOut(ctx);
    const total = build(ctx, ctx.currentTime + 0.02, out);
    setTimeout(() => ctx.close().catch(() => {}), (total + 0.5) * 1000);
  } catch { /* 瀏覽器還沒允許出聲 */ }
}
function noiseBuffer(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}
// 黑暗裡的呼吸聲：兩口很輕、很近的吸氣（濾過的雜訊慢慢變大再收掉）
function breath() {
  withAudio((ctx, t, out) => {
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 700;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (const at of [0.25, 1.0]) {
      g.gain.exponentialRampToValueAtTime(0.07, t + at + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.7);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer(ctx, 1.8);
    noise.connect(bp).connect(g).connect(out);
    noise.start(t);
    return 1.8;
  });
}
// 尖叫：刺耳的鋸齒波從高往下滑，疊幾個不協和的音，加一點雜訊
function scream() {
  withAudio((ctx, t, out) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.36, t + 0.02);
    g.gain.setValueAtTime(0.36, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    g.connect(out);
    for (const [f0, f1] of [[1380, 520], [1460, 600], [1010, 390], [2100, 900]]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + 0.95);
      osc.connect(g);
      osc.start(t);
      osc.stop(t + 1.02);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer(ctx, 1.0);
    const ng = ctx.createGain();
    ng.gain.value = 0.16;
    noise.connect(ng).connect(g);
    noise.start(t);
    return 1.05;
  });
}
// 鬼臉離開時的雜訊爆開：短促、刺耳的高頻雜訊
function staticBurst() {
  withAudio((ctx, t, out) => {
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer(ctx, 0.5);
    noise.connect(hp).connect(g).connect(out);
    noise.start(t);
    return 0.5;
  });
}
// 玻璃碎裂：短促的高頻雜訊加幾聲清脆的響
function shatter() {
  withAudio((ctx, t, out) => {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer(ctx, 0.5);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    noise.connect(hp).connect(g).connect(out);
    noise.start(t);
    for (let i = 0; i < 6; i++) {
      const at = t + 0.03 + Math.random() * 0.3;
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.frequency.value = 2600 + Math.random() * 2600;
      og.gain.setValueAtTime(0.0001, at);
      og.gain.exponentialRampToValueAtTime(0.06, at + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, at + 0.15);
      osc.connect(og).connect(out);
      osc.start(at);
      osc.stop(at + 0.16);
    }
    return 0.6;
  });
}
// 黑影逼近：越來越大的低頻轟鳴，最後一聲重擊
function rumble() {
  withAudio((ctx, t, out) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 1.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    g.connect(out);
    for (const f of [38, 41, 77]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.linearRampToValueAtTime(f * 1.6, t + 1.5);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 260;
      osc.connect(lp).connect(g);
      osc.start(t);
      osc.stop(t + 1.85);
    }
    const hit = ctx.createOscillator();
    const hg = ctx.createGain();
    hit.frequency.setValueAtTime(90, t + 1.55);
    hit.frequency.exponentialRampToValueAtTime(35, t + 1.9);
    hg.gain.setValueAtTime(0.0001, t + 1.55);
    hg.gain.exponentialRampToValueAtTime(0.5, t + 1.57);
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
    hit.connect(hg).connect(out);
    hit.start(t + 1.55);
    hit.stop(t + 2.05);
    return 2.1;
  });
}
