// 與故事無關的題目判定邏輯（純計算，不碰畫面）。
// 從 src/game/mechanics.py 移植而來，兩邊的測試用同一組案例（web/tests/ 與 src/tests/test_mechanics.py）。

/**
 * EEG 題用的累積進度。
 * 玩家處在目標狀態時進度增加，不在時慢慢倒退，不會一次歸零。
 * target "focus"：pFocus 高於 threshold 才算；"relax"：pFocus 低於 1 - threshold 才算。
 */
export class StateAccumulator {
  constructor({ target = 'focus', needS = 5, threshold = 0.6, decay = 0.5 } = {}) {
    if (target !== 'focus' && target !== 'relax') throw new Error("target 只能是 'focus' 或 'relax'");
    Object.assign(this, { target, needS, threshold, decay });
    this.accS = 0;
  }

  inState(pFocus) {
    return this.target === 'focus' ? pFocus >= this.threshold : pFocus <= 1 - this.threshold;
  }

  /** dt：距離上次更新幾秒。回傳目前進度 0-1。 */
  update(pFocus, dt) {
    this.accS = this.inState(pFocus)
      ? Math.min(this.needS, this.accS + dt)
      : Math.max(0, this.accS - this.decay * dt);
    return this.progress;
  }

  get progress() { return this.accS / this.needS; }
  get done() { return this.accS >= this.needS; }
  reset() { this.accS = 0; }
}

/** EMG 題用：握拳要連續維持 needS 秒，中途鬆開就重算。 */
export class HoldTimer {
  constructor(needS = 2) { this.needS = needS; }
  progress(holdS) { return Math.min(1, holdS / this.needS); }
  done(holdS) { return holdS >= this.needS; }
}

/**
 * 節奏題的判定。
 * beats：每一拍的時間。windowS：容許誤差（正負）。
 * offsetS：校正得到的固定延遲（藍牙 + 濾波 + 反應），判定前先從握拳時間扣掉。
 */
export class RhythmJudge {
  constructor(beats, { windowS = 0.15, offsetS = 0 } = {}) {
    this.beats = [...beats].sort((a, b) => a - b);
    this.windowS = windowS;
    this.offsetS = offsetS;
    this.errors = this.beats.map(() => null);     // 每一拍的誤差；null 代表沒打到
    this.extraHits = 0;                           // 沒對到任何一拍的多餘握拳
  }

  /** 回傳 { index, error }（error 是秒，負的代表太早）；沒對到任何一拍則回傳 null。 */
  hit(tOnset) {
    const t = tOnset - this.offsetS;
    let best = -1;
    let bestErr = null;
    this.beats.forEach((b, i) => {
      if (this.errors[i] !== null) return;
      const err = t - b;
      if (Math.abs(err) <= this.windowS && (bestErr === null || Math.abs(err) < Math.abs(bestErr))) {
        best = i;
        bestErr = err;
      }
    });
    if (best < 0) {
      this.extraHits += 1;
      return null;
    }
    this.errors[best] = bestErr;
    return { index: best, error: bestErr };
  }

  get hits() { return this.errors.filter((e) => e !== null).length; }
  get accuracy() { return this.beats.length ? this.hits / this.beats.length : 0; }
  get meanError() {
    const hit = this.errors.filter((e) => e !== null);
    return hit.length ? hit.reduce((a, b) => a + b, 0) / hit.length : null;
  }
  passed(minAccuracy = 0.8) { return this.accuracy >= minAccuracy; }
}

export function makeBeats(t0, n, intervalS) {
  return Array.from({ length: n }, (_, i) => t0 + i * intervalS);
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * 節拍延遲校正：玩家跟著固定節拍握拳，算出「握拳事件時間 - 節拍時間」的中位數。
 * 這個數字包含藍牙傳輸、濾波延遲、喇叭延遲與玩家習慣的提前或落後。
 * 與 src/calibration/routines.py 的 estimate_latency_offset 相同。
 */
export function estimateLatencyOffset(beats, onsets, maxErrS = 0.4) {
  const errs = [];
  for (const t of onsets) {
    const nearest = beats.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
    if (Math.abs(t - nearest) <= maxErrS) errs.push(t - nearest);
  }
  if (errs.length < 3) return { offsetS: 0, jitterS: null, n: errs.length, ok: false };
  const offsetS = median(errs);
  const jitterS = 1.4826 * median(errs.map((e) => Math.abs(e - offsetS)));
  return { offsetS, jitterS, n: errs.length, ok: true };
}

/**
 * 密碼題的選項游標（只在網頁版，沒有 Python 版）。兩種移動方式：
 *   'step'   每收到一次眨眼（或連眨）就往右一格：move(t)
 *   'cycle'  自動輪播，每 cycleS 秒往右一格，不用眨眼
 * 握拳確認 confirm(tc)：選「tc - guardS 那一刻」游標所在的選項。
 *   guardS：握拳前一瞬間的眨眼常常是用力時臉部連帶的，不算；輪播時也等於給玩家一點反應時間。
 *   確認後 lockS 秒內的眨眼都不算，輪播也停在選到的選項上，等 lockS 秒後才繼續（這就是「鎖定游標」）。
 * 所有時間都是事件發生的時間（秒），不是收到事件的時間，所以腦波與肌電傳得快慢不同也不會選錯。
 * 腦波的眨眼事件可能比握拳晚到，所以呼叫的人最好等一下（例如 0.35 秒）再呼叫 confirm。
 */
export class OptionPicker {
  constructor(n, { mode = 'step', cycleS = 1.2, guardS = 0.25, lockS = 0.6, t0 = 0 } = {}) {
    if (mode !== 'step' && mode !== 'cycle') throw new Error("mode 只能是 'step' 或 'cycle'");
    Object.assign(this, { n, mode, cycleS, guardS, lockS });
    this.anchorT = t0;          // 這個時間之前的移動都不算（上一次確認的鎖定結束、或切換模式的時間）
    this.anchorIdx = 0;         // anchorT 那一刻游標的位置
    this.moves = [];            // anchorT 之後、被接受的移動時間
    this.accepted = 0;
    this.ignored = 0;           // 被忽略的移動（落在鎖定期間，或晚到）
  }

  /** 一次眨眼。回傳這次有沒有被接受。 */
  move(t) {
    if (this.mode !== 'step') return false;
    if (t <= this.anchorT) {
      this.ignored += 1;
      return false;
    }
    this.moves.push(t);
    this.moves.sort((a, b) => a - b);
    this.accepted += 1;
    return true;
  }

  indexAt(t) {
    if (t <= this.anchorT) return this.anchorIdx;
    const steps = this.mode === 'cycle'
      ? Math.floor((t - this.anchorT) / this.cycleS)
      : this.moves.filter((m) => m <= t).length;
    return (this.anchorIdx + steps) % this.n;
  }

  /** 鎖定中（上一次確認後 lockS 秒內）。 */
  locked(t) { return t < this.anchorT; }

  /** 握拳確認。回傳選到的選項；在上一次確認的鎖定期間內握拳則回傳 null（當成同一次）。 */
  confirm(tc) {
    if (tc < this.anchorT) return null;
    const idx = this.indexAt(tc - this.guardS);
    const lockEnd = tc + this.lockS;
    const dropped = this.moves.filter((m) => m > tc - this.guardS && m <= lockEnd).length;
    this.ignored += dropped;
    this.accepted -= dropped;
    this.anchorIdx = idx;
    this.anchorT = lockEnd;
    this.moves = this.moves.filter((m) => m > lockEnd);
    return idx;
  }

  /** 中途換移動方式：游標留在現在的位置。 */
  setMode(mode, t) {
    if (mode !== 'step' && mode !== 'cycle') throw new Error("mode 只能是 'step' 或 'cycle'");
    this.anchorIdx = this.indexAt(t);
    this.anchorT = Math.max(t, this.anchorT);
    this.moves = [];
    this.mode = mode;
  }
}

/**
 * 依開局校正估計的 EEG 準確度放寬 EEG 題的難度。
 * table：[{ below: 0.65, needScale: 0.6, decayScale: 0.4, label: '...' }, ...]，取第一個 acc < below 的規則。
 * acc 不是數字（沒有校正檔）時不調整。
 */
export function adaptState(cfg, acc, table = []) {
  const base = { needS: cfg.needS, decay: cfg.decay, label: null };
  if (typeof acc !== 'number' || !Number.isFinite(acc)) return base;
  const rule = [...table].sort((a, b) => a.below - b.below).find((r) => acc < r.below);
  if (!rule) return base;
  return { needS: cfg.needS * rule.needScale, decay: cfg.decay * rule.decayScale, label: rule.label };
}
