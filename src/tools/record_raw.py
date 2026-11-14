"""錄一段原始訊號存成檔案（實驗紀錄、之後離線分析用）。

    python -m src.tools.record_raw --emg COM5 --seconds 30 --tag rest
    python -m src.tools.record_raw --eeg COM6 --seconds 20 --tag blink_test

輸出到 data/raw/emg/ 或 data/raw/eeg/，檔名含時間與 tag，一行一個數值。
"""
from __future__ import annotations

import argparse
import time

import numpy as np

from ..config import DATA_DIR
from .common import add_device_args, build_sources, record


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--seconds", type=float, default=20.0)
    ap.add_argument("--tag", default="rec")
    args = ap.parse_args()
    emg, eeg = build_sources(args)
    for src in (emg, eeg):
        if src is None:
            continue
        src.start()
        print(f"[{src.name}] 等待連線 ...")
        time.sleep(2.0)
        print(f"[{src.name}] 開始錄 {args.seconds:.0f} 秒")
        x = record(src, args.seconds)
        src.stop()
        out = DATA_DIR / "raw" / src.name / f"{time.strftime('%Y%m%d_%H%M%S')}_{args.tag}.txt"
        out.parent.mkdir(parents=True, exist_ok=True)
        np.savetxt(out, x, fmt="%d")
        print(f"[{src.name}] 存到 {out}（{len(x)} 點，實際取樣率約 {len(x) / args.seconds:.1f} Hz）")


if __name__ == "__main__":
    main()
