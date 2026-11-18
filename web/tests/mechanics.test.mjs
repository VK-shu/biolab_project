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

test('密碼游標：眨眼移動、握拳確認、確認後鎖定', async () => {
  const { OptionPicker } = await import('../js/mechanics.js');
  const p = new OptionPicker(11, { mode: 'step', guardS: 0.25, lockS: 0.6, t0: 0 });
  p.move(1.0);
  p.move(2.0);
  assert.equal(p.indexAt(2.5), 2);
  // 晚到的眨眼（發生在握拳前 0.1 秒）不算：握拳時臉部用力常常連帶眨眼
  p.move(2.9);
  assert.equal(p.confirm(3.0), 2);
  assert.equal(p.ignored, 1);
  // 鎖定期間的眨眼不算；鎖定期間再握一次也不算
  assert.equal(p.move(3.3), false);
  assert.equal(p.confirm(3.4), null);
  assert.equal(p.locked(3.5), true);
  // 鎖定結束後從選到的位置繼續
  p.move(4.0);
  assert.equal(p.indexAt(4.1), 3);
  // 握拳之後才收到、但發生在確認之前的眨眼：也不算（已經確認過了）
  assert.equal(p.confirm(5.0), 3);
  assert.equal(p.move(4.9), false);
  // 繞一圈回到 0
  for (let i = 0; i < 8; i++) p.move(6 + i * 0.5);
  assert.equal(p.indexAt(20), 0);
  assert.equal(p.accepted, 11);
});

test('密碼游標：自動輪播與反應時間', async () => {
  const { OptionPicker } = await import('../js/mechanics.js');
  const p = new OptionPicker(11, { mode: 'cycle', cycleS: 1.0, guardS: 0.25, lockS: 0.6, t0: 10 });
  assert.equal(p.indexAt(10.5), 0);
  assert.equal(p.indexAt(13.2), 3);
  assert.equal(p.move(13.3), false);              // 輪播時眨眼不會移動
  // 剛跳到 3 之後 0.1 秒就握拳：算成 2（玩家其實是想選 2）
  assert.equal(p.confirm(13.1), 2);
  assert.equal(p.indexAt(13.6), 2);                // 鎖定期間停在選到的選項
  assert.equal(p.indexAt(13.7 + 0.5), 2);
  assert.equal(p.indexAt(13.7 + 1.05), 3);         // 鎖定結束（13.7）後再過一格
  // 切換成眨眼移動：游標留在原地
  p.setMode('step', 15.0);
  assert.equal(p.indexAt(15.0), 3);
  p.move(15.5);
  assert.equal(p.indexAt(16), 4);
  assert.throws(() => new OptionPicker(3, { mode: 'telepathy' }));
});

test('EEG 題依校正準確度放寬', async () => {
  const { adaptState } = await import('../js/mechanics.js');
  const table = [{ below: 0.75, needScale: 0.8, decayScale: 0.7, label: '稍微放寬' },
    { below: 0.65, needScale: 0.6, decayScale: 0.4, label: '放寬很多' }];
  const cfg = { needS: 5, decay: 0.5 };
  assert.deepEqual(adaptState(cfg, null, table), { needS: 5, decay: 0.5, label: null });
  assert.deepEqual(adaptState(cfg, 0.9, table), { needS: 5, decay: 0.5, label: null });
  const mid = adaptState(cfg, 0.7, table);
  close(mid.needS, 4);
  close(mid.decay, 0.35);
  assert.equal(mid.label, '稍微放寬');
  assert.equal(adaptState(cfg, 0.6, table).label, '放寬很多');
});
