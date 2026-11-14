"""訓練 EEG 放鬆 / 專注的通用模型，並用「留一位受試者」(LOSO) 評估。

    python -m src.tools.train_eeg                         # 只用課程資料集
    python -m src.tools.train_eeg --extra data/raw/eeg    # 加上自己錄的資料

只用一種分類器：shrinkage LDA（實驗三表現最好的模型）。
輸出：
    models/eeg_lda.json          模型參數（遊戲執行時讀這個）
    models/eeg_lda_report.txt    評估結果
資料格式與實驗三相同：<資料夾>/<受試者>/<受試者>_<類別>_<輪次>.txt，類別 1 = 放鬆、2 = 專注
（類別 3 的 Stroop 檔會被忽略）。特徵會快取在 data/processed/，第二次執行很快。
"""
from __future__ import annotations

import argparse
import re
import time
from pathlib import Path

import numpy as np

from ..config import COURSE_DATASET, DATA_DIR, DEFAULT_EEG_MODEL, EEG_FS, ROOT
from ..processing.eeg_features import FEATURE_NAMES, sliding_windows, window_features
from ..processing.eeg_state import fit_lda

FILE_RE = re.compile(r"(.+)_([12])_(\d+)\.txt")


def find_files(roots: list[Path]) -> list[tuple[str, int, int, Path]]:
    """回傳 (受試者, 標籤 0/1, 輪次, 路徑)。"""
    out = []
    for root in roots:
        for path in sorted(Path(root).glob("*/*.txt")):
            m = FILE_RE.fullmatch(path.name)
            if m and not path.parent.name.startswith((".", "_")):
                out.append((path.parent.name, int(m.group(2)) - 1, int(m.group(3)), path))
    return out


def build_features(files, win_s: float, step_s: float, cache: Path | None = None):
    """算出所有視窗的特徵。回傳 X、y、受試者、輪次。"""
    keys = np.array([f"{sid}/{p.name}" for sid, _, _, p in files])
    if cache and cache.exists():
        c = np.load(cache, allow_pickle=False)
        if (c["win_s"] == win_s and c["step_s"] == step_s and len(c["file_keys"]) == len(keys)
                and (c["file_keys"] == keys).all()):
            print(f"使用快取的特徵：{cache}")
            return c["X"], c["y"], c["subject"], c["round"]
    X, y, subj, rnd = [], [], [], []
    t0 = time.time()
    for i, (sid, label, r, path) in enumerate(files):
        x = np.loadtxt(path)
        for _, w in sliding_windows(x, EEG_FS, win_s, step_s):
            X.append(window_features(w, EEG_FS))
            y.append(label)
            subj.append(sid)
            rnd.append(r)
        if (i + 1) % 50 == 0:
            print(f"  已處理 {i + 1}/{len(files)} 個檔案（{time.time() - t0:.0f} 秒）", flush=True)
    X, y, subj, rnd = np.vstack(X), np.array(y), np.array(subj), np.array(rnd)
    if cache:
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(cache, X=X, y=y, subject=subj, round=rnd, file_keys=keys,
                            win_s=win_s, step_s=step_s)
    return X, y, subj, rnd


def zscore(X: np.ndarray, ref: np.ndarray) -> np.ndarray:
    mu, sd = ref.mean(axis=0), ref.std(axis=0)
    return (X - mu) / np.where(sd < 1e-8, 1.0, sd)


def subject_zscore(X: np.ndarray, subj: np.ndarray) -> np.ndarray:
    """每位受試者用自己的平均 / 標準差標準化（不看標籤）。對應遊戲裡的個人校正。"""
    Xz = np.empty_like(X)
    for s in np.unique(subj):
        m = subj == s
        Xz[m] = zscore(X[m], X[m])
    return Xz


def evaluate(X, y, subj, rnd, calib_rounds: int = 3) -> dict:
    """LOSO。模擬實際使用情境：測試者只用前 calib_rounds 輪做校正，用之後的輪次測試。

    population：通用模型 + 個人標準化
    personal：只用該受試者校正資料訓練的模型
    selected：依校正資料上的表現，自動在兩者之間選一個（遊戲校正流程的做法）
    """
    Xz = subject_zscore(X, subj)
    rows = []
    for s in np.unique(subj):
        te, tr = subj == s, subj != s
        cal, late = te & (rnd <= calib_rounds), te & (rnd > calib_rounds)
        if late.sum() == 0 or len(np.unique(y[cal])) < 2:
            continue
        Xc, Xl = zscore(X[cal], X[cal]), zscore(X[late], X[cal])
        pop = fit_lda(Xz[tr], y[tr])
        per = fit_lda(Xc, y[cal])
        acc = lambda m, A, b: float(((m.p_focus(A) >= 0.5).astype(int) == b).mean())
        a_pop, a_per = acc(pop, Xl, y[late]), acc(per, Xl, y[late])
        c_pop = acc(pop, Xc, y[cal])
        cv = []
        for r in np.unique(rnd[cal]):
            a, b = rnd[cal] != r, rnd[cal] == r
            if len(np.unique(y[cal][a])) == 2:
                cv.append(acc(fit_lda(Xc[a], y[cal][a]), Xc[b], y[cal][b]))
        c_per = float(np.mean(cv)) if cv else 0.0
        rows.append({"subject": str(s), "population": a_pop, "personal": a_per,
                     "selected": a_per if c_per > c_pop else a_pop,
                     "picked": "personal" if c_per > c_pop else "population"})
    return {"rows": rows, "calib_rounds": calib_rounds}


def _short(path) -> str:
    """報告裡只寫相對於專案資料夾的路徑。"""
    try:
        return Path(path).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def format_report(ev: dict, n_windows: int, win_s: float, step_s: float, roots) -> str:
    rows = ev["rows"]
    lines = [
        "EEG 放鬆 / 專注分類器評估（shrinkage LDA）",
        f"產生時間：{time.strftime('%Y-%m-%d %H:%M')}",
        f"資料：{', '.join(_short(r) for r in roots)}",
        f"受試者 {len(rows)} 位、視窗 {n_windows} 個（每個 {win_s:g} 秒，每 {step_s:g} 秒一個）",
        f"評估方式：留一位受試者；該受試者前 {ev['calib_rounds']} 輪（每類約 {ev['calib_rounds'] * 20} 秒）當校正，其餘輪次當測試",
        "數字是「單一視窗」的準確度；隨機猜是 0.50",
        "",
        f"{'受試者':<10}{'通用模型':>10}{'個人模型':>10}{'自動選擇':>10}   選到",
    ]
    for r in rows:
        lines.append(f"{r['subject']:<12}{r['population']:>10.3f}{r['personal']:>12.3f}{r['selected']:>12.3f}   {r['picked']}")
    lines.append("")
    for key, name in (("population", "通用模型"), ("personal", "個人模型"), ("selected", "自動選擇")):
        v = np.array([r[key] for r in rows])
        lines.append(f"{name}：平均 {v.mean():.3f}、標準差 {v.std():.3f}、最低 {v.min():.3f}、中位數 {np.median(v):.3f}；"
                     f"低於 0.60 的有 {(v < 0.6).sum()} 位、達到 0.70 的有 {(v >= 0.7).sum()} 位")
    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", default=str(COURSE_DATASET), help="主要資料集資料夾")
    ap.add_argument("--extra", nargs="*", default=[], help="額外的資料夾（自己錄的資料）")
    ap.add_argument("--win", type=float, default=4.0, help="視窗長度（秒）")
    ap.add_argument("--step", type=float, default=1.0, help="訓練時視窗的間隔（秒）")
    ap.add_argument("--out", default=str(DEFAULT_EEG_MODEL))
    ap.add_argument("--no-cache", action="store_true")
    args = ap.parse_args()

    roots = [Path(args.data)] + [Path(p) for p in args.extra]
    files = find_files(roots)
    if not files:
        raise SystemExit(f"在 {roots} 找不到資料檔")
    cache = None if args.no_cache else DATA_DIR / "processed" / f"eeg_features_w{args.win:g}_s{args.step:g}.npz"
    X, y, subj, rnd = build_features(files, args.win, args.step, cache)
    print(f"{len(np.unique(subj))} 位受試者、{len(y)} 個視窗、{X.shape[1]} 個特徵")

    ev = evaluate(X, y, subj, rnd)
    report = format_report(ev, len(y), args.win, args.step, roots)
    print("\n" + report)

    sel = np.array([r["selected"] for r in ev["rows"]])
    pop = np.array([r["population"] for r in ev["rows"]])
    model = fit_lda(subject_zscore(X, subj), y, info={
        "kind": "population", "trained": time.strftime("%Y-%m-%d %H:%M"),
        "subjects": int(len(np.unique(subj))), "windows": int(len(y)),
        "win_s": args.win, "fs": EEG_FS, "feature_names": FEATURE_NAMES,
        "loso_population_acc": float(pop.mean()), "loso_selected_acc": float(sel.mean()),
        "note": "輸入特徵需先用個人校正的平均 / 標準差標準化",
    })
    model.save(args.out)
    report_path = Path(args.out).with_name(Path(args.out).stem + "_report.txt")
    report_path.write_text(report + "\n", encoding="utf-8")
    print(f"\n模型已存到 {_short(args.out)}\n報告已存到 {_short(report_path)}")


if __name__ == "__main__":
    main()
