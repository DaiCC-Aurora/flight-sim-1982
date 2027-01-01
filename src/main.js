// ---------------------------------------------------------------------------
// main.js — boot screen, fixed-step loop, HUD and overlays.
// ---------------------------------------------------------------------------

import { World, KNOT, clamp } from './world.js';
import { FlightModel } from './physics.js';
import { Renderer, VIEW_W, VIEW_H } from './renderer.js';
import { drawPanel, PANEL_Y } from './panel.js';
import { Input } from './input.js';
import { initTouch } from './touch.js';
import { AudioSystem } from './audio.js';
import { paletteFor, SKIN_ORDER, SKIN_LABELS, rgba } from './theme.js';
import { text, line, rect, fillRect, blink, corners, formatClock } from './ui.js';

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const world = new World();
const model = new FlightModel(world);
const renderer = new Renderer(canvas);
const input = new Input();
const touchUI = initTouch(input);
const audio = new AudioSystem();

const state = {
  mode: 'boot',            // boot | fly
  paused: false,
  skin: 'mono',
  tod: 'day',
  map: false,
  help: false,
  toasts: [],
  muted: false,
};

window.__sim = { model, world, state, input, audio, touchUI };

const touchMode = () => document.body.classList.contains('touch');

canvas.addEventListener('pointerdown', (e) => {
  if (state.mode === 'boot') {
    e.preventDefault();
    dismissBoot();
  }
});

// Create/resume the AudioContext inside a real user gesture (needed by iOS).
window.addEventListener('pointerdown', () => audio.start(), { passive: true });

function dismissBoot() {
  if (state.mode !== 'boot') return;
  state.mode = 'fly';
  input.anyKeyPressed = false;
  input.drainActions();
  audio.start();
}

function toast(msg, color) {
  state.toasts.push({ msg, color, until: performance.now() + 4200 });
  if (state.toasts.length > 4) state.toasts.shift();
}

function resetFlight() {
  model.reset();
  input.reset(model);
  state.paused = false;
  state.toasts = [];
  toast('RESET — MEIGS FIELD RUNWAY 36', 'ok');
}

function handleActions() {
  for (const a of input.drainActions()) {
    switch (a) {
      case 'flaps': {
        const next = { 0: 10, 10: 20, 20: 30, 30: 0 }[model.flaps] ?? 0;
        model.setFlaps(next);
        toast(`FLAPS ${next}°`, 'ok');
        audio.click();
        break;
      }
      case 'parkbrake':
        model.parkingBrake = !model.parkingBrake;
        toast(model.parkingBrake ? 'PARKING BRAKE SET' : 'PARKING BRAKE RELEASED', 'caution');
        break;
      case 'pause':
        if (state.mode === 'fly' && !model.crashed) state.paused = !state.paused;
        break;
      case 'reset':
        resetFlight();
        break;
      case 'map':
        state.map = !state.map;
        break;
      case 'help':
        state.help = !state.help;
        break;
      case 'help-close':
        state.help = false;
        break;
      case 'skin-mono': state.skin = 'mono'; break;
      case 'skin-green': state.skin = 'green'; break;
      case 'skin-color': state.skin = 'color'; break;
      case 'skin-next': {
        const i = SKIN_ORDER.indexOf(state.skin);
        state.skin = SKIN_ORDER[(i + 1) % SKIN_ORDER.length];
        toast(`SKIN: ${SKIN_LABELS[state.skin]}`, 'ok');
        break;
      }
      case 'tod': {
        const order = ['day', 'dusk', 'night'];
        state.tod = order[(order.indexOf(state.tod) + 1) % 3];
        toast(`TIME OF DAY: ${state.tod.toUpperCase()}`, 'ok');
        break;
      }
      case 'mute':
        state.muted = !state.muted;
        audio.setMuted(state.muted);
        toast(state.muted ? 'SOUND OFF' : 'SOUND ON', 'ok');
        break;
    }
  }
}

function handleEvents() {
  for (const ev of model.drainEvents()) {
    if (ev.type === 'liftoff') toast('LIFTOFF — POSITIVE RATE', 'ok');
    else if (ev.type === 'touchdown') {
      const hard = ev.fpm > 600;
      toast(
        `TOUCHDOWN ${ev.fpm} FPM — ${ev.runway ? 'ON RUNWAY' : 'OFF RUNWAY'}${hard ? ' (FIRM)' : ''}`,
        hard ? 'caution' : 'ok',
      );
      audio.thump(ev.fpm);
    } else if (ev.type === 'stall') toast('STALL — LOWER THE NOSE', 'danger');
    else if (ev.type === 'stallRecovered') toast('STALL RECOVERED', 'ok');
    else if (ev.type === 'crash') audio.crash();
  }
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

function windInfo() {
  const w = model.windBase;
  const spd = Math.hypot(w.x, w.y) / KNOT;
  if (spd < 0.5) return 'CALM';
  const from = ((Math.atan2(-w.x, -w.y) * 180 / Math.PI) + 360) % 360;
  return `${String(Math.round(from / 10) * 10 % 360).padStart(3, '0')}/${String(Math.round(spd)).padStart(2, '0')}`;
}

function drawHUD(pal, now) {
  const tel = model.telemetry();
  const c = pal.panel;
  text(ctx, `IAS ${String(Math.round(tel.ias)).padStart(3, '0')} KT   ALT ${String(Math.round(tel.altFt)).padStart(5, '0')} FT`, 10, 16, { size: 10, color: c, weight: 700 });
  text(ctx, `HDG ${String(Math.round(tel.hdg) % 360).padStart(3, '0')}°   VS ${tel.vsFpm >= 0 ? '+' : ''}${String(Math.round(tel.vsFpm)).padStart(4, '0')} FPM`, 10, 30, { size: 10, color: c });
  text(ctx, 'MEIGS FIELD · CHICAGO', 630, 16, { size: 9, color: pal.panelDim, align: 'right' });
  text(ctx, `${SKIN_LABELS[state.skin]} · ${state.tod.toUpperCase()} · ${formatClock(720 + tel.time / 60)}`, 630, 30, { size: 9, color: pal.panelDim, align: 'right' });
  const aps = world.airports
    .map((a) => ({ code: a.code, d: Math.hypot(a.cx - model.position.x, a.cy - model.position.y) / 1852 }))
    .sort((p, q) => p.d - q.d);
  const near = aps[0];
  text(ctx, near.d < 0.3 ? `ON FIELD ${near.code}` : `NEAREST FIELD ${near.code} ${near.d.toFixed(1)} NM`, 630, 44, { size: 9, color: pal.panelDim, align: 'right' });

  if (tel.stall && blink(now / 1000, 3)) {
    text(ctx, '◄ STALL ►', 320, 52, { size: 14, color: pal.danger, align: 'center', weight: 700, spacing: 2 });
  } else if (tel.stallWarning && blink(now / 1000, 2)) {
    text(ctx, 'STALL WARNING', 320, 52, { size: 11, color: pal.caution, align: 'center', weight: 700 });
  }

  // Toasts.
  let ty = PANEL_Y - 14;
  for (let i = state.toasts.length - 1; i >= 0; i--) {
    const t = state.toasts[i];
    if (now > t.until) { state.toasts.splice(i, 1); continue; }
    const color = { ok: pal.ok, caution: pal.caution, danger: pal.danger }[t.color] || pal.panel;
    text(ctx, t.msg, 10, ty, { size: 10, color, weight: 700 });
    ty -= 14;
  }
}

function drawMap(pal) {
  const w = 300;
  const h = 210;
  const x0 = 320 - w / 2;
  const y0 = 20;
  const scale = 1 / 22; // px per metre
  const px = model.position.x;
  const py = model.position.y;
  const mx = (x) => x0 + w / 2 + (x - px) * scale;
  const my = (y) => y0 + h / 2 - (y - py) * scale;

  fillRect(ctx, x0, y0, w, h, '#000000', 0.86);
  rect(ctx, x0, y0, w, h, pal.panelDim, 1);
  corners(ctx, x0, y0, w, h, 6, pal.panel, 0.8);
  text(ctx, 'MAP · N ↑', x0 + 8, y0 + 13, { size: 8, color: pal.panelDim });

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 + 1, y0 + 1, w - 2, h - 2);
  ctx.clip();

  // Shoreline.
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  world.shore.forEach(([sx, sy], i) => {
    if (i === 0) ctx.moveTo(mx(sx), my(sy));
    else ctx.lineTo(mx(sx), my(sy));
  });
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Harbour.
  const hb = world.harbor;
  ctx.strokeStyle = pal.panelDim;
  ctx.strokeRect(mx(hb.x0), my(hb.y1), (hb.x1 - hb.x0) * scale, (hb.y1 - hb.y0) * scale);

  // Runway + apron.
  ctx.fillStyle = rgba(pal.line, 0.25);
  ctx.fillRect(mx(-22.5), my(600), 45 * scale, 1200 * scale);
  ctx.strokeStyle = pal.runway;
  ctx.strokeRect(mx(-22.5), my(600), 45 * scale, 1200 * scale);
  ctx.strokeStyle = pal.panelDim;
  ctx.strokeRect(mx(-610), my(100), 280 * scale, 510 * scale);

  // Rivers, Lake Shore Drive, pier, stadiums.
  ctx.lineWidth = 1;
  ctx.strokeStyle = pal.line;
  ctx.globalAlpha = 0.6;
  for (const r of world.rivers) {
    ctx.beginPath();
    r.pts.forEach(([rx2, ry2], i) => (i ? ctx.lineTo(mx(rx2), my(ry2)) : ctx.moveTo(mx(rx2), my(ry2))));
    ctx.stroke();
  }
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  world.roads[0].pts.forEach(([rx2, ry2], i) => (i ? ctx.lineTo(mx(rx2), my(ry2)) : ctx.moveTo(mx(rx2), my(ry2))));
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = pal.runway;
  ctx.strokeRect(
    mx(world.pier.x0), my(world.pier.y1),
    (world.pier.x1 - world.pier.x0) * scale, (world.pier.y1 - world.pier.y0) * scale,
  );
  for (const st of world.stadiums) {
    if (!st.name) continue;
    ctx.fillStyle = rgba(pal.accent, 0.7);
    ctx.fillRect(mx(st.x) - 2, my(st.y) - 2, 4, 4);
  }

  // Airports: runway lines, codes, and edge arrows with distances.
  for (const ap of world.airports) {
    const hh = ap.heading * Math.PI / 180;
    const ax1 = ap.cx + Math.sin(hh) * ap.halfL;
    const ay1 = ap.cy + Math.cos(hh) * ap.halfL;
    const ax2 = ap.cx - Math.sin(hh) * ap.halfL;
    const ay2 = ap.cy - Math.cos(hh) * ap.halfL;
    ctx.strokeStyle = pal.runway;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(mx(ax1), my(ay1));
    ctx.lineTo(mx(ax2), my(ay2));
    ctx.stroke();
    ctx.globalAlpha = 1;
    const px2 = mx(ap.cx);
    const py2 = my(ap.cy);
    const inView = px2 > x0 + 4 && px2 < x0 + w - 4 && py2 > y0 + 4 && py2 < y0 + h - 4;
    const dist = Math.hypot(ap.cx - model.position.x, ap.cy - model.position.y) / 1852;
    if (inView) {
      text(ctx, ap.code, px2 + 6, py2 - 4, { size: 7, color: pal.accent, weight: 700 });
    } else {
      const dxs = px2 - (x0 + w / 2);
      const dys = py2 - (y0 + h / 2);
      const ang = Math.atan2(dys, dxs);
      const exx = x0 + w / 2 + Math.cos(ang) * (Math.min(w, h) / 2 - 12);
      const eyy = y0 + h / 2 + Math.sin(ang) * (Math.min(w, h) / 2 - 12);
      const arr = Math.abs(Math.cos(ang)) > Math.abs(Math.sin(ang))
        ? (Math.cos(ang) > 0 ? '→' : '←')
        : (Math.sin(ang) > 0 ? '↓' : '↑');
      text(ctx, `${arr} ${ap.code} ${dist.toFixed(1)}`, exx, eyy, { size: 7, color: pal.accent, align: 'center', weight: 700 });
    }
  }

  // Buildings.
  for (const b of world.buildings) {
    const bx = mx(b.x - b.w / 2);
    const by = my(b.y + b.d / 2);
    if (bx < x0 - 20 || bx > x0 + w + 20 || by < y0 - 20 || by > y0 + h + 20) continue;
    ctx.fillStyle = b.name ? rgba(pal.accent, 0.8) : rgba(pal.line, 0.45);
    ctx.fillRect(bx, by, Math.max(2, b.w * scale), Math.max(2, b.d * scale));
  }
  for (const l of world.landmarks) {
    if (!l.name || l.name === 'LAKE MICHIGAN' || l.name === 'MEIGS FIELD') continue;
    text(ctx, l.name, mx(l.x) + 5, my(l.y) + 3, { size: 6.5, color: pal.panelDim });
  }

  // Aircraft.
  const ax = mx(px);
  const ay = my(py);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(model.heading);
  ctx.fillStyle = pal.bright;
  ctx.beginPath();
  ctx.moveTo(0, -6); ctx.lineTo(4, 5); ctx.lineTo(0, 2.5); ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

const HELP_LINES = [
  ['↑ / ↓', 'ELEVATOR (↑ NOSE DOWN · ↓ PULL UP)'],
  ['← / →', 'AILERONS — BANK LEFT / RIGHT'],
  ['A / D', 'RUDDER — YAW LEFT / RIGHT'],
  ['W / S', 'THROTTLE UP / DOWN'],
  ['F', 'FLAPS 0 → 10 → 20 → 30'],
  ['B', 'WHEEL BRAKES (HOLD)'],
  ['SPACE', 'PARKING BRAKE'],
  ['T / G', 'PITCH TRIM UP / DOWN'],
  ['P', 'PAUSE'],
  ['R', 'RESET TO RUNWAY 36'],
  ['M', 'MAP'],
  ['1 / 2 / 3', 'MONO 1982 / GREEN CRT / CGA COLOR'],
  ['N', 'DAY → DUSK → NIGHT'],
  ['X', 'SOUND ON / OFF'],
  ['H / ESC', 'HELP'],
];

function drawHelp(pal) {
  const w = 460;
  const h = 218;
  const x0 = 320 - w / 2;
  const y0 = 16;
  fillRect(ctx, x0, y0, w, h, '#000000', 0.92);
  rect(ctx, x0, y0, w, h, pal.panelDim, 1);
  text(ctx, 'CONTROL REFERENCE — CESSNA 182', 320, y0 + 18, { size: 11, color: pal.panel, align: 'center', weight: 700, spacing: 1 });
  HELP_LINES.forEach(([k, v], i) => {
    const col = i < 8 ? 0 : 1;
    const row = i < 8 ? i : i - 8;
    const x = x0 + 16 + col * 228;
    const y = y0 + 40 + row * 22;
    text(ctx, k, x, y, { size: 9, color: pal.accent, weight: 700 });
    text(ctx, v, x + 62, y, { size: 8, color: pal.panel });
  });
  text(
    ctx,
    touchMode()
      ? 'TAKEOFF: THROTTLE UP, PULL STICK DOWN AT ~70 KT'
      : 'TAKEOFF: FULL THROTTLE (W), PULL UP (↓) AT ~70 KT',
    320, y0 + h - 12, { size: 8, color: pal.panelDim, align: 'center' },
  );
}

function drawBoot(pal, now) {
  fillRect(ctx, 0, 0, 640, 400, '#000000', 0.94);
  const t = now / 1000;
  text(ctx, 'MICROSOFT', 320, 96, { size: 13, color: pal.panelDim, align: 'center', spacing: 6 });
  text(ctx, 'FLIGHT SIMULATOR', 320, 130, { size: 26, color: pal.bright, align: 'center', weight: 700, spacing: 3 });
  line(ctx, 150, 148, 490, 148, pal.panelDim, 1);
  text(ctx, 'VERSION 1.0 · 1982 REPLICA', 320, 168, { size: 11, color: pal.panel, align: 'center', spacing: 2 });
  text(ctx, 'CESSNA 182 · MEIGS FIELD · CHICAGO', 320, 196, { size: 11, color: pal.panelDim, align: 'center', spacing: 1 });
  text(ctx, '8 INSTRUMENTS · WIREFRAME SCENERY · KEYBOARD & TOUCH FLIGHT', 320, 216, { size: 9, color: pal.panelDim, align: 'center' });
  if (blink(t, 1.2)) {
    text(ctx, touchMode() ? 'TAP TO FLY' : 'PRESS ANY KEY TO FLY', 320, 268, { size: 13, color: pal.accent, align: 'center', weight: 700, spacing: 2 });
  }
  text(
    ctx,
    touchMode()
      ? 'LEFT: STICK PITCH/ROLL · RUDDER · RIGHT: THROTTLE · FLAPS · BRAKE · MAP'
      : '↑↓ ELEVATOR · ←→ AILERONS · A/D RUDDER · W/S THROTTLE · X SOUND · H HELP',
    320, 306, { size: 9, color: pal.panelDim, align: 'center' },
  );
  text(ctx, 'A TRIBUTE TO BRUCE ARTWICK / subLOGIC — NOT AFFILIATED WITH MICROSOFT', 320, 380, { size: 7.5, color: pal.panelDim, align: 'center' });
}

function drawCrash(pal, now) {
  const tel = model.telemetry();
  fillRect(ctx, 0, 0, 640, VIEW_H, '#000000', 0.6);
  const w = 380;
  const h = 130;
  const x0 = 320 - w / 2;
  const y0 = 55;
  fillRect(ctx, x0, y0, w, h, '#000000', 0.9);
  rect(ctx, x0, y0, w, h, pal.danger, 1.4);
  text(ctx, 'CRASH', 320, y0 + 28, { size: 20, color: pal.danger, align: 'center', weight: 700, spacing: 4 });
  text(ctx, tel.crashReason.toUpperCase(), 320, y0 + 50, { size: 10, color: pal.panel, align: 'center' });
  text(ctx, `TIME ${formatClock(tel.time / 60)} · DIST ${tel.distanceNm.toFixed(1)} NM · MAX ALT ${Math.round(tel.maxAltFt)} FT`, 320, y0 + 72, { size: 9, color: pal.panelDim, align: 'center' });
  if (blink(now / 1000, 1.4)) {
    text(ctx, touchMode() ? 'TAP RESET TO FLY AGAIN' : 'PRESS R TO RESET', 320, y0 + 102, { size: 12, color: pal.accent, align: 'center', weight: 700, spacing: 1 });
  }
}

function drawPaused(pal, now) {
  fillRect(ctx, 0, 0, 640, VIEW_H, '#000000', 0.45);
  if (blink(now / 1000, 1)) {
    text(ctx, 'PAUSED', 320, 120, { size: 22, color: pal.bright, align: 'center', weight: 700, spacing: 4 });
  }
  text(ctx, touchMode() ? 'TAP RESUME TO CONTINUE' : 'P TO RESUME', 320, 146, { size: 10, color: pal.panelDim, align: 'center' });
}

// ---------------------------------------------------------------------------
// Main loop — fixed 120 Hz physics, render every animation frame.
// ---------------------------------------------------------------------------

const STEP = 1 / 120;
let acc = 0;
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;

  if (state.mode === 'boot' && input.anyKeyPressed) dismissBoot();
  handleActions();

  if (state.mode === 'fly' && !state.paused && !model.crashed) {
    acc += dt;
    while (acc >= STEP) {
      const c = input.update(STEP, model);
      model.step(STEP, c);
      acc -= STEP;
    }
    handleEvents();
  } else {
    acc = 0;
    input.update(0, model);
  }

  const pal = paletteFor(state.skin, state.tod);
  const tel = model.telemetry();
  audio.update(tel, { paused: state.paused || state.mode === 'boot' });
  touchUI.sync({
    throttle: input.throttleTarget,
    flaps: model.flaps,
    parkingBrake: model.parkingBrake,
    paused: state.paused,
    map: state.map,
    help: state.help,
    muted: state.muted,
    skin: state.skin,
    tod: state.tod,
  });

  renderer.draw(model, world, pal, now / 1000);
  drawPanel(ctx, tel, pal, now / 1000, windInfo(), { muted: state.muted });
  drawHUD(pal, now);

  if (state.map && state.mode === 'fly') drawMap(pal);
  if (state.help) drawHelp(pal);
  if (state.paused && !model.crashed) drawPaused(pal, now);
  if (model.crashed) drawCrash(pal, now);
  if (state.mode === 'boot') drawBoot(pal, now);
}

requestAnimationFrame(frame);
