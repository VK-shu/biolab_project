"""把 models/eeg_lda_report.txt 的 LOSO 結果畫成每位受試者的準確度圖（只讀檔畫圖，不重新訓練）。

    python report/scripts/make_eeg_loso_figure.py

輸出：report/figures/26_eeg_loso_per_subject.png 與 .pdf
"""
from pathlib import Path
import re

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "models" / "eeg_lda_report.txt"
OUT = ROOT / "report" / "figures" / "26_eeg_loso_per_subject"

rows = []
for line in SRC.read_text(encoding="utf-8").splitlines():
    m = re.match(r"(S\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(\w+)", line)
    if m:
        rows.append((m.group(1), float(m.group(2)), float(m.group(3)), float(m.group(4))))
assert len(rows) == 21, len(rows)

subjects = [r[0] for r in rows]
series = [
    ("Population model", np.array([r[1] for r in rows]), "#257de0"),
    ("Personal model", np.array([r[2] for r in rows]), "#f47230"),
    ("Auto-selected", np.array([r[3] for r in rows]), "#00b894"),
]

plt.rcParams["font.family"] = ["Segoe UI", "DejaVu Sans"]   # 報告改用英文（12/09）
plt.rcParams["axes.unicode_minus"] = False
plt.rcParams["font.size"] = 12
fig, ax = plt.subplots(figsize=(10, 4.2), dpi=300)
x = np.arange(len(subjects))
w = 0.26
for i, (name, acc, color) in enumerate(series):
    ax.bar(x + (i - 1) * w, acc, width=w * 0.88, color=color,
           label=f"{name} (mean {acc.mean():.3f})", zorder=3)

ax.axhline(0.5, color="#666666", linestyle="--", linewidth=1, zorder=4, label="Chance 0.50")

ax.set_xticks(x, subjects, fontsize=11)
ax.set_xlim(-0.6, len(subjects) - 0.4)
ax.set_ylim(0, 1.0)
ax.set_yticks(np.arange(0, 1.01, 0.2))
ax.tick_params(axis="y", labelsize=11)
ax.set_ylabel("Single-window accuracy", fontsize=13, color="#191919")
ax.set_xlabel("Held-out subject", fontsize=13, color="#191919")
ax.grid(axis="y", color="#e5e5e5", linewidth=0.8, zorder=0)
for side in ("top", "right"):
    ax.spines[side].set_visible(False)
for side in ("left", "bottom"):
    ax.spines[side].set_color("#999999")
h, l = ax.get_legend_handles_labels()
h, l = h[1:] + h[:1], l[1:] + l[:1]   # 機率線放最後
ax.legend(h, l, loc="upper center", bbox_to_anchor=(0.5, 1.30), ncol=2, frameon=False, fontsize=12)

fig.tight_layout()
fig.savefig(OUT.with_suffix(".png"))
fig.savefig(OUT.with_suffix(".pdf"))
print("saved", OUT.with_suffix(".png"))
