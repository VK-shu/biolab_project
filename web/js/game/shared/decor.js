// 古早家的擺設：只是佈景，不是線索，也不擋路。
// 這裡放的東西都不進 meta.solids、不進各關的 target()，所以不會改到任何互動或通關條件；
// 只在牆上、天花板下加掛東西，讓房間看起來像真的住過人的老房子。
// 注意：佈景上刻意不寫任何阿拉伯數字，免得玩家把它當成密碼線索。

import { M, decal, face } from "./space.js";

// ------------------------------------------------------------ 共用小零件

/** 牆上的掛鐘（擺錘鐘）：指針停在 2:05，跟畫面上方的時間一致。 */
const CLOCK_SVG = `<svg viewBox="0 0 60 100" aria-hidden="true">
  <defs>
    <linearGradient id="dc-wood" x1="0" x2="1"><stop offset="0" stop-color="#2a160b"/><stop offset=".45" stop-color="#5a321a"/><stop offset="1" stop-color="#26130a"/></linearGradient>
    <radialGradient id="dc-face" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#e6dcc0"/><stop offset="1" stop-color="#a8987a"/></radialGradient>
    <linearGradient id="dc-brass" x1="0" x2="1"><stop offset="0" stop-color="#6a5020"/><stop offset=".5" stop-color="#c8a457"/><stop offset="1" stop-color="#5a4018"/></linearGradient>
  </defs>
  <path d="M6 22 Q30 -2 54 22 V92 Q30 100 6 92 Z" fill="url(#dc-wood)" stroke="#150a04" stroke-width="1.2"/>
  <circle cx="30" cy="27" r="17" fill="url(#dc-brass)"/>
  <circle cx="30" cy="27" r="15" fill="url(#dc-face)"/>
  <g stroke="#2a2018" stroke-width="1.1" stroke-linecap="round">
    ${Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const r0 = i % 3 === 0 ? 10.6 : 12;
      return `<path d="M${30 + Math.sin(a) * r0} ${27 - Math.cos(a) * r0}L${30 + Math.sin(a) * 13.6} ${27 - Math.cos(a) * 13.6}"/>`;
    }).join("")}
  </g>
  <path d="M30 27 L${30 + Math.sin((62.5 * Math.PI) / 180) * 7.5} ${27 - Math.cos((62.5 * Math.PI) / 180) * 7.5}" stroke="#120c08" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M30 27 L${30 + Math.sin(Math.PI / 6) * 11.5} ${27 - Math.cos(Math.PI / 6) * 11.5}" stroke="#120c08" stroke-width="1.1" stroke-linecap="round"/>
  <circle cx="30" cy="27" r="1.4" fill="#120c08"/>
  <rect x="14" y="48" width="32" height="40" rx="2" fill="#0d0805" stroke="#3a2210" stroke-width="1"/>
  <rect x="14" y="48" width="32" height="40" rx="2" fill="#fff" opacity=".05"/>
  <g class="dc-pendulum"><path d="M30 49 V78" stroke="url(#dc-brass)" stroke-width="1.2"/><circle cx="30" cy="80" r="5" fill="url(#dc-brass)"/></g>
</svg>`;

/** 鐵窗花：一格一格的圓圈與菱形，漆成灰綠色，有點鏽。 */
const GRILLE_SVG = `<svg viewBox="0 0 120 100" preserveAspectRatio="none" aria-hidden="true">
  <g fill="none" stroke="#5f6e66" stroke-width="2.2" stroke-linecap="round">
    <rect x="2" y="2" width="116" height="96"/>
    ${[0, 1, 2, 3].map((c) => [0, 1, 2].map((r) => {
      const x = 2 + c * 29 + 14.5;
      const y = 2 + r * 32 + 16;
      return `<rect x="${x - 14.5}" y="${y - 16}" width="29" height="32"/>` +
        `<circle cx="${x}" cy="${y}" r="8"/>` +
        `<path d="M${x} ${y - 16}Q${x + 5} ${y - 8} ${x} ${y - 8}M${x} ${y + 16}Q${x - 5} ${y + 8} ${x} ${y + 8}` +
        `M${x - 14.5} ${y}Q${x - 8} ${y - 4} ${x - 8} ${y}M${x + 14.5} ${y}Q${x + 8} ${y + 4} ${x + 8} ${y}"/>`;
    }).join("")).join("")}
  </g>
  <g fill="none" stroke="#7a4a26" stroke-width="1" opacity=".45">
    <path d="M10 98v-8M40 98v-12M76 98v-7M104 98v-10"/>
  </g>
</svg>`;

/** 神明燈：紅色的蓮花玻璃燈罩，底下黃銅燈座，燈罩裡透出紅光。 */
const LAMP_SVG = `<svg viewBox="0 0 30 70" aria-hidden="true">
  <defs>
    <radialGradient id="dl-glass" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#ffb08a"/><stop offset=".35" stop-color="#ff3b1e"/><stop offset="1" stop-color="#6e0a04"/></radialGradient>
    <linearGradient id="dl-brass" x1="0" x2="1"><stop offset="0" stop-color="#4a3410"/><stop offset=".5" stop-color="#b48a3c"/><stop offset="1" stop-color="#3e2a0c"/></linearGradient>
  </defs>
  <path d="M15 4 C4 12 3 28 7 34 L23 34 C27 28 26 12 15 4Z" fill="url(#dl-glass)"/>
  <path d="M15 4 C11 14 11 26 15 34 C19 26 19 14 15 4Z" fill="#ff6a3a" opacity=".55"/>
  <path d="M5 30 C9 36 21 36 25 30 L23 34 L7 34Z" fill="#8a1408"/>
  <rect x="13" y="34" width="4" height="22" fill="url(#dl-brass)"/>
  <ellipse cx="15" cy="58" rx="9" ry="3" fill="url(#dl-brass)"/>
  <rect x="7" y="58" width="16" height="6" rx="1.5" fill="url(#dl-brass)"/>
</svg>`;

function html(el, markup) {
  el.innerHTML = markup;
  return el;
}

/** 在 decal 的面上放內容。decal() 回傳的是外層 .prop，真正的面是它的第一個子元素。 */
function wallThing(world, cls, x, z, w, h, lift, wall, markup = "") {
  const g = decal(world, `decor ${cls}`, x, z, w, h, lift, wall);
  g.classList.add("decor-prop");
  if (markup) html(g.firstElementChild, markup);
  return g;
}

/**
 * 天花板垂下來的紅燈籠：四片交叉的面，從哪個角度看都是圓的。
 * y 是燈籠底部離地的高度（公尺）。
 */
function lantern(world, x, z, y = 2.15, size = 0.38) {
  const g = document.createElement("div");
  g.className = "prop decor-prop";
  g.style.transform = `translate3d(${x * M}px, ${-y * M}px, ${z * M}px)`;
  const W = size * M;
  const H = size * 1.15 * M;
  for (const turn of [0, 45, 90, 135]) {
    const f = face("decor lantern", W, H, `translate(-50%, -100%) rotateY(${turn}deg)`);
    f.innerHTML = turn % 90 === 0 ? "<b>福</b>" : "";
    g.append(f);
  }
  // 吊繩與流蘇
  g.append(face("decor lantern-cord", 2, (3 - y) * M - H, `translate(-50%, -100%) translateY(${-H}px)`));
  g.append(face("decor lantern-tassel", 10, 30, `translate(-50%, 0)`));
  world.append(g);
  return g;
}

// ------------------------------------------------------------ 各房間

/** 客廳：神明桌兩邊的對聯與神明燈、紅燈籠、擺錘鐘、農民曆、鐵窗花窗戶、獎狀。 */
function parlor(world) {
  const HX = 4.2;
  const HZ = 3.6;
  const ALTAR_Z = 0.2;
  const W = -HX + 0.012;   // 西牆（神明桌那面）
  // 神明桌上方左右兩盞神明燈，燈罩的光照在牆上
  for (const dz of [-0.82, 0.82]) {
    wallThing(world, "altar-lamp", W, ALTAR_Z + dz, 0.14, 0.32, 1.5, "west", LAMP_SVG);
    wallThing(world, "lamp-halo", W + 0.003, ALTAR_Z + dz, 0.7, 0.7, 1.3, "west");
  }
  // 對聯：紅紙金字，有點褪色、邊角翹起。
  // 照傳統貼法：面對神明桌，上聯（末字仄聲「遠」）在右、下聯（末字平聲「長」）在左，橫批由右往左讀。
  // 面向西牆時右手邊是北（z 小的那邊）。
  const couplet = (txt) => `<span>${[...txt].map((c) => `<i>${c}</i>`).join("")}</span>`;
  wallThing(world, "couplet", W, ALTAR_Z - 1.12, 0.2, 1.15, 1.25, "west", couplet("祖德流芳遠"));
  wallThing(world, "couplet", W, ALTAR_Z + 1.12, 0.2, 1.15, 1.25, "west", couplet("宗功世澤長"));
  wallThing(world, "couplet-top", W, ALTAR_Z, 0.9, 0.2, 2.5, "west", "<span>慎終追遠</span>");

  // 天花板垂下的兩盞紅燈籠（在神明桌前面一點，不擋到跪下時往上看的視線）
  lantern(world, -1.75, -1.25);
  lantern(world, -1.75, 1.6);

  // 北牆（進門那面）：擺錘鐘、撕的農民曆
  const N = -HZ + 0.012;
  wallThing(world, "wall-clock", -1.55, N, 0.36, 0.6, 1.72, "north", CLOCK_SVG);
  wallThing(world, "almanac", 1.45, N, 0.3, 0.44, 1.32, "north",
    `<em>農民曆</em><b>冬</b><p><span>宜</span>祭祀　祈福</p><p><span>忌</span>出行　開市</p><small>沖煞　諸事不宜</small>`);

  // 東牆北段：鐵窗花的窗，外面是夜色，兩邊是舊花布窗簾
  const E = HX - 0.012;
  wallThing(world, "window-night", E, -1.25, 1.3, 1.05, 1.05, "east", `<div class="night"></div>${GRILLE_SVG}`);
  wallThing(world, "curtain left", E - 0.01, -1.25 - 0.72, 0.36, 1.35, 0.85, "east");
  wallThing(world, "curtain right", E - 0.01, -1.25 + 0.72, 0.36, 1.35, 0.85, "east");

  // 南牆（電視那面）右邊：兩張泛黃的獎狀；左邊：一張舊月曆海報
  const S = HZ - 0.012;
  wallThing(world, "certificate", 2.75, S, 0.42, 0.32, 1.62, "south", "<b>獎　狀</b><i></i><i></i><i></i>");
  wallThing(world, "certificate", 3.3, S, 0.42, 0.32, 1.2, "south", "<b>獎　狀</b><i></i><i></i><i></i>");
  wallThing(world, "calendar-poster", -2.35, S, 0.46, 0.72, 1.18, "south", "<div class=\"scene\"></div><b>恭賀新禧</b><i></i>");
}

/** 走廊：只加一點點，免得跟頂燈打密碼的閃光搶戲。 */
function corridor() {}

/** 臥室：門邊一張舊月曆。房間大部分時間是暗的，材質交給 CSS。 */
function bedroom(world) {
  const HALF = 3.3;   // 跟 levels/01_bedroom 的臥室南北向半寬（HZ）一致
  wallThing(world, "calendar-poster small", -1.6, -HALF + 0.012, 0.36, 0.56, 1.25, "north", "<div class=\"scene\"></div><b>恭賀新禧</b><i></i>");
}

/** 玄關：門兩邊貼滿層層疊疊的舊廣告紙（像老公寓的鐵門），一張張翹起、被撕掉一半。 */
function gate(world) {
  const HZ = 2.8;
  const N = -HZ + 0.012;
  const post = (x, lift, w, h, tilt, markup, cls = "") => {
    const g = wallThing(world, `ad-poster ${cls}`, x, N, w, h, lift, "north", markup);
    g.firstElementChild.style.rotate = `${tilt}deg`;
    return g;
  };
  post(-1.55, 1.35, 0.4, 0.56, -3, "<b>吉屋出租</b><p>套房　近市場</p><p>附傢俱家電</p><u></u>");
  post(-1.05, 1.62, 0.34, 0.44, 4, "<b>通水溝</b><p>抽化糞池</p><p>專治馬桶不通</p>", "yellow");
  post(-1.3, 0.85, 0.42, 0.38, 2, "<b>售</b><p>水族　水箱</p>", "torn");
  post(-0.68, 1.1, 0.26, 0.4, -5, "<b>家教</b><p>國英數理化</p><p>到府教學</p><u></u>", "yellow");
  post(1.5, 1.75, 0.36, 0.48, 3, "<b>收購</b><p>舊家具　古董</p><p>電器　廢鐵</p>");
  post(1.15, 2.15, 0.3, 0.3, -2, "<b>平安</b><p>出入</p>", "red");
  post(1.6, 0.6, 0.38, 0.34, -4, "<b>搬家</b><p>小貨車　便宜</p>", "torn");
}

export function decorate(roomId, world) {
  if (roomId === "parlor") parlor(world);
  else if (roomId === "corridor") corridor(world);
  else if (roomId === "bedroom") bedroom(world);
  else if (roomId === "altar") gate(world);
}
