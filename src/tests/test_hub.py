import time

import numpy as np

from src.calibration.profile import Profile
from src.calibration.routines import calibrate_emg
from src.hub.hub import SignalHub
from src.processing.emg import ClenchDetector
from src.signals.sim import SimEegSource, SimEmgSource, synth_emg

FS = 250.0


def test_hub_end_to_end_with_simulated_sources(tmp_path):
    rng = np.random.default_rng(0)
    cal = calibrate_emg(synth_emg(1250, np.zeros(1250), rng), synth_emg(1250, np.ones(1250), rng), FS)
    profile = Profile(name="t", emg=cal)
    path = profile.save(tmp_path / "t.json")
    profile = Profile.load(path)

    emg = SimEmgSource(schedule=[(1.0, 0.5), (2.5, 0.5)])
    eeg = SimEegSource()
    hub = SignalHub(emg, eeg, profile).start()
    time.sleep(0.6)
    assert hub.state.emg_connected and hub.state.eeg_connected
    time.sleep(1.2)
    eeg.blink()
    time.sleep(2.0)
    events = hub.poll()
    hub.stop()

    ons = [e for e in events if e.type == "emg_on"]
    offs = [e for e in events if e.type == "emg_off"]
    assert len(ons) == 2 and len(offs) == 2
    for (start, _), e in zip(emg.schedule, ons):
        assert 0.0 < e.t - (emg.t_start + start) < 0.15
    assert all(abs(e.data["duration"] - 0.5) < 0.2 for e in offs)
    assert sum(e.type == "blink" for e in events) == 1
    assert {e.data["name"] for e in events if e.type == "device" and e.data["connected"]} == {"emg", "eeg"}
    assert [e.t for e in events] == sorted(e.t for e in events)


def test_general_and_rhythm_clench_use_calibration():
    cal = {"baseline": 50.0, "mvc": 200.0, "on_thr": 0.3, "off_thr": 0.2}
    hub = SignalHub(SimEmgSource(), None, Profile(name="t", emg=cal))
    # 一般關卡：用個人校正的基準、最大握力與門檻（靜息雜訊不會再被當成握拳）
    assert hub.emg_calibrated
    assert (hub.clench.baseline, hub.clench.mvc) == (50.0, 200.0)
    assert (hub.clench.on_thr, hub.clench.off_thr) == (0.3, 0.2)
    # 節拍關卡：同一組基準，放開門檻 = 握拳門檻
    assert hub.rhythm_calibrated
    assert (hub.clench_rhythm.baseline, hub.clench_rhythm.mvc) == (50.0, 200.0)
    assert (hub.clench_rhythm.on_thr, hub.clench_rhythm.off_thr) == (0.3, 0.3)


def test_rhythm_detector_falls_back_to_defaults_without_emg_calibration():
    hub = SignalHub(SimEmgSource(), None, Profile(name="t"))
    assert not hub.rhythm_calibrated
    assert (hub.clench_rhythm.baseline, hub.clench_rhythm.mvc) == (0.0, 100.0)
    assert (hub.clench_rhythm.on_thr, hub.clench_rhythm.off_thr) == (0.25, 0.25)
    # 校正值不合理（最大握力不大於放鬆基準）時也不使用
    bad = SignalHub(SimEmgSource(), None, Profile(name="t", emg={"baseline": 80.0, "mvc": 60.0}))
    assert not bad.rhythm_calibrated


def test_hub_sends_separate_rhythm_events_and_state():
    rng = np.random.default_rng(0)
    cal = calibrate_emg(synth_emg(1250, np.zeros(1250), rng), synth_emg(1250, np.ones(1250), rng), FS)
    emg = SimEmgSource(schedule=[(1.0, 0.5), (2.5, 0.5)])
    hub = SignalHub(emg, None, Profile(name="t", emg=cal)).start()
    seen_active = False
    t_end = time.time() + 3.5
    while time.time() < t_end:
        seen_active = seen_active or hub.state.rhythm_active
        time.sleep(0.01)
    events = hub.poll()
    hub.stop()

    assert seen_active
    rhythm_on = [e for e in events if e.type == "rhythm_on"]
    rhythm_off = [e for e in events if e.type == "rhythm_off"]
    assert len(rhythm_on) == 2 and len(rhythm_off) == 2
    assert len([e for e in events if e.type == "emg_on"]) == 2          # 一般握拳事件照常送出
    for (start, _), e in zip(emg.schedule, rhythm_on):
        assert 0.0 < e.t - (emg.t_start + start) < 0.15


def test_rhythm_detector_splits_two_taps_when_relaxation_is_partial():
    # 兩下握拳之間只放鬆到 0.4（高於校正的放開門檻 0.3，低於握拳門檻 0.5）
    env = np.concatenate([np.full(75, 80.0), np.full(75, 40.0), np.full(75, 80.0), np.zeros(75)])
    # 節拍專用：放開門檻 = 握拳門檻 -> 兩次都會被偵測
    rhythm = ClenchDetector(baseline=0.0, mvc=100.0, on_thr=0.5, off_thr=0.5)
    ons = [e for e in rhythm.process(0.0, env, FS) if e.type == "emg_on"]
    assert len(ons) == 2
    # 對照：一般的遲滯設定（放開門檻 0.3）會把兩下併成一次握拳
    hysteresis = ClenchDetector(baseline=0.0, mvc=100.0, on_thr=0.5, off_thr=0.3)
    assert len([e for e in hysteresis.process(0.0, env, FS) if e.type == "emg_on"]) == 1
