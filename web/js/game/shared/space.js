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

// 門開在北牆或南牆上。hz 是房間南北向的半寬，x 是門在牆上的東西向位置（預設正中間）。
export function door(dir, hz = HALF, x = 0) {
  const spin = dir === "south" ? "rotateY(180deg)" : "";
  return face(`door ${dir}`, 120, 260, `translate(-50%, -108%) translateX(${x * M}px) ${spin} translateZ(${-hz * M + 14}px)`);
}

// 踢腳板。hx、hz 是房間東西向、南北向的半寬（公尺），方形房間兩個一樣。
export function skirt(world, hx = HALF, hz = hx) {
  box(world, "trim", 0, -hz + 0.08, hx * 2 - 0.2, 0.16, 0.1);
  box(world, "trim", 0, hz - 0.08, hx * 2 - 0.2, 0.16, 0.1);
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
export function shell(world, { southDoor = true, northDoor = true, southDoorX = 0, marks = 0, hx = HALF, hz = HALF } = {}) {
  const w = (hx * 2 + 0.4) * M;   // 東西向：南北牆、地板、天花板的寬
  const d = (hz * 2 + 0.4) * M;   // 南北向：東西牆的寬、地板與天花板的深
  const h = 3 * M;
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
  skirt(world, hx, hz);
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
