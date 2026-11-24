// 第一關：臥室。專注浮字 → 握拳點亮 → 貓眼／照片／密碼櫃 → 貼符推門。

import { HALF, M, box, decal, face, shell } from "../../shared/space.js";

// 家具的背面貼齊踢腳板內緣。座標：x 往東（面向書桌時的左手邊）、z 往南（書桌那面牆），單位公尺。
const IN = HALF - 0.13;
const BED = { x: IN - 0.8, z: -0.25, w: 1.6, l: 2.3, h: 0.6 };
const STAND = { x: IN - 0.275, z: 1.55, w: 0.55, d: 0.62, h: 0.66 };
const DESK = { x: -1.3, z: IN - 0.34, w: 1.7, d: 0.68, h: 0.74 };
// 正前方的牆、書桌右手邊；窗台比桌面高一點
const WINDOW = { x: DESK.x - DESK.w / 2 - 0.7 - 0.55, w: 1.1, h: 1.1, lift: 0.95 };
const OUTLET_X = DESK.x - DESK.w / 2 - 0.3;   // 書桌和窗戶之間的牆上插座
const SWITCH = { x: 0.8, lift: 1.15 };        // 門的右手邊（從房間裡看）的電燈開關
const SHELF = { x: 0.6, z: IN - 0.18, w: 1.1, d: 0.36, h: 2.0 };
const WARDROBE = { x: 2.15, z: IN - 0.29, w: 0.98, d: 0.58 };

export const meta = {
  id: "bedroom",
  folder: "01_bedroom",
  title: "臥室",
  mood: "dark",
  clock: "",
  arrive: { x: 0, z: 0.35, yaw: Math.PI, pitch: -0.12 },
  exits: [{ dir: "north", to: "corridor" }],
  solids: [
    { x: BED.x, z: BED.z + 0.05, hw: BED.w / 2 + 0.02, hd: BED.l / 2 + 0.1 },     // 床含床頭板
    { x: STAND.x, z: STAND.z, hw: STAND.w / 2 + 0.05, hd: STAND.d / 2 + 0.05 },
    { x: DESK.x, z: DESK.z, hw: 0.9, hd: 0.38 },
    { x: DESK.x, z: DESK.z - 0.85, hw: 0.26, hd: 0.26 },
    { x: SHELF.x, z: SHELF.z, hw: SHELF.w / 2 + 0.03, hd: SHELF.d / 2 + 0.04 },
    { x: WARDROBE.x, z: WARDROBE.z, hw: 0.52, hd: 0.34 },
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
  // 床：貼左牆（東牆），床尾朝門
  box(world, "bed", BED.x, BED.z, BED.w, BED.h, BED.l);
  box(world, "headboard", BED.x, BED.z + BED.l / 2 + 0.05, BED.w, 1.1, 0.1);
  box(world, "pillow", BED.x, BED.z + BED.l / 2 - 0.28, 0.72, 0.16, 0.4, BED.h);

  // 床頭櫃：貼牆，鬧鐘的鐘面朝房間（西側）
  box(world, "nightstand", STAND.x, STAND.z, STAND.w, STAND.h, STAND.d);
  // 上鎖的抽屜：面板比櫃身突出一點，把手下掛著三位數密碼鎖；解開後抽屜拉出來、鎖拿掉（.drawer-open）
  const drawer = box(world, "drawer", STAND.x - 0.012, STAND.z, STAND.w, 0.18, STAND.d - 0.06, STAND.h - 0.23);
  drawer.classList.add("drawer-prop");
  const lock = document.createElement("span");
  lock.className = "drawer-lock";
  drawer.querySelector(".drawer.west").append(lock);
  const alarm = box(world, "alarm", STAND.x - 0.13, STAND.z - 0.1, 0.1, 0.15, 0.3, STAND.h);
  const digits = document.createElement("b");
  digits.className = "alarm-time";
  digits.textContent = "02:05";
  const mode = document.createElement("small");
  mode.className = "alarm-mode";
  const ghostM = document.createElement("i");
  ghostM.textContent = "M";
  mode.append(ghostM, "ON");
  alarm.querySelector(".alarm.west").append(digits, mode);
  box(world, "phone", STAND.x + 0.08, STAND.z + 0.13, 0.1, 0.02, 0.18, STAND.h);

  // 書桌：貼前面的牆，桌板加四支桌腳，前緣下方一條橫木。
  // 螢幕靠牆，前面是鍵盤，鍵盤旁壓著 Python 手冊，螢幕旁的筆筒插著 HB 鉛筆
  box(world, "desk", DESK.x, DESK.z, DESK.w, 0.04, DESK.d, DESK.h - 0.04);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(world, "desk-leg", DESK.x + sx * (DESK.w / 2 - 0.05), DESK.z + sz * (DESK.d / 2 - 0.05), 0.05, DESK.h - 0.04, 0.05);
    }
  }
  box(world, "desk-leg", DESK.x, DESK.z - DESK.d / 2 + 0.03, DESK.w - 0.12, 0.08, 0.02, DESK.h - 0.12);
  box(world, "monitor-stand", DESK.x, DESK.z + 0.21, 0.3, 0.015, 0.18, DESK.h);
  box(world, "monitor-stand", DESK.x, DESK.z + 0.24, 0.08, 0.14, 0.04, DESK.h);
  box(world, "monitor", DESK.x, DESK.z + 0.2, 0.92, 0.54, 0.05, DESK.h + 0.1);
  box(world, "keyboard", DESK.x, DESK.z - 0.12, 0.48, 0.025, 0.16, DESK.h);
  box(world, "mouse", DESK.x - 0.36, DESK.z - 0.1, 0.06, 0.03, 0.1, DESK.h);
  box(world, "manual", DESK.x + 0.44, DESK.z - 0.1, 0.17, 0.03, 0.24, DESK.h);
  box(world, "penholder", DESK.x + 0.58, DESK.z + 0.12, 0.1, 0.13, 0.1, DESK.h);   // 拿走鉛筆後由 .took-pencil 藏起來
  box(world, "pencil", DESK.x + 0.6, DESK.z + 0.11, 0.018, 0.2, 0.018, DESK.h + 0.02);
  box(world, "chair", DESK.x, DESK.z - 0.85, 0.42, 0.48, 0.42);

  // 桌下：主機（電源鍵沒亮）和地上的延長線；延長線的線沿著牆腳接到書桌右邊的牆上插座
  box(world, "pc", DESK.x + 0.5, DESK.z + 0.06, 0.2, 0.42, 0.46);
  const stripX = DESK.x - 0.45;
  const cableZ = IN - 0.01;
  box(world, "strip", stripX, DESK.z + 0.12, 0.34, 0.04, 0.06);
  box(world, "cable", stripX - 0.18, (DESK.z + 0.12 + cableZ) / 2, 0.015, 0.015, cableZ - DESK.z - 0.12);
  box(world, "cable", (stripX - 0.18 + OUTLET_X) / 2, cableZ, stripX - 0.18 - OUTLET_X, 0.015, 0.015);
  box(world, "cable", OUTLET_X, HALF - 0.07, 0.015, 0.28, 0.015);
  box(world, "plug", OUTLET_X, HALF - 0.05, 0.045, 0.055, 0.05, 0.27);
  decal(world, "outlet", OUTLET_X, HALF - 0.02, 0.08, 0.12, 0.25, "south");

  // 門邊的電燈開關（按了沒反應）
  decal(world, "switch", SWITCH.x, -HALF + 0.02, 0.08, 0.12, SWITCH.lift, "north");

  // 書櫃、衣櫃：背面貼前面的牆；黃紙夾在衣櫃兩扇門中間的縫
  const shelf = box(world, "bookcase", SHELF.x, SHELF.z, SHELF.w, SHELF.h, SHELF.d);
  fillShelf(shelf.querySelector(".bookcase.north"));
  box(world, "wardrobe", WARDROBE.x, WARDROBE.z, WARDROBE.w, 1.95, WARDROBE.d);
  box(world, "paper-corner", WARDROBE.x, WARDROBE.z - WARDROBE.d / 2 - 0.012, 0.05, 0.18, 0.02, 1.25);

  // 窗戶在書桌右手邊，整面被黑布封住；黑布比窗框大一圈
  decal(world, "window", WINDOW.x, HALF - 0.04, WINDOW.w, WINDOW.h, WINDOW.lift, "south");
  decal(world, "cloth", WINDOW.x, HALF - 0.12, WINDOW.w + 0.2, WINDOW.h + 0.25, WINDOW.lift - 0.1, "south");
  return {};
}

// 書櫃正面排書：每層的書寬窄、高低、顏色都不同，有的層中間空一段、有的放一疊平躺的書或一本斜靠的書。
// 用固定的亂數種子，每次載入長得一樣。
function fillShelf(front, rows = 5) {
  let seed = 20261124;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const palette = ["#4a2620", "#26323c", "#5c4c30", "#2a1d15", "#1f2d25", "#3c2a3a", "#4f3f2c", "#38302a", "#1d2430", "#5a3a2a"];
  const pick = () => palette[Math.floor(rand() * palette.length)];
  const inner = SHELF.w * M - 20;    // 扣掉外框與左右留白
  const spine = (w, hPct, band) => {
    const b = document.createElement("span");
    b.className = "book";
    b.style.width = `${w}px`;
    b.style.height = `${hPct}%`;
    const color = pick();
    b.style.background = band
      ? `linear-gradient(transparent 16%, rgba(230, 210, 170, 0.14) 16% 23%, transparent 23%), ${color}`
      : color;
    return b;
  };
  for (let r = 0; r < rows; r++) {
    const row = document.createElement("div");
    row.className = "shelf-row";
    const items = [];
    const fill = inner * (0.5 + rand() * 0.45);
    let used = 0;
    while (used < fill) {
      const w = 3 + Math.round(rand() * 5);
      items.push(spine(w, 55 + rand() * 38, rand() < 0.5));
      used += w + 1;
    }
    if (items.length > 4 && rand() < 0.45) {
      const gap = document.createElement("span");
      gap.className = "shelf-gap";
      gap.style.width = `${Math.round(10 + rand() * 20)}px`;
      items.splice(2 + Math.floor(rand() * (items.length - 3)), 0, gap);
    }
    const end = rand();
    if (end < 0.35) {
      const stack = document.createElement("span");
      stack.className = "book-stack";
      for (let i = 0, n = 2 + Math.floor(rand() * 3); i < n; i++) {
        const flat = document.createElement("i");
        flat.style.width = `${Math.round(20 + rand() * 12)}px`;
        flat.style.background = pick();
        stack.append(flat);
      }
      items.push(stack);
    } else if (end < 0.6) {
      items[items.length - 1].classList.add("lean");
    }
    row.append(...items);
    front.append(row);
  }
}

export function canExit(flags) {
  return !!flags.door;
}

export function target(pose, flags, gaze) {
  if (!flags.lit) return "";
  const near = HALF - 2.5;
  if (gaze.north && pose.z < -near) {
    // 電燈開關在門的右手邊，要走近、站在開關前面才按得到；其他位置看的是門
    if (pose.z < -HALF + 1.5 && pose.x > SWITCH.x - 0.3 && pose.x < SWITCH.x + 0.5) return "switch";
    return "door";
  }
  if (gaze.east && pose.x > near) return "stand";
  if (gaze.south && pose.z > near) {
    if (pose.x < WINDOW.x + WINDOW.w / 2 + 0.2) return "window";
    if (pose.x < -0.25) return "desk";
    if (pose.x > 1.4) return "wardrobe";
  }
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
  if (spot === "switch") return mood.switchTries ? "按了好幾下，燈還是沒亮。整間房子好像都斷電了。" : "門邊的電燈開關。";
  if (spot === "door") {
    if (!flags.stuck) return "門上貼著「才」。貓眼正中間有個紅點。";
    if (!flags.seen) return "綠符貼上了。貓眼還沒看清楚。";
    if (!flags.door) return mood.push > 0 ? "門在動。" : "看著門，握緊，把它推開。";
    return "門開了一條縫。往前走。";
  }
  if (spot === "window") return flags.photo ? "黑布底下的全家福已經在口袋裡。" : "黑布下緣翹起來。可以掀開。";
  if (spot === "stand") return flags.charm ? "抽屜已經開過。" : "床頭櫃上鎖著。鬧鐘停在 02:05。";
  if (spot === "desk") return "電腦、延長線和插座都是死的。鍵盤旁壓著一本 Python 手冊。";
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
  if (spot === "switch") return "按開關";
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
