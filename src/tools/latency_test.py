"""量測藍牙來回延遲。

Arduino 先燒 firmware/bt_latency_test（收到一個位元組就原樣送回）。
電腦送出一個位元組並計時，收到回音的時間就是「來回」延遲，單程大約是一半。

    python -m src.tools.latency_test --port COM5 --n 200

結果會印出並存到 data/raw/latency/。這個數字只包含藍牙傳輸；
實際的節奏判定延遲還要加上濾波與玩家反應，由遊戲開局的節奏校正一起扣掉。
"""
from __future__ import annotations

import argparse
import time

import numpy as np

from ..config import DATA_DIR, EMG_BAUD


def main() -> None:
    import serial

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", required=True)
    ap.add_argument("--baud", type=int, default=EMG_BAUD)
    ap.add_argument("--n", type=int, default=200)
    ap.add_argument("--interval", type=float, default=0.1, help="每次測試間隔秒數")
    args = ap.parse_args()

    rtts: list[float] = []
    lost = 0
    with serial.Serial(args.port, args.baud, timeout=1.0) as ser:
        time.sleep(1.0)
        ser.reset_input_buffer()
        for i in range(args.n):
            token = bytes([i % 200 + 1])
            t0 = time.perf_counter()
            ser.write(token)
            ser.flush()
            echo = ser.read(1)
            t1 = time.perf_counter()
            if echo == token:
                rtts.append((t1 - t0) * 1000.0)
            else:
                lost += 1
                ser.reset_input_buffer()
            time.sleep(args.interval)
    if not rtts:
        raise SystemExit("完全沒有收到回音：請確認 Arduino 燒的是 bt_latency_test，且 COM 埠正確")
    r = np.asarray(rtts)
    summary = (f"來回延遲（毫秒）：平均 {r.mean():.1f}、中位數 {np.median(r):.1f}、標準差 {r.std():.1f}、"
               f"最小 {r.min():.1f}、95 百分位 {np.percentile(r, 95):.1f}、最大 {r.max():.1f}；"
               f"成功 {len(r)} 次、遺失 {lost} 次\n單程約為來回的一半：中位數 {np.median(r) / 2:.1f} 毫秒")
    print(summary)
    out = DATA_DIR / "raw" / "latency" / f"{time.strftime('%Y%m%d_%H%M%S')}_rtt_ms.txt"
    out.parent.mkdir(parents=True, exist_ok=True)
    np.savetxt(out, r, fmt="%.3f", header=summary.replace("\n", " | "))
    print(f"已存到 {out}")


if __name__ == "__main__":
    main()
