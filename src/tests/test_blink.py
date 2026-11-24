import numpy as np

from src.calibration.routines import calibrate_blink
from src.processing.blink import BlinkDetector
from src.signals.sim import synth_blink

FS = 512.0


def background(seconds, seed=0):
    rng = np.random.default_rng(seed)
    n = int(seconds * FS)
    t = np.arange(n) / FS
    drift = np.cumsum(rng.normal(0, 0.6, n))
    drift -= np.linspace(drift[0], drift[-1], n)
    return rng.normal(0, 12, n) + drift + 8 * np.sin(2 * np.pi * 10 * t)


def add_blinks(x, times, amp=400.0):
    x = x.copy()
    b = synth_blink(FS, amp)
    for tb in times:                                  # tb 是眨眼主峰的時間
        i = int(tb * FS) - int(np.argmax(b))
        x[i:i + len(b)] += b
    return x


def run(det, x, chunk=13):
    events = []
    for k in range(0, len(x), chunk):
        events += det.process(k / FS, x[k:k + chunk])
    return events


def test_detects_blinks_and_double_blink():
    times = [5.0, 9.0, 13.0, 13.35, 20.0]            # 13.0 與 13.35 是一組連眨
    x = add_blinks(background(25), times)
    events = run(BlinkDetector(FS), x)
    blinks = [e for e in events if e.type == "blink"]
    doubles = [e for e in events if e.type == "double_blink"]
    assert len(blinks) == len(times)
    for tb, e in zip(times, blinks):
        assert abs(e.t - tb) < 0.08
    assert len(doubles) == 1 and abs(doubles[0].t - 13.35) < 0.08


def test_calibrated_polarity_gives_same_result():
    times = [5.0, 9.0, 13.0, 13.35, 20.0]
    x = add_blinks(background(25), times)
    for sign in (1, -1):
        events = run(BlinkDetector(FS, threshold=150.0, polarity=sign), sign * x)
        assert sum(e.type == "blink" for e in events) == 5
        assert sum(e.type == "double_blink" for e in events) == 1


def test_no_blink_in_clean_background():
    events = run(BlinkDetector(FS), background(60, seed=3))
    assert [e for e in events if e.type == "blink"] == []


def test_calibrate_blink():
    rest = background(10, seed=1)
    rec = add_blinks(background(10, seed=2), [1.5, 3.0, 4.5, 6.0, 7.5], amp=350.0)
    cal = calibrate_blink(rest, rec, 5, FS)
    assert cal["detected"] == 5 and cal["false_in_rest"] == 0 and not cal["warnings"]
    inverted = calibrate_blink(-rest, -rec, 5, FS)       # 訊號方向相反時，校正要能自動跟著反過來
    assert inverted["polarity"] == -cal["polarity"] and inverted["detected"] == 5
    weak = add_blinks(background(10, seed=4), [2.0, 5.0], amp=350.0)
    assert calibrate_blink(rest, weak, 5, FS)["warnings"]

def test_calibrate_blink_soft_standalone_and_in_hub():
    from src.calibration.profile import Profile
    from src.calibration.routines import calibrate_blink_soft
    from src.hub.hub import SignalHub
    from src.signals.sim import SimEegSource

    soft = add_blinks(background(12, seed=5), [2.0, 4.0, 6.0, 8.0, 10.0], amp=120.0)    # 輕輕眨：振幅小
    cal = calibrate_blink_soft(soft, 5, FS)                                  # 不需要先做用力眨眼
    assert cal["soft_detected"] == 5 and not cal["soft_warnings"]
    inverted = calibrate_blink_soft(-soft, 5, FS)
    assert inverted["soft_polarity"] == -cal["soft_polarity"] and inverted["soft_detected"] == 5
    capped = calibrate_blink_soft(soft, 5, FS, hard_threshold=100.0)         # 不會超過用力門檻的 65%
    assert capped["soft_threshold"] <= 65.0

    # 只有自然眨眼的校正檔：hub 用它當一般眨眼門檻
    prof = Profile(blink={**cal})
    hub = SignalHub(eeg_source=SimEegSource(), profile=prof)
    assert hub.blink.fixed_threshold == cal["soft_threshold"]
    events = run(hub.blink, add_blinks(background(15, seed=6), [3.0, 6.0, 9.0], amp=120.0))
    assert sum(e.type == "blink" for e in events) == 3

    # 同時有用力眨眼校正：一般眨眼用自然眨眼門檻，且不超過用力門檻；沒做自然校正則用預設比例
    both = Profile(blink={"threshold": 1000.0, "polarity": cal["soft_polarity"], "sigma": 9.0, "soft_threshold": 120.0})
    assert SignalHub(eeg_source=SimEegSource(), profile=both).blink.fixed_threshold == 120.0
    default = Profile(blink={"threshold": 1000.0, "polarity": cal["soft_polarity"], "sigma": 9.0})
    assert SignalHub(eeg_source=SimEegSource(), profile=default).blink.fixed_threshold == 100.0
