// 訊號來源。遊戲只透過這裡拿訊號，不直接碰藍牙或 Python。
//
// 兩種來源，用法完全一樣：
//   BridgeSource    連到電腦端的 python -m src.hub.web（真實訊號，或 Python 的模擬訊號）
//   LocalSimSource  連不到電腦端時的備案：完全在瀏覽器裡用鍵盤模擬，不需要 Python
//
// 用法：
//   const source = await connect();
//   source.state                       目前的連續狀態（握力、p_focus、連線狀況），欄位與 Python 的 HubState 相同
//   source.on('emg_on', (ev) => ...)   事件：emg_on / emg_off / blink / double_blink / eeg_state / device
//                                      ev = { type, t, data }，t 已經換算成瀏覽器的時間（秒，與 nowS() 同一個時鐘）
//   source.on('link', ({ connected }) => ...)   與電腦端的連線狀況
//   source.sim.emg / source.sim.eeg    這一路是不是模擬訊號（是的話可以用下面的函式控制）
//   source.clenchOn() / clenchOff() / clench(秒) / setEeg('focus'|'relax') / blink() / doubleBlink()
//   source.log({ what: 'start' | 'end' | 'abort' | 'note', ... })   寫進電腦端的紀錄檔（data/logs/）

import { ClockSync, nowS } from './clock.js';

const blankState = () => ({
  t: 0, emg_connected: false, eeg_connected: false, emg_level: 0, emg_active: false, emg_hold_s: 0,
  p_focus: null, eeg_poor_signal: null, attention: null, meditation: null, last_blink_t: null,
});

class Emitter {
  #handlers = new Map();

  /** 回傳一個函式，呼叫它就取消訂閱。 */
  on(type, fn) {
    if (!this.#handlers.has(type)) this.#handlers.set(type, new Set());
    this.#handlers.get(type).add(fn);
    return () => this.#handlers.get(type)?.delete(fn);
  }

  emit(type, payload) {
    for (const fn of [...(this.#handlers.get(type) ?? [])]) fn(payload);
  }
}

export class BridgeSource extends Emitter {
  constructor(info) {
    super();
    this.info = info;
    this.kind = 'bridge';
    this.sim = { emg: !!info.sim_emg, eeg: !!info.sim_eeg };
    this.state = blankState();
    this.linked = false;
    this.clock = new ClockSync(5);
  }

  start() {
    this.es = new EventSource('/events');
    this.es.onopen = () => {
      this.clock.reset();                 // 電腦端可能重開過，時鐘要重新對
      this.#setLink(true);
    };
    this.es.onerror = () => {             // 瀏覽器會自己重連，這裡只需要更新畫面
      this.state = { ...this.state, emg_connected: false, eeg_connected: false, emg_active: false };
      this.#setLink(false);
    };
    this.es.onmessage = (e) => this.#handle(JSON.parse(e.data));
    return this;
  }

  stop() { this.es?.close(); }

  #setLink(connected) {
    if (connected === this.linked) return;
    this.linked = connected;
    this.emit('link', { connected });
  }

  #handle(msg) {
    this.clock.push(msg.now, nowS());
    if (msg.kind === 'state') {
      this.state = msg;
    } else if (msg.kind === 'event') {
      const ev = { type: msg.type, t: this.clock.toLocal(msg.t), data: msg.data ?? {} };
      this.emit(ev.type, ev);
      this.emit('event', ev);
    }
  }

  async #cmd(body) {
    try {
      const r = await fetch('/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return await r.json();
    } catch {
      return { ok: false, error: '連不到電腦端' };
    }
  }

  clenchOn() { if (this.sim.emg) this.#cmd({ cmd: 'clench_on' }); }
  clenchOff() { if (this.sim.emg) this.#cmd({ cmd: 'clench_off' }); }
  clench(durationS = 0.2) { if (this.sim.emg) this.#cmd({ cmd: 'clench', duration: durationS }); }
  setEeg(state) { if (this.sim.eeg) this.#cmd({ cmd: 'eeg', state }); }
  blink() { if (this.sim.eeg) this.#cmd({ cmd: 'blink' }); }
  doubleBlink() { if (this.sim.eeg) this.#cmd({ cmd: 'double_blink' }); }

  /** 寫一筆題目紀錄到電腦端的紀錄檔。電腦端沒開紀錄時也不會出錯。 */
  log(entry) { return this.#cmd({ cmd: 'log', ...entry }); }

  /** 把節拍延遲校正值存回電腦端的校正檔。 */
  saveLatency({ offsetS, jitterS, n }) {
    return this.#cmd({ cmd: 'save_latency', offset_s: offsetS, jitter_s: jitterS, n });
  }
}

export class LocalSimSource extends Emitter {
  constructor() {
    super();
    this.kind = 'local';
    this.info = { emg: true, eeg: true, eeg_state: true, sim_emg: true, sim_eeg: true, profile: null, latency_offset_s: null,
      eeg_acc: null, eeg_idle_focus: null, blink_calibrated: false, log: null };
    this.sim = { emg: true, eeg: true };
    this.linked = true;
    this.state = { ...blankState(), emg_connected: true, eeg_connected: true, p_focus: 0.5, eeg_poor_signal: 0 };
    this.#eegTarget = 'focus';
  }

  #eegTarget;
  #down = false;
  #onsetT = 0;
  #releaseTimer = null;
  #timers = [];

  start() {
    this.#timers.push(setInterval(() => this.#tick(), 33));
    this.#timers.push(setInterval(() => this.#eegTick(), 500));
    return this;
  }

  stop() { this.#timers.forEach(clearInterval); }

  #emitEvent(type, data = {}, t = nowS()) {
    const ev = { type, t, data };
    this.emit(type, ev);
    this.emit('event', ev);
  }

  #tick() {
    const s = this.state;
    const target = this.#down ? 0.85 + 0.1 * Math.random() : 0.02 * Math.random();
    s.emg_level += (target - s.emg_level) * 0.5;
    s.emg_hold_s = this.#down ? nowS() - this.#onsetT : 0;
    s.t = nowS();
  }

  #eegTick() {
    const goal = this.#eegTarget === 'focus' ? 0.85 : 0.15;
    const s = this.state;
    s.p_focus = Math.min(1, Math.max(0, s.p_focus + (goal - s.p_focus) * 0.5 + (Math.random() - 0.5) * 0.08));
    this.#emitEvent('eeg_state', { p_focus: s.p_focus });
  }

  clenchOn() {
    clearTimeout(this.#releaseTimer);
    if (this.#down) return;
    this.#down = true;
    this.#onsetT = nowS();
    this.state.emg_active = true;
    this.#emitEvent('emg_on', { level: 0.6 }, this.#onsetT);
  }

  clenchOff() {
    if (!this.#down) return;
    this.#down = false;
    this.state.emg_active = false;
    this.#emitEvent('emg_off', { duration: nowS() - this.#onsetT });
  }

  clench(durationS = 0.2) {
    this.clenchOn();
    this.#releaseTimer = setTimeout(() => this.clenchOff(), durationS * 1000);
  }

  setEeg(state) { this.#eegTarget = state; }

  blink() {
    this.state.last_blink_t = nowS();
    this.#emitEvent('blink', { strength: 2, hard: true });
  }

  doubleBlink() {
    const t0 = nowS();
    this.blink();
    setTimeout(() => {
      this.blink();
      this.#emitEvent('double_blink', { interval: nowS() - t0 });
    }, 300);
  }

  async log() { return { ok: true, logged: false }; }

  async saveLatency() { return { ok: true, saved: null }; }
}

/** 先試著連電腦端；連不到（或網址有 ?local）就用瀏覽器內建的鍵盤模擬。 */
export async function connect() {
  const forceLocal = new URLSearchParams(location.search).has('local');
  if (!forceLocal) {
    try {
      const r = await fetch('/info');
      if (r.ok) {
        const info = await r.json();
        if (typeof info.emg === 'boolean') return new BridgeSource(info).start();
      }
    } catch { /* 沒有電腦端：往下用本機模擬 */ }
  }
  return new LocalSimSource().start();
}
