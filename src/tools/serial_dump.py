"""把序列埠收到的原始位元組存下來。解析器讀不到資料時用：把檔案傳給負責程式的人就能離線除錯。

    python -m src.tools.serial_dump --port COM6 --baud 57600            # BrainLink
    python -m src.tools.serial_dump --port COM5 --baud 9600 --seconds 3  # EMG（HC-05）

存到 data/raw/dump/<時間>_<埠>_<鮑率>.bin，並印出前 64 個位元組與簡單統計：
    BrainLink（ThinkGear）正常時會看到很多「AA AA」開頭的封包，大部分長度是 04（原始腦波）。
    EMG（lab2 格式）正常時每 3 個位元組出現一次 AA，後面一個位元組是 00 到 03。
完全沒有資料：COM 埠選錯（要選「傳出」的那個）、裝置沒開，或被別的程式（例如課程的 brainlink.exe）占用。
有資料但看不到 AA AA：鮑率可能不對，換 9600、57600、115200 各試一次。
"""
from __future__ import annotations

import argparse
import time
from collections import Counter

from ..config import DATA_DIR


def describe(data: bytes) -> str:
    lines = [f"共 {len(data)} 位元組"]
    if not data:
        return lines[0]
    lines.append("前 64 個位元組：" + " ".join(f"{b:02X}" for b in data[:64]))
    syncs = [i for i in range(len(data) - 2) if data[i] == 0xAA and data[i + 1] == 0xAA]
    if syncs:
        lengths = Counter(data[i + 2] for i in syncs)
        lines.append(f"AA AA（ThinkGear 封包開頭）出現 {len(syncs)} 次，長度位元組最常見：" +
                     "、".join(f"{k:02X}×{v}" for k, v in lengths.most_common(4)))
    heads = [i for i in range(len(data) - 3) if data[i] == 0xAA and data[i + 1] <= 3 and data[i + 3] == 0xAA]
    if heads:
        lines.append(f"像 lab2 EMG 封包（AA, 0-3, x, AA…）的位置有 {len(heads)} 個")
    if not syncs and not heads:
        lines.append("看不到任何已知的封包格式，鮑率可能不對")
    return "\n".join(lines)


def main() -> None:
    import serial

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", required=True)
    ap.add_argument("--baud", type=int, default=57600)
    ap.add_argument("--seconds", type=float, default=5.0)
    args = ap.parse_args()
    buf = bytearray()
    with serial.Serial(args.port, args.baud, timeout=0.1) as ser:
        ser.reset_input_buffer()
        t_end = time.perf_counter() + args.seconds
        while time.perf_counter() < t_end:
            buf.extend(ser.read(ser.in_waiting or 1))
    print(describe(bytes(buf)))
    safe = "".join(ch if ch.isalnum() else "_" for ch in args.port)
    out = DATA_DIR / "raw" / "dump" / f"{time.strftime('%Y%m%d_%H%M%S')}_{safe}_{args.baud}.bin"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(bytes(buf))
    print(f"已存到 {out}")


if __name__ == "__main__":
    main()
