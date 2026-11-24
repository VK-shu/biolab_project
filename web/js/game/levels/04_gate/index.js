// 第四關：玄關。內容稍後再做；目前只佔位，讓 1→2→3→4 流程能走完。

import { HALF, M, face, shell } from "../../shared/space.js";

export const meta = {
  id: "altar",
  folder: "04_gate",
  title: "玄關",
  mood: "altar",
  clock: "3:33",
  arrive: { x: 0, z: 1.05, yaw: 0, pitch: 0.12 },
  exits: [
    { dir: "south", to: "parlor" },
    { dir: "north", to: "ending" },
  ],
  solids: [],
};

export function build(world) {
  shell(world, { southDoor: true, marks: 6 });
  world.append(face("altar", 420, 220, `translate(-50%, -100%) translateY(${-0.15 * M}px) translateZ(${-HALF * M + 70}px)`));
  for (const x of [-1.3, -0.65, 0.65, 1.3]) {
    world.append(face("candle", 24, 64 + Math.abs(x) * 10, `translate(-50%, -100%) translateX(${x * M}px) translateY(${-0.55 * M}px) translateZ(${-HALF * M + 80}px)`));
  }
  return {};
}

export function canExit() {
  return true;
}

export function line() {
  return "第四關還沒寫。往前可結束這次生醫流程測試。";
}

export function senseNeed() {
  return { eeg: false, emg: false };
}

export function openStub(fillSheet, { onEnd, onBack }) {
  const head = document.createElement("h2");
  head.textContent = "玄關（暫緩）";
  const note = document.createElement("p");
  note.className = "sheet-note";
  note.textContent = "結局與線索之後再接。現在可結束測試，或退回客廳。";
  const end = document.createElement("button");
  end.type = "button";
  end.className = "btn primary";
  end.textContent = "結束測試";
  end.addEventListener("click", onEnd);
  const back = document.createElement("button");
  back.type = "button";
  back.className = "btn";
  back.textContent = "退回客廳";
  back.addEventListener("click", onBack);
  fillSheet([head, note], [end, back]);
}
