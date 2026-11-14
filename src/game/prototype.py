"""三種題目的文字版原型（沒有畫面、沒有故事），用來確認訊號到判定的整條流程。

    python -m src.game.prototype --sim                           # 沒有硬體：程式會自己「握拳」「專注」
    python -m src.game.prototype --emg COM5 --eeg COM6 --profile yyc

遊戲本體是網頁版（web/，用 python -m src.hub.web 啟動）。這支留著在終端機快速確認訊號有沒有通。

題目：
    1. 握拳維持 2 秒（EMG）
    2. 專注累積 5 秒（EEG，進度只會慢慢倒退，不會歸零）
    3. 跟著節拍握拳 8 下，命中率 80% 以上過關（EMG）
只接一種裝置時，只跑那種裝置的題目。之後做遊戲畫面時，可以照這裡的寫法使用 SignalHub 與 mechanics。
"""
from __future__ import annotations

import argparse
import threading
import time

from ..signals.clock import now
from ..tools.common import add_device_args, build_hub
from ..tools.monitor import bar
from .mechanics import HoldTimer, RhythmJudge, StateAccumulator


def challenge_hold(hub, need_s: float = 2.0, timeout_s: float = 20.0) -> bool:
    print(f"\n[題目 1] 握緊拳頭並維持 {need_s:g} 秒")
    timer = HoldTimer(need_s)
    t_end = now() + timeout_s
    while now() < t_end:
        hub.poll()
        hold = hub.state.emg_hold_s
        print(f"  握力 {bar(hub.state.emg_level)}  進度 {bar(timer.progress(hold))}", end="\r")
        if timer.done(hold):
            print("\n  通過")
            return True
        time.sleep(0.05)
    print("\n  超過時間")
    return False


def challenge_state(hub, target: str = "focus", need_s: float = 5.0, timeout_s: float = 60.0) -> bool:
    name = "專注" if target == "focus" else "放鬆"
    print(f"\n[題目 2] 保持{name}，累積 {need_s:g} 秒")
    acc = StateAccumulator(target, need_s=need_s, threshold=0.6)
    t_end = now() + timeout_s
    last_t = None
    while now() < t_end:
        for ev in hub.poll():
            if ev.type == "eeg_state":
                dt = 0.5 if last_t is None else ev.t - last_t
                last_t = ev.t
                acc.update(ev.data["p_focus"], dt)
        p = hub.state.p_focus
        print(f"  p_focus {'--' if p is None else f'{p:.2f}'}  進度 {bar(acc.progress)}", end="\r")
        if acc.done:
            print("\n  通過")
            return True
        time.sleep(0.05)
    print("\n  超過時間")
    return False


def challenge_rhythm(hub, n_beats: int = 8, interval_s: float = 1.0, on_beat=None) -> bool:
    print(f"\n[題目 3] 跟著節拍握拳 {n_beats} 下（每 {interval_s:g} 秒一拍，看到「咚」就握）")
    offset = hub.profile.latency.get("offset_s", 0.0)
    t0 = now() + 2.0
    beats = [t0 + i * interval_s for i in range(n_beats)]
    judge = RhythmJudge(beats, window_s=0.15, offset_s=offset)
    shown = 0
    while now() < beats[-1] + 0.6:
        if shown < n_beats and now() >= beats[shown]:
            print(f"  咚 {shown + 1}")
            if on_beat:
                on_beat()
            shown += 1
        for ev in hub.poll():
            if ev.type == "emg_on":
                err = judge.hit(ev.t)
                print("    握拳：" + ("沒對到拍子" if err is None else f"誤差 {err * 1000:+.0f} 毫秒"))
        time.sleep(0.005)
    print(f"  命中 {judge.hits}/{n_beats}（{judge.accuracy:.0%}），多餘握拳 {judge.extra_hits} 次 -> "
          + ("通過" if judge.passed(0.8) else "未通過"))
    return judge.passed(0.8)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    args = ap.parse_args()
    # 模擬時用可控制的合成腦波，並關掉自動握拳，由下面的程式在對的時間觸發
    hub = build_hub(args, synth_eeg=True).start()
    emg, eeg = hub.emg_source, hub.eeg_source
    simulated = args.sim and hasattr(emg, "clench")
    if simulated:
        emg.period_s = None
    time.sleep(2.0)
    results = {}
    try:
        if emg is not None:
            if simulated:
                threading.Timer(1.0, emg.clench, args=(2.6,)).start()
            results["握拳維持"] = challenge_hold(hub)
        if eeg is not None and hub.eeg_state is not None:
            if args.sim and hasattr(eeg, "state"):
                eeg.state = "relax"
                threading.Timer(4.0, lambda: setattr(eeg, "state", "focus")).start()
            results["專注累積"] = challenge_state(hub, "focus")
        if emg is not None:
            results["節拍"] = challenge_rhythm(hub, on_beat=(lambda: emg.clench(0.15)) if simulated else None)
    except KeyboardInterrupt:
        pass
    finally:
        hub.stop()
    print("\n結果：" + "、".join(f"{k} {'通過' if v else '未通過'}" for k, v in results.items()))


if __name__ == "__main__":
    main()
