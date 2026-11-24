// 第一關：臥室。專注浮字 → 握拳點亮 → 貓眼／照片／密碼櫃 → 貼符推門。

import { EAST, HALF, M, SOUTH, box, decal, face, shell } from "../../shared/space.js";

export const meta = {
  id: "bedroom",
  folder: "01_bedroom",
  title: "臥室",
  mood: "dark",
  clock: "",
  arrive: { x: 0, z: 0.35, yaw: Math.PI, pitch: 0.16 },
  exits: [{ dir: "north", to: "corridor" }],
  solids: [
    { x: EAST, z: -0.25, hw: 0.62, hd: 1.25 },
    { x: EAST, z: 1.55, hw: 0.34, hd: 0.3 },
    { x: -1.3, z: SOUTH, hw: 0.9, hd: 0.38 },
    { x: -1.3, z: SOUTH - 0.85, hw: 0.26, hd: 0.26 },
    { x: 0.55, z: SOUTH, hw: 0.4, hd: 0.24 },
    { x: 2.15, z: SOUTH - 0.05, hw: 0.52, hd: 0.34 },
  ],
};

export function build(world) {
  shell(world, { southDoor: false, marks: 0 });
  const north = world.querySelector(".door.north");
  const yellow = document.createElement("span");
  yellow.className = "door-mark";
  yellow.textContent = "才";
  const green = document.createElement("span");
  green.className = "door-mark green";
  green.textContent = "开";
  north.append(yellow, green, face("peephole", 28, 28, "translate(-50%, -20%)"));
  world.append(face("opening", 100, 250, `translate(-50%, -108%) translateZ(${-HALF * M + 18}px)`));
  world.append(face("doorslit", 90, 10, `translate(-50%, -100%) translateY(${-0.02 * M}px) translateZ(${-HALF * M + 36}px)`));
  world.append(face("rug", 320, 220, `translate(-50%, -50%) rotateX(90deg) translateZ(4px)`));
  box(world, "bed", EAST, -0.25, 1.2, 0.5, 2.45);
  box(world, "headboard", EAST, 1.02, 1.25, 0.95, 0.1);
  box(world, "pillow", EAST, 0.72, 0.62, 0.14, 0.36, 0.5);
  box(world, "nightstand", EAST, 1.55, 0.58, 0.58, 0.48);
  box(world, "alarm", EAST - 0.08, 1.42, 0.26, 0.14, 0.06, 0.58);
  box(world, "phone", EAST + 0.08, 1.66, 0.1, 0.02, 0.18, 0.58);
  box(world, "desk", -1.3, SOUTH, 1.7, 0.74, 0.68);
  box(world, "monitor", -1.3, SOUTH + 0.18, 0.72, 0.46, 0.08, 0.74);
  box(world, "chair", -1.3, SOUTH - 0.85, 0.42, 0.48, 0.42);
  box(world, "bookcase", 0.55, SOUTH, 0.74, 1.8, 0.4);
  box(world, "wardrobe", 2.15, SOUTH - 0.05, 0.98, 1.95, 0.58);
  box(world, "paper-corner", 2.48, SOUTH - 0.32, 0.05, 0.18, 0.02, 1.25);
  decal(world, "window", -HALF + 0.04, 0.2, 1.45, 1.7, 0.2);
  decal(world, "cloth", -HALF + 0.12, 0.2, 1.7, 2.05, 0.05);
  return {};
}

export function canExit(flags) {
  return !!flags.door;
}

export function target(pose, flags, gaze) {
  if (!flags.lit) return "";
  const near = HALF - 2.5;
  if (gaze.north && pose.z < -near) return "door";
  if (gaze.west && pose.x < -near) return "window";
  if (gaze.east && pose.x > near) return "stand";
  if (gaze.south && pose.z > near) return pose.x > 0.6 ? "wardrobe" : "desk";
  return "";
}

export function line(flags, mood, spot, focusing, source) {
  const eegOn = !!(source?.state?.eeg_connected || source?.sim?.eeg);
  const emgOn = !!(source?.state?.emg_connected || source?.sim?.emg);
  if (!flags.read) {
    if (!eegOn) return "伸手不見五指。腦波沒有接上，字浮不出來。";
    return focusing ? "盯住紅點，字慢慢清楚。" : "伸手不見五指。盯著正中央的紅點，把注意力集中上去。";
  }
  if (!flags.lit) {
    if (!emgOn) return "字已經清楚。肌電沒有接上，握不住。";
    return mood.grip > 0 ? "握住。" : "照那行字，握緊約一秒。";
  }
  if (spot === "door") {
    if (!flags.stuck) return "門上貼著「才」。貓眼正中間有個紅點。";
    if (!flags.seen) return "綠符貼上了。貓眼還沒看清楚。";
    if (!flags.door) return mood.push > 0 ? "門在動。" : "看著門，握緊，把它推開。";
    return "門開了一條縫。往前走。";
  }
  if (spot === "window") return flags.photo ? "黑布底下的全家福已經在口袋裡。" : "黑布下緣翹起來。可以掀開。";
  if (spot === "stand") return flags.charm ? "抽屜已經開過。" : "床頭櫃上鎖著。鬧鐘停在 02:05。";
  if (spot === "desk") return "電腦和插座都是死的。鍵盤旁壓著一本 Python 手冊。";
  if (spot === "wardrobe") return "衣櫃門縫夾著一角黃紙。";
  return "床在左側，門在床尾。窗戶被黑布封死。";
}

export function actLabel(flags, spot) {
  if (!flags.lit || !spot) return "";
  if (spot === "door") {
    if (!flags.seen) return "看貓眼";
    if (flags.charm && !flags.stuck) return "貼上綠符";
    return "";
  }
  if (spot === "window") return "掀開黑布";
  if (spot === "stand" && !flags.charm) return "轉開抽屜";
  if (spot === "desk" || spot === "wardrobe") return "查看";
  return "";
}

export function senseNeed(flags, sheetKind, targetSpot) {
  const onDial = sheetKind === "stand" || sheetKind === "drawer";
  return {
    eeg: !flags.read || (sheetKind === "door" && !flags.seen),
    emg: (flags.read && !flags.lit) || onDial || (flags.stuck && flags.seen && !flags.door && targetSpot === "door"),
  };
}
