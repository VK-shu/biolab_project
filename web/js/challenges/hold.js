// EMG 題：握緊拳頭並連續維持幾秒。中途鬆開就重算。

import { nowS } from '../clock.js';
import { HoldTimer } from '../mechanics.js';
import { everyFrame, h } from '../ui.js';

export function run(env, cfg) {
  const timer = new HoldTimer(cfg.needS);
  const lamp = h('div', { class: 'lamp' });
  lamp.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true">'
    + '<circle class="ring-track" cx="60" cy="60" r="54" pathLength="1"/>'
    + '<circle class="ring-fill" cx="60" cy="60" r="54" pathLength="1"/></svg><span class="lamp-core"></span>';
  const fill = lamp.querySelector('.ring-fill');
  const status = h('p', { class: 'status', 'aria-live': 'polite' }, '還沒握拳');
  const remain = h('p', { class: 'remain' });
  env.stage.append(h('section', { class: 'challenge hold' },
    h('h2', {}, `握緊拳頭，維持 ${cfg.needS} 秒把燈點亮`), lamp, status, remain));

  const t0 = nowS();
  const tEnd = t0 + cfg.timeoutS;
  let longest = 0;
  let tries = 0;                    // 握了幾次（中途鬆開又重握也算一次）
  let wasHolding = false;
  let autoTimer = env.auto ? setTimeout(() => env.source.clenchOn(), 1000) : null;

  const stopLoop = everyFrame(() => {
    const s = env.source.state;
    const hold = s.emg_active ? s.emg_hold_s : 0;
    const p = timer.progress(hold);
    longest = Math.max(longest, hold);
    if (hold > 0 && !wasHolding) tries += 1;
    wasHolding = hold > 0;
    fill.style.strokeDashoffset = String(1 - p);
    lamp.style.setProperty('--glow', p.toFixed(3));
    status.textContent = hold > 0 ? `握住了 ${hold.toFixed(1)} 秒` : (longest > 0 ? '鬆開了，重新握緊' : '還沒握拳');
    remain.textContent = `剩 ${Math.max(0, Math.ceil(tEnd - nowS()))} 秒`;
    if (timer.done(hold) || nowS() > tEnd) {
      const passed = timer.done(hold);
      env.finish({
        passed,
        rows: [['最長一次握住', `${Math.min(longest, cfg.needS).toFixed(1)} 秒（需要 ${cfg.needS} 秒）`],
          ['花的時間', `${(nowS() - t0).toFixed(1)} 秒`]],
        note: passed ? null : `${cfg.timeoutS} 秒內沒有連續握滿 ${cfg.needS} 秒。`,
        metrics: { elapsedS: nowS() - t0, longestS: longest, needS: cfg.needS, tries },
      });
    }
  });

  return {
    stop() {
      stopLoop();
      clearTimeout(autoTimer);
      if (env.auto) env.source.clenchOff();
    },
  };
}
