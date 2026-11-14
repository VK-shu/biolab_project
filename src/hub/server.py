"""把 SignalHub 的事件與狀態用 UDP 送出去（JSON，一包一行）。

給「不是用 Python 寫的遊戲」用，例如 Unity：遊戲只要聽本機的 UDP 埠就能拿到訊號結果。
如果遊戲用 pygame，直接在程式裡用 SignalHub 即可，不需要這支。

    python -m src.hub.server --sim                    # 用模擬訊號
    python -m src.hub.server --emg COM5 --eeg COM6 --profile yyc

送出的內容：
    {"kind": "event", "type": "emg_on", "t": 123.4, "data": {...}}
    {"kind": "state", "t": 123.4, "emg_level": 0.1, "p_focus": 0.7, ...}   （每秒 30 次）
"""
from __future__ import annotations

import argparse
import json
import socket
import time

from ..tools.common import add_device_args, build_hub


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=9000)
    ap.add_argument("--rate", type=float, default=30.0, help="每秒送幾次狀態")
    args = ap.parse_args()

    hub = build_hub(args).start()
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    addr = (args.host, args.port)
    print(f"送往 udp://{args.host}:{args.port}，按 Ctrl+C 結束")
    try:
        while True:
            for ev in hub.poll():
                sock.sendto(json.dumps({"kind": "event", **ev.to_dict()}).encode("utf-8"), addr)
            sock.sendto(json.dumps({"kind": "state", **hub.state.to_dict()}).encode("utf-8"), addr)
            time.sleep(1.0 / args.rate)
    except KeyboardInterrupt:
        pass
    finally:
        hub.stop()


if __name__ == "__main__":
    main()
