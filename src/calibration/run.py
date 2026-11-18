"""開局校正（文字介面版）。之後遊戲做好畫面，可以改成在遊戲裡呼叫同一組計算。

    python -m src.calibration.run --name yyc --emg COM5 --eeg COM6
    python -m src.calibration.run --name test --sim            # 沒有硬體時測流程

流程：
    1. EMG：放鬆 5 秒 -> 最大力握拳 5 秒
    2. 眨眼：自然張眼 10 秒（盡量不眨）-> 聽提示用力眨 5 次
    3. EEG：閉眼放鬆 60 秒 -> 專注 60 秒 -> 睜眼放空 30 秒（--idle-seconds 0 可跳過）
只接了其中一個裝置時，只做那個裝置的部分。結果存到 data/profiles/<名字>.json。

「睜眼放空」不拿來訓練，只用來檢查：張著眼但沒有專注時，p_focus 是不是也一樣高。
如果是，專注題就等於只要睜眼就會過（結果存在校正檔的 eeg.state_check）。
"""
from __future__ import annotations

import argparse
import time

from ..processing.eeg_state import LinearModel
from ..tools.common import add_device_args, beep, build_sources, record
from .profile import Profile
from .routines import calibrate_blink, calibrate_eeg, calibrate_emg, check_eeg_states


def _show(title: str, result: dict, keys: list[str]) -> None:
    print(f"  {title}：" + "、".join(f"{k}={result[k]:.3g}" if isinstance(result[k], float) else f"{k}={result[k]}"
                                   for k in keys if result.get(k) is not None))
    for w in result.get("warnings", []):
        print(f"  !! {w}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--name", required=True, help="玩家代號（校正檔檔名）")
    ap.add_argument("--eeg-seconds", type=float, default=60.0, help="放鬆與專注各錄幾秒")
    ap.add_argument("--idle-seconds", type=float, default=30.0, help="睜眼放空錄幾秒（0 = 不錄）")
    ap.add_argument("--win-s", type=float, default=4.0, help="EEG 判定視窗長度（秒）。縮短可降低延遲，但準確度會下降，建議先用預設 4 秒，想要更快再試 1.5-2 秒")
    ap.add_argument("--step-s", type=float, default=0.5, help="EEG 判定視窗每次往前移動幾秒（愈小愈即時更新，但不影響單次判定的延遲）")
    ap.add_argument("--no-prompt", action="store_true", help="不等按 Enter（自動測試用）")
    args = ap.parse_args()
    emg, eeg = build_sources(args, synth_eeg=True)
    if emg is None and eeg is None:
        raise SystemExit("請指定 --emg、--eeg 或 --sim")

    def wait(msg: str) -> None:
        if args.no_prompt:
            print(msg)
        else:
            input(msg + "  （按 Enter 開始）")

    try:
        profile = Profile.load(args.name)
        print(f"找到既有的校正檔 {args.name}，只更新這次有做的部分")
    except FileNotFoundError:
        profile = Profile(name=args.name)

    if emg is not None:
        emg.start()
        time.sleep(2.0)
        print("\n== EMG 校正 ==")
        simulated = hasattr(emg, "clench")           # 模擬來源：由程式代替人握拳
        if simulated:
            emg.period_s = None
        wait("1/2 手臂放鬆，不要用力，維持 5 秒")
        rest = record(emg, 5.0, settle_s=0.5)
        beep()
        wait("2/2 用最大力氣握拳，維持 5 秒")
        if simulated:
            emg.clench(7.0)
        mvc = record(emg, 5.0, settle_s=0.5)
        beep()
        emg.stop()
        profile.emg = calibrate_emg(rest, mvc, emg.fs)
        _show("EMG", profile.emg, ["baseline", "mvc", "snr", "on_thr", "off_thr"])

    if eeg is not None:
        eeg.start()
        time.sleep(2.0)
        print("\n== 眨眼校正 ==")
        wait("1/2 眼睛自然張開看著螢幕，盡量不要眨眼，維持 10 秒")
        rest = record(eeg, 10.0, settle_s=0.5)
        beep()
        wait("2/2 接下來 10 秒內，請用力眨眼 5 次（每次間隔約 1.5 秒）")
        if args.sim and hasattr(eeg, "blink"):
            import threading
            for k in range(5):
                threading.Timer(1.5 + 1.5 * k, eeg.blink).start()
        blinks = record(eeg, 10.0, settle_s=0.5)
        beep()
        profile.blink = calibrate_blink(rest, blinks, 5, eeg.fs)
        _show("眨眼", profile.blink, ["threshold", "polarity", "typical_peak", "detected", "false_in_rest"])

        print("\n== EEG 校正 ==")
        try:
            population = LinearModel.load(args.model)
        except FileNotFoundError:
            population = None
            print(f"  [提醒] 找不到通用模型 {args.model}，只用這次的資料訓練個人模型")
        steps = 3 if args.idle_seconds > 0 else 2
        wait(f"1/{steps} 閉上眼睛放鬆 {args.eeg_seconds:.0f} 秒，聽到提示音再張開")
        if hasattr(eeg, "state"):
            eeg.state = "relax"
        relax = record(eeg, args.eeg_seconds, settle_s=1.0)
        beep()
        wait(f"2/{steps} 張開眼睛，專注盯著螢幕上的一個固定點 {args.eeg_seconds:.0f} 秒")
        if hasattr(eeg, "state"):
            eeg.state = "focus"
        focus = record(eeg, args.eeg_seconds, settle_s=1.0)
        beep()
        idle = None
        if args.idle_seconds > 0:
            wait(f"3/{steps} 眼睛張開看著螢幕，但不用專注，自然放空 {args.idle_seconds:.0f} 秒（可以眨眼、視線可以飄）")
            if hasattr(eeg, "state"):
                print("  （模擬訊號沒有「放空」狀態，這裡用專注代替，所以下面出現警告是預期的）")
            idle = record(eeg, args.idle_seconds, settle_s=1.0)
            beep()
        eeg.stop()
        profile.eeg = calibrate_eeg(relax, focus, population, eeg.fs, win_s=args.win_s, step_s=args.step_s)
        _show("EEG", profile.eeg, ["chosen", "population_acc", "personal_acc", "estimated_acc"])
        check = check_eeg_states({"relax": relax, "focus": focus, "idle": idle}, profile.eeg, eeg.fs)
        profile.eeg["state_check"] = check
        print("  各段被判成專注的比例：" + "、".join(
            f"{name} {check[name]['frac_focus']:.0%}" for name in ("relax", "focus", "idle") if name in check)
            + "（relax、focus 是校正資料本身，偏樂觀）")
        for w in check["warnings"]:
            print(f"  !! {w}")

    path = profile.save()
    print(f"\n校正完成，已存到 {path}")


if __name__ == "__main__":
    main()
