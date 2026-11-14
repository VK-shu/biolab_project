"""腦波狀態（放鬆 / 專注）的即時估計。

模型是線性的（shrinkage LDA），參數存成 JSON，執行時只用 numpy 計算，
不受 scikit-learn 版本影響。輸出 p_focus：0 代表放鬆、1 代表專注。
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from ..config import EEG_FS
from .eeg_features import N_FEATURES, window_features


@dataclass
class LinearModel:
    scaler_mean: np.ndarray
    scaler_scale: np.ndarray
    coef: np.ndarray
    intercept: float
    info: dict = field(default_factory=dict)      # 訓練資料、準確度等說明

    def decision(self, feats: np.ndarray) -> np.ndarray:
        x = (np.atleast_2d(feats) - self.scaler_mean) / self.scaler_scale
        return x @ self.coef + self.intercept

    def p_focus(self, feats: np.ndarray) -> np.ndarray:
        return 1.0 / (1.0 + np.exp(-np.clip(self.decision(feats), -50.0, 50.0)))

    def to_dict(self) -> dict:
        return {
            "type": "lda_linear",
            "classes": ["relax", "focus"],
            "scaler_mean": [float(v) for v in self.scaler_mean],
            "scaler_scale": [float(v) for v in self.scaler_scale],
            "coef": [float(v) for v in self.coef],
            "intercept": float(self.intercept),
            "info": self.info,
        }

    @classmethod
    def from_dict(cls, d: dict) -> "LinearModel":
        return cls(np.asarray(d["scaler_mean"], float), np.asarray(d["scaler_scale"], float),
                   np.asarray(d["coef"], float), float(d["intercept"]), d.get("info", {}))

    def save(self, path) -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_text(json.dumps(self.to_dict(), ensure_ascii=False, indent=1), encoding="utf-8")

    @classmethod
    def load(cls, path) -> "LinearModel":
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))


def fit_lda(X: np.ndarray, y: np.ndarray, info: dict | None = None) -> LinearModel:
    """訓練 shrinkage LDA（實驗三表現最好的模型），回傳可存成 JSON 的線性模型。y：0 放鬆、1 專注。"""
    from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
    from sklearn.preprocessing import StandardScaler

    scaler = StandardScaler().fit(X)
    lda = LinearDiscriminantAnalysis(solver="lsqr", shrinkage="auto").fit(scaler.transform(X), y)
    return LinearModel(scaler.mean_.copy(), scaler.scale_.copy(), lda.coef_[0].copy(),
                       float(lda.intercept_[0]), info or {})


class EegStateEstimator:
    """持續收原始腦波，每 step_s 秒用最近 win_s 秒算一次 p_focus。

    norm_mean / norm_std：個人校正得到的特徵平均與標準差（放鬆與專注各半）。
    沒有校正時不做個人標準化，準確度會比較差。
    """

    def __init__(self, model: LinearModel, fs: float = EEG_FS, win_s: float = 4.0, step_s: float = 0.5,
                 norm_mean: np.ndarray | None = None, norm_std: np.ndarray | None = None):
        self.model = model
        self.fs = fs
        self.win_n = int(win_s * fs)
        self.step_n = int(step_s * fs)
        self.norm_mean = None if norm_mean is None else np.asarray(norm_mean, float)
        self.norm_std = None if norm_std is None else np.asarray(norm_std, float)
        self._buf = np.zeros(0)
        self._buf_end_t = 0.0
        self._since_last = 0
        self.p_focus: float | None = None

    def reset(self) -> None:
        self._buf = np.zeros(0)
        self._since_last = 0
        self.p_focus = None

    def features_to_p(self, feats: np.ndarray) -> float:
        if self.norm_mean is not None:
            feats = (feats - self.norm_mean) / self.norm_std
        return float(self.model.p_focus(feats)[0])

    def push(self, t_first: float, x: np.ndarray) -> list[tuple[float, float]]:
        """回傳這次新產生的 (時間, p_focus)；時間是視窗結尾的時間。"""
        x = np.asarray(x, dtype=float)
        out: list[tuple[float, float]] = []
        pos = 0
        while pos < len(x):
            take = min(len(x) - pos, self.step_n - self._since_last)
            self._buf = np.concatenate([self._buf, x[pos:pos + take]])[-self.win_n:]
            pos += take
            self._since_last += take
            self._buf_end_t = t_first + pos / self.fs
            if self._since_last >= self.step_n:
                self._since_last = 0
                if len(self._buf) >= self.win_n:
                    p = self.features_to_p(window_features(self._buf, self.fs))
                    self.p_focus = p
                    out.append((self._buf_end_t, p))
        return out


assert N_FEATURES == 32
