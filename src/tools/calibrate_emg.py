"""只校正 EMG：量出力門檻，並檢查放鬆時的抖動會不會被當成握拳。

    python -m src.tools.calibrate_emg --emg COM9 --name p01
    python -m src.tools.calibrate_emg --name sim --sim          # 沒有硬體時測流程

流程約 20 秒：放鬆 → 最大力握拳 → 再放鬆一次（這段專門數誤判）。
短於 0.4 秒（監看畫面上大約 1 到 2 行）的越線當成抖動，不算一次發力。
結果寫進 data/profiles/<名字>.json，之後監看加 --profile 名字 就會用這組門檻。
"""
from __future__ import annotations

import argparse
import time

from ..calibration.profile import Profile
from ..calibration.routines import EMG_MIN_HOLD_S, calibrate_emg, check_emg_rest
from .common import add_device_args, beep, build_sources, record


def _report(cal: dict, check: dict) -> None:
    print(f"  放鬆包絡線 {cal['baseline']:.1f}，最大握力 {cal['mvc']:.1f}，信噪比 {cal['snr']:.1f}")
    print(f"  用力門檻：握力比例 {cal['on_thr']:.2f}（包絡線 {check['on_envelope']:.1f}）")
    print(f"  放開門檻：握力比例 {cal['off_thr']:.2f}（包絡線 {check['off_envelope']:.1f}）")
    print(f"  未用力的 {check['seconds']:.0f} 秒：中位數 {check['level_median']:.2f}、"
          f"95 百分位 {check['level_p95']:.2f}、最高 {check['level_max']:.2f}")
    print(f"  越線 {check['crossings']} 次，其中 {check['jitter']} 次短於 {check['min_hold_s']:.1f} 秒"
          f"（抖動，不計入），{check['false_grips']} 次達到 {check['min_hold_s']:.1f} 秒（誤判）")
    if check["false_grips"] == 0 and check["jitter"] == 0:
        print("  放鬆時沒有碰到用力門檻。")
    elif check["false_grips"] == 0:
        print("  放鬆時只有短抖動。遊戲裡忽略短於 "
              f"{check['min_hold_s']:.1f} 秒的用力，就不會把這些算成一次發力。")
    else:
        print("  !! 放鬆時有會被算成握拳的誤判。請確認電極貼牢，再校正一次。")
    for w in cal.get("warnings", []):
        print(f"  !! {w}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--name", required=True, help="玩家代號（校正檔檔名，不要用姓名或學號）")
    ap.add_argument("--rest-seconds", type=float, default=6.0, help="量放鬆基準的秒數")
    ap.add_argument("--grip-seconds", type=float, default=5.0, help="量最大握力的秒數")
    ap.add_argument("--check-seconds", type=float, default=8.0, help="檢查放鬆抖動的秒數")
    ap.add_argument("--no-prompt", action="store_true", help="不等按 Enter（自動測試用）")
    args = ap.parse_args()
    emg, _eeg = build_sources(args)
    if emg is None:
        raise SystemExit("請指定 --emg COM9，或沒有硬體時加 --sim")

    def wait(msg: str) -> None:
        if args.no_prompt:
            print(msg)
        else:
            input(msg + "  （按 Enter 開始）")

    simulated = hasattr(emg, "clench")
    if simulated:
        emg.period_s = None
    emg.start()
    try:
        time.sleep(2.0)
        print("\n== EMG 校正 ==")
        wait(f"1/3 手臂放鬆，不要用力，維持 {args.rest_seconds:.0f} 秒")
        rest = record(emg, args.rest_seconds, settle_s=0.5)
        beep()
        wait(f"2/3 用最大力氣握拳，維持 {args.grip_seconds:.0f} 秒")
        if simulated:
            emg.clench(args.grip_seconds + 2.0)
        grip = record(emg, args.grip_seconds, settle_s=0.5)
        beep()
        if simulated and hasattr(emg, "release"):
            emg.release()
        wait(f"3/3 再次放鬆，不要用力，維持 {args.check_seconds:.0f} 秒。這段用來檢查抖動")
        check_raw = record(emg, args.check_seconds, settle_s=0.5)
        beep()
    finally:
        emg.stop()

    cal = calibrate_emg(rest, grip, emg.fs)
    check = check_emg_rest(check_raw, cal, emg.fs, EMG_MIN_HOLD_S)
    _report(cal, check)

    try:
        profile = Profile.load(args.name)
        print(f"\n找到既有的校正檔 {args.name}，只更新 EMG")
    except FileNotFoundError:
        profile = Profile(name=args.name)
    profile.emg = {**cal, "min_hold_s": EMG_MIN_HOLD_S, "rest_check": check}
    path = profile.save()
    print(f"已存到 {path}")
    print(f"接下來可以跑：python -m src.tools.monitor --emg {args.emg or 'COM9'} --profile {args.name}")


if __name__ == "__main__":
    main()
