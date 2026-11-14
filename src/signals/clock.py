"""把「第幾個取樣點」換算成電腦時間。

藍牙會把資料一包一包送來，直接用收到的時間當取樣時間會有幾十毫秒的抖動。
這裡的做法：每收到一批資料，計算 (收到時間 - 取樣序號/取樣率)，
取最近幾秒內的「最小值」當作時間偏移。最小值對應延遲最短的那一包，
最接近真實取樣時刻。只看最近幾秒，是為了跟上 Arduino 時脈的漂移
（UNO 的陶瓷振盪器誤差可達 0.5%）以及掉封包造成的序號偏移。
"""
from __future__ import annotations

import time
from collections import deque

# 整個專案共用的時鐘。事件的時間、取樣時間、遊戲裡的節拍時間都要用這一個。
# 不用 time.monotonic()：在 Windows 上（Python 3.12 以前）它的解析度只有約 15 毫秒，
# 會直接變成節奏判定的誤差；perf_counter 在各平台都是高解析度。
now = time.perf_counter


class SampleClock:
    def __init__(self, fs: float, window_s: float = 2.0):
        self.fs = float(fs)
        self.window_s = window_s
        self.count = 0                      # 已收到的取樣點數
        self._offsets: deque[tuple[float, float]] = deque()   # (收到時間, 偏移)
        self._offset: float | None = None

    def push(self, n_new: int, now: float) -> float:
        """登記剛收到 n_new 個點，回傳「這批第一個點」的估計時間。"""
        first_index = self.count
        self.count += n_new
        last_index = self.count - 1
        candidate = now - last_index / self.fs
        self._offsets.append((now, candidate))
        while self._offsets and now - self._offsets[0][0] > self.window_s:
            self._offsets.popleft()
        self._offset = min(o for _, o in self._offsets)
        return self._offset + first_index / self.fs

    def time_of(self, index: int) -> float:
        if self._offset is None:
            raise RuntimeError("還沒有收到任何資料")
        return self._offset + index / self.fs

    def reset(self) -> None:
        self.count = 0
        self._offsets.clear()
        self._offset = None
