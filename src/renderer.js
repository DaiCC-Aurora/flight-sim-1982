// ---------------------------------------------------------------------------
// renderer.js — the outside-world wireframe view, in the spirit of 1982.
//
// Everything is drawn as clipped line segments / polygons into the top part
// of a 640x400 canvas.  No textures, no WebGL: just a camera basis, a near
// plane, and a painter's-algorithm pass over the scenery.
// ---------------------------------------------------------------------------

import { paletteFor, rgba } from './theme.js';
import { clamp } from './world.js';
import { text } from './ui.js';

export const VIEW_W = 640;
export const VIEW_H = 250;
const CX = VIEW_W / 2;
const CY = VIEW_H / 2;
const NEAR = 0.45;
const FOCAL = CX / Math.tan((62 * Math.PI / 180) / 2);
const DRAW_DIST = 7200;
const GRID_STEP = 250;
const GRID_RANGE = 3000;

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw(model, world, pal, time) {
    const ctx = this.ctx;
    const eye = {
      x: model.position.x,
      y: model.position.y,
      z: model.position.z + 1.15,
    };
    const fwd = model.forwardVector();
    const right = model.rightVector();
    const up = model.upVector();

    const toCam = (p) => {
      const rx = p.x - eye.x;
      const ry = p.y - eye.y;
      const rz = p.z - eye.z;
      return {
        x: rx * right.x + ry * right.y + rz * right.z,
        y: rx * up.x + ry * up.y + rz * up.z,
        z: rx * fwd.x + ry * fwd.y + rz * fwd.z,
      };
    };
    const proj = (c) => [CX + (c.x / c.z) * FOCAL, CY - (c.y / c.z) * FOCAL];

    const clipSeg = (a, b) => {
      let A = a;
      let B = b;
      if (A.z < NEAR && B.z < NEAR) return null;
      if (A.z < NEAR) {
        const t = (NEAR - A.z) / (B.z - A.z);
        A = { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t, z: NEAR };
      } else if (B.z < NEAR) {
        const t = (NEAR - B.z) / (A.z - B.z);
        B = { x: B.x + (A.x - B.x) * t, y: B.y + (A.y - B.y) * t, z: NEAR };
      }
      return [proj(A), proj(B)];
    };

    const seg = (p, q, color, width = 1, alpha = 1) => {
      const c = clipSeg(toCam(p), toCam(q));
      if (!c) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(c[0][0], c[0][1]);
      ctx.lineTo(c[1][0], c[1][1]);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const clipPolyCam = (pts) => {
      // Sutherland-Hodgman against z >= NEAR.
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i];
        const prev = pts[(i + pts.length - 1) % pts.length];
        const curIn = cur.z >= NEAR;
        const prevIn = prev.z >= NEAR;
        if (curIn) {
          if (!prevIn) {
            const t = (NEAR - prev.z) / (cur.z - prev.z);
            out.push({
              x: prev.x + (cur.x - prev.x) * t,
              y: prev.y + (cur.y - prev.y) * t,
              z: NEAR,
            });
          }
          out.push(cur);
        } else if (prevIn) {
          const t = (NEAR - prev.z) / (cur.z - prev.z);
          out.push({
            x: prev.x + (cur.x - prev.x) * t,
            y: prev.y + (cur.y - prev.y) * t,
            z: NEAR,
          });
        }
      }
      return out;
    };

    const poly = (worldPts, fill, stroke, width = 1, alpha = 1) => {
      const cam = clipPolyCam(worldPts.map(toCam));
      if (cam.length < 3) return;
      ctx.beginPath();
      cam.forEach((c, i) => {
        const [sx, sy] = proj(c);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.globalAlpha = alpha;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.globalAlpha = alpha;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const point = (p, color, size = 1.5, alpha = 1) => {
      const c = toCam(p);
      if (c.z < NEAR) return;
      const [sx, sy] = proj(c);
      if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) return;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
      ctx.globalAlpha = 1;
    };

    // ------------------------------------------------------------------ sky
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.clip();

    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, pal.bgTop);
    sky.addColorStop(1, pal.bgBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Stars (night / dusk).
    if (pal.tod !== 'day') {
      for (const s of world.stars) {
        const d = 15000;
        const p = {
          x: eye.x + Math.sin(s.az) * Math.cos(s.el) * d,
          y: eye.y + Math.cos(s.az) * Math.cos(s.el) * d,
          z: eye.z + Math.sin(s.el) * d,
        };
        const tw = 0.6 + 0.4 * Math.sin(time * 1.7 + s.twinkle);
        point(p, pal.bright, s.mag > 0.7 ? 2 : 1, s.mag * tw * (pal.tod === 'night' ? 0.9 : 0.45));
      }
    }

    // ------------------------------------------------- ground half-plane fill
    // World-up expressed in camera coordinates defines the horizon line.
    const n = { x: right.z, y: up.z, z: fwd.z };
    const signAt = (sx, sy) =>
      n.x * ((sx - CX) / FOCAL) - n.y * ((sy - CY) / FOCAL) + n.z;
    // Ground is where sign < 0.  Clip the view rect against that half-plane.
    let gpts = [[0, 0], [VIEW_W, 0], [VIEW_W, VIEW_H], [0, VIEW_H]];
    const clipped = [];
    for (let i = 0; i < gpts.length; i++) {
      const cur = gpts[i];
      const prev = gpts[(i + 3) % 4];
      const sc = signAt(cur[0], cur[1]);
      const sp = signAt(prev[0], prev[1]);
      if (sc <= 0) {
        if (sp > 0) {
          const t = sp / (sp - sc);
          clipped.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]);
        }
        clipped.push(cur);
      } else if (sp <= 0) {
        const t = sp / (sp - sc);
        clipped.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]);
      }
    }
    if (clipped.length >= 3) {
      ctx.fillStyle = pal.fill;
      ctx.beginPath();
      clipped.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fill();
    }
    // Horizon line itself: intersections of sign==0 with the rect edges.
    const hits = [];
    const edges = [
      [[0, 0], [VIEW_W, 0]],
      [[VIEW_W, 0], [VIEW_W, VIEW_H]],
      [[VIEW_W, VIEW_H], [0, VIEW_H]],
      [[0, VIEW_H], [0, 0]],
    ];
    for (const [a, b] of edges) {
      const sa = signAt(a[0], a[1]);
      const sb = signAt(b[0], b[1]);
      if ((sa <= 0 && sb > 0) || (sa > 0 && sb <= 0)) {
        const t = sa / (sa - sb);
        hits.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    if (hits.length >= 2) {
      ctx.strokeStyle = pal.horizon;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hits[0][0], hits[0][1]);
      ctx.lineTo(hits[1][0], hits[1][1]);
      ctx.stroke();
    }

    // ------------------------------------------------------------- ground grid
    const ax = Math.round(eye.x / GRID_STEP) * GRID_STEP;
    const ay = Math.round(eye.y / GRID_STEP) * GRID_STEP;
    for (let gx = ax - GRID_RANGE; gx <= ax + GRID_RANGE; gx += GRID_STEP) {
      for (let sy = ay - GRID_RANGE; sy < ay + GRID_RANGE; sy += GRID_STEP) {
        const mx = gx;
        const my = sy + GRID_STEP / 2;
        if (world.isWater(mx, my)) continue;
        const d = Math.hypot(mx - eye.x, my - eye.y);
        if (d > GRID_RANGE) continue;
        const alpha = clamp(1 - d / GRID_RANGE, 0, 1) * 0.34 * pal.ambient;
        seg({ x: gx, y: sy, z: 0 }, { x: gx, y: sy + GRID_STEP, z: 0 }, pal.grid, 1, alpha);
      }
    }
    for (let gy = ay - GRID_RANGE; gy <= ay + GRID_RANGE; gy += GRID_STEP) {
      for (let sx = ax - GRID_RANGE; sx < ax + GRID_RANGE; sx += GRID_STEP) {
        const mx = sx + GRID_STEP / 2;
        if (world.isWater(mx, gy)) continue;
        const d = Math.hypot(mx - eye.x, gy - eye.y);
        if (d > GRID_RANGE) continue;
        const alpha = clamp(1 - d / GRID_RANGE, 0, 1) * 0.34 * pal.ambient;
        seg({ x: sx, y: gy, z: 0 }, { x: sx + GRID_STEP, y: gy, z: 0 }, pal.grid, 1, alpha);
      }
    }

    // -------------------------------------------------------------- shoreline
    for (let i = 1; i < world.shore.length; i++) {
      const [x0, y0] = world.shore[i - 1];
      const [x1, y1] = world.shore[i];
      seg({ x: x0, y: y0, z: 0 }, { x: x1, y: y1, z: 0 }, pal.line, 1, 0.8 * pal.ambient);
    }
    const hb = world.harbor;
    const hc = [
      { x: hb.x0, y: hb.y0, z: 0 }, { x: hb.x1, y: hb.y0, z: 0 },
      { x: hb.x1, y: hb.y1, z: 0 }, { x: hb.x0, y: hb.y1, z: 0 },
    ];
    for (let i = 0; i < 4; i++) {
      seg(hc[i], hc[(i + 1) % 4], pal.line, 1, 0.55 * pal.ambient);
    }

    // ------------------------------------------------------------- features
    // Chicago River: two edge lines per branch.
    for (const r of world.rivers) {
      for (const side of [-1, 1]) {
        for (let i = 1; i < r.pts.length; i++) {
          const [ax, ay] = r.pts[i - 1];
          const [bx, by] = r.pts[i];
          const dx = bx - ax;
          const dy = by - ay;
          const L = Math.hypot(dx, dy) || 1;
          const nx = (-dy / L) * side * 30;
          const ny = (dx / L) * side * 30;
          seg(
            { x: ax + nx, y: ay + ny, z: 0.02 },
            { x: bx + nx, y: by + ny, z: 0.02 },
            pal.line, 1, 0.7 * pal.ambient,
          );
        }
      }
    }
    // Roads: twin edges + dashed centreline.
    for (const rd of world.roads) {
      const hw = (rd.width || 24) / 2;
      for (const side of [-1, 1]) {
        for (let i = 1; i < rd.pts.length; i++) {
          const [ax, ay] = rd.pts[i - 1];
          const [bx, by] = rd.pts[i];
          const dx = bx - ax;
          const dy = by - ay;
          const L = Math.hypot(dx, dy) || 1;
          const nx = (-dy / L) * side * hw;
          const ny = (dx / L) * side * hw;
          seg(
            { x: ax + nx, y: ay + ny, z: 0.03 },
            { x: bx + nx, y: by + ny, z: 0.03 },
            pal.panel, 1, 0.45 * pal.ambient,
          );
        }
      }
      for (let i = 1; i < rd.pts.length; i++) {
        const [ax, ay] = rd.pts[i - 1];
        const [bx, by] = rd.pts[i];
        for (const [t0, t1] of [[0.25, 0.45], [0.65, 0.85]]) {
          seg(
            { x: ax + (bx - ax) * t0, y: ay + (by - ay) * t0, z: 0.03 },
            { x: ax + (bx - ax) * t1, y: ay + (by - ay) * t1, z: 0.03 },
            pal.caution, 1, 0.28 * pal.ambient,
          );
        }
      }
    }
    // Bridges over the river.
    for (const b of world.bridges) {
      seg({ x: b[0], y: b[1], z: 6 }, { x: b[2], y: b[3], z: 6 }, pal.line, 1, 0.8 * pal.ambient);
    }
    // Navy Pier.
    {
      const pi = world.pier;
      poly([
        { x: pi.x0, y: pi.y0, z: 0 }, { x: pi.x1, y: pi.y0, z: 0 },
        { x: pi.x1, y: pi.y1, z: 0 }, { x: pi.x0, y: pi.y1, z: 0 },
      ], rgba(pal.line, 0.08), pal.line, 1, 0.85);
    }
    // The Loop elevated line.
    const el = world.el;
    for (let i = 0; i < 4; i++) seg(el.pts[i], el.pts[(i + 1) % 4], pal.caution, 1, 0.55);
    for (const p of el.pylons) {
      seg({ x: p[0], y: p[1], z: 0 }, { x: p[0], y: p[1], z: 10 }, pal.panelDim, 1, 0.5);
    }
    // Stadiums, planetarium dome, fountain.
    for (const st of world.stadiums) {
      if (st.kind === 'oval') {
        const n = 20;
        const pts = [];
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2;
          pts.push({ x: st.x + Math.cos(a) * st.rx, y: st.y + Math.sin(a) * st.ry, z: 0.04 });
        }
        for (let i = 1; i < pts.length; i++) {
          seg(pts[i - 1], pts[i], pal.line, 1, 0.8 * pal.ambient);
        }
      } else if (st.kind === 'field') {
        const c = [
          { x: st.x - st.w / 2, y: st.y - st.d / 2 }, { x: st.x + st.w / 2, y: st.y - st.d / 2 },
          { x: st.x + st.w / 2, y: st.y + st.d / 2 }, { x: st.x - st.w / 2, y: st.y + st.d / 2 },
        ];
        for (let i = 0; i < 4; i++) {
          seg({ ...c[i], z: 0.04 }, { ...c[(i + 1) % 4], z: 0.04 }, pal.line, 1, 0.8 * pal.ambient);
        }
        const dia = [
          { x: st.x, y: st.y - st.d * 0.28 }, { x: st.x + st.w * 0.28, y: st.y },
          { x: st.x, y: st.y + st.d * 0.28 }, { x: st.x - st.w * 0.28, y: st.y },
        ];
        for (let i = 0; i < 4; i++) {
          seg({ ...dia[i], z: 0.06 }, { ...dia[(i + 1) % 4], z: 0.06 }, pal.caution, 1, 0.5 * pal.ambient);
        }
      }
    }

    // ---------------------------------------------------------------- runway
    for (const ap of world.airports) {
      const h = ap.heading * Math.PI / 180;
      const fx = Math.sin(h);
      const fy = Math.cos(h);
      const rx = Math.cos(h);
      const ry = -Math.sin(h);
      const P = (lx, ly) => ({ x: ap.cx + rx * lx + fx * ly, y: ap.cy + ry * lx + fy * ly, z: 0 });
      const cs = [
        P(-ap.halfW, -ap.halfL), P(ap.halfW, -ap.halfL),
        P(ap.halfW, ap.halfL), P(-ap.halfW, ap.halfL),
      ];
      poly(cs, rgba(pal.line, 0.055), pal.runway, 1, 0.95);
    }
    for (const m of world.markings) {
      const style = {
        paint: [pal.bright, 0.9],
        edge: [pal.runway, 0.9],
        taxi: [pal.caution, 0.55],
        apron: [pal.line, 0.5],
        joint: [pal.dim, 0.5],
      }[m.kind] || [pal.line, 0.6];
      seg(m.a, m.b, style[0], 1, style[1] * pal.ambient);
    }
    // Apron slab.
    poly(world.apron.map((p) => ({ ...p, z: 0 })), rgba(pal.line, 0.03), null);

    // ------------------------------------------------------------- buildings
    const visible = [];
    for (const b of world.buildings) {
      const d = Math.hypot(b.x - eye.x, b.y - eye.y);
      if (d > DRAW_DIST) continue;
      visible.push({ b, d });
    }
    visible.sort((a, b) => b.d - a.d);

    const night = pal.tod === 'night';
    for (const { b, d } of visible) {
      const z0 = b.z0 || 0;
      const x0 = b.x - b.w / 2;
      const x1 = b.x + b.w / 2;
      const y0 = b.y - b.d / 2;
      const y1 = b.y + b.d / 2;
      const zt = z0 + b.h;
      const fade = clamp(1 - d / DRAW_DIST, 0.15, 1) * pal.ambient;
      const edgeAlpha = (0.35 + 0.6 * b.tone) * fade;
      const drawFaces = d < 4500;
      const drawWindows = d < 2600;

      const C = [
        { x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 },
        { x: x1, y: y1, z: z0 }, { x: x0, y: y1, z: z0 },
        { x: x0, y: y0, z: zt }, { x: x1, y: y0, z: zt },
        { x: x1, y: y1, z: zt }, { x: x0, y: y1, z: zt },
      ];

      // Visible faces, filled to occlude what is behind them.
      const faces = [];
      if (eye.x < x0) faces.push([C[0], C[3], C[7], C[4]]);
      if (eye.x > x1) faces.push([C[1], C[2], C[6], C[5]]);
      if (eye.y < y0) faces.push([C[0], C[1], C[5], C[4]]);
      if (eye.y > y1) faces.push([C[3], C[2], C[6], C[7]]);
      if (eye.z > zt) faces.push([C[4], C[5], C[6], C[7]]);
      if (drawFaces) for (const f of faces) poly(f, pal.fill, null, 1, 1);

      const E = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7],
      ];
      for (const [i, j] of E) seg(C[i], C[j], pal.line, 1, edgeAlpha);

      // Windows (LOD: near buildings only).
      if (drawWindows) {
        const winAlpha = night ? 0.95 : 0.4;
        for (const w of b.windows) {
          point(w, pal.window, night ? 1.6 : 1, winAlpha * fade);
        }
      }

      // Antennas + beacon.
      for (const an of b.antennas || []) {
        seg(
          { x: b.x + an.dx, y: b.y + an.dy, z: zt },
          { x: b.x + an.dx, y: b.y + an.dy, z: zt + an.h },
          pal.line, 1, edgeAlpha,
        );
      }
      if (b.beacon && Math.sin(time * 4 + b.x * 0.01) > 0.2) {
        point({ x: b.x, y: b.y, z: zt + (b.antennas[0]?.h || 0) + 1 }, pal.danger, 2, fade);
      }
    }

    // ---------------------------------------------------------------- labels
    for (const l of world.labels) {
      const c = toCam({ x: l.x, y: l.y, z: l.z });
      if (c.z < 25 || c.z > 4200) continue;
      const [sx, sy] = proj(c);
      if (sx < 44 || sx > 596 || sy < 26 || sy > 234) continue;
      const alpha = clamp(1 - c.z / 4200, 0, 1) * 0.8;
      text(ctx, l.text, sx, sy, { size: 8, color: pal.panelDim, align: 'center', alpha });
    }

    // ---------------------------------------------------------- airport lights
    const lightBoost = night ? 1 : pal.tod === 'dusk' ? 0.8 : 0.35;
    for (const l of world.lights) {
      const color = {
        edge: pal.light,
        threshold: pal.ok,
        end: pal.danger,
        taxi: pal.caution,
      }[l.color] || pal.light;
      point(l, color, night ? 2 : 1.4, lightBoost);
    }

    ctx.restore();
  }
}
