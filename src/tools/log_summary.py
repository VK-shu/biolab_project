"""紀錄檔摘要：每一題玩了幾次、過了幾次、花多久，加上整段的握拳、眨眼與斷線次數。

    python -m src.tools.log_summary data/logs/20261118_143000_p01.jsonl
    python -m src.tools.log_summary data/logs/*.jsonl --csv playtest.csv     # 多個檔案一起，順便輸出 CSV

紀錄檔由 python -m src.hub.web 自動產生（格式見 src/hub/session_log.py）。
「每一次嘗試」的欄位：題目、開始時間（從這個檔開始算）、花的時間、結果、期間的握拳與眨眼次數、
EEG 題期間 p_focus 的平均，以及網頁送來的重點數字（命中率、重試次數等）。
模擬訊號的紀錄也能看，但握拳與眨眼是鍵盤按出來的，數字不代表真實表現。
"""
from __future__ import annotations

import argparse
import csv
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

from ..hub.session_log import read_log

STATE_TARGET = {"relax": "relax", "focus": "focus"}


def _fmt(v) -> str:
    if isinstance(v, float):
        return f"{v:.3g}"
    if isinstance(v, list):
        return "[" + ", ".join(_fmt(x) for x in v[:8]) + (" …" if len(v) > 8 else "") + "]"
    return str(v)


def attempts(rows: list[dict]) -> list[dict]:
    """把 game 的 start 與之後的 end / abort 配成一次嘗試。"""
    out = []
    open_: dict | None = None
    t0 = rows[0]["t"] if rows else 0.0
    for r in rows:
        if r.get("kind") != "game":
            continue
        what = r.get("what")
        if what == "start":
            if open_ is not None:                           # 上一題沒有結束就開始下一題：當成中途離開
                open_.update(result="中途離開", t_end=r["t"])
                out.append(open_)
            open_ = {"id": r.get("id"), "t_start": r["t"], "start_s": r["t"] - t0, "config": r.get("config", {})}
        elif what in ("end", "abort") and open_ is not None and r.get("id") == open_["id"]:
            open_["t_end"] = r["t"]
            if what == "end":
                open_["result"] = "通過" if r.get("passed") else "未通過"
                open_["passed"] = bool(r.get("passed"))
                open_["metrics"] = r.get("metrics") or {}
            else:
                open_["result"] = "中途離開"
            out.append(open_)
            open_ = None
    if open_ is not None:
        open_.update(result="沒有結束", t_end=rows[-1]["t"])
        out.append(open_)
    return out


def enrich(att: list[dict], rows: list[dict]) -> None:
    """補上每次嘗試期間的訊號統計。"""
    events = [r for r in rows if r.get("kind") == "event"]
    states = [r for r in rows if r.get("kind") == "state" and r.get("p_focus") is not None]
    for a in att:
        t0, t1 = a["t_start"], a["t_end"]
        a["duration_s"] = t1 - t0
        inside = [e for e in events if t0 <= e["t"] <= t1]
        a["emg_on"] = sum(e["type"] == "emg_on" for e in inside)
        a["blinks"] = sum(e["type"] == "blink" for e in inside)
        a["double_blinks"] = sum(e["type"] == "double_blink" for e in inside)
        p = np.array([s["p_focus"] for s in states if t0 <= s["t"] <= t1], float)
        a["p_focus_mean"] = float(p.mean()) if len(p) else None


def summarize(rows: list[dict], name: str = "") -> tuple[str, list[dict]]:
    if not rows:
        return f"{name}：空的紀錄檔", []
    lines = []
    head = next((r for r in rows if r.get("kind") == "session"), {})
    info = head.get("info", {})
    prof = head.get("profile", {})
    dur = rows[-1]["t"] - rows[0]["t"]
    sim = info.get("sim_emg") or info.get("sim_eeg")
    lines.append(f"== {name} ==")
    lines.append(f"開始 {rows[0].get('wall', '?')}，長度 {dur / 60:.1f} 分鐘，校正檔 {info.get('profile') or '沒有'}"
                 + ("（模擬訊號）" if sim else ""))
    if prof.get("eeg", {}).get("estimated_acc") is not None:
        lines.append(f"EEG 校正：採用 {prof['eeg'].get('chosen')} 模型，估計準確度 {prof['eeg']['estimated_acc']:.2f}")

    ev = Counter(r["type"] for r in rows if r.get("kind") == "event")
    drops = Counter(r["data"].get("name") for r in rows
                    if r.get("kind") == "event" and r["type"] == "device" and not r["data"].get("connected"))
    per_min = (lambda k: ev[k] / dur * 60) if dur > 0 else (lambda k: 0.0)
    lines.append(f"握拳 {ev['emg_on']} 次；眨眼 {ev['blink']} 次（每分鐘 {per_min('blink'):.1f}），連眨 {ev['double_blink']} 次"
                 + (f"；斷線 {', '.join(f'{k.upper()} {v} 次' for k, v in drops.items())}" if drops else "；沒有斷線"))

    att = attempts(rows)
    enrich(att, rows)
    if not att:
        lines.append("沒有題目紀錄（網頁沒有開，或還沒玩任何一題）")
        return "\n".join(lines), att
    lines.append("")
    lines.append(f"{'#':>3} {'題目':<10} {'開始':>7} {'花費':>6} {'結果':<5} {'握拳':>4} {'眨眼':>4} {'p_focus':>7}  重點數字")
    for i, a in enumerate(att, 1):
        pf = "" if a["p_focus_mean"] is None or a["id"] not in STATE_TARGET else f"{a['p_focus_mean']:.2f}"
        metrics = "、".join(f"{k}={_fmt(v)}" for k, v in (a.get("metrics") or {}).items())
        lines.append(f"{i:>3} {str(a['id']):<10} {a['start_s']:>6.0f}s {a['duration_s']:>5.1f}s {a['result']:<5} "
                     f"{a['emg_on']:>4} {a['blinks']:>4} {pf:>7}  {metrics}")
    lines.append("")
    by = defaultdict(list)
    for a in att:
        by[a["id"]].append(a)
    for cid, items in by.items():
        done = [a for a in items if "passed" in a]
        passed = [a for a in done if a["passed"]]
        t_pass = [a["duration_s"] for a in passed]
        lines.append(f"{cid}：玩 {len(items)} 次，完成 {len(done)} 次，通過 {len(passed)} 次"
                     + (f"，通過時中位數 {np.median(t_pass):.1f} 秒" if t_pass else ""))
    return "\n".join(lines), att


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("logs", nargs="+", help="紀錄檔（.jsonl）")
    ap.add_argument("--csv", help="把每一次嘗試寫成 CSV")
    args = ap.parse_args()
    table = []
    for path in args.logs:
        text, att = summarize(read_log(path), Path(path).name)
        print(text + "\n")
        for a in att:
            table.append({"log": Path(path).name, "challenge": a["id"], "start_s": round(a["start_s"], 2),
                          "duration_s": round(a["duration_s"], 2), "result": a["result"],
                          "emg_on": a["emg_on"], "blinks": a["blinks"], "double_blinks": a["double_blinks"],
                          "p_focus_mean": a["p_focus_mean"], **{f"m_{k}": v for k, v in (a.get("metrics") or {}).items()
                                                                if not isinstance(v, (list, dict))}})
    if args.csv and table:
        keys = list(dict.fromkeys(k for row in table for k in row))
        with open(args.csv, "w", newline="", encoding="utf-8-sig") as f:      # utf-8-sig：Excel 打開中文才不會亂碼
            w = csv.DictWriter(f, fieldnames=keys)
            w.writeheader()
            w.writerows(table)
        print(f"已寫入 {args.csv}（{len(table)} 筆）")


if __name__ == "__main__":
    main()
