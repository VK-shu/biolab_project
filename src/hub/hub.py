"""SignalHub：把兩路訊號收進電腦、處理，再用統一的事件與狀態交給遊戲。

用法（任何遊戲引擎都一樣）：
    hub = SignalHub(emg_source=..., eeg_source=..., profile=..., eeg_model=...)
    hub.start()
    每一個畫面：
        for ev in hub.poll():      # 上次到現在發生的事件
            ...
        s = hub.state              # 目前的連續狀態（握力、p_focus、連線狀況）
    hub.stop()
訊號處理在背景執行緒進行，不會卡住遊戲畫面。
"""
from __future__ import annotations

import threading
import time
from collections import deque
from dataclasses import dataclass, asdict

import numpy as np


from ..calibration.profile import Profile
from ..processing.blink import BlinkDetector
from ..processing.eeg_state import EegStateEstimator, LinearModel
from ..processing.emg import DEFAULT_OFF_THR, DEFAULT_ON_THR, ClenchDetector, EmgEnvelope
from ..signals.base import Source
from .events import Event
from ..signals.clock import now


SOFT_BLINK_RATIO = 0.10      # 輕眨門檻 = 用力眨眼門檻 x 這個比例（下限仍受雜訊與 40 限制）

# 節拍關卡專用的握拳偵測器送出的事件，名稱和一般握拳事件分開，其他關卡不受影響。
RHYTHM_EVENT_NAMES = {"emg_on": "rhythm_on", "emg_off": "rhythm_off"}


@dataclass
class HubState:
    t: float = 0.0
    emg_connected: bool = False
    eeg_connected: bool = False
    emg_level: float = 0.0          # 握力比例（約 0-1）
    emg_active: bool = False        # 目前是否握拳
    emg_hold_s: float = 0.0         # 這次握拳已持續幾秒
    rhythm_level: float = 0.0       # 節拍關卡專用的握力比例（用校正後的基準；沒校正時同 emg_level）
    rhythm_active: bool = False     # 節拍關卡專用的握拳狀態
    p_focus: float | None = None    # 0 放鬆 - 1 專注；還沒算出來時是 None
    eeg_poor_signal: int | None = None    # BrainLink 回報的訊號品質，0 最好，200 沒戴好
    attention: int | None = None    # BrainLink 內建的專注度（備用）
    meditation: int | None = None   # BrainLink 內建的放鬆度（備用）
    last_blink_t: float | None = None

    def to_dict(self) -> dict:
        return asdict(self)


class SignalHub:
    def __init__(self, emg_source: Source | None = None, eeg_source: Source | None = None,
                 profile: Profile | None = None, eeg_model: LinearModel | None = None,
                 connect_timeout_s: float = 1.0):
        self.emg_source = emg_source
        self.eeg_source = eeg_source
        self.profile = profile or Profile()
        self.population_model = eeg_model
        self.connect_timeout_s = connect_timeout_s
        self._cap_lock = threading.Lock()
        self._cap_on = False
        self._cap_emg: list[np.ndarray] = []
        self._cap_eeg: list[np.ndarray] = []
        self.state = HubState()
        self._events: deque[Event] = deque(maxlen=10000)
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

        self.envelope = None
        self.clench = ClenchDetector()
        self.clench_rhythm = ClenchDetector()
        self.rhythm_calibrated = False
        self.blink = BlinkDetector(eeg_source.fs if eeg_source else 512.0)
        self.eeg_state = None
        self.apply_profile(self.profile)

    # ------------------------------------------------------------ 執行
    def start(self, background: bool = True) -> "SignalHub":
        for src in (self.emg_source, self.eeg_source):
            if src:
                src.start()
        if background:
            self._stop.clear()
            self._thread = threading.Thread(target=self._loop, name="hub", daemon=True)
            self._thread.start()
        return self

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2.0)
        for src in (self.emg_source, self.eeg_source):
            if src:
                src.stop()

    def _loop(self) -> None:
        while not self._stop.is_set():
            self.step()
            time.sleep(0.005)

    def apply_profile(self, profile: Profile) -> None:
        """換上校正結果。遊戲裡做完校正後立刻生效，不用重開程式。"""
        self.profile = profile
        if self.emg_source:
            self.envelope = EmgEnvelope(self.emg_source.fs)
            # 一般關卡與節拍關卡共用同一組 EMG 校正：有校正就用個人的放鬆基準、最大握力與門檻，
            # 沒有（或校正值不合理）才退回固定預設（0～100、0.25／0.15）。
            # 原本一般關卡固定用 0～100，靜息雜訊一旦抬高就會被當成握拳。
            e = profile.emg
            base, mvc = e.get("baseline"), e.get("mvc")
            self.emg_calibrated = base is not None and mvc is not None and float(mvc) > float(base)
            if self.emg_calibrated:
                base, mvc = float(base), float(mvc)
                on = float(e.get("on_thr", DEFAULT_ON_THR))
                off = float(e.get("off_thr", on * 0.6))
                self.clench = ClenchDetector(baseline=base, mvc=mvc, on_thr=on, off_thr=off)
            else:
                self.clench = ClenchDetector(
                    baseline=0.0, mvc=100.0, on_thr=DEFAULT_ON_THR, off_thr=DEFAULT_OFF_THR)
            # 節拍關卡：「放開」門檻與「握拳」門檻相同：只要力道掉到門檻以下，下一下出力就會被當成新的一拍。
            # 若用一般的遲滯（放開門檻較低），連續兩拍之間沒有完全放鬆時，第二下會和第一下併成一次握拳。
            self.rhythm_calibrated = self.emg_calibrated
            if self.rhythm_calibrated:
                self.clench_rhythm = ClenchDetector(baseline=base, mvc=mvc, on_thr=on, off_thr=on)
            else:
                self.clench_rhythm = ClenchDetector(
                    baseline=0.0, mvc=100.0, on_thr=DEFAULT_ON_THR, off_thr=DEFAULT_ON_THR)
        fs = self.eeg_source.fs if self.eeg_source else 512.0
        hard_thr = profile.blink.get("threshold")
        soft_cal = profile.blink.get("soft_threshold")       # 自然眨眼校正（怪物追擊用）
        if hard_thr is not None:
            # 一般眨眼 → 怪物追擊用：有做自然眨眼校正就用校正值，沒有就用預設（用力眨眼門檻的 10%，
            # 且高於靜息雜訊 8 倍；若太敏感把 SOFT_BLINK_RATIO 調高）。
            # 密碼鎖則要求達到校正的用力眨眼門檻（hard=True）。
            sigma = float(profile.blink.get("sigma", 0.0))
            default_soft = max(8.0 * sigma, float(hard_thr) * SOFT_BLINK_RATIO, 40.0)
            soft_thr = min(float(hard_thr), float(soft_cal) if soft_cal else default_soft)
            self.blink = BlinkDetector(fs, threshold=soft_thr, hard_threshold=float(hard_thr),
                                       polarity=profile.blink.get("polarity", 0))
        elif soft_cal:
            # 只做了自然眨眼：用它當一般眨眼門檻；用力眨眼門檻先估成自然眨眼典型峰值的 2 倍
            typical = float(profile.blink.get("soft_typical_peak") or 0.0)
            hard_guess = max(2.0 * typical, 2.5 * float(soft_cal))
            self.blink = BlinkDetector(fs, threshold=float(soft_cal), hard_threshold=hard_guess,
                                       polarity=profile.blink.get("soft_polarity", 0))
        else:
            self.blink = BlinkDetector(fs, threshold=None, polarity=profile.blink.get("polarity", 0))
        self.eeg_state = None
        if self.eeg_source is not None:
            q = profile.eeg
            model = LinearModel.from_dict(q["model"]) if q.get("model") else self.population_model
            if model is not None:
                self.eeg_state = EegStateEstimator(
                    model, self.eeg_source.fs, win_s=q.get("win_s", 4.0), step_s=q.get("step_s", 0.5),
                    norm_mean=q.get("norm_mean"), norm_std=q.get("norm_std"))

    def begin_capture(self) -> None:
        with self._cap_lock:
            self._cap_emg = []
            self._cap_eeg = []
            self._cap_on = True

    def end_capture(self) -> tuple[np.ndarray, np.ndarray]:
        with self._cap_lock:
            self._cap_on = False
            emg = np.concatenate(self._cap_emg) if self._cap_emg else np.zeros(0)
            eeg = np.concatenate(self._cap_eeg) if self._cap_eeg else np.zeros(0)
        return emg, eeg

    def poll(self) -> list[Event]:
        """取走上次呼叫之後累積的事件（依時間排序）。"""
        with self._lock:
            events = sorted(self._events, key=lambda ev: ev.t)
            self._events.clear()
        return events

    def _push(self, events: list[Event]) -> None:
        if events:
            with self._lock:
                self._events.extend(events)

    # ------------------------------------------------------------ 處理
    def step(self) -> None:
        """處理目前收到的所有資料。背景模式下自動呼叫；不開背景時由外部自己呼叫。"""
        t_now = now()
        s = self.state
        s.t = t_now
        if self.emg_source:
            for kind, t, payload in self.emg_source.read():
                if kind == "samples":
                    with self._cap_lock:
                        if self._cap_on:
                            self._cap_emg.append(np.array(payload, dtype=float, copy=True))
                    env = self.envelope.process(payload)
                    fs = self.emg_source.fs
                    self._push(self.clench.process(t, env, fs))
                    self._push([Event(RHYTHM_EVENT_NAMES.get(ev.type, ev.type), ev.t, ev.data)
                                for ev in self.clench_rhythm.process(t, env, fs)])
            s.emg_level = self.clench.level
            s.emg_active = self.clench.active
            s.emg_hold_s = self.clench.hold_s
            s.rhythm_level = self.clench_rhythm.level
            s.rhythm_active = self.clench_rhythm.active
            self._update_connection("emg", self.emg_source)
        if self.eeg_source:
            for kind, t, payload in self.eeg_source.read():
                if kind == "samples":
                    with self._cap_lock:
                        if self._cap_on:
                            self._cap_eeg.append(np.array(payload, dtype=float, copy=True))
                    blinks = self.blink.process(t, payload)
                    for ev in blinks:
                        if ev.type == "blink":
                            s.last_blink_t = ev.t
                    self._push(blinks)
                    if self.eeg_state:
                        for t_p, p in self.eeg_state.push(t, payload):
                            s.p_focus = p
                            self._push([Event("eeg_state", t_p, {"p_focus": p})])
                elif kind == "meta":
                    if "poor_signal" in payload:
                        s.eeg_poor_signal = payload["poor_signal"]
                    if "attention" in payload:
                        s.attention = payload["attention"]
                    if "meditation" in payload:
                        s.meditation = payload["meditation"]
            self._update_connection("eeg", self.eeg_source)

    def _update_connection(self, name: str, src: Source) -> None:
        connected = src.connected(self.connect_timeout_s)
        attr = f"{name}_connected"
        if connected != getattr(self.state, attr):
            setattr(self.state, attr, connected)
            self._push([Event("device", now(),
                              {"name": name, "connected": connected, "error": src.error})])
