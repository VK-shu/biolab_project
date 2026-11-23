// 第一人稱空房間。故事確定前不放線索與陳設，只保留走動、張望與存檔需要的位置。
// 之後每一間密室沿用同一個鏡頭：換房間資料，不換操作。

import { writeSave } from './save.js';

const M = 140;          // 一公尺在畫面上的像素
const HALF = 3.6;       // 房間半寬（公尺）
const EYE = 1.55;
const SPEED = 2.1;

export function mountRoom(root, save, { onPause }) {
  const view = document.createElement("div");
  view.className = "fp";
  view.tabIndex = 0;
  const world = document.createElement("div");
  world.className = "world";
  view.append(world);
  buildRoom(world);

  const prompt = document.createElement("p");
  prompt.className = "fp-prompt";
  const cross = document.createElement("span");
  cross.className = "crosshair";
  const bar = document.createElement("div");
  bar.className = "fp-bar";
  const title = document.createElement("span");
  title.textContent = "入口";
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn";
  saveBtn.textContent = "存檔";
  const menuBtn = document.createElement("button");
  menuBtn.type = "button";
  menuBtn.className = "btn";
  menuBtn.textContent = "選單";
  bar.append(title, saveBtn, menuBtn);

  root.replaceChildren(view, cross, prompt, bar);

  const pose = {
    x: save.x || 0,
    z: save.z ?? 0.2,
    yaw: save.yaw || 0,
    pitch: save.pitch || 0,
  };
  const held = new Set();
  let running = true;
  let last = performance.now();
  let dragging = false;

  function snapshot() {
    return writeSave({
      player: save.player,
      roomId: "entrance",
      x: pose.x,
      z: pose.z,
      yaw: pose.yaw,
      pitch: pose.pitch,
    });
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const up = (held.has("w") || held.has("arrowup") ? 1 : 0) - (held.has("s") || held.has("arrowdown") ? 1 : 0);
    const side = (held.has("d") || held.has("arrowright") ? 1 : 0) - (held.has("a") || held.has("arrowleft") ? 1 : 0);
    const sin = Math.sin(pose.yaw);
    const cos = Math.cos(pose.yaw);
    let nx = pose.x + (sin * up + cos * side) * SPEED * dt;
    let nz = pose.z + (-cos * up + sin * side) * SPEED * dt;
    const limit = HALF - 0.35;
    pose.x = Math.max(-limit, Math.min(limit, nx));
    pose.z = Math.max(-limit, Math.min(limit, nz));
    world.style.transform = `translate3d(0, ${EYE * M}px, 0) rotateX(${pose.pitch}rad) rotateY(${pose.yaw}rad) translate3d(${-pose.x * M}px, 0, ${-pose.z * M}px)`;
    const aim = Math.atan2(Math.sin(pose.yaw - Math.PI), Math.cos(pose.yaw - Math.PI));
    const facingNote = pose.z > 1.6 && Math.abs(aim) < 0.7;
    prompt.textContent = facingNote ? "這面牆還沒有故事裡的線索" : "點畫面轉動視線　WASD 移動";
    requestAnimationFrame(frame);
  }

  function onKey(e) {
    const k = e.key.toLowerCase();
    if (k === "escape") {
      e.preventDefault();
      snapshot();
      onPause(snapshot());
      return;
    }
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      e.preventDefault();
      if (e.type === "keydown") held.add(k);
      else held.delete(k);
    }
  }

  function onPointerDown(e) {
    if (e.target.closest("button")) return;
    dragging = true;
    view.setPointerCapture?.(e.pointerId);
    view.requestPointerLock?.();
  }
  function onPointerMove(e) {
    if (!dragging && document.pointerLockElement !== view) return;
    const dx = e.movementX || 0;
    const dy = e.movementY || 0;
    pose.yaw -= dx * 0.0022;
    pose.pitch = Math.max(-0.9, Math.min(0.7, pose.pitch - dy * 0.0022));
  }
  function onPointerUp() { dragging = false; }

  addEventListener("keydown", onKey);
  addEventListener("keyup", onKey);
  view.addEventListener("pointerdown", onPointerDown);
  view.addEventListener("pointermove", onPointerMove);
  view.addEventListener("pointerup", onPointerUp);
  saveBtn.addEventListener("click", () => {
    snapshot();
    prompt.textContent = "已存檔，下次可從主選單繼續";
  });
  menuBtn.addEventListener("click", () => { snapshot(); onPause(snapshot()); });
  view.focus();
  requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      held.clear();
      removeEventListener("keydown", onKey);
      removeEventListener("keyup", onKey);
      if (document.pointerLockElement === view) document.exitPointerLock?.();
    },
  };
}

function face(className, w, h, transform) {
  const el = document.createElement("div");
  el.className = `face ${className}`;
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  el.style.transform = transform;
  return el;
}

function buildRoom(world) {
  const s = HALF * 2 * M;
  const h = 3 * M;
  world.append(
    face("floor", s, s, `translate(-50%, -50%) rotateX(90deg) translateZ(0px)`),
    face("ceiling", s, s, `translate(-50%, -50%) rotateX(90deg) translateZ(${h}px)`),
    face("wall north", s, h, `translate(-50%, -100%) translateZ(${-HALF * M}px)`),
    face("wall south", s, h, `translate(-50%, -100%) rotateY(180deg) translateZ(${-HALF * M}px)`),
    face("wall west", s, h, `translate(-50%, -100%) rotateY(90deg) translateZ(${-HALF * M}px)`),
    face("wall east", s, h, `translate(-50%, -100%) rotateY(-90deg) translateZ(${-HALF * M}px)`),
    face("paper-note", 150, 210, `translate(-50%, -50%) rotateY(180deg) translateY(${-1.8 * M}px) translateZ(${-HALF * M + 14}px)`),
    face("candle", 36, 90, `translate(-50%, -100%) translateY(${-0.15 * M}px)`),
  );
}
