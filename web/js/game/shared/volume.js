// 遊戲音量（0～1）。設定面板的滑桿寫進瀏覽器，換關也沿用。
// track() 過的 Audio 會跟著滑桿一起變。

const KEY = "biolab.game.volume";
const tracked = new Set();

function clamp(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0.7;
  return Math.min(1, Math.max(0, n));
}

function read() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved == null) return 0.7;
    return clamp(saved);
  } catch {
    return 0.7;
  }
}

let volume = read();

export function getVolume() {
  return volume;
}

export function setVolume(value) {
  volume = clamp(value);
  try { localStorage.setItem(KEY, String(volume)); } catch { /* 沒有本地儲存就只改這一次 */ }
  for (const audio of tracked) audio.volume = volume;
}

export function track(audio) {
  if (!audio) return audio;
  tracked.add(audio);
  audio.volume = volume;
  return audio;
}

// 自己用 WebAudio 合成的音效（不是 <audio>）：接到這個節點而不是 ctx.destination，音量就會跟著滑桿。
export function audioOut(ctx) {
  const out = ctx.createGain();
  out.gain.value = volume;
  out.connect(ctx.destination);
  return out;
}
