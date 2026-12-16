"""用真實硬體的遊戲紀錄檔畫 Fig. 5：EMG 正規化包絡、門檻與偵測到的握拳（只讀檔畫圖，不改數值）。

    python report/scripts/make_emg_log_figure.py [紀錄檔]

輸出：report/figures/29_emg_session_log.png 與 .pdf
包絡每 0.1 秒只記一筆，短握拳的峰值常落在兩筆之間；色塊的寬與高是偵測器（250 Hz）記下的起訖時間與峰值。
"""
from pathlib import Path
import json
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "logs" / "20261209_165233_p01.jsonl"
OUT = ROOT / "report" / "figures" / "29_emg_session_log"

rows = [json.loads(line) for line in SRC.read_text(encoding="utf-8").splitlines()]
info = rows[0]["info"]
assert not info["sim_emg"], "這張圖只用真實硬體的紀錄"
t0 = rows[0]["t"]

PANELS = [   # 標題、開始與結束（紀錄檔的第幾秒）、狀態欄位、握拳結束事件、門檻
    ("(a) Short grips and a hold, detector with hysteresis", 2856.5, 2870.5, "emg_level", "emg_off",
     [(info["emg_on_thr"], "--", r"$\theta_\mathrm{on}$"), (info["emg_off_thr"], ":", r"$\theta_\mathrm{off}$")]),
    ("(b) Rhythm game, detector without hysteresis", 3018.0, 3038.4, "rhythm_level", "rhythm_off",
     [(info["rhythm_on_thr"], "--", r"$\theta_\mathrm{on}$")]),
]

plt.rcParams["font.family"] = ["Segoe UI", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False
plt.rcParams["font.size"] = 12
fig, axes = plt.subplots(2, 1, figsize=(10, 5.6), dpi=300)
for ax, (title, a, b, field, off_type, thresholds) in zip(axes, PANELS):
    pts = [(r["t"] - t0 - a, r[field]) for r in rows if r["kind"] == "state" and a <= r["t"] - t0 <= b]
    n = 0
    for r in rows:
        if r["kind"] != "event" or r["type"] != off_type:
            continue
        d, end = r["data"], r["t"] - t0
        if end - d["duration"] < a or end > b:
            continue
        ax.add_patch(Rectangle((end - d["duration"] - a, 0), d["duration"], d["peak"], color="#f47230", alpha=0.35,
                               linewidth=0, label="Detected grip (height = peak)" if n == 0 else None, zorder=2))
        n += 1
    print(title, "grips:", n)
    ax.plot(*zip(*pts), color="#257de0", linewidth=1.4, marker=".", markersize=4, label="Grip level (logged at 10 Hz)", zorder=3)
    for v, ls, name in thresholds:
        ax.axhline(v, color="#444444", linestyle=ls, linewidth=1.1, label=f"{name} = {v:g}", zorder=4)
    ax.set_xlim(0, b - a)
    ax.set_ylim(-0.35, 2.1)
    ax.set_title(title, fontsize=12, loc="left")
    ax.set_ylabel("Grip level")
    ax.grid(axis="y", color="#e5e5e5", linewidth=0.8, zorder=0)
    ax.spines[["top", "right"]].set_visible(False)
axes[1].set_xlabel("Time (s)")
h, l = axes[0].get_legend_handles_labels()
fig.legend(h, l, loc="lower center", ncol=4, frameon=False, fontsize=11)
fig.tight_layout(rect=(0, 0.06, 1, 1))
fig.savefig(OUT.with_suffix(".png"))
fig.savefig(OUT.with_suffix(".pdf"))
