import numpy as np

from src.calibration.routines import calibrate_emg, estimate_latency_offset
from src.processing.emg import ClenchDetector, EmgEnvelope
from src.signals.sim import synth_emg

FS = 250.0


def make(active, seed=0):
    return synth_emg(len(active), active, np.random.default_rng(seed), FS)


def test_calibration_and_detection():
    rest = make(np.zeros(int(5 * FS)), 1)
    mvc = make(np.ones(int(5 * FS)), 2)
    cal = calibrate_emg(rest, mvc, FS)
    assert cal["snr"] > 10 and not cal["warnings"]
    assert 0.2 <= cal["on_thr"] <= 0.5 and cal["off_thr"] < cal["on_thr"]

    # 20 秒：在 3.0、8.0、12.0 秒各握一次（0.5、2.0、0.3 秒），力道 70%
    n = int(20 * FS)
    t = np.arange(n) / FS
    active = np.zeros(n)
    truth = [(3.0, 0.5), (8.0, 2.0), (12.0, 0.3)]
    for start, dur in truth:
        active[(t >= start) & (t < start + dur)] = 0.7
    x = make(active, 3)
    env = EmgEnvelope(FS)
    det = ClenchDetector(cal["baseline"], cal["mvc"], cal["on_thr"], cal["off_thr"])
    events = []
    for k in range(0, n, 7):                          # 一小批一小批餵，模擬即時
        chunk = x[k:k + 7]
        events += det.process(100.0 + k / FS, env.process(chunk), FS)
    ons = [e for e in events if e.type == "emg_on"]
    offs = [e for e in events if e.type == "emg_off"]
    assert len(ons) == 3 and len(offs) == 3
    for (start, dur), on, off in zip(truth, ons, offs):
        delay = on.t - (100.0 + start)
        assert 0.0 < delay < 0.12, delay              # 開始的偵測延遲小於 120 ms
        assert abs(off.data["duration"] - dur) < 0.2


def test_no_false_trigger_at_rest():
    cal = calibrate_emg(make(np.zeros(1250), 1), make(np.ones(1250), 2), FS)
    x = make(np.zeros(int(60 * FS)), 9)
    det = ClenchDetector(cal["baseline"], cal["mvc"], cal["on_thr"], cal["off_thr"])
    assert det.process(0.0, EmgEnvelope(FS).process(x), FS) == []


def test_calibration_warns_when_no_difference():
    rest = make(np.zeros(1250), 1)
    cal = calibrate_emg(rest, make(np.zeros(1250), 2), FS)
    assert cal["warnings"]


def test_latency_offset():
    beats = [i * 0.5 for i in range(10)]
    onsets = [b + 0.08 + 0.01 * ((i % 3) - 1) for i, b in enumerate(beats)]
    r = estimate_latency_offset(beats, onsets)
    assert abs(r["offset_s"] - 0.08) < 0.011 and r["n"] == 10
