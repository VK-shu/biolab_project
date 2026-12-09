// 第一關：臥室。專注浮字 → 握拳點亮 → 貓眼／照片／密碼櫃 → 貼符推門。

import { EYE, M, box, decal, face, padlock, shell } from "../../shared/space.js";

// 臥室的大小（公尺）。原本共用 space.js 的 HALF = 5.4（10.8 公尺見方，太空曠），
// 12/08 縮小；12/09 依組員的配置重排，房間剛好放得下家具：東西向 6.1、南北向 6.6 公尺。
//
// 配置（從門口往房間裡看，書桌在正對面）：
//   南牆由東往西：床（床頭靠南牆、塞在東南角）→ 床頭櫃 → 書桌（正對北牆的門）→ 被封住的窗戶 → 西南角；
//   轉 90 度到西牆，由南往北：書櫃 → 衣櫃。
// 床頭櫃、書櫃、衣櫃的正面原本都是照「貼某一面牆」畫的，所以放進一個轉了 −90 度的群組（turned）裡：
// 群組裡的 x 是世界的 z、群組裡的 z 是世界的 −x。在群組裡「貼東牆、面朝西」＝世界裡貼南牆、面朝北，
// 「貼南牆、面朝北」＝世界裡貼西牆、面朝東。家具本身的畫法完全沒改。
const HX = 3.05;
const HZ = 3.3;
const IN_X = HX - 0.13;   // 家具的背面貼齊踢腳板內緣
const IN_Z = HZ - 0.13;

// 座標：x 往東（面向書桌時的左手邊）、z 往南（書桌那面牆），單位公尺。
const BED = { x: IN_X - 0.8, z: IN_Z - 0.1 - 1.15, w: 1.6, l: 2.3, h: 0.6 };   // 床頭板 0.1 公尺貼南牆
const STAND_X = BED.x - BED.w / 2 - 0.03 - 0.31;                                 // 床頭櫃在世界裡的 x（寬 0.62）
const STAND = { x: IN_Z - 0.275, z: -STAND_X, w: 0.55, d: 0.62, h: 0.66 };      // 群組座標
const DESK = { x: STAND_X - 0.31 - 0.05 - 0.85, z: IN_Z - 0.34, w: 1.7, d: 0.68, h: 0.74 };
// 書桌右手邊，窗台比桌面高一點
const WINDOW = { x: DESK.x - DESK.w / 2 - 0.15 - 0.55, w: 1.1, h: 1.1, lift: 0.95 };
const CHAIR = { x: DESK.x, z: DESK.z - DESK.d / 2 - 0.2 };   // 椅子靠在書桌前，座板前緣快碰到桌子
const OUTLET_X = DESK.x - DESK.w / 2 - 0.3;   // 書桌和窗戶之間（窗台下）的牆上插座
const SWITCH = { x: 0.8, lift: 1.15 };        // 門的右手邊（從房間裡看）的電燈開關
// 西牆（群組座標：x＝世界 z，z＝世界 −x）
const SHELF = { x: IN_Z - 0.1 - 0.55, z: IN_X - 0.18, w: 1.1, d: 0.36, h: 2.0 };
const WARDROBE = { x: SHELF.x - SHELF.w / 2 - 0.05 - 0.49, z: IN_X - 0.29, w: 0.98, d: 0.58 };


// 紙箱：這間房間被拿來當倉庫，北半邊兩側堆滿紙箱，只留一條走道。
// 走道是一個 T 字：門口往南一條（x −0.5～1.2），到床尾前橫向一條（z 0.75～2，從衣櫃前一路到床頭櫃前），
// 床頭櫃、書桌、窗戶、書櫃、衣櫃、電燈開關、房門都站得到、看得到。紙箱只在兩塊區域：
//   西北：x −2.92～−1.3、z −3.17～0；東北：x 1.45～2.92、z −3.17～0（床的北邊）。
// 每格放一疊，靠牆的疊得高、靠走道的矮；位置和尺寸用固定種子，每次載入長一樣。
// 最底層的紙箱算進 solids（擋路）；衣櫃、書櫃頂上和床尾的幾個只是擺著。
// 箱子上只寫字、不寫數字，免得被當成密碼。
const CARTON_LABELS = ["雜物", "冬衣", "舊書", "易碎", "棉被", "相簿"];
// 天花板壓低到跟最高的紙箱差不多，空間又窄又悶（其他房間是 3 公尺）
const CEILING = 2.4;
const CARTON_TOP = CEILING - 0.05;   // 紙箱疊到幾乎頂到天花板就停
const CARTONS = (() => {
  const rand = seeded(1209);
  const out = [];
  const zone = (cols, rows, wallX) => {
    for (const cx of cols) {
      for (const cz of rows) {
        if (rand() < 0.12) continue;                       // 偶爾空一格，比較像隨手堆的
        // 箱子做大一點、數量少一點：箱子太多（每個面都是一個 3D 元素）畫面會卡
        const w = 0.66 + rand() * 0.1;
        const d = 0.64 + rand() * 0.1;
        const nearWall = Math.abs(cx - wallX) < 0.4;
        // 靠牆的疊到頂住天花板，靠走道的疊到胸口左右
        const layers = nearWall ? 6 : 2 + Math.floor(rand() * 2);
        // 貼著牆的那一面看不到，不畫（省效能）：西邊那排的西面、東邊那排的東面、最北一排的北面
        const hide = [];
        if (nearWall) hide.push(wallX < 0 ? "west" : "east");
        if (cz === rows[0]) hide.push("north");
        const first = out.length;
        let lift = 0;
        for (let k = 0; k < layers; k++) {
          const shrink = k * 0.02;
          let h = 0.44 + rand() * 0.16;
          if (lift + h > CARTON_TOP) break;
          // 破舊程度：大部分普通，有些泡過水、有些角被撕破、有些被上面壓扁
          const r = rand();
          const wear = r < 0.5 ? "" : r < 0.7 ? "stained" : r < 0.88 ? "torn" : "crushed";
          if (wear === "crushed") h *= 0.82;
          out.push({
            x: cx + (rand() - 0.5) * 0.05, z: cz + (rand() - 0.5) * 0.05,
            w: w - shrink, d: d - shrink, h, lift,
            turn: (rand() - 0.5) * (k ? 12 : 5),
            label: rand() < 0.22 ? CARTON_LABELS[Math.floor(rand() * CARTON_LABELS.length)] : "",   // 大部分不寫字
            open: k === layers - 1 && rand() < 0.3,          // 最上面那個偶爾是開著的
            wear,
            hide: [...hide, "top"],                           // 上蓋被上面那個壓住，看不到
          });
          lift += h;
        }
        // 最上面那個的上蓋看得到
        if (out.length > first) out[out.length - 1].hide = hide;
      }
    }
  };
  const rows = [-2.75, -1.97, -1.19, -0.41];
  // 地上成堆的紙箱先拿掉（太多會卡），要放回來就把下面兩行打開
  // zone([-2.5, -1.72], rows, -2.5);
  // zone([1.88, 2.55], rows, 2.55);
  // 衣櫃頂、書櫃頂、床尾
  out.push({ x: -2.62, z: 1.42, w: 0.5, d: 0.72, h: 0.42, lift: 1.95, turn: 3, label: "冬衣", top: true });
  out.push({ x: -2.72, z: 2.55, w: 0.36, d: 0.6, h: 0.3, lift: 2.0, turn: 2, label: "舊書", top: true });
  out.push({ x: 2.25, z: 1.05, w: 0.46, d: 0.4, h: 0.3, lift: 0.6, turn: 8, label: "雜物", top: true, open: true });
  return out;
})();
const CARTON_SOLIDS = CARTONS.filter((c) => !c.top && c.lift === 0)
  .map((c) => ({ x: c.x, z: c.z, hw: c.w / 2 + 0.02, hd: c.d / 2 + 0.02 }));

export const meta = {
  id: "bedroom",
  folder: "01_bedroom",
  title: "臥室",
  mood: "dark",
  clock: "",
  hx: HX,
  hz: HZ,
  // 在床邊醒來，背對床、面向房間的另一頭
  arrive: { x: BED.x - BED.w / 2 - 0.42, z: BED.z - 0.6, yaw: -Math.PI / 2, pitch: -0.08 },
  exits: [{ dir: "north", to: "corridor" }],
  solids: [
    { x: BED.x, z: BED.z + 0.05, hw: BED.w / 2 + 0.02, hd: BED.l / 2 + 0.1 },     // 床含床頭板
    { x: STAND_X, z: STAND.x, hw: STAND.d / 2 + 0.05, hd: STAND.w / 2 + 0.05 },
    { x: DESK.x, z: DESK.z, hw: 0.9, hd: 0.38 },
    { x: CHAIR.x, z: CHAIR.z, hw: 0.26, hd: 0.26 },
    { x: -SHELF.z, z: SHELF.x, hw: SHELF.d / 2 + 0.04, hd: SHELF.w / 2 + 0.03 },
    { x: -WARDROBE.z, z: WARDROBE.x, hw: 0.34, hd: 0.52 },
    ...CARTON_SOLIDS,
  ],
};

export function build(world) {
  shell(world, { southDoor: false, marks: 0, hx: HX, hz: HZ, height: CEILING });
  // 轉了 −90 度的群組：床頭櫃、書櫃、衣櫃放這裡（見檔案開頭的說明）
  const turned = document.createElement("div");
  turned.className = "prop";
  turned.style.transform = "rotateY(-90deg)";
  world.append(turned);
  buildCartons(world);
  const north = world.querySelector(".door.north");
  const yellow = document.createElement("img");
  yellow.className = "door-mark";
  yellow.alt = "才";
  yellow.src = "/assets/clues/l1_paper_cai.png";
  const green = document.createElement("img");
  green.className = "door-mark green";
  green.alt = "开";
  green.src = "/assets/clues/l1_paper_kai.png";
  // 貓眼：門的正中間、眼睛的高度，一般門上那種小小的一顆（位置在 game.css 的 .door .peephole）。
  // 「才」符貼在貓眼下面；綠符「开」貼上去時整張蓋住「才」。
  north.append(yellow, green, face("peephole", 6, 6, "translate(-50%, -50%)"));
  world.append(face("opening", 100, 250, `translate(-50%, -108%) translateZ(${-HZ * M + 18}px)`));
  world.append(face("doorslit", 90, 10, `translate(-50%, -100%) translateY(${-0.02 * M}px) translateZ(${-HZ * M + 36}px)`));
  world.append(face("rug", 320, 220, `translate(-50%, -50%) rotateX(90deg) translateZ(4px)`));
  // 床：貼東牆、床頭靠南牆（東南角），床尾朝門
  box(world, "bed", BED.x, BED.z, BED.w, BED.h, BED.l);
  box(world, "headboard", BED.x, BED.z + BED.l / 2 + 0.05, BED.w, 1.1, 0.1);
  box(world, "pillow", BED.x, BED.z + BED.l / 2 - 0.28, 0.72, 0.16, 0.4, BED.h);

  // 床頭櫃：在床頭旁貼南牆，鬧鐘的鐘面朝房間（群組裡朝西＝世界裡朝北）
  box(turned, "nightstand", STAND.x, STAND.z, STAND.w, STAND.h, STAND.d);
  // 上鎖的抽屜：面板比櫃身突出一點，兩側各一顆木頭拉鈕；正中間的搭扣掛著三位數密碼鎖，
  // 搭扣鐵片從櫃身上緣蓋下來；解開後抽屜拉出來、鎖拿掉（.drawer-open）
  const drawer = box(turned, "drawer", STAND.x - 0.012, STAND.z, STAND.w, 0.18, STAND.d - 0.06, STAND.h - 0.23);
  drawer.classList.add("drawer-prop");
  drawer.querySelector(".drawer.west").append(padlock("drawer-lock"));
  const alarm = box(turned, "alarm", STAND.x - 0.13, STAND.z - 0.1, 0.1, 0.15, 0.3, STAND.h);
  const digits = document.createElement("b");
  digits.className = "alarm-time";
  digits.textContent = "02:05";
  const mode = document.createElement("small");
  mode.className = "alarm-mode";
  const ghostM = document.createElement("i");
  ghostM.textContent = "M";
  mode.append(ghostM, "ON");
  alarm.querySelector(".alarm.west").append(digits, mode);
  box(turned, "phone", STAND.x + 0.08, STAND.z + 0.13, 0.1, 0.02, 0.18, STAND.h);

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
  // 滑鼠右邊攤著一張小學的作業紙「我們這一家」
  box(world, "homework", DESK.x - 0.62, DESK.z - 0.06, 0.21, 0.004, 0.297, DESK.h);
  box(world, "manual", DESK.x + 0.44, DESK.z - 0.1, 0.17, 0.03, 0.24, DESK.h);
  box(world, "penholder", DESK.x + 0.58, DESK.z + 0.12, 0.1, 0.13, 0.1, DESK.h);   // 拿走鉛筆後由 .took-pencil 藏起來
  box(world, "pencil", DESK.x + 0.6, DESK.z + 0.11, 0.018, 0.2, 0.018, DESK.h + 0.02);
  // 木椅：座板、四支椅腳，靠背在遠離書桌的那一側（後腳往上延伸成靠背的柱子）
  const seatH = 0.46;
  box(world, "chair", CHAIR.x, CHAIR.z, 0.42, 0.04, 0.42, seatH - 0.04);
  for (const sx of [-1, 1]) {
    box(world, "chair", CHAIR.x + sx * 0.18, CHAIR.z + 0.18, 0.035, seatH - 0.04, 0.035);
    box(world, "chair", CHAIR.x + sx * 0.18, CHAIR.z - 0.18, 0.035, 0.92, 0.035);
  }
  box(world, "chair", CHAIR.x, CHAIR.z - 0.18, 0.36, 0.08, 0.02, 0.8);
  box(world, "chair", CHAIR.x, CHAIR.z - 0.18, 0.36, 0.05, 0.02, 0.62);

  // 桌下：主機（電源鍵沒亮）和地上的延長線；延長線的線沿著牆腳接到書桌右邊的牆上插座
  box(world, "pc", DESK.x + 0.5, DESK.z + 0.06, 0.2, 0.42, 0.46);
  const stripX = DESK.x - 0.45;
  const cableZ = IN_Z - 0.01;
  box(world, "strip", stripX, DESK.z + 0.12, 0.34, 0.04, 0.06);
  box(world, "cable", stripX - 0.18, (DESK.z + 0.12 + cableZ) / 2, 0.015, 0.015, cableZ - DESK.z - 0.12);
  box(world, "cable", (stripX - 0.18 + OUTLET_X) / 2, cableZ, stripX - 0.18 - OUTLET_X, 0.015, 0.015);
  box(world, "cable", OUTLET_X, HZ - 0.07, 0.015, 0.28, 0.015);
  box(world, "plug", OUTLET_X, HZ - 0.05, 0.045, 0.055, 0.05, 0.27);
  decal(world, "outlet", OUTLET_X, HZ - 0.02, 0.08, 0.12, 0.25, "south");

  // 門邊的電燈開關（按了沒反應）
  decal(world, "switch", SWITCH.x, -HZ + 0.02, 0.08, 0.12, SWITCH.lift, "north");

  // 書櫃、衣櫃：背面貼西牆（群組裡的南牆），書櫃靠西南角、衣櫃在它旁邊；黃紙夾在衣櫃兩扇門中間的縫
  const shelf = box(turned, "bookcase", SHELF.x, SHELF.z, SHELF.w, SHELF.h, SHELF.d);
  fillShelf(shelf.querySelector(".bookcase.north"));
  addKeyBooks(turned);
  box(turned, "wardrobe", WARDROBE.x, WARDROBE.z, WARDROBE.w, 1.95, WARDROBE.d);
  box(turned, "paper-corner", WARDROBE.x, WARDROBE.z - WARDROBE.d / 2 - 0.012, 0.05, 0.18, 0.02, 1.25);

  // 窗戶在書桌右手邊，玻璃上貼滿報紙；外面整面被黑布和膠帶封住，黑布比窗框大一圈。
  // 右下角那條膠帶沒貼，布角微微翹起，看得到底下的報紙；掀過之後翹得更開（.cloth-lifted）
  const glass = decal(world, "window", WINDOW.x, HZ - 0.04, WINDOW.w, WINDOW.h, WINDOW.lift, "south");
  fillNewspaper(glass.querySelector(".window"));
  const clothW = WINDOW.w + 0.2;
  const clothH = WINDOW.h + 0.25;
  const cloth = decal(world, "cloth", WINDOW.x, HZ - 0.12, clothW, clothH, WINDOW.lift - 0.1, "south");
  const flap = document.createElement("i");
  flap.className = "cloth-flap";
  cloth.querySelector(".cloth").append(flap);
  // 封住黑布的不是膠帶，是一條條撕下來的舊報紙，兩端是撕破的毛邊。
  // 上緣三條用紅墨水各寫一個字，連起來是「不要看」；左下那條有一塊褐色污漬。
  const tape = decal(world, "tape-layer", WINDOW.x, HZ - 0.13, clothW, clothH, WINDOW.lift - 0.1, "south");
  const tornRand = seeded(2050308);
  const jag = () => Math.round(tornRand() * 8);
  const torn = (upright) => (upright
    ? `polygon(0% ${jag()}%, 33% ${jag()}%, 66% ${jag()}%, 100% ${jag()}%, 100% ${100 - jag()}%, 66% ${100 - jag()}%, 33% ${100 - jag()}%, 0% ${100 - jag()}%)`
    : `polygon(${jag()}% 0%, ${100 - jag()}% 0%, ${100 - jag()}% 33%, ${100 - jag()}% 66%, ${100 - jag()}% 100%, ${jag()}% 100%, ${jag()}% 66%, ${jag()}% 33%)`);
  // [左 %, 上 %, 寬 px, 高 px, 角度, 紅字, 污漬]：上緣三條、左右兩側、下緣兩條，都跨過布邊貼到牆上
  const strips = [
    [10, -8, 16, 46, -6, "不"], [45, -9, 16, 48, 4, "要"], [80, -8, 16, 46, 8, "看"],
    [-9, 21, 46, 16, 3], [-8, 66, 44, 16, -5], [87, 24, 46, 16, -4],
    [14, 87, 16, 44, 5, "", true], [50, 88, 16, 42, -3],
  ];
  for (const [l, t, w, h, deg, ink, stain] of strips) {
    const s = document.createElement("i");
    s.className = stain ? "tape-strip stained" : "tape-strip";
    s.style.cssText = `left:${l}%;top:${t}%;width:${w}px;height:${h}px;transform:rotate(${deg}deg);clip-path:${torn(h > w)}`;
    if (ink) {
      const mark = document.createElement("b");
      mark.className = "tape-ink";
      mark.textContent = ink;
      s.append(mark);
    }
    tape.querySelector(".tape-layer").append(s);
  }

  // 門縫滲進來的線香煙。每一縷飄完一輪，就重新隨機換位置、路線、高度和速度，不會一直重複同一條路；
  // 換的時候剛好是透明的，看不出跳動。門打開後就不畫。
  const smoke = face("door-smoke", 140, 220, `translate(-50%, -100%) translateZ(${-HZ * M + 30}px)`);
  const drift = (wisp, first) => {
    const r = (a, b) => a + Math.random() * (b - a);
    wisp.style.left = `${r(12, 88).toFixed(1)}%`;
    wisp.style.setProperty("--sway", `${r(-18, 18).toFixed(0)}px`);
    wisp.style.setProperty("--dx", `${r(-34, 34).toFixed(0)}px`);
    wisp.style.setProperty("--rise", `${r(-210, -120).toFixed(0)}px`);
    wisp.style.setProperty("--peak", r(0.55, 1).toFixed(2));
    wisp.style.animationDuration = `${r(5.5, 9.5).toFixed(2)}s`;
    wisp.style.animationDelay = `${(first ? r(0, 6) : r(0, 1.5)).toFixed(2)}s`;
    wisp.style.animationName = "none";
    void wisp.offsetWidth;            // 讓瀏覽器重新開始這段動畫
    wisp.style.animationName = "";
  };
  for (let i = 0; i < 6; i++) {
    const wisp = document.createElement("i");
    wisp.addEventListener("animationend", () => drift(wisp, false));
    smoke.append(wisp);
    drift(wisp, true);
  }
  world.append(smoke);
  return {};
}

// 書櫃第二層（大約眼睛高度）最左邊那三本常被翻動的書：《亡靈復甦之書》《民間禁忌與異象紀錄》《父親的日記》。
// 做成真的立體書，比其他書大本、顏色亮，而且擺法跟旁邊整齊的書不一樣，像剛被拿出來翻過、隨手放回去：
// 亡靈復甦之書被抽出一半，民間禁忌也凸出來一截，父親的日記平放在層板上。
// w 是左右寬、h 是高、d 是前後深，out 是書背比書櫃正面凸出多少（公尺）。
// 位置依書櫃正面的排版算（CSS：外框 8px、每層左右留白 2px、層板 7px、五層平均分）。
const KEY_ROW = 1;
const KEY_BOOKS = [
  { cls: "key-revival", w: 0.06, h: 0.31, d: 0.22, out: 0.1 },
  { cls: "key-taboo", w: 0.055, h: 0.3, d: 0.22, out: 0.06 },
  { cls: "key-diary", w: 0.17, h: 0.045, d: 0.24, out: 0.08 },
];
const KEY_GAP_PX = 2;
const KEY_SPACE_PX = Math.round(KEY_BOOKS.reduce((s, b) => s + b.w * M + KEY_GAP_PX, 0)) + 10;
function addKeyBooks(world) {
  const rowH = (SHELF.h * M - 16) / 5;
  const boardTop = 8 + rowH * (KEY_ROW + 1) - 7;          // 這一層層板上緣，離書櫃頂端幾 px
  const lift = SHELF.h - boardTop / M;
  const faceZ = SHELF.z - SHELF.d / 2;                    // 書櫃正面
  let left = 10;                                          // 從正面左緣算起（面向書櫃時的左手邊）
  for (const b of KEY_BOOKS) {
    const centerPx = left + (b.w * M) / 2;
    const frontZ = faceZ - b.out;
    box(world, `key-book ${b.cls}`, SHELF.x + SHELF.w / 2 - centerPx / M, frontZ + b.d / 2, b.w, b.h, b.d, lift);
    left += b.w * M + KEY_GAP_PX;
  }
}

// 紙箱：每個箱子包一層轉一點點角度的群組，上蓋中間一條膠帶，側面用麥克筆寫內容
function buildCartons(world) {
  for (const c of CARTONS) {
    const g = document.createElement("div");
    g.className = "prop";
    g.style.transform = `translate3d(${c.x * M}px, 0, ${c.z * M}px) rotateY(${c.turn}deg)`;
    world.append(g);
    const b = box(g, `carton${c.open ? " open" : ""}${c.wear ? ` ${c.wear}` : ""}`, 0, 0, c.w, c.h, c.d, c.lift);
    // 看不到的面直接拿掉，少畫幾百個面（這個房間的紙箱很多，畫面會卡）
    for (const side of c.hide || []) b.querySelector(`.carton.${side}`)?.remove();
    if (c.label) {
      for (const side of [".south", ".north", ".east", ".west"]) {
        const f = b.querySelector(`.carton${side}`);
        if (f) f.dataset.label = c.label;
      }
    }
  }
}

// 固定種子的亂數（0 到 1）：同一個種子每次載入排出來都一樣，房間不會每次長得不同。
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// 窗戶玻璃上貼的舊報紙：三張互相疊著、稍微歪斜，每張有報頭、標題、兩欄內文，有的配一張照片。
// 內文是隨機英文字（固定亂數種子），只是讓它看起來像報紙；標題之後可以換成跟劇情有關的。
// 先用兩倍大小排版（.news-wall 縮成一半），字才排得出來。
function fillNewspaper(glass) {
  const rand = seeded(19970605);
  const WORDS = ("the of and to in a is that for it as was with be by on not this are or from at which but have "
    + "they were there one all their been has would when who will more no if out said what up about into than them "
    + "can only other new some could time these two may then first any now such like over even most made after also "
    + "did many before must through back years where much way well down should because each just those people how "
    + "little state good very make world still own see work long here get both between life being under never day "
    + "same another know while last might great old year off come since against right used take three town night "
    + "river temple bridge power rain council police school market late family house street local report").split(" ");
  const sentence = () => {
    const n = 6 + Math.floor(rand() * 10);
    const words = Array.from({ length: n }, () => WORDS[Math.floor(rand() * WORDS.length)]);
    words[0] = words[0][0].toUpperCase() + words[0].slice(1);
    return `${words.join(" ")}.`;
  };
  const sheets = [
    { mast: "THE EVENING POST", head: "POWER OUTAGES SPREAD ACROSS TOWN", x: -14, y: -10, w: 196, h: 236, rot: -3, img: true },
    { mast: "MORNING HERALD", head: "RESIDENTS REPORT CHANTING AFTER MIDNIGHT", x: 138, y: -6, w: 184, h: 240, rot: 4, img: false },
    // 下面這張最寬，蓋住右下角（黑布翹起來時露出的就是這一張）
    { mast: "THE DAILY TRIBUNE", head: "OLD TEMPLE TO REOPEN NEXT MONTH", x: -8, y: 148, w: 330, h: 184, rot: 1.5, img: true },
  ];
  const wall = document.createElement("div");
  wall.className = "news-wall";
  for (const s of sheets) {
    const sheet = document.createElement("div");
    sheet.className = "news-sheet";
    sheet.style.cssText = `left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;transform:rotate(${s.rot}deg)`;
    const mast = document.createElement("b");
    mast.className = "news-mast";
    mast.textContent = s.mast;
    const meta = document.createElement("i");
    meta.className = "news-meta";
    meta.textContent = `VOL. ${20 + Math.floor(rand() * 20)} · NO. ${100 + Math.floor(rand() * 200)}`;
    const head = document.createElement("strong");
    head.className = "news-head";
    head.textContent = s.head;
    const body = document.createElement("div");
    body.className = "news-body";
    if (s.img) {
      const img = document.createElement("span");
      img.className = "news-img";
      body.append(img);
    }
    body.append(Array.from({ length: 14 }, sentence).join(" "));
    sheet.append(mast, meta, head, body);
    wall.append(sheet);
  }
  glass.append(wall);
}

// 書櫃正面排書：每層的書寬窄、高低、顏色都不同，有的層中間空一段、有的放一疊平躺的書或一本斜靠的書。
// 用固定的亂數種子，每次載入長得一樣。
function fillShelf(front, rows = 5) {
  const rand = seeded(20261124);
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
    let used = r === KEY_ROW ? KEY_SPACE_PX : 0;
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
    if (r === KEY_ROW) {
      // 這一層最左邊留空給那三本立體的書（addKeyBooks），平面的書從它們右邊開始排
      const room = document.createElement("span");
      room.className = "shelf-gap";
      room.style.width = `${KEY_SPACE_PX}px`;
      items.unshift(room);
    }
    row.append(...items);
    front.append(row);
  }
}

export function canExit(flags) {
  return !!flags.door;
}

// 門上的東西離地多高（公尺）：貓眼中心約 1.56，「才」符從 1.40 往下貼到 0.63。
// 視線落在門上的高度高於這條線是在看貓眼，低於這條線是在看符紙。
const DOOR_SPLIT_Y = 1.47;

/** 正在看的東西。門分成兩處：上面的貓眼（door）、下面的符紙（paper）。 */
export function target(pose, flags, gaze) {
  if (!flags.lit) return "";
  // 離牆 2.5 公尺內、看著那面牆，才算在看那面牆上的東西
  if (gaze.north && pose.z < -(HZ - 2.5)) {
    // 電燈開關在門的右手邊，要走近、站在開關前面才按得到；其他位置看的是門
    if (pose.z < -HZ + 1.5 && pose.x > SWITCH.x - 0.3 && pose.x < SWITCH.x + 0.5) return "switch";
    const dist = Math.max(0.3, pose.z + HZ);                // 到門（北牆）的距離
    const y = EYE + Math.tan(pose.pitch || 0) * dist;       // 視線落在門上的高度
    return y < DOOR_SPLIT_Y ? "paper" : "door";
  }
  // 南牆由東往西：床頭櫃 → 書桌 → 窗戶
  if (gaze.south && pose.z > HZ - 2.5) {
    if (pose.x > DESK.x + DESK.w / 2 + 0.05) return "stand";
    if (pose.x < WINDOW.x + WINDOW.w / 2 + 0.2) return "window";
    return "desk";
  }
  // 西牆由南往北：書櫃 → 衣櫃（SHELF.x、WARDROBE.x 是群組座標，等於世界的 z）
  if (gaze.west && pose.x < -(HX - 2.5)) {
    return pose.z > SHELF.x - SHELF.w / 2 - 0.05 ? "shelf" : "wardrobe";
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
  if (spot === "door" || spot === "paper") {
    if (flags.door) return "門開了一條縫。往前走。";
    if (flags.stuck && flags.seen) return mood.push > 0 ? "門在動。" : "看著門，握緊，把它推開。";
    if (spot === "door") return flags.seen ? "門上的貓眼。外面的走廊黑漆漆的。" : "門上的貓眼，正中間有個小紅點。";
    if (flags.stuck) return "綠色的「开」整張蓋住了「才」。貓眼還沒看清楚。";
    return flags.charm ? "門上的黃符寫著「才」。口袋裡那張綠符，形狀跟它一模一樣。" : "門上貼著一張黃符，寫著「才」。門從外面卡住了。";
  }
  if (spot === "window") return flags.photo ? "黑布底下的全家福已經在口袋裡。" : "黑布下緣翹起來。可以掀開。";
  if (spot === "stand") {
    if (flags.drawer && !flags.charm) return "抽屜開著。裡面有一張綠色符紙。";
    return flags.charm ? "抽屜已經開過。手機還是按不亮。" : "床頭櫃的抽屜上了鎖。手機怎麼按都不亮，鬧鐘停在 02:05。";
  }
  if (spot === "desk") return "電腦、延長線和插座都是死的。桌上有一本 Python 手冊和一張舊作業紙。";
  if (spot === "wardrobe") return "衣櫃門縫夾著一角黃紙。";
  if (spot === "shelf") return "書櫃塞滿了書。有三本的書背磨得特別舊。";
  return "床在左側，門在床尾。窗戶被黑布封死。";
}

export function actLabel(flags, spot) {
  if (!flags.lit || !spot) return "";
  if (spot === "door") return "看貓眼";
  if (spot === "paper") return flags.charm && !flags.stuck ? "貼上綠色符紙" : "看符紙";
  if (spot === "switch") return "按開關";
  if (spot === "window") return "掀開黑布";
  if (spot === "stand" && !flags.charm) return flags.drawer ? "查看抽屜" : "轉開抽屜";
  if (spot === "desk" || spot === "wardrobe") return "查看";
  if (spot === "shelf") return "查看書櫃";
  return "";
}

export function senseNeed(flags, sheetKind, targetSpot, peekReady = false) {
  const onDial = sheetKind === "stand" || sheetKind === "drawer";
  return {
    eeg: !flags.read || (sheetKind === "door" && !peekReady),
    emg: (flags.read && !flags.lit) || (onDial && !flags.drawer && !flags.charm)
      || (flags.stuck && flags.seen && !flags.door && (targetSpot === "door" || targetSpot === "paper")),
  };
}
