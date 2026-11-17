"""眨眼實驗：決定眨眼指令要用「單次用力眨」還是「連眨兩次」，以及閾值要設多少。

    python -m src.tools.blink_study --eeg COM6 --subject p01            # 錄音 + 分析（約 3 分鐘）
    python -m src.tools.blink_study --eeg COM6 --subject p01 --long     # 多錄一段「閉眼半秒」
    python -m src.tools.blink_study --analyze data/raw/blink/p01_20261118_143000   # 只重新分析
    python -m src.tools.blink_study --analyze <資料夾> --apply p01      # 把建議的閾值寫進校正檔 p01
    python -m src.tools.blink_study --sim --subject sim --no-prompt    # 沒有硬體時測流程

錄四段（每段開始前按 Enter）：
    natural  自然看螢幕 60 秒，不要刻意忍住眨眼          -> 自然眨眼會誤觸發幾次
    strong   聽到嗶聲就用力眨一下，共 10 下（每 3 秒）     -> 單次用力眨抓不抓得到
    double   聽到嗶聲就快速連眨兩下，共 10 下（每 3 秒）   -> 連眨抓不抓得到
    long     （加 --long 才錄）聽到嗶聲閉眼約半秒再張開    -> 給之後設計「閉久一點」的指令參考
分析：用一串不同的閾值重跑眨眼偵測器，列出每個閾值下
    自然眨眼每分鐘誤觸發幾次（單眨、連眨分開算）、用力眨的命中率、連眨的命中率，
再挑出「命中率至少 90%、誤觸發最少」的設定。兩種都達不到時，建議密碼題改用自動輪播。
原始訊號與結果存到 data/raw/blink/<受試者>_<時間>/。
"""
from __future__ import annotations

import argparse
import json
import threading
import time
from pathlib import Path

import numpy as np
from scipy.signal import find_peaks

from ..config import DATA_DIR, EEG_FS
from ..processing.blink import BlinkDetector, blink_filter
from ..signals.clock import now
from .common import add_device_args, beep, build_sources

SEGMENTS = {
    "natural": "看著螢幕，像平常一樣就好，不用刻意忍住眨眼",
    "strong": "聽到嗶聲（或看到 ●）就用力眨一下眼睛",
    "double": "聽到嗶聲（或看到 ●）就快速連眨兩下",
    "long": "聽到嗶聲（或看到 ●）就閉上眼睛約半秒再張開",
}
HIT_WINDOW = (0.1, 2.0)        # 提示後幾秒內出現才算回應這次提示
K_LIST = (4, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100)
MIN_HIT = 0.9


# ---------------------------------------------------------------- 分析
def _detect(x: np.ndarray, fs: float, thr: float, polarity: int) -> list:
    det = BlinkDetector(fs, threshold=thr, polarity=polarity)
    return det.process(0.0, np.asarray(x, float))


def _hits(times: list[float], prompts: list[float], window=HIT_WINDOW) -> tuple[int, int]:
    """回傳 (有回應的提示數, 不屬於任何提示的事件數)。"""
    used = set()
    hit = 0
    for p in prompts:
        inside = [i for i, t in enumerate(times) if p + window[0] <= t <= p + window[1] and i not in used]
        if inside:
            hit += 1
            used.update(inside)
    return hit, len(times) - len(used)


def _polarity(x: np.ndarray, fs: float, sigma: float, n: int) -> int:
    """和校正一樣：看用力眨那段，哪個方向的大峰比較多、比較高。"""
    y = blink_filter(x, fs)[int(0.5 * fs):]
    best = None
    for sign in (1, -1):
        _, props = find_peaks(sign * y, height=4 * sigma, distance=int(0.25 * fs))
        heights = np.sort(props["peak_heights"])[::-1][:n]
        key = (len(heights), float(np.median(heights)) if len(heights) else 0.0)
        if best is None or key > best[1]:
            best = (sign, key)
    return best[0]


def analyze_session(segments: dict[str, tuple[np.ndarray, list[float]]], fs: float = EEG_FS) -> dict:
    """segments：名稱 -> (原始訊號, 提示時間列表〔秒，從這段開始算〕)。natural 必須有。"""
    nat_x, _ = segments["natural"]
    nat_min = len(nat_x) / fs / 60.0
    y_nat = blink_filter(nat_x, fs)[int(0.5 * fs):]
    sigma = float(1.4826 * np.median(np.abs(y_nat - np.median(y_nat))))
    strong = segments.get("strong")
    polarity = _polarity(strong[0], fs, sigma, len(strong[1])) if strong else 0

    # 峰值分布：用很低的閾值抓出所有脈衝，比較自然眨與刻意眨的大小
    low = 4.0 * sigma
    peaks = {}
    for name, (x, prompts) in segments.items():
        evs = [e for e in _detect(x, fs, low, polarity) if e.type == "blink"]
        if name == "natural":
            vals = [e.data["strength"] * low for e in evs]
        else:                                           # 每個提示取窗內最大的那個
            vals = []
            for p in prompts:
                inside = [e.data["strength"] * low for e in evs if p + HIT_WINDOW[0] <= e.t <= p + HIT_WINDOW[1]]
                if inside:
                    vals.append(max(inside))
        peaks[name] = ({"n": len(vals), "p10": float(np.percentile(vals, 10)), "median": float(np.median(vals)),
                        "p90": float(np.percentile(vals, 90))} if vals else {"n": 0})

    def evaluate(thr: float) -> dict:
        row = {"k": thr / sigma, "threshold": thr}
        evs = _detect(nat_x, fs, thr, polarity)
        row["natural_blink_per_min"] = sum(e.type == "blink" for e in evs) / nat_min
        row["natural_double_per_min"] = sum(e.type == "double_blink" for e in evs) / nat_min
        for name, etype in (("strong", "blink"), ("double", "double_blink"), ("long", "blink")):
            if name not in segments:
                continue
            x, prompts = segments[name]
            evs = _detect(x, fs, thr, polarity)
            hit, extra = _hits([e.t for e in evs if e.type == etype], prompts)
            row[f"{name}_hit"] = hit / max(1, len(prompts))
            row[f"{name}_extra"] = extra
            if name == "long":
                durs = [e.data["duration"] for e in evs if e.type == "blink"]
                row["long_duration_median"] = float(np.median(durs)) if durs else None
        return row

    rows = [evaluate(k * sigma) for k in K_LIST]

    def pick(hit_key: str, false_key: str) -> dict | None:
        """命中率夠的閾值裡，誤觸發最少的那一段；取那一段的中間（幾何平均），兩邊都留餘裕。"""
        ok = [r for r in rows if r.get(hit_key, 0) >= MIN_HIT]
        if not ok:
            return None
        best = min(r[false_key] for r in ok)
        zone = [r["threshold"] for r in ok if r[false_key] <= best + 0.25]
        row = evaluate(float(np.sqrt(min(zone) * max(zone))))
        if row.get(hit_key, 0) < MIN_HIT or row[false_key] > best + 0.25:
            row = evaluate(min(zone))
        return row

    single = pick("strong_hit", "natural_blink_per_min") if strong else None
    double = pick("double_hit", "natural_double_per_min") if "double" in segments else None
    options = []
    if single:
        options.append(("single", single["natural_blink_per_min"], single))
    if double:
        options.append(("double", double["natural_double_per_min"], double))
    # 每分鐘誤觸發低於 1 次才算能用；兩種都能用時選誤觸發較少的
    usable = [o for o in options if o[1] <= 1.0]
    if usable:
        kind, false_rate, row = min(usable, key=lambda o: o[1])
        rec = {"command": kind, "threshold": row["threshold"], "polarity": polarity, "k": row["k"],
               "false_per_min": false_rate, "hit": row["strong_hit" if kind == "single" else "double_hit"]}
    else:
        rec = {"command": "cycle", "threshold": None, "polarity": polarity,
               "reason": "單眨與連眨都無法同時做到命中率 90% 以上、誤觸發每分鐘 1 次以下"}
    return {"fs": fs, "sigma": sigma, "polarity": polarity, "peaks": peaks, "table": rows,
            "single": single, "double": double, "recommendation": rec}


def report_text(res: dict) -> str:
    lines = [f"雜訊（濾波後穩健標準差）σ = {res['sigma']:.1f}，眨眼主要方向 {'+' if res['polarity'] >= 0 else '-'}"]
    names = {"natural": "自然眨眼", "strong": "用力眨", "double": "連眨（每組最大的一下）", "long": "閉眼半秒"}
    for name, p in res["peaks"].items():
        if p.get("n"):
            lines.append(f"  {names[name]} 峰值：中位數 {p['median']:.0f}（10% {p['p10']:.0f}，90% {p['p90']:.0f}，共 {p['n']} 次）")
    has_long = any("long_hit" in r for r in res["table"])
    head = f"{'閾值':>7} {'(σ倍)':>6} {'自然單眨/分':>9} {'自然連眨/分':>9} {'用力眨命中':>8} {'連眨命中':>7}"
    lines += ["", head + (f" {'閉眼半秒命中':>9}" if has_long else "")]
    for r in res["table"]:
        line = (f"{r['threshold']:>7.0f} {r['k']:>6.0f} {r['natural_blink_per_min']:>11.1f} {r['natural_double_per_min']:>11.2f}"
                f" {r.get('strong_hit', float('nan')):>11.0%} {r.get('double_hit', float('nan')):>10.0%}")
        if has_long:
            line += f" {r.get('long_hit', float('nan')):>12.0%}"
        lines.append(line)
    rec = res["recommendation"]
    lines.append("")
    if rec["command"] == "cycle":
        lines.append(f"建議：密碼題改用自動輪播加握拳確認。原因：{rec['reason']}")
    else:
        name = "單次用力眨" if rec["command"] == "single" else "連眨兩次"
        lines.append(f"建議：用「{name}」當指令，閾值 {rec['threshold']:.0f}（{rec['k']:.0f} 倍 σ），"
                     f"命中率 {rec['hit']:.0%}，自然眨眼誤觸發每分鐘 {rec['false_per_min']:.2f} 次。"
                     "閾值取在「命中率夠、誤觸發最少」那一段的中間，兩邊都留了餘裕")
        other = res["double" if rec["command"] == "single" else "single"]
        if other is None:
            lines.append("另一種指令在所有閾值下命中率都不到 90%")
    return "\n".join(lines)


# ---------------------------------------------------------------- 錄音
def record_segment(eeg, seconds: float, prompts: list[float], sim_kind: str | None = None) -> np.ndarray:
    """連續錄 seconds 秒，並在 prompts（秒）的時間發出提示。模擬來源時順便由程式代替人眨眼。"""
    eeg.read()
    rng = np.random.default_rng(int(now() * 1000) % 2**32)
    timers = []

    def cue(i: int) -> None:
        print(f"   ● 第 {i + 1}/{len(prompts)} 下", flush=True)
        beep()

    for i, p in enumerate(prompts):
        timers.append(threading.Timer(p, cue, args=(i,)))
    if sim_kind and hasattr(eeg, "blink"):
        plan = []
        if sim_kind == "natural":                     # 每分鐘約 15 次、比較小的自然眨眼
            t = rng.exponential(4.0)
            while t < seconds - 1:
                plan.append((t, float(rng.uniform(120, 220))))
                t += rng.exponential(4.0)
        for p in prompts:
            if sim_kind == "strong":
                plan.append((p + 0.4, 500.0))
            elif sim_kind == "double":
                plan += [(p + 0.4, 420.0), (p + 0.7, 420.0)]
            elif sim_kind == "long":
                plan.append((p + 0.5, 300.0))
        timers += [threading.Timer(t, eeg.blink, kwargs={"amp": a}) for t, a in plan]
    need = int(seconds * eeg.fs)
    chunks, got = [], 0
    for tm in timers:
        tm.start()
    t_end = now() + seconds * 1.5 + 3
    try:
        while got < need and now() < t_end:
            for kind, _, payload in eeg.read():
                if kind == "samples":
                    chunks.append(payload)
                    got += len(payload)
            time.sleep(0.02)
    finally:
        for tm in timers:
            tm.cancel()
    if got < need * 0.9:
        raise RuntimeError(f"只收到 {got} 點（預期 {need} 點），請檢查頭環連線")
    return np.concatenate(chunks)[:need]


def load_session(folder: Path) -> tuple[dict, float]:
    meta = json.loads((folder / "session.json").read_text(encoding="utf-8"))
    segs = {}
    for name, info in meta["segments"].items():
        segs[name] = (np.loadtxt(folder / f"{name}.txt"), info["prompts"])
    return segs, meta["fs"]


def apply_to_profile(name: str, res: dict) -> str:
    from ..calibration.profile import Profile
    rec = res["recommendation"]
    if rec["threshold"] is None:
        return "沒有可用的閾值，校正檔沒有改"
    try:
        profile = Profile.load(name)
    except FileNotFoundError:
        profile = Profile(name=name)
    profile.blink = {**profile.blink, "threshold": float(rec["threshold"]), "polarity": int(rec["polarity"]),
                     "command": rec["command"], "source": "blink_study"}
    return f"已更新 {profile.save()} 的眨眼閾值與方向（建議指令：{rec['command']}）"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_device_args(ap)
    ap.add_argument("--subject", default="p00", help="受試者代號（不要用姓名或學號）")
    ap.add_argument("--analyze", metavar="資料夾", help="不錄音，只分析之前錄好的資料夾")
    ap.add_argument("--apply", metavar="校正檔", help="把建議的閾值與方向寫進這個校正檔")
    ap.add_argument("--natural-seconds", type=float, default=60.0)
    ap.add_argument("--n", type=int, default=10, help="用力眨與連眨各做幾下")
    ap.add_argument("--interval", type=float, default=3.0, help="提示間隔（秒）")
    ap.add_argument("--long", action="store_true", help="多錄一段「閉眼半秒」")
    ap.add_argument("--no-prompt", action="store_true", help="每段開始前不等 Enter（自動測試用）")
    args = ap.parse_args()

    if args.analyze:
        folder = Path(args.analyze)
        segs, fs = load_session(folder)
    else:
        _, eeg = build_sources(args, synth_eeg=True)
        if eeg is None:
            raise SystemExit("請指定 --eeg（或 --sim 測試流程）")
        folder = DATA_DIR / "raw" / "blink" / f"{args.subject}_{time.strftime('%Y%m%d_%H%M%S')}"
        folder.mkdir(parents=True, exist_ok=True)
        sim = args.sim and not args.eeg
        plan = ["natural", "strong", "double"] + (["long"] if args.long else [])
        eeg.start()
        print("等待 BrainLink 連線 ...")
        time.sleep(2.0)
        segs, meta = {}, {"fs": eeg.fs, "subject": args.subject, "segments": {}}
        try:
            for name in plan:
                if name == "natural":
                    seconds, prompts = args.natural_seconds, []
                else:
                    prompts = [1.5 + i * args.interval for i in range(args.n)]
                    seconds = prompts[-1] + 2.5
                msg = f"\n【{name}】{SEGMENTS[name]}（{seconds:.0f} 秒）"
                if args.no_prompt:
                    print(msg)
                else:
                    input(msg + "\n準備好後按 Enter 開始 ...")
                x = record_segment(eeg, seconds, prompts, name if sim else None)
                beep()
                np.savetxt(folder / f"{name}.txt", x, fmt="%d")
                segs[name] = (x, prompts)
                meta["segments"][name] = {"seconds": seconds, "prompts": prompts, "instruction": SEGMENTS[name]}
                (folder / "session.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
                print(f"   已存 {name}.txt")
        finally:
            eeg.stop()
        fs = meta["fs"]
    res = analyze_session(segs, fs)
    print("\n" + report_text(res))
    (folder / "analysis.json").write_text(json.dumps(res, ensure_ascii=False, indent=1, default=float), encoding="utf-8")
    print(f"\n結果存在 {folder}")
    if args.apply:
        print(apply_to_profile(args.apply, res))


if __name__ == "__main__":
    main()
