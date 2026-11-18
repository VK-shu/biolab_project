import numpy as np

from src.tools.blink_study import analyze_session, report_text
from src.signals.sim import synth_blink

FS = 512.0


def background(seconds, seed):
    rng = np.random.default_rng(seed)
    n = int(seconds * FS)
    t = np.arange(n) / FS
    return rng.normal(0, 12, n) + 8 * np.sin(2 * np.pi * 10 * t)


def add(x, times, amps):
    x = x.copy()
    for tb, a in zip(times, amps):
        b = synth_blink(FS, a)
        i = int(tb * FS) - int(np.argmax(np.abs(b)))
        x[i:i + len(b)] += b
    return x


def session(natural_amp=170.0, strong_amp=520.0, double_amp=420.0):
    rng = np.random.default_rng(3)
    nat_t = np.arange(3.0, 58.0, 4.0)                       # 每分鐘約 15 次自然眨眼
    natural = add(background(60, 1), nat_t, rng.uniform(0.8, 1.2, len(nat_t)) * natural_amp)
    prompts = [1.5 + 3 * i for i in range(10)]
    strong = add(background(32, 2), [p + 0.45 for p in prompts], [strong_amp] * 10)
    dbl_t = [t for p in prompts for t in (p + 0.4, p + 0.7)]
    double = add(background(32, 4), dbl_t, [double_amp] * 20)
    return {"natural": (natural, []), "strong": (strong, prompts), "double": (double, prompts)}


def test_recommends_threshold_between_natural_and_deliberate_blinks():
    res = analyze_session(session())
    rec = res["recommendation"]
    assert rec["command"] in ("single", "double")
    assert 220 < rec["threshold"] < 480                      # 高於自然眨眼、低於刻意眨眼
    assert rec["hit"] >= 0.9 and rec["false_per_min"] <= 1.0
    assert res["peaks"]["natural"]["median"] < res["peaks"]["strong"]["median"]
    text = report_text(res)
    assert "建議" in text and "閾值" in text


def test_falls_back_to_cycle_when_blinks_are_indistinguishable():
    res = analyze_session(session(natural_amp=450.0, strong_amp=450.0, double_amp=450.0))
    assert res["recommendation"]["command"] in ("double", "cycle")
    if res["recommendation"]["command"] == "double":           # 連眨仍可能和自然眨眼分得開，但單眨一定不行
        assert res["single"] is None or res["single"]["natural_blink_per_min"] > 1.0
