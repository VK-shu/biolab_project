"""各支工具共用的指令列參數與建立訊號來源的程式。"""
from __future__ import annotations

import argparse
import time

import numpy as np

from ..calibration.profile import Profile
from ..config import COURSE_DATASET, DEFAULT_EEG_MODEL, EMG_BAUD
from ..hub.hub import SignalHub
from ..processing.eeg_state import LinearModel
from ..signals.base import Source
from ..signals.clock import now


def add_device_args(ap: argparse.ArgumentParser) -> None:
    ap.add_argument("--emg", metavar="COM埠", help="EMG 藍牙序列埠，例如 COM5")
    ap.add_argument("--emg-baud", type=int, default=EMG_BAUD,
                    help=f"EMG 藍牙的鮑率（預設 {EMG_BAUD}）。改了要同時改韌體的 BT_BAUD，並用 AT 指令設定 HC-05")
    ap.add_argument("--eeg", metavar="COM埠", help="BrainLink 藍牙序列埠，例如 COM6")
    ap.add_argument("--sim", action="store_true", help="沒有硬體時用模擬訊號（EMG 每 3 秒握一次；EEG 重播課程資料集）")
    ap.add_argument("--profile", help="個人校正檔的名字或路徑（data/profiles/<名字>.json）")
    ap.add_argument("--model", default=str(DEFAULT_EEG_MODEL), help="EEG 通用模型路徑")


def build_sources(args, synth_eeg: bool = False) -> tuple[Source | None, Source | None]:
    """synth_eeg=True：模擬時用合成腦波（可切換狀態、觸發眨眼），否則重播課程資料集。"""
    emg = eeg = None
    if args.emg:
        from ..signals.emg_serial import EmgSerialSource
        emg = EmgSerialSource(args.emg, baud=getattr(args, "emg_baud", EMG_BAUD))
    if args.eeg:
        from ..signals.brainlink import BrainLinkSource
        eeg = BrainLinkSource(args.eeg)
    if args.sim:
        from ..signals.sim import ReplayEegSource, SimEegSource, SimEmgSource
        if emg is None:
            emg = SimEmgSource(period_s=3.0, clench_s=0.5)
        if eeg is None:
            files = sorted(COURSE_DATASET.glob("S01/S01_[12]_*.txt"))
            eeg = ReplayEegSource(files) if files and not synth_eeg else SimEegSource()
    return emg, eeg


def build_hub(args, synth_eeg: bool = False) -> SignalHub:
    emg, eeg = build_sources(args, synth_eeg)
    if emg is None and eeg is None:
        raise SystemExit("請指定 --emg、--eeg 或 --sim 至少一個")
    profile = Profile.load(args.profile) if args.profile else None
    model = None
    try:
        model = LinearModel.load(args.model)
    except FileNotFoundError:
        print(f"[提醒] 找不到 EEG 模型 {args.model}，先不做放鬆 / 專注判定（可執行 python -m src.tools.train_eeg 產生）")
    if profile is None and args.sim:
        # 模擬訊號沒有指定校正檔時，自動用合成資料算一份（只存在記憶體），不必先跑校正
        from ..calibration.sim_profile import make_sim_profile
        from ..signals.sim import SimEegSource, SimEmgSource
        profile = make_sim_profile(model, emg=isinstance(emg, SimEmgSource), eeg=isinstance(eeg, SimEegSource))
    return SignalHub(emg, eeg, profile, model)


def record(source: Source, seconds: float, settle_s: float = 0.0) -> np.ndarray:
    """從一個已經 start() 的來源錄 seconds 秒，回傳原始取樣點。settle_s：先丟掉前幾秒。"""
    source.read()                                   # 清掉之前累積的資料
    if settle_s:
        time.sleep(settle_s)
        source.read()
    need = int(seconds * source.fs)
    chunks: list[np.ndarray] = []
    got = 0
    t_end = now() + seconds * 1.5 + 3.0  # 最多多等一點，裝置沒資料就放棄
    while got < need and now() < t_end:
        for kind, _, payload in source.read():
            if kind == "samples":
                chunks.append(payload)
                got += len(payload)
        time.sleep(0.02)
    if got < need * 0.9:
        raise RuntimeError(f"{source.name} 只收到 {got} 點（預期 {need} 點），請檢查連線。{source.error or ''}")
    return np.concatenate(chunks)[:need]


def beep() -> None:
    """提示音（閉眼錄音結束時用）。Windows 用 winsound，其他系統用終端機鈴聲。"""
    try:
        import winsound
        winsound.Beep(880, 300)
    except Exception:
        print("\a", end="", flush=True)
