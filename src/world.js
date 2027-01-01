// ---------------------------------------------------------------------------
// world.js — the 1982-style Chicago scenery.
//
// World axes:  x = east (m), y = north (m), z = up (m).
// Three airports: Meigs Field (start), Midway Intl and Palwaukee Municipal.
// Nothing here touches the DOM, so the whole module can be unit tested in Node.
// ---------------------------------------------------------------------------

export const FT = 0.3048;
export const KNOT = 0.514444;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Piecewise linear shoreline, ordered south -> north.  East of this line is
// Lake Michigan.
const SHORE = [
  [430, -13200],
  [460, -10000],
  [475, -7000],
  [450, -4200],
  [430, -2400],
  [400, -1400],
  [415, -900],
  [425, -450],
  [420, 0],
  [405, 500],
  [380, 950],
  [335, 1300],
  [300, 1550],
  [170, 1720],
  [-40, 1880],
  [-270, 2150],
  [-430, 2600],
  [-520, 3200],
  [-590, 4000],
  [-650, 5200],
  [-700, 7000],
  [-760, 9500],
  [-820, 12000],
  [-880, 14200],
];

export function shoreX(y) {
  if (y <= SHORE[0][1]) return SHORE[0][0];
  for (let i = 1; i < SHORE.length; i++) {
    const [x1, y1] = SHORE[i];
    const [x0, y0] = SHORE[i - 1];
    if (y <= y1) {
      const t = (y - y0) / (y1 - y0);
      return x0 + (x1 - x0) * t;
    }
  }
  return SHORE[SHORE.length - 1][0];
}

// Burnham Harbor, west of the airport peninsula.
export const HARBOR = { x0: -860, y0: -320, x1: -640, y1: 960 };

// Navy Pier reaches east into the lake just north of the river mouth.
const PIER = { x0: -500, x1: 180, y0: 3010, y1: 3090 };

// ---------------------------------------------------------------------------
// Airports
// ---------------------------------------------------------------------------
// heading: compass direction of the runway axis (deg).  Runway local axes:
//   forward = (sin h, cos h),  right = (cos h, -sin h)
export const AIRPORTS = [
  { code: 'MGI', name: 'MEIGS FIELD', cx: 0, cy: 0, heading: 0, halfW: 22.5, halfL: 600, elevationFt: 18 },
  { code: 'MDW', name: 'MIDWAY INTL', cx: -7600, cy: -9800, heading: 135, halfW: 23, halfL: 950, elevationFt: 18 },
  { code: 'PWK', name: 'PALWAUKEE MUNI', cx: -3500, cy: 10200, heading: 160, halfW: 20, halfL: 620, elevationFt: 18 },
];

function rotP(ap, lx, ly) {
  const h = ap.heading * Math.PI / 180;
  return {
    x: ap.cx + Math.cos(h) * lx + Math.sin(h) * ly,
    y: ap.cy - Math.sin(h) * lx + Math.cos(h) * ly,
  };
}

// ---------------------------------------------------------------------------
// The Chicago River: main stem plus north and south branches, ~60 m wide.
// ---------------------------------------------------------------------------
const RIVERS = [
  { name: 'CHICAGO RIVER', pts: [[-460, 2925], [-1400, 2925]] },
  {
    name: 'NORTH BRANCH',
    pts: [[-1400, 2925], [-1500, 4200], [-1450, 6000], [-1550, 7800], [-1500, 9200]],
  },
  {
    name: 'SOUTH BRANCH',
    pts: [[-1400, 2925], [-1950, 2450], [-2700, 2000], [-3400, 1600], [-4400, 1150], [-5400, 750], [-6300, 350]],
  },
];
const RIVER_W = 60;

// ---------------------------------------------------------------------------
// Roads (drawn as twin lines with dashed centres)
// ---------------------------------------------------------------------------
const ROADS = [
  {
    name: 'LAKE SHORE DRIVE', width: 24,
    pts: [
      [340, -2200], [365, -1100], [345, -300], [330, 300], [320, 800], [300, 1150],
      [255, 1400], [180, 1600], [30, 1750], [-150, 1900], [-320, 2200], [-470, 2800],
      [-520, 3400], [-560, 4200], [-610, 5200], [-650, 6800], [-700, 8600],
      [-760, 10600], [-820, 12600],
    ],
  },
  {
    name: 'I-90/94', width: 28,
    pts: [
      [-1050, 9000], [-1150, 7200], [-1300, 5200], [-1400, 3500], [-1300, 2500],
      [-1450, 1200], [-1650, -600], [-1850, -2800], [-2050, -5200], [-2250, -7600],
    ],
  },
  {
    name: 'I-55', width: 28,
    pts: [
      [-1450, 1200], [-2450, 300], [-3450, -500], [-4500, -1350], [-5500, -2250],
      [-6300, -3200], [-6900, -4400], [-7100, -6000], [-6900, -7600],
    ],
  },
];

// Bridges over the river (drawn at z = 6).
const BRIDGES = [
  [-150, 2890, -150, 2960],
  [-600, 2890, -600, 2960],
  [-1050, 2890, -1050, 2960],
  [-1470, 4200, -1530, 4200],
  [-1990, 2490, -1910, 2410],
];

// The Loop elevated line.
const EL = {
  pts: [
    { x: -1700, y: 2400, z: 10 },
    { x: -900, y: 2400, z: 10 },
    { x: -900, y: 2880, z: 10 },
    { x: -1700, y: 2880, z: 10 },
  ],
  pylons: [
    [-1700, 2400], [-1300, 2400], [-900, 2400],
    [-900, 2880], [-1300, 2880], [-1700, 2880],
  ],
};

// Stadiums, the planetarium dome and the fountain.
const STADIUMS = [
  { name: 'SOLDIER FIELD', x: 250, y: 1000, kind: 'oval', rx: 140, ry: 110 },
  { name: 'WRIGLEY FIELD', x: -3800, y: 6600, kind: 'field', w: 170, d: 150 },
  { name: 'COMISKEY PARK', x: -3300, y: -5200, kind: 'field', w: 180, d: 160 },
  { name: 'ADLER PLANETARIUM', x: 360, y: 700, kind: 'oval', rx: 45, ry: 45 },
  { name: '', x: 360, y: 700, kind: 'oval', rx: 28, ry: 28 },
  { name: 'BUCKINGHAM FOUNTAIN', x: -150, y: 2350, kind: 'oval', rx: 30, ry: 30 },
  { name: '', x: -150, y: 2350, kind: 'oval', rx: 9, ry: 9 },
];

const NAMED_TOWERS = [
  {
    name: 'SEARS TOWER',
    x: -1510,
    y: 2780,
    w: 76,
    d: 76,
    h: 442,
    antennas: [{ dx: -22, dy: 0, h: 86 }, { dx: 22, dy: 0, h: 86 }],
    beacon: true,
    tone: 0.9,
  },
  {
    name: 'JOHN HANCOCK',
    x: -1880,
    y: 3980,
    w: 96,
    d: 58,
    h: 344,
    antennas: [{ dx: -34, dy: 0, h: 62 }, { dx: 34, dy: 0, h: 62 }],
    beacon: true,
    tone: 0.8,
  },
  {
    name: 'AON CENTER',
    x: -1120,
    y: 3160,
    w: 64,
    d: 64,
    h: 346,
    antennas: [{ dx: 0, dy: 0, h: 35 }],
    beacon: true,
    tone: 0.85,
  },
  {
    name: 'PRUDENTIAL',
    x: -1600,
    y: 3510,
    w: 82,
    d: 46,
    h: 300,
    antennas: [{ dx: 0, dy: 0, h: 30 }],
    beacon: true,
    tone: 0.7,
  },
  {
    name: '311 S WACKER',
    x: -1250,
    y: 2740,
    w: 58,
    d: 58,
    h: 242,
    antennas: [],
    beacon: true,
    tone: 0.75,
  },
  {
    name: 'CNA CENTER',
    x: -1340,
    y: 3700,
    w: 60,
    d: 60,
    h: 205,
    antennas: [],
    beacon: false,
    tone: 0.6,
  },
  {
    name: 'WATER TOWER PLACE',
    x: -2040,
    y: 3720,
    w: 54,
    d: 54,
    h: 180,
    antennas: [],
    beacon: false,
    tone: 0.55,
  },
  {
    name: 'CHICAGO BOARD OF TRADE',
    x: -1305,
    y: 3040,
    w: 44,
    d: 44,
    h: 190,
    antennas: [{ dx: 0, dy: 0, h: 38 }],
    beacon: false,
    tone: 0.65,
  },
];

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function riverDist(x, y) {
  let best = Infinity;
  for (const r of RIVERS) {
    for (let i = 1; i < r.pts.length; i++) {
      const d = distToSeg(x, y, r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

function roadDist(x, y) {
  let best = Infinity;
  for (const r of ROADS) {
    for (let i = 1; i < r.pts.length; i++) {
      const d = distToSeg(x, y, r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

function makeWindows(x, y, w, d, h, rand, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const face = Math.floor(rand() * 4);
    const u = rand() - 0.5;
    const z = 14 + rand() * Math.max(4, h - 20);
    let wx = x;
    let wy = y;
    if (face === 0) { wx = x + u * w; wy = y - d / 2; }
    else if (face === 1) { wx = x + u * w; wy = y + d / 2; }
    else if (face === 2) { wx = x - w / 2; wy = y + u * d; }
    else { wx = x + w / 2; wy = y + u * d; }
    out.push({ x: wx, y: wy, z });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Building clusters
// ---------------------------------------------------------------------------
// Each zone fills a band of the city with low wireframe blocks.
const ZONES = [
  { count: 34, h: [55, 225], loop: true, y0: 1750, y1: 4650, x0: -2350, toShore: true },
  { count: 20, h: [22, 85], y0: 4800, y1: 8600, x0: -2150, toShore: true },
  { count: 10, h: [18, 60], y0: -2600, y1: -600, x0: -2800, x1: -900 },
  { count: 14, h: [10, 30], y0: -11200, y1: -8400, x0: -9000, x1: -5600 },
  { count: 10, h: [12, 40], y0: 6800, y1: 9600, x0: -4700, x1: -2600 },
  { count: 8, h: [12, 45], y0: -7000, y1: -3200, x0: -3600, x1: -1400 },
];

function buildCity() {
  const rand = mulberry32(19821109);
  const buildings = NAMED_TOWERS.map((b) => ({
    ...b,
    antennas: b.antennas || [],
    windows: makeWindows(b.x, b.y, b.w, b.d, b.h, rand, 46),
  }));

  const generic = [];
  for (const z of ZONES) {
    let made = 0;
    let tries = 0;
    while (made < z.count && tries < z.count * 40) {
      tries++;
      const y = z.y0 + rand() * (z.y1 - z.y0);
      const xLimit = z.toShore ? shoreX(y) - 160 : z.x1;
      const x = z.x0 + rand() * (xLimit - z.x0);
      const w = 26 + rand() * 44;
      const d = 26 + rand() * 44;
      const h = z.h[0] + rand() * (z.h[1] - z.h[0]);

      if (z.loop) {
        if (y > 2400 && x > -1000) continue;
        if (x > -1000 && y < 2400) continue;
      }
      if (riverDist(x, y) < 70) continue;
      if (roadDist(x, y) < 60) continue;
      if (x > HARBOR.x0 - 120 && x < HARBOR.x1 + 120 && y > HARBOR.y0 - 120 && y < HARBOR.y1 + 120) continue;
      if (x > PIER.x0 - 120 && x < PIER.x1 + 120 && y > PIER.y0 - 120 && y < PIER.y1 + 120) continue;
      let skip = false;
      for (const ap of AIRPORTS) {
        if (Math.hypot(x - ap.cx, y - ap.cy) < ap.halfL + 400) { skip = true; break; }
      }
      if (skip) continue;
      for (const st of STADIUMS) {
        if (st.name && Math.hypot(x - st.x, y - st.y) < 320) { skip = true; break; }
      }
      if (skip) continue;
      for (const b of buildings) {
        if (Math.abs(b.x - x) < (b.w + w) / 2 + 22 && Math.abs(b.y - y) < (b.d + d) / 2 + 22) {
          skip = true;
          break;
        }
      }
      if (skip) continue;

      generic.push({
        name: '',
        x,
        y,
        w,
        d,
        h,
        antennas: [],
        beacon: h > 150,
        tone: 0.3 + rand() * 0.3,
        windows: makeWindows(x, y, w, d, h, rand, 18 + Math.floor(rand() * 14)),
      });
      made++;
    }
  }
  buildings.push(...generic);
  buildings.sort((a, b) => b.h - a.h);
  return buildings;
}

// ---------------------------------------------------------------------------
// Airport buildings
// ---------------------------------------------------------------------------
function buildAirports() {
  const boxes = [
    {
      kind: 'hangar', name: 'HANGAR 1', x: -452, y: -120, w: 92, d: 62, h: 15,
      tone: 0.55, windows: [],
    },
    {
      kind: 'hangar', name: 'HANGAR 2', x: -452, y: 0, w: 92, d: 62, h: 15,
      tone: 0.5, windows: [],
    },
    {
      kind: 'terminal', name: 'TERMINAL', x: -470, y: -330, w: 110, d: 58, h: 11,
      tone: 0.45, windows: [
        { x: -470, y: -359, z: 5 }, { x: -500, y: -359, z: 5 },
        { x: -530, y: -359, z: 5 }, { x: -440, y: -359, z: 5 },
        { x: -410, y: -359, z: 5 },
      ],
    },
    {
      kind: 'tower', name: 'MEIGS TOWER', x: -305, y: -250, w: 9, d: 9, h: 26,
      tone: 0.8, windows: [],
    },
    {
      kind: 'tower', name: 'CAB', x: -305, y: -250, w: 16, d: 16, h: 6, z0: 26,
      tone: 1, windows: [
        { x: -313, y: -250, z: 29 }, { x: -297, y: -250, z: 29 },
        { x: -305, y: -258, z: 29 }, { x: -305, y: -242, z: 29 },
      ],
    },
  ];

  const add = (ap, lx, ly, w, d, h, name, kind, z0 = 0) => {
    const p = rotP(ap, lx, ly);
    boxes.push({
      kind, name, x: p.x, y: p.y, w, d, h, z0,
      tone: 0.5, windows: [], antennas: [], beacon: false,
    });
  };
  const addCab = (ap, lx, ly, h, name) => {
    const p = rotP(ap, lx, ly);
    boxes.push({
      kind: 'tower', name, x: p.x, y: p.y, w: 14, d: 14, h: 5, z0: h,
      tone: 1, windows: [], antennas: [], beacon: false,
    });
  };

  const mdw = AIRPORTS[1];
  add(mdw, -260, -200, 130, 50, 12, 'MDW TERMINAL', 'terminal');
  add(mdw, -230, 250, 90, 64, 14, 'MDW HANGAR', 'hangar');
  add(mdw, -230, 400, 90, 64, 14, 'MDW HANGAR', 'hangar');
  add(mdw, -150, -350, 9, 9, 30, 'MDW TOWER', 'tower');
  addCab(mdw, -150, -350, 30, 'MDW CAB');
  add(mdw, -320, 700, 60, 40, 8, 'MDW CARGO', 'hangar');

  const pwk = AIRPORTS[2];
  add(pwk, -140, -150, 90, 40, 9, 'PWK TERMINAL', 'terminal');
  add(pwk, -120, 200, 80, 56, 12, 'PWK HANGAR', 'hangar');
  add(pwk, -90, -320, 8, 8, 21, 'PWK TOWER', 'tower');
  addCab(pwk, -90, -320, 21, 'PWK CAB');

  for (const b of boxes) {
    if (!b.z0) b.z0 = 0;
    if (!b.antennas) b.antennas = [];
    if (b.beacon === undefined) b.beacon = false;
    if (b.kind === 'tower' && b.h > 20) {
      b.antennas = [{ dx: 0, dy: 0, h: 10 }];
      b.beacon = true;
    }
  }
  return boxes;
}

// ---------------------------------------------------------------------------
// Runway markings / lights (rotated to each runway's heading)
// ---------------------------------------------------------------------------
function buildMarkings() {
  const segs = [];
  const line = (a, b, kind) => segs.push({ a, b, kind });

  for (const ap of AIRPORTS) {
    const h = ap.heading * Math.PI / 180;
    const fx = Math.sin(h);
    const fy = Math.cos(h);
    const rx = Math.cos(h);
    const ry = -Math.sin(h);
    const W = (lx, ly) => ({ x: ap.cx + rx * lx + fx * ly, y: ap.cy + ry * lx + fy * ly, z: 0.05 });

    line(W(-ap.halfW, -ap.halfL), W(-ap.halfW, ap.halfL), 'edge');
    line(W(ap.halfW, -ap.halfL), W(ap.halfW, ap.halfL), 'edge');
    for (let ly = -ap.halfL + 40; ly < ap.halfL - 40; ly += 42) {
      line(W(0, ly), W(0, ly + 20), 'paint');
    }
    for (const end of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const lx = -18 + i * 5.1;
        line(W(lx, end * (ap.halfL - 4)), W(lx, end * (ap.halfL - 28)), 'paint');
      }
      for (const lx of [-12, 12]) {
        const yy = end * (ap.halfL - 205);
        line(W(lx - 3.5, yy - 12), W(lx + 3.5, yy - 12), 'paint');
        line(W(lx - 3.5, yy + 12), W(lx + 3.5, yy + 12), 'paint');
        line(W(lx - 3.5, yy - 12), W(lx - 3.5, yy + 12), 'paint');
        line(W(lx + 3.5, yy - 12), W(lx + 3.5, yy + 12), 'paint');
      }
    }
    if (ap.code !== 'MGI') {
      // stub taxiways to the west-side aprons
      line(W(-ap.halfW - 3, -200), W(-140, -200), 'taxi');
      line(W(-ap.halfW - 3, 250), W(-140, 250), 'taxi');
    }
  }

  // Meigs taxiway + apron details (world coordinates)
  line({ x: 0, y: -255, z: 0.05 }, { x: -430, y: -255, z: 0.05 }, 'taxi');
  line({ x: -430, y: -255, z: 0.05 }, { x: -430, y: -120, z: 0.05 }, 'taxi');
  const apron = [
    { x: -610, y: -410 }, { x: -330, y: -410 }, { x: -330, y: 100 },
    { x: -610, y: 100 }, { x: -610, y: -410 },
  ];
  for (let i = 1; i < apron.length; i++) {
    line({ ...apron[i - 1], z: 0.05 }, { ...apron[i], z: 0.05 }, 'apron');
  }
  for (let y = -380; y < 90; y += 55) {
    line({ x: -610, y, z: 0.05 }, { x: -330, y, z: 0.05 }, 'joint');
  }
  return segs;
}

function buildLights() {
  const lights = [];
  for (const ap of AIRPORTS) {
    const h = ap.heading * Math.PI / 180;
    const fx = Math.sin(h);
    const fy = Math.cos(h);
    const rx = Math.cos(h);
    const ry = -Math.sin(h);
    const P = (lx, ly) => ({
      x: ap.cx + rx * lx + fx * ly,
      y: ap.cy + ry * lx + fy * ly,
      z: 0.35,
    });
    for (let ly = -ap.halfL + 10; ly <= ap.halfL - 10; ly += 70) {
      lights.push({ ...P(-ap.halfW - 3, ly), color: 'edge' });
      lights.push({ ...P(ap.halfW + 3, ly), color: 'edge' });
    }
    for (let lx = -ap.halfW + 4; lx <= ap.halfW - 4; lx += 6.6) {
      lights.push({ ...P(lx, -ap.halfL - 6), color: 'threshold' });
      lights.push({ ...P(lx, ap.halfL + 6), color: 'end' });
    }
  }
  for (let x = -60; x >= -420; x -= 60) {
    lights.push({ x, y: -260, z: 0.35, color: 'taxi' });
  }
  return lights;
}

function buildStars() {
  const rand = mulberry32(771982);
  const stars = [];
  for (let i = 0; i < 150; i++) {
    const az = rand() * Math.PI * 2;
    const el = 0.12 + rand() * 1.3;
    stars.push({ az, el, mag: 0.2 + rand() * 0.8, twinkle: rand() * Math.PI * 2 });
  }
  return stars;
}

// In-scene text labels (rendered by the 3-D view).
const LABELS = [
  { text: 'MEIGS FIELD', x: 0, y: -660, z: 3 },
  { text: 'LAKE MICHIGAN', x: 1600, y: 1200, z: 0 },
  { text: 'NAVY PIER', x: -160, y: 3050, z: 3 },
  { text: 'SOLDIER FIELD', x: 250, y: 1000, z: 4 },
  { text: 'ADLER', x: 360, y: 700, z: 8 },
  { text: 'CHICAGO RIVER', x: -800, y: 2960, z: 2 },
  { text: 'THE LOOP EL', x: -1300, y: 2700, z: 14 },
  { text: 'BUCKINGHAM FOUNTAIN', x: -150, y: 2350, z: 4 },
  { text: 'WRIGLEY FIELD', x: -3800, y: 6600, z: 4 },
  { text: 'COMISKEY PARK', x: -3300, y: -5200, z: 4 },
  { text: 'MIDWAY INTL', x: -7600, y: -10850, z: 3 },
  { text: 'PALWAUKEE', x: -3500, y: 10900, z: 3 },
  { text: 'BURNHAM HARBOR', x: -750, y: 300, z: 2 },
];

export class World {
  constructor() {
    this.airports = AIRPORTS;
    this.runway = AIRPORTS[0];        // reference field for the altimeter
    this.start = { x: 0, y: -548, z: 0, heading: 0 };
    this.shore = SHORE;
    this.harbor = HARBOR;
    this.pier = PIER;
    this.rivers = RIVERS;
    this.roads = ROADS;
    this.bridges = BRIDGES;
    this.el = EL;
    this.stadiums = STADIUMS;
    this.labels = LABELS;
    this.buildings = [...buildCity(), ...buildAirports()];
    this.markings = buildMarkings();
    this.lights = buildLights();
    this.stars = buildStars();
    this.apron = [
      { x: -610, y: -410 }, { x: -330, y: -410 }, { x: -330, y: 100 },
      { x: -610, y: 100 },
    ];
    this.landmarks = [
      { name: 'SEARS TOWER', x: -1510, y: 2780, h: 442 },
      { name: 'JOHN HANCOCK', x: -1880, y: 3980, h: 344 },
      { name: 'AON CENTER', x: -1120, y: 3160, h: 346 },
      { name: 'MEIGS FIELD', x: 0, y: 0, h: 4 },
      { name: 'MIDWAY INTL', x: -7600, y: -9800, h: 4 },
      { name: 'PALWAUKEE MUNI', x: -3500, y: 10200, h: 4 },
      { name: 'WRIGLEY FIELD', x: -3800, y: 6600, h: 12 },
      { name: 'COMISKEY PARK', x: -3300, y: -5200, h: 12 },
      { name: 'NAVY PIER', x: -160, y: 3050, h: 6 },
      { name: 'LAKE MICHIGAN', x: 1250, y: 1500, h: 2 },
    ];
  }

  groundHeight() {
    return 0;
  }

  isWater(x, y) {
    if (x > PIER.x0 && x < PIER.x1 && y > PIER.y0 && y < PIER.y1) return false; // Navy Pier
    if (x > shoreX(y)) return true;                                             // Lake Michigan
    if (x > HARBOR.x0 && x < HARBOR.x1 && y > HARBOR.y0 && y < HARBOR.y1) return true;
    if (riverDist(x, y) < RIVER_W / 2 + 2) return true;                         // the river
    return false;
  }

  waterName(x, y) {
    if (riverDist(x, y) < RIVER_W / 2 + 2) return 'the Chicago River';
    if (x > HARBOR.x0 && x < HARBOR.x1 && y > HARBOR.y0 && y < HARBOR.y1) return 'Burnham Harbor';
    return 'Lake Michigan';
  }

  onRunway(x, y) {
    for (const ap of AIRPORTS) {
      const h = ap.heading * Math.PI / 180;
      const fx = Math.sin(h);
      const fy = Math.cos(h);
      const rx = Math.cos(h);
      const ry = -Math.sin(h);
      const dx = x - ap.cx;
      const dy = y - ap.cy;
      const lx = dx * rx + dy * ry;
      const ly = dx * fx + dy * fy;
      if (Math.abs(lx) <= ap.halfW + 4 && Math.abs(ly) <= ap.halfL) return true;
    }
    return false;
  }

  buildingAt(x, y, z) {
    for (const b of this.buildings) {
      const z0 = b.z0 || 0;
      if (
        z >= z0 - 1 &&
        z <= z0 + b.h + 1 &&
        Math.abs(x - b.x) <= b.w / 2 + 1.4 &&
        Math.abs(y - b.y) <= b.d / 2 + 1.4
      ) {
        return b;
      }
    }
    return null;
  }

  landmarkNear(x, y, maxDist = 9000) {
    let best = null;
    let bestD = maxDist;
    for (const l of this.landmarks) {
      const d = Math.hypot(l.x - x, l.y - y);
      if (d < bestD) { bestD = d; best = l; }
    }
    return best ? { ...best, distance: bestD } : null;
  }
}
