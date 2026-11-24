"""EMG 即時處理：原始 ADC -> 包絡線 -> 握拳事件。

包絡線：60 Hz notch -> 20 Hz 高通（去掉直流與動作雜訊）-> 取絕對值 -> 低通。
全部是因果濾波器，一批一批餵資料即可。低通截止頻率越低越平滑，但反應越慢；
預設 6 Hz，延遲約 40 毫秒（固定延遲，節奏題會用校正偏移扣掉）。
"""
from __future__ import annotations

import numpy as np
from scipy.signal import butter, iirnotch, sosfilt, sosfilt_zi, tf2sos

from ..config import EMG_FS
from ..hub.events import Event


class EmgEnvelope:
    def __init__(self, fs: float = EMG_FS, highpass_hz: float = 20.0, lowpass_hz: float = 6.0,
                 notch_hz: float | None = 60.0):
        self.fs = fs
        pre = [butter(2, highpass_hz, btype="highpass", fs=fs, output="sos")]
        if notch_hz and notch_hz < fs / 2:
            b, a = iirnotch(notch_hz, Q=10, fs=fs)
            pre.append(tf2sos(b, a))
        self._sos_pre = np.vstack(pre)
        self._sos_lp = butter(2, lowpass_hz, btype="lowpass", fs=fs, output="sos")
        self._zi_pre = None
        self._zi_lp = None

    def reset(self) -> None:
        self._zi_pre = None
        self._zi_lp = None

    def process(self, x: np.ndarray) -> np.ndarray:
        x = np.asarray(x, dtype=float)
        if len(x) == 0:
            return x
        if self._zi_pre is None:
            # 用第一個點當初始狀態，避免一開始因為直流偏移（約 512）產生很大的暫態
            self._zi_pre = sosfilt_zi(self._sos_pre) * x[0]
            self._zi_lp = sosfilt_zi(self._sos_lp) * 0.0
        y, self._zi_pre = sosfilt(self._sos_pre, x, zi=self._zi_pre)
        env, self._zi_lp = sosfilt(self._sos_lp, np.abs(y), zi=self._zi_lp)
        return env


def envelope_offline(x: np.ndarray, fs: float = EMG_FS, **kwargs) -> np.ndarray:
    """一次算完整段訊號的包絡線（校正時用）。"""
    return EmgEnvelope(fs, **kwargs).process(x)


# 即時握拳判定的預設門檻（握力比例）。遊戲一律使用這組值，不套用校正寫入的門檻。
DEFAULT_ON_THR = 0.25
DEFAULT_OFF_THR = 0.15


class ClenchDetector:
    """把包絡線換成 0-1 的握力比例，並用兩個閾值（遲滯）判斷握拳開始與結束。

    baseline：放鬆時的包絡線高度；mvc：最大握力時的包絡線高度（都來自校正）。
    level = (包絡線 - baseline) / (mvc - baseline)
    level 高於 on_thr 並維持 min_on_s -> emg_on；低於 off_thr 並維持 min_off_s -> emg_off。
    """

    def __init__(self, baseline: float = 0.0, mvc: float = 1.0, on_thr: float = DEFAULT_ON_THR,
                 off_thr: float = DEFAULT_OFF_THR, min_on_s: float = 0.02, min_off_s: float = 0.06):
        self.baseline = baseline
        self.mvc = mvc
        self.on_thr = on_thr
        self.off_thr = off_thr
        self.min_on_s = min_on_s
        self.min_off_s = min_off_s
        self.active = False
        self.level = 0.0
        self.onset_t: float | None = None
        self._cross_t: float | None = None     # 剛越過閾值、還在確認中的時間點
        self._peak = 0.0
        self._last_t: float | None = None

    def normalize(self, env: np.ndarray) -> np.ndarray:
        span = max(self.mvc - self.baseline, 1e-9)
        return (np.asarray(env, dtype=float) - self.baseline) / span

    @property
    def hold_s(self) -> float:
        """目前這次握拳已經持續幾秒（沒握拳時為 0）。"""
        if not self.active or self.onset_t is None or self._last_t is None:
            return 0.0
        return self._last_t - self.onset_t

    def process(self, t_first: float, env: np.ndarray, fs: float = EMG_FS) -> list[Event]:
        events: list[Event] = []
        levels = self.normalize(env)
        for i, lv in enumerate(levels):
            t = t_first + i / fs
            self._last_t = t
            self.level = float(lv)
            if not self.active:
                if lv >= self.on_thr:
                    if self._cross_t is None:
                        self._cross_t = t
                        self._peak = lv
                    self._peak = max(self._peak, lv)
                    if t - self._cross_t >= self.min_on_s:
                        self.active = True
                        self.onset_t = self._cross_t
                        self._cross_t = None
                        events.append(Event("emg_on", self.onset_t, {"level": float(self._peak)}))
                else:
                    self._cross_t = None
            else:
                self._peak = max(self._peak, lv)
                if lv <= self.off_thr:
                    if self._cross_t is None:
                        self._cross_t = t
                    if t - self._cross_t >= self.min_off_s:
                        self.active = False
                        duration = self._cross_t - (self.onset_t or self._cross_t)
                        events.append(Event("emg_off", self._cross_t,
                                            {"duration": float(duration), "peak": float(self._peak)}))
                        self._cross_t = None
                        self.onset_t = None
                else:
                    self._cross_t = None
        return events
