"""訊號來源的共同介面。

每個來源自己開一條執行緒讀資料，讀到的東西放進 queue：
    ("samples", 第一點的時間, numpy 陣列)   原始取樣點
    ("meta", 時間, dict)                    其他資訊（例如 BrainLink 的訊號品質）
主程式用 read() 一次取走目前累積的全部內容。時間一律是 now()。
"""
from __future__ import annotations

import queue
import threading

import numpy as np
from .clock import now


class Source:
    name = "source"
    fs = 1.0

    def __init__(self):
        self._queue: queue.Queue = queue.Queue()
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self.last_data_time: float | None = None   # 最後一次收到資料的時間
        self.error: str | None = None              # 連線失敗時的錯誤訊息
        self.total_samples = 0
        self.dropped_bytes = 0                     # 解析時丟掉的位元組數（封包對不齊）

    # --- 給子類別用 ---
    def _emit_samples(self, t_first: float, samples: np.ndarray) -> None:
        self.last_data_time = now()
        self.total_samples += len(samples)
        self._queue.put(("samples", t_first, samples))

    def _emit_meta(self, t: float, meta: dict) -> None:
        self._queue.put(("meta", t, meta))

    def _run(self) -> None:          # 子類別實作
        raise NotImplementedError

    # --- 對外 ---
    def start(self) -> "Source":
        if self._thread and self._thread.is_alive():
            return self
        self._stop.clear()
        self._thread = threading.Thread(target=self._safe_run, name=self.name, daemon=True)
        self._thread.start()
        return self

    def _safe_run(self) -> None:
        try:
            self._run()
        except Exception as exc:     # 連線中斷等狀況：記下來，交給上層決定要不要重連
            self.error = f"{type(exc).__name__}: {exc}"

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2.0)

    def read(self) -> list[tuple]:
        items = []
        while True:
            try:
                items.append(self._queue.get_nowait())
            except queue.Empty:
                return items

    @property
    def alive(self) -> bool:
        return bool(self._thread and self._thread.is_alive())

    def connected(self, timeout_s: float = 1.0) -> bool:
        """最近 timeout_s 秒內有沒有收到資料。"""
        return self.last_data_time is not None and now() - self.last_data_time < timeout_s
