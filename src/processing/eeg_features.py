"""EEG 前處理與特徵。

沿用實驗三最後採用的做法（reference/BCI_lab3/main.py）：
  1. 去直流 -> 60 Hz notch -> 1-45 Hz 帶通（零相位，對「一個視窗」做）
  2. 視窗內再切 1 秒小窗（每 0.25 秒一格），每個小窗算 8 個特徵
  3. 取這些小窗特徵的 平均 / 標準差 / 第 90 百分位 / 最大值 -> 32 維

離線訓練與即時判定都呼叫同一個 window_features()，確保兩邊算法一致。
"""
from __future__ import annotations

import numpy as np
from scipy.signal import butter, iirnotch, sosfiltfilt, filtfilt, welch
from scipy.stats import kurtosis

BANDPASS = (1.0, 45.0)
NOTCH_FREQ = 60.0
STAT_WIN = 1.0      # 秒，小窗長度
STAT_STEP = 0.25    # 秒，小窗間隔
BANDS = {
    "delta": (1, 4), "theta": (4, 8), "alpha": (8, 13),
    "lowbeta": (13, 20), "highbeta": (20, 30), "gamma": (30, 45),
}
SUB_FEATURE_NAMES = [
    "rel_alpha", "rel_theta", "rel_lowbeta", "rel_highbeta",
    "log_theta_beta", "log_alpha_beta", "log_std", "kurtosis",
]
STAT_NAMES = ["mean", "std", "p90", "max"]
FEATURE_NAMES = [f"{s}_{f}" for s in STAT_NAMES for f in SUB_FEATURE_NAMES]
N_FEATURES = len(FEATURE_NAMES)

_filter_cache: dict[float, tuple] = {}


def _filters(fs: float):
    if fs not in _filter_cache:
        b_notch, a_notch = iirnotch(NOTCH_FREQ, Q=30, fs=fs)
        sos_bp = butter(4, BANDPASS, btype="bandpass", fs=fs, output="sos")
        _filter_cache[fs] = (b_notch, a_notch, sos_bp)
    return _filter_cache[fs]


def preprocess_window(x: np.ndarray, fs: float) -> np.ndarray:
    """去直流 + notch + 帶通。輸入是一整個視窗的原始腦波。"""
    x = np.asarray(x, dtype=float)
    x = x - np.mean(x)
    b_notch, a_notch, sos_bp = _filters(fs)
    x = filtfilt(b_notch, a_notch, x)
    return sosfiltfilt(sos_bp, x)


def _sub_window_row(w: np.ndarray, fs: float) -> list[float]:
    n = len(w)
    freqs, psd = welch(w, fs=fs, nperseg=n, noverlap=n // 2)
    df = freqs[1] - freqs[0]
    bp = {name: psd[(freqs >= lo) & (freqs < hi)].sum() * df for name, (lo, hi) in BANDS.items()}
    total = psd[(freqs >= 1) & (freqs < 45)].sum() * df + 1e-12
    beta = bp["lowbeta"] + bp["highbeta"]
    return [
        bp["alpha"] / total,
        bp["theta"] / total,
        bp["lowbeta"] / total,
        bp["highbeta"] / total,
        float(np.log10((bp["theta"] + 1e-12) / (beta + 1e-12))),
        float(np.log10((bp["alpha"] + 1e-12) / (beta + 1e-12))),
        float(np.log10(np.std(w) + 1e-12)),
        float(kurtosis(w)),
    ]


def window_features(x: np.ndarray, fs: float) -> np.ndarray:
    """一個視窗（建議 4 秒以上）的原始腦波 -> 32 維特徵向量。"""
    s = preprocess_window(x, fs)
    n = int(STAT_WIN * fs)
    hop = max(1, int(STAT_STEP * fs))
    if len(s) < n:
        raise ValueError(f"視窗太短：{len(s)} 點，至少需要 {n} 點")
    rows = [_sub_window_row(s[k:k + n], fs) for k in range(0, len(s) - n + 1, hop)]
    series = np.asarray(rows, dtype=float)
    return np.concatenate([
        series.mean(axis=0), series.std(axis=0),
        np.percentile(series, 90, axis=0), series.max(axis=0),
    ])


def sliding_windows(x: np.ndarray, fs: float, win_s: float, step_s: float):
    """把一段連續訊號切成重疊視窗，回傳 (起點索引, 視窗) 。"""
    n = int(win_s * fs)
    step = max(1, int(step_s * fs))
    for start in range(0, len(x) - n + 1, step):
        yield start, x[start:start + n]
