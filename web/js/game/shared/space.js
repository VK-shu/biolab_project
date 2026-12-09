// 第一人稱房間共用尺度與幾何。

export const M = 140;
export const HALF = 5.4;
export const EYE = 1.55;
export const SPEED = 2.8;
export const WALL = 0.38;
export const BODY = 0.28;
export const EAST = HALF - 0.95;
export const SOUTH = HALF - 0.75;

export function face(className, w, h, transform, origin) {
  const el = document.createElement("div");
  el.className = `face ${className}`;
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  if (origin) el.style.transformOrigin = origin;
  el.style.transform = transform;
  return el;
}

// 每一面都是繞自己的中心旋轉（transform-origin 預設 50% 50%），所以 translate(-50%, …) 要放最前面，
// 先把面的中心對到方塊的位置再轉，和地板、牆壁的寫法一樣；放在旋轉後面會讓頂面下沉、側面偏移。
export function box(parent, cls, x, z, w, h, d, lift = 0) {
  const g = document.createElement("div");
  g.className = "prop";
  g.style.transform = `translate3d(${x * M}px, ${-lift * M}px, ${z * M}px)`;
  const W = w * M;
  const H = h * M;
  const D = d * M;
  g.append(
    face(`${cls} top`, W, D, `translate(-50%, -50%) rotateX(90deg) translateZ(${H}px)`),
    face(`${cls} south`, W, H, `translate(-50%, -100%) translateZ(${D / 2}px)`),
    face(`${cls} north`, W, H, `translate(-50%, -100%) rotateY(180deg) translateZ(${D / 2}px)`),
    face(`${cls} east`, D, H, `translate(-50%, -100%) rotateY(90deg) translateZ(${W / 2}px)`),
    face(`${cls} west`, D, H, `translate(-50%, -100%) rotateY(-90deg) translateZ(${W / 2}px)`),
  );
  parent.append(g);
  return g;
}

// 貼在牆上的平面，面朝房間內側，底邊離地 lift 公尺。wall 是它貼的那面牆。
const FACE_ROOM = { west: "rotateY(90deg)", south: "rotateY(180deg)", east: "rotateY(-90deg)", north: "" };
export function decal(parent, cls, x, z, w, h, lift, wall = "west") {
  const g = document.createElement("div");
  g.className = "prop";
  g.style.transform = `translate3d(${x * M}px, ${-lift * M}px, ${z * M}px)`;
  g.append(face(cls, w * M, h * M, `translate(-50%, -100%) ${FACE_ROOM[wall]}`));
  parent.append(g);
  return g;
}

// 三位數密碼掛鎖（臥室抽屜、走廊螢幕蓋子共用）：上面是鎖在門片上的搭扣鐵片，
// 下端的縫裡穿出固定在另一邊的扣環，掛鎖的鎖勾穿過扣環；舊黃銅鎖身，下半部凹槽裡三個轉輪，
// 中間一排是現在的數字，上下露出半個前後的數字。圖的單位約 2 毫米，cls 決定它在面上的位置與大小。
const LOCK_WHEELS = [0, 1, 2].map((i) => {
  const cx = 11 + i * 9;
  const digit = (n, y, sy, op) =>
    `<text transform="translate(${cx} ${y}) scale(1 ${sy})" opacity="${op}">${n}</text>`;
  return `<rect x="${cx - 3.9}" y="59" width="7.8" height="16" rx="1" fill="url(#pl-wheel)"/>` +
    digit(9, 62.4, 0.45, 0.5) + digit(0, 69.9, 1, 1) + digit(1, 75.6, 0.45, 0.45) +
    `<path d="M${cx - 3.9} 59.2v15.6M${cx + 3.9} 59.2v15.6" stroke="#0d0904" stroke-width=".7"/>`;
}).join("");
const LOCK_SVG = `<svg viewBox="0 0 40 84" aria-hidden="true">
  <defs>
    <linearGradient id="pl-steel" x1="0" x2="1"><stop offset="0" stop-color="#3f403e"/><stop offset=".45" stop-color="#7d7e79"/><stop offset="1" stop-color="#474844"/></linearGradient>
    <linearGradient id="pl-chrome" x1="0" x2="1"><stop offset="0" stop-color="#545552"/><stop offset=".3" stop-color="#c9cac4"/><stop offset=".52" stop-color="#7f807b"/><stop offset=".74" stop-color="#dedfd9"/><stop offset="1" stop-color="#5e5f5b"/></linearGradient>
    <linearGradient id="pl-brass" x1="0" x2="1"><stop offset="0" stop-color="#4a3912"/><stop offset=".17" stop-color="#8d7237"/><stop offset=".38" stop-color="#bc9f5e"/><stop offset=".6" stop-color="#977a3d"/><stop offset=".86" stop-color="#65501d"/><stop offset="1" stop-color="#3a2c0c"/></linearGradient>
    <linearGradient id="pl-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c8" stop-opacity=".28"/><stop offset=".1" stop-color="#fff2c8" stop-opacity="0"/><stop offset=".75" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
    <linearGradient id="pl-wheel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1407"/><stop offset=".28" stop-color="#7d6431"/><stop offset=".5" stop-color="#b19353"/><stop offset=".72" stop-color="#7d6431"/><stop offset="1" stop-color="#1c1407"/></linearGradient>
  </defs>
  <rect x="13" y="0" width="14" height="31" rx="2" fill="url(#pl-steel)" stroke="#262624" stroke-width=".6"/>
  <circle cx="20" cy="5" r="1.9" fill="#686964" stroke="#262624" stroke-width=".5"/><path d="M18.7 5h2.6" stroke="#262624" stroke-width=".7"/>
  <circle cx="20" cy="12" r="1.9" fill="#686964" stroke="#262624" stroke-width=".5"/><path d="M19.1 11.1l1.8 1.8" stroke="#262624" stroke-width=".7"/>
  <rect x="16.4" y="18" width="7.2" height="10.4" rx="2" fill="#0f0e0c"/>
  <path d="M14 55V27a6 6 0 0 1 12 0v28" fill="none" stroke="url(#pl-chrome)" stroke-width="3.4"/>
  <rect x="18" y="18.5" width="4" height="9.2" rx="1.7" fill="url(#pl-chrome)" stroke="#33332f" stroke-width=".5"/>
  <rect x="3" y="44" width="34" height="38" rx="4.5" fill="url(#pl-brass)"/>
  <rect x="3" y="44" width="34" height="38" rx="4.5" fill="url(#pl-shade)"/>
  <path d="M7.5 45.3h25" stroke="#e8d397" stroke-opacity=".5" stroke-width=".8" stroke-linecap="round"/>
  <ellipse cx="29" cy="51" rx="5" ry="2.6" fill="#2b1f08" opacity=".28"/>
  <ellipse cx="10" cy="79.5" rx="6.5" ry="1.8" fill="#1a1204" opacity=".4"/>
  <rect x="5.6" y="57.6" width="28.8" height="18.8" rx="2" fill="#120d06"/>
  <g font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="7.4" text-anchor="middle" fill="#160f04">${LOCK_WHEELS}</g>
  <rect x="5.6" y="57.6" width="28.8" height="18.8" rx="2" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="1"/>
  <path d="M3.6 67h1.6M34.8 67h1.6" stroke="#2e2206" stroke-width=".8"/>
</svg>`;
export function padlock(cls) {
  const el = document.createElement("span");
  el.className = `padlock ${cls}`;
  el.innerHTML = LOCK_SVG;
  return el;
}

// 門開在北牆或南牆上。hz 是房間南北向的半寬，x 是門在牆上的東西向位置（預設正中間）。
export function door(dir, hz = HALF, x = 0) {
  const spin = dir === "south" ? "rotateY(180deg)" : "";
  return face(`door ${dir}`, 120, 260, `translate(-50%, -108%) translateX(${x * M}px) ${spin} translateZ(${-hz * M + 14}px)`);
}

// 踢腳板。hx、hz 是房間東西向、南北向的半寬（公尺），方形房間兩個一樣。
// southGap = [x0, x1]：南牆這一段開了通道（走廊盡頭的轉角），踢腳板在這裡斷開。
export function skirt(world, hx = HALF, hz = hx, southGap = null) {
  box(world, "trim", 0, -hz + 0.08, hx * 2 - 0.2, 0.16, 0.1);
  const spans = southGap ? [[-hx + 0.1, southGap[0]], [southGap[1], hx - 0.1]] : [[-hx + 0.1, hx - 0.1]];
  for (const [a, b] of spans) box(world, "trim", (a + b) / 2, hz - 0.08, b - a, 0.16, 0.1);
  box(world, "trim", -hx + 0.08, 0, 0.1, 0.16, hz * 2 - 0.2);
  box(world, "trim", hx - 0.08, 0, 0.1, 0.16, hz * 2 - 0.2);
}

export function talismans(world, count, hz = HALF) {
  const spots = [-1.5, -0.4, 0.7, 1.5, -1.1, 1.1];
  for (let i = 0; i < count; i++) {
    const x = spots[i];
    const wall = i % 2 === 0 ? "rotateY(180deg)" : "";
    world.append(face("talisman", 46, 150, `translate(-50%, -100%) ${wall} translateX(${x * M}px) translateY(${-1.7 * M}px) translateZ(${-hz * M + 10}px)`));
  }
}

// 房間外殼：地板、天花板、四面牆、門、踢腳板。預設是 HALF 見方；
// 走廊這種長條形用 hx（東西向半寬）、hz（南北向半寬）分開給，關卡的 meta 也要寫同樣的 hx、hz。
// height 是天花板高度（公尺）。
export function shell(world, { southDoor = true, northDoor = true, southDoorX = 0, marks = 0, hx = HALF, hz = HALF, southGap = null, height = 3 } = {}) {
  const w = (hx * 2 + 0.4) * M;   // 東西向：南北牆、地板、天花板的寬
  const d = (hz * 2 + 0.4) * M;   // 南北向：東西牆的寬、地板與天花板的深
  const h = height * M;   // 天花板高度（公尺），預設 3；臥室比較低
  world.append(
    face("floor", w, d, `translate(-50%, -50%) rotateX(90deg) translateZ(0px)`),
    face("ceiling", w, d, `translate(-50%, -50%) rotateX(-90deg) translateZ(${-h}px)`),
    face("wall north", w, h, `translate(-50%, -100%) translateZ(${-hz * M}px)`),
    face("wall south", w, h, `translate(-50%, -100%) rotateY(180deg) translateZ(${-hz * M}px)`),
    face("wall west", d, h, `translate(-50%, -100%) rotateY(90deg) translateZ(${-hx * M}px)`),
    face("wall east", d, h, `translate(-50%, -100%) rotateY(-90deg) translateZ(${-hx * M}px)`),
  );
  if (northDoor) world.append(door("north", hz));
  if (southDoor) world.append(door("south", hz, southDoorX));
  skirt(world, hx, hz, southGap);
  if (marks) talismans(world, marks, hz);
}

export function hits(x, z, solids) {
  return (solids || []).some((b) => Math.abs(x - b.x) < b.hw + BODY && Math.abs(z - b.z) < b.hd + BODY);
}

export function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
export function wrap(rad) { return Math.atan2(Math.sin(rad), Math.cos(rad)); }

export function aim(pose) {
  return {
    north: Math.abs(wrap(pose.yaw)) < 0.7,
    south: Math.abs(wrap(pose.yaw - Math.PI)) < 0.7,
    east: Math.abs(wrap(pose.yaw - Math.PI / 2)) < 0.7,
    west: Math.abs(wrap(pose.yaw + Math.PI / 2)) < 0.7,
  };
}

export function look(pose) {
  return {
    north: pose.z < -1.35 && Math.abs(wrap(pose.yaw)) < 0.75,
    south: pose.z > 1.35 && Math.abs(wrap(pose.yaw - Math.PI)) < 0.75,
  };
}

export function axis(held, pos, pos2, neg, neg2) {
  return (held.has(pos) || held.has(pos2) ? 1 : 0) - (held.has(neg) || held.has(neg2) ? 1 : 0);
}
