"""事件格式。所有訊號處理的結果都用 Event 交給遊戲。

type 目前有：
    emg_on        握拳開始        data: level（相對最大握力的比例）
    emg_off       握拳結束        data: duration（握了幾秒）
    rhythm_on / rhythm_off  同 emg_on / emg_off，但用 EMG 校正的握力基準與門檻，只給節拍關卡用
    blink         一次眨眼        data: strength（峰值 / 閾值）
    double_blink  連續兩次眨眼    data: interval（兩次間隔秒數）
    eeg_state     腦波狀態更新    data: p_focus（0-1，越大越專注；越小越放鬆）
    device        裝置連線變化    data: name（"emg"/"eeg"）、connected（True/False）
t 是事件發生的時間（秒），不是偵測到的時間。時鐘是 src.signals.clock.now()，
遊戲裡要和事件比時間（例如節拍）時，也要用同一個 now()。
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass, field, asdict


@dataclass
class Event:
    type: str
    t: float
    data: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)


def clean_for_json(obj):
    """整理成任何 JSON 讀取器都讀得懂的內容：numpy 數值轉成一般數字，NaN / 無限大轉成 null。

    Python 的 json 會把 NaN 原樣寫出去，但瀏覽器的 JSON.parse 不接受，整則訊息會壞掉。
    """
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else None
    if isinstance(obj, dict):
        return {k: clean_for_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [clean_for_json(v) for v in obj]
    if hasattr(obj, "item"):
        return clean_for_json(obj.item())
    return obj


def to_json(obj) -> str:
    """給瀏覽器與紀錄檔用的 JSON（一行，不含 NaN）。"""
    return json.dumps(clean_for_json(obj), ensure_ascii=False, default=str, allow_nan=False)
