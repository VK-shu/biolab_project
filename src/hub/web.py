"""網頁版遊戲的電腦端：提供網頁（web/ 資料夾），並把 SignalHub 的事件與狀態即時送給瀏覽器。

    python -m src.hub.web --sim                              # 沒有硬體：用鍵盤模擬握拳、專注、放鬆
    python -m src.hub.web --emg COM5 --eeg COM6 --profile yyc

執行後瀏覽器會自動開 http://127.0.0.1:8765/ 。只用到 Python 內建的 http.server，不需要另外安裝套件。
電腦送給瀏覽器用 Server-Sent Events（單向串流），瀏覽器送給電腦用一般的 POST；沒有用 WebSocket，
因為 WebSocket 要另外裝套件，而這裡幾乎都是電腦單向送給瀏覽器，用不到雙向。

網址：
    GET  /            遊戲網頁（web/）
    GET  /assets/...  素材（專案根目錄的 assets/：圖片、音效、字型）
    GET  /info        這次連線的設定（哪些裝置、是不是模擬、節拍延遲校正值）
    GET  /events      訊號串流（Server-Sent Events）。每一則都是一行 JSON：
                          {"kind": "event", "type": "emg_on", "t": 123.4, "data": {...}, "now": 123.5}
                          {"kind": "state", "t": 123.4, "emg_level": 0.1, "p_focus": 0.7, ..., "now": 123.5}
                      t 是事件發生的時間、now 是送出的時間，兩者都是電腦端的時鐘（src.signals.clock.now）。
                      瀏覽器用 now 對時，再把 t 換算成自己的時間，所以判定不受傳輸快慢影響。
    POST /cmd         瀏覽器送來的指令（JSON）：
                          {"cmd": "clench_on"} / {"cmd": "clench_off"} / {"cmd": "clench", "duration": 0.2}
                          {"cmd": "eeg", "state": "focus" 或 "relax"} / {"cmd": "blink"} / {"cmd": "double_blink"}
                                                                          以上只有模擬訊號能用
                          {"cmd": "save_latency", "offset_s": 0.09, "jitter_s": 0.02, "n": 10}  存節拍延遲校正值
                          {"cmd": "log", "what": "start" / "end" / "abort" / "note", ...}       寫進紀錄檔
只聽本機（127.0.0.1），別台電腦連不進來。

紀錄檔：預設把所有事件、每 0.1 秒的狀態、每一題的開始與結果寫到 data/logs/（格式見 src/hub/session_log.py），
加 --no-log 關掉。看摘要：python -m src.tools.log_summary data/logs/<檔名>.jsonl
"""
from __future__ import annotations

import argparse
import json
import queue
import socket
import sys
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from ..config import ROOT
from ..signals.clock import now
from ..tools.common import add_device_args, build_hub
from .events import to_json
from .hub import SignalHub
from .session_log import SessionLog

WEB_DIR = ROOT / "web"
ASSET_DIR = ROOT / "assets"


class Bridge:
    """把 hub 的事件與狀態分送給所有連進來的瀏覽器分頁，並處理瀏覽器送來的指令。"""

    LOG_WHATS = ("start", "end", "abort", "note")

    def __init__(self, hub: SignalHub, rate: float = 30.0, profile_path: Path | None = None,
                 save_profile: bool = False, log: SessionLog | None = None):
        self.hub = hub
        self.rate = rate
        self.profile_path = profile_path
        self.save_profile = save_profile
        self.log = log
        self._clients: set[queue.Queue] = set()
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    # ------------------------------------------------------------ 串流
    def start(self) -> "Bridge":
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="web-bridge", daemon=True)
        self._thread.start()
        return self

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2.0)

    @property
    def stopped(self) -> bool:
        return self._stop.is_set()

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=2000)
        with self._lock:
            self._clients.add(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            self._clients.discard(q)

    def _broadcast(self, msg: dict) -> None:
        with self._lock:
            clients = list(self._clients)
        for q in clients:
            try:
                q.put_nowait(msg)
            except queue.Full:          # 這個分頁卡住了：丟掉這一則，不拖累其他分頁
                pass

    def _loop(self) -> None:
        next_state = 0.0
        while not self._stop.is_set():
            for ev in self.hub.poll():
                self._broadcast({"kind": "event", **ev.to_dict()})
                if self.log:
                    self.log.event(ev)
            t = now()
            if self.log:
                self.log.state(self.hub.state.to_dict(), t)
            if t >= next_state:
                self._broadcast({"kind": "state", **self.hub.state.to_dict()})
                next_state = t + 1.0 / self.rate
            time.sleep(0.004)

    # ------------------------------------------------------------ 設定與指令
    def _sim_emg(self):
        src = self.hub.emg_source
        return src if hasattr(src, "clench") else None

    def _sim_eeg(self):
        src = self.hub.eeg_source
        return src if hasattr(src, "blink") else None

    def info(self) -> dict:
        hub = self.hub
        q = hub.profile.eeg
        idle = (q.get("state_check") or {}).get("idle") or {}
        return {
            "emg": hub.emg_source is not None,
            "eeg": hub.eeg_source is not None,
            "eeg_state": hub.eeg_state is not None,          # 有沒有放鬆 / 專注判定可用
            "sim_emg": self._sim_emg() is not None,
            "sim_eeg": self._sim_eeg() is not None,
            "profile": hub.profile.name if (hub.profile.emg or hub.profile.eeg) else None,
            "latency_offset_s": hub.profile.latency.get("offset_s"),
            "eeg_acc": q.get("estimated_acc"),                 # 開局校正估計的放鬆 / 專注準確度（遊戲用來調難度）
            "eeg_idle_focus": idle.get("frac_focus"),          # 睜眼放空時被判成專注的比例（校正有錄才有）
            "blink_calibrated": bool(hub.profile.blink.get("threshold")),
            "log": self.log.path.name if self.log else None,
            "now": now(),
        }

    def command(self, body: dict) -> dict:
        """執行一個指令。內容不合法時丟 ValueError。"""
        cmd = body.get("cmd")
        if cmd == "log":
            return self._log_game(body)
        result = self._command(cmd, body)
        if self.log and cmd != "save_latency":
            self.log.write("cmd", **{k: v for k, v in body.items() if k not in SessionLog.RESERVED})
        return result

    def _log_game(self, body: dict) -> dict:
        what = body.get("what")
        if what not in self.LOG_WHATS:
            raise ValueError(f"what 只能是 {' / '.join(self.LOG_WHATS)}")
        if len(to_json(body)) > 20000:
            raise ValueError("紀錄太長")
        if self.log is None:
            return {"ok": True, "logged": False}
        self.log.write("game", **{k: v for k, v in body.items() if k != "cmd" and k not in SessionLog.RESERVED})
        return {"ok": True, "logged": True}

    def _command(self, cmd, body: dict) -> dict:
        if cmd in ("clench_on", "clench_off", "clench"):
            emg = self._sim_emg()
            if emg is None:
                raise ValueError("目前的 EMG 不是模擬訊號，不能用指令握拳")
            if cmd == "clench_on":
                emg.clench(float(body.get("duration", 30.0)))
            elif cmd == "clench_off":
                emg.release()
            else:
                emg.clench(float(body.get("duration", 0.2)))
            return {"ok": True}
        if cmd in ("eeg", "blink", "double_blink"):
            eeg = self._sim_eeg()
            if eeg is None:
                raise ValueError("目前的 EEG 不是模擬訊號，不能用指令控制")
            if cmd == "blink":
                eeg.blink()
            elif cmd == "double_blink":                   # 兩次眨眼相隔 0.3 秒，偵測器會另外送出 double_blink
                eeg.blink()
                threading.Timer(0.3, eeg.blink).start()
            else:
                if body.get("state") not in ("focus", "relax"):
                    raise ValueError("state 只能是 focus 或 relax")
                eeg.state = body["state"]
            return {"ok": True}
        if cmd == "save_latency":
            offset = float(body["offset_s"])
            if not -0.5 <= offset <= 1.0:
                raise ValueError("offset_s 超出合理範圍（-0.5 到 1 秒）")
            profile = self.hub.profile
            profile.latency = {"offset_s": offset, "jitter_s": body.get("jitter_s"), "n": body.get("n"),
                               "measured": time.strftime("%Y-%m-%d %H:%M:%S")}
            saved = None
            if self.save_profile:
                saved = str(profile.save(self.profile_path))
            if self.log:
                self.log.write("game", what="note", id="latency", latency=profile.latency)
            return {"ok": True, "saved": saved}
        raise ValueError(f"不認得的指令：{cmd!r}")


class Handler(SimpleHTTPRequestHandler):
    bridge: Bridge                      # 由 make_server 設定
    verbose = False
    # Windows 的登錄檔有時會把 .js 記成 text/plain，瀏覽器會拒絕載入模組，所以這裡明確指定
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
        ".svg": "image/svg+xml", ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm",
        ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".woff2": "font/woff2",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def log_message(self, fmt, *args):
        if self.verbose:
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")       # 開發時改了檔案，重新整理就看得到
        super().end_headers()

    def translate_path(self, path):
        if path.split("?", 1)[0].startswith("/assets/"):     # 素材放在專案根目錄的 assets/
            self.directory = str(ASSET_DIR)
            try:
                return super().translate_path(path[len("/assets"):])
            finally:
                self.directory = str(WEB_DIR)
        return super().translate_path(path)

    # ------------------------------------------------------------ 路由
    def do_GET(self):
        route = self.path.split("?", 1)[0]
        if route == "/events":
            self._events()
        elif route == "/info":
            self._send_json(200, self.bridge.info())
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/cmd":
            self._send_json(404, {"ok": False, "error": "沒有這個網址"})
            return
        # 只接受遊戲網頁自己送來的指令：別的網站用瀏覽器偷送過來的請求，Origin 會和 Host 對不上
        origin = self.headers.get("Origin")
        if origin and origin.split("://", 1)[-1] != self.headers.get("Host"):
            self._send_json(403, {"ok": False, "error": "只接受遊戲網頁送來的指令"})
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
            if not isinstance(body, dict):
                raise ValueError("指令必須是 JSON 物件")
            self._send_json(200, self.bridge.command(body))
        except (ValueError, KeyError, TypeError) as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})

    def _send_json(self, status: int, obj: dict) -> None:
        data = to_json(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _events(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.end_headers()
        # 關掉 Nagle：否則小封包可能被作業系統攢著幾十毫秒才送
        self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        q = self.bridge.subscribe()
        try:
            self.wfile.write(b"retry: 1000\n\n")
            while not self.bridge.stopped:
                try:
                    batch = [q.get(timeout=1.0)]
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")          # 沒資料時也送一點東西，才知道對方還在不在
                    continue
                while True:
                    try:
                        batch.append(q.get_nowait())
                    except queue.Empty:
                        break
                t_send = now()
                text = "".join(f"data: {to_json({**msg, 'now': t_send})}\n\n" for msg in batch)
                self.wfile.write(text.encode("utf-8"))
        except OSError:                                       # 分頁關掉或重新整理
            pass
        finally:
            self.bridge.unsubscribe(q)


def make_server(bridge: Bridge, host: str = "127.0.0.1", port: int = 8765, verbose: bool = False) -> ThreadingHTTPServer:
    handler = type("BoundHandler", (Handler,), {"bridge": bridge, "verbose": verbose})
    server = ThreadingHTTPServer((host, port), handler)
    server.daemon_threads = True
    return server


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--rate", type=float, default=30.0, help="每秒送幾次狀態")
    ap.add_argument("--no-browser", action="store_true", help="不要自動開瀏覽器")
    ap.add_argument("--verbose", action="store_true", help="印出每一個網頁請求")
    ap.add_argument("--no-log", action="store_true", help="不要寫紀錄檔（預設寫到 data/logs/）")
    args = ap.parse_args()

    # 模擬時用可以即時控制的合成腦波，並關掉自動握拳，全部交給網頁上的鍵盤
    hub = build_hub(args, synth_eeg=True)
    if hasattr(hub.emg_source, "period_s"):
        hub.emg_source.period_s = None
    profile_path = Path(args.profile) if args.profile and Path(args.profile).exists() else None
    log = None
    if not args.no_log:
        tag = hub.profile.name if args.profile else ("sim" if args.sim else "noprofile")
        log = SessionLog(SessionLog.default_path(tag))
    bridge = Bridge(hub, rate=args.rate, profile_path=profile_path, save_profile=bool(args.profile), log=log)
    if log:
        p = hub.profile
        log.write("session", argv=sys.argv[1:], info=bridge.info(), profile={
            "name": p.name, "created": p.created, "emg": {k: p.emg.get(k) for k in ("snr", "on_thr", "off_thr")},
            "blink": {k: p.blink.get(k) for k in ("threshold", "polarity", "detected", "false_in_rest")},
            "eeg": {k: p.eeg.get(k) for k in ("chosen", "estimated_acc", "population_acc", "personal_acc")},
            "latency": p.latency})
    try:
        server = make_server(bridge, args.host, args.port, args.verbose)
    except OSError as exc:
        raise SystemExit(f"無法使用 {args.host}:{args.port}（{exc}）。可能已經有一個在執行，或改用 --port 換一個埠")
    hub.start()
    bridge.start()
    url = f"http://{args.host}:{args.port}/"
    print(f"遊戲網頁：{url}　（按 Ctrl+C 結束）")
    if log:
        print(f"紀錄檔：{log.path}")
    if not args.no_browser:
        threading.Timer(0.5, webbrowser.open, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        bridge.stop()
        hub.stop()
        if log:
            log.close()
            print(f"紀錄檔已存：{log.path}（摘要：python -m src.tools.log_summary {log.path}）")


if __name__ == "__main__":
    main()
