// 第三關：客廳追擊。
// 規則（與使用者定的設定一致）：
//   - 每眨一次眼，怪物就靠近一步（用電腦端既有的眨眼事件 blink）。
//   - 眨眼累積到 5 次，怪物殺掉你，退回客廳入口，眨眼次數歸零。
//   - 低頭閉眼祈禱：EEG 判定為放鬆並持續 7 秒，就逃過（flags.hid）。
// 模擬：B 鍵＝眨眼；R 鍵＝放鬆、F 鍵＝專注（與其他關相同）。

import { HALF, M, face, shell } from "../../shared/space.js";

export const BLINK_LIMIT = 5;   // 眨眼累積到這次數就被殺
export const MAX_CAUGHT = 3;    // 在客廳被殺滿這次數觸發壞結局
export const PRAY_S = 7;        // 放鬆持續多久才逃過
export const PRAY_DECAY = 0.5;  // 中斷時，已累積的秒數以這個速度慢慢退（EEG 偶爾會跳一下，不要一跳就歸零）

export const meta = {
  id: "parlor",
  folder: "03_chase",
  title: "客廳",
  mood: "dim",
  clock: "02:05",
  arrive: { x: 0, z: 1.4, yaw: 0, pitch: 0.1 },
  exits: [
    { dir: "south", to: "corridor" },
    { dir: "north", to: "altar" },
  ],
  solids: [],
};

export function build(world) {
  shell(world, { southDoor: true, marks: 4 });
  world.append(
    face("candle", 28, 70, `translate(-50%, -100%) translateX(${-0.9 * M}px) translateY(${-0.1 * M}px)`),
    face("candle", 28, 80, `translate(-50%, -100%) translateX(${0.9 * M}px) translateY(${-0.1 * M}px)`),
    face("altar", 360, 160, `translate(-50%, -100%) translateY(${-0.1 * M}px) translateZ(${-HALF * M + 90}px)`),
  );
  const monster = createMonster();
  world.append(monster);
  return { monster };
}

export function createMonster() {
  const body = face("monster chase show", 200, 340, `translate(-50%, -100%) translateY(${-0.05 * M}px) translateZ(${-2.0 * M}px) scale(0.95)`);
  body.style.setProperty("--threat", "0");
  const skull = document.createElement("span");
  skull.className = "skull";
  const eyeL = document.createElement("i");
  eyeL.className = "eye-glow left";
  const eyeR = document.createElement("i");
  eyeR.className = "eye-glow right";
  skull.append(eyeL, eyeR);
  const left = document.createElement("span");
  left.className = "arm left";
  const right = document.createElement("span");
  right.className = "arm right";
  const claw = document.createElement("span");
  claw.className = "claw";
  body.append(skull, left, right, claw);
  return body;
}

export function canExit(flags, dir) {
  if (dir === "north") return !!flags.hid;
  return true;
}

export function line(flags, mood, relaxing, clues = []) {
  if (flags.hid) {
    const has1 = clues.includes("photo_shard_1");
    const has2 = clues.includes("photo_shard_2");
    if (!has1 || !has2) return "祂退進暗處了。客廳祭壇旁散落著全家福碎片，可先撿取再往玄關走。";
    return "兩片全家福碎片都收進背包了。往前走進玄關。";
  }
  if (mood.caught) return `祂抓住你了（失誤 ${flags.caughtCount || 0} / ${MAX_CAUGHT}）。你被退回客廳入口。`;
  if (relaxing && mood.pray > 0) return `閉眼祈禱　${mood.pray.toFixed(1)} / ${PRAY_S} 秒`;
  if (mood.blinks === 0) return "祂在走廊盡頭。閉上眼祈禱，放鬆七秒，祂就退開。";
  return `眨眼會讓祂靠近。已眨 ${mood.blinks} / ${BLINK_LIMIT} 次。閉眼放鬆七秒，就能逃過。`;
}

export function senseNeed(flags) {
  return { eeg: !flags.hid, emg: false };
}

/** 每一幀：累積祈禱時間。回傳 { passed }。 */
export function tick(mood, { dt, relaxing, frozen }) {
  if (frozen || mood.passed) return { passed: false };
  if (relaxing) {
    mood.pray = Math.min(PRAY_S, mood.pray + dt);
  } else {
    mood.pray = Math.max(0, mood.pray - dt * PRAY_DECAY);
  }
  mood.threat = mood.blinks / BLINK_LIMIT;
  if (mood.pray >= PRAY_S) {
    mood.passed = true;
    return { passed: true };
  }
  return { passed: false };
}

/** 眨眼一次：怪物靠近一步；累積到上限就被殺。回傳 { caught }。 */
export function onBlink(mood) {
  if (mood.passed || mood.caught) return { caught: false };
  mood.blinks += 1;
  mood.threat = mood.blinks / BLINK_LIMIT;
  if (mood.blinks >= BLINK_LIMIT) {
    mood.blinks = 0;
    mood.threat = 0;
    mood.pray = 0;
    return { caught: true };
  }
  return { caught: false };
}

export function paintMonster(el, threat, passed = false) {
  if (!el) return;
  el.classList.toggle("show", !passed);
  el.style.setProperty("--threat", threat.toFixed(3));
  // 一進客廳就看得見祂站在前方；每多眨一次就往前逼近一步，第五次貼臉殺掉。
  const zPos = passed ? -3.2 : (-2.0 + threat * 2.5);
  const scale = passed ? 0.72 : (0.95 + threat * 0.45);
  el.style.transform = `translate(-50%, -100%) translateY(${-0.05 * M}px) translateZ(${zPos * M}px) scale(${scale.toFixed(3)})`;
}
