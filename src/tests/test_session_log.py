import time

import pytest

from src.calibration.sim_profile import make_sim_profile
from src.config import DEFAULT_EEG_MODEL
from src.hub.hub import SignalHub
from src.hub.session_log import SessionLog, read_log
from src.hub.web import Bridge
from src.processing.eeg_state import LinearModel
from src.signals.sim import SimEegSource, SimEmgSource
from src.tools.log_summary import attempts, summarize


@pytest.fixture
def bridge(tmp_path):
    model = LinearModel.load(DEFAULT_EEG_MODEL)
    hub = SignalHub(SimEmgSource(), SimEegSource(), make_sim_profile(model), model).start()
    log = SessionLog(tmp_path / "s.jsonl")
    b = Bridge(hub, log=log).start()
    yield b
    b.stop()
    hub.stop()
    log.close()


def test_log_records_events_states_and_game(bridge):
    time.sleep(0.8)                                   # 等濾波器穩定
    assert bridge.command({"cmd": "log", "what": "start", "id": "hold", "config": {"needS": 2}})["logged"]
    bridge.command({"cmd": "clench", "duration": 0.4})
    bridge.command({"cmd": "double_blink"})
    time.sleep(1.5)
    bridge.command({"cmd": "log", "what": "end", "id": "hold", "passed": True, "metrics": {"longestS": 0.4}})
    time.sleep(0.2)
    bridge.log.close()

    rows = read_log(bridge.log.path)
    kinds = {r["kind"] for r in rows}
    assert {"event", "state", "game", "cmd"} <= kinds
    types = [r["type"] for r in rows if r["kind"] == "event"]
    assert "emg_on" in types and "emg_off" in types and "double_blink" in types
    states = [r for r in rows if r["kind"] == "state"]
    gaps = [b["t"] - a["t"] for a, b in zip(states, states[1:])]
    assert len(states) > 10 and min(gaps) >= 0.09            # 狀態有節流（每 0.1 秒一筆）

    att = attempts(rows)
    assert len(att) == 1 and att[0]["result"] == "通過"
    text, att = summarize(rows, "s.jsonl")
    assert att[0]["emg_on"] >= 1 and att[0]["double_blinks"] == 1
    assert "hold：玩 1 次，完成 1 次，通過 1 次" in text


def test_bad_log_commands(bridge):
    with pytest.raises(ValueError):
        bridge.command({"cmd": "log", "what": "delete_everything"})
    with pytest.raises(ValueError):
        bridge.command({"cmd": "log", "what": "note", "blob": "x" * 30000})


def test_info_reports_calibration(bridge):
    info = bridge.info()
    assert info["blink_calibrated"] is True
    assert 0.5 <= info["eeg_acc"] <= 1.0
    assert info["log"] == "s.jsonl"


def test_unfinished_attempts_are_reported():
    rows = [{"kind": "game", "what": "start", "id": "relax", "t": 1.0},
            {"kind": "game", "what": "start", "id": "focus", "t": 5.0},
            {"kind": "game", "what": "abort", "id": "focus", "t": 7.0},
            {"kind": "game", "what": "start", "id": "rhythm", "t": 9.0},
            {"kind": "state", "t": 12.0}]
    att = attempts(rows)
    assert [a["result"] for a in att] == ["中途離開", "中途離開", "沒有結束"]
