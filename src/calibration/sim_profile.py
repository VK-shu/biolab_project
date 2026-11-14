"""模擬訊號專用的校正檔：直接用合成資料離線計算，不用等錄音，也不存檔。

只給 --sim 用。真實訊號一定要跑 python -m src.calibration.run。
"""
from __future__ import annotations

import numpy as np

from ..config import EEG_FS, EMG_FS
from ..processing.eeg_state import LinearModel
from ..signals.sim import SimEegSource, synth_emg
from .profile import Profile
from .routines import calibrate_blink, calibrate_emg, calibrate_eeg


def make_sim_profile(population_model: LinearModel | None, emg: bool = True, eeg: bool = True,
                     eeg_seconds: float = 30.0) -> Profile:
    profile = Profile(name="_sim")
    if emg:
        rng = np.random.default_rng(0)
        n = int(5 * EMG_FS)
        profile.emg = calibrate_emg(synth_emg(n, np.zeros(n), rng), synth_emg(n, np.ones(n), rng), EMG_FS)
    if eeg:
        src = SimEegSource(seed=7)                 # 不 start()，只借用它產生波形的函式
        pos = 0

        def take(seconds: float, state: str, blink: bool = False) -> np.ndarray:
            nonlocal pos
            src.state = state
            if blink:
                src.blink()
            n = int(seconds * EEG_FS)
            x = src._chunk(n, pos / EEG_FS)
            pos += n
            return x

        rest = take(10.0, "focus")
        blinks = np.concatenate([take(1.5, "focus", blink=True) for _ in range(5)] + [take(1.0, "focus")])
        profile.blink = calibrate_blink(rest, blinks, 5, EEG_FS)
        relax = take(eeg_seconds, "relax")
        focus = take(eeg_seconds, "focus")
        profile.eeg = calibrate_eeg(relax, focus, population_model, EEG_FS)
    return profile
