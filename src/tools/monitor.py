"""文字版即時監看：確認訊號有進來、判定是否合理。

    python -m src.tools.monitor --sim
    python -m src.tools.monitor --emg COM5
    python -m src.tools.monitor --emg COM5 --eeg COM6 --profile yyc

每 0.2 秒印一行目前狀態，有事件（握拳、眨眼）時另外印一行。
還沒校正時 EMG 的握力比例沒有意義（請先跑 python -m src.calibration.run）。
"""
from __future__ import annotations

import argparse
import time

from .common import add_device_args, build_hub
from ..signals.clock import now


def bar(value: float, width: int = 20) -> str:
    n = int(max(0.0, min(1.0, value)) * width)
    return "#" * n + "." * (width - n)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--seconds", type=float, default=0, help="跑幾秒後自動結束（0 = 一直跑）")
    args = ap.parse_args()
    hub = build_hub(args).start()
    t0 = now()
    if hub.eeg_source is not None and hasattr(hub.eeg_source, "using_official"):
        src = hub.eeg_source
        if src.using_official:
            print("[BrainLink] 使用官方 BrainLinkParser SDK")
        else:
            print(f"[BrainLink] 官方 SDK 載入失敗，退回自寫 parser。原因：{src.import_error}")
    print("按 Ctrl+C 結束")
    try:
        while not args.seconds or now() - t0 < args.seconds:
            for ev in hub.poll():
                if ev.type == "eeg_state":
                    continue
                detail = ", ".join(f"{k}={v:.2f}" if isinstance(v, float) else f"{k}={v}" for k, v in ev.data.items())
                print(f"  >> {ev.type:12s} t={ev.t - t0:7.2f}s  {detail}")
            s = hub.state
            parts = [f"{now() - t0:6.1f}s"]
            if hub.emg_source:
                src = hub.emg_source
                parts.append(f"EMG[{'ok' if s.emg_connected else '--'}] {bar(s.emg_level)} {s.emg_level:5.2f}"
                             f" {'握' if s.emg_active else ' '} {s.emg_hold_s:4.1f}s n={src.total_samples} 丟={src.dropped_bytes}")
            if hub.eeg_source:
                src = hub.eeg_source
                p = "  -- " if s.p_focus is None else f"{s.p_focus:5.2f}"
                q = "" if s.eeg_poor_signal is None else f" 品質={s.eeg_poor_signal}"
                parts.append(f"EEG[{'ok' if s.eeg_connected else '--'}] 專注 {bar(s.p_focus or 0.0)} {p}{q} n={src.total_samples}")
            print(" | ".join(parts))
            for src in (hub.emg_source, hub.eeg_source):
                if src and src.error:
                    print(f"  !! {src.name} 連線錯誤：{src.error}")
                    src.error = None
            time.sleep(0.2)
    except KeyboardInterrupt:
        pass
    finally:
        hub.stop()


if __name__ == "__main__":
    main()
