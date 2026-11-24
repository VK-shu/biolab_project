"""從音樂盒音檔排譜：單拍為主，少數段落連打，長音只留幾段。

    python -m rhythm_game.make_track

大部分判定是單一下的齒音。少數樂句改用更密的齒音，變成連續單拍。
整首只留三段短的連續震動。沒有另外疊鼓。
"""
from __future__ import annotations

import json
import statistics
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, find_peaks, sosfiltfilt

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
LEAD_S = 2.0
PHRASE_GAP_S = 1.8
DENSE_GAP_S = 0.48     # 連打間隔。要留得下稍晚仍算打中的判定窗
WINDOW_EARLY = 0.24     # 可以早多少
WINDOW_LATE = 0.40      # 肌電會晚到，晚一點仍算打中
DENSE_CLEAR_S = 0.50
MIN_TAP_GAP_S = 0.45   # 兩個單拍起點太近（小於此）就去掉後面那一拍，避免連續的拍擠在一起
HOLD_COUNT = 3
HOLD_BEATS = 2


def find_track() -> Path:
    matches = sorted(ROOT.glob("Chloe*.wav"))
    if not matches:
        raise SystemExit("找不到 rhythm_game/Chloe*.wav")
    return matches[0]


def load_mono(path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path)) as handle:
        sr = handle.getframerate()
        channels = handle.getnchannels()
        frames = handle.readframes(handle.getnframes())
    samples = np.frombuffer(frames, dtype=np.int16).astype(np.float64) / 32768.0
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    return samples, sr


def _novelty(samples: np.ndarray, sr: int) -> tuple[np.ndarray, float]:
    step = max(1, int(sr / 8000))
    y = samples[::step]
    fs = sr / step
    high = sosfiltfilt(butter(2, 700, btype="highpass", fs=fs, output="sos"), y)
    env = sosfiltfilt(butter(2, 20, btype="lowpass", fs=fs, output="sos"), np.abs(high))
    novelty = np.maximum(np.diff(env, prepend=env[0]), 0)
    return novelty, fs


def _peaks(novelty: np.ndarray, fs: float, height_frac: float, min_gap: float) -> list[float]:
    height = height_frac * float(np.max(novelty))
    peaks, _ = find_peaks(novelty, height=height, distance=int(min_gap * fs))
    return [float(p / fs) for p in peaks if p / fs >= LEAD_S]


def phrase_groups(times: list[float]) -> list[list[float]]:
    groups: list[list[float]] = [[times[0]]]
    for t in times[1:]:
        if t - groups[-1][-1] < PHRASE_GAP_S:
            groups[-1].append(t)
        else:
            groups.append([t])
    return groups


def _dense_bursts(accents: list[float], holds: list[dict]) -> list[list[float]]:
    """連打只放在清楚音效上，不拿很弱、沒對到拍的齒音來排。"""
    candidates: list[tuple[float, float, list[float]]] = []
    for t0 in accents:
        local = [t for t in accents if t0 <= t <= t0 + 3.4 and not _covered(t, holds)]
        picked: list[float] = []
        for t in local:
            if picked and t - picked[-1] < DENSE_GAP_S:
                continue
            picked.append(t)
            if len(picked) == 8:
                break
        if len(picked) < 4:
            continue
        gaps = [b - a for a, b in zip(picked, picked[1:])]
        median = sorted(gaps)[len(gaps) // 2]
        candidates.append((median, picked[0], picked))
    candidates.sort(key=lambda item: (item[0], item[1]))
    chosen: list[tuple[float, float]] = []
    bursts: list[list[float]] = []
    for _median, _start, picked in candidates:
        span = (picked[0], picked[-1])
        if any(not (span[1] < a - 0.4 or span[0] > b + 0.4) for a, b in chosen):
            continue
        chosen.append(span)
        bursts.append(picked)
        if len(bursts) == 3:
            break
    return bursts


def _covered(t: float, holds: list[dict]) -> bool:
    return any(h["t"] - 0.12 <= t <= h["t"] + h["dur"] + 0.12 for h in holds)


def _pulse(strong: list[float]) -> tuple[float, float]:
    gaps = [b - a for a, b in zip(strong, strong[1:]) if 1.2 < b - a < 1.8]
    period = float(statistics.median(gaps))
    phase = float(statistics.median(t % period for t in strong))
    return period, phase


def _snap(grid_t: float, ticks: list[float], tol: float = 0.07) -> float | None:
    if not ticks:
        return None
    best = min(ticks, key=lambda x: abs(x - grid_t))
    if abs(best - grid_t) <= tol:
        return best
    return None


def _loose_fills(strong: list[float], accents: list[float], holds: list[dict], taps: list[float]) -> list[float]:
    """鬆的 1.5 秒空檔裡，只補有實際音效、而且落在重拍、弱拍或四分拍上的音。"""
    period, phase = _pulse(strong)
    step = period / 4
    walls = sorted(taps + [h["t"] for h in holds] + [h["t"] + h["dur"] for h in holds])
    added: list[float] = []

    def free(t: float) -> bool:
        if _covered(t, holds):
            return False
        if any(abs(t - o) < 0.32 for o in walls):
            return False
        if any(abs(t - o) < 0.32 for o in added):
            return False
        return True

    grid = phase
    while grid < strong[0]:
        grid += step
    last = strong[-1] + step
    while grid < last:
        prev = max((o for o in walls if o < grid), default=None)
        nxt = min((o for o in walls if o > grid), default=None)
        if prev is not None and nxt is not None and nxt - prev >= 1.15 and prev + 0.28 < grid < nxt - 0.28:
            hit = _snap(grid, accents, 0.07)
            if hit is not None and free(hit):
                added.append(hit)
        grid += step
    return added


def build_cues(strong: list[float], accents: list[float]) -> list[dict]:
    """單拍為主。較長的樂句裡抽三段改成短按住，另外挑幾段改成較密的連打。"""
    groups = [g for g in phrase_groups(strong) if len(g) >= 2]
    hold_groups = [g for g in groups if len(g) >= 4]
    if len(hold_groups) > HOLD_COUNT:
        step = len(hold_groups) / HOLD_COUNT
        hold_groups = [hold_groups[int((i + 0.5) * step)] for i in range(HOLD_COUNT)]
    holds: list[dict] = []
    for group in hold_groups:
        sl = group[:HOLD_BEATS]
        nxt = group[HOLD_BEATS] if len(group) > HOLD_BEATS else None
        dur = sl[-1] - sl[0] + 0.40
        if nxt is not None:
            dur = min(dur, nxt - sl[0] - 0.30)
        holds.append({"t": round(sl[0], 3), "kind": "hold", "beats": HOLD_BEATS, "dur": round(max(dur, 0.9), 3)})

    taps: list[float] = [t for t in strong if not _covered(t, holds)]
    bursts = _dense_bursts(accents, holds)
    dense_times = [t for burst in bursts for t in burst]
    taps = [t for t in taps if all(abs(t - d) >= DENSE_CLEAR_S for d in dense_times)]
    taps.extend(dense_times)
    fills = _loose_fills(strong, accents, holds, taps)
    taps.extend(fills)
    cues = [{"t": round(t, 3), "kind": "tap"} for t in taps]
    cues.extend(holds)
    cues.sort(key=lambda c: c["t"])
    _tag_alignment(cues, strong, accents)
    cues = [c for c in cues if c["kind"] != "tap" or not c.get("off")]
    cues = _thin_close_taps(cues)
    _assign_windows(cues)
    return cues


def _thin_close_taps(cues: list[dict]) -> list[dict]:
    """與前一個保留下來的判定太近的單拍（間隔 < MIN_TAP_GAP_S）直接去掉。長拍算到它結束的時間。"""
    kept: list[dict] = []
    for cue in cues:
        if cue["kind"] == "tap" and kept:
            prev = kept[-1]
            prev_end = prev["t"] + prev.get("dur", 0.0)
            if cue["t"] - prev_end < MIN_TAP_GAP_S:
                continue
        kept.append(cue)
    return kept


def _assign_windows(cues: list[dict]) -> None:
    """一般拍可以早 0.24 秒、晚 0.40 秒。兩拍太近時，把中間的空檔多分給『晚』的那一側。"""
    early = [WINDOW_EARLY] * len(cues)
    late = [WINDOW_LATE] * len(cues)
    for i in range(len(cues) - 1):
        gap = cues[i + 1]["t"] - (cues[i]["t"] + cues[i].get("dur", 0.0))
        budget = gap - 0.04
        if budget < 0.2:
            a_late = max(0.1, budget * 0.62)
        else:
            a_late = min(WINDOW_LATE, budget * 0.62)
        b_early = min(WINDOW_EARLY, max(0.1, budget - a_late))
        if cues[i]["kind"] == "tap":
            late[i] = min(late[i], a_late)
        if cues[i + 1]["kind"] == "tap":
            early[i + 1] = min(early[i + 1], b_early)
    for i, cue in enumerate(cues):
        if cue["kind"] != "tap":
            continue
        cue["early"] = round(early[i], 3)
        cue["late"] = round(late[i], 3)
        cue["window"] = round(max(early[i], late[i]), 3)


def _tag_alignment(cues: list[dict], strong: list[float], accents: list[float], tol: float = 0.08) -> None:
    """沒有落在重拍或清楚音效上的拍，標成 off，畫面用另一個顏色。"""
    pool = strong + accents
    for cue in cues:
        nearest = min(pool, key=lambda x: abs(x - cue["t"]))
        if abs(nearest - cue["t"]) > tol:
            cue["off"] = True


def main() -> None:
    path = find_track()
    samples, sr = load_mono(path)
    novelty, fs = _novelty(samples, sr)
    strong = _peaks(novelty, fs, 0.35, 0.85)
    accents = _peaks(novelty, fs, 0.10, 0.30)
    if len(strong) < 20:
        raise SystemExit(f"強音太少（{len(strong)}），沒辦法排譜")
    cues = build_cues(strong, accents)
    duration = len(samples) / sr

    def left(c: dict) -> float:
        return c["t"] - c.get("early", WINDOW_EARLY) if c["kind"] == "tap" else c["t"]

    def right(c: dict) -> float:
        return c["t"] + c.get("late", WINDOW_LATE) if c["kind"] == "tap" else c["t"] + c.get("dur", 0.0)

    for a, b in zip(cues, cues[1:]):
        if right(a) > left(b) + 1e-6:
            raise SystemExit(f"判定重疊：{a} 與 {b}")
    if cues[-1]["t"] > duration:
        raise SystemExit("最後一個判定超出曲長")
    taps = sum(1 for c in cues if c["kind"] == "tap")
    holds = [c for c in cues if c["kind"] == "hold"]
    payload = {
        "title": "Chloe's Lullaby",
        "audio": "/track",
        "window_s": WINDOW_LATE,
        "hold_need_s": 0.65,
        "hold_on": 0.42,
        "hold_off": 0.22,
        "pass_accuracy": 0.75,
        "miss_penalty": 1,
        "cues": cues,
        "note": "單拍可早 0.24 秒、晚 0.40 秒。連打只放在清楚音效或重音上。完全沒對到拍才倒扣。",
    }
    (WEB / "beats.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    tap_times = [c["t"] for c in cues if c["kind"] == "tap"]
    gaps = [b - a for a, b in zip(tap_times, tap_times[1:])]
    dense_gaps = [g for g in gaps if g <= 0.45]
    print(f"{path.name}：{duration:.1f} 秒，單拍 {taps}，連續震動 {len(holds)}")
    for cue in holds:
        print(f"  按住 {cue['beats']} 拍  {cue['t']:.2f}s 起，{cue['dur']:.2f} 秒")
    if dense_gaps:
        print(f"連打間隔：最短 {min(dense_gaps):.2f}s，0.45 秒以內共 {len(dense_gaps)} 個")
    off = sum(1 for c in cues if c.get("off"))
    print(f"沒對上重拍或清楚音效：{off}")
    print(f"寫入 {WEB / 'beats.json'}")


if __name__ == "__main__":
    main()
