// 第四關：玄關（最終抉擇與三種結局入口，依 docs/關卡設計.txt）。

import { HALF, M, face, shell } from "../../shared/space.js";
import { hasGoodEndingClues } from "../../shared/clues.js";

export const meta = {
  id: "altar",
  folder: "04_gate",
  title: "玄關",
  mood: "dim",
  clock: "3:33",
  arrive: { x: 0, z: 1.5, yaw: 0, pitch: 0.08 },
  exits: [
    { dir: "south", to: "parlor" },
    { dir: "north", to: "ending" },
  ],
  solids: [],
};

export function build(world) {
  shell(world, { southDoor: true, marks: 6 });
  world.append(
    face("altar", 360, 160, `translate(-50%, -100%) translateY(${-0.1 * M}px) translateZ(${-HALF * M + 90}px)`),
  );
  return {};
}

export function canExit() {
  return true;
}

export function line(clues = []) {
  if (hasGoodEndingClues(clues)) {
    return "你已經帶走兩片全家福碎片。推開玄關大門，打破這場束縛。";
  }
  return "玄關大門就在眼前。可以查看父母留下的錄音，或決定要不要直接離開。";
}

export function senseNeed() {
  return { eeg: false, emg: false };
}

export function openGate(fillSheet, { clues, onListenRecord, onEnding, onBack }) {
  const hasAll = hasGoodEndingClues(clues);
  const head = document.createElement("h2");
  head.textContent = "玄關大門";
  const p = document.createElement("p");
  p.className = "sheet-note";
  p.textContent = hasAll
    ? "口袋裡的兩片全家福碎片正在發熱。你已經集齊關鍵線索，推開大門就能打破儀式、迎來好結局。"
    : "玄關大門緊閉著。你可以遵守家規悄悄開門獨自離開（普通好結局），也可以退回客廳找齊兩片全家福碎片，或強行衝出大門。";

  const mkBtn = (label, primary, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = primary ? "btn primary" : "btn";
    b.textContent = label;
    b.addEventListener("click", fn);
    return b;
  };

  const listen = mkBtn("聽取父母留下的錄音", false, onListenRecord);
  const leave = mkBtn(
    hasAll ? "推開大門（迎來好結局）" : "悄悄開門離開（普通好結局）",
    true,
    () => onEnding(hasAll ? "good" : "normal"),
  );
  const rush = mkBtn("無視家規強行衝出（壞結局）", false, () => onEnding("bad"));
  const back = mkBtn("退回客廳", false, onBack);

  fillSheet([head, p], [listen, leave, rush, back]);
}
