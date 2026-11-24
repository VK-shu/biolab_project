// 四關目錄對照。房間 id 仍用 bedroom／corridor／parlor／altar，方便舊存檔。

import * as bedroom from "./01_bedroom/index.js";
import * as rhythm from "./02_rhythm/index.js";
import * as chase from "./03_chase/index.js";
import * as gate from "./04_gate/index.js";

export const LEVELS = {
  bedroom: bedroom,
  corridor: rhythm,
  parlor: chase,
  altar: gate,
};

export const FLOW = ["bedroom", "corridor", "parlor", "altar"];

export function levelOf(roomId) {
  return LEVELS[roomId] || LEVELS.bedroom;
}

export function roomTitle(id) {
  if (id === "ending") return "門外";
  return levelOf(id).meta.title;
}
