// 正式遊戲的存檔。只記進度與站的位置，不記訊號波形。
// 房間陳設等故事出來再加欄位；舊檔讀不到的欄位用預設值。

const KEY = "biolab.game.save.v1";

export const EMPTY = {
  version: 1,
  savedAt: null,
  player: "p01",
  roomId: "bedroom",
  x: 0,
  z: 0.35,
  yaw: Math.PI,
  pitch: 0.16,
  loops: 0,
  ending: null,
  flags: {},
  clues: [],
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== 1) return null;
    if (data.roomId === "entrance") data.roomId = "bedroom";
    return { ...EMPTY, ...data, flags: data.flags || {}, clues: data.clues || [] };
  } catch {
    return null;
  }
}

export function writeSave(patch) {
  const prev = loadSave() || { ...EMPTY };
  const next = {
    ...prev,
    ...patch,
    version: 1,
    savedAt: new Date().toISOString(),
    flags: patch.flags || prev.flags || {},
    clues: patch.clues || prev.clues || [],
  };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function clearSave() {
  localStorage.removeItem(KEY);
}
