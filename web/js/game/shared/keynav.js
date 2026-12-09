// 鍵盤按按鈕：不用拿滑鼠去點（滑鼠只拿來轉頭）。
//   Q：按下目前選到的按鈕；在房間裡走動時，Q 就是畫面下方那顆動作按鈕。
//   C：往左（上一個）；D：往右（下一個）。只有在跳出視窗、選單、螢幕這類有按鈕可選的時候才會攔下 C、D，
//   平常 D 還是往右走。有兩個以上的按鈕時，下方用文字提示「C 往左　D 往右　Q 按下」。
//
// 哪一組按鈕在最上層，就操作那一組（由上往下找）：
//   自己畫的確認框 → 設定選單 → 跳出的說明視窗（sheet）→ 走廊螢幕上的日記視窗 → 節奏遊戲的結果 →
//   走廊的螢幕桌面 → 不在房間裡時的整個畫面（標題、校正、結局）→ 房間裡的動作按鈕。
// 帶 data-kb="off" 的畫面（開場故事）自己處理按鍵，這裡不管。

const GROUPS = [
  { sel: ".kb-modal", inline: true },
  { sel: ".settings-panel:not([hidden])", inline: true },
  { sel: ".sheet:not([hidden])", inline: true },
  { sel: ".desk-window", inline: true },
  { sel: ".level-result:not([hidden])", inline: true },
  { sel: ".level-overlay", inline: false },
];
const PICKABLE = "button:not(:disabled), a[href], input[type=checkbox]:not(:disabled)";
const HINT_MANY = "<kbd>C</kbd> 往左　<kbd>D</kbd> 往右　<kbd>Q</kbd> 按下";
const HINT_ONE = "<kbd>Q</kbd> 按下";

let cur = { box: null, index: 0, count: 0, text: "" };
let floating = null;

const label = (el) => (el?.textContent || el?.getAttribute?.("aria-label") || "").trim();
const shown = (el) => !!el && el.getClientRects().length > 0 && !el.closest("[hidden]");

/** 這一組裡可以選的按鈕，照畫面上的位置排：由上到下，同一列由左到右（走廊桌面的資料夾是散開擺的）。 */
function pickables(box) {
  const items = [...box.querySelectorAll(PICKABLE)].filter((el) => shown(el) && !el.closest(".kb-hint"));
  const at = new Map(items.map((el) => [el, el.getBoundingClientRect()]));
  const ROW = 14;   // 上緣差不到這麼多就算同一列
  return items.sort((a, b) => {
    const ra = at.get(a);
    const rb = at.get(b);
    return Math.abs(ra.top - rb.top) > ROW ? ra.top - rb.top : ra.left - rb.left;
  });
}

/** 現在最上層的那一組按鈕。world：房間裡只有那一顆動作按鈕。 */
function findGroup() {
  const app = document.getElementById("app");
  if (!app || app.querySelector('[data-kb="off"]')) return null;
  for (const g of GROUPS) {
    for (const box of document.querySelectorAll(g.sel)) {
      if (!shown(box)) continue;
      const items = pickables(box);
      if (items.length) return { box, items, inline: g.inline };
    }
  }
  const room = app.querySelector(".fp");
  if (!room) {
    const items = pickables(app).filter((el) => !el.closest(".fp-hud, .zoom-bar"));
    return items.length ? { box: app, items, inline: false } : null;
  }
  const act = app.querySelector(".btn.act");
  return act && !act.hidden && shown(act) ? { world: true, items: [act] } : null;
}

function mark(el) {
  document.querySelectorAll(".kb-sel").forEach((x) => { if (x !== el) x.classList.remove("kb-sel"); });
  if (el && !el.classList.contains("kb-sel")) el.classList.add("kb-sel");
}

/** 選到的按鈕在可以捲動的清單裡被捲出去了，就把它捲回來（只捲視窗裡的清單，不動整個畫面）。 */
function keepInView(el, box) {
  for (let p = el.parentElement; p && p !== box.parentElement; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy !== "auto" && oy !== "scroll") || p.scrollHeight <= p.clientHeight + 1) continue;
    const r = el.getBoundingClientRect();
    const pr = p.getBoundingClientRect();
    if (r.top < pr.top) p.scrollTop -= pr.top - r.top + 8;
    else if (r.bottom > pr.bottom) p.scrollTop += r.bottom - pr.bottom + 8;
  }
}

function showHint(g) {
  const html = g.items.length > 1 ? HINT_MANY : HINT_ONE;
  if (g.inline) {
    let hint = g.box.querySelector(":scope > .kb-hint");
    if (!hint) {
      hint = document.createElement("p");
      hint.className = "kb-hint";
      g.box.append(hint);
    }
    if (hint.innerHTML !== html) hint.innerHTML = html;
    if (floating) floating.hidden = true;
    return;
  }
  if (!floating) {
    floating = document.createElement("p");
    floating.className = "kb-hint floating";
    document.body.append(floating);
  }
  if (floating.innerHTML !== html) floating.innerHTML = html;
  floating.hidden = false;
}

/** 依目前的畫面更新選到的按鈕與提示。畫面重畫（例如電子鎖每按一鍵就重畫）時，按鈕數量沒變就停在同一個位置。 */
export function refreshKeys() {
  const g = findGroup();
  if (!g || g.world) {
    mark(null);
    if (floating) floating.hidden = true;
    cur = { box: null, index: 0, count: 0, text: "" };
    return g;
  }
  let i = 0;
  if (g.box === cur.box && g.items.length === cur.count) {
    i = Math.min(cur.index, g.items.length - 1);
  } else if (g.box === cur.box) {
    const same = g.items.findIndex((el) => label(el) === cur.text);
    if (same >= 0) i = same;
  }
  cur = { box: g.box, index: i, count: g.items.length, text: label(g.items[i]) };
  mark(g.items[i]);
  showHint(g);
  return g;
}

function onKey(e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const k = (e.key || "").toLowerCase();
  if (k !== "q" && k !== "c" && k !== "d") return;
  // 正在打字（校正畫面的玩家代號）時不攔
  const typing = document.activeElement?.matches?.("input:not([type]), input[type=text], textarea");
  if (typing) return;
  const g = refreshKeys();
  if (!g) return;
  if (g.world) {
    if (k !== "q") return;                 // 房間裡 C、D 照常走路
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) g.items[0].click();
    return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  if (k === "q") {
    if (!e.repeat) g.items[cur.index]?.click();
    setTimeout(refreshKeys, 0);
    return;
  }
  const n = g.items.length;
  cur.index = (cur.index + (k === "d" ? 1 : -1) + n) % n;
  cur.text = label(g.items[cur.index]);
  mark(g.items[cur.index]);
  keepInView(g.items[cur.index], g.box);
}

// 只裝一次（模組只會執行一次）
addEventListener("keydown", onKey, true);
setInterval(refreshKeys, 150);
