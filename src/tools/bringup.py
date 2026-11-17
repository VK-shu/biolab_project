"""硬體健檢：接上裝置後先跑這支，確認訊號「有沒有、夠不夠、乾不乾淨」，再做校正。

    python -m src.tools.bringup --emg COM5 --eeg COM6
    python -m src.tools.bringup --emg COM5 --seconds 30
    python -m src.tools.bringup --sim                     # 沒有硬體時測流程

每個裝置錄 --seconds 秒（預設 20）。錄的時候頭環戴好、手臂放鬆、盡量不要動。
兩個裝置會同時錄，順便確認兩路藍牙一起傳時不會互相拖累。

檢查項目（結果分成「通過 / 注意 / 失敗」）：
    共同   實際取樣率是否接近設定值、掉包或檢查碼錯誤的比例、資料中斷（最長多久沒收到資料）、直線
    EMG    ADC 飽和、直流位準、60 Hz 雜訊佔比
    EEG    頭環回報的訊號品質、內建專注 / 放鬆值有沒有送來、振幅是否合理、60 Hz 雜訊、錄的期間眨了幾次眼
參考範圍取自實驗三自己錄的 BrainLink 資料（1-45 Hz 穩健標準差約 12 到 36、60 Hz 佔比低於 3%）。

原始訊號與報告存到 data/raw/bringup/<時間>_<裝置>.txt / .json。
"""
from __future__ import annotations

import argparse
import json
import time
from dataclasses import dataclass, field

import numpy as np
from scipy.signal import butter, sosfiltfilt, welch

from ..config import DATA_DIR, EEG_FS, EMG_FS
from ..processing.blink import BlinkDetector
from ..processing.emg import envelope_offline
from ..signals.base import Source
from ..signals.clock import now
from .common import add_device_args, build_sources

PASS, WARN, FAIL = "通過", "注意", "失敗"
_RANK = {PASS: 0, WARN: 1, FAIL: 2}


@dataclass
class Capture:
    """一個裝置在健檢期間收到的東西。"""
    name: str
    fs: float
    seconds: float
    x: np.ndarray
    gaps: list[float] = field(default_factory=list)      # 相鄰兩次收到資料的間隔（秒）
    meta: list[dict] = field(default_factory=list)
    dropped_bytes: int = 0                                # 健檢期間新增的掉包位元組
    bad_checksums: int = 0
    error: str | None = None


def _check(level: str, item: str, msg: str) -> dict:
    return {"level": level, "item": item, "message": msg}


def worst(checks: list[dict]) -> str:
    return max((c["level"] for c in checks), key=_RANK.get, default=PASS)


# ---------------------------------------------------------------- 共同檢查
def _common_checks(cap: Capture, bytes_per_sample: float) -> tuple[list[dict], dict]:
    n = len(cap.x)
    rate = n / cap.seconds if cap.seconds else 0.0
    ratio = rate / cap.fs if cap.fs else 0.0
    stats = {"samples": n, "rate_hz": rate, "rate_ratio": ratio}
    checks = []
    err = abs(ratio - 1.0)
    level = PASS if err <= 0.03 else WARN if err <= 0.10 else FAIL
    checks.append(_check(level, "取樣率", f"實際 {rate:.1f} Hz（設定 {cap.fs:.0f} Hz，差 {err:.1%}）"))

    drop_ratio = cap.dropped_bytes / max(1.0, n * bytes_per_sample + cap.dropped_bytes)
    stats["dropped_bytes"] = cap.dropped_bytes
    stats["drop_ratio"] = drop_ratio
    level = PASS if drop_ratio <= 0.005 else WARN if drop_ratio <= 0.03 else FAIL
    checks.append(_check(level, "掉包", f"丟掉 {cap.dropped_bytes} 位元組（{drop_ratio:.2%}）"))

    if cap.gaps:
        max_gap = float(np.max(cap.gaps))
        long_gaps = int(np.sum(np.asarray(cap.gaps) > 0.25))
    else:
        max_gap, long_gaps = float("inf"), 0
    stats["max_gap_s"] = max_gap
    stats["gaps_over_250ms"] = long_gaps
    level = PASS if max_gap <= 0.15 else WARN if max_gap <= 0.5 else FAIL
    checks.append(_check(level, "資料中斷", f"最長 {max_gap * 1000:.0f} 毫秒沒有收到資料，超過 250 毫秒的有 {long_gaps} 次"))

    if n and float(np.std(cap.x)) < 1.0:
        checks.append(_check(FAIL, "直線", "訊號幾乎沒有變化，裝置可能沒有真的在量（電路沒輸出、頭環沒開）"))
    return checks, stats


def _band_ratio(x: np.ndarray, fs: float, band: tuple[float, float], total: tuple[float, float]) -> float:
    x = np.asarray(x, float)
    if len(x) < fs:
        return float("nan")
    f, p = welch(x - x.mean(), fs=fs, nperseg=min(len(x), int(4 * fs)))
    num = p[(f >= band[0]) & (f <= band[1])].sum()
    den = p[(f >= total[0]) & (f <= total[1])].sum()
    return float(num / den) if den > 0 else float("nan")


def _band_rms(x: np.ndarray, fs: float, band: tuple[float, float]) -> float:
    x = np.asarray(x, float)
    if len(x) < fs:
        return float("nan")
    f, p = welch(x - x.mean(), fs=fs, nperseg=min(len(x), int(4 * fs)))
    return float(np.sqrt(p[(f >= band[0]) & (f <= band[1])].sum() * (f[1] - f[0])))


# ---------------------------------------------------------------- EMG
def analyze_emg(cap: Capture) -> dict:
    checks, stats = _common_checks(cap, bytes_per_sample=3.0)
    x = np.asarray(cap.x, float)
    if len(x):
        sat = float(np.mean((x >= 1020) | (x <= 3)))
        stats["saturation"] = sat
        level = PASS if sat == 0 else WARN if sat < 0.001 else FAIL
        checks.append(_check(level, "飽和", f"{sat:.2%} 的點碰到 ADC 上下限" + ("" if sat == 0 else "，請降低電路增益")))
        mean = float(np.mean(x))
        stats["dc_level"] = mean
        level = PASS if 150 <= mean <= 873 else WARN
        checks.append(_check(level, "直流位準", f"平均 ADC {mean:.0f}（0-1023）"
                             + ("" if level == PASS else "，太靠近上下限，握拳時容易飽和，檢查偏壓")))
        # 放鬆時訊號本來就很小，60 Hz 的「比例」容易偏高，所以同時看絕對大小（ADC 單位）
        mains = _band_ratio(x, cap.fs, (57, 63), (20, min(124, cap.fs / 2 - 1)))
        mains_rms = _band_rms(x, cap.fs, (57, 63))
        stats["mains_ratio"] = mains
        stats["mains_rms_adc"] = mains_rms
        if np.isfinite(mains):
            level = WARN if (mains_rms > 10 and mains > 0.3) else PASS
            checks.append(_check(level, "60 Hz 雜訊", f"約 {mains_rms:.1f} ADC（佔 20 Hz 以上能量的 {mains:.0%}）"
                                 + ("" if level == PASS else "，偏高，檢查參考電極、接地與導線是否纏在一起")))
        if len(x) > cap.fs:
            env = envelope_offline(x, cap.fs)[int(0.5 * cap.fs):]
            stats["rest_envelope_median"] = float(np.median(env))
            stats["rest_envelope_noise"] = float(1.4826 * np.median(np.abs(env - np.median(env))))
    return {"device": "emg", "level": worst(checks), "checks": checks, "stats": stats}


# ---------------------------------------------------------------- EEG
def analyze_eeg(cap: Capture) -> dict:
    # ThinkGear 每個原始點是一個 8 位元組的封包，掉包比例用這個估
    checks, stats = _common_checks(cap, bytes_per_sample=8.0)
    stats["bad_checksums"] = cap.bad_checksums
    if cap.bad_checksums:
        ratio = cap.bad_checksums / max(1, len(cap.x) + cap.bad_checksums)
        level = WARN if ratio <= 0.03 else FAIL
        checks.append(_check(level, "檢查碼錯誤", f"{cap.bad_checksums} 個封包（{ratio:.2%}）"))

    quality = [m["poor_signal"] for m in cap.meta if "poor_signal" in m]
    stats["poor_signal"] = quality
    if not quality:
        checks.append(_check(WARN, "訊號品質", "沒有收到訊號品質（模組沒送，或格式和預期不同）"))
    else:
        good = float(np.mean(np.asarray(quality) == 0))
        last = quality[-1]
        level = PASS if good >= 0.9 and last == 0 else FAIL if np.median(quality) >= 200 else WARN
        checks.append(_check(level, "訊號品質", f"{good:.0%} 的回報是 0（最好），最後一次是 {last}"
                             + ("" if level == PASS else "；200 代表沒戴好，請調整頭環讓電極貼緊額頭")))
    att = [m["attention"] for m in cap.meta if "attention" in m]
    med = [m["meditation"] for m in cap.meta if "meditation" in m]
    stats["attention"] = att
    stats["meditation"] = med
    if att and med:
        checks.append(_check(PASS, "內建專注 / 放鬆值", f"收到 {len(att)} 筆專注、{len(med)} 筆放鬆（備案可用）"))
    else:
        checks.append(_check(WARN, "內建專注 / 放鬆值", "沒有收到，備案（改用內建值）不能用"))

    x = np.asarray(cap.x, float)
    if len(x) > 2 * cap.fs:
        sat = float(np.mean(np.abs(x) >= 2047))
        stats["saturation"] = sat
        if sat > 0.01:
            checks.append(_check(WARN, "飽和", f"{sat:.1%} 的點碰到上下限，頭環可能沒戴好或人在動"))
        y = sosfiltfilt(butter(4, (1.0, 45.0), btype="bandpass", fs=cap.fs, output="sos"), x - x.mean())
        rstd = float(1.4826 * np.median(np.abs(y - np.median(y))))
        stats["robust_std_1_45hz"] = rstd
        level = PASS if 5 <= rstd <= 120 else WARN
        checks.append(_check(level, "振幅", f"1-45 Hz 穩健標準差 {rstd:.1f}（實驗三約 12 到 36）"
                             + ("" if level == PASS else "，和平常差很多，確認電極有貼到皮膚、人沒有在動")))
        mains = _band_ratio(x, cap.fs, (58, 62), (1, 100))
        stats["mains_ratio"] = mains
        if np.isfinite(mains):
            level = PASS if mains <= 0.1 else WARN
            checks.append(_check(level, "60 Hz 雜訊", f"佔 1-100 Hz 能量的 {mains:.1%}（實驗三低於 3%）"
                                 + ("" if level == PASS else "，偏高，遠離充電器與延長線再試一次")))
        det = BlinkDetector(cap.fs)
        blinks = [e for e in det.process(0.0, x) if e.type == "blink"]
        stats["blinks"] = len(blinks)
        checks.append(_check(PASS, "眨眼", f"錄的期間偵測到 {len(blinks)} 次眨眼"
                             f"（約每分鐘 {len(blinks) / cap.seconds * 60:.0f} 次，自動閾值，只供參考）"))
    return {"device": "eeg", "level": worst(checks), "checks": checks, "stats": stats}


# ---------------------------------------------------------------- 錄音
def capture(sources: list[Source], seconds: float, wait_s: float = 8.0) -> dict[str, Capture]:
    """同時錄所有來源。先等每個來源都開始送資料（最多 wait_s 秒），再正式計時。"""
    for src in sources:
        src.start()
    t_wait = now() + wait_s
    started: set[str] = set()
    while len(started) < len(sources) and now() < t_wait:
        for src in sources:
            if any(kind == "samples" for kind, _, _ in src.read()):
                started.add(src.name)
        time.sleep(0.02)

    caps = {src.name: Capture(src.name, src.fs, seconds, np.zeros(0)) for src in sources}
    chunks: dict[str, list[np.ndarray]] = {src.name: [] for src in sources}
    last_arrival: dict[str, float | None] = {src.name: None for src in sources}
    drop0 = {src.name: src.dropped_bytes for src in sources}
    bad0 = {src.name: getattr(src, "bad_checksums", 0) for src in sources}
    for src in sources:
        src.read()                                       # 從這裡開始算
    t0 = now()
    while now() - t0 < seconds:
        for src in sources:
            items = src.read()
            if not items:
                continue
            t = now()
            cap = caps[src.name]
            got = False
            for kind, _, payload in items:
                if kind == "samples":
                    chunks[src.name].append(payload)
                    got = True
                elif kind == "meta":
                    cap.meta.append(payload)
            if got:
                prev = last_arrival[src.name]
                cap.gaps.append(t - (prev if prev is not None else t0))
                last_arrival[src.name] = t
        time.sleep(0.005)
    t_end = now()
    for src in sources:
        cap = caps[src.name]
        cap.seconds = t_end - t0
        if last_arrival[src.name] is not None:
            cap.gaps.append(t_end - last_arrival[src.name])
        cap.x = np.concatenate(chunks[src.name]) if chunks[src.name] else np.zeros(0)
        cap.dropped_bytes = src.dropped_bytes - drop0[src.name]
        cap.bad_checksums = getattr(src, "bad_checksums", 0) - bad0[src.name]
        cap.error = src.error
        src.stop()
    return caps


def report_text(result: dict) -> str:
    lines = [f"== {result['device'].upper()}：{result['level']} =="]
    for c in result["checks"]:
        lines.append(f"  [{c['level']}] {c['item']}：{c['message']}")
    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--seconds", type=float, default=20.0, help="錄幾秒（預設 20）")
    ap.add_argument("--no-save", action="store_true", help="不存原始訊號與報告")
    args = ap.parse_args()
    emg, eeg = build_sources(args, synth_eeg=True)
    sources = [s for s in (emg, eeg) if s is not None]
    if not sources:
        raise SystemExit("請指定 --emg、--eeg 或 --sim")
    names = "、".join(s.name.upper() for s in sources)
    print(f"健檢 {names}：先等裝置開始送資料，再錄 {args.seconds:.0f} 秒。頭環戴好、手臂放鬆、不要動。")
    caps = capture(sources, args.seconds)

    stamp = time.strftime("%Y%m%d_%H%M%S")
    out_dir = DATA_DIR / "raw" / "bringup"
    overall = PASS
    for name, cap in caps.items():
        if not len(cap.x):
            print(f"\n== {name.upper()}：{FAIL} ==\n  完全沒有收到資料。{cap.error or '確認 COM 埠是「傳出」的那個、裝置有開、沒有別的程式占用'}")
            overall = FAIL
            continue
        result = (analyze_emg if name == "emg" else analyze_eeg)(cap)
        if cap.error:
            result["checks"].append(_check(FAIL, "連線錯誤", cap.error))
            result["level"] = FAIL
        print("\n" + report_text(result))
        overall = max(overall, result["level"], key=_RANK.get)
        if not args.no_save:
            out_dir.mkdir(parents=True, exist_ok=True)
            np.savetxt(out_dir / f"{stamp}_{name}.txt", cap.x, fmt="%d")
            meta = {"time": stamp, "seconds": cap.seconds, "fs": cap.fs, "port": getattr(args, name, None),
                    **result}
            (out_dir / f"{stamp}_{name}.json").write_text(
                json.dumps(meta, ensure_ascii=False, indent=1, default=float), encoding="utf-8")
    print(f"\n整體：{overall}" + ("" if args.no_save else f"（原始訊號與報告存在 {out_dir}）"))
    if overall == PASS:
        print("下一步：python -m src.calibration.run --name 代號 " + " ".join(
            f"--{s.name} {getattr(args, s.name)}" for s in sources if getattr(args, s.name, None)))


if __name__ == "__main__":
    main()
