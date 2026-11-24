"""校正用的計算（純函式）：輸入錄好的原始訊號，輸出要存進校正檔的參數。

錄音與提示畫面由呼叫的人負責（目前是 run.py 的文字介面，之後換成遊戲畫面），
這樣同一套計算可以直接搬進遊戲。
"""
from __future__ import annotations

import numpy as np
from scipy.signal import find_peaks

from ..config import EEG_FS, EMG_FS
from ..processing.blink import BlinkDetector, blink_filter
from ..processing.eeg_features import sliding_windows, window_features
from ..processing.eeg_state import LinearModel, fit_lda
from ..processing.emg import ClenchDetector, envelope_offline


# ---------------------------------------------------------------- EMG
def calibrate_emg(rest_raw: np.ndarray, mvc_raw: np.ndarray, fs: float = EMG_FS) -> dict:
    """rest_raw：手放鬆幾秒的原始 ADC；mvc_raw：用最大力握拳幾秒的原始 ADC。"""
    skip = int(0.5 * fs)                                  # 丟掉濾波器剛啟動的前 0.5 秒
    rest_env = envelope_offline(rest_raw, fs)[skip:]
    mvc_env = envelope_offline(mvc_raw, fs)[skip:]
    if len(rest_env) < fs or len(mvc_env) < fs:
        raise ValueError("錄音太短，放鬆與握拳都至少要 1.5 秒")
    baseline = float(np.median(rest_env))
    noise = float(1.4826 * np.median(np.abs(rest_env - baseline)))
    mvc = float(np.percentile(mvc_env, 75))               # 用 75 百分位，不受握到一半鬆掉影響
    span = mvc - baseline
    snr = span / max(noise, 1e-9)
    # 開始閾值：至少要高於放鬆雜訊 8 倍，且不低於最大握力的 20%、不高於 50%
    on_thr = float(np.clip(8.0 * noise / max(span, 1e-9), 0.20, 0.50))
    off_thr = 0.6 * on_thr
    warnings = []
    if span <= 0 or snr < 10:
        warnings.append("握拳與放鬆的差異太小，請檢查電極位置、貼片是否貼牢、電路增益")
    if np.max(mvc_raw) >= 1020 or np.min(mvc_raw) <= 3:
        warnings.append("握拳時訊號碰到 ADC 上下限（飽和），請降低電路增益")
    return {"baseline": baseline, "mvc": mvc, "noise": noise, "snr": float(snr),
            "on_thr": on_thr, "off_thr": off_thr, "warnings": warnings}


# 監看每 0.2 秒印一行。短於兩行的用力當成抖動，不算一次發力。
EMG_MIN_HOLD_S = 0.4


def check_emg_rest(rest_raw: np.ndarray, cal: dict, fs: float = EMG_FS,
                   min_hold_s: float = EMG_MIN_HOLD_S) -> dict:
    """用已經算好的閾值回放一段「沒有用力」的錄音，看放鬆時會不會被判成握拳。

    持續短於 min_hold_s 的越線算抖動，不計入；達到 min_hold_s 才算誤判。
    """
    skip = int(0.5 * fs)
    env = envelope_offline(rest_raw, fs)[skip:]
    if len(env) < fs:
        raise ValueError("放鬆檢查的錄音太短，至少要 1.5 秒")
    span = max(float(cal["mvc"]) - float(cal["baseline"]), 1e-9)
    level = (env - float(cal["baseline"])) / span
    det = ClenchDetector(float(cal["baseline"]), float(cal["mvc"]),
                         float(cal["on_thr"]), float(cal["off_thr"]))
    events = det.process(0.0, env, fs)
    end_t = (len(env) - 1) / fs
    durations: list[float] = []
    onset: float | None = None
    for ev in events:
        if ev.type == "emg_on":
            onset = ev.t
        elif ev.type == "emg_off" and onset is not None:
            durations.append(float(ev.data["duration"]))
            onset = None
    if onset is not None:
        durations.append(end_t - onset)
    jitter = [d for d in durations if d < min_hold_s]
    false_grips = [d for d in durations if d >= min_hold_s]
    return {
        "seconds": float(len(env) / fs),
        "level_median": float(np.median(level)),
        "level_p95": float(np.percentile(level, 95)),
        "level_max": float(np.max(level)),
        "on_envelope": float(cal["baseline"]) + float(cal["on_thr"]) * span,
        "off_envelope": float(cal["baseline"]) + float(cal["off_thr"]) * span,
        "crossings": len(durations),
        "jitter": len(jitter),
        "false_grips": len(false_grips),
        "longest_s": float(max(durations) if durations else 0.0),
        "min_hold_s": float(min_hold_s),
    }


# ---------------------------------------------------------------- 眨眼
def calibrate_blink(rest_raw: np.ndarray, blink_raw: np.ndarray, n_blinks: int, fs: float = EEG_FS) -> dict:
    """rest_raw：眼睛自然張開、盡量不眨眼的幾秒；blink_raw：依提示刻意眨 n_blinks 次的錄音。

    決定兩件事：眨眼主要往哪個方向（polarity）、閾值多高。
    """
    skip = int(0.5 * fs)
    rest = blink_filter(rest_raw, fs)[skip:]
    blink = blink_filter(blink_raw, fs)[skip:]
    sigma = float(1.4826 * np.median(np.abs(rest)))
    best = None
    for sign in (1, -1):                                  # 正負兩個方向各找最大的 n_blinks 個峰
        _, props = find_peaks(sign * blink, height=4 * sigma, distance=int(0.25 * fs))
        heights = np.sort(props["peak_heights"])[::-1][:n_blinks]
        typical = float(np.median(heights)) if len(heights) else 0.0
        if best is None or (len(heights), typical) > (best[1], best[2]):
            best = (sign, len(heights), typical)
    polarity, n_found, typical = best
    warnings = []
    if n_found < n_blinks:
        warnings.append(f"只找到 {n_found} 次明顯的眨眼（預期 {n_blinks} 次），請重錄或確認頭環位置")
    threshold = max(8.0 * sigma, 0.5 * typical)
    # 用算出的設定實際跑一次偵測，確認數量對得上
    def count(raw):
        det = BlinkDetector(fs, threshold=threshold, polarity=polarity)
        return sum(e.type == "blink" for e in det.process(0.0, np.asarray(raw, float)))
    found, false_in_rest = count(blink_raw), count(rest_raw)
    if found != n_blinks:
        warnings.append(f"用此設定偵測到 {found} 次眨眼，與預期的 {n_blinks} 次不同")
    if false_in_rest:
        warnings.append(f"不眨眼的那段錄音裡誤判了 {false_in_rest} 次（可能其實有眨眼，或訊號不穩）")
    return {"threshold": float(threshold), "polarity": int(polarity), "sigma": sigma,
            "typical_peak": typical, "detected": int(found), "expected": int(n_blinks),
            "false_in_rest": int(false_in_rest), "warnings": warnings}


def calibrate_blink_soft(soft_raw: np.ndarray, n_blinks: int, fs: float = EEG_FS, sigma: float | None = None,
                         polarity: int | None = None, hard_threshold: float | None = None) -> dict:
    """自然眨眼（不用力）的校正：soft_raw 是依提示用平常的力道眨 n_blinks 次的錄音。

    算出「一般眨眼」的偵測門檻（怪物追擊用）。可以單獨做，不需要先做用力眨眼：
      sigma     不給就用這段錄音自己的穩健雜訊估計（眨眼稀疏，中位數不會被拉高）
      polarity  不給就在正負兩個方向各找，取找到較多、較大的那個方向
      hard_threshold 有的話，門檻不會超過它的 65%，確保一般眨眼一定比用力眨眼好偵測
    """
    skip = int(0.5 * fs)
    soft = blink_filter(soft_raw, fs)[skip:]
    if len(soft) < 2 * fs:
        raise ValueError("自然眨眼的錄音太短，至少要 3 秒")
    if sigma is None:
        sigma = float(1.4826 * np.median(np.abs(soft)))
    sigma = max(float(sigma), 1e-9)
    best = None
    for sign in ((polarity,) if polarity in (1, -1) else (1, -1)):
        _, props = find_peaks(sign * soft, height=3 * sigma, distance=int(0.25 * fs))
        heights = np.sort(props["peak_heights"])[::-1][:n_blinks]
        typical = float(np.median(heights)) if len(heights) else 0.0
        if best is None or (len(heights), typical) > (best[1], best[2]):
            best = (sign, len(heights), typical)
    sign, n_found, typical = best
    warnings: list[str] = []
    if n_found == 0:
        raise ValueError("沒有找到自然眨眼的訊號，請確認頭環位置後重錄")
    if n_found < n_blinks:
        warnings.append(f"自然眨眼只找到 {n_found} 次（預期 {n_blinks} 次），門檻可能偏高，建議重錄")
    threshold = max(6.0 * sigma, 0.4 * typical, 40.0)
    if hard_threshold:
        threshold = min(threshold, 0.65 * float(hard_threshold))
    det = BlinkDetector(fs, threshold=threshold, polarity=sign)
    found = sum(e.type == "blink" for e in det.process(0.0, np.asarray(soft_raw, float)))
    if found < n_blinks:
        warnings.append(f"用此門檻只偵測到 {found} 次自然眨眼（預期 {n_blinks} 次）")
    return {"soft_threshold": float(threshold), "soft_polarity": int(sign), "soft_typical_peak": typical,
            "soft_detected": int(found), "soft_expected": int(n_blinks), "soft_sigma": sigma,
            "soft_warnings": warnings}


# ---------------------------------------------------------------- EEG
def eeg_window_features(raw: np.ndarray, fs: float = EEG_FS, win_s: float = 4.0, step_s: float = 0.5) -> np.ndarray:
    return np.vstack([window_features(w, fs) for _, w in sliding_windows(np.asarray(raw, float), fs, win_s, step_s)])


def calibrate_eeg(relax_raw: np.ndarray, focus_raw: np.ndarray, population_model: LinearModel | None,
                  fs: float = EEG_FS, win_s: float = 4.0, step_s: float = 0.5, n_folds: int = 3) -> dict:
    """relax_raw：閉眼放鬆的錄音；focus_raw：專注的錄音（建議各 60 秒）。

    1. 算出個人的特徵平均 / 標準差，之後即時判定時用來標準化。
    2. 比較兩個模型在這位玩家身上的表現，選比較好的：
         通用模型（用課程資料集訓練）  vs  個人模型（只用這次校正資料訓練）
       個人模型的準確度用「依時間切成 n_folds 段、輪流留一段當測試」估計。
    """
    n = min(len(relax_raw), len(focus_raw))
    relax_raw = np.asarray(relax_raw, float)[:n]
    focus_raw = np.asarray(focus_raw, float)[:n]
    fold_len = n // n_folds
    if fold_len < int((win_s + 2 * step_s) * fs):
        raise ValueError("錄音太短：每一類至少需要約 20 秒，建議 60 秒")
    feats, labels, folds = [], [], []
    for label, raw in ((0, relax_raw), (1, focus_raw)):
        for k in range(n_folds):                          # 視窗不跨段，避免測試資料與訓練資料重疊
            f = eeg_window_features(raw[k * fold_len:(k + 1) * fold_len], fs, win_s, step_s)
            feats.append(f)
            labels.append(np.full(len(f), label))
            folds.append(np.full(len(f), k))
    X = np.vstack(feats)
    y = np.hstack(labels)
    fold = np.hstack(folds)
    mean = X.mean(axis=0)
    std = X.std(axis=0)
    std = np.where(std < 1e-8, 1.0, std)
    Xz = (X - mean) / std

    pop_acc = None
    if population_model is not None:
        pop_acc = float(((population_model.p_focus(Xz) >= 0.5).astype(int) == y).mean())
    cv_hits = []
    for k in range(n_folds):
        tr, te = fold != k, fold == k
        m = fit_lda(Xz[tr], y[tr])
        cv_hits.append(((m.p_focus(Xz[te]) >= 0.5).astype(int) == y[te]).mean())
    personal_acc = float(np.mean(cv_hits))

    use_personal = population_model is None or personal_acc > pop_acc
    if use_personal:
        model = fit_lda(Xz, y, info={"kind": "personal", "windows": int(len(y))})
        chosen, acc = "personal", personal_acc
    else:
        model, chosen, acc = population_model, "population", pop_acc
    warnings = []
    if acc < 0.65:
        warnings.append("這位玩家的放鬆 / 專注不容易分辨，EEG 題建議降低難度或改用替代玩法")
    return {"norm_mean": [float(v) for v in mean], "norm_std": [float(v) for v in std],
            "model": model.to_dict(), "chosen": chosen,
            "population_acc": pop_acc, "personal_acc": personal_acc, "estimated_acc": float(acc),
            "win_s": win_s, "step_s": step_s, "warnings": warnings}


def check_eeg_states(segments: dict[str, np.ndarray], eeg_cal: dict, fs: float = EEG_FS,
                     threshold: float = 0.6) -> dict:
    """用校正好的模型，看每一段錄音的 p_focus 分布。主要用來檢查「睜眼放空」（idle）。

    實驗三與課程資料集的「專注」都是張眼注視，「放鬆」是閉眼，模型學到的有一部分是張眼 / 閉眼。
    如果玩家只是張著眼放空，p_focus 也一樣高，專注題就等於只要睜眼就會過。
    segments：名稱 -> 原始腦波，例如 {"relax": ..., "focus": ..., "idle": ...}。
    relax 與 focus 通常就是校正用的那兩段（模型看過），結果偏樂觀；idle 沒有用來訓練。
    """
    model = LinearModel.from_dict(eeg_cal["model"])
    mean = np.asarray(eeg_cal["norm_mean"], float)
    std = np.asarray(eeg_cal["norm_std"], float)
    win_s, step_s = eeg_cal.get("win_s", 4.0), eeg_cal.get("step_s", 0.5)
    out: dict = {"threshold": threshold}
    for name, raw in segments.items():
        if raw is None or len(raw) < int((win_s + step_s) * fs):
            continue
        p = model.p_focus((eeg_window_features(raw, fs, win_s, step_s) - mean) / std)
        out[name] = {"mean": float(np.mean(p)), "frac_focus": float(np.mean(p >= threshold)),
                     "frac_relax": float(np.mean(p <= 1 - threshold)), "windows": int(len(p))}
    warnings = []
    idle, focus = out.get("idle"), out.get("focus")
    if idle and focus and idle["frac_focus"] >= max(0.5, 0.8 * focus["frac_focus"]):
        warnings.append(f"睜眼放空時也有 {idle['frac_focus']:.0%} 的視窗被判成專注（專注時 {focus['frac_focus']:.0%}），"
                        "專注題只要睜眼就很容易過。可以考慮提高專注題的門檻，或改成和個人基線比較")
    out["warnings"] = warnings
    return out


# ---------------------------------------------------------------- 延遲
def estimate_latency_offset(beat_times: list[float], onset_times: list[float], max_err_s: float = 0.4) -> dict:
    """節奏校正：玩家跟著固定節拍握拳，算出「握拳事件時間 - 節拍時間」的中位數。

    這個數字包含藍牙傳輸、濾波延遲與玩家習慣的提前 / 落後，節奏題判定前直接扣掉。
    """
    beats = np.asarray(sorted(beat_times), float)
    errs = []
    for t in onset_times:
        i = int(np.argmin(np.abs(beats - t)))
        if abs(t - beats[i]) <= max_err_s:
            errs.append(t - beats[i])
    if len(errs) < 3:
        return {"offset_s": 0.0, "jitter_s": None, "n": len(errs),
                "warnings": ["對到的拍數太少，無法估計延遲"]}
    errs = np.asarray(errs)
    return {"offset_s": float(np.median(errs)),
            "jitter_s": float(1.4826 * np.median(np.abs(errs - np.median(errs)))),
            "n": int(len(errs)), "warnings": []}
