import numpy as np

from src.calibration.routines import calibrate_eeg, eeg_window_features
from src.processing.eeg_features import N_FEATURES, window_features
from src.processing.eeg_state import EegStateEstimator, LinearModel, fit_lda

FS = 512.0


def fake_eeg(seconds, state, seed):
    rng = np.random.default_rng(seed)
    n = int(seconds * FS)
    t = np.arange(n) / FS
    alpha, beta = (25.0, 3.0) if state == "relax" else (4.0, 10.0)
    return rng.normal(0, 12, n) + alpha * np.sin(2 * np.pi * 10 * t + rng.uniform(0, 6)) \
        + beta * np.sin(2 * np.pi * 21 * t)


def test_features_shape_and_finite():
    f = window_features(fake_eeg(4, "relax", 0), FS)
    assert f.shape == (N_FEATURES,) and np.isfinite(f).all()


def test_linear_model_matches_sklearn_and_json_roundtrip(tmp_path):
    from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
    from sklearn.preprocessing import StandardScaler

    rng = np.random.default_rng(0)
    X = rng.normal(size=(200, N_FEATURES))
    y = (X[:, 0] + 0.5 * X[:, 3] + rng.normal(0, 0.5, 200) > 0).astype(int)
    model = fit_lda(X, y)
    sc = StandardScaler().fit(X)
    ref = LinearDiscriminantAnalysis(solver="lsqr", shrinkage="auto").fit(sc.transform(X), y)
    assert np.allclose(model.p_focus(X), ref.predict_proba(sc.transform(X))[:, 1], atol=1e-9)
    path = tmp_path / "m.json"
    model.save(path)
    assert np.allclose(LinearModel.load(path).p_focus(X), model.p_focus(X))


def test_calibrate_and_realtime_estimator_agree():
    relax, focus = fake_eeg(30, "relax", 1), fake_eeg(30, "focus", 2)
    cal = calibrate_eeg(relax, focus, None, FS)
    assert cal["chosen"] == "personal" and cal["estimated_acc"] > 0.9
    model = LinearModel.from_dict(cal["model"])
    est = EegStateEstimator(model, FS, norm_mean=cal["norm_mean"], norm_std=cal["norm_std"])
    test = fake_eeg(12, "relax", 5)
    out = []
    for k in range(0, len(test), 37):                 # 不整齊的小批次
        out += est.push(50.0 + k / FS, test[k:k + 37])
    # 第一個結果應該在第 4 秒出現，之後每 0.5 秒一個
    assert abs(out[0][0] - 54.0) < 1e-6 and abs(out[1][0] - out[0][0] - 0.5) < 1e-6
    assert len(out) == 17
    # 即時結果要和離線直接算的一樣
    feats = eeg_window_features(test, FS, 4.0, 0.5)
    z = (feats - np.array(cal["norm_mean"])) / np.array(cal["norm_std"])
    assert np.allclose([p for _, p in out], model.p_focus(z), atol=1e-9)
    assert np.mean([p for _, p in out]) < 0.2         # 放鬆 -> p_focus 低
    est.reset()
    assert np.mean([p for _, p in est.push(0.0, fake_eeg(8, "focus", 6))]) > 0.8


def test_state_check_flags_eyes_open_idle():
    from src.calibration.routines import calibrate_eeg, check_eeg_states
    from src.signals.sim import SimEegSource

    src = SimEegSource(seed=3)
    pos = 0

    def take(seconds, state):
        nonlocal pos
        src.state = state
        n = int(seconds * 512)
        x = src._chunk(n, pos / 512)
        pos += n
        return x

    relax, focus = take(30, "relax"), take(30, "focus")
    cal = calibrate_eeg(relax, focus, None)
    good = check_eeg_states({"relax": relax, "focus": focus, "idle": take(20, "relax")}, cal)
    assert good["focus"]["frac_focus"] > 0.8 and good["relax"]["frac_relax"] > 0.8
    assert not good["warnings"]                       # 放空時被判成放鬆：專注題還有意義
    bad = check_eeg_states({"focus": focus, "idle": take(20, "focus")}, cal)
    assert bad["idle"]["frac_focus"] > 0.8 and bad["warnings"]
