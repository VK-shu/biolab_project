"""音樂盒節拍的網頁。訊號仍走原來的 SignalHub，這個資料夾只負責這一款遊戲。

    python -m rhythm_game.server --sim
    python -m rhythm_game.server --emg COM9 --profile p01

瀏覽器開 http://127.0.0.1:8770/ 。模擬時空白鍵就是出力，不會自己握拳。
力道大小不看，只看有沒有在音符上出力。
"""
from __future__ import annotations

import argparse
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from src.hub.web import Handler
from src.tools.common import add_device_args, build_hub

WEB_DIR = Path(__file__).resolve().parent / "web"


class RitualHandler(Handler):
    def __init__(self, *args, **kwargs):
        SimpleHTTPRequestHandler.__init__(self, *args, directory=str(WEB_DIR), **kwargs)

    def do_GET(self):
        if self.path.split("?", 1)[0] == "/track":
            self._send_track()
            return
        super().do_GET()

    def _send_track(self) -> None:
        matches = sorted(WEB_DIR.parent.glob("Chloe*.wav"))
        if not matches:
            self.send_error(404, "找不到音樂盒音檔")
            return
        data = matches[0].read_bytes()
        start, end = 0, len(data) - 1
        status = 200
        range_header = self.headers.get("Range")
        if range_header and range_header.startswith("bytes="):
            spec = range_header[6:].split("-", 1)
            if spec[0]:
                start = int(spec[0])
            if len(spec) > 1 and spec[1]:
                end = int(spec[1])
            end = min(end, len(data) - 1)
            if start > end or start < 0:
                self.send_error(416, "Range 不正確")
                return
            status = 206
        chunk = data[start:end + 1]
        self.send_response(status)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(len(chunk)))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{len(data)}")
        self.end_headers()
        self.wfile.write(chunk)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8770)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()
    if not (WEB_DIR / "beats.json").exists():
        raise SystemExit("還沒有鼓點。先執行 python -m rhythm_game.make_track")

    hub = build_hub(args, synth_eeg=True)
    emg = hub.emg_source
    if emg is not None and hasattr(emg, "period_s"):
        # 模擬來源預設每 3 秒自己握一次。這個遊戲只認玩家按的空白鍵。
        emg.period_s = None
        emg.schedule.clear()
    from src.hub.web import Bridge

    bridge = Bridge(hub, save_profile=bool(args.profile),
                    profile_path=Path(args.profile) if args.profile and Path(args.profile).exists() else None)
    handler = type("BoundRitual", (RitualHandler,), {"bridge": bridge, "verbose": False})
    try:
        server = ThreadingHTTPServer((args.host, args.port), handler)
    except OSError as exc:
        raise SystemExit(f"無法使用 {args.host}:{args.port}（{exc}）。可能已經有一個在執行")
    server.daemon_threads = True
    hub.start()
    bridge.start()
    url = f"http://{args.host}:{args.port}/"
    print(f"儀式鼓點：{url}　（按 Ctrl+C 結束）")
    if not args.no_browser:
        threading.Timer(0.4, webbrowser.open, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        bridge.stop()
        hub.stop()
        sys.stdout.write("\n")


if __name__ == "__main__":
    main()
