"""EEG 資料蒐集：照實驗三的流程錄放鬆 / 專注，存成和課程資料集相同的格式。

    python -m src.tools.record_eeg --eeg COM6 --subject p01 --rounds 10

每一輪：放鬆（閉眼 20 秒）-> 專注（盯著螢幕上的固定點 20 秒）。
閉眼的那一段結束時會發出提示音。檔案存到 data/raw/eeg/<受試者>/<受試者>_<類別>_<輪次>.txt，
類別 1 = 放鬆、2 = 專注，之後 train_eeg 可以直接把這個資料夾加進訓練。
受試者請用代號，不要用姓名或學號。錄之前先確認受試者已簽同意書。
"""
from __future__ import annotations

import argparse
import time

import numpy as np

from ..config import DATA_DIR
from .common import add_device_args, beep, build_sources, record

TASKS = [(1, "放鬆", "請閉上眼睛放鬆，聽到提示音再張開"),
         (2, "專注", "請張開眼睛，盯著螢幕上的這個點：  ●  ，盡量不要眨眼或移動")]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--subject", required=True, help="受試者代號，例如 p01")
    ap.add_argument("--rounds", type=int, default=10)
    ap.add_argument("--start-round", type=int, default=1, help="從第幾輪開始（中斷後續錄用）")
    ap.add_argument("--seconds", type=float, default=20.0)
    args = ap.parse_args()
    _, eeg = build_sources(args)
    if eeg is None:
        raise SystemExit("請指定 --eeg（或 --sim 測試流程）")
    out_dir = DATA_DIR / "raw" / "eeg" / args.subject
    out_dir.mkdir(parents=True, exist_ok=True)
    eeg.start()
    print("等待 BrainLink 連線 ...")
    time.sleep(2.0)
    try:
        for rnd in range(args.start_round, args.rounds + 1):
            for code, name, hint in TASKS:
                input(f"\n第 {rnd}/{args.rounds} 輪【{name}】{hint}\n準備好後按 Enter 開始 ...")
                time.sleep(1.0)
                x = record(eeg, args.seconds)
                beep()
                path = out_dir / f"{args.subject}_{code}_{rnd}.txt"
                np.savetxt(path, x, fmt="%d")
                flat = np.ptp(x) == 0
                clipped = np.mean((x >= 2047) | (x <= -2048))
                note = "  !! 訊號是一條直線，頭環可能沒戴好，請重錄" if flat else (
                    f"  !! {clipped:.0%} 的點飽和，請調整頭環後重錄" if clipped > 0.05 else "")
                print(f"已存 {path.name}（{len(x)} 點）{note}")
    except KeyboardInterrupt:
        print("\n已中斷，可用 --start-round 接續")
    finally:
        eeg.stop()


if __name__ == "__main__":
    main()
