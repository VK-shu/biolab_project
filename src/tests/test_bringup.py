import numpy as np

from src.signals.sim import SimEegSource, SimEmgSource, synth_blink, synth_emg
from src.tools.bringup import FAIL, PASS, WARN, Capture, analyze_eeg, analyze_emg, capture

EMG_FS = 250.0
EEG_FS = 512.0


def levels(result):
    return {c["item"]: c["level"] for c in result["checks"]}


def emg_capture(seconds=10.0, **kw):
    rng = np.random.default_rng(0)
    n = int(seconds * EMG_FS)
    x = synth_emg(n, np.zeros(n), rng)
    return Capture("emg", EMG_FS, seconds, x, gaps=[0.02] * 50, **kw)


def eeg_capture(seconds=10.0, blinks=(), **kw):
    rng = np.random.default_rng(1)
    n = int(seconds * EEG_FS)
    t = np.arange(n) / EEG_FS
    x = rng.normal(0, 20, n) + 10 * np.sin(2 * np.pi * 10 * t)
    b = synth_blink(EEG_FS, 400.0)
    for tb in blinks:
        i = int(tb * EEG_FS)
        x[i:i + len(b)] += b
    meta = kw.pop("meta", [{"poor_signal": 0}] * 10 + [{"attention": 50, "meditation": 40}] * 2
                  + [{"attention": 55}, {"meditation": 45}])
    return Capture("eeg", EEG_FS, seconds, np.round(x), gaps=[0.03] * 50, meta=meta, **kw)


def test_clean_emg_passes():
    r = analyze_emg(emg_capture())
    assert r["level"] == PASS, r
    assert abs(r["stats"]["rate_ratio"] - 1.0) < 1e-6


def test_emg_problems_are_flagged():
    cap = emg_capture(dropped_bytes=2000)                 # 約 8% 的位元組丟掉
    cap.x = cap.x[: int(len(cap.x) * 0.8)]                 # 取樣率少了 20%
    cap.x[:50] = 1023                                      # 飽和
    cap.gaps = [0.02] * 20 + [0.8]                         # 中斷 0.8 秒
    lv = levels(analyze_emg(cap))
    assert lv["取樣率"] == FAIL and lv["掉包"] == FAIL and lv["飽和"] == FAIL and lv["資料中斷"] == FAIL


def test_flat_signal_fails():
    cap = emg_capture()
    cap.x = np.full_like(cap.x, 512)
    assert levels(analyze_emg(cap))["直線"] == FAIL


def test_clean_eeg_passes_and_counts_blinks():
    r = analyze_eeg(eeg_capture(blinks=[2.0, 5.0, 8.0]))
    assert r["level"] == PASS, r
    assert r["stats"]["blinks"] == 3


def test_eeg_headset_not_worn():
    r = analyze_eeg(eeg_capture(meta=[{"poor_signal": 200}] * 10))
    lv = levels(r)
    assert lv["訊號品質"] == FAIL and lv["內建專注 / 放鬆值"] == WARN


def test_capture_with_simulated_sources():
    caps = capture([SimEmgSource(), SimEegSource()], seconds=1.5)
    assert set(caps) == {"emg", "eeg"}
    for cap in caps.values():
        assert abs(len(cap.x) / cap.seconds / cap.fs - 1.0) < 0.1
        assert cap.gaps and max(cap.gaps) < 0.3


def test_strong_mains_on_emg_is_flagged():
    cap = emg_capture()
    t = np.arange(len(cap.x)) / EMG_FS
    cap.x = np.round(cap.x + 40 * np.sin(2 * np.pi * 60 * t))
    assert levels(analyze_emg(cap))["60 Hz 雜訊"] == WARN
