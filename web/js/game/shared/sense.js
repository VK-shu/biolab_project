// 生醫讀值：模擬與實機同一條路。模擬時用 F／R／空白鍵；實機吃 EMG／EEG／眨眼事件。

export function readSense(source, askedFocus, menuOpen, sigState = { emg: false, p: null }) {
  const st = source?.state || {};
  const eegOn = !!(st.eeg_connected || source?.sim?.eeg);
  const emgOn = !!(st.emg_connected || source?.sim?.emg);
  const rawP = typeof st.p_focus === "number" ? st.p_focus : (typeof sigState.p === "number" ? sigState.p : null);
  const hasP = rawP !== null;
  const p = hasP ? rawP : 0;
  const focusThr = typeof source?.info?.eeg_focus_thr === "number" ? source.info.eeg_focus_thr : 0.72;
  const relaxThr = typeof source?.info?.eeg_relax_thr === "number" ? source.info.eeg_relax_thr : 0.45;
  const emgOnThr = typeof source?.info?.emg_on_thr === "number" ? source.info.emg_on_thr : 0.42;
  const level = Math.max(0, Math.min(1, st.emg_level || 0));
  const holding = !!st.emg_active || !!sigState.emg || (st.emg_hold_s || 0) >= 0.05 || level >= emgOnThr;
  return {
    eegOn,
    emgOn,
    hasP,
    p,
    focusThr,
    focusCalibrated: typeof source?.info?.eeg_focus_thr === "number",
    relaxThr,
    level,
    focusing: !!(askedFocus && eegOn && hasP && p >= focusThr),
    relaxing: !!(askedFocus && eegOn && hasP && p <= relaxThr),
    gripping: !!(emgOn && !menuOpen && holding),
  };
}

export function bindSignals(source, sigState) {
  const drop = [];
  if (!source?.on) return drop;
  drop.push(source.on("emg_on", () => { sigState.emg = true; }));
  drop.push(source.on("emg_off", () => { sigState.emg = false; }));
  drop.push(source.on("eeg_state", (ev) => {
    const p = ev?.data?.p_focus;
    if (typeof p === "number") sigState.p = p;
  }));
  return drop;
}
