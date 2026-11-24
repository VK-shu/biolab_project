"""印出 EMG 收到的電壓，除錯用（不經過校正、濾波與判定）。

    python -m src.tools.emg_volts --port COM9
    python -m src.tools.emg_volts --port COM9 --vref 3.3 --seconds 10

電壓 = ADC 數值 x vref / 1023。vref 預設 5.0 V（Arduino UNO 用 USB 供電時的 AVcc）。
每 --interval 秒印一行：這段時間的電壓最小 / 平均 / 最大、峰峰值、飽和比例，
以及最近幾筆的電壓與原始 ADC 數值。
執行前請先關掉 monitor 等會佔用同一個 COM 埠的程式。
"""
from __future__ import annotations

import argparse
import time

import numpy as np

from ..config import EMG_BAUD
from ..signals.emg_serial import EmgPacketParser

ADC_MAX = 1023


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", required=True, help="HC-05 傳出的 COM 埠，例如 COM9")
    ap.add_argument("--baud", type=int, default=EMG_BAUD, help="要和 Arduino 的 BT_BAUD 一致")
    ap.add_argument("--vref", type=float, default=5.0, help="ADC 參考電壓（V），UNO 用 USB 通常是 5.0")
    ap.add_argument("--interval", type=float, default=0.5, help="每幾秒印一行統計")
    ap.add_argument("--show", type=int, default=6, help="每行附上最近幾筆的電壓與原始 ADC")
    ap.add_argument("--seconds", type=float, default=0, help="跑幾秒後結束（0 = 一直跑）")
    args = ap.parse_args()

    import serial   # pyserial

    parser = EmgPacketParser()
    window: list[int] = []   # 這段 interval 內收到的 ADC
    recent: list[int] = []   # 最近收到的 ADC
    total = 0
    print(f"連接 {args.port} @ {args.baud}，參考電壓 {args.vref} V。Ctrl+C 結束")

    with serial.Serial(args.port, args.baud, timeout=0.05) as ser:
        ser.reset_input_buffer()
        t0 = time.time()                      # 開好埠之後才開始計時（開埠可能要等藍牙連線）
        next_print = t0 + args.interval
        try:
            while not args.seconds or time.time() - t0 < args.seconds:
                data = ser.read(ser.in_waiting or 1)
                if data:
                    values = parser.feed(data)
                    window.extend(values)
                    total += len(values)
                    if args.show > 0:
                        recent = (recent + values)[-args.show:]

                if time.time() >= next_print:
                    # 落後時直接跳到下一個區間，不要一次補印好幾行
                    next_print = time.time() + args.interval
                    elapsed = time.time() - t0
                    if not window:
                        print(f"{elapsed:6.1f}s  這段時間沒收到資料（檢查 COM 埠、藍牙、Arduino 電源）")
                        continue
                    adc = np.asarray(window, dtype=float)
                    volts = adc * args.vref / ADC_MAX
                    sat = np.mean((adc <= 0) | (adc >= ADC_MAX)) * 100
                    shown = " ".join(f"{x * args.vref / ADC_MAX:.2f}V({x})" for x in recent)
                    print(f"{elapsed:6.1f}s n={len(adc):4d} "
                          f"最小 {volts.min():5.2f}V 平均 {volts.mean():5.2f}V 最大 {volts.max():5.2f}V "
                          f"峰峰 {volts.max() - volts.min():5.2f}V 飽和 {sat:4.0f}% | {shown}")
                    window.clear()
        except KeyboardInterrupt:
            pass
    print(f"結束。共收到 {total} 筆，丟掉 {parser.dropped_bytes} 位元組")


if __name__ == "__main__":
    main()
