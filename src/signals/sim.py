"""模擬訊號來源：沒有硬體時用來開發與測試。

SimEmgSource   產生像 EMG 的 ADC 數值，可以排定握拳時間，或呼叫 clench() 即時觸發。
ReplayEegSource 把實驗三格式的腦波檔（一行一個數值，512 Hz）照真實速度重播。
SimEegSource   產生合成腦波，可即時切換放鬆 / 專注並觸發眨眼（只用來測流程，不代表真實腦波）。
"""
from __future__ import annotations

import threading
import time
from pathlib import Path

import numpy as np

from ..config import EEG_FS, EMG_FS
from .base import Source
from .clock import now


def synth_emg(n: int, active: np.ndarray, rng: np.random.Generator, fs: float = EMG_FS,
              rest_amp: float = 3.0, clench_amp: float = 80.0, t0: float = 0.0) -> np.ndarray:
    """合成 EMG 的 ADC 數值。active：長度 n 的 0-1 陣列，代表每個點的用力程度。"""
    t = t0 + np.arange(n) / fs
    noise = rng.normal(0.0, 1.0, n)
    amp = rest_amp + (clench_amp - rest_amp) * np.asarray(active, float)
    mains = 2.0 * np.sin(2 * np.pi * 60.0 * t)
    return np.clip(np.round(512 + amp * noise + mains), 0, 1023)


class SimEmgSource(Source):
    name = "emg"
    fs = EMG_FS

    def __init__(self, schedule: list[tuple[float, float]] | None = None, period_s: float | None = None,
                 clench_s: float = 0.4, seed: int = 0):
        """schedule：[(開始秒數, 持續秒數), ...]（從 start() 起算）。
        period_s：每隔幾秒自動握一次（每次 clench_s 秒），和 schedule 可以並用。"""
        super().__init__()
        self.schedule = list(schedule or [])
        self.period_s = period_s
        self.clench_s = clench_s
        self._rng = np.random.default_rng(seed)
        self._manual_until = 0.0
        self._lock = threading.Lock()
        self.t_start: float | None = None

    def clench(self, duration_s: float = 0.4) -> None:
        """立刻開始握拳 duration_s 秒（可從別的執行緒呼叫，例如鍵盤事件）。"""
        with self._lock:
            self._manual_until = max(self._manual_until, now() + duration_s)

    def release(self) -> None:
        """立刻鬆開（結束 clench() 觸發的握拳）。鍵盤模擬用：按下時 clench()，放開時 release()。"""
        with self._lock:
            self._manual_until = 0.0

    def _active(self, t_abs: np.ndarray) -> np.ndarray:
        rel = t_abs - self.t_start
        act = np.zeros(len(rel))
        for start, dur in self.schedule:
            act[(rel >= start) & (rel < start + dur)] = 1.0
        if self.period_s:
            act[(rel % self.period_s) < self.clench_s] = 1.0
        with self._lock:
            act[t_abs < self._manual_until] = 1.0
        return act

    def _run(self) -> None:
        self.t_start = now()
        sent = 0
        while not self._stop.is_set():
            time.sleep(0.02)
            due = int((now() - self.t_start) * self.fs)
            n = due - sent
            if n <= 0:
                continue
            if n > int(self.fs * 0.5):
                sent = due - int(self.fs * 0.05)
                n = due - sent
            t_first = self.t_start + sent / self.fs
            t_abs = t_first + np.arange(n) / self.fs
            x = synth_emg(n, self._active(t_abs), self._rng, self.fs, t0=sent / self.fs)
            sent = due
            self._emit_samples(t_first, x)


class ReplayEegSource(Source):
    name = "eeg"
    fs = EEG_FS

    def __init__(self, files: list, loop: bool = True):
        """files：腦波檔路徑列表，依序重播。每換一個檔會送出 meta {"file": 檔名}。"""
        super().__init__()
        self.files = [Path(f) for f in files]
        self.loop = loop
        if not self.files:
            raise ValueError("沒有可重播的檔案")

    def _run(self) -> None:
        t_start = now()
        sent = 0
        idx = 0
        data = np.loadtxt(self.files[0])
        pos = 0
        self._emit_meta(t_start, {"file": self.files[0].name})
        while not self._stop.is_set():
            time.sleep(0.02)
            due = int((now() - t_start) * self.fs)
            n = due - sent
            while n > 0 and not self._stop.is_set():
                take = min(n, len(data) - pos)
                if take > 0:
                    self._emit_samples(t_start + sent / self.fs, data[pos:pos + take].astype(float))
                    pos += take
                    sent += take
                    n -= take
                if pos >= len(data):
                    idx += 1
                    if idx >= len(self.files):
                        if not self.loop:
                            return
                        idx = 0
                    data = np.loadtxt(self.files[idx])
                    pos = 0
                    self._emit_meta(now(), {"file": self.files[idx].name})


def synth_blink(fs: float = EEG_FS, amp: float = 400.0, width_s: float = 0.25) -> np.ndarray:
    """一個眨眼脈衝的波形。

    BrainLink 前端本身有高通濾波，實際錄到的眨眼是「一正一負」的雙相波，
    所以這裡用高斯脈衝通過 3 Hz 高通來模擬，再把峰值調成 amp。
    """
    from scipy.signal import butter, sosfilt

    n = int(1.2 * fs)
    t = np.arange(n) / fs - 0.3
    pulse = np.exp(-0.5 * (t / (width_s / 4)) ** 2)
    y = sosfilt(butter(1, 3.0, btype="highpass", fs=fs, output="sos"), pulse)
    return amp * y / np.max(np.abs(y))


class SimEegSource(Source):
    name = "eeg"
    fs = EEG_FS

    def __init__(self, seed: int = 1):
        super().__init__()
        self._rng = np.random.default_rng(seed)
        self.state = "focus"          # "focus" 或 "relax"，可隨時改
        self._blinks: list[np.ndarray] = []     # 正在播放的眨眼波形（剩下還沒播的部分），可以互相重疊
        self._lock = threading.Lock()
        self._pink = 0.0

    def blink(self, amp: float = 400.0) -> None:
        """從下一批資料開始加入一次眨眼。連續呼叫時各自從呼叫的時間開始，所以可以模擬連眨兩次。"""
        with self._lock:
            self._blinks.append(synth_blink(self.fs, amp))

    def _chunk(self, n: int, t0: float) -> np.ndarray:
        t = t0 + np.arange(n) / self.fs
        white = self._rng.normal(0, 12.0, n)
        slow = np.empty(n)
        p = self._pink
        for i in range(n):                       # 簡單的低頻漂移
            p = 0.98 * p + self._rng.normal(0, 2.0)
            slow[i] = p
        self._pink = p
        alpha = (25.0 if self.state == "relax" else 4.0) * np.sin(2 * np.pi * 10.0 * t)
        beta = (3.0 if self.state == "relax" else 10.0) * np.sin(2 * np.pi * 21.0 * t)
        x = white + slow + alpha + beta
        with self._lock:
            remaining = []
            for b in self._blinks:
                take = min(n, len(b))
                x[:take] += b[:take]
                if take < len(b):
                    remaining.append(b[take:])
            self._blinks = remaining
        return np.clip(np.round(x), -2048, 2047)

    def _run(self) -> None:
        t_start = now()
        sent = 0
        while not self._stop.is_set():
            time.sleep(0.02)
            due = int((now() - t_start) * self.fs)
            n = due - sent
            if n <= 0:
                continue
            if n > int(self.fs * 0.5):
                sent = due - int(self.fs * 0.05)
                n = due - sent
            self._emit_samples(t_start + sent / self.fs, self._chunk(n, sent / self.fs))
            sent = due
