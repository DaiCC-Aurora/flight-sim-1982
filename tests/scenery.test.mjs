// Scenery regression tests: airports, water logic, river/pier, runway clearance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { FlightModel } from '../src/physics.js';

const STEP = 1 / 120;

test('three airports exist, on land, and landable', () => {
  const w = new World();
  assert.equal(w.airports.length, 3);
  const codes = w.airports.map((a) => a.code);
  assert.deepEqual(codes.sort(), ['MDW', 'MGI', 'PWK']);
  for (const ap of w.airports) {
    assert.ok(w.onRunway(ap.cx, ap.cy), `${ap.code} center should be on its runway`);
    assert.ok(!w.isWater(ap.cx, ap.cy), `${ap.code} should be on land`);
  }
  assert.ok(w.onRunway(0, -500), 'Meigs threshold');
  assert.ok(!w.onRunway(0, 900), 'past the runway end is not runway');
  assert.ok(w.onRunway(-7600 + Math.sin(Math.PI * 0.75) * 300, -9800 + Math.cos(Math.PI * 0.75) * 300), 'a point on the diagonal Midway runway');
});

test('river, pier and lake water logic', () => {
  const w = new World();
  assert.ok(w.isWater(-1000, 2925), 'river main stem');
  assert.ok(!w.isWater(-1000, 2850), 'north bank is land');
  assert.ok(w.isWater(-1460, 6000), 'north branch');
  assert.ok(w.isWater(-2700, 2000), 'south branch');
  assert.ok(!w.isWater(0, 3050), 'Navy Pier is walkable');
  assert.ok(w.isWater(400, 3050), 'east of the pier is lake');
  assert.ok(w.isWater(5000, 0), 'open lake');
  assert.ok(w.isWater(0, 15000), 'far north beyond the shoreline is lake');
  assert.ok(!w.isWater(-4000, -8000), 'inland near Midway is land');
  assert.ok(!w.isWater(-12000, -12000), 'deep southwest is land');
  assert.ok(!w.isWater(-3300, -5200), 'Comiskey Park is on land');
  assert.ok(!w.isWater(250, 1000), 'Soldier Field is on land');
  assert.equal(w.waterName(-1000, 2925), 'the Chicago River');
  assert.equal(w.waterName(5000, 0), 'Lake Michigan');
  assert.equal(w.waterName(-700, 200), 'Burnham Harbor');
});

test('no buildings block any runway', () => {
  const w = new World();
  for (const ap of w.airports) {
    const h = ap.heading * Math.PI / 180;
    for (let t = -1; t <= 1.001; t += 0.05) {
      const x = ap.cx + Math.sin(h) * ap.halfL * t;
      const y = ap.cy + Math.cos(h) * ap.halfL * t;
      const b = w.buildingAt(x, y, 3);
      assert.equal(b, null, `${ap.code} runway blocked by ${b && b.name} at ${x.toFixed(0)},${y.toFixed(0)}`);
    }
  }
});

test('scenery richness sanity', () => {
  const w = new World();
  assert.ok(w.buildings.length > 80, `expected a fuller city, got ${w.buildings.length}`);
  assert.ok(w.markings.length > 60, 'markings for three airports');
  assert.ok(w.lights.length > 120, 'lights for three airports');
  assert.ok(w.rivers.length === 3);
  assert.ok(w.roads.length === 3);
  assert.ok(w.stadiums.length >= 6);
});

test('takeoff from Midway works', () => {
  const world = new World();
  const model = new FlightModel(world);
  const mdw = world.airports[1];
  const h = mdw.heading * Math.PI / 180;
  model.position.x = mdw.cx - Math.sin(h) * 800;
  model.position.y = mdw.cy - Math.cos(h) * 800;
  model.heading = h;
  let airborne = false;
  for (let i = 0; i < 120 * 45; i++) {
    const tel = model.telemetry();
    const pitch = tel.onGround ? (tel.ias > 70 ? 0.95 : 0) : 0.08;
    model.step(STEP, { pitch, roll: 0, yaw: 0, throttle: 1, brake: 0 });
    if (model.crashed) break;
    if (!model.onGround) { airborne = true; break; }
  }
  const tel = model.telemetry();
  console.log('[midway-takeoff]', {
    airborne,
    altFt: tel.altFt.toFixed(0),
    ias: tel.ias.toFixed(0),
    hdg: tel.hdg.toFixed(0),
    crash: tel.crashReason,
  });
  assert.equal(model.crashed, false, model.crashReason);
  assert.ok(airborne, 'should lift off from Midway');
});
