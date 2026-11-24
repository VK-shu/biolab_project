// 生醫讀值：模擬與實機同一條路。模擬時用 F／R／空白鍵；實機吃 EMG／EEG／眨眼事件。

export function readSense(source, askedFocus, menuOpen, sigState = { emg: false, p: null }) {
  const st = source?.state || {};
  const eegOn = !!(st.eeg_connected || source?.sim?.eeg);
  const emgOn = !!(st.emg_connected || source?.sim?.emg);
  const rawP = typeof st.p_focus === "number" ? st.p_focus : (typeof sigState.p === "number" ? sigState.p : null);
  const hasP = rawP !== null;
  const p = hasP ? rawP : 0;
  const level = Math.max(0, Math.min(1, st.emg_level || 0));
  const holding = !!st.emg_active || !!sigState.emg || (st.emg_hold_s || 0) >= 0.05 || level >= 0.42;
  return {
    eegOn,
    emgOn,
    hasP,
    p,
    level,
    focusing: !!(askedFocus && eegOn && hasP && p >= 0.55),
    relaxing: !!(askedFocus && eegOn && hasP && p < 0.35),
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
