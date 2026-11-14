from src.game.mechanics import HoldTimer, RhythmJudge, StateAccumulator


def test_accumulator_focus_and_decay():
    acc = StateAccumulator("focus", need_s=5.0, threshold=0.6, decay=0.5)
    for _ in range(6):
        acc.update(0.8, 0.5)
    assert abs(acc.acc_s - 3.0) < 1e-9 and not acc.done
    for _ in range(2):
        acc.update(0.3, 0.5)                          # 分心 1 秒：退 0.5 秒，不歸零
    assert abs(acc.acc_s - 2.5) < 1e-9
    for _ in range(5):
        acc.update(0.9, 0.5)
    assert acc.done and acc.progress == 1.0


def test_accumulator_relax():
    acc = StateAccumulator("relax", need_s=2.0, threshold=0.6)
    acc.update(0.5, 1.0)
    assert acc.acc_s == 0.0                           # 0.5 不算放鬆（要低於 0.4）
    acc.update(0.2, 1.0)
    acc.update(0.2, 1.0)
    assert acc.done


def test_hold_timer():
    h = HoldTimer(2.0)
    assert h.progress(1.0) == 0.5 and not h.done(1.9) and h.done(2.0)


def test_rhythm_judge():
    beats = [1.0, 1.5, 2.0, 2.5, 3.0]
    j = RhythmJudge(beats, window_s=0.15, offset_s=0.08)
    assert abs(j.hit(1.08 + 0.02) - 0.02) < 1e-9      # 扣掉延遲後晚 20 ms
    assert j.hit(1.58 + 0.20) is None                 # 晚太多，不算
    assert j.hit(2.08 - 0.10) is not None
    assert j.hit(2.08) is None                        # 同一拍不能打兩次
    j.hit(2.58)
    j.hit(3.08)
    assert j.hits == 4 and j.accuracy == 0.8 and j.passed(0.8) and j.extra_hits == 2
