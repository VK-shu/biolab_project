// EMG 題：音樂盒節拍。譜與音檔在 rhythm_game/，由主遊戲的 /rhythm/ 提供。
// 單拍看握拳事件，可早可晚（譜上的 early / late）。長拍看握力有沒有抓住一段。
// 譜載入失敗時退回固定鼓點，避免整題不能玩。

import { nowS } from '../clock.js';
import { RhythmJudge, makeBeats } from '../mechanics.js';
import * as sfx from '../audio.js';
import { everyFrame, h, ms } from '../ui.js';

export function run(env, cfg) {
  let inner = null;
  let gone = false;
  const box = h('section', { class: 'challenge rhythm' }, h('p', { class: 'hint' }, '正在讀音樂盒…'));
  env.stage.append(box);
  fetch(cfg.chart ?? '/rhythm/beats.json')
    .then((r) => { if (!r.ok) throw new Error('no chart'); return r.json(); })
    .then((chart) => { if (!gone) inner = runChart(env, cfg, chart, box); })
    .catch(() => { if (!gone) inner = runDrums(env, cfg, box); });
  return { stop() { gone = true; inner?.stop(); } };
}

class ChartJudge {
  constructor(cues, offsetS, holdNeedS) {
    this.cues = cues;
    this.offsetS = offsetS;
    this.holdNeedS = holdNeedS;
    this.errors = cues.map(() => null);
    this.holdOn = cues.map(() => 0);
    this.extra = 0;
  }
  hit(audioT) {
    const t = audioT - this.offsetS;
    let best = -1;
    let bestErr = Infinity;
    this.cues.forEach((cue, i) => {
      if (cue.kind !== 'tap' || this.errors[i] !== null) return;
      const err = t - cue.t;
      const early = cue.early ?? cue.window ?? 0.24;
      const late = cue.late ?? cue.window ?? 0.4;
      if (err < -early || err > late) return;
      if (Math.abs(err) < Math.abs(bestErr)) { best = i; bestErr = err; }
    });
    if (best < 0) {
      if (this.insideHold(t)) return { hold: true };
      const echo = this.cues.some((cue, i) => cue.kind === 'tap' && this.errors[i] !== null
        && !Number.isNaN(this.errors[i]) && Math.abs(t - cue.t) <= (cue.late ?? 0.4) + 0.2);
      if (echo) return { echo: true };
      this.extra += 1;
      return null;
    }
    this.errors[best] = bestErr;
    return { index: best, error: bestErr };
  }
  holdSpan(cue) { return [cue.t - 0.15, cue.t + cue.dur + 0.3]; }
  needOf(cue) { return Math.min(this.holdNeedS, cue.dur * 0.85); }
  cover(audioT, dt, active) {
    this.cues.forEach((cue, i) => {
      if (cue.kind !== 'hold' || this.errors[i] !== null) return;
      const [start, end] = this.holdSpan(cue);
      if (active && audioT >= start && audioT <= end) this.holdOn[i] += dt;
      if (audioT > end) this.errors[i] = this.holdOn[i] >= this.needOf(cue) ? 0 : Number.NaN;
    });
  }
  insideHold(audioT) {
    return this.cues.some((cue) => {
      if (cue.kind !== 'hold') return false;
      const [start, end] = this.holdSpan(cue);
      return audioT >= start && audioT <= end;
    });
  }
  holdProgress(audioT) {
    let best = null;
    this.cues.forEach((cue, i) => {
      if (cue.kind !== 'hold' || this.errors[i] !== null) return;
      const [start, end] = this.holdSpan(cue);
      if (audioT < start || audioT > end) return;
      best = this.holdOn[i] / this.needOf(cue);
    });
    return best;
  }
  get hits() { return this.errors.filter((e) => e !== null && !Number.isNaN(e)).length; }
  get net() { return Math.max(0, this.hits - this.extra); }
  get accuracy() { return this.net / this.cues.length; }
}

function runChart(env, cfg, chart, box) {
  const judge = new ChartJudge(chart.cues, env.offsetS, chart.hold_need_s ?? 0.65);
  const audio = new Audio(cfg.audio ?? '/rhythm/track');
  audio.preload = 'auto';
  const zone = h('span', { class: 'hit-zone' });
  const lane = h('div', { class: 'lane' }, zone);
  const notes = chart.cues.map((cue) => {
    const note = h('span', { class: cue.kind === 'hold' ? 'note hold' : 'note' });
    if (cue.off) note.classList.add('off');
    note.hidden = true;
    lane.append(note);
    return note;
  });
  const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' }, '聽前奏');
  const tally = h('p', { class: 'remain' });
  box.replaceChildren(
    h('h2', {}, chart.title || '音樂盒'),
    h('p', { class: 'hint' }, '圓點出力一下，稍晚仍算打中。長條要抓住並持續出力。請用有線耳機或喇叭。'),
    lane, verdict, tally);

  let playbackBegun = false;
  let prevAudioT = 0;
  let holdLatch = false;
  let finished = false;
  const timers = [];

  const audioTimeAt = (browserT) => audio.currentTime - (nowS() - browserT);
  const holding = () => {
    const s = env.source.state;
    const level = s.emg_level || 0;
    const active = !!s.emg_active;
    if (active || level >= (chart.hold_on ?? 0.42)) holdLatch = true;
    if (!active && level < (chart.hold_off ?? 0.22)) holdLatch = false;
    return holdLatch;
  };

  const off = env.source.on('emg_on', (ev) => {
    if (!playbackBegun || finished) return;
    const mark = judge.hit(audioTimeAt(ev.t));
    if (!mark || mark.index === undefined) {
      if (!(mark && (mark.hold || mark.echo))) {
        verdict.textContent = '沒對到拍子';
        verdict.dataset.grade = 'miss';
      }
      return;
    }
    const grade = Math.abs(mark.error) <= (cfg.goodS ?? 0.08) ? 'good' : 'ok';
    notes[mark.index].dataset.grade = grade;
    verdict.textContent = `${grade === 'good' ? '良' : '可'}　${ms(mark.error)}`;
    verdict.dataset.grade = 'ok';
  });

  const stopLoop = everyFrame(() => {
    if (finished) return;
    const t = audio.currentTime;
    const step = Math.min(0.1, Math.max(0, t - prevAudioT));
    prevAudioT = t;
    if (playbackBegun) judge.cover(t, step, holding());
    const width = lane.clientWidth;
    const hitX = width * 0.16;
    const pxPerS = (width - hitX) / (cfg.travelS || 2);
    notes.forEach((note, i) => {
      const cue = chart.cues[i];
      const dt = cue.t - t;
      if (cue.kind === 'hold') note.style.width = `${Math.max(36, cue.dur * pxPerS).toFixed(1)}px`;
      note.style.transform = `translate(${(hitX + dt * pxPerS).toFixed(1)}px, -50%)`;
      note.hidden = dt > (cfg.travelS || 2) + 0.3;
      const err = judge.errors[i];
      if (err === 0 || (typeof err === 'number' && !Number.isNaN(err))) note.dataset.grade = note.dataset.grade || 'ok';
      else if (Number.isNaN(err)) note.dataset.grade = 'miss';
      else if (cue.kind === 'tap' && t > cue.t + (cue.late ?? cue.window ?? 0.4)) note.dataset.grade = 'miss';
    });
    const prog = playbackBegun ? judge.holdProgress(t) : null;
    if (prog !== null) verdict.textContent = holding() ? `長拍出力中 ${Math.min(100, Math.round(prog * 100))}%` : `長拍 ${Math.min(100, Math.round(prog * 100))}%`;
    tally.textContent = `淨分 ${judge.net} / ${chart.cues.length}`;
    const last = chart.cues.at(-1);
    const lastEnd = last.t + (last.dur || 0);
    if (playbackBegun && t > 0.5 && (audio.ended || t > lastEnd + (chart.window_s || 0.4) + 0.6)) finishChart();
  });

  function finishChart() {
    if (finished) return;
    finished = true;
    const passed = judge.hits > 0 && judge.accuracy >= (chart.pass_accuracy ?? 0.75);
    const taps = chart.cues.filter((c) => c.kind === 'tap').length;
    const holds = chart.cues.length - taps;
    env.finish({
      passed,
      rows: [
        ['淨分', `${judge.net} / ${chart.cues.length}（${Math.round(judge.accuracy * 100)}%，${Math.round((chart.pass_accuracy ?? 0.75) * 100)}% 過關）`],
        ['打中', `${judge.hits}（單拍 ${taps}、長拍 ${holds}）`],
        ['誤打', `${judge.extra} 次，各倒扣 1`],
        ['已扣掉的延遲', ms(env.offsetS)],
      ],
      metrics: { hits: judge.hits, extra: judge.extra, net: judge.net, accuracy: judge.accuracy, cues: chart.cues.length },
    });
  }

  audio.play().then(() => {
    playbackBegun = true;
    if (!env.auto) return;
    chart.cues.forEach((cue) => {
      const wait = Math.max(0, cue.t - audio.currentTime);
      timers.push(setTimeout(() => env.source.clench(cue.kind === 'hold' ? Math.min(cue.dur, 1.2) : 0.15), wait * 1000));
    });
  }).catch(() => {
    verdict.textContent = '音樂沒有播起來';
  });

  return {
    stop() {
      stopLoop();
      off();
      audio.pause();
      timers.forEach(clearTimeout);
    },
  };
}

function runDrums(env, cfg, box) {
  const lead = 2 * cfg.intervalS;
  const start = nowS() + 0.5;
  const beats = makeBeats(start + lead, cfg.beats, cfg.intervalS);
  env.debug.beats = beats;
  const judge = new RhythmJudge(beats, { windowS: cfg.windowS, offsetS: env.offsetS });
  const zone = h('span', { class: 'hit-zone' });
  const lane = h('div', { class: 'lane' }, zone);
  const notes = beats.map(() => lane.appendChild(h('span', { class: 'note' })));
  const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' }, '預備');
  const tally = h('p', { class: 'remain' });
  box.replaceChildren(
    h('h2', {}, `跟著鼓聲握拳 ${cfg.beats} 下`),
    h('p', { class: 'hint' }, '音符碰到左邊的圈時握拳。先聽兩聲預備拍。'),
    lane, verdict, tally);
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
