import time

import numpy as np

from src.calibration.profile import Profile
from src.calibration.routines import calibrate_emg
from src.hub.hub import SignalHub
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
