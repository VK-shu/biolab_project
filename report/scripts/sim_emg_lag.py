"""模擬：握拳事件的時間戳記（越過門檻的時間）比實際出力晚多少毫秒。報告 3.5 與 3.7 節的延遲用。

    uv run python report/scripts/sim_emg_lag.py
偵測完成的時間還要再加 min_on_s（20 毫秒）。
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import numpy as np
from src.calibration.routines import calibrate_emg
from src.processing.emg import ClenchDetector, EmgEnvelope
from src.signals.sim import synth_emg

rng = np.random.default_rng(1)
cal = calibrate_emg(synth_emg(1250, np.zeros(1250), rng), synth_emg(1250, np.ones(1250), rng))
for on, off in ((0.20, 0.12), (0.25, 0.15), (0.50, 0.30)):
    for strength in (0.7, 1.0, 1.5):
        lags = []
        for _ in range(500):
            a = np.zeros(750)
            a[500:625] = strength            # 2.0 秒開始握 0.5 秒
            det = ClenchDetector(cal["baseline"], cal["mvc"], on, off)
            ev = det.process(0.0, EmgEnvelope().process(synth_emg(750, a, rng)))
            t = [e.t for e in ev if e.type == "emg_on" and e.t >= 1.9]
            if t:
                lags.append((t[0] - 2.0) * 1000)
        print(f"on {on:.2f}  strength {strength:.1f}  mean {np.mean(lags):5.1f} ms  n {len(lags)}")
