"""System data-flow figure for the report (Fig. data_flow). Follows the real architecture in
src/signals, src/hub and web/.

    python report/scripts/make_data_flow_figure.py

Output: report/figures/28_data_flow.png and .pdf

Layout (12/09 rework): drawn in inches at the printed size (text width of the A4 template is
about 6.7 in), two horizontal lanes (EMG on top, EEG/blink below) that meet in the hub thread,
so every arrow is horizontal and the text stays readable at 100 % scale.
"""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "report" / "figures" / "28_data_flow"

INK, INK2, MUTED = "#191919", "#4a4a4a", "#8a8a8a"
EMG_C, EEG_C, BOTH_C = "#e8681c", "#2a72c9", "#6b6b6b"
PANEL = "#f4f4f4"

W, H = 7.6, 3.25                      # inches; LaTeX scales it to \linewidth (~6.7 in)
plt.rcParams["font.family"] = ["Segoe UI", "DejaVu Sans"]
fig = plt.figure(figsize=(W, H), dpi=300)
ax = fig.add_axes([0, 0, 1, 1])
ax.set_xlim(0, W)
ax.set_ylim(0, H)
ax.axis("off")

TITLE, BODY, SMALL = 8.2, 7.2, 6.5
LANE_EMG, LANE_EEG = 2.25, 0.95        # lane centre lines
BOX_H = 0.80
PT = 1 / 72                            # points -> inches


def box(x, y, w, h, title, lines=(), edge=BOTH_C, fill="#ffffff", title_color=INK, lw=1.1):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=0.06",
                                linewidth=lw, edgecolor=edge, facecolor=fill, zorder=2))
    # centre the title + body block vertically in the box
    n_title, n_body = title.count("\n") + 1, len(lines)
    t_h = n_title * TITLE * 1.25 * PT
    b_h = n_body * BODY * 1.3 * PT
    gap = 0.07 if lines else 0.0
    top = y + h / 2 + (t_h + gap + b_h) / 2
    ax.text(x + w / 2, top, title, ha="center", va="top", fontsize=TITLE,
            fontweight="bold", color=title_color, zorder=3, linespacing=1.15)
    if lines:
        ax.text(x + w / 2, top - t_h - gap, "\n".join(lines), ha="center", va="top",
                fontsize=BODY, color=INK2, linespacing=1.3, zorder=3)


def arrow(x0, y, x1, color, label=None, above=True):
    ax.annotate("", xy=(x1, y), xytext=(x0, y),
                arrowprops=dict(arrowstyle="-|>,head_length=0.45,head_width=0.22", color=color, lw=1.2,
                                shrinkA=0, shrinkB=0), zorder=4)
    if label:
        ax.text((x0 + x1) / 2, y + (0.05 if above else -0.05), label, ha="center",
                va="bottom" if above else "top", fontsize=SMALL, color=INK2, zorder=4)


# ---- columns (x, width) ----
C1 = (0.05, 1.02)     # sensors
C2 = (1.24, 1.08)     # digitisation / link
PC = (2.48, 3.72)     # python process background
C3 = (2.60, 0.80)     # reader threads
C4 = (3.57, 1.52)     # hub
C5 = (5.26, 0.82)     # bridge + http
C6 = (6.48, 1.08)     # browser

# column headers
for (x, w), name in [(C1, "Sensors"), (C2, "Digitization / link"), (PC, "PC: one Python process"),
                     (C6, "Browser")]:
    ax.text(x + w / 2, H - 0.06, name, ha="center", va="top", fontsize=TITLE, color=MUTED, fontweight="bold")

# ---- python process background ----
py_bottom, py_top = 0.27, H - 0.30
ax.add_patch(FancyBboxPatch((PC[0], py_bottom), PC[1], py_top - py_bottom,
                            boxstyle="round,pad=0,rounding_size=0.08", linewidth=0.9,
                            edgecolor="#c4c4c4", facecolor=PANEL, zorder=0))
ax.text(PC[0] + PC[1] / 2, py_bottom + 0.05, "python -m src.hub.web   ·   all times from perf_counter",
        ha="center", va="bottom", fontsize=SMALL, color=MUTED, zorder=1)

# ---- EMG lane ----
y_emg = LANE_EMG - BOX_H / 2
box(C1[0], y_emg, C1[1], BOX_H, "EMG front end", ["Exp2 circuit", "gain ≈ 1077", "1.1–417 Hz"], EMG_C)
box(C2[0], y_emg, C2[1], BOX_H, "Arduino UNO", ["10-bit ADC, 250 Hz", "3 B: 0xAA, hi, lo", "HC-05, 9600 baud"], EMG_C)
box(C3[0], y_emg, C3[1], BOX_H, "EMG reader\nthread", ["SampleClock", "→ queue"], EMG_C)

# ---- EEG lane ----
y_eeg = LANE_EEG - BOX_H / 2
box(C1[0], y_eeg, C1[1], BOX_H, "BrainLink", ["dry electrode, Fp1", "512 Hz raw EEG"], EEG_C)
box(C2[0], y_eeg, C2[1], BOX_H, "Bluetooth serial", ["57600 baud", "BrainLinkParser SDK", "(ThinkGear packets)"], EEG_C)
box(C3[0], y_eeg, C3[1], BOX_H, "EEG reader\nthread", ["SampleClock", "→ queue"], EEG_C)

# ---- hub (spans both lanes, two panels) ----
hub_y0, hub_y1 = y_eeg, y_emg + BOX_H
ax.add_patch(FancyBboxPatch((C4[0], hub_y0), C4[1], hub_y1 - hub_y0, boxstyle="round,pad=0,rounding_size=0.06",
                            linewidth=1.1, edgecolor=BOTH_C, facecolor="#ffffff", zorder=2))
mid = (LANE_EMG + LANE_EEG) / 2
ax.text(C4[0] + C4[1] / 2, mid + 0.07, "Hub thread (every 5 ms)", ha="center", va="center",
        fontsize=TITLE, fontweight="bold", color=INK, zorder=3)
ax.text(C4[0] + C4[1] / 2, mid - 0.09, "events sorted by onset time", ha="center", va="center",
        fontsize=SMALL, color=MUTED, zorder=3, style="italic")
for dy in (0.21, -0.21):
    ax.plot([C4[0] + 0.08, C4[0] + C4[1] - 0.08], [mid + dy, mid + dy], color="#d6d6d6", lw=0.8, zorder=3)
ax.text(C4[0] + C4[1] / 2, y_emg + BOX_H - 0.08, "EMG processing", ha="center", va="top",
        fontsize=TITLE, fontweight="bold", color=EMG_C, zorder=3)
ax.text(C4[0] + C4[1] / 2, y_emg + BOX_H - 0.30,
        "20 Hz HP → 60 Hz notch\n→ rectify → 6 Hz LP\n→ grip detectors (2)",
        ha="center", va="top", fontsize=BODY, color=INK2, linespacing=1.3, zorder=3)
ax.text(C4[0] + C4[1] / 2, y_eeg + BOX_H - 0.08, "EEG processing", ha="center", va="top",
        fontsize=TITLE, fontweight="bold", color=EEG_C, zorder=3)
ax.text(C4[0] + C4[1] / 2, y_eeg + BOX_H - 0.30,
        "blink detector (0.5–10 Hz)\nevery 0.5 s: 4 s window →\n32 features → LDA → p_focus",
        ha="center", va="top", fontsize=BODY, color=INK2, linespacing=1.3, zorder=3)

# ---- bridge + http server ----
br_h = 1.05
br_y = mid - br_h / 2
box(C5[0], br_y, C5[1], br_h, "Bridge thread\n(every 4 ms)", ["events at once", "state at 30 Hz", "session log"], BOTH_C)

# ---- browser ----
box(C6[0], y_eeg, C6[1], hub_y1 - hub_y0, "Web game", [
    "SSE client",
    "ClockSync",
    "",
    "sense.js:",
    "focus  p ≥ thr",
    "relax  p ≤ thr",
    "grip / blink events",
    "",
    "levels, CSS 3D,",
    "Web Audio",
], BOTH_C)

# ---- arrows ----
arrow(C1[0] + C1[1], LANE_EMG, C2[0], EMG_C)
arrow(C2[0] + C2[1], LANE_EMG, C3[0], EMG_C)
arrow(C3[0] + C3[1], LANE_EMG, C4[0], EMG_C)
arrow(C1[0] + C1[1], LANE_EEG, C2[0], EEG_C)
arrow(C2[0] + C2[1], LANE_EEG, C3[0], EEG_C)
arrow(C3[0] + C3[1], LANE_EEG, C4[0], EEG_C)
arrow(C4[0] + C4[1], mid, C5[0], BOTH_C)
arrow(C5[0] + C5[1], mid + 0.20, C6[0], BOTH_C, "SSE", above=True)
arrow(C6[0], mid - 0.20, C5[0] + C5[1], BOTH_C, "POST", above=False)

# ---- legend ----
ly = 0.09
for x, (c, name) in zip([0.08, 0.95, 2.05], [(EMG_C, "EMG path"), (EEG_C, "EEG / blink path"), (BOTH_C, "shared")]):
    ax.plot([x, x + 0.22], [ly, ly], color=c, lw=1.6)
    ax.text(x + 0.27, ly, name, va="center", fontsize=SMALL, color=INK)

fig.savefig(OUT.with_suffix(".png"))
fig.savefig(OUT.with_suffix(".pdf"))
print("saved", OUT.with_suffix(".png"))
