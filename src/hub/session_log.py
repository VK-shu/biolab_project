"""遊戲過程的紀錄檔（JSON Lines，一行一筆），給試玩分析與期末報告的量化結果用。

python -m src.hub.web 預設會寫到 data/logs/<時間>_<校正檔或 sim>.jsonl（加 --no-log 關掉）。
每一行都有：
    kind   session  開頭一次：裝置、校正檔摘要、指令列
           event    訊號事件（握拳、眨眼、腦波判定、裝置連線），和送給瀏覽器的完全相同
           state    每 0.1 秒一次的連續狀態（握力、p_focus、訊號品質⋯）
           game     網頁送來的題目紀錄：what = start / end / abort / note
           cmd      網頁送來的模擬指令（只有模擬訊號會有，分析時用來分辨是不是真的握拳）
    t      電腦端時鐘（src.signals.clock.now），和事件時間是同一個時鐘
    wall   牆上時間，和錄影或筆記對照用
看摘要：python -m src.tools.log_summary data/logs/<檔名>.jsonl
"""
from __future__ import annotations

import threading
import time
from pathlib import Path

from ..config import DATA_DIR
from ..signals.clock import now
from .events import Event, to_json

LOG_DIR = DATA_DIR / "logs"


class SessionLog:
    def __init__(self, path, state_interval_s: float = 0.1):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.state_interval_s = state_interval_s
        self._file = self.path.open("a", encoding="utf-8", buffering=1)     # 一行寫一次，當掉也不會丟太多
        self._lock = threading.Lock()
        self._next_state = 0.0
        self.lines = 0

    @staticmethod
    def default_path(tag: str = "session") -> Path:
        safe = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in tag) or "session"
        return LOG_DIR / f"{time.strftime('%Y%m%d_%H%M%S')}_{safe}.jsonl"

    RESERVED = ("kind", "t", "wall")

    def write(self, kind: str, t: float | None = None, **fields) -> None:
        fields = {k: v for k, v in fields.items() if k not in self.RESERVED}     # 這三個欄位由紀錄檔自己填
        line = to_json({"kind": kind, "t": now() if t is None else t,
                        "wall": time.strftime("%Y-%m-%dT%H:%M:%S"), **fields})
        with self._lock:
            if self._file.closed:
                return
            self._file.write(line + "\n")
            self.lines += 1

    def event(self, ev: Event) -> None:
        self.write("event", t=ev.t, type=ev.type, data=ev.data)

    def state(self, state: dict, t: float | None = None) -> None:
        """依 state_interval_s 節流：太快呼叫時只記其中一部分。"""
        t = now() if t is None else t
        if t < self._next_state:
            return
        self._next_state = t + self.state_interval_s
        self.write("state", t=t, **{k: v for k, v in state.items() if k != "t"})

    def close(self) -> None:
        with self._lock:
            if not self._file.closed:
                self._file.close()


def read_log(path) -> list[dict]:
    """讀回紀錄檔。最後一行沒寫完（程式被強制結束）時略過。"""
    import json

    rows = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return rows
