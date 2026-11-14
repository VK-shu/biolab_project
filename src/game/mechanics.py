"""與故事無關的題目判定邏輯（純計算，不依賴任何遊戲引擎）。"""
from __future__ import annotations


class StateAccumulator:
    """EEG 題用的累積進度條。

    玩家處在目標狀態時進度增加，不在時慢慢倒退，不會一次歸零。
    target="focus"：p_focus 高於 threshold 才算；target="relax"：p_focus 低於 1 - threshold 才算。
    need_s：累積幾秒算通過；decay：不在狀態時，每秒倒退幾秒的進度。
    """

    def __init__(self, target: str = "focus", need_s: float = 5.0, threshold: float = 0.6, decay: float = 0.5):
        if target not in ("focus", "relax"):
            raise ValueError("target 只能是 'focus' 或 'relax'")
        self.target = target
        self.need_s = need_s
        self.threshold = threshold
        self.decay = decay
        self.acc_s = 0.0

    def in_state(self, p_focus: float) -> bool:
        return p_focus >= self.threshold if self.target == "focus" else p_focus <= 1.0 - self.threshold

    def update(self, p_focus: float, dt: float) -> float:
        """dt：距離上次更新幾秒。回傳目前進度 0-1。"""
        if self.in_state(p_focus):
            self.acc_s = min(self.need_s, self.acc_s + dt)
        else:
            self.acc_s = max(0.0, self.acc_s - self.decay * dt)
        return self.progress

    @property
    def progress(self) -> float:
        return self.acc_s / self.need_s

    @property
    def done(self) -> bool:
        return self.acc_s >= self.need_s

    def reset(self) -> None:
        self.acc_s = 0.0


class HoldTimer:
    """EMG 題用：握拳要連續維持 need_s 秒。中途鬆開就重算。"""

    def __init__(self, need_s: float = 2.0):
        self.need_s = need_s

    def progress(self, hold_s: float) -> float:
        return min(1.0, hold_s / self.need_s)

    def done(self, hold_s: float) -> bool:
        return hold_s >= self.need_s


class RhythmJudge:
    """節奏題的判定。

    beats：每一拍的時間（與事件同一個時鐘）。window_s：容許誤差（正負）。
    offset_s：校正得到的固定延遲（藍牙 + 濾波 + 反應），判定前先從握拳時間扣掉。
    每次收到 emg_on 就呼叫 hit(事件時間)。
    """

    def __init__(self, beats: list[float], window_s: float = 0.15, offset_s: float = 0.0):
        self.beats = sorted(beats)
        self.window_s = window_s
        self.offset_s = offset_s
        self.errors: list[float | None] = [None] * len(self.beats)   # 每一拍的誤差；None 代表沒打到
        self.extra_hits = 0                                        # 沒對到任何一拍的多餘握拳

    def hit(self, t_onset: float) -> float | None:
        """回傳這一下的誤差（秒，負的代表太早）；沒對到任何一拍則回傳 None。"""
        t = t_onset - self.offset_s
        best, best_err = None, None
        for i, b in enumerate(self.beats):
            if self.errors[i] is not None:
                continue
            err = t - b
            if abs(err) <= self.window_s and (best_err is None or abs(err) < abs(best_err)):
                best, best_err = i, err
        if best is None:
            self.extra_hits += 1
            return None
        self.errors[best] = best_err
        return best_err

    @property
    def hits(self) -> int:
        return sum(e is not None for e in self.errors)

    @property
    def accuracy(self) -> float:
        return self.hits / len(self.beats) if self.beats else 0.0

    def passed(self, min_accuracy: float = 0.8) -> bool:
        return self.accuracy >= min_accuracy
