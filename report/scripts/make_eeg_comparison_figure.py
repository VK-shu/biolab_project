"""把 models/eeg_model_comparison.json（src/tools/compare_eeg_models.py 的輸出）畫成報告的四格圖。

    python report/scripts/make_eeg_comparison_figure.py

(a) 四個模型的平均準確度（誤差線為受試者間標準差）
(b) 每位留出受試者的準確度
(c) 最佳模型的混淆矩陣（筆數）
(d) 最佳模型的混淆矩陣（每列正規化）
輸出：report/figures/27_eeg_model_comparison.png 與 .pdf
"""
from pathlib import Path
import json

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
data = json.loads((ROOT / "models" / "eeg_model_comparison.json").read_text(encoding="utf-8"))
OUT = ROOT / "report" / "figures" / "27_eeg_model_comparison"

models = data["models"]
subjects = data["subjects"]
best = data["best"]
# 類別色固定照模型順序（MLP、SVM、RF、LDA），不依名次換色
COLORS = dict(zip(models, ["#257de0", "#f47230", "#00b894", "#f2a600"]))
LABEL = {"MLP": "MLP", "SVM": "SVM", "RF": "RF", "LDA": "Shrinkage LDA"}
INK, INK2, GRID = "#191919", "#666666", "#e5e5e5"

plt.rcParams["font.family"] = ["Segoe UI", "DejaVu Sans"]   # 報告改用英文（12/09）
plt.rcParams["axes.unicode_minus"] = False
plt.rcParams["font.size"] = 12
fig = plt.figure(figsize=(10, 7.2), dpi=300)
outer = fig.add_gridspec(2, 1, height_ratios=[1, 1], hspace=0.62)
top = outer[0].subgridspec(1, 2, width_ratios=[1, 2.4], wspace=0.22)
bottom = outer[1].subgridspec(1, 4, width_ratios=[0.25, 1, 1, 0.25], wspace=0.6)


def tidy(ax):
    ax.grid(axis="y", color=GRID, linewidth=0.8, zorder=0)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color("#999999")
    ax.tick_params(labelsize=11, colors=INK)


# (a) 平均準確度
ax = fig.add_subplot(top[0, 0])
means = [data["summary"][m]["mean"] for m in models]
stds = [data["summary"][m]["std"] for m in models]
x = np.arange(len(models))
ax.bar(x, means, width=0.62, color=[COLORS[m] for m in models], zorder=3)
ax.errorbar(x, means, yerr=stds, fmt="none", ecolor=INK2, elinewidth=1, capsize=3, zorder=4)
for i, v in enumerate(means):
    ax.text(i, 0.04, f"{v:.3f}", ha="center", va="bottom", fontsize=10, color="#ffffff" if models[i] != "LDA" else INK, zorder=5)
ax.axhline(0.5, color=INK2, linestyle="--", linewidth=1, zorder=4)
ax.set_xticks(x, [LABEL[m].replace("Shrinkage ", "") for m in models])
ax.set_ylim(0, 1.0)
ax.set_ylabel("Mean accuracy (± SD)", fontsize=12, color=INK)
ax.set_title("(a) Mean accuracy", fontsize=13, color=INK, loc="left")
tidy(ax)

# (b) 每位受試者
ax = fig.add_subplot(top[0, 1])
xs = np.arange(len(subjects))
offs = np.linspace(-0.27, 0.27, len(models))
markers = dict(zip(models, ["o", "s", "^", "D"]))
for k, m in enumerate(models):
    acc = [data["per_subject"][m][s] for s in subjects]
    ax.scatter(xs + offs[k], acc, s=14, marker=markers[m], color=COLORS[m], edgecolors="none", label=LABEL[m], zorder=3)
ax.axhline(0.5, color=INK2, linestyle="--", linewidth=1, zorder=2, label="Chance 0.50")
ax.set_xticks(xs, subjects, fontsize=10, rotation=90)
ax.set_xlim(-0.6, len(subjects) - 0.4)
ax.set_ylim(0.2, 1.02)
ax.set_ylabel("Single-window accuracy", fontsize=12, color=INK)
ax.set_title("(b) Per held-out subject", fontsize=13, color=INK, loc="left")
ax.legend(loc="lower left", ncol=5, frameon=False, fontsize=11, bbox_to_anchor=(0, -0.40), handletextpad=0.3, columnspacing=1.2)
tidy(ax)


# (c)(d) 混淆矩陣
def confusion(ax, mat, title, fmt):
    ax.imshow(mat, cmap="Blues", vmin=0, vmax=mat.max() if fmt == "d" else 1)
    for i in range(2):
        for j in range(2):
            v = mat[i, j]
            dark = v > (mat.max() if fmt == "d" else 1) * 0.55
            ax.text(j, i, f"{v:d}" if fmt == "d" else f"{v:.3f}", ha="center", va="center",
                    fontsize=13, color="#ffffff" if dark else INK)
    ax.set_xticks([0, 1], ["Relax", "Focus"], fontsize=12)
    ax.set_yticks([0, 1], ["Relax", "Focus"], fontsize=12)
    ax.set_xlabel("Predicted", fontsize=12, color=INK)
    ax.set_ylabel("True", fontsize=12, color=INK)
    ax.set_title(title, fontsize=13, color=INK, loc="left")
    for side in ax.spines.values():
        side.set_visible(False)


cm = np.array(data["confusion"][best])
confusion(fig.add_subplot(bottom[0, 1]), cm, "(c) LDA confusion (counts)", "d")
confusion(fig.add_subplot(bottom[0, 2]), cm / cm.sum(axis=1, keepdims=True), "(d) LDA confusion (row-normalized)", "f")

fig.savefig(OUT.with_suffix(".png"), bbox_inches="tight")
fig.savefig(OUT.with_suffix(".pdf"), bbox_inches="tight")
print("saved", OUT.with_suffix(".png"))
