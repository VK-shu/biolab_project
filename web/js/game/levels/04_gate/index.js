// 第四關：玄關。電子鎖的密碼決定走哪個結局，再用握力把門開開。
//
// 規則（12/02 與組員確認，見 Project 的「場景四玄關設計」）：
//   - 密碼 A = 5225121（神桌抽屜的謎題）→ 綠燈 → 用力推開大門 → 普通好結局
//   - 密碼 B = 5683（三片碎片拿到香爐上烤出「如果有反轉」「母字現」→ 5225121 反轉成
//     1215225 → 斷成 12|15|22|5 → LOVE → 手機鍵盤上 L=5、O=6、V=8、E=3）→ 綠燈 → 用力推門 → 好結局
//   - 兩組密碼都要按 # 送出。輸錯三次 → 壞結局（門外的東西確定你在裡面）
//   - 開門不分 A／B：都是握緊拳頭維持幾秒把門推開（12/02 決定不再區分輕轉鎖）
//   - 沒有「強行破門」的壞結局（12/02 取消）；玄關可以隨時退回客廳
//
// 模擬：空白鍵＝握拳。

import { M, box, decal, face, shell } from "../../shared/space.js";
import { PAINTING_SVG } from "../../shared/clues.js";
import { FROM_GATE } from "../03_chase/index.js";

export const CODE_A = "5225121";
export const CODE_B = "5683";
export const MAX_FAILS = 3;
export const MAX_LEN = 8;

// 三片全家福碎片。命名沿用現有的 photo_shard_n。
export const SHARDS = ["photo_shard_1", "photo_shard_2", "photo_shard_3"];

// 開門的判定器：和臥室「握緊把門推開」同一套——用 readSense() 的 gripping，
// 也就是電腦端自己判定的握拳 on／off（emg_active、emg_hold_s、或超過校正過的
// emg_on_thr），不自己訂握力比例的門檻，這樣模擬與實機都吃得到。
// 中斷時已經累積的秒數以 DECAY 的速度往回退（和客廳的祈禱關卡一樣，
// 避免 EMG 跳一下就把進度歸零）。A、B 兩個結局共用。
export const PUSH_S = 2.0;     // 握著不放這麼久，門就推開了
export const DECAY = 0.5;

const HX = 2.2;      // 東西向半寬
const HZ = 2.8;      // 南北向半寬（大門在北牆，南邊通客廳）
const DOOR_Z = -HZ * M + 14;

// 北牆的門洞。shell() 的北牆是一整面，門往外開會穿進牆裡被擋住，
// 所以把北牆換成左、右、門楣三塊，中間留下門的形狀（見 carveNorthWall）。
const WALL_W = (HX * 2 + 0.4) * M;   // 北牆整面的寬（和 shell 算的一樣）
const WALL_H = 3 * M;                // 牆高
const WALL_Z = -HZ * M;              // 北牆的位置
const GAP_W = 120;                   // 門洞寬＝門寬
const GAP_H = 281;                   // 門洞高＝門頂離地（door 的 translate(-50%, -108%) 推出來的）

// 門洞再往外挖出一小段門廊，門外的光貼在門廊的底。
// 門轉到 42° 時自由邊會掃到牆後 120 * sin(42°) ≒ 80px，門廊一定要比這個深，
// 否則門和那片光會在 3D 空間裡交錯——瀏覽器排不出前後，就會把門蓋掉（看起來像門被光吃掉）。
const PORCH_D = 96;                  // 門廊深度
const PORCH_W = GAP_W + 4;           // 比門洞寬一點，多出來的兩側藏在牆後面
export const SWING_MAX = 42;         // 門最多開幾度
const LOCK = { x: 0.88, lift: 1.08 };                                 // 大門右側的電子鎖面板
const CABINET = { x: HX - 0.33, z: 0.15, w: 0.5, d: 1.5, h: 0.52 };   // 東牆的鞋櫃
const BAG = { x: HX - 0.95, z: 1.5 };                                 // 鞋櫃前的行李箱
const HOOKS = { z: -0.6, lift: 1.45 };                                // 西牆的鑰匙掛鉤
const BUCKET = { x: -1.25, z: -HZ + 0.45 };                           // 門邊的傘桶
// 西牆的畫〈年在一起〉，密碼 A 就在上面。原本掛南牆，但那面牆中間是回客廳的門，
// 門在畫面上會蓋住畫（兩者投影重疊），所以改掛側牆。西牆只有鑰匙掛鉤，位置讓得開。
// 由上往下：畫、說明牌、空相框
const ART = { z: 0.8, w: 0.92, h: 0.54, lift: 1.4 };
const PLAQUE = { w: 0.34, h: 0.1, lift: 1.29 };
const EMPTY = { w: 0.42, h: 0.34, lift: 0.88 };

// 把密碼 A 反過來寫。有三片碎片的玩家第二次輸錯又剛好按這組，代表他已經想到「反轉」、
// 只差沒把數字轉成字母，這時給一句內心話推一把。
export const REVERSED = "1215225";
export const REVERSE_HINT = "「母字現」……？只是要顯示出字嗎？";

export function hintFor(tried, fails, clueIds = []) {
  if (tried !== REVERSED || fails !== 2) return "";
  return SHARDS.every((id) => clueIds.includes(id)) ? REVERSE_HINT : "";
}

// 門外的回應。輸錯密碼時依次數往下取，第三次就是壞結局。
export const OUTSIDE = [
  "門板被輕輕刮了一下。",
  "門外傳來些微的啜泣聲，很輕，就停在門正對面。",
  "啜泣聲停了。門鎖被人從外側扳動——",
];
// 剛走進玄關時門外本來就有的聲音（只是氣氛，不是關卡）
export const ARRIVE_LINE = "門縫下滲進一絲微弱的黃光。門外有些微的啜泣聲，很輕，聽不出是誰。";

export const meta = {
  id: "altar",            // 房間 id 沿用 altar，舊存檔才讀得到
  folder: "04_gate",
  title: "玄關",
  mood: "dim",
  clock: "02:05",
  hx: HX,
  hz: HZ,
  arrive: { x: 0, z: HZ - 1.2, yaw: 0, pitch: 0.02 },
  // 回客廳：出現在客廳東牆往玄關的走道口，面向客廳。要走到門前按「開門」（door）才會回去
  exits: [{ dir: "south", to: "parlor", at: FROM_GATE, door: "back" }],
  solids: [
    { x: CABINET.x, z: CABINET.z, hw: CABINET.w / 2 + 0.04, hd: CABINET.d / 2 + 0.04 },
    { x: BAG.x, z: BAG.z, hw: 0.26, hd: 0.18 },
    { x: BUCKET.x, z: BUCKET.z, hw: 0.14, hd: 0.14 },
  ],
};

// 門上的符紙：[左 %, 上 %, 角度]。一層壓著一層，貼得歪歪斜斜。
const SEALS = [
  [4, 3, -7], [46, 1, 5], [22, 25, 3], [58, 29, -4],
  [8, 52, 6], [44, 55, -3], [28, 75, 2], [62, 71, 7],
];

/** 門洞外的門廊：底是門外的光，四周是內壁，讓任何角度看過去都不會穿幫。 */
function buildPorch(world) {
  const zBack = WALL_Z - PORCH_D;
  const zMid = WALL_Z - PORCH_D / 2;
  const hw = PORCH_W / 2;
  world.append(
    // 門外的光：門推開之後看到的那一片
    face("gate-out", PORCH_W, GAP_H, `translate(-50%, -100%) translateZ(${zBack}px)`),
    // 門洞的左右內壁
    face("gate-jamb", PORCH_D, GAP_H, `translate(-50%, -100%) rotateY(90deg) translateZ(${-hw}px) translateX(${-zMid}px)`),
    face("gate-jamb", PORCH_D, GAP_H, `translate(-50%, -100%) rotateY(-90deg) translateZ(${-hw}px) translateX(${zMid}px)`),
    // 門洞的上緣與地檻
    face("gate-jamb", PORCH_W, PORCH_D, `translate(-50%, -50%) rotateX(-90deg) translateZ(${-GAP_H}px) translateY(${-zMid}px)`),
    face("gate-jamb", PORCH_W, PORCH_D, `translate(-50%, -50%) rotateX(90deg) translateZ(0px) translateY(${zMid}px)`),
  );
}

/** 把 shell() 的整面北牆換成左、右、門楣三塊，中間留下門洞。 */
function carveNorthWall(world) {
  world.querySelector(".wall.north")?.remove();
  const side = (WALL_W - GAP_W) / 2;
  const put = (w, h, dx, dy) => face("wall north", w, h,
    `translate(-50%, -100%) translateX(${dx}px) translateY(${dy}px) translateZ(${WALL_Z}px)`);
  world.append(
    put(side, WALL_H, -(GAP_W + side) / 2, 0),      // 門左邊那片牆
    put(side, WALL_H, (GAP_W + side) / 2, 0),       // 門右邊那片牆
    put(GAP_W, WALL_H - GAP_H, 0, -GAP_H),          // 門楣（門頂到天花板）
  );
}

export function build(world) {
  // 北牆是玄關大門，南牆通客廳。符紙直接貼在門上（shell 的 marks 是貼在牆上的，會被門擋住）
  shell(world, { southDoor: true, northDoor: true, marks: 0, hx: HX, hz: HZ });
  carveNorthWall(world);
  buildPorch(world);
  const north = world.querySelector(".door.north");
  for (const [left, top, deg] of SEALS) {
    const seal = document.createElement("span");
    seal.className = "gate-seal";
    seal.style.cssText = `left:${left}%;top:${top}%;transform:rotate(${deg}deg)`;
    north.append(seal);
  }

  // 門縫下透出來的黃光。門推開的過程中會愈來愈亮（亮度由 room.js 設的 --gate-open 控制）
  world.append(face("gate-glow", 120, 16, `translate(-50%, -100%) translateY(${-0.015 * M}px) translateZ(${-HZ * M + 30}px)`));

  // 門邊的電子鎖：顯示窗一顆紅燈，下面是 12 鍵的鍵盤（能按的介面在 sheet 裡）
  const lock = decal(world, "lock-panel", LOCK.x, -HZ + 0.02, 0.22, 0.34, LOCK.lift, "north");
  const led = document.createElement("i");
  led.className = "lock-led";
  const grid = document.createElement("span");
  grid.className = "lock-grid";
  for (let i = 0; i < 12; i++) grid.append(document.createElement("b"));
  lock.querySelector(".lock-panel").append(led, grid);

  // 鞋櫃：三層，最下層空著一格，那一格比其他格都小
  const cab = box(world, "shoecab", CABINET.x, CABINET.z, CABINET.w, CABINET.h, CABINET.d);
  const rows = document.createElement("span");
  rows.className = "shoe-rows";
  for (let i = 0; i < 3; i++) {
    const row = document.createElement("i");
    if (i === 2) row.className = "small-slot";
    rows.append(row);
  }
  cab.querySelector(".shoecab.west").append(rows);

  // 回家那天提進來的行李箱，拉鍊開了一半
  const bag = box(world, "luggage", BAG.x, BAG.z, 0.46, 0.68, 0.28);
  bag.querySelector(".luggage.west").append(document.createElement("i"));

  // 西牆的鑰匙掛鉤（空的）
  const hooks = decal(world, "keyhooks", -HX + 0.02, HOOKS.z, 0.26, 0.1, HOOKS.lift, "west");
  for (let i = 0; i < 3; i++) hooks.querySelector(".keyhooks").append(document.createElement("i"));

  // 門邊的傘桶，裡面一把折斷的傘
  box(world, "bucket", BUCKET.x, BUCKET.z, 0.24, 0.42, 0.24);
  box(world, "brokenbrolly", BUCKET.x + 0.03, BUCKET.z, 0.03, 0.5, 0.03, 0.3);

  // 南牆的畫：畫框裡是線條，底下一塊只寫標題的說明牌
  const artX = -HX + 0.02;
  const art = decal(world, "gate-art", artX, ART.z, ART.w, ART.h, ART.lift, "west");
  art.querySelector(".gate-art").innerHTML = PAINTING_SVG;
  const plaque = decal(world, "gate-plaque", artX, ART.z, PLAQUE.w, PLAQUE.h, PLAQUE.lift, "west");
  plaque.querySelector(".gate-plaque").textContent = "年在一起";
  // 畫底下的空相框：照片不見了，只剩框裡印著的三個字
  const empty = decal(world, "gate-frame", artX, ART.z, EMPTY.w, EMPTY.h, EMPTY.lift, "west");
  empty.querySelector(".gate-frame").textContent = "全家福";

  return {};
}

/** 玩家正在看的東西。回傳 ""、"gate"、"lock"、"cabinet"、"luggage"、"hooks"、"bucket"、"painting"、"back"（回客廳的門）。 */
export function target(pose, gaze) {
  if (gaze.south && pose.z > HZ - 1.6 && Math.abs(pose.x) < 0.7) return "back";
  if (gaze.north && pose.z < HZ - 1.6) {
    if (pose.x > LOCK.x - 0.75 && pose.x < LOCK.x + 0.75) return "lock";
    if (pose.x < -0.85) return "bucket";
    return "gate";
  }
  if (gaze.east && pose.x > 0.5) return pose.z > 1.0 ? "luggage" : "cabinet";
  if (gaze.west && pose.x < -0.5) return pose.z > 0.2 ? "painting" : "hooks";   // 西牆：靠客廳那端是畫，靠大門那端是掛鉤
  return "";
}

export function endingKind(flags) {
  return flags.green === "B" ? "good" : "normal";
}

/** 密碼 B 能不能用：三片碎片都在手上，而且已經拿到客廳香爐上烤出背面的字。 */
export function canUseCodeB(flags) {
  // 客廳的「三片碎片拼起來、放到香爐上烤」會設 flags.baked（並拿到 photo_whole），只認烤過的照片
  return !!flags.baked;
}

/** 按 # 送出。回傳 { ok, green } 或 { ok: false, wrong: true }。 */
export function submit(entry, flags, clueIds = []) {
  if (entry === CODE_A) return { ok: true, green: "A" };
  if (entry === CODE_B && canUseCodeB(flags, clueIds)) return { ok: true, green: "B" };
  return { ok: false, wrong: true };
}

/**
 * 每一幀：累積開門的時間。
 * gripping 是 readSense() 判定的握拳中、spot 是正在看的東西、green 是 ""／"A"／"B"。
 * 綠燈亮著、看著門、握著拳，就一直累積；放掉就慢慢退。回傳 { opened }。
 */
export function tick(mood, { dt, gripping, spot, green }) {
  if (!green || spot !== "gate" || !gripping) {
    mood.open = Math.max(0, (mood.open || 0) - dt * DECAY);
    return { opened: false };
  }
  mood.open = Math.min(PUSH_S, (mood.open || 0) + dt);
  return { opened: mood.open >= PUSH_S };
}

/** 門隨著握力即時開合：推得愈久，門往外（門外那側）開得愈大。
 *  門軸在左緣（CSS 的 transform-origin: 0 50%），rotateY 取正值自由邊才會往
 *  鏡頭外、也就是屋外轉；取負值會變成往屋內開，那是反的。 */
export function paintGate(view, green, mood) {
  const ratio = green ? Math.min(1, (mood.open || 0) / PUSH_S) : 0;
  view.style.setProperty("--gate-open", ratio.toFixed(3));
  const door = view.querySelector(".door.north");
  if (!door) return;
  door.style.transform = `translate(-50%, -108%) translateZ(${DOOR_Z}px) rotateY(${ratio * SWING_MAX}deg)`;
}

export function canExit(flags, dir) {
  return dir === "south";      // 可以退回客廳；結局由推門完成觸發，不走出口判定
}

export function line(flags, mood, spot) {
  if (flags.green && spot === "gate") {
    if ((mood.open || 0) > 0.05) return `推！　${mood.open.toFixed(1)} / ${PUSH_S} 秒`;
    return "看著門，握緊拳頭，用盡全力把它推開。";
  }
  if (flags.green) return "綠燈亮著。站到門前，握緊拳頭把門推開。";
  if (spot === "lock") {
    return flags.gateFails
      ? `電子鎖還是紅燈。已經輸錯 ${flags.gateFails} / ${MAX_FAILS} 次。`
      : "門邊的電子鎖亮著紅燈。鍵盤上每個數字下面還印著幾個英文字母，像以前的手機。";
  }
  if (spot === "gate") return "厚重的雙層大門。門上貼滿符紙，一層壓著一層，像是怕裡面的東西出去，也像是怕外面的東西進來。";
  if (spot === "cabinet") return "鞋櫃上整整齊齊擺著爸媽的鞋。最下層空著一格，那一格比其他格都小。";
  if (spot === "luggage") return "我回家那天提進來的行李，還放在原地。拉鍊被拉開了一半。";
  if (spot === "hooks") return "掛鉤是空的。家裡的鑰匙一向掛在這裡。";
  if (spot === "bucket") return "傘桶裡只有一把折斷的傘。";
  if (spot === "back") return "回客廳的門。";
  if (spot === "painting") return "西牆掛著一張畫，只有幾道橫線和豎線，說明牌寫著「年在一起」。底下的相框是空的，框裡只有「全家福」三個字。";
  return "玄關。大門就在正前方，門邊有一道電子鎖。身後是客廳。";
}

export function actLabel(flags, spot) {
  if (spot === "painting") return "看這張畫";
  if (spot === "back") return "開門";
  if (flags.green) return "";
  if (spot === "lock") return "輸入電子鎖密碼";
  return "";
}

export function senseNeed(flags, spot) {
  return { eeg: false, emg: !!flags.green && spot === "gate" };
}

// 手機式鍵盤：每個數字下面印著字母。* 清除、# 確認。
export const KEYPAD = [
  ["1", ""], ["2", "ABC"], ["3", "DEF"],
  ["4", "GHI"], ["5", "JKL"], ["6", "MNO"],
  ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"],
  ["*", "清除"], ["0", ""], ["#", "確認"],
];

// 全家福已經湊齊的玩家輸入密碼 A：門可以開了，但先問一句（12/09）
export const ASK_ALONE = ["你可以出去了。", "但……你只要自己出去嗎？"];

/**
 * 電子鎖的畫面。room.js 保管輸入的字串（ui.gateEntry），每按一鍵就重畫一次。
 * ctx：{ entry, fails, green, shake, outside, ask, onDigit, onClear, onSubmit, onClose, onGo, onStay }
 * ask 為 true：密碼 A 對了、但全家福三片都在身上，鍵盤先鎖住，問玩家要不要就這樣自己出去（onGo／onStay）。
 */
export function openLock(fillSheet, ctx) {
  const { entry = "", fails = 0, green = "", shake = false, ask = false } = ctx;

  const panel = document.createElement("div");
  panel.className = green ? "gate-lock green" : ask ? "gate-lock ask" : "gate-lock";
  if (shake) panel.classList.add("shake");

  const screen = document.createElement("div");
  screen.className = "gate-screen";
  const led = document.createElement("i");
  led.className = "gate-led";
  const dots = document.createElement("b");
  dots.textContent = green || ask ? "OPEN" : "●".repeat(entry.length);
  screen.append(led, dots);

  const pad = document.createElement("div");
  pad.className = "gate-pad";
  for (const [num, letters] of KEYPAD) {
    const key = document.createElement("button");
    key.type = "button";
    key.className = `gate-key${num === "#" ? " enter" : ""}${num === "*" ? " clear" : ""}`;
    const n = document.createElement("b");
    n.textContent = num;
    const l = document.createElement("small");
    l.textContent = letters;
    key.append(n, l);
    key.disabled = !!green || ask;
    key.addEventListener("click", () => {
      if (num === "*") ctx.onClear();
      else if (num === "#") ctx.onSubmit();
      else ctx.onDigit(num);
    });
    pad.append(key);
  }
  panel.append(screen, pad);

  const status = document.createElement("p");
  status.className = "sheet-note dial-status";
  if (green) status.textContent = "綠燈亮了。退開一步，看著門，握緊拳頭，用盡全力把它推開。";
  else status.textContent = `輸入密碼後按 #。已輸錯 ${fails} / ${MAX_FAILS} 次。`;

  const head = document.createElement("h2");
  head.textContent = "玄關電子鎖";
  const intro = document.createElement("p");
  intro.className = "sheet-note";
  intro.textContent = `一道裝在門框上的電子鎖。顯示窗亮著${green || ask ? "綠燈" : "紅燈"}，鍵盤上每個數字下面還印著幾個英文字母，像以前的手機。`;

  const close = document.createElement("button");
  close.type = "button";
  close.className = "btn";
  close.textContent = green ? "退開一步" : "放下";
  close.addEventListener("click", ctx.onClose);

  const bits = [head, intro, panel, status];
  if (ask) {
    status.textContent = ASK_ALONE[0];
    const q = document.createElement("p");
    q.className = "sheet-note gate-ask";
    q.textContent = ASK_ALONE[1];
    bits.push(q);
    const go = document.createElement("button");
    go.type = "button";
    go.className = "btn";
    go.textContent = "就這樣出去";
    go.addEventListener("click", ctx.onGo);
    const stay = document.createElement("button");
    stay.type = "button";
    stay.className = "btn";
    stay.textContent = "再想想";
    stay.addEventListener("click", ctx.onStay);
    fillSheet(bits, [go, stay]);
    return;
  }
  // 輸錯之後門外的回應就寫在鎖的下面（玩家這時盯著鎖，看不到畫面下方的獨白）
  if (ctx.outside) {
    const out = document.createElement("p");
    out.className = "sheet-note gate-outside";
    out.textContent = ctx.outside;
    bits.push(out);
  }
  // 想到反轉、只差沒轉成字母的玩家，推一把
  if (ctx.hint) {
    const h = document.createElement("p");
    h.className = "sheet-note gate-hint";
    h.textContent = ctx.hint;
    bits.push(h);
  }
  fillSheet(bits, [close]);
}
