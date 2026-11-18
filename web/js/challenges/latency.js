// 節拍延遲校正：跟著固定的鼓聲握拳，量出「握拳事件」平均比拍點晚多少。
// 這個數字包含藍牙傳輸、濾波、喇叭延遲與個人習慣，節拍題判定前會先扣掉。
// 換了耳機或喇叭（尤其是藍牙耳機）、換了玩家，都要重新量。

import { nowS } from '../clock.js';
import { estimateLatencyOffset, makeBeats } from '../mechanics.js';
import * as sfx from '../audio.js';
import { everyFrame, h, ms } from '../ui.js';

export function run(env, cfg) {
  const lead = 4 * cfg.intervalS;                      // 四聲預備拍，先抓到速度
  const start = nowS() + 0.5;
  const beats = makeBeats(start + lead, cfg.beats, cfg.intervalS);
  env.debug.beats = beats;
  const onsets = [];

  const pulse = h('div', { class: 'pulse' });
  const status = h('p', { class: 'verdict', 'aria-live': 'polite' }, '先聽四聲預備拍');
  env.stage.append(h('section', { class: 'challenge latency' },
    h('h2', {}, '節拍延遲校正'),
    h('p', { class: 'hint' }, `聽到鼓聲時握拳，一共 ${cfg.beats} 下。照平常的感覺打就好，不用刻意提早。`),
    pulse, status));

  const sounds = sfx.bus();
  for (let i = 0; i < 4; i++) sfx.tick(sfx.atLocal(start + i * cfg.intervalS), sounds);
  beats.forEach((b) => sfx.drum(sfx.atLocal(b), sounds));

  const timers = [];
  if (env.auto) beats.forEach((b) => timers.push(setTimeout(() => env.source.clench(0.15), (b - nowS()) * 1000)));

  const off = env.source.on('emg_on', (ev) => {
    onsets.push(ev.t);
    pulse.dataset.hit = String(onsets.length % 2);     // 換一個值，讓動畫重新播放
  });

  const tEnd = beats.at(-1) + cfg.intervalS / 2;
  const stopLoop = everyFrame(() => {
    const t = nowS();
    const next = beats.findIndex((b) => b > t - 0.1);
    const phase = ((t - start) / cfg.intervalS) % 1;
    pulse.style.setProperty('--beat', t < start ? '0' : (1 - phase).toFixed(3));
    if (t >= beats[0] - 0.1) status.textContent = next < 0 ? '完成' : `第 ${next + 1} / ${cfg.beats} 下`;
    if (t > tEnd) {
      const r = estimateLatencyOffset(beats, onsets, Math.min(0.4, cfg.intervalS / 2));
      const ok = r.ok && r.n >= cfg.minMatched;
      if (ok) env.setOffset(r);
      env.finish({
        passed: ok,
        passedLabel: '已採用',
        failedLabel: '未採用',
        rows: ok
          ? [['握拳平均比拍點', `${r.offsetS >= 0 ? '晚' : '早'} ${Math.abs(Math.round(r.offsetS * 1000))} 毫秒`],
            ['每一下的差異', `約 ±${Math.round(r.jitterS * 1000)} 毫秒`],
            ['對到的拍數', `${r.n} / ${cfg.beats}`]]
          : [['對到的拍數', `${r.n} / ${cfg.beats}（至少要 ${cfg.minMatched}）`]],
        note: ok ? `之後的節拍題會先扣掉 ${ms(r.offsetS)} 再判定。` : '對到的拍數太少，沒有更新。請確認握拳有被偵測到（看上方的握力條），再量一次。',
        metrics: { offsetS: r.offsetS, jitterS: r.jitterS, matched: r.n, beats: cfg.beats, onsets: onsets.length, adopted: ok },
      });
    }
  });

  return {
    stop() {
      stopLoop();
      off();
      sounds.stop();
      timers.forEach(clearTimeout);
    },
  };
}
