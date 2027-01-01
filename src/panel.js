// ---------------------------------------------------------------------------
// panel.js — the eight-gauge instrument panel, drawn as vector CRT graphics.
//
// Gauges: airspeed, attitude, altimeter, turn coordinator, heading, vertical
// speed, tachometer, fuel.  Below them: a digital strip and a systems strip.
// ---------------------------------------------------------------------------

import { rgba } from './theme.js';
import { text, line, fillRect, blink, formatClock } from './ui.js';
import { clamp } from './world.js';

export const PANEL_Y = 250;
export const PANEL_H = 150;

const TAU = Math.PI * 2;

function needle(ctx, cx, cy, angle, len, color, width = 1.6) {
  // angle: 0 = up, positive clockwise.
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(cx - Math.sin(angle) * len * 0.18, cy + Math.cos(angle) * len * 0.18);
  ctx.lineTo(cx + Math.sin(angle) * len, cy - Math.cos(angle) * len);
  ctx.stroke();
}

function dial(ctx, cx, cy, r, pal) {
  ctx.fillStyle = '#030404';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = pal.panelDim;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function ticks(ctx, cx, cy, r, count, start, sweep, pal, majorEvery = 1, len = 4) {
  for (let i = 0; i <= count; i++) {
    const a = start + (i / count) * sweep;
    const major = i % majorEvery === 0;
    const l = major ? len : len * 0.55;
    const s = Math.sin(a);
    const c = Math.cos(a);
    ctx.strokeStyle = major ? pal.panel : pal.panelDim;
    ctx.lineWidth = major ? 1.2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + s * (r - 1), cy - c * (r - 1));
    ctx.lineTo(cx + s * (r - 1 - l), cy - c * (r - 1 - l));
    ctx.stroke();
  }
}

function arcBand(ctx, cx, cy, r, a0, a1, color, width = 2.5) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  // canvas arc measures from +x axis; our angles are from +y (up), clockwise.
  ctx.arc(cx, cy, r, a0 - Math.PI / 2, a1 - Math.PI / 2);
  ctx.stroke();
}

// ---------------------------------------------------------------------------

function gaugeASI(ctx, cx, cy, r, tel, pal) {
  dial(ctx, cx, cy, r, pal);
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  arcBand(ctx, cx, cy, r - 5, start + (45 / 200) * sweep, start + (130 / 200) * sweep, rgba(pal.ok, 0.55));
  arcBand(ctx, cx, cy, r - 5, start + (130 / 200) * sweep, start + (165 / 200) * sweep, rgba(pal.caution, 0.55));
  arcBand(ctx, cx, cy, r - 5, start + (165 / 200) * sweep, start + sweep, rgba(pal.danger, 0.6));
  ticks(ctx, cx, cy, r, 10, start, sweep, pal, 2, 5);
  const frac = clamp(tel.ias / 200, 0, 1);
  needle(ctx, cx, cy, start + frac * sweep, r - 8, pal.bright);
  text(ctx, 'KNOTS', cx, cy + r * 0.5, { size: 6, color: pal.panelDim, align: 'center' });
}

function gaugeAttitude(ctx, cx, cy, r, tel, pal) {
  dial(ctx, cx, cy, r, pal);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, TAU);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-tel.rollDeg * Math.PI / 180);
  const shift = clamp(tel.pitchDeg, -90, 90) * 1.9;
  ctx.translate(0, shift);
  const R = r * 3;
  ctx.fillStyle = rgba(pal.line, 0.07);
  ctx.fillRect(-R, -R, R * 2, R);           // sky
  ctx.fillStyle = rgba(pal.line, 0.16);
  ctx.fillRect(-R, 0, R * 2, R);            // ground
  line(ctx, -R, 0, R, 0, pal.bright, 1.2);
  for (const p of [-20, -10, 10, 20]) {
    const y = -p * 1.9;
    const w = p % 20 === 0 ? 14 : 8;
    line(ctx, -w, y, w, y, pal.panel, 1);
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy); ctx.lineTo(cx - 5, cy); ctx.lineTo(cx - 3, cy + 3);
  ctx.moveTo(cx + 14, cy); ctx.lineTo(cx + 5, cy); ctx.lineTo(cx + 3, cy + 3);
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.fillRect(cx - 1, cy - 1, 2, 2);
  // Bank scale.
  for (const b of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const a = b * Math.PI / 180;
    const s = Math.sin(a);
    const c = Math.cos(a);
    line(ctx, cx + s * (r - 2), cy - c * (r - 2), cx + s * (r - (b % 30 === 0 ? 7 : 4)), cy - c * (r - (b % 30 === 0 ? 7 : 4)), pal.panelDim, 1);
  }
}

function gaugeALT(ctx, cx, cy, r, tel, pal) {
  dial(ctx, cx, cy, r, pal);
  ticks(ctx, cx, cy, r, 10, 0, TAU, pal, 1, 5);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    text(ctx, String(i), cx + Math.sin(a) * (r - 11), cy - Math.cos(a) * (r - 11) + 2.5, {
      size: 6.5, color: pal.panelDim, align: 'center',
    });
  }
  const alt = Math.max(0, tel.altFt);
  needle(ctx, cx, cy, ((alt % 10000) / 10000) * TAU, r * 0.5, pal.panel, 2.2);
  needle(ctx, cx, cy, ((alt % 1000) / 1000) * TAU, r - 7, pal.bright, 1.4);
  text(ctx, 'FEET', cx, cy + r * 0.55, { size: 6, color: pal.panelDim, align: 'center' });
}

function gaugeTurn(ctx, cx, cy, r, tel, pal) {
  dial(ctx, cx, cy, r, pal);
  text(ctx, 'L', cx - r * 0.62, cy - r * 0.28, { size: 7, color: pal.panelDim, align: 'center' });
  text(ctx, 'R', cx + r * 0.62, cy - r * 0.28, { size: 7, color: pal.panelDim, align: 'center' });
  line(ctx, cx - r * 0.75, cy - r * 0.42, cx - r * 0.45, cy - r * 0.42, pal.panelDim, 1);
  line(ctx, cx + r * 0.45, cy - r * 0.42, cx + r * 0.75, cy - r * 0.42, pal.panelDim, 1);
  // Miniature aircraft banks with turn rate.
  const bank = clamp((tel.rollDeg * 0.35 + tel.slipDeg * 0.2), -30, 30) * Math.PI / 180;
  ctx.save();
  ctx.translate(cx, cy - 3);
  ctx.rotate(bank);
  ctx.strokeStyle = pal.bright;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-16, 0); ctx.lineTo(16, 0);
  ctx.moveTo(0, -5); ctx.lineTo(0, 5);
  ctx.stroke();
  ctx.restore();
  // Inclinometer ball.
  const bx = clamp(tel.slipDeg * 1.6, -r * 0.5, r * 0.5);
  ctx.strokeStyle = pal.panelDim;
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.95, r * 0.62, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(cx + bx, cy + r * 0.52, 2.4, 0, TAU);
  ctx.fill();
  text(ctx, 'TURN', cx, cy + r * 0.28, { size: 6, color: pal.panelDim, align: 'center' });
}

function gaugeHI(ctx, cx, cy, r, tel, pal) {
  dial(ctx, cx, cy, r, pal);
  const hdgRad = tel.hdg * Math.PI / 180;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-hdgRad);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const s = Math.sin(a);
    const c = Math.cos(a);
    line(ctx, s * (r - 2), -c * (r - 2), s * (r - 6), -c * (r - 6), pal.panel, 1);
  }
  const cards = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
  for (const [ch, deg] of cards) {
    const a = deg * Math.PI / 180;
    text(ctx, ch, Math.sin(a) * (r - 12), -Math.cos(a) * (r - 12) + 3, {
      size: 8, color: ch === 'N' ? pal.accent : pal.panel, align: 'center', weight: 700,
    });
  }
  ctx.restore();
  // Lubber line + fixed aircraft.
  line(ctx, cx, cy - r + 1, cx, cy - r + 7, pal.bright, 1.6);
  ctx.strokeStyle = pal.bright;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6);
  ctx.moveTo(cx - 7, cy + 1); ctx.lineTo(cx + 7, cy + 1);
  ctx.moveTo(cx - 3, cy + 6); ctx.lineTo(cx + 3, cy + 6);
  ctx.stroke();
}

function gaugeVSI(ctx, cx, cy, r, tel, pal) {
  dial(ctx, cx, cy, r, pal);
  const map = (v) => -Math.PI / 2 + clamp(v / 2000, -1, 1) * Math.PI * 0.75;
  for (const v of [-2000, -1000, -500, 0, 500, 1000, 2000]) {
    const a = map(v);
    const s = Math.sin(a);
    const c = Math.cos(a);
    line(ctx, cx + s * (r - 2), cy - c * (r - 2), cx + s * (r - 6), cy - c * (r - 6), pal.panel, 1);
    if (Math.abs(v) >= 1000 || v === 0) {
      text(ctx, String(Math.abs(v) / 1000), cx + s * (r - 11), cy - c * (r - 11) + 2, {
        size: 6, color: pal.panelDim, align: 'center',
      });
    }
  }
  needle(ctx, cx, cy, map(tel.vsFpm), r - 7, pal.bright);
  text(ctx, 'UP', cx + r * 0.45, cy - r * 0.45, { size: 5.5, color: pal.panelDim, align: 'center' });
  text(ctx, 'DN', cx + r * 0.45, cy + r * 0.55, { size: 5.5, color: pal.panelDim, align: 'center' });
}

function gaugeRPM(ctx, cx, cy, r, tel, pal) {
  dial(ctx, cx, cy, r, pal);
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  arcBand(ctx, cx, cy, r - 5, start + (2000 / 3000) * sweep, start + (2700 / 3000) * sweep, rgba(pal.ok, 0.5));
  ticks(ctx, cx, cy, r, 6, start, sweep, pal, 1, 5);
  needle(ctx, cx, cy, start + clamp(tel.rpm / 3000, 0, 1) * sweep, r - 8, pal.bright);
  text(ctx, 'RPM', cx, cy + r * 0.5, { size: 6, color: pal.panelDim, align: 'center' });
}

function gaugeFuel(ctx, cx, cy, r, tel, pal, time) {
  dial(ctx, cx, cy, r, pal);
  const start = -Math.PI / 2;
  const sweep = Math.PI;
  ticks(ctx, cx, cy, r, 4, start, sweep, pal, 2, 5);
  text(ctx, 'E', cx - r * 0.62, cy + 3, { size: 7, color: pal.panelDim, align: 'center' });
  text(ctx, 'F', cx + r * 0.62, cy + 3, { size: 7, color: pal.panelDim, align: 'center' });
  const frac = clamp(tel.fuelGal / 48, 0, 1);
  const low = tel.fuelGal < 6;
  needle(ctx, cx, cy, start + frac * sweep, r - 8, low && blink(time, 2) ? pal.danger : pal.bright);
  text(ctx, 'GAL', cx, cy + r * 0.55, { size: 6, color: pal.panelDim, align: 'center' });
}

// ---------------------------------------------------------------------------

export function drawPanel(ctx, tel, pal, time, windInfo, opts = {}) {
  const y0 = PANEL_Y;
  fillRect(ctx, 0, y0, 640, PANEL_H, '#040505');
  line(ctx, 0, y0 + 0.5, 640, y0 + 0.5, pal.panelDim, 1);

  const r = 30;
  const cy = y0 + 47;
  const centers = [44, 122, 200, 278, 356, 434, 512, 590];
  const gauges = [gaugeASI, gaugeAttitude, gaugeALT, gaugeTurn, gaugeHI, gaugeVSI, gaugeRPM, gaugeFuel];
  const labels = ['AIRSPEED', 'ATTITUDE', 'ALTIMETER', 'TURN COORD', 'HEADING', 'VERT SPEED', 'TACH', 'FUEL'];
  const values = [
    `${Math.round(tel.ias)} KT`,
    `${tel.pitchDeg >= 0 ? '+' : ''}${tel.pitchDeg.toFixed(0)}°`,
    `${Math.round(tel.altFt)} FT`,
    `${tel.rollDeg >= 0 ? 'R' : 'L'}${Math.abs(tel.rollDeg).toFixed(0)}°`,
    `${String(Math.round(tel.hdg) % 360).padStart(3, '0')}°`,
    `${tel.vsFpm >= 0 ? '+' : ''}${Math.round(tel.vsFpm)}`,
    `${Math.round(tel.rpm)}`,
    `${tel.fuelGal.toFixed(1)}`,
  ];

  for (let i = 0; i < 8; i++) {
    gauges[i](ctx, centers[i], cy, r, tel, pal, time);
    text(ctx, labels[i], centers[i], y0 + 88, { size: 6.5, color: pal.panelDim, align: 'center', spacing: 0.5 });
    text(ctx, values[i], centers[i], y0 + 100, { size: 9, color: pal.panel, align: 'center', weight: 700 });
  }

  // Systems strip.
  const sy = y0 + 112;
  line(ctx, 8, sy, 632, sy, pal.panelDim, 1, 0.6);
  const items = [
    ['THR', `${String(Math.round(tel.throttle * 100)).padStart(3, '0')}%`],
    ['FLAP', `${String(tel.flaps).padStart(2, '0')}°`],
    ['TRIM', `${tel.trim >= 0 ? '+' : ''}${(tel.trim * 180 / Math.PI).toFixed(1)}°`],
    ['BRK', tel.parkingBrake ? 'PARK' : tel.brake > 0.05 ? 'ON' : 'OFF'],
    ['WIND', windInfo],
    ['TIME', formatClock(720 + tel.time / 60)],
  ];
  let x = 14;
  for (const [k, v] of items) {
    text(ctx, k, x, sy + 14, { size: 7, color: pal.panelDim });
    text(ctx, v, x, sy + 27, { size: 10, color: pal.panel, weight: 700 });
    x += k === 'WIND' ? 106 : 86;
  }

  // Status lamps.
  const lamps = [];
  if (tel.stall) lamps.push(['STALL', pal.danger, true]);
  else if (tel.stallWarning) lamps.push(['STALL WARN', pal.caution, true]);
  if (tel.parkingBrake) lamps.push(['PARK BRK', pal.caution, false]);
  if (tel.fuelGal < 6) lamps.push(['LOW FUEL', pal.danger, true]);
  if (tel.onGround && !tel.crashed) lamps.push(['ON GROUND', pal.panelDim, false]);
  if (opts.muted) lamps.push(['SND OFF', pal.panelDim, false]);
  let lx = 520;
  for (const [label, color, flashing] of lamps) {
    if (flashing && !blink(time, 2.5)) continue;
    text(ctx, label, lx, sy + 27, { size: 8, color, weight: 700 });
    lx += ctx.measureText(label).width + 40;
  }
}
