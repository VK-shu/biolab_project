"""事件格式。所有訊號處理的結果都用 Event 交給遊戲。

type 目前有：
    emg_on        握拳開始        data: level（相對最大握力的比例）
    emg_off       握拳結束        data: duration（握了幾秒）
    blink         一次眨眼        data: strength（峰值 / 閾值）
    double_blink  連續兩次眨眼    data: interval（兩次間隔秒數）
    eeg_state     腦波狀態更新    data: p_focus（0-1，越大越專注；越小越放鬆）
    device        裝置連線變化    data: name（"emg"/"eeg"）、connected（True/False）
t 是事件發生的時間（秒），不是偵測到的時間。時鐘是 src.signals.clock.now()，
遊戲裡要和事件比時間（例如節拍）時，也要用同一個 now()。
"""
from __future__ import annotations

from dataclasses import dataclass, field, asdict


@dataclass
class Event:
    type: str
    t: float
    data: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)
