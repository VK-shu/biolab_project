"""眨眼偵測（用 BrainLink 的原始腦波）。

前額電極上，眨眼會造成比腦波大很多的脈衝。BrainLink 前端有高通濾波，
實際波形是「一正一負」的雙相波，所以這裡分正負兩個方向看：
  1. 0.5 Hz 高通（去漂移）+ 10 Hz 低通（去掉腦波與肌電的快速成分）
  2. 訊號往某個方向超過閾值 -> 進入「脈衝中」，記錄峰值與時間
  3. 掉到「閾值的 30%」與「峰值的 20%」兩者較大的那個以下 -> 脈衝結束
  4. 脈衝寬度在合理範圍內才算（太短是雜訊，太長是頭動或電極鬆動）
  5. 一次眨眼只算一次：
       polarity = +1 / -1（由校正決定）：只看那個方向的脈衝
       polarity = 0（還沒校正）：兩個方向都看，但緊接在後、方向相反的脈衝視為回彈，不重複算
閾值可以由校正給定；沒給時用「最近十秒訊號的穩健標準差 x k」自動估計。
連續兩次眨眼（間隔 0.12-0.6 秒）另外送出 double_blink，用來和自然眨眼區分。
"""
from __future__ import annotations

from collections import deque

import numpy as np
from scipy.signal import butter, sosfilt, sosfilt_zi

from ..config import EEG_FS
from ..hub.events import Event


def blink_filter_sos(fs: float = EEG_FS):
    hp = butter(1, 0.5, btype="highpass", fs=fs, output="sos")
    lp = butter(2, 10.0, btype="lowpass", fs=fs, output="sos")
    return np.vstack([hp, lp])


def blink_filter(x: np.ndarray, fs: float = EEG_FS) -> np.ndarray:
    """一次濾完整段訊號（校正時用），和即時偵測用的是同一組濾波器。"""
    x = np.asarray(x, dtype=float)
    sos = blink_filter_sos(fs)
    y, _ = sosfilt(sos, x, zi=sosfilt_zi(sos) * x[0])
    return y


class BlinkDetector:
    def __init__(self, fs: float = EEG_FS, threshold: float | None = None, polarity: int = 0,
                 k: float = 8.0, min_threshold: float = 40.0, min_dur_s: float = 0.03,
                 max_dur_s: float = 0.5, rebound_s: float = 0.3,
                 double_min_s: float = 0.12, double_max_s: float = 0.6,
                 hard_threshold: float | None = None):
        self.fs = fs
        self.fixed_threshold = threshold
        self.hard_threshold = hard_threshold
        self.polarity = int(polarity)
        self.k = k
        self.min_threshold = min_threshold
        self.min_dur_s = min_dur_s
        self.max_dur_s = max_dur_s
        self.rebound_s = rebound_s
        self.double_min_s = double_min_s
        self.double_max_s = double_max_s
        self._sos = blink_filter_sos(fs)
        self._zi = None
        self._noise_buf: deque[float] = deque(maxlen=int(10 * fs / 8))   # 每 8 點留 1 點，約十秒
        self._decim = 0
        self._sigma = 0.0
        self._since_sigma = 0
        self._in_pulse = False
        self._pulse_sign = 1
        self._start_t = 0.0
        self._peak = 0.0
        self._peak_t = 0.0
        self._last_blink_t: float | None = None
        self._last_sign = 0
        self._last_was_paired = False

    @property
    def threshold(self) -> float:
        if self.fixed_threshold is not None:
            return self.fixed_threshold
        return max(self.k * self._sigma, self.min_threshold)

    def reset(self) -> None:
        self._zi = None
        self._in_pulse = False

    def process(self, t_first: float, x: np.ndarray) -> list[Event]:
        x = np.asarray(x, dtype=float)
        if len(x) == 0:
            return []
        if self._zi is None:
            self._zi = sosfilt_zi(self._sos) * x[0]
        y, self._zi = sosfilt(self._sos, x, zi=self._zi)
        events: list[Event] = []
        dt = 1.0 / self.fs
        for i, yv in enumerate(y):
            t = t_first + i * dt
            v = abs(yv)
            # 更新雜訊估計（脈衝期間不更新，避免被眨眼拉高）
            self._decim += 1
            if self._decim >= 8:
                self._decim = 0
                if not self._in_pulse:
                    self._noise_buf.append(float(v))
                    self._since_sigma += 1
                    if self._since_sigma >= int(self.fs / 8):      # 約每秒重算一次
                        self._since_sigma = 0
                        self._sigma = 1.4826 * float(np.median(self._noise_buf))
            thr = self.threshold
            if not self._in_pulse:
                sign = 1 if yv >= 0 else -1
                if v > thr and (self.polarity == 0 or sign == self.polarity):
                    self._in_pulse = True
                    self._pulse_sign = sign
                    self._start_t = t
                    self._peak = v
                    self._peak_t = t
            else:
                z = yv * self._pulse_sign
                if z > self._peak:
                    self._peak = z
                    self._peak_t = t
                if z < max(0.3 * thr, 0.2 * self._peak):
                    duration = t - self._start_t
                    self._in_pulse = False
                    if self.min_dur_s <= duration <= self.max_dur_s:
                        hard_thr = self.hard_threshold if self.hard_threshold is not None else thr
                        events.extend(self._emit(self._peak_t, self._peak / thr, duration, self._pulse_sign, self._peak >= hard_thr))
                elif t - self._start_t > 2.0:        # 卡在高位太久：當成雜訊，重新開始
                    self._in_pulse = False
        return events

    def _emit(self, t: float, strength: float, duration: float, sign: int, hard: bool = True) -> list[Event]:
        prev = self._last_blink_t
        if (self.polarity == 0 and prev is not None and sign != self._last_sign
                and t - prev < self.rebound_s):
            return []                                # 同一次眨眼的反向回彈
        out = [Event("blink", t, {"strength": float(strength), "duration": float(duration), "hard": bool(hard)})]
        if (prev is not None and not self._last_was_paired
                and self.double_min_s <= t - prev <= self.double_max_s):
            out.append(Event("double_blink", t, {"interval": float(t - prev)}))
            self._last_was_paired = True
        else:
            self._last_was_paired = False
        self._last_blink_t = t
        self._last_sign = sign
        return out
