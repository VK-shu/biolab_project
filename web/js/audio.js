// 音效：全部用 Web Audio 即時合成，不需要音檔。之後有正式音效時，可以在這裡換成播放 assets/audio/ 的檔案。
// 瀏覽器規定要先有使用者操作（點擊、按鍵）才能出聲，所以第一次呼叫 unlock() 要放在點擊事件裡。

import { nowS } from './clock.js';

let ctx = null;
let master = null;

export function unlock() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** 等音訊真的開始運轉再繼續（通常只要幾十毫秒）。瀏覽器不給出聲時最多等 timeoutMs，之後照常進行，只是沒有聲音。 */
export async function ready(timeoutMs = 800) {
  const c = unlock();
  if (c.state === 'running') return;
  await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, timeoutMs))]);
}

/**
 * 一組可以整批取消的聲音。節拍題會事先排好後面十幾秒的鼓聲，
 * 玩家中途離開時呼叫 stop()，還沒播的就不會再響。
 */
export function bus() {
  const c = unlock();
  const node = c.createGain();
  node.connect(master);
  return { node, stop() { node.disconnect(); } };
}

/**
 * 把遊戲時間（nowS() 的秒數）換算成音訊時鐘的時間，讓聲音在指定的時刻「從喇叭出來」。
 * getOutputTimestamp 會告訴我們「現在喇叭正在播的是音訊時鐘的哪一刻」，已經把輸出延遲算進去。
 */
export function atLocal(localS) {
  const c = unlock();
  const ts = c.getOutputTimestamp?.();
  if (ts && ts.performanceTime > 0 && ts.contextTime > 0) {
    return Math.max(c.currentTime, ts.contextTime + (localS - ts.performanceTime / 1000));
  }
  // 音訊剛啟動時還拿不到上面的資訊：改用「現在的音訊時間」推算，並自己扣掉輸出延遲，兩條路的結果才會一致
  const latency = c.outputLatency || c.baseLatency || 0;
  return Math.max(c.currentTime, c.currentTime + (localS - nowS()) - latency);
}

function voice({ type = 'sine', freq, freqEnd, at, attack = 0.002, decay, peak, out }) {
  const c = unlock();
  const t = at ?? c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t + decay * 0.6);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  osc.connect(gain).connect(out?.node ?? master);
  osc.start(t);
  osc.stop(t + decay + 0.05);
}

/** 預備拍：短促的木魚聲。at：音訊時鐘的時間（用 atLocal 換算）；out：bus() 建立的群組，可省略。 */
export const tick = (at, out) => voice({ type: 'triangle', freq: 1150, freqEnd: 900, at, decay: 0.07, peak: 0.5, out });
/** 正拍：鼓聲。 */
export const drum = (at, out) => voice({ freq: 170, freqEnd: 52, at, decay: 0.26, peak: 1.0, out });
/** 通過：兩聲鈴。 */
export function chime(at) {
  const t = at ?? unlock().currentTime;
  voice({ freq: 784, at: t, decay: 0.9, peak: 0.35 });
  voice({ freq: 1175, at: t + 0.12, decay: 1.1, peak: 0.3 });
}
/** 未通過：低沉的一聲。 */
export const thud = (at) => voice({ type: 'triangle', freq: 98, freqEnd: 70, at, decay: 0.5, peak: 0.6 });

/**
 * 持續的低鳴，音高隨進度上升。閉眼的題目用它讓玩家「聽」到進度。
 * 回傳 { set(progress, inState), stop() }。
 */
export function drone() {
  const c = unlock();
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = 110;
  gain.gain.value = 0.0001;
  osc.connect(gain).connect(master);
  osc.start();
  return {
    set(progress, inState) {
      const t = c.currentTime;
      osc.frequency.setTargetAtTime(110 * 2 ** progress, t, 0.3);       // 進度滿時高一個八度
      gain.gain.setTargetAtTime(inState ? 0.28 : 0.1, t, 0.4);          // 不在狀態時變小聲
    },
    stop() {
      gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.08);
      osc.stop(c.currentTime + 0.5);
    },
  };
}
