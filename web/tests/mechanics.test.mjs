// 執行：node --test web/tests/mechanics.test.mjs
// 案例與 src/tests/test_mechanics.py 相同，確保網頁版與 Python 版的判定一致。
import test from 'node:test';
import assert from 'node:assert/strict';
import { HoldTimer, RhythmJudge, StateAccumulator, estimateLatencyOffset, makeBeats } from '../js/mechanics.js';
import { ClockSync } from '../js/clock.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} 應該接近 ${b}`);

test('專注累積：分心時只倒退，不歸零', () => {
  const acc = new StateAccumulator({ target: 'focus', needS: 5, threshold: 0.6, decay: 0.5 });
  for (let i = 0; i < 6; i++) acc.update(0.8, 0.5);
  close(acc.accS, 3.0);
  assert.equal(acc.done, false);
  for (let i = 0; i < 2; i++) acc.update(0.3, 0.5);
  close(acc.accS, 2.5);
  for (let i = 0; i < 5; i++) acc.update(0.9, 0.5);
  assert.equal(acc.done, true);
  assert.equal(acc.progress, 1);
});

test('放鬆累積：要低於 1 - threshold 才算', () => {
  const acc = new StateAccumulator({ target: 'relax', needS: 2, threshold: 0.6 });
  acc.update(0.5, 1);
  assert.equal(acc.accS, 0);
  acc.update(0.2, 1);
  acc.update(0.2, 1);
  assert.equal(acc.done, true);
  assert.throws(() => new StateAccumulator({ target: 'sleepy' }));
});

test('握拳維持', () => {
  const h = new HoldTimer(2);
  assert.equal(h.progress(1), 0.5);
  assert.equal(h.done(1.9), false);
  assert.equal(h.done(2), true);
});

test('節拍判定：扣掉延遲、同一拍不能打兩次、多餘握拳另外計', () => {
  const j = new RhythmJudge([1.0, 1.5, 2.0, 2.5, 3.0], { windowS: 0.15, offsetS: 0.08 });
  close(j.hit(1.08 + 0.02).error, 0.02);
  assert.equal(j.hit(1.58 + 0.2), null);
  assert.notEqual(j.hit(2.08 - 0.1), null);
  assert.equal(j.hit(2.08), null);
  j.hit(2.58);
  j.hit(3.08);
  assert.equal(j.hits, 4);
  assert.equal(j.accuracy, 0.8);
  assert.equal(j.passed(0.8), true);
  assert.equal(j.extraHits, 2);
});

test('節拍延遲校正：取中位數，離太遠的握拳不算', () => {
  const beats = makeBeats(10, 8, 0.75);
  const onsets = beats.map((b, i) => b + 0.09 + (i % 2 ? 0.01 : -0.01));
  onsets.push(beats[3] + 0.37);                       // 離最近的一拍超過 0.3 秒，應該被忽略
  const r = estimateLatencyOffset(beats, onsets, 0.3);
  assert.equal(r.ok, true);
  assert.equal(r.n, 8);
  close(r.offsetS, 0.09, 1e-6);
  close(r.jitterS, 1.4826 * 0.01, 1e-6);
  assert.equal(estimateLatencyOffset(beats, [beats[0] + 0.05], 0.3).ok, false);
});

test('對時：取最近幾秒內最小的時鐘差', () => {
  const c = new ClockSync(5);
  assert.throws(() => c.toLocal(1));
  c.push(100.0, 250.03);                              // 這一則慢了 30 毫秒
  c.push(100.5, 250.501);                             // 這一則只慢 1 毫秒，最接近真正的時鐘差
  c.push(101.0, 251.02);
  close(c.toLocal(100.2), 250.201, 1e-6);
  c.push(110.0, 260.04);                              // 舊的樣本超過 5 秒被丟掉
  close(c.offset, 150.04, 1e-6);
});
