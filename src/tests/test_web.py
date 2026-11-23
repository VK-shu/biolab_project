import json
import threading
import time
import urllib.error
import urllib.request

import pytest

from src.hub.hub import SignalHub
from src.hub.web import Bridge, make_server
from src.signals.sim import SimEegSource, SimEmgSource


@pytest.fixture
def served():
    hub = SignalHub(SimEmgSource(), SimEegSource()).start()
    bridge = Bridge(hub).start()
    server = make_server(bridge, "127.0.0.1", 0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_address[1]}", hub
    server.shutdown()
    server.server_close()
    bridge.stop()
    hub.stop()


def get(url, timeout=5):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return r.status, r.headers.get("Content-Type"), r.read()


def post(base, body):
    req = urllib.request.Request(base + "/cmd", data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def test_pages_and_info(served):
    base, _ = served
    status, ctype, body = get(base + "/")
    assert status == 200 and "text/html" in ctype and b"<html" in body
    status, ctype, _ = get(base + "/js/main.js")
    assert status == 200 and "javascript" in ctype          # 模組一定要是 JavaScript 的類型，瀏覽器才肯載入
    info = json.loads(get(base + "/info")[2])
    assert info["emg"] and info["eeg"] and info["sim_emg"] and info["sim_eeg"]
    assert info["latency_offset_s"] is None


def test_rhythm_chart_and_track_are_served(served):
    base, _ = served
    status, ctype, body = get(base + "/rhythm/beats.json")
    chart = json.loads(body)
    assert status == 200 and "json" in ctype
    assert chart["cues"] and chart["pass_accuracy"]
    status, ctype, chunk = get(base + "/rhythm/track")
    assert status == 200 and "audio" in ctype and len(chunk) > 1000


def test_game_page_is_separate_from_signal_lab(served):
    base, _ = served
    status, _, body = get(base + "/")
    assert status == 200 and "異變之家".encode() in body
    status, _, lab = get(base + "/lab.html")
    assert status == 200 and b"js/main.js" in lab


def test_in_game_calibration_records_emg(served):
    base, _ = served
    status, result = post(base, {"cmd": "cal_begin", "name": "webtest"})
    assert status == 200 and result["ok"]
    status, result = post(base, {"cmd": "cal_record", "part": "emg_rest", "seconds": 1.2})
    assert status == 200 and result["n"] > 200


def test_assets_come_from_project_assets_folder(served):
    base, _ = served
    status, _, body = get(base + "/assets/LICENSES.md")
    assert status == 200 and len(body) > 0
    with pytest.raises(urllib.error.HTTPError):
        get(base + "/assets/../pyproject.toml")              # 不能跳出 assets/


def test_event_stream_and_sim_commands(served):
    base, hub = served
    time.sleep(0.8)                                          # 等濾波器穩定
    messages = []
    done = threading.Event()

    def reader():
        with urllib.request.urlopen(base + "/events", timeout=10) as r:
            for line in r:
                if line.startswith(b"data: "):
                    messages.append(json.loads(line[6:]))
                    if messages[-1].get("type") == "emg_off":
                        break
        done.set()

    threading.Thread(target=reader, daemon=True).start()
    time.sleep(0.5)
    t_cmd = hub.state.t
    assert post(base, {"cmd": "clench_on"}) == (200, {"ok": True})
    time.sleep(0.6)
    assert post(base, {"cmd": "clench_off"}) == (200, {"ok": True})
    assert done.wait(5.0)

    states = [m for m in messages if m["kind"] == "state"]
    events = [m for m in messages if m["kind"] == "event"]
    assert len(states) > 10 and all("now" in m for m in messages)
    on = next(m for m in events if m["type"] == "emg_on")
    off = next(m for m in events if m["type"] == "emg_off")
    assert 0.0 <= on["t"] - t_cmd < 0.3                      # 握拳事件的時間接近下指令的時間
    assert on["now"] >= on["t"]                              # 送出時間不會早於事件時間
    assert 0.4 < off["data"]["duration"] < 0.9
    assert any(m["emg_active"] for m in states)


def test_bad_commands_are_rejected(served):
    base, _ = served
    assert post(base, {"cmd": "nope"})[0] == 400
    assert post(base, {"cmd": "eeg", "state": "sleepy"})[0] == 400
    assert post(base, {"cmd": "save_latency", "offset_s": 5})[0] == 400


def test_save_latency_updates_profile(served):
    base, hub = served
    status, body = post(base, {"cmd": "save_latency", "offset_s": 0.09, "jitter_s": 0.02, "n": 10})
    assert status == 200 and body["saved"] is None           # 沒指定校正檔：只記在記憶體，不寫檔
    assert hub.profile.latency["offset_s"] == 0.09
    assert json.loads(get(base + "/info")[2])["latency_offset_s"] == 0.09


def test_other_sites_cannot_send_commands(served):
    base, hub = served
    req = urllib.request.Request(base + "/cmd", data=b'{"cmd": "save_latency", "offset_s": 0.3}', method="POST",
                                 headers={"Content-Type": "application/json", "Origin": "http://evil.example"})
    with pytest.raises(urllib.error.HTTPError) as err:
        urllib.request.urlopen(req, timeout=5)
    assert err.value.code == 403
    assert "offset_s" not in hub.profile.latency
    own = urllib.request.Request(base + "/cmd", data=b'{"cmd": "blink"}', method="POST",
                                 headers={"Content-Type": "application/json", "Origin": base})
    assert urllib.request.urlopen(own, timeout=5).status == 200      # 遊戲網頁自己送的照常接受


def test_json_never_contains_nan():
    import numpy as np

    from src.hub.web import to_json
    text = to_json({"a": float("nan"), "b": np.float64("inf"), "c": np.float32(0.5), "d": np.bool_(True),
                    "e": [1, float("-inf")], "f": {"g": None}})
    assert json.loads(text) == {"a": None, "b": None, "c": 0.5, "d": True, "e": [1, None], "f": {"g": None}}
    assert "NaN" not in text and "Infinity" not in text


def test_sim_profile_separates_states():
    from src.calibration.sim_profile import make_sim_profile
    from src.config import DEFAULT_EEG_MODEL
    from src.processing.eeg_state import LinearModel

    profile = make_sim_profile(LinearModel.load(DEFAULT_EEG_MODEL))
    assert profile.emg["mvc"] > 5 * profile.emg["baseline"]            # 握拳和放鬆分得開
    assert profile.blink["threshold"] > 0
    assert profile.eeg.get("model") or profile.eeg.get("norm_mean")    # 有個人模型或個人標準化
    only_emg = make_sim_profile(None, eeg=False)
    assert only_emg.emg and not only_emg.eeg
