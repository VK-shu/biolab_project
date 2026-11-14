"""個人校正檔：每位玩家開局校正後存成一個 JSON（data/profiles/<名字>.json）。"""
from __future__ import annotations

import json
import time
from dataclasses import dataclass, field, asdict
from pathlib import Path

from ..config import PROFILE_DIR


@dataclass
class Profile:
    name: str = "default"
    created: str = ""
    # EMG：包絡線的放鬆高度、最大握力高度，以及握拳開始 / 結束的閾值（握力比例）
    emg: dict = field(default_factory=dict)
    # 眨眼：閾值（濾波後的振幅）
    blink: dict = field(default_factory=dict)
    # EEG：個人特徵標準化參數、採用的模型、估計準確度
    eeg: dict = field(default_factory=dict)
    # 延遲：節奏題判定時要扣掉的固定時間（秒）
    latency: dict = field(default_factory=dict)

    def save(self, path=None) -> Path:
        path = Path(path) if path else PROFILE_DIR / f"{self.name}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        if not self.created:
            self.created = time.strftime("%Y-%m-%d %H:%M:%S")
        path.write_text(json.dumps(asdict(self), ensure_ascii=False, indent=1), encoding="utf-8")
        return path

    @classmethod
    def load(cls, name_or_path) -> "Profile":
        path = Path(name_or_path)
        if not path.exists():
            path = PROFILE_DIR / f"{name_or_path}.json"
        return cls(**json.loads(path.read_text(encoding="utf-8")))
