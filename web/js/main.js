// 進入點：選單、開始題目、顯示結果、上方的訊號列、鍵盤模擬。

import { connect } from './signal.js';
import { CHALLENGES, LATENCY, MENU_BACKDROP, ORDER } from './config.js';
import * as sfx from './audio.js';
import { clamp01, everyFrame, h, ms, setBackdrop } from './ui.js';
import { run as runHold } from './challenges/hold.js';
import { run as runState } from './challenges/state.js';
import { run as runRhythm } from './challenges/rhythm.js';
import { run as runLatency } from './challenges/latency.js';
import { run as runPassword } from './challenges/password.js';

const RUNNERS = { hold: runHold, relax: runState, focus: runState, rhythm: runRhythm, latency: runLatency, password: runPassword };
const SEAL = { emg: '肌', eeg: '腦' };
const OFFSET_KEY = 'biolab.local_sim.latency_offset_s';

const stage = document.getElementById('stage');
const AUTO = new URLSearchParams(location.search).has('auto');   // 網址加 ?auto：模擬訊號自己作答，用來看流程

let source = null;
let active = null;            // 正在進行的題目
let activeId = null;
let offsetS = 0;              // 節拍題要扣掉的延遲
let queue = [];               // 「依序全部進行」剩下的題目
let simEeg = 'focus';
let screenId = 0;             // 每換一次畫面加一，用來取消「還在等音訊啟動」的開始動作
const results = new Map();    // 題目 id -> 是否通過
const debug = {};             // 題目放一些內部數值在這裡（例如每一拍的時間），給除錯與自動測試看
const memory = {};            // 題目之間要傳的東西（例如專注題看清楚的數字，密碼題會用）

// 每一題的開始、結束、中途離開都寫進電腦端的紀錄檔（data/logs/），試玩分析用
const logGame = (entry) => { source?.log(entry).catch?.(() => {}); };

// ------------------------------------------------------------ 題目能不能玩
function blocker(id) {
  const info = source.info;
  if (CHALLENGES[id].needs === 'emg') return info.emg ? null : '沒有接肌電';
  if (!info.eeg) return '沒有接腦波';
  return info.eeg_state ? null : '沒有腦波模型';
}

// ------------------------------------------------------------ 畫面切換
function clear(mode) {
  screenId += 1;
  if (active && activeId) logGame({ what: 'abort', id: activeId });
  active?.stop();
  active = null;
  activeId = null;
  stage.replaceChildren();
  stage.className = mode;
}

function showMenu() {
  clear('menu');
  queue = [];
  setBackdrop(MENU_BACKDROP);
  const strips = ORDER.map((id) => {
    const cfg = CHALLENGES[id];
    const why = blocker(id);
    const done = results.get(id);
    return h('button', { class: 'talisman', type: 'button', disabled: !!why, onclick: () => start(id) },
      h('span', { class: 'seal' }, cfg.seal ?? SEAL[cfg.needs]),
      h('span', { class: 'name' }, cfg.title),
      h('span', { class: 'what' }, why ?? cfg.summary),
      done === undefined ? null : h('span', { class: `stamp ${done ? 'pass' : 'fail'}` }, done ? '通過' : '未過'));
  });
  const playable = ORDER.filter((id) => !blocker(id));
  const canRhythm = !blocker('rhythm');
  stage.append(
    h('h1', {}, '異變之家'),
    h('div', { class: 'cord' }, strips),
    h('div', { class: 'foot' },
      h('p', { class: 'lede' }, '訊號互動原型。這幾題不含故事，用來確認腦波與肌電能不能順利控制遊戲。'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', type: 'button', disabled: !playable.length, onclick: () => { queue = [...playable]; start(queue.shift()); } }, '依序全部進行'),
        h('a', { class: 'btn', href: 'index.html' }, '回遊戲'),
        h('button', { class: 'btn', type: 'button', disabled: !canRhythm, onclick: () => start('latency') }, '校正節拍延遲'),
        h('span', { class: 'offset' }, `節拍題目前扣掉 ${ms(offsetS)}`))));
}

async function start(id) {
  sfx.unlock();
  document.activeElement?.blur();
  clear('playing');
  const mine = screenId;
  await sfx.ready();                    // 音訊開始運轉後才排節拍，聲音和畫面才會對齊
  if (mine !== screenId) return;        // 等的時候玩家已經按 Esc 或換了畫面
  const cfg = id === 'latency' ? LATENCY : CHALLENGES[id];
  setBackdrop(cfg.backdrop);
  const env = { source, stage, auto: AUTO, offsetS, debug, memory, finish: (result) => finish(id, result), setOffset };
  logGame({ what: 'start', id, config: cfg });
  activeId = id;
  active = RUNNERS[id](env, cfg);
}

function finish(id, result) {
  active?.stop();
  active = null;
  activeId = null;
  if (result.passed) sfx.chime(); else sfx.thud();
  if (id !== 'latency') results.set(id, result.passed);
  if (result.secret) memory.focusDigits = result.secret;
  logGame({ what: 'end', id, passed: !!result.passed, metrics: result.metrics ?? {}, rows: result.rows });
  showResult(id, result);
}

function showResult(id, result) {
  clear('result');
  const title = id === 'latency' ? '節拍延遲校正' : CHALLENGES[id].title;
  const label = result.passed ? (result.passedLabel ?? '通過') : (result.failedLabel ?? '未通過');
  const next = queue[0];
  const again = h('button', { class: 'btn', type: 'button', onclick: () => start(id) }, '再試一次');
  const onward = next
    ? h('button', { class: 'btn primary', type: 'button', onclick: () => start(queue.shift()) }, `下一題：${CHALLENGES[next].title}`)
    : h('button', { class: 'btn primary', type: 'button', onclick: showMenu }, '回選單');
  stage.append(h('section', { class: `verdict-card ${result.passed ? 'pass' : 'fail'}` },
    h('p', { class: 'big-seal' }, label),
    h('div', { class: 'detail' },
      h('h2', {}, title),
      h('dl', {}, result.rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      result.note ? h('p', { class: 'note' }, result.note) : null,
      h('div', { class: 'actions' }, again, onward))));
  onward.focus();
}

// ------------------------------------------------------------ 節拍延遲
// 連到電腦端時，校正值由電腦端保管（有指定校正檔就寫進檔案，沒有就只在這次執行期間有效）。
// 只有完全在瀏覽器裡模擬時才記在瀏覽器，兩邊分開，鍵盤量到的數字才不會被拿去套在真實肌電上。
function loadOffset() {
  if (source.kind === 'bridge') return typeof source.info.latency_offset_s === 'number' ? source.info.latency_offset_s : 0;
  try {
    const v = parseFloat(localStorage.getItem(OFFSET_KEY));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

function setOffset(r) {
  offsetS = r.offsetS;
  if (source.kind === 'bridge') {
    source.info.latency_offset_s = offsetS;
    source.saveLatency(r);
    return;
  }
  try { localStorage.setItem(OFFSET_KEY, String(offsetS)); } catch { /* 瀏覽器不給存就算了，這次遊戲內仍然有效 */ }
}

// ------------------------------------------------------------ 上方訊號列
function initHud() {
  const $ = (sel) => document.querySelector(sel);
  const { sim } = source;
  $('#hud-mode').textContent = source.kind === 'local' ? '瀏覽器內建模擬（沒有連到電腦端）'
    : sim.emg && sim.eeg ? '模擬訊號'
      : sim.emg || sim.eeg ? '部分模擬' : '實機訊號';

  const emg = { box: $('#hud-emg'), fill: $('#hud-emg .fill'), num: $('#hud-emg .num') };
  const eeg = { box: $('#hud-eeg'), needle: $('#hud-eeg .needle'), num: $('#hud-eeg .num') };
  $('#hud-emg').hidden = !source.info.emg;
  $('#hud-eeg').hidden = !source.info.eeg;
  $('#hud-blink').hidden = !source.info.eeg;

  everyFrame(() => {
    const s = source.state;
    emg.box.classList.toggle('on', s.emg_connected);
    emg.box.classList.toggle('active', s.emg_active);
    emg.fill.style.width = `${clamp01(s.emg_level) * 100}%`;
    emg.num.textContent = !s.emg_connected ? '沒有訊號' : s.emg_active ? `握住 ${s.emg_hold_s.toFixed(1)} 秒` : `${Math.round(clamp01(s.emg_level) * 100)}%`;
    eeg.box.classList.toggle('on', s.eeg_connected);
    eeg.needle.hidden = s.p_focus === null;
    if (s.p_focus !== null) eeg.needle.style.left = `${clamp01(s.p_focus) * 100}%`;
    eeg.num.textContent = !s.eeg_connected ? '沒有訊號'
      : s.eeg_poor_signal ? `頭環接觸不良（${s.eeg_poor_signal}）`
        : s.p_focus === null ? '讀取中' : s.p_focus.toFixed(2);
  });

  const blink = $('#hud-blink');
  source.on('blink', () => {
    blink.classList.remove('flash');
    void blink.offsetWidth;                 // 讓動畫可以連續重播
    blink.classList.add('flash');
  });
  source.on('link', ({ connected }) => { $('#hud-link').hidden = connected; });
  $('#hud-link').hidden = source.linked;
}

// ------------------------------------------------------------ 鍵盤
function renderKeys() {
  const { sim } = source;
  const keys = document.getElementById('keys');
  const items = [];
  if (sim.emg) items.push(['空白鍵', '握拳（按住）']);
  if (sim.eeg) items.push(['F', '專注', simEeg === 'focus'], ['R', '放鬆', simEeg === 'relax'], ['B', '眨眼'], ['D', '連眨']);
  items.push(['Esc', '回選單']);
  keys.replaceChildren(...items.map(([k, label, on]) => h('span', { class: on ? 'key on' : 'key' }, h('kbd', {}, k), label)));
  keys.hidden = false;
}

function bindKeys() {
  const { sim } = source;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return showMenu();
    if (e.code === 'Space' && sim.emg) {
      e.preventDefault();
      if (!e.repeat) { sfx.unlock(); source.clenchOn(); }
      return;
    }
    if (e.repeat || !sim.eeg || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'f' || key === 'r') {
      simEeg = key === 'f' ? 'focus' : 'relax';
      source.setEeg(simEeg);
      renderKeys();
    } else if (key === 'b') {
      source.blink();
    } else if (key === 'd') {
      source.doubleBlink();
    }
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'Space' && sim.emg) {
      e.preventDefault();
      source.clenchOff();
    }
  });
  addEventListener('blur', () => { if (sim.emg) source.clenchOff(); });   // 切到別的視窗時不要卡在握拳
}

// ------------------------------------------------------------ 啟動
async function boot() {
  source = await connect();
  offsetS = loadOffset();
  if (source.sim.eeg) source.setEeg(simEeg);
  initHud();
  bindKeys();
  renderKeys();
  showMenu();
  window.game = { source, start, showMenu, results, debug, memory, get offsetS() { return offsetS; } };   // 給除錯與自動測試用
}

boot().catch((err) => {
  stage.replaceChildren(h('p', { class: 'booting' }, `啟動失敗：${err.message}`));
  throw err;
});
