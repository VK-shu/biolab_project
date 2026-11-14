// EEG 題：保持放鬆或專注，累積幾秒。不在狀態時進度只會慢慢倒退，不會歸零。
//
// 放鬆題：玩家閉著眼，看不到畫面，所以進度用聲音回饋（低鳴的音高隨進度上升），通過時響鈴。
// 專注題：畫面上的數字一開始是糊的，進度越高越清楚。

import { nowS } from '../clock.js';
import { StateAccumulator } from '../mechanics.js';
import * as sfx from '../audio.js';
import { clamp01, everyFrame, h } from '../ui.js';

export function run(env, cfg) {
  const relax = cfg.target === 'relax';
  const acc = new StateAccumulator(cfg);
  const digits = String(Math.floor(1000 + Math.random() * 9000));   // 每次不同，背不起來

  const reveal = relax ? h('div', { class: 'breath' }) : h('p', { class: 'digits' }, digits);
  const bar = h('span', { class: 'fill' });
  const status = h('p', { class: 'status', 'aria-live': 'polite' }, '正在讀取腦波，大約需要 4 秒');
  const remain = h('p', { class: 'remain' });
  env.stage.append(h('section', { class: `challenge state ${cfg.target}` },
    h('h2', {}, relax ? '閉上眼睛放鬆，聽到鈴聲再張開' : '專注看著中間，直到看清楚數字'),
    reveal,
    h('div', { class: 'progress', role: 'progressbar', 'aria-label': '累積進度' }, bar),
    status, remain));

  const hum = relax ? sfx.drone() : null;
  const t0 = nowS();
  const tEnd = t0 + cfg.timeoutS;
  let lastT = null;
  let inState = false;
  let got = false;
  let finished = false;

  const finish = (passed) => {
    if (finished) return;
    finished = true;
    env.finish({
      passed,
      rows: [['累積', `${acc.accS.toFixed(1)} 秒（需要 ${cfg.needS} 秒）`],
        ['花的時間', `${(nowS() - t0).toFixed(1)} 秒`],
        ...(relax ? [] : [['數字', passed ? digits : '沒有看清楚']])],
      note: passed ? null : (got ? `${cfg.timeoutS} 秒內沒有累積到 ${cfg.needS} 秒。` : '一直沒有收到腦波判定，請檢查頭環與校正檔。'),
    });
  };

  const off = env.source.on('eeg_state', (ev) => {
    const dt = lastT === null ? 0.5 : Math.min(2, Math.max(0, ev.t - lastT));
    lastT = ev.t;
    got = true;
    inState = acc.inState(ev.data.p_focus);
    acc.update(ev.data.p_focus, dt);
    if (acc.done) finish(true);
  });

  if (env.auto) env.source.setEeg(cfg.target);

  const stopLoop = everyFrame(() => {
    const p = clamp01(acc.progress);
    bar.style.width = `${p * 100}%`;
    if (relax) env.stage.style.setProperty('--dim', (0.55 + 0.4 * p).toFixed(3));
    else reveal.style.filter = `blur(${((1 - p) * 18).toFixed(1)}px)`;
    hum?.set(p, inState);
    if (got) status.textContent = inState ? (relax ? '放鬆中，進度增加' : '專注中，進度增加') : (relax ? '還不夠放鬆，進度慢慢倒退' : '還不夠專注，進度慢慢倒退');
    remain.textContent = `剩 ${Math.max(0, Math.ceil(tEnd - nowS()))} 秒`;
    if (nowS() > tEnd) finish(false);
  });

  return {
    stop() {
      stopLoop();
      off();
      hum?.stop();
      env.stage.style.removeProperty('--dim');
    },
  };
}
