// EMG 題：跟著鼓聲握拳，像太鼓達人，但用肌肉打。
//
// 音符從右邊移向左邊的判定圈，到圈上的那一刻就是拍點，同時響一聲鼓。
// 判定用的是「握拳事件發生的時間」，不是訊息送到瀏覽器的時間，再扣掉校正得到的固定延遲。
// 握拳時不另外播打擊聲：訊號經過藍牙與濾波，聲音一定會慢半拍，播出來反而干擾節奏。

import { nowS } from '../clock.js';
import { RhythmJudge, makeBeats } from '../mechanics.js';
import * as sfx from '../audio.js';
import { everyFrame, h, ms } from '../ui.js';

export function run(env, cfg) {
  const lead = 2 * cfg.intervalS;                      // 兩聲預備拍
  const start = nowS() + 0.5;
  const beats = makeBeats(start + lead, cfg.beats, cfg.intervalS);
  env.debug.beats = beats;
  const judge = new RhythmJudge(beats, { windowS: cfg.windowS, offsetS: env.offsetS });

  const zone = h('span', { class: 'hit-zone' });
  const lane = h('div', { class: 'lane' }, zone);
  const notes = beats.map(() => lane.appendChild(h('span', { class: 'note' })));
  const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' }, '預備');
  const tally = h('p', { class: 'remain' });
  env.stage.append(h('section', { class: 'challenge rhythm' },
    h('h2', {}, `跟著鼓聲握拳 ${cfg.beats} 下`),
    h('p', { class: 'hint' }, '音符碰到左邊的圈時握拳。先聽兩聲預備拍。'),
    lane, verdict, tally));

  // 聲音事先排好，由音訊時鐘準時播放，不受畫面更新快慢影響
  const sounds = sfx.bus();
  sfx.tick(sfx.atLocal(start), sounds);
  sfx.tick(sfx.atLocal(start + cfg.intervalS), sounds);
  beats.forEach((b) => sfx.drum(sfx.atLocal(b), sounds));

  const timers = [];
  if (env.auto) beats.forEach((b) => timers.push(setTimeout(() => env.source.clench(0.15), (b - nowS()) * 1000)));

  const off = env.source.on('emg_on', (ev) => {
    const hit = judge.hit(ev.t);
    if (!hit) {
      verdict.textContent = '沒對到拍子';
      verdict.dataset.grade = 'miss';
      return;
    }
    const grade = Math.abs(hit.error) <= cfg.goodS ? 'good' : 'ok';
    notes[hit.index].dataset.grade = grade;
    zone.animate([{ boxShadow: '0 0 0 0 rgba(243, 206, 133, 0.9)' }, { boxShadow: '0 0 0 30px rgba(243, 206, 133, 0)' }], { duration: 380 });
    verdict.textContent = `${grade === 'good' ? '良' : '可'}　${ms(hit.error)}`;
    verdict.dataset.grade = grade;
  });

  const tEnd = beats.at(-1) + cfg.windowS + 0.45;
  const stopLoop = everyFrame(() => {
    const t = nowS();
    const width = lane.clientWidth;
    const hitX = width * 0.16;
    const pxPerS = (width - hitX) / cfg.travelS;
    notes.forEach((note, i) => {
      const dt = beats[i] - t;
      // 打中的音符停在判定圈上淡出。握拳事件會晚幾十毫秒才到，音符這時已經滑過圈了，要拉回來才看得出是打中哪一個
      const struck = note.dataset.grade === 'good' || note.dataset.grade === 'ok';
      note.style.transform = `translate(${(struck ? hitX : hitX + dt * pxPerS).toFixed(1)}px, -50%)`;
      note.hidden = dt > cfg.travelS + 0.2 || dt < -0.6;
      if (!note.dataset.grade && dt < -cfg.windowS) note.dataset.grade = 'miss';
    });
    tally.textContent = `命中 ${judge.hits} / ${cfg.beats}`;
    if (t > tEnd) {
      const passed = judge.passed(cfg.passAccuracy);
      const mean = judge.meanError;
      env.finish({
        passed,
        rows: [['命中', `${judge.hits} / ${cfg.beats}（${Math.round(judge.accuracy * 100)}%，${Math.round(cfg.passAccuracy * 100)}% 過關）`],
          ['平均誤差', mean === null ? '沒有命中' : ms(mean)],
          ['多餘的握拳', `${judge.extraHits} 次`],
          ['已扣掉的延遲', ms(env.offsetS)]],
        note: passed || mean === null || Math.abs(mean) < 0.05 ? null
          : `每一下都${mean > 0 ? '偏晚' : '偏早'}，可以回選單做一次節拍延遲校正。`,
        metrics: { hits: judge.hits, beats: cfg.beats, accuracy: judge.accuracy, meanErrorS: mean,
          extraHits: judge.extraHits, offsetS: env.offsetS, windowS: cfg.windowS, errorsS: judge.errors },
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
