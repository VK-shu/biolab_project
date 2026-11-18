// 解謎題的輸入介面：眨眼移動選項、握拳確認。答錯可以重試，不用重來。
//
// 三種輸入方式（題目中按 M 切換，一開始用 config.js 的 input）：
//   blink   眨一下眼往右一格
//   double  連眨兩下往右一格（比較不會被自然眨眼誤觸發，但比較累）
//   cycle   選項自動輪流亮起，亮到想要的那一個時握拳（不用眨眼；沒有接腦波時只能用這個）
// 握拳確認時以「握拳前 guardS 秒」游標所在的選項為準，確認後鎖定 lockS 秒（期間的眨眼不算、輪播暫停），
// 避免握拳時臉部用力被當成眨眼，把游標帶走。判定邏輯在 mechanics.js 的 OptionPicker。
//
// 密碼：config 有指定就用指定的；否則用這次專注題看清楚的數字；沒玩過專注題就隨機產生並直接顯示（原型用）。

import { nowS } from '../clock.js';
import { OptionPicker } from '../mechanics.js';
import * as sfx from '../audio.js';
import { everyFrame, h } from '../ui.js';

const OPTIONS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫'];
const DELETE = OPTIONS.length - 1;
const MODES = {
  blink: { label: '眨眼', hint: '眨一下眼睛，游標往右一格。停在想要的數字上時握拳確認。', event: 'blink' },
  double: { label: '連眨', hint: '快速連眨兩下，游標往右一格。停在想要的數字上時握拳確認。', event: 'double_blink' },
  cycle: { label: '輪播', hint: '數字會自己輪流亮起，亮到想要的那一個時握拳。', event: null },
};

export function run(env, cfg) {
  const canBlink = !!env.source.info.eeg;
  const available = canBlink ? ['blink', 'double', 'cycle'] : ['cycle'];
  let mode = available.includes(cfg.input) ? cfg.input : available[0];
  const modesUsed = new Set([mode]);

  const fromFocus = !cfg.code && env.memory?.focusDigits?.length === cfg.length;
  const code = String(cfg.code ?? (fromFocus ? env.memory.focusDigits
    : Array.from({ length: cfg.length }, () => Math.floor(Math.random() * 10)).join('')));
  env.debug.password = code;

  const t0 = nowS();
  const tEnd = t0 + cfg.timeoutS;
  const picker = new OptionPicker(OPTIONS.length, {
    mode: mode === 'cycle' ? 'cycle' : 'step', cycleS: cfg.cycleS, guardS: cfg.guardS, lockS: cfg.lockS, t0 });

  // ---------------------------------------------------------- 畫面
  const hint = h('p', { class: 'hint' });
  const clue = h('p', { class: 'clue' }, fromFocus ? '密碼是剛才專注時看清楚的那串數字'
    : `線索：牆上用硃砂寫著「${code.split('').join(' ')}」`);
  const slots = Array.from({ length: code.length }, () => h('span', { class: 'slot' }));
  const slotRow = h('div', { class: 'slots', 'aria-label': '已輸入' }, slots);
  const cells = OPTIONS.map((o) => h('span', { class: o === '⌫' ? 'opt del' : 'opt' }, o));
  const strip = h('div', { class: 'options', role: 'listbox', 'aria-label': '選項' }, cells);
  const status = h('p', { class: 'status', 'aria-live': 'polite' }, '');
  const remain = h('p', { class: 'remain' });
  env.stage.append(h('section', { class: 'challenge password' },
    h('h2', {}, '輸入密碼'), hint, clue, slotRow, strip, status, remain));

  let entry = [];
  let attempts = 1;
  let confirms = 0;
  let deletes = 0;
  let modeSwitches = 0;
  let finished = false;
  const pending = [];                 // 已握拳、還在等晚到眨眼事件的確認
  const timers = [];

  const showMode = () => {
    hint.textContent = MODES[mode].hint;
    strip.dataset.mode = mode;
  };
  showMode();

  const finish = (passed) => {
    if (finished) return;
    finished = true;
    const elapsed = nowS() - t0;
    env.finish({
      passed,
      rows: [['嘗試', `${attempts} 次`],
        ['花的時間', `${elapsed.toFixed(1)} 秒`],
        ['輸入方式', [...modesUsed].map((m) => MODES[m].label).join('、')],
        ['移動', `${picker.accepted} 次${picker.ignored ? `（另有 ${picker.ignored} 次眨眼因為鎖定或太晚到而不算）` : ''}`],
        ['確認', `${confirms} 次（其中刪除 ${deletes} 次）`]],
      note: passed ? null : `${cfg.timeoutS} 秒內沒有輸入正確的密碼。`,
      metrics: { attempts, elapsedS: elapsed, mode, modesUsed: [...modesUsed], moves: picker.accepted,
        ignoredMoves: picker.ignored, confirms, deletes, modeSwitches, codeFromFocus: fromFocus },
    });
  };

  const check = () => {
    if (entry.join('') === code) {
      status.textContent = '門鎖彈開了';
      slotRow.dataset.state = 'right';
      timers.push(setTimeout(() => finish(true), 700));
      return;
    }
    status.textContent = '不對。再試一次';
    slotRow.dataset.state = 'wrong';
    sfx.thud();
    attempts += 1;
    timers.push(setTimeout(() => {
      entry = [];
      slotRow.dataset.state = '';
    }, 900));
  };

  const apply = (idx) => {
    confirms += 1;
    cells[idx].animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300 });
    if (idx === DELETE) {
      deletes += 1;
      entry.pop();
      status.textContent = '刪掉一格';
      return;
    }
    if (entry.length >= code.length) return;          // 正在顯示答錯，還沒清空
    entry.push(OPTIONS[idx]);
    sfx.tick();
    status.textContent = '';
    if (entry.length === code.length) check();
  };

  // ---------------------------------------------------------- 訊號
  const offs = [];
  const onMove = (ev) => {
    if (mode === 'cycle' || ev.type !== MODES[mode].event) return;
    picker.move(ev.t);
  };
  offs.push(env.source.on('blink', onMove), env.source.on('double_blink', onMove));
  offs.push(env.source.on('emg_on', (ev) => {
    pending.push(ev.t);                                // 先記下來，等一下再結算（眨眼事件可能比握拳晚到）
    timers.push(setTimeout(() => {
      pending.splice(pending.indexOf(ev.t), 1);
      if (finished) return;
      const idx = picker.confirm(ev.t);
      if (idx !== null) apply(idx);
    }, cfg.settleS * 1000));
  }));

  const onKey = (e) => {
    if (e.repeat || e.key.toLowerCase() !== 'm' || available.length < 2) return;
    mode = available[(available.indexOf(mode) + 1) % available.length];
    picker.setMode(mode === 'cycle' ? 'cycle' : 'step', nowS());
    modesUsed.add(mode);
    modeSwitches += 1;
    showMode();
    status.textContent = `改用${MODES[mode].label}`;
  };
  addEventListener('keydown', onKey);

  // ---------------------------------------------------------- 自動作答（網址加 ?auto，用模擬訊號看流程）
  let autoBusyUntil = 0;
  let lastMoveT = -Infinity;
  if (env.auto) offs.push(env.source.on('event', (ev) => { if (ev.type === MODES[mode].event) lastMoveT = nowS(); }));
  const autoStep = (t) => {
    if (finished || pending.length || picker.locked(t) || t < autoBusyUntil || t - t0 < 1) return;
    if (entry.length >= code.length) return;
    const target = Number(code[entry.length]);
    const cur = picker.indexAt(t);
    if (mode === 'cycle') {
      const phase = ((t - picker.anchorT) % cfg.cycleS + cfg.cycleS) % cfg.cycleS;
      if (cur === target && phase > cfg.guardS + 0.1 && phase < cfg.cycleS - 0.25) {
        env.source.clench(0.15);
        autoBusyUntil = t + cfg.lockS + cfg.settleS + 0.2;
      }
    } else if (cur !== target) {
      if (mode === 'double') env.source.doubleBlink(); else env.source.blink();
      autoBusyUntil = t + 1.3;                         // 等眨眼事件回來
    } else if (t - lastMoveT > cfg.guardS + 0.4) {
      env.source.clench(0.15);
      autoBusyUntil = t + cfg.lockS + cfg.settleS + 0.2;
    }
  };

  // ---------------------------------------------------------- 每一格畫面
  const stopLoop = everyFrame(() => {
    const t = nowS();
    const cur = picker.indexAt(t);
    const locked = picker.locked(t);
    cells.forEach((c, i) => {
      c.classList.toggle('on', i === cur);
      c.classList.toggle('locked', i === cur && locked);
    });
    slots.forEach((s, i) => {
      s.textContent = entry[i] ?? '';
      s.classList.toggle('next', i === entry.length);
    });
    remain.textContent = `剩 ${Math.max(0, Math.ceil(tEnd - t))} 秒　第 ${attempts} 次嘗試　`
      + (available.length > 1 ? `按 M 切換輸入方式（目前：${MODES[mode].label}）` : '沒有接腦波，只能用輪播');
    if (env.auto) autoStep(t);
    if (t > tEnd) finish(false);
  });

  return {
    stop() {
      stopLoop();
      offs.forEach((off) => off());
      timers.forEach(clearTimeout);
      removeEventListener('keydown', onKey);
    },
  };
}
