// 第三關：客廳。
// 從走廊轉角的窄走道走進來（北牆的門口），面向南：
//   正前方（南牆）是電視櫃與黑屏的電視，電視上方原本掛全家福的地方只剩一塊白印子和一張扭曲的黃紙；
//   電視櫃左邊（東）是小茶几：幾碟冷掉的素菜、一壺冷茶（茶壺底下露出一角相片紙邊），桌子底下掉著媽媽的日記；
//   房間中間是正對電視的舊皮沙發；沙發右邊（西牆）是神明桌（上桌放紅布蒙住的牌位與一座新的小牌位，
//   下桌放香爐、蠟燭、香筒與壓在香爐下的黃紙），桌前地上一個暗紅色的跪墊；
//   神明桌右邊（西牆北段）原本是廚房的門，現在是一面死牆；左後方（東牆南段）是通往玄關的走道。
// 地板是老房子的磨石子。客廳只有神明桌和電視櫃上的蠟燭亮著。
//
// 一進門（第一次）：客廳中央站著一個扭曲的人形黑影，頭突然歪過去；眨眼或站兩秒多後像煙一樣散掉。
// 跪墊：跪下後四周傳來沙沙聲，黑影浮在神明桌上方低頭看著你，接上怪物關：
//   - 每眨一次眼，祂就靠近一步；眨眼累積到 5 次被抓，退回客廳門口，要重新跪下。
//   - 閉眼祈禱：EEG 判定為放鬆並持續 7 秒，就逃過（flags.hid）。
// 模擬：B 鍵＝眨眼；R 鍵＝放鬆、F 鍵＝專注（與其他關相同）。
// 可以做的事：打開電視（雪花、映出客廳、你身後閃過黑影，一秒後自己斷電，只會亮這一次）；
//   茶壺點兩下（沒有提示）→ 全家福碎片（二）；跪下並躲過黑影後，香爐的灰裡 → 碎片（三）；
//   三片碎片（走廊牆洞的是（一））都在身上時，放到香爐上烤 → 拼好的全家福，背面浮出字（玄關的密碼 B 要用）；
//   神明桌抽屜 → 爸爸的便條；小茶几底下的陰影裡掉著媽媽的日記（很暗，放大視角才容易發現）。
// 待決定（之後再回來看）：神明桌右邊抽屜要放什麼（待討論、待設計；玄關的畫已經能解出 5225121，先維持拉不開）；
//   沒跪下就拿不到香爐裡媽媽的碎片。
// 跪墊：一定要手上拿著點著的香才能跪下祈禱。
// 香：從香筒抽一炷，可以拿在手上或收進背包（背包裡也能拿出來）；拿在手上時對著神明桌的蠟燭可以點香，
//   點著的香頭會紅、冒一縷細煙；跪下時香會移到畫面正中間，像雙手捧著香。

import { h } from "../../../ui.js";
import { audioOut } from "../../shared/volume.js";
import { M, box, decal, face, shell } from "../../shared/space.js";

export const BLINK_LIMIT = 5;   // 眨眼累積到這次數就被殺
export const MAX_CAUGHT = 3;    // 在客廳被殺滿這次數觸發壞結局
export const PRAY_S = 7;        // 放鬆持續多久才逃過
export const PRAY_DECAY = 0.5;  // 中斷時，已累積的秒數以這個速度慢慢退（EEG 偶爾會跳一下，不要一跳就歸零）
export const SCRATCH_S = 2.6;   // 跪下後沙沙聲響多久，黑影才浮現
export const SHADE_S = 2.2;     // 第一次進門，客廳中央的黑影站多久才散掉（眨眼會讓它提早散）

// 座標：x 往東、z 往南，單位公尺。房間 8.4 × 7.2 公尺；家具的背面貼齊踢腳板內緣。
const HX = 4.2;
const HZ = 3.6;
const IN_X = HX - 0.13;
const IN_Z = HZ - 0.13;
const PAD = 0.38;                                            // 走路時離牆的距離（跟 room.js 的 WALL 一樣）
const BACK_X = 0;                                            // 北牆回走廊的門口
const GATE_Z = 2.45;                                         // 東牆通往玄關的走道口
const TVC = { x: 0, z: IN_Z - 0.26, w: 2.2, d: 0.5, h: 0.55 };          // 電視櫃
const TV = { w: 1.45, h: 0.83, lift: TVC.h + 0.08 };
const SIDE = { x: 1.74, z: IN_Z - 0.26, w: 0.62, d: 0.52, h: 0.56 };     // 電視櫃旁邊的小茶几
const SOFA = { x: 0, z: 0.95, w: 2.1, d: 0.88 };
const ALTAR_Z = 0.2;                                         // 神明桌的中心（南北向）
const HI = { x: -IN_X + 0.3, w: 0.6, d: 1.9, h: 1.2 };      // 上桌：靠牆、比較高，放牌位
const LO = { x: -IN_X + 0.6 + 0.35, w: 0.7, d: 2.1, h: 0.88 }; // 下桌：在前面、比較低，放香爐和蠟燭
const CUSHION = { x: LO.x + LO.w / 2 + 0.42, w: 0.42, d: 0.5 };
const KITCHEN = { z0: -3.0, z1: -1.35 };                     // 西牆北段：原本是廚房的門
const PHOTO = { w: 1.0, h: 0.78, lift: 1.58 };               // 電視上方：原本掛全家福的地方
const TEAPOT = { x: SIDE.x - 0.12, z: SIDE.z + 0.14 };       // 小茶几上的茶壺（底下壓著相片）
const DIARY = { x: SIDE.x + 0.05, z: SIDE.z + 0.1 };         // 小茶几底下的媽媽日記（推到靠牆的陰影裡）
export const TV_AIM = { x: TVC.x, y: TV.lift + TV.h / 2, z: TVC.z };
// 神明桌上的四根白蠟燭：[x, z, 底部離地高度, 蠟燭高度]（下桌兩根、上桌兩根）
const ALTAR_CANDLES = [
  [LO.x - 0.05, ALTAR_Z - 0.8, LO.h, 0.12],
  [LO.x - 0.05, ALTAR_Z + 0.8, LO.h, 0.09],
  [HI.x + 0.14, ALTAR_Z - 0.75, HI.h, 0.15],
  [HI.x + 0.14, ALTAR_Z + 0.78, HI.h, 0.11],
];

export const meta = {
  id: "parlor",
  folder: "03_chase",
  title: "客廳",
  mood: "dim",
  clock: "02:05",
  hx: HX,
  hz: HZ,
  arrive: { x: BACK_X, z: -HZ + 0.85, yaw: Math.PI, pitch: 0 },
  // 回走廊：出現在轉角走道裡、面向走廊；往玄關：另一位組員負責那一關。
  // door：要走到門口按「開門」才會離開（不會一走近就自動換場景），值是 target() 的那個位置
  exits: [
    { dir: "back", to: "corridor", at: { x: -13.0, z: 4.4, yaw: 0, pitch: 0 }, door: "back" },
    { dir: "gate", to: "altar" },
  ],
  solids: [
    { x: TVC.x, z: TVC.z, hw: TVC.w / 2 + 0.03, hd: TVC.d / 2 + 0.03 },
    { x: SIDE.x, z: SIDE.z, hw: SIDE.w / 2 + 0.03, hd: SIDE.d / 2 + 0.03 },
    { x: SOFA.x, z: SOFA.z, hw: SOFA.w / 2 + 0.02, hd: SOFA.d / 2 + 0.02 },
    { x: HI.x, z: ALTAR_Z, hw: HI.w / 2, hd: HI.d / 2 },
    { x: LO.x, z: ALTAR_Z, hw: LO.w / 2 + 0.02, hd: LO.d / 2 + 0.02 },
  ],
};
// 從玄關退回客廳時站的位置（東牆走道口，面向客廳）
export const FROM_GATE = { x: HX - 0.7, z: GATE_Z, yaw: -Math.PI / 2, pitch: 0 };
// 跪在跪墊上：面向神明桌；黑影浮現時「抬頭一看」，視線慢慢抬到 LOOK_UP
export const KNEEL = { x: CUSHION.x + 0.05, z: ALTAR_Z, yaw: -Math.PI / 2, pitch: 0.12 };
export const LOOK_UP = 0.55;
export const KNEEL_EYE = 1.0;   // 跪著時眼睛的高度（站著是 1.55）

export function build(world) {
  shell(world, { southDoor: false, northDoor: false, marks: 0, hx: HX, hz: HZ });
  // 北牆回走廊的門口、東牆往玄關的走道口：沒有門板，裡面是暗的
  world.append(face("parlor-doorway back", 0.9 * M, 2.1 * M, `translate(-50%, -100%) translateX(${BACK_X * M}px) translateZ(${-HZ * M + 1}px)`));
  decal(world, "parlor-doorway gate", HX - 0.01, GATE_Z, 0.95, 2.1, 0, "east");

  const tvScreen = buildTvWall(world);
  const table = buildSideTable(world);
  buildSofa(world);
  buildAltar(world);

  // 門口的黑影站在客廳中央、沙發前面；跪墊的黑影平常看不到
  const shade = shadowFigure("shade-figure");
  shade.style.transform = `translate(-50%, -100%) translateZ(${-0.8 * M}px) rotateY(180deg)`;
  const monster = shadowFigure("chase-figure");
  world.append(shade, monster);
  return { monster, shade, tvScreen, ...table };
}

// 南牆：電視櫃、電視、櫃上的蠟燭；電視上方原本掛全家福的白印子與黃紙
function buildTvWall(world) {
  box(world, "tv-cabinet", TVC.x, TVC.z, TVC.w, TVC.h, TVC.d);
  box(world, "tv-foot", TVC.x, TVC.z + 0.06, 0.4, 0.08, 0.24, TVC.h);
  const tv = box(world, "tv", TVC.x, TVC.z + 0.1, TV.w, TV.h, 0.05, TV.lift);
  const screen = tvFeed();
  tv.querySelector(".tv.north").append(screen);
  // 櫃子上擺滿燒到一半的白蠟燭（高矮不一，有一根已經熄了）
  [[-1.0, 0.13, 1], [-0.88, 0.08, 1], [-0.78, 0.11, 0], [0.8, 0.1, 1], [0.95, 0.14, 1]].forEach(([dx, tall, lit], i) => {
    world.append(candle(TVC.x + dx, TVC.z - 0.08 + (i % 2) * 0.05, TVC.h, tall, lit));
  });
  const mark = decal(world, "photo-mark", 0, IN_Z + 0.12, PHOTO.w, PHOTO.h, PHOTO.lift, "south");
  mark.firstChild.append(h("i", { class: "photo-nail" }), h("i", { class: "twisted-paper" }, talismanScript(11)));
  return screen;
}

// 電視螢幕裡的東西：第一次打開時播 assets/videos/opentv.mp4（雪花 → 電視看出去的客廳、黑影閃過 → 斷電），
// room.js 加上 video。影片載不到時改用下面的備用畫面：雪花，和電視「看出去」的客廳（後面是回走廊的門口、
// 中間是沙發、最前面是站在電視前的你），一個黑影從你身後走過去；room.js 依序加上 snow、feed、off。平常整片是黑的。
export const TV_VIDEO = "/assets/videos/opentv.mp4";

function tvFeed() {
  const screen = h("div", { class: "tv-screen" });
  screen.innerHTML = `<video class="tv-video" src="${TV_VIDEO}" preload="auto" playsinline></video>
    <i class="tv-snow"></i>
    <svg class="tv-feed" viewBox="0 0 160 92" preserveAspectRatio="none" aria-hidden="true">
      <rect width="160" height="92" fill="#2e302c"/>
      <polygon points="0,0 160,0 118,14 42,14" fill="#20221f"/>
      <polygon points="0,0 42,14 42,58 0,92" fill="#33352f"/>
      <polygon points="160,0 118,14 118,58 160,92" fill="#2a2c27"/>
      <rect x="42" y="14" width="76" height="44" fill="#3b3d37"/>
      <ellipse cx="14" cy="56" rx="14" ry="20" fill="#5a4a3a" opacity="0.55"/>
      <rect x="72" y="24" width="16" height="34" fill="#121311"/>
      <polygon points="42,58 118,58 160,92 0,92" fill="#363832"/>
      <g class="tv-ghost">
        <path d="M0 24c3 0 4 3 4 6s-1 4-2 5l1 2c4 1 6 4 6 10l1 16h-4l-1-12-1 18h-8l-1-18-1 12h-4l1-16c0-6 2-9 6-10l1-2c-1-1-2-3-2-5s1-6 4-6z" fill="#060706"/>
      </g>
      <rect x="44" y="50" width="72" height="10" rx="2" fill="#20211d"/>
      <rect x="40" y="56" width="80" height="14" rx="3" fill="#252621"/>
      <path d="M74 92c0-7 5-11 12-12c-2-2-3-5-3-8c0-6 5-10 11-10s11 4 11 10c0 3-1 6-3 8c7 1 12 5 12 12z" fill="#0d0e0c"/>
    </svg>
    <i class="tv-scan"></i>`;
  return screen;
}

// 電視櫃左邊的小茶几：一盤炒青菜、一盤滷豆干（都冷了，油結成白白的一層，上面落了香灰）、
// 一小盤豆芽菜，筷子橫在盤子上，一壺冷茶，茶壺底下壓著一張相片（露出一角白邊）；
// 桌子是四支腳的，底下掉著媽媽的日記本（在陰影裡，要放大視角才看得到）
function buildSideTable(world) {
  box(world, "side-table", SIDE.x, SIDE.z, SIDE.w, 0.04, SIDE.d, SIDE.h - 0.04);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(world, "side-leg", SIDE.x + sx * (SIDE.w / 2 - 0.04), SIDE.z + sz * (SIDE.d / 2 - 0.04), 0.035, SIDE.h - 0.04, 0.035);
    }
  }
  const top = SIDE.h + 0.002;
  const greens = flat("dish", SIDE.x - 0.15, SIDE.z - 0.07, 0.2, 0.2, top);
  greens.firstChild.append(dishSvg("greens", 17));
  const tofu = flat("dish", SIDE.x + 0.05, SIDE.z + 0.13, 0.17, 0.17, top);
  tofu.firstChild.append(dishSvg("tofu", 41));
  const small = flat("dish", SIDE.x + 0.17, SIDE.z - 0.1, 0.14, 0.14, top + 0.004);
  small.firstChild.append(dishSvg("sprouts", 5));
  const photoCorner = flat("photo-corner", TEAPOT.x + 0.07, TEAPOT.z + 0.08, 0.1, 0.07, top + 0.001, 32);
  const diary = box(world, "mom-diary", DIARY.x, DIARY.z, 0.15, 0.028, 0.21);
  diary.style.transform += " rotateY(-17deg)";
  diary.querySelector(".mom-diary.top").append(h("i", { class: "diary-ribbon" }), h("b", { class: "diary-title" }, "Diary"));
  world.append(
    greens,
    tofu,
    small,
    photoCorner,
    flat("chopstick", SIDE.x + 0.05, SIDE.z + 0.1, 0.23, 0.008, top + 0.016, 8),
    flat("chopstick", SIDE.x + 0.06, SIDE.z + 0.12, 0.23, 0.008, top + 0.016, 5),
  );
  const teapot = h("div", { class: "prop teapot-prop" });
  teapot.style.transform = `translate3d(${TEAPOT.x * M}px, ${-top * M}px, ${TEAPOT.z * M}px)`;
  teapot.append(
    face("teapot", 0.2 * M, 0.15 * M, "translate(-50%, -100%) rotateY(180deg)"),
    face("teapot side", 0.2 * M, 0.15 * M, "translate(-50%, -100%) rotateY(-90deg)"),
  );
  world.append(teapot);
  return { teapot, photoCorner, diary };
}

// 從上面看的盤子和菜（100 × 100）。seed 固定，每次畫出來一樣。
function dishSvg(kind, seed) {
  let n = seed;
  const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const around = (r) => {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * r;
    return [50 + Math.cos(a) * d, 50 + Math.sin(a) * d];
  };
  const ash = (count) => Array.from({ length: count }, () => {
    const [x, y] = around(36);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.35 + rnd() * 0.6).toFixed(2)}" fill="#8a8680" opacity="${(0.4 + rnd() * 0.4).toFixed(2)}"/>`;
  }).join("");
  let body = "";
  // 盤子：白瓷，外圈一道淡淡的藍邊，盤面有點舊
  const plate = `<circle cx="50" cy="50" r="49" fill="#bdb6a6"/><circle cx="50" cy="50" r="47" fill="#dcd6c8"/>
    <circle cx="50" cy="50" r="44.5" fill="none" stroke="#7f8a94" stroke-width="0.8" opacity="0.6"/>
    <circle cx="50" cy="50" r="37" fill="#d2ccbd"/>`;
  if (kind === "sprouts") {
    // 豆芽菜：一根根細白的芽，頭是淡黃色的，尾巴有點褐，泡在一點冷掉的湯汁裡
    const sprouts = Array.from({ length: 60 }, () => {
      const [x, y] = around(26);
      const a = rnd() * Math.PI * 2;
      const len = 7 + rnd() * 7;
      const bend = rnd() * 6 - 3;
      const x2 = x + Math.cos(a) * len;
      const y2 = y + Math.sin(a) * len;
      const mx = (x + x2) / 2 - Math.sin(a) * bend;
      const my = (y + y2) / 2 + Math.cos(a) * bend;
      return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${pick(["#e6e0c8", "#d9d2b4", "#efe9d6"])}" stroke-width="1.5" fill="none" stroke-linecap="round"/>` +
        `<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="1.5" fill="${pick(["#d8c25a", "#cbb44a", "#e0cc6a"])}"/>`;
    }).join("");
    body = `${plate}<circle cx="50" cy="50" r="30" fill="#8a7a52" opacity="0.45"/>${sprouts}${ash(26)}`;
  } else if (kind === "greens") {
    // 炒青菜：一片片深綠的葉子疊在一起，淺色的菜梗、幾片蒜，冷掉的油在盤邊結成白白的一圈
    const leaves = Array.from({ length: 52 }, () => {
      const [x, y] = around(27);
      const rot = Math.round(rnd() * 180);
      const rx = (5 + rnd() * 6).toFixed(1);
      const ry = (2 + rnd() * 2.6).toFixed(1);
      const fill = pick(["#2b4218", "#36531f", "#23381a", "#41602a", "#2f4b1c", "#4a6a2e"]);
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" stroke="#16240c" stroke-width="0.5"/>` +
        (rnd() < 0.45 ? `<path d="M${(x - rx * 0.8).toFixed(1)} ${y.toFixed(1)}h${(rx * 1.6).toFixed(1)}" transform="rotate(${rot} ${x.toFixed(1)} ${y.toFixed(1)})" stroke="#9aad74" stroke-width="0.8" opacity="0.8"/>` : "");
    }).join("");
    const garlic = Array.from({ length: 9 }, () => {
      const [x, y] = around(24);
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="1.6" ry="1.1" fill="#e6ddbd" opacity="0.9"/>`;
    }).join("");
    const fat = Array.from({ length: 14 }, () => {
      const a = rnd() * Math.PI * 2;
      const d = 29 + rnd() * 5;
      return `<circle cx="${(50 + Math.cos(a) * d).toFixed(1)}" cy="${(50 + Math.sin(a) * d).toFixed(1)}" r="${(2 + rnd() * 3).toFixed(1)}" fill="#efe9d2" opacity="0.32"/>`;
    }).join("");
    body = `${plate}<circle cx="50" cy="50" r="31" fill="#1b2a10" opacity="0.9"/>${fat}${leaves}${garlic}
      <path d="M38 42c4-3 9-2 12 1M56 60c3-2 7-2 9 1" stroke="#f4efda" stroke-width="1.2" opacity="0.25" fill="none"/>${ash(38)}`;
  } else {
    // 滷豆干：深褐色的滷汁，一塊塊切開的豆干，撒了蔥花；滷汁冷了在邊上凝成一層
    const cubes = Array.from({ length: 9 }, (_, i) => {
      const x = 32 + (i % 3) * 13 + rnd() * 4;
      const y = 33 + Math.floor(i / 3) * 12 + rnd() * 4;
      const rot = Math.round(rnd() * 40 - 20);
      return `<g transform="rotate(${rot} ${x + 6} ${y + 5})"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="12" height="10" rx="1" fill="url(#tofu-${seed})" stroke="#3a1e0a" stroke-width="0.6"/>` +
        `<rect x="${(x + 1.5).toFixed(1)}" y="${(y + 1.2).toFixed(1)}" width="7" height="2" rx="1" fill="#b98a52" opacity="0.45"/></g>`;
    }).join("");
    const scallion = Array.from({ length: 8 }, () => {
      const [x, y] = around(22);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.4" fill="none" stroke="${pick(["#5f8a35", "#7aa548", "#3f6a22"])}" stroke-width="0.8"/>`;
    }).join("");
    body = `<defs><linearGradient id="tofu-${seed}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#94622f"/><stop offset="1" stop-color="#5a3214"/></linearGradient></defs>
      ${plate}<path d="M24 52c0-16 12-28 27-28s26 10 26 26-12 27-28 27S24 66 24 52z" fill="#3e1f0b" opacity="0.85"/>
      <path d="M24 52c0-16 12-28 27-28s26 10 26 26-12 27-28 27S24 66 24 52z" fill="none" stroke="#a27a48" stroke-width="1.4" opacity="0.35"/>
      ${cubes}${scallion}${ash(30)}`;
  }
  return svgOf(body);
}
function svgOf(inner) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = inner;
  return svg;
}

// 房間中間的舊皮沙發，正對電視（椅背朝北，一進門先看到椅背）
function buildSofa(world) {
  const { x, z, w, d } = SOFA;
  box(world, "sofa", x, z + 0.1, w - 0.44, 0.42, d - 0.2);                    // 座
  box(world, "sofa back", x, z - d / 2 + 0.11, w - 0.44, 0.86, 0.22);         // 椅背（夾在兩個扶手中間）
  box(world, "sofa arm", x - w / 2 + 0.11, z, 0.22, 0.64, d);                 // 扶手：從前到後整段
  box(world, "sofa arm", x + w / 2 - 0.11, z, 0.22, 0.64, d);
  box(world, "sofa seat", x, z + 0.12, w - 0.46, 0.06, d - 0.26, 0.42);       // 坐墊表面（裂開的皮）
}

// 西牆的神明桌：上桌靠牆放牌位，下桌在前面放香爐、蠟燭和香筒；桌前地上一個跪墊
function buildAltar(world) {
  box(world, "altar-hi", HI.x, ALTAR_Z, HI.w, HI.h, HI.d);
  box(world, "altar-lo", LO.x, ALTAR_Z, LO.w, LO.h, LO.d);
  // 祖先牌位：被一塊紅布整個蒙住
  box(world, "tablet-cloth", HI.x - 0.08, ALTAR_Z - 0.1, 0.18, 0.72, 0.48, HI.h);
  // 旁邊多了一座比較小、木頭顏色明顯比較新的牌位（只能放大視角看清楚上面的字）
  const fresh = decal(world, "tablet-new", HI.x + 0.08, ALTAR_Z + 0.48, 0.2, 0.5, HI.h + 0.05, "west");
  fresh.firstChild.append(h("span", { class: "tablet-text" }, "林宇平之靈位"));
  box(world, "tablet-base", HI.x + 0.08, ALTAR_Z + 0.48, 0.14, 0.05, 0.25, HI.h);

  const top = LO.h;
  // 香爐壓著一張扭曲的黃紙，露出一角
  const paper = flat("altar-paper", LO.x + 0.1, ALTAR_Z + 0.12, 0.26, 0.38, top + 0.001, 14);
  paper.firstChild.append(talismanScript(29));
  world.append(paper);
  box(world, "burner", LO.x - 0.02, ALTAR_Z, 0.22, 0.13, 0.22, top);
  // 三炷香歪歪斜斜地插著，煙卻筆直往上
  [[-0.065, -13], [0, 5], [0.06, 17]].forEach(([dz, tilt]) => world.append(...incense(LO.x - 0.02, ALTAR_Z + dz, top + 0.12, tilt)));
  // 祈禱完插進去的那一炷：直直的、剛點著（平常藏著，.incense-planted 時才出現）
  const planted = incense(LO.x + 0.02, ALTAR_Z + 0.03, top + 0.12, -2);
  planted.forEach((el) => el.classList.add("planted-stick"));
  world.append(...planted);
  // 燒到一半的白蠟燭（拿著香時可以湊過去點香）
  ALTAR_CANDLES.forEach(([cx, cz, y, tall]) => world.append(candle(cx, cz, y, tall, 1)));
  // 香筒：插著一把還沒點的香
  box(world, "incense-pot", LO.x + 0.02, ALTAR_Z - 0.42, 0.08, 0.11, 0.08, top);
  const sticks = h("div", { class: "prop" });
  sticks.style.transform = `translate3d(${(LO.x + 0.02) * M}px, ${-(top + 0.11) * M}px, ${(ALTAR_Z - 0.42) * M}px)`;
  sticks.append(face("incense-bundle", 0.06 * M, 0.2 * M, "translate(-50%, -100%) rotateY(90deg)"));
  world.append(sticks);
  // 跪墊
  box(world, "cushion", CUSHION.x, ALTAR_Z, CUSHION.w, 0.09, CUSHION.d);
}

// 水平的面（桌上的盤子、紙），中心在 (x, z)、離地 y 公尺；spin 是在桌面上轉的角度
function flat(cls, x, z, w, d, y, spin = 0) {
  const g = h("div", { class: "prop" });
  g.style.transform = `translate3d(${x * M}px, ${-y * M}px, ${z * M}px)`;
  g.append(face(cls, w * M, d * M, `translate(-50%, -50%) rotateX(90deg) rotateZ(${spin}deg)`));
  return g;
}

// 一根白蠟燭：兩片交叉的面（從哪個方向看都有），燭芯上的火光；lit = 0 是已經熄了的
function candle(x, z, y, tall, lit) {
  const g = h("div", { class: lit ? "prop candle-prop" : "prop candle-prop out" });
  g.style.transform = `translate3d(${x * M}px, ${-y * M}px, ${z * M}px)`;
  const W = 0.045 * M;
  const H = tall * M;
  g.append(
    face("wax", W, H, "translate(-50%, -100%)"),
    face("wax", W, H, "translate(-50%, -100%) rotateY(90deg)"),
  );
  if (lit) {
    const flame = face("flame", 9, 16, `translate(-50%, -100%) translateY(${-H}px)`);
    flame.style.animationDelay = `${(-Math.random() * 2).toFixed(2)}s`;
    g.append(flame);
  }
  return g;
}

// 一炷插在香爐裡的香（在面向東的平面上傾斜 tilt 度），和從香頭筆直往上的煙
function incense(x, z, y, tilt) {
  const len = 0.3;
  const g = h("div", { class: "prop" });
  g.style.transform = `translate3d(${x * M}px, ${-y * M}px, ${z * M}px)`;
  g.append(face("incense-stick", 2, len * M, `translate(-50%, -100%) rotateY(90deg) rotateZ(${tilt}deg)`));
  const rad = (tilt * Math.PI) / 180;
  const tip = h("div", { class: "prop" });
  tip.style.transform = `translate3d(${x * M}px, ${-(y + len * Math.cos(rad)) * M}px, ${(z - len * Math.sin(rad)) * M}px)`;
  const smoke = face("incense-smoke", 3, 0.7 * M, "translate(-50%, -100%) rotateY(90deg)");
  smoke.style.animationDelay = `${(-Math.random() * 3).toFixed(2)}s`;
  tip.append(smoke);
  return [g, tip];
}

// 黃紙上的符：之後會換成找到的素材，先用畫的。上面三道勾、一橫，中間一條從上貫到下的主筆，
// 主筆上疊著幾個像符咒的部件（雨字頭、圈、螺旋、折線、三橫、帶勾的十字），最下面拖一個長尾巴和一顆紅印。
// 看起來像有規矩的符，但不是任何真的字。
const TALISMAN_PARTS = [
  (y) => `M11 ${y}h18M14 ${y + 3}v3M20 ${y + 2.5}v4M26 ${y + 3}v3`,
  (y) => `M20 ${y}c8 0 8 8 0 8c-8 0-8-8 0-8`,
  (y) => `M20 ${y}c7 0 7 7 0 7c-5 0-5-5 0-5c3 0 3 3 0 3`,
  (y) => `M12 ${y}l7 2.5l-5 2.5l9 2.5l-5 2.5`,
  (y) => `M11 ${y}h18M13 ${y + 3}h14M11 ${y + 6}h18`,
  (y) => `M10 ${y + 1}h20M20 ${y}v8q0 2.5-3.5 2.5`,
  (y) => `M13 ${y}q7 6 14 0M13 ${y + 5}q7 6 14 0`,
];
let talismanCount = 0;
function talismanScript(seed) {
  let n = seed;
  const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  talismanCount += 1;
  const fid = `talisman-warp-${talismanCount}`;
  const parts = Array.from({ length: 5 }, (_, i) => TALISMAN_PARTS[Math.floor(rnd() * TALISMAN_PARTS.length)](20 + i * 10.5)).join("");
  const tail = `M20 72q0 5 -3 8q-3 3 -7 2`;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 40 90");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<defs><filter id="${fid}" x="-10%" y="-5%" width="120%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves="2" seed="${seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="1.8"/>
    </filter></defs>
    <g filter="url(#${fid})">
      <path class="talisman-stroke" d="M12 3v6q0 2.2-2.2 2M20 2v7q0 2.2-2.2 2M28 3v6q0 2.2-2.2 2M8 15q12-2.5 24 0q-1.5 1.2-2.5 2.6"/>
      <path class="talisman-stroke spine" d="M20 17v55"/>
      <path class="talisman-stroke" d="${parts}"/>
      <path class="talisman-stroke" d="${tail}"/>
      <rect class="talisman-seal" x="23" y="78" width="10" height="9" rx="0.6"/>
    </g>`;
  return svg;
}

// 扭曲的人形黑影：細長的脖子、肩膀一高一低、手臂垂得比膝蓋還低，手指又細又長；
// 邊緣像煙一樣晃，外面還罩著一層散開的黑霧，腳的地方散成霧。頭是另外一塊（.fig-head），可以單獨歪過去。
let figureCount = 0;
const FIGURE_BODY = `
  <path d="M40 64C34 66 28 70 27 78C26 96 30 118 34 140C36 156 35 176 36 196C37 230 38 260 42 280L60 280C63 258 64 230 64 198C65 176 64 156 66 140C70 118 74 96 73 80C72 70 66 64 60 62Z"/>
  <path d="M47 44L45.5 66L56.5 66L55 44Z"/>
  <path class="limb" d="M30 76C24 100 22 124 21 146C20 170 18 196 17 222" stroke-width="6.5"/>
  <path class="limb" d="M71 74C77 98 80 122 81 146C82 170 84 194 86 218" stroke-width="6"/>
  <path class="limb" d="M17 221l-4.5 25M17 221l-0.8 28M17.5 221l3 25M16.5 221l-7.5 17" stroke-width="1.7"/>
  <path class="limb" d="M86 217l4.5 25M86 217l0.6 28M85.5 217l-3 24M86.5 217l7.5 16" stroke-width="1.7"/>`;
const FIGURE_HEAD = `<g class="fig-head"><path d="M51 4C62 4 67.5 15 66.5 28C65.5 40 59 48 52 49C44 49 37 41 36 28C35 15 41 4 51 4Z"/></g>`;
function shadowFigure(cls) {
  figureCount += 1;
  const id = `shade-warp-${figureCount}`;
  const halo = `shade-halo-${figureCount}`;
  const fade = `shade-fade-${figureCount}`;
  const el = face(cls, 0.66 * M, 1.9 * M, "translate(-50%, -100%)");
  el.innerHTML = `<svg viewBox="0 0 100 280" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <filter id="${id}" x="-20%" y="-10%" width="140%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.03 0.018" numOctaves="2" seed="${figureCount * 5}" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="8"/>
        <feGaussianBlur stdDeviation="0.6"/>
      </filter>
      <filter id="${halo}" x="-50%" y="-20%" width="200%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
      <linearGradient id="${fade}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff"/><stop offset="0.74" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <mask id="${fade}-m"><rect x="-40" width="180" height="280" fill="url(#${fade})"/></mask>
    </defs>
    <g mask="url(#${fade}-m)">
      <g class="fig-ink" filter="url(#${halo})" opacity="0.5">${FIGURE_BODY}${FIGURE_HEAD}</g>
      <g class="fig-ink" filter="url(#${id})">${FIGURE_BODY}${FIGURE_HEAD}</g>
    </g>
  </svg>`;
  return el;
}

// ---- 指向：從眼睛沿著視線（含抬頭低頭）看出去，最先碰到哪一個東西 ----
// 每個東西是一個立方體範圍 [x0, x1, y0, y1, z0, z1]（公尺，y 是離地高度）與伸手碰得到的距離。
// 神明桌上分得出香爐、香筒、上桌的抽屜，桌前地上的跪墊；小茶几上的茶壺另外算（點兩下才打開，沒有提示）。
const PICKS = [
  { id: "cushion", box: [CUSHION.x - 0.25, CUSHION.x + 0.25, 0, 0.2, ALTAR_Z - 0.3, ALTAR_Z + 0.3], reach: 2.2 },
  { id: "burner", box: [LO.x - 0.16, LO.x + 0.12, LO.h - 0.01, LO.h + 0.48, ALTAR_Z - 0.15, ALTAR_Z + 0.15], reach: 2.5 },
  { id: "incense", box: [LO.x - 0.06, LO.x + 0.1, LO.h - 0.01, LO.h + 0.34, ALTAR_Z - 0.53, ALTAR_Z - 0.31], reach: 2.5 },
  ...ALTAR_CANDLES.map(([x, z, y, tall]) => ({ id: "candle", box: [x - 0.06, x + 0.06, y, y + tall + 0.1, z - 0.06, z + 0.06], reach: 2.4 })),
  { id: "drawer", box: [HI.x + HI.w / 2 - 0.02, HI.x + HI.w / 2 + 0.01, HI.h - 0.32, HI.h, ALTAR_Z - HI.d / 2, ALTAR_Z + HI.d / 2], reach: 2.6 },
  { id: "altar", box: [LO.x - LO.w / 2, LO.x + LO.w / 2, 0, LO.h, ALTAR_Z - LO.d / 2, ALTAR_Z + LO.d / 2], reach: 2.6 },
  { id: "altar", box: [HI.x - HI.w / 2, HI.x + HI.w / 2, 0, HI.h + 0.8, ALTAR_Z - HI.d / 2, ALTAR_Z + HI.d / 2], reach: 2.8 },
  { id: "teapot", box: [TEAPOT.x - 0.1, TEAPOT.x + 0.1, SIDE.h, SIDE.h + 0.17, TEAPOT.z - 0.09, TEAPOT.z + 0.09], reach: 2.0 },
  { id: "side", box: [SIDE.x - SIDE.w / 2, SIDE.x + SIDE.w / 2, SIDE.h - 0.02, SIDE.h + 0.06, SIDE.z - SIDE.d / 2, SIDE.z + SIDE.d / 2], reach: 2.0 },
  { id: "diary", box: [DIARY.x - 0.13, DIARY.x + 0.13, 0, 0.07, DIARY.z - 0.15, DIARY.z + 0.15], reach: 3.0 },
  { id: "tv", box: [TVC.x - TVC.w / 2, TVC.x + TVC.w / 2, 0, TV.lift + TV.h, TVC.z - TVC.d / 2, HZ], reach: 3.6 },
  { id: "photo", box: [-PHOTO.w / 2 - 0.1, PHOTO.w / 2 + 0.1, PHOTO.lift, PHOTO.lift + PHOTO.h, IN_Z, HZ], reach: 4.2 },
  { id: "sofa", box: [SOFA.x - SOFA.w / 2, SOFA.x + SOFA.w / 2, 0, 0.9, SOFA.z - SOFA.d / 2, SOFA.z + SOFA.d / 2], reach: 2.0 },
  { id: "kitchen", box: [-HX - 0.01, -HX + 0.05, 0, 2.4, KITCHEN.z0, KITCHEN.z1], reach: 2.4 },
  { id: "gate", box: [HX - 0.05, HX + 0.5, 0, 2.1, GATE_Z - 0.48, GATE_Z + 0.48], reach: 2.4 },
  { id: "back", box: [BACK_X - 0.45, BACK_X + 0.45, 0, 2.1, -HZ - 0.5, -HZ + 0.05], reach: 1.8 },
];
function pick(pose, eye, skip) {
  const cp = Math.cos(pose.pitch);
  const dir = [Math.sin(pose.yaw) * cp, Math.sin(pose.pitch), -Math.cos(pose.yaw) * cp];
  const org = [pose.x, eye, pose.z];
  let best = null;
  for (const item of PICKS) {
    if (skip(item)) continue;
    let t0 = 0;
    let t1 = item.reach;
    for (let a = 0; a < 3; a++) {
      const lo = item.box[a * 2];
      const hi = item.box[a * 2 + 1];
      if (Math.abs(dir[a]) < 1e-6) {
        if (org[a] < lo || org[a] > hi) { t0 = Infinity; break; }
        continue;
      }
      let u = (lo - org[a]) / dir[a];
      let v = (hi - org[a]) / dir[a];
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u);
      t1 = Math.min(t1, v);
    }
    if (t0 <= t1 && (!best || t0 < best.t)) best = { id: item.id, t: t0 };
  }
  return best?.id || "";
}

/** 玩家正在看的東西：tv、photo（電視上方的白印子）、side、teapot、diary、sofa、altar、burner、incense、drawer、
 *  candle、cushion、kitchen、gate、back 或空字串。eye 是眼睛高度；日記撿走之後就不算。
 *  日記不限縮放倍數：它躲在桌子底下的陰影裡、顏色很暗，放大視角才比較容易發現。 */
export function target(pose, flags, mood = {}, { eye = 1.55, diaryTaken = false } = {}) {
  if (mood.kneel || mood.tv) return "";
  // 站在神明桌前、低頭往腳邊看：就是跪墊（不必退後到看得到整個跪墊的距離）
  const atAltar = pose.x > LO.x + LO.w / 2 && pose.x < CUSHION.x + 0.7 && Math.abs(pose.z - ALTAR_Z) < 0.45;
  if (atAltar && pose.pitch < -0.7 && Math.abs(Math.atan2(Math.sin(pose.yaw + Math.PI / 2), Math.cos(pose.yaw + Math.PI / 2))) < 1.0) return "cushion";
  return pick(pose, eye, (item) => item.id === "diary" && diaryTaken);
}

// ---- 走動範圍與出口：北牆門口、東牆走道口可以走進去（走進去就換場景） ----
export function walkBounds(flags, pose) {
  const b = { minX: -HX + PAD, maxX: HX - PAD, minZ: -HZ + PAD, maxZ: HZ - PAD };
  if (!pose) return b;
  // 回走廊的門口改成按「開門」才走（見 meta.exits 的 door），不再讓人走進門洞裡
  if (Math.abs(pose.z - GATE_Z) <= 0.3) b.maxX = HX + 0.5;
  if (pose.x > HX - PAD + 0.001) Object.assign(b, { minZ: GATE_Z - 0.3, maxZ: GATE_Z + 0.3 });
  return b;
}
export function atExit(pose) {
  return {
    back: pose.z < -HZ + 0.1 && Math.abs(pose.x - BACK_X) < 0.35,
    gate: pose.x > HX - 0.1 && Math.abs(pose.z - GATE_Z) < 0.35,
  };
}
export function canExit(flags, dir) {
  // 要先祈禱把黑影擊退，才能進玄關
  if (dir === "gate") return !!flags.hid;
  return true;
}

export function actLabel(flags, spot, { has = () => false } = {}) {
  if (spot === "cushion" && !flags.hid) return "跪下";
  if (spot === "burner") {
    if (flags.hid && !has("photo_shard_3")) return "撥開香灰";
    return "查看香爐";   // 碎片要拼起來拿去烤，不在按鈕上提示
  }
  if (spot === "incense" && !has("incense")) return "拿一炷香";
  if (spot === "candle" && flags.holding === "incense" && !flags.incenseLit) return "用燭火點香";
  if (spot === "drawer") return "拉開抽屜";
  if (spot === "side") return "碰碰冷掉的素菜";
  if (spot === "diary") return "撿起來看";
  if (spot === "tv") return "打開電視";
  if (spot === "kitchen") return "摸摸這面牆";
  if (spot === "back") return "開門";
  return "";
}

export const TOUCH_TEXT = {
  side: "菜早就冷透了，上面落了一層細細的香灰。",
  kitchen: "記憶中這裡應該是通往廚房的門，但牆壁冰冷粗糙，連一絲門框的縫隙都沒有……廚房去哪了？",
  incense: "從香筒裡抽了一炷還沒點的香，收進背包。",
  burnerEmpty: "香灰積得很厚，裡面什麼也沒有。",
  burnerShard: "撥開還溫溫的香灰，底下埋著一角照片。",
  burnerDone: "香爐裡只剩香灰，摸起來還是熱的。",
  bake: "你把三片碎片拼在一起，湊到香爐上方。熱氣慢慢烘著照片的背面……",
  // 從背包拿東西湊到香爐上方
  bakeOne: "相片的背面被烘得微微發黃，好像有字要浮出來，可是只有這一角，看不出寫了什麼。",
  bakeDone: "照片已經烤過了，背面的字都浮出來了。",
  bakeFamily: "烘了半天，那張臉被塗掉的全家福一點變化也沒有。",
  bakePaper: "紙一湊近，邊緣就開始焦黃捲起。你趕緊拿開。",
  bakeIncense: "香爐裡只剩溫溫的灰，沒有火，點不著。",
  bakeOther: "湊到香爐上方烘了一會兒，什麼也沒發生。",
  teapot: "你把茶壺提起來，底下黏著那張相片，被冷茶浸得皺皺的。",
  tvDead: "按了好幾下開關，電視一點反應都沒有。",
  hold: "從香筒裡抽了一炷香，拿在手上。",
  kneelEmpty: "空著手跪下好像不太對。神明桌上插著一筒香。",
  kneelBag: "香還收在背包裡。拿在手上，再跪下。",
  kneelUnlit: "手上的香還沒點著。旁邊的蠟燭還燒著。",
  light: "香頭湊到燭火上，慢慢紅了起來，冒出一縷細細的煙。",
  plant: "你站起來，把手上的香插進香爐裡。",
};

export function line(flags, mood, spot, relaxing, clues = []) {
  if (mood.shade === "show") return "客廳中央站著一個黑影。";
  if (mood.kneel === "scratch") return "四周突然傳來密密麻麻的「沙、沙、沙……」，像有什麼東西在牆壁的夾層裡爬。";
  if (mood.kneel === "chase") {
    if (relaxing && mood.pray > 0) return `閉眼祈禱　${mood.pray.toFixed(1)} / ${PRAY_S} 秒`;
    return "抬頭一看，那個黑影正浮在神明桌正上方，低頭看著你。閉上眼祈禱，放鬆七秒。";
  }
  if (mood.caught) return `祂抓住你了（失誤 ${flags.caughtCount || 0} / ${MAX_CAUGHT}）。你被退回客廳門口。`;
  if (mood.tv === "snow") return "螢幕閃出一片雪花。";
  if (mood.tv === "feed") return "雪花裡慢慢浮出客廳的畫面，像是從電視這裡往外看的客廳。";
  if (mood.tv === "off") return "電視「啪」地一聲，自己斷電了。";
  if (flags.hid && !clues.includes("photo_shard_3") && spot !== "burner") return "祂退進暗處了。香爐裡的灰好像被翻動過。";
  if (mood.shade === "gone" && (mood.age || 0) < 7) return "黑影像煙一樣散了，只留下濃得令人作嘔的線香和潮濕的霉味。";
  if (spot === "photo") return "原本掛全家福的地方空了，只剩一塊比較白的印子，中間貼著一張寫滿扭曲字跡的黃紙。";
  if (spot === "tv") return flags.tvSeen ? "電視螢幕一片黑，再也打不開了。" : "電視螢幕一片黑。櫃子上擺滿燒到一半的白蠟燭。";
  if (spot === "side") return "小茶几上是晚餐沒吃完的幾碟素菜，旁邊一壺冷掉的茶。";
  if (spot === "teapot") return clues.includes("photo_shard_2") ? "一壺冷掉的茶。" : "一壺冷掉的茶，茶壺底下壓著一張相片，露出一角白邊。";
  if (spot === "diary") return "桌子底下掉著一本筆記本。";
  if (spot === "burner") {
    if (!flags.hid) return "香爐插著三炷歪斜的長香，香灰積得很厚。";
    if (!clues.includes("photo_shard_3")) return "香爐的灰好像被翻動過，底下埋著什麼。";
    return "香爐裡只剩香灰，摸起來還是熱的。";
  }
  if (spot === "incense") return "香筒裡插著一把還沒點的香。";
  if (spot === "candle") return "燒到一半的白蠟燭，燭淚淌了一桌，火光一晃一晃的。";
  if (spot === "drawer") return "神明桌的上桌有兩個小抽屜。";
  if (spot === "sofa") return "那張舊皮沙發，皮面裂了好幾道口子。";
  if (spot === "altar") return "神明桌上的牌位被紅布蒙住。香爐插著三炷歪斜的長香，煙卻直直地往上升。";
  if (spot === "cushion") return flags.hid ? "暗紅色的舊跪墊。" : "神明桌前擺著一個暗紅色的舊跪墊。";
  if (spot === "kitchen") return "這面牆好像少了什麼。";
  if (spot === "gate") {
    return flags.hid ? "往玄關的走道。" : "往玄關的走道被一股冷意擋住。得先把這裡的事了結。";
  }
  if (spot === "back") return "回走廊的門口。";
  return "從小住到大的客廳，現在只剩神明桌和電視櫃上的燭光。";
}

export function senseNeed(flags, mood = {}) {
  return { eeg: mood.kneel === "chase" && !flags.hid, emg: false };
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

/** 黑影的位置：一開始從上桌的牌位後面浮出來、懸在神明桌上方，每多眨一次眼就往跪著的你飄近、往下降；show = false 時散掉。 */
export function paintMonster(el, threat, show) {
  if (!el) return;
  el.classList.toggle("show", !!show);
  const x = HI.x + 0.1 + threat * (KNEEL.x - 0.55 - HI.x - 0.1);
  const lift = 0.2 * (1 - threat);
  const scale = 1.2 + threat * 0.3;
  el.style.transform = `translate(-50%, -100%) translateX(${x * M}px) translateY(${-lift * M}px) translateZ(${ALTAR_Z * M}px) rotateY(90deg) rotateX(${(-6 + threat * 3).toFixed(1)}deg) scale(${scale.toFixed(3)})`;
}

// 跪下時四周的「沙、沙、沙」：一陣陣濾過的雜訊，左右隨機，越來越密
export function playScratch(seconds = SCRATCH_S) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const out = audioOut(ctx);
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    let t = ctx.currentTime + 0.05;
    const end = t + seconds;
    while (t < end) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800 + Math.random() * 2600;
      bp.Q.value = 1.2;
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 2 - 1;
      const gain = ctx.createGain();
      gain.gain.value = 0.05 + Math.random() * 0.06;
      src.connect(bp).connect(pan).connect(gain).connect(out);
      src.start(t);
      t += 0.05 + Math.random() * 0.16 * (1 - (t - ctx.currentTime) / (seconds * 1.4));
    }
    setTimeout(() => ctx.close(), (seconds + 0.5) * 1000);
  } catch { /* 瀏覽器還沒允許出聲 */ }
}
