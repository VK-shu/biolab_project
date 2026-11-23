// 四間照故事稿來走：臥室、走廊、客廳、祭壇。
// 日記、照片日期、密碼、符號、節奏譜、錄音都先空著。
// 走廊的怪物是先能玩的一段：凝視會把祂引來，閉眼放鬆才躲得過。被抓住只回到這間的入口。

import { writeSave } from './save.js';

const M = 140;
const HALF = 5.4;
const EYE = 1.55;
const SPEED = 2.8;
const WALL = 0.38;
const BODY = 0.28;
const EAST = HALF - 0.95;
const SOUTH = HALF - 0.75;
const SOLIDS = {
  bedroom: [
    { x: EAST, z: -0.25, hw: 0.62, hd: 1.25 },
    { x: EAST, z: 1.55, hw: 0.34, hd: 0.3 },
    { x: -1.3, z: SOUTH, hw: 0.9, hd: 0.38 },
    { x: -1.3, z: SOUTH - 0.85, hw: 0.26, hd: 0.26 },
    { x: 0.55, z: SOUTH, hw: 0.4, hd: 0.24 },
    { x: 2.15, z: SOUTH - 0.05, hw: 0.52, hd: 0.34 },
  ],
};

const ROOMS = {
  bedroom: {
    title: "臥室",
    mood: "dark",
    arrive: { x: 0, z: 0.35, yaw: Math.PI, pitch: 0.16 },
    exits: [{ dir: "north", to: "corridor" }],
  },
  corridor: {
    title: "走廊",
    mood: "hall",
    arrive: { x: 0, z: 1.05, yaw: 0, pitch: 0.08 },
    exits: [
      { dir: "south", to: "bedroom" },
      { dir: "north", to: "parlor" },
    ],
  },
  parlor: {
    title: "客廳",
    mood: "dim",
    arrive: { x: 0, z: 1.05, yaw: 0, pitch: 0.12 },
    exits: [
      { dir: "south", to: "corridor" },
      { dir: "north", to: "altar" },
    ],
  },
  altar: {
    title: "祭壇",
    mood: "altar",
    arrive: { x: 0, z: 1.05, yaw: 0, pitch: 0.14 },
    exits: [
      { dir: "south", to: "parlor" },
      { dir: "north", to: "ending" },
    ],
  },
};

export function roomTitle(id) {
  if (id === "ending") return "門外";
  return ROOMS[normalize(id)]?.title || "臥室";
}

export function mountRoom(root, save, { source, onLeave, onEnter }) {
  const roomId = normalize(save.roomId);
  const spec = ROOMS[roomId];
  const flags = {
    read: !!save.flags?.read,
    lit: !!save.flags?.lit,
    seen: !!save.flags?.seen,
    photo: !!save.flags?.photo,
    charm: !!save.flags?.charm,
    stuck: !!save.flags?.stuck,
    door: !!save.flags?.door,
    hid: !!save.flags?.hid,
  };
  const view = document.createElement("div");
  view.className = `fp room-${roomId}`;
  view.tabIndex = 0;
  const world = document.createElement("div");
  world.className = "world";
  const veil = document.createElement("div");
  veil.className = "veil";
  const flash = document.createElement("div");
  flash.className = "caught-flash";
  view.append(world, veil, flash);
  const built = buildRoom(world, roomId);

  const omen = document.createElement("p");
  omen.className = "omen";
  omen.textContent = "握緊拳頭，戰勝恐懼";
  const prompt = document.createElement("p");
  prompt.className = "fp-prompt";
  const act = document.createElement("button");
  act.type = "button";
  act.className = "btn act";
  act.hidden = true;
  const sheet = document.createElement("section");
  sheet.className = "sheet";
  sheet.hidden = true;
  const cross = document.createElement("span");
  cross.className = "crosshair";
  const hud = document.createElement("div");
  hud.className = "fp-hud";
  const title = document.createElement("span");
  title.textContent = spec.title;
  const clock = document.createElement("span");
  clock.className = "clock";
  clock.textContent = roomId === "bedroom" ? "" : "3:33";
  const pocket = document.createElement("span");
  pocket.className = "pocket";
  if (roomId === "bedroom") {
    const time = document.createElement("b");
    time.textContent = "02:05";
    const sub = document.createElement("small");
    const ghost = document.createElement("i");
    ghost.textContent = "M";
    sub.append(ghost, document.createTextNode("ON"));
    clock.append(time, sub);
    clock.hidden = true;
  }
  const gear = document.createElement("button");
  gear.type = "button";
  gear.className = "btn";
  gear.textContent = "設定";
  hud.append(title, clock, pocket, gear);
  const panel = document.createElement("div");
  panel.className = "settings-panel";
  panel.hidden = true;
  const saveBtn = button("存檔");
  const resumeBtn = button("繼續");
  const leaveBtn = button("離開");
  const panelNote = document.createElement("p");
  panelNote.className = "settings-note";
  panel.append(saveBtn, resumeBtn, leaveBtn, panelNote);
  const eegMeter = meter("專注");
  const emgMeter = meter("握力");
  const sig = document.createElement("aside");
  sig.className = "sig";
  if (source?.sim?.eeg) eegMeter.name.textContent = "專注 F";
  if (source?.sim?.emg) emgMeter.name.textContent = "握力 空白";
  sig.append(eegMeter.row, emgMeter.row);
  const task = document.createElement("div");
  task.className = "task";
  task.hidden = true;
  const taskFill = document.createElement("i");
  task.append(taskFill);
  root.replaceChildren(view, omen, cross, prompt, task, act, sheet, sig, hud, panel);

  const pose = {
    x: save.x ?? spec.arrive.x,
    z: save.z ?? spec.arrive.z,
    yaw: save.yaw ?? spec.arrive.yaw,
    pitch: save.pitch ?? spec.arrive.pitch,
  };
  const limit = HALF - WALL;
  pose.x = clamp(pose.x, -limit, limit);
  pose.z = clamp(pose.z, -limit, limit);
  if (hits(pose.x, pose.z, roomId)) {
    pose.x = spec.arrive.x;
    pose.z = spec.arrive.z;
  }
  const mood = { threat: 0, calm: 0, ink: flags.read ? 1 : 0, grip: 0, push: 0, see: flags.seen ? 1 : 0, dial: 0, dialArm: false };
  const sigState = { emg: false, p: null };
  const dropSig = [];
  if (source?.on) {
    dropSig.push(source.on("emg_on", () => { sigState.emg = true; }));
    dropSig.push(source.on("emg_off", () => { sigState.emg = false; }));
    dropSig.push(source.on("eeg_state", (ev) => {
      const p = ev?.data?.p_focus;
      if (typeof p === "number") sigState.p = p;
    }));
  }
  const ui = { digits: [0, 0, 0], flip: false, shake: false };
  let wasGrip = false;
  let sheetKind = "";
  let askedFocus = !source?.sim?.eeg;
  if (source?.sim?.eeg) source.setEeg("relax");
  const held = new Set();
  let running = true;
  let leaving = false;
  let caught = false;
  let last = performance.now();
  let dragging = false;
  let announced = "";
  let menuOpen = false;
  let audio = null;
  let nextBeat = 0;

  function snapshot(patch = {}) {
    return writeSave({
      player: save.player,
      roomId,
      x: pose.x,
      z: pose.z,
      yaw: pose.yaw,
      pitch: pose.pitch,
      flags: { ...flags },
      ...patch,
    });
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const frozen = menuOpen || sheetKind || (roomId === "bedroom" && !flags.lit);
    const up = frozen ? 0 : axis(held, "w", "arrowup", "s", "arrowdown");
    const side = frozen ? 0 : axis(held, "d", "arrowright", "a", "arrowleft");
    const sin = Math.sin(pose.yaw);
    const cos = Math.cos(pose.yaw);
    const nx = clamp(pose.x + (sin * up + cos * side) * SPEED * dt, -limit, limit);
    const nz = clamp(pose.z + (-cos * up + sin * side) * SPEED * dt, -limit, limit);
    if (!hits(nx, pose.z, roomId)) pose.x = nx;
    if (!hits(pose.x, nz, roomId)) pose.z = nz;
    world.style.transform = `translate3d(0, ${EYE * M}px, 0) rotateX(${pose.pitch}rad) rotateY(${pose.yaw}rad) translate3d(${-pose.x * M}px, 0, ${-pose.z * M}px)`;

    const facing = look(pose);
    const gaze = aim(pose);
    const sense = readSense(source, askedFocus, menuOpen, sigState);
    const { focusing, relaxing, gripping } = sense;
    const target = roomId === "bedroom" ? bedroomTarget(pose, flags, gaze) : "";
    let changed = false;
    if (roomId === "bedroom" && !sheetKind) {
      if (!flags.read) {
        mood.ink = clamp(mood.ink + (focusing ? dt / 3.2 : -dt / 5), 0, 1);
        if (mood.ink >= 1) { flags.read = true; changed = true; }
      } else if (!flags.lit) {
        mood.grip = gripping ? mood.grip + dt : 0;
        if (mood.grip >= 1) { flags.lit = true; changed = true; chime(); }
      } else if (flags.stuck && flags.seen && target === "door" && gripping) {
        mood.push = clamp(mood.push + dt / 1.25, 0, 1);
        if (mood.push >= 1 && !flags.door) { flags.door = true; changed = true; }
      } else if (!gripping) {
        mood.push = Math.max(0, mood.push - dt);
      }
    }
    if (sheetKind === "door" && !flags.seen && focusing) {
      mood.see = clamp(mood.see + dt / 2.4, 0, 1);
      if (mood.see >= 1) { flags.seen = true; changed = true; scrape(); renderDoor(); }
    } else if (sheetKind !== "door" && !flags.seen) {
      mood.see = Math.max(0, mood.see - dt / 3);
    }
    const onDial = sheetKind === "stand" || sheetKind === "drawer";
    if (onDial) {
      if (!gripping) {
        mood.dialArm = true;
        mood.dial = 0;
      } else if (mood.dialArm) {
        mood.dial = Math.min(1, mood.dial + dt / 0.45);
        if (mood.dial >= 1) {
          mood.dialArm = false;
          mood.dial = 0;
          tryLock();
        }
      }
    } else {
      mood.dial = 0;
      mood.dialArm = false;
    }
    wasGrip = gripping;
    const atPeephole = roomId === "corridor" && facing.north && pose.z < -1.15;

    if (!caught && atPeephole && focusing) {
      mood.threat = clamp(mood.threat + dt * 0.22, 0, 1);
      mood.calm = 0;
    } else if (!caught && mood.threat > 0 && relaxing) {
      mood.calm += dt;
      mood.threat = clamp(mood.threat - dt * 0.45, 0, 1);
      if (mood.calm >= 1.6) {
        mood.threat = 0;
        mood.calm = 0;
        flags.hid = true;
        chime();
      }
    } else if (!atPeephole) {
      mood.threat = clamp(mood.threat - dt * 0.25, 0, 1);
      mood.calm = 0;
    }

    if (!caught && mood.threat >= 1) {
      caught = true;
      mood.threat = 0;
      mood.calm = 0;
      pose.x = spec.arrive.x;
      pose.z = spec.arrive.z;
      pose.yaw = spec.arrive.yaw;
      pose.pitch = spec.arrive.pitch;
      sting();
      view.classList.add("caught");
      setTimeout(() => { caught = false; view.classList.remove("caught"); announced = ""; }, 900);
    }

    if (built.monster) {
      built.monster.classList.toggle("show", mood.threat > 0.08);
      built.monster.style.setProperty("--threat", mood.threat.toFixed(3));
    }
    if (mood.threat > 0.2 && now > nextBeat) {
      heartbeat(0.4 + mood.threat * 0.8);
      nextBeat = now + (mood.threat > 0.7 ? 420 : 780);
    }

    paint(facing, focusing, relaxing, gaze, target, gripping, sense);
    if (changed) snapshot();
    if (!leaving && !caught && !menuOpen && !sheetKind) {
      const throughDoor = Math.abs(pose.x) < 0.48;
      const exit = spec.exits.find((item) => throughDoor && facing[item.dir] && (item.dir === "north" ? pose.z < -HALF + 1.05 : pose.z > HALF - 1.05));
      if (exit && !(roomId === "bedroom" && !flags.door)) {
        leaving = true;
        if (exit.to === "ending") onEnter(snapshot({ roomId: "ending" }));
        else {
          const next = ROOMS[exit.to].arrive;
          onEnter(snapshot({ roomId: exit.to, ...next }));
        }
        return;
      }
    }
    requestAnimationFrame(frame);
  }

  function paint(facing, focusing, relaxing, gaze, target, gripping, sense) {
    view.classList.toggle("focusing", focusing);
    view.classList.toggle("hunted", mood.threat > 0.2);
    view.classList.toggle("wake", roomId === "bedroom" && !flags.lit);
    view.classList.toggle("looking", !!sheetKind);
    view.classList.toggle("lit", roomId === "bedroom" && flags.lit);
    view.classList.toggle("open", roomId === "bedroom" && flags.door);
    omen.style.opacity = roomId === "bedroom" && !flags.lit ? String(mood.ink) : "0";
    if (roomId === "bedroom") clock.hidden = !flags.lit;
    const heldItems = [];
    if (flags.photo) heldItems.push("全家福");
    if (flags.charm && !flags.stuck) heldItems.push("綠符");
    pocket.textContent = heldItems.join(" · ");
    const mark = view.querySelector(".door-mark.green");
    if (mark) mark.classList.toggle("on", flags.stuck);
    const northDoor = view.querySelector(".door.north");
    if (roomId === "bedroom" && northDoor) {
      const z = -HALF * M + 14;
      northDoor.style.transform = flags.door
        ? `translate(-50%, -108%) translateX(130px) translateZ(${z}px)`
        : `translate(-50%, -108%) translateZ(${z}px)`;
    }
    const line = roomId === "bedroom"
      ? bedroomLine(flags, mood, target, focusing, source)
      : caption(roomId, facing, focusing, relaxing, mood, flags, source);
    const actLabel = bedroomAct(flags, target, mood);
    act.hidden = !actLabel || !!sheetKind;
    if (actLabel) act.textContent = actLabel;
    if (line !== announced) {
      announced = line;
      prompt.textContent = line;
    }
    const ring = sheet.querySelector(".eye");
    if (ring) ring.style.setProperty("--see", String(mood.see));
    const live = sense || readSense(source, askedFocus, menuOpen, sigState);
    paintSense(live, target);
  }

  function paintSense(live, target) {
    eegMeter.fill.style.width = live.eegOn ? `${Math.round(live.p * 100)}%` : "0%";
    emgMeter.fill.style.width = live.emgOn ? `${Math.round(live.level * 100)}%` : "0%";
    eegMeter.row.classList.toggle("hot", live.focusing);
    eegMeter.row.classList.toggle("off", !live.eegOn);
    emgMeter.row.classList.toggle("hot", live.gripping);
    emgMeter.row.classList.toggle("off", !live.emgOn);
    const needEeg = (roomId === "bedroom" && !flags.read) || (sheetKind === "door" && !flags.seen) || (roomId === "corridor" && mood.threat > 0);
    const onDial = sheetKind === "stand" || sheetKind === "drawer";
    const needEmg = (roomId === "bedroom" && flags.read && !flags.lit) || onDial || (roomId === "bedroom" && flags.stuck && flags.seen && !flags.door && target === "door");
    sig.classList.toggle("need-eeg", needEeg);
    sig.classList.toggle("need-emg", needEmg);
    let prog = null;
    if (roomId === "bedroom" && !flags.read) prog = mood.ink;
    else if (roomId === "bedroom" && !flags.lit) prog = Math.min(1, mood.grip);
    else if (sheetKind === "door" && !flags.seen) prog = mood.see;
    else if (onDial) prog = mood.dial;
    else if (needEmg && target === "door") prog = mood.push;
    else if (roomId === "corridor" && mood.threat > 0) prog = mood.threat;
    task.hidden = prog == null || prog < 0.02;
    if (prog != null) taskFill.style.width = `${Math.round(prog * 100)}%`;
  }

  function openSheet(kind) {
    sheetKind = kind;
    sheet.hidden = false;
    announced = "";
    if (kind === "door") renderDoor();
    else if (kind === "window" || kind === "photo") renderPhoto();
    else if (kind === "stand" || kind === "drawer") renderDrawer();
    else renderDesk();
  }
  function closeSheet() {
    sheetKind = "";
    sheet.hidden = true;
    sheet.replaceChildren();
    announced = "";
  }
  function fillSheet(nodes, buttons) {
    const body = document.createElement("div");
    body.className = "sheet-body";
    body.append(...nodes);
    sheet.replaceChildren(body, actions(...buttons));
  }
  function renderDoor() {
    const bits = [head("房門"), eyeBox(), note(flags.seen
      ? "貓眼裡那道類人形的黑影拖行而過後，門外傳來一聲沉悶的撞擊，緊接著指甲刮擦門板，一路向走廊深處遠去。剛才過去的那是什麼？爸媽的腳步聲根本不是那樣。門上貼著「才」，鎖被死死卡住。窗戶全用黑布封死，連 Python 都寫在照片背面。他們到底在隱瞞什麼？我必須離開這裡。"
      : "湊近貓眼。正中間有個小紅點。看著它，把注意力放上去。")];
    const buttons = [];
    if (flags.charm && !flags.stuck) buttons.push(press("把綠色符紙貼上", stickCharm));
    else if (flags.stuck && !flags.seen) bits.push(note("綠符貼上了。貓眼還沒看清楚。"));
    else if (flags.stuck && flags.seen) bits.push(note("符紙對上了。退回來，看著門，握緊把它推開。"));
    else bits.push(note("門從外面卡住。黃符上只寫著「才」。"));
    buttons.push(press("放下", closeSheet));
    fillSheet(bits, buttons);
  }
  function renderPhoto() {
    const card = document.createElement("div");
    card.className = ui.flip ? "portrait back" : "portrait";
    if (!ui.flip) {
      const sofa = document.createElement("i");
      sofa.className = "sofa";
      card.append(sofa, fig("dad"), fig("mom"), fig("me"), fig("stranger"));
    } else {
      const num = document.createElement("b");
      num.textContent = "20260605";
      const scribble = document.createElement("em");
      scribble.textContent = "pyth";
      card.append(num, scribble);
    }
    const buttons = [press(ui.flip ? "看正面" : "翻到背面", () => { ui.flip = !ui.flip; renderPhoto(); })];
    const bits = [head("全家福"), card];
    if (!flags.photo) buttons.unshift(press("收進口袋", () => { flags.photo = true; snapshot(); closeSheet(); }));
    else bits.push(note("已經在口袋裡。"));
    buttons.push(press("放下", closeSheet));
    fillSheet(bits, buttons);
  }
  function renderDrawer() {
    const dial = document.createElement("div");
    dial.className = "dial";
    ui.digits.forEach((n, i) => {
      const key = document.createElement("button");
      key.type = "button";
      key.className = "digit";
      key.textContent = String(n);
      key.addEventListener("click", () => {
        ui.digits[i] = (ui.digits[i] + 1) % 10;
        key.textContent = String(ui.digits[i]);
        dial.classList.remove("shake");
      });
      dial.append(key);
    });
    fillSheet(
      [head("床頭櫃"), note("點數字輪轉。握拳約半秒，肌電確認。"), dial],
      [press("確認", tryLock), press("放下", closeSheet)],
    );
  }
  function renderDesk() {
    const title = sheetKind === "wardrobe" ? "衣櫃" : "書桌";
    const body = sheetKind === "wardrobe"
      ? "兩扇門關死。縫裡夾著一角黃紙，抽不出來。"
      : "螢幕是黑的，插座完全沒電。手機也按不亮。";
    fillSheet([head(title), note(body)], [press("放下", closeSheet)]);
  }
  function tryLock() {
    if (ui.digits.join("") === "260") {
      flags.charm = true;
      snapshot();
      chime();
      closeSheet();
      announced = "";
      prompt.textContent = "抽屜開了。裡面是一張綠色符紙，寫著「开」。";
    } else {
      const dial = sheet.querySelector(".dial");
      if (dial) {
        dial.classList.remove("shake");
        void dial.offsetWidth;
        dial.classList.add("shake");
      }
      sting();
    }
  }
  function stickCharm() {
    flags.stuck = true;
    snapshot();
    chime();
    renderDoor();
  }
  function eyeBox() {
    const eye = document.createElement("div");
    eye.className = "eye";
    eye.style.setProperty("--see", String(mood.see));
    const dot = document.createElement("i");
    dot.className = "dot";
    const shade = document.createElement("i");
    shade.className = flags.seen ? "shade passed" : "shade";
    eye.append(dot, shade);
    return eye;
  }

  function onKey(e) {
    const k = e.key.toLowerCase();
    if (k === "escape") {
      e.preventDefault();
      if (sheetKind) closeSheet();
      else setMenu(!menuOpen);
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      if (source?.sim?.emg) {
        if (e.type === "keydown" && !e.repeat) source.clenchOn();
        if (e.type === "keyup") source.clenchOff();
      }
      return;
    }
    if (!menuOpen && source?.sim?.eeg && e.type === "keydown" && !e.repeat) {
      if (k === "f") { askedFocus = true; source.setEeg("focus"); announced = ""; }
      if (k === "r") { source.setEeg("relax"); announced = ""; }
    }
    if (menuOpen || sheetKind) return;
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      e.preventDefault();
      if (e.type === "keydown") held.add(k);
      else held.delete(k);
      return;
    }
    try { ensureAudio(); } catch { /* 沒有聲音也不影響凝視 */ }
  }

  function setMenu(open) {
    menuOpen = open;
    panel.hidden = !open;
    held.clear();
    if (source?.sim?.emg) source.clenchOff();
    if (open && document.pointerLockElement === view) document.exitPointerLock?.();
    panelNote.textContent = "";
  }

  function ensureAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audio) audio = new Ctx();
    if (audio.state === "suspended") audio.resume();
    return audio;
  }
  function tone(freq, dur, type, volume) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.stop(ctx.currentTime + dur);
    } catch { /* 瀏覽器還沒允許出聲 */ }
  }
  function heartbeat(volume) { tone(48, 0.18, "sine", 0.05 * volume); tone(90, 0.08, "triangle", 0.03 * volume); }
  function chime() { tone(520, 0.35, "sine", 0.04); }
  function sting() { tone(70, 0.45, "sawtooth", 0.06); }
  function scrape() {
    tone(70, 0.3, "sine", 0.08);
    setTimeout(() => tone(240, 0.45, "sawtooth", 0.025), 180);
  }

  act.addEventListener("click", (e) => {
    e.stopPropagation();
    openCurrent();
  });

  function targetNow() {
    return roomId === "bedroom" ? bedroomTarget(pose, flags, aim(pose)) : "";
  }
  function openCurrent() {
    const spot = targetNow();
    if (spot === "door" && flags.seen && flags.charm && !flags.stuck) { stickCharm(); return; }
    if (spot === "window") { ui.flip = false; openSheet("window"); return; }
    if (spot) openSheet(spot);
  }

  function onPointerDown(e) {
    if (e.target.closest("button") || menuOpen || sheetKind || (roomId === "bedroom" && !flags.lit)) return;
    ensureAudio();
    dragging = true;
    view.setPointerCapture?.(e.pointerId);
    view.requestPointerLock?.();
  }
  function onPointerMove(e) {
    const locked = document.pointerLockElement === view;
    if (!locked && e.buttons !== 1) { dragging = false; return; }
    if (menuOpen) return;
    pose.yaw -= (e.movementX || 0) * 0.0022;
    pose.pitch = clamp(pose.pitch - (e.movementY || 0) * 0.0022, -0.55, 0.55);
  }
  function onPointerUp() { dragging = false; }

  addEventListener("keydown", onKey);
  addEventListener("keyup", onKey);
  view.addEventListener("pointerdown", onPointerDown);
  view.addEventListener("pointermove", onPointerMove);
  view.addEventListener("pointerup", onPointerUp);
  gear.addEventListener("click", () => setMenu(!menuOpen));
  saveBtn.addEventListener("click", () => { snapshot(); panelNote.textContent = "已存檔"; });
  resumeBtn.addEventListener("click", () => setMenu(false));
  leaveBtn.addEventListener("click", () => { snapshot(); onLeave(); });
  view.focus();
  paint(look(pose), false, false);
  requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      held.clear();
      dropSig.forEach((drop) => drop());
      removeEventListener("keydown", onKey);
      removeEventListener("keyup", onKey);
      if (source?.sim?.emg) source.clenchOff();
      if (document.pointerLockElement === view) document.exitPointerLock?.();
    },
  };
}

function bedroomLine(flags, mood, target, focusing, source) {
  const eegOn = !!(source?.state?.eeg_connected || source?.sim?.eeg);
  const emgOn = !!(source?.state?.emg_connected || source?.sim?.emg);
  if (!flags.read) {
    if (!eegOn) return "伸手不見五指。腦波沒有接上，字浮不出來。";
    return focusing ? "字慢慢清楚。" : "伸手不見五指。看著眼前，把注意力放上來。";
  }
  if (!flags.lit) {
    if (!emgOn) return "字已經清楚。肌電沒有接上，握不住。";
    return mood.grip > 0 ? "握住。" : "照那行字，握緊約一秒。";
  }
  if (target === "door") {
    if (!flags.stuck) return "門上貼著「才」。貓眼正中間有個紅點。";
    if (!flags.seen) return "綠符貼上了。貓眼還沒看清楚。";
    if (!flags.door) return mood.push > 0 ? "門在動。" : "看著門，握緊，把它推開。";
    return "門開了一條縫。往前走。";
  }
  if (target === "window") return flags.photo ? "黑布底下的全家福已經在口袋裡。" : "黑布下緣翹起來。可以掀開。";
  if (target === "stand") return flags.charm ? "抽屜已經開過。" : "床頭櫃上鎖著。鬧鐘停在 02:05。";
  if (target === "desk") return "電腦和插座都是死的。";
  if (target === "wardrobe") return "衣櫃門縫夾著一角黃紙。";
  return "床在左側，門在床尾。窗戶被黑布封死。";
}

function bedroomAct(flags, target, mood) {
  if (!flags.lit || !target) return "";
  if (target === "door") {
    if (!flags.seen) return "看貓眼";
    if (flags.charm && !flags.stuck) return "貼上綠符";
    return "";
  }
  if (target === "window") return "掀開黑布";
  if (target === "stand" && !flags.charm) return "轉開抽屜";
  if (target === "desk" || target === "wardrobe") return "查看";
  return "";
}

function bedroomTarget(pose, flags, gaze) {
  if (!flags.lit) return "";
  const near = HALF - 2.5;
  if (gaze.north && pose.z < -near) return "door";
  if (gaze.west && pose.x < -near) return "window";
  if (gaze.east && pose.x > near) return "stand";
  if (gaze.south && pose.z > near) return pose.x > 0.6 ? "wardrobe" : "desk";
  return "";
}

function aim(pose) {
  return {
    north: Math.abs(wrap(pose.yaw)) < 0.7,
    south: Math.abs(wrap(pose.yaw - Math.PI)) < 0.7,
    east: Math.abs(wrap(pose.yaw - Math.PI / 2)) < 0.7,
    west: Math.abs(wrap(pose.yaw + Math.PI / 2)) < 0.7,
  };
}

function head(text) {
  const node = document.createElement("h2");
  node.textContent = text;
  return node;
}
function note(text) {
  const node = document.createElement("p");
  node.className = "sheet-note";
  node.textContent = text;
  return node;
}
function press(text, onClick) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "btn";
  node.textContent = text;
  node.addEventListener("click", onClick);
  return node;
}
function fig(who) {
  const node = document.createElement("i");
  node.className = `person ${who}`;
  return node;
}
function actions(...nodes) {
  const row = document.createElement("div");
  row.className = "sheet-actions";
  row.append(...nodes);
  return row;
}
function meter(label) {
  const row = document.createElement("div");
  row.className = "meter";
  const name = document.createElement("span");
  name.textContent = label;
  const track = document.createElement("i");
  const fill = document.createElement("b");
  track.append(fill);
  row.append(name, track);
  return { row, fill, name };
}
function readSense(source, askedFocus, menuOpen, sigState = { emg: false, p: null }) {
  const st = source?.state || {};
  const eegOn = !!(st.eeg_connected || source?.sim?.eeg);
  const emgOn = !!(st.emg_connected || source?.sim?.emg);
  const p = typeof st.p_focus === "number" ? st.p_focus : (typeof sigState.p === "number" ? sigState.p : 0);
  const level = Math.max(0, Math.min(1, st.emg_level || 0));
  const holding = !!st.emg_active || !!sigState.emg || (st.emg_hold_s || 0) >= 0.05 || level >= 0.42;
  return {
    eegOn,
    emgOn,
    p,
    level,
    focusing: !!(askedFocus && eegOn && p >= 0.55),
    relaxing: !!(askedFocus && eegOn && p < 0.35),
    gripping: !!(emgOn && !menuOpen && holding),
  };
}

function caption(roomId, facing, focusing, relaxing, mood, flags) {
  if (roomId === "corridor") {
    if (mood.threat >= 1) return "祂抓住你了。你被退回走廊這一頭。";
    if (mood.threat > 0.2 && relaxing) return `閉著眼。再撐一下　${Math.round(Math.min(1, mood.calm / 1.6) * 100)}%`;
    if (mood.threat > 0.2) return "祂在看你。閉上眼，放鬆，不要再凝視。";
    if (facing.north) return flags.hid
      ? "貓眼後面空了。該記下的符號還沒寫。"
      : "凝視貓眼會把祂引來。想活，就不要看。";
    if (facing.south) return "後面是臥室。";
    return "牆上寫著：想知道真相，就凝視祂。想活下去，就不要看祂。";
  }
  if (roomId === "parlor") {
    if (facing.south) return "音樂盒停著。儀式節奏還沒寫，手冊也是空白的。";
    if (facing.north) return "過去就是祭壇。";
    return "客廳只剩音樂盒和一本空白手冊。";
  }
  if (facing.north) return "出口還沒有最後的順序。往前走，先離開這間。";
  if (facing.south) return "後面是客廳。";
  return "祭壇點著很多蠟燭。父母的錄音還沒放進來。";
}

function buildRoom(world, roomId) {
  const s = (HALF * 2 + 0.4) * M;
  const h = 3 * M;
  const zWall = -HALF * M;
  world.append(
    face("floor", s, s, `translate(-50%, -50%) rotateX(90deg) translateZ(0px)`),
    face("ceiling", s, s, `translate(-50%, -50%) rotateX(90deg) translateZ(${h}px)`),
    face("wall north", s, h, `translate(-50%, -100%) translateZ(${zWall}px)`),
    face("wall south", s, h, `translate(-50%, -100%) rotateY(180deg) translateZ(${zWall}px)`),
    face("wall west", s, h, `translate(-50%, -100%) rotateY(90deg) translateZ(${zWall}px)`),
    face("wall east", s, h, `translate(-50%, -100%) rotateY(-90deg) translateZ(${zWall}px)`),
    door("north"),
    door("south"),
  );
  skirt(world);
  talismans(world, roomId === "altar" ? 6 : roomId === "bedroom" ? 0 : 3);
  let monster = null;
  if (roomId === "bedroom") {
    const north = world.querySelector(".door.north");
    const yellow = document.createElement("span");
    yellow.className = "door-mark";
    yellow.textContent = "才";
    const green = document.createElement("span");
    green.className = "door-mark green";
    green.textContent = "开";
    north.append(yellow, green, face("peephole", 28, 28, "translate(-50%, -20%)"));
    world.append(face("opening", 100, 250, `translate(-50%, -108%) translateZ(${-HALF * M + 18}px)`));
    world.append(face("doorslit", 90, 10, `translate(-50%, -100%) translateY(${-0.02 * M}px) translateZ(${-HALF * M + 36}px)`));
    world.append(face("rug", 320, 220, `translate(-50%, -50%) rotateX(90deg) translateZ(4px)`));
    furnishBedroom(world);
  } else if (roomId === "corridor") {
    world.append(peephole(), warning());
    monster = creature();
    world.append(monster);
  } else if (roomId === "parlor") {
    world.append(
      musicBox(),
      manual(),
      face("candle", 28, 70, `translate(-50%, -100%) translateX(${-0.9 * M}px) translateY(${-0.1 * M}px)`),
      face("candle", 28, 80, `translate(-50%, -100%) translateX(${0.9 * M}px) translateY(${-0.1 * M}px)`),
    );
  } else {
    world.append(altarTable(), recorder());
    for (const x of [-1.3, -0.65, 0.65, 1.3]) {
      world.append(face("candle", 24, 64 + Math.abs(x) * 10, `translate(-50%, -100%) translateX(${x * M}px) translateY(${-0.55 * M}px) translateZ(${zWall + 80}px)`));
    }
  }
  return { monster };
}

function peephole() {
  return face("peephole", 36, 36, `translate(-50%, -50%) translateY(${-1.55 * M}px) translateZ(${-HALF * M + 20}px)`);
}

function warning() {
  const board = face("warning", 220, 320, `translate(-50%, -70%) rotateY(-90deg) translateY(${-1.4 * M}px) translateZ(${-HALF * M + 16}px)`);
  const ink = document.createElement("p");
  ink.className = "ink shown warn";
  for (const line of ["想知道真相", "就凝視祂", "想活下去", "就不要看祂"]) {
    const span = document.createElement("span");
    span.textContent = line;
    ink.append(span);
  }
  board.append(ink);
  return board;
}

function creature() {
  const body = face("monster", 230, 520, `translate(-50%, -92%) translateY(${-0.15 * M}px) translateZ(${-1.35 * M}px)`);
  const skull = document.createElement("span");
  skull.className = "skull";
  const left = document.createElement("span");
  left.className = "arm left";
  const right = document.createElement("span");
  right.className = "arm right";
  body.append(skull, left, right);
  return body;
}

function musicBox() {
  const box = face("music-box", 160, 200, `translate(-50%, -50%) rotateY(180deg) translateY(${-1.15 * M}px) translateZ(${-HALF * M + 18}px)`);
  const cap = document.createElement("span");
  cap.textContent = "音樂盒";
  box.append(cap);
  return box;
}

function manual() {
  const book = face("manual", 180, 240, `translate(-50%, -50%) rotateY(180deg) translateX(${-1.15 * M}px) translateY(${-1.35 * M}px) translateZ(${-HALF * M + 16}px)`);
  const cap = document.createElement("span");
  cap.textContent = "空白";
  book.append(cap);
  return book;
}

function altarTable() {
  return face("altar", 420, 220, `translate(-50%, -100%) translateY(${-0.15 * M}px) translateZ(${-HALF * M + 70}px)`);
}

function recorder() {
  const box = face("recorder", 120, 70, `translate(-50%, -100%) translateY(${-0.72 * M}px) translateZ(${-HALF * M + 90}px)`);
  const cap = document.createElement("span");
  cap.textContent = "錄音";
  box.append(cap);
  return box;
}

function talismans(world, count) {
  const spots = [-1.5, -0.4, 0.7, 1.5, -1.1, 1.1];
  for (let i = 0; i < count; i++) {
    const x = spots[i];
    const wall = i % 2 === 0 ? "rotateY(180deg)" : "";
    const z = -HALF * M + 10;
    world.append(face("talisman", 46, 150, `translate(-50%, -100%) ${wall} translateX(${x * M}px) translateY(${-1.7 * M}px) translateZ(${z}px)`));
  }
}

function door(dir) {
  const spin = dir === "south" ? "rotateY(180deg)" : "";
  return face(`door ${dir}`, 120, 260, `translate(-50%, -108%) ${spin} translateZ(${-HALF * M + 14}px)`);
}

function hits(x, z, roomId) {
  return (SOLIDS[roomId] || []).some((b) => Math.abs(x - b.x) < b.hw + BODY && Math.abs(z - b.z) < b.hd + BODY);
}

function skirt(world) {
  const len = HALF * 2 - 0.2;
  box(world, "trim", 0, -HALF + 0.08, len, 0.16, 0.1);
  box(world, "trim", 0, HALF - 0.08, len, 0.16, 0.1);
  box(world, "trim", -HALF + 0.08, 0, 0.1, 0.16, len);
  box(world, "trim", HALF - 0.08, 0, 0.1, 0.16, len);
}

function furnishBedroom(world) {
  box(world, "bed", EAST, -0.25, 1.2, 0.5, 2.45);
  box(world, "headboard", EAST, 1.02, 1.25, 0.95, 0.1);
  box(world, "pillow", EAST, 0.72, 0.62, 0.14, 0.36, 0.5);
  box(world, "nightstand", EAST, 1.55, 0.58, 0.58, 0.48);
  box(world, "alarm", EAST - 0.08, 1.42, 0.26, 0.14, 0.06, 0.58);
  box(world, "phone", EAST + 0.08, 1.66, 0.1, 0.02, 0.18, 0.58);
  box(world, "desk", -1.3, SOUTH, 1.7, 0.74, 0.68);
  box(world, "monitor", -1.3, SOUTH + 0.18, 0.72, 0.46, 0.08, 0.74);
  box(world, "chair", -1.3, SOUTH - 0.85, 0.42, 0.48, 0.42);
  box(world, "bookcase", 0.55, SOUTH, 0.74, 1.8, 0.4);
  box(world, "wardrobe", 2.15, SOUTH - 0.05, 0.98, 1.95, 0.58);
  box(world, "paper-corner", 2.48, SOUTH - 0.32, 0.05, 0.18, 0.02, 1.25);
  decal(world, "window", -HALF + 0.04, 0.2, 1.45, 1.7, 0.2);
  decal(world, "cloth", -HALF + 0.12, 0.2, 1.7, 2.05, 0.05);
}

function decal(parent, cls, x, z, w, h, lift) {
  const g = document.createElement("div");
  g.className = "prop";
  g.style.transform = `translate3d(${x * M}px, ${-lift * M}px, ${z * M}px)`;
  g.append(face(cls, w * M, h * M, `rotateY(90deg) translate(-50%, -100%)`));
  parent.append(g);
}

function box(parent, cls, x, z, w, h, d, lift = 0) {
  const g = document.createElement("div");
  g.className = "prop";
  g.style.transform = `translate3d(${x * M}px, ${-lift * M}px, ${z * M}px)`;
  const W = w * M;
  const H = h * M;
  const D = d * M;
  g.append(
    face(`${cls} top`, W, D, `rotateX(90deg) translate(-50%, -50%) translateZ(${H}px)`),
    face(`${cls} south`, W, H, `translate(-50%, -100%) translateZ(${D / 2}px)`),
    face(`${cls} north`, W, H, `rotateY(180deg) translate(-50%, -100%) translateZ(${D / 2}px)`),
    face(`${cls} east`, D, H, `rotateY(90deg) translate(-50%, -100%) translateZ(${W / 2}px)`),
    face(`${cls} west`, D, H, `rotateY(-90deg) translate(-50%, -100%) translateZ(${W / 2}px)`),
  );
  parent.append(g);
}

function face(className, w, h, transform, origin) {
  const el = document.createElement("div");
  el.className = `face ${className}`;
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  if (origin) el.style.transformOrigin = origin;
  el.style.transform = transform;
  return el;
}

function button(text) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "btn";
  node.textContent = text;
  return node;
}

function look(pose) {
  return {
    north: pose.z < -1.35 && Math.abs(wrap(pose.yaw)) < 0.75,
    south: pose.z > 1.35 && Math.abs(wrap(pose.yaw - Math.PI)) < 0.75,
  };
}

function axis(held, pos, pos2, neg, neg2) {
  return (held.has(pos) || held.has(pos2) ? 1 : 0) - (held.has(neg) || held.has(neg2) ? 1 : 0);
}

function normalize(id) {
  if (id === "entrance") return "bedroom";
  return ROOMS[id] ? id : "bedroom";
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function wrap(rad) { return Math.atan2(Math.sin(rad), Math.cos(rad)); }
