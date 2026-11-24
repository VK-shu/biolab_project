// 第一人稱殼：四關由 levels/ 各自負責建場與通關條件。
// 模擬與實機同一套判斷；模擬用 F／R／空白，實機走 EMG／EEG／眨眼事件。

import { writeSave } from "./save.js";
import { LEVELS, roomTitle as titleOf } from "./levels/registry.js";
import * as bedroom from "./levels/01_bedroom/index.js";
import * as rhythm from "./levels/02_rhythm/index.js";
import * as chase from "./levels/03_chase/index.js";
import * as gate from "./levels/04_gate/index.js";
import { bindSignals, readSense } from "./shared/sense.js";
import {
  EYE, HALF, M, SPEED, WALL, aim, axis, clamp, hits, look,
} from "./shared/space.js";

export function roomTitle(id) {
  return titleOf(id);
}

export function mountRoom(root, save, { source, onLeave, onEnter }) {
  const roomId = normalize(save.roomId);
  const level = LEVELS[roomId] || LEVELS.bedroom;
  const spec = level.meta;
  const flags = {
    read: !!save.flags?.read,
    lit: !!save.flags?.lit,
    seen: !!save.flags?.seen,
    photo: !!save.flags?.photo,
    charm: !!save.flags?.charm,
    stuck: !!save.flags?.stuck,
    door: !!save.flags?.door,
    beat: !!save.flags?.beat,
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
  const built = level.build(world);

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
  clock.textContent = spec.clock || "";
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
  const eegMeter = meter("腦波");
  const emgMeter = meter("握力");
  const sig = document.createElement("aside");
  sig.className = "sig";
  if (source?.sim?.eeg) eegMeter.name.textContent = "腦波 F/R";
  if (source?.sim?.emg) emgMeter.name.textContent = "握力 空白";
  const blinkTag = document.createElement("p");
  blinkTag.className = "sig-blink";
  blinkTag.textContent = roomId === "parlor" ? `眨眼：0 / ${chase.BLINK_LIMIT}` : "眨眼：待機";
  const sigHint = document.createElement("p");
  sigHint.className = "sig-hint";
  const hasSim = !!(source?.sim?.eeg || source?.sim?.emg);
  sigHint.textContent = hasSim
    ? "模擬：F 專注 · R 放鬆 · 空白 握力 · B 眨眼"
    : "實機：EEG／EMG／眨眼即時訊號";
  sig.append(eegMeter.row, emgMeter.row, blinkTag, sigHint);
  const task = document.createElement("div");
  task.className = "task";
  task.hidden = true;
  const taskFill = document.createElement("i");
  task.append(taskFill);

  const BASE_PERSP = 480;
  let zoom = 1;
  const zoomBar = document.createElement("div");
  zoomBar.className = "zoom-bar";
  const zoomOutBtn = button("－");
  const zoomResetBtn = button("1.0×");
  const zoomInBtn = button("＋");
  zoomOutBtn.title = "縮小畫面 (-)";
  zoomResetBtn.title = "重設縮放 (0)";
  zoomInBtn.title = "放大畫面 (+)";
  zoomBar.append(zoomOutBtn, zoomResetBtn, zoomInBtn);
  function setZoom(next) {
    zoom = clamp(Math.round(next * 20) / 20, 0.75, 2.5);
    view.style.perspective = `${Math.round(BASE_PERSP * zoom)}px`;
    zoomResetBtn.textContent = `${zoom.toFixed(1)}×`;
  }
  setZoom(1);
  zoomOutBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(zoom - 0.2); });
  zoomInBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(zoom + 0.2); });
  zoomResetBtn.addEventListener("click", (e) => { e.stopPropagation(); setZoom(1); });

  root.replaceChildren(view, omen, cross, prompt, task, act, sheet, sig, hud, panel, zoomBar);

  const pose = {
    x: save.x ?? spec.arrive.x,
    z: save.z ?? spec.arrive.z,
    yaw: save.yaw ?? spec.arrive.yaw,
    pitch: save.pitch ?? spec.arrive.pitch,
  };
  const limit = HALF - WALL;
  pose.x = clamp(pose.x, -limit, limit);
  pose.z = clamp(pose.z, -limit, limit);
  if (hits(pose.x, pose.z, spec.solids)) {
    pose.x = spec.arrive.x;
    pose.z = spec.arrive.z;
  }

  const mood = {
    threat: 0,
    calm: 0,
    peak: 0,
    blinks: 0,
    pray: 0,
    ink: flags.read ? 1 : 0,
    grip: 0,
    push: 0,
    see: flags.seen ? 1 : 0,
    dial: 0,
    dialArm: false,
    rhythm: flags.beat ? "done" : "",
    caught: false,
    passed: flags.hid,
  };
  const sigState = { emg: false, p: null };
  const dropSig = bindSignals(source, sigState);
  let blinkFlashTimer = null;
  if (source?.on) {
    // 眨眼事件（實機與模擬共用）：閃一下提示；在客廳時怪物靠近一步，累積到上限就被殺。
    dropSig.push(source.on("blink", () => {
      blinkTag.classList.add("flash");
      clearTimeout(blinkFlashTimer);
      blinkFlashTimer = setTimeout(() => blinkTag.classList.remove("flash"), 360);
      if (roomId !== "parlor" || menuOpen || sheetKind || overlayBusy || caught || flags.hid) return;
      if (chase.onBlink(mood).caught) killedByBlinks();
      else chase.paintMonster(built.monster, mood.threat, flags.hid);
    }));
  }

  const ui = { digits: [0, 0, 0], flip: false };
  let sheetKind = "";
  // 模擬器一開始預設是專注，玩家還沒按 F／R 之前不算專注或放鬆。
  let askedFocus = !source?.sim?.eeg;
  if (source?.sim?.eeg) source.setEeg("relax");
  const held = new Set();
  let running = true;
  let leaving = false;
  let caught = false;
  let last = performance.now();
  let announced = "";
  let menuOpen = false;
  let audio = null;
  let nextBeat = 0;
  let rhythmSession = null;
  let overlayBusy = false;

  if (roomId === "corridor" && !flags.beat) {
    setTimeout(() => {
      if (running && !flags.beat && !overlayBusy) startRhythm();
    }, 600);
  }
  if (roomId === "altar") {
    setTimeout(() => {
      if (running && !sheetKind) openGate();
    }, 400);
  }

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
    const frozen = menuOpen || sheetKind || overlayBusy || (roomId === "bedroom" && !flags.lit);
    const up = frozen ? 0 : axis(held, "w", "arrowup", "s", "arrowdown");
    const side = frozen ? 0 : axis(held, "d", "arrowright", "a", "arrowleft");
    const sin = Math.sin(pose.yaw);
    const cos = Math.cos(pose.yaw);
    const nx = clamp(pose.x + (sin * up + cos * side) * SPEED * dt, -limit, limit);
    const nz = clamp(pose.z + (-cos * up + sin * side) * SPEED * dt, -limit, limit);
    if (!hits(nx, pose.z, spec.solids)) pose.x = nx;
    if (!hits(pose.x, nz, spec.solids)) pose.z = nz;
    world.style.transform = `translate3d(0, ${EYE * M}px, 0) rotateX(${pose.pitch}rad) rotateY(${pose.yaw}rad) translate3d(${-pose.x * M}px, 0, ${-pose.z * M}px)`;

    const facing = look(pose);
    const gaze = aim(pose);
    const sense = readSense(source, askedFocus, menuOpen || overlayBusy, sigState);
    const { focusing, relaxing, gripping } = sense;
    const target = roomId === "bedroom" ? bedroom.target(pose, flags, gaze) : "";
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

    if (roomId === "parlor") {
      if (!flags.hid && !caught && !overlayBusy) {
        const result = chase.tick(mood, {
          dt,
          relaxing,
          frozen: menuOpen || sheetKind,
        });
        if (result.passed) {
          flags.hid = true;
          changed = true;
          chime();
        }
        if (mood.threat > 0.2 && now > nextBeat) {
          heartbeat(0.4 + mood.threat * 0.8);
          nextBeat = now + (mood.threat > 0.7 ? 420 : 780);
        }
      }
      chase.paintMonster(built.monster, mood.threat, flags.hid);
    }

    paint(facing, focusing, relaxing, target, gripping, sense);
    if (changed) snapshot();
    if (!leaving && !caught && !menuOpen && !sheetKind && !overlayBusy) {
      const throughDoor = Math.abs(pose.x) < 0.48;
      const exit = spec.exits.find((item) => throughDoor && facing[item.dir]
        && (item.dir === "north" ? pose.z < -HALF + 1.05 : pose.z > HALF - 1.05));
      if (exit) {
        const allowed = level.canExit
          ? (exit.dir === "north" || exit.dir === "south"
            ? level.canExit(flags, exit.dir)
            : level.canExit(flags))
          : true;
        if (allowed) {
          leaving = true;
          if (exit.to === "ending") onEnter(snapshot({ roomId: "ending" }));
          else {
            const next = (LEVELS[exit.to] || LEVELS.bedroom).meta.arrive;
            onEnter(snapshot({ roomId: exit.to, ...next }));
          }
          return;
        }
        if (roomId === "corridor" && exit.dir === "north" && !flags.beat && !overlayBusy) {
          startRhythm();
        }
      }
    }
    requestAnimationFrame(frame);
  }

  function paint(facing, focusing, relaxing, target, gripping, sense) {
    view.classList.toggle("focusing", focusing);
    view.classList.toggle("hunted", roomId === "parlor" && mood.threat > 0.2);
    view.classList.toggle("wake", roomId === "bedroom" && !flags.lit);
    view.classList.toggle("looking", !!sheetKind || overlayBusy);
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

    let line = "";
    if (roomId === "bedroom") line = bedroom.line(flags, mood, target, focusing, source);
    else if (roomId === "corridor") line = rhythm.line(flags, mood);
    else if (roomId === "parlor") line = chase.line(flags, mood, relaxing);
    else line = gate.line();

    const actLabel = roomId === "bedroom" ? bedroom.actLabel(flags, target)
      : (roomId === "corridor" && !flags.beat ? "開始節奏" : "");
    act.hidden = !actLabel || !!sheetKind || overlayBusy;
    if (actLabel) act.textContent = actLabel;
    if (line !== announced) {
      announced = line;
      prompt.textContent = line;
    }
    const ring = sheet.querySelector(".eye");
    if (ring) ring.style.setProperty("--see", String(mood.see));
    paintSense(sense || readSense(source, askedFocus, menuOpen || overlayBusy, sigState), target);
  }

  function paintSense(live, target) {
    eegMeter.fill.style.width = live.eegOn && live.hasP ? `${Math.round(live.p * 100)}%` : "0%";
    emgMeter.fill.style.width = live.emgOn ? `${Math.round(live.level * 100)}%` : "0%";
    eegMeter.row.classList.toggle("hot", live.focusing);
    eegMeter.row.classList.toggle("calm", live.relaxing);
    eegMeter.row.classList.toggle("off", !live.eegOn);
    emgMeter.row.classList.toggle("hot", live.gripping);
    emgMeter.row.classList.toggle("off", !live.emgOn);
    if (live.focusing) eegMeter.name.textContent = source?.sim?.eeg ? "專注中 F" : "專注中";
    else if (live.relaxing) eegMeter.name.textContent = source?.sim?.eeg ? "放鬆中 R" : "放鬆中";
    else eegMeter.name.textContent = source?.sim?.eeg ? "腦波 F/R" : "腦波";
    if (roomId === "parlor") {
      blinkTag.textContent = flags.hid ? "眨眼：已安全" : `眨眼：${mood.blinks} / ${chase.BLINK_LIMIT}`;
    }
    const need = roomId === "bedroom" ? bedroom.senseNeed(flags, sheetKind, target)
      : roomId === "corridor" ? rhythm.senseNeed(flags, mood)
        : roomId === "parlor" ? chase.senseNeed(flags)
          : gate.senseNeed();
    sig.classList.toggle("need-eeg", !!need.eeg);
    sig.classList.toggle("need-emg", !!need.emg);
    let prog = null;
    if (roomId === "bedroom" && !flags.read) prog = mood.ink;
    else if (roomId === "bedroom" && !flags.lit) prog = Math.min(1, mood.grip);
    else if (sheetKind === "door" && !flags.seen) prog = mood.see;
    else if (sheetKind === "stand" || sheetKind === "drawer") prog = mood.dial;
    else if (need.emg && target === "door") prog = mood.push;
    else if (roomId === "parlor" && mood.pray > 0) prog = mood.pray / chase.PRAY_S;
    task.hidden = prog == null || prog < 0.02;
    if (prog != null) taskFill.style.width = `${Math.round(prog * 100)}%`;
  }

  // 被怪物殺掉：退回客廳入口，眨眼次數歸零。
  function killedByBlinks() {
    caught = true;
    mood.caught = true;
    pose.x = spec.arrive.x;
    pose.z = spec.arrive.z;
    pose.yaw = spec.arrive.yaw;
    pose.pitch = spec.arrive.pitch;
    sting();
    view.classList.add("caught");
    setTimeout(() => {
      caught = false;
      mood.caught = false;
      view.classList.remove("caught");
      announced = "";
    }, 900);
    snapshot();
  }

  function startRhythm() {
    if (flags.beat || overlayBusy) return;
    overlayBusy = true;
    mood.rhythm = "play";
    announced = "";
    held.clear();
    if (source?.sim?.emg) source.clenchOff();
    rhythmSession = rhythm.openRhythm(root, source, {
      onPass() {
        flags.beat = true;
        mood.rhythm = "done";
        overlayBusy = false;
        rhythmSession = null;
        snapshot();
        chime();
        announced = "";
      },
      onLeave() {
        overlayBusy = false;
        rhythmSession = null;
        mood.rhythm = "";
        announced = "";
      },
    });
  }

  function openGate() {
    sheetKind = "gate";
    sheet.hidden = false;
    gate.openStub(fillSheet, {
      onEnd() {
        leaving = true;
        onEnter(snapshot({ roomId: "ending" }));
      },
      onBack() {
        closeSheet();
        leaving = true;
        const next = chase.meta.arrive;
        onEnter(snapshot({ roomId: "parlor", ...next }));
      },
    });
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
    const titleText = sheetKind === "wardrobe" ? "衣櫃" : "書桌";
    const body = sheetKind === "wardrobe"
      ? "兩扇門關死。縫裡夾著一角黃紙，抽不出來。"
      : "螢幕是黑的，插座完全沒電。手機也按不亮。";
    fillSheet([head(titleText), note(body)], [press("放下", closeSheet)]);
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
      else if (!overlayBusy) setMenu(!menuOpen);
      return;
    }
    if (e.code === "Space") {
      if (overlayBusy) return;
      e.preventDefault();
      if (source?.sim?.emg) {
        if (e.type === "keydown" && !e.repeat) source.clenchOn();
        if (e.type === "keyup") source.clenchOff();
      }
      return;
    }
    if (!menuOpen && !overlayBusy && source?.sim?.eeg && e.type === "keydown" && !e.repeat) {
      if (k === "f") { askedFocus = true; source.setEeg("focus"); announced = ""; }
      if (k === "r") { askedFocus = true; source.setEeg("relax"); announced = ""; }
      if (k === "b") { source.blink(); }
    }
    if (menuOpen || sheetKind || overlayBusy) return;
    if (e.type === "keydown") {
      if (k === "=" || k === "+") { e.preventDefault(); setZoom(zoom + 0.2); return; }
      if (k === "-" || k === "_") { e.preventDefault(); setZoom(zoom - 0.2); return; }
      if (k === "0") { e.preventDefault(); setZoom(1); return; }
    }
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      e.preventDefault();
      if (e.type === "keydown") held.add(k);
      else held.delete(k);
    }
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
    if (roomId === "corridor" && !flags.beat) {
      startRhythm();
      return;
    }
    openCurrent();
  });

  function openCurrent() {
    const spot = bedroom.target(pose, flags, aim(pose));
    if (spot === "door" && flags.seen && flags.charm && !flags.stuck) { stickCharm(); return; }
    if (spot === "window") { ui.flip = false; openSheet("window"); return; }
    if (spot) openSheet(spot);
  }

  function onPointerDown(e) {
    if (e.target.closest("button") || menuOpen || sheetKind || overlayBusy || (roomId === "bedroom" && !flags.lit)) return;
    ensureAudio();
    view.setPointerCapture?.(e.pointerId);
    view.requestPointerLock?.();
  }
  function onPointerMove(e) {
    const locked = document.pointerLockElement === view;
    if (!locked && e.buttons !== 1) return;
    if (menuOpen || overlayBusy) return;
    pose.yaw -= (e.movementX || 0) * 0.0022;
    pose.pitch = clamp(pose.pitch - (e.movementY || 0) * 0.0022, -0.85, 0.65);
  }
  function onWheel(e) {
    if (menuOpen || sheetKind || overlayBusy) return;
    e.preventDefault();
    setZoom(zoom + (e.deltaY < 0 ? 0.15 : -0.15));
  }

  addEventListener("keydown", onKey);
  addEventListener("keyup", onKey);
  view.addEventListener("pointerdown", onPointerDown);
  view.addEventListener("pointermove", onPointerMove);
  view.addEventListener("wheel", onWheel, { passive: false });
  gear.addEventListener("click", () => setMenu(!menuOpen));
  saveBtn.addEventListener("click", () => { snapshot(); panelNote.textContent = "已存檔"; });
  resumeBtn.addEventListener("click", () => setMenu(false));
  leaveBtn.addEventListener("click", () => { snapshot(); onLeave(); });
  view.focus();
  if (roomId === "parlor") chase.paintMonster(built.monster, mood.threat, flags.hid);
  paint(look(pose), false, false, "", false);
  requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      held.clear();
      clearTimeout(blinkFlashTimer);
      rhythmSession?.stop();
      dropSig.forEach((drop) => drop());
      removeEventListener("keydown", onKey);
      removeEventListener("keyup", onKey);
      view.removeEventListener("wheel", onWheel);
      if (source?.sim?.emg) source.clenchOff();
      if (document.pointerLockElement === view) document.exitPointerLock?.();
    },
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
function button(text) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "btn";
  node.textContent = text;
  return node;
}
function normalize(id) {
  if (id === "entrance") return "bedroom";
  return LEVELS[id] ? id : "bedroom";
}
