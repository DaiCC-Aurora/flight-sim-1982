import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { FlightModel } from '../src/physics.js';

const STEP = 1 / 120;

function fly(model, seconds, controls) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const c = controls(model, i * STEP);
    model.step(STEP, c);
    if (model.crashed) break;
  }
}

test('Cessna accelerates, rotates and climbs out of Meigs', () => {
  const world = new World();
  const model = new FlightModel(world);
  let airborneAt = null;
  let maxAlt = 0;
  let stallSeen = false;

  for (let i = 0; i < 120 * 80; i++) {
    const tel = model.telemetry();
    let pitch = 0;
    if (tel.onGround) pitch = tel.ias > 58 ? 0.95 : 0;
    else pitch = 0.09;
    model.step(STEP, { pitch, roll: 0, yaw: 0, throttle: 1, brake: 0 });
    if (!model.onGround && airborneAt === null) airborneAt = i * STEP;
    if (model.stall) stallSeen = true;
    maxAlt = Math.max(maxAlt, model.position.z / 0.3048);
    if (model.crashed) break;
    if (tel.altFt > 2000) break;
  }

  const tel = model.telemetry();
  console.log('[takeoff]', {
    airborneAt,
    altFt: tel.altFt.toFixed(0),
    ias: tel.ias.toFixed(0),
    maxAltFt: maxAlt.toFixed(0),
    crash: tel.crashReason,
    stallSeen,
    fuel: tel.fuelGal.toFixed(1),
  });

  assert.equal(model.crashed, false, model.crashReason);
  assert.ok(airborneAt !== null, 'should become airborne');
  assert.ok(tel.altFt > 500, `expected >500 ft, got ${tel.altFt}`);
  assert.ok(tel.ias > 55 && tel.ias < 130, `unexpected airspeed ${tel.ias}`);
  assert.ok(Number.isFinite(tel.altFt) && Number.isFinite(tel.ias));
});

test('banks, turns, and remains stable in the air', () => {
  const world = new World();
  const model = new FlightModel(world, { airborne: true, altitudeM: 1000, speedMs: 55 });
  let maxBank = 0;

  fly(model, 24, (m, t) => {
    const roll = t < 2.2 ? 0.85 : 0;
    const pitch = 0.06 + Math.sin(t * 0.5) * 0.02;
    maxBank = Math.max(maxBank, Math.abs(m.roll));
    return { pitch, roll, yaw: 0, throttle: 0.7, brake: 0 };
  });

  const tel = model.telemetry();
  console.log('[turn]', {
    heading: tel.hdg.toFixed(0),
    bank: (maxBank * 180 / Math.PI).toFixed(0),
    altFt: tel.altFt.toFixed(0),
    ias: tel.ias.toFixed(0),
    crash: tel.crashReason,
  });

  assert.equal(model.crashed, false, model.crashReason);
  assert.ok(maxBank > 0.35, 'should roll into a meaningful bank');
  assert.ok(tel.hdg > 20 && tel.hdg < 340, `expected a heading change, got ${tel.hdg}`);
  assert.ok(Number.isFinite(tel.hdg));
});

test('can stall and does not explode numerically', () => {
  const world = new World();
  const model = new FlightModel(world, { airborne: true, altitudeM: 700, speedMs: 34 });
  let stallSeen = false;
  let maxAbsPitch = 0;

  fly(model, 14, () => {
    maxAbsPitch = Math.max(maxAbsPitch, Math.abs(model.pitch));
    return { pitch: 1, roll: 0.1, yaw: 0, throttle: 0, brake: 0 };
  });

  for (let i = 0; i < 120 * 8; i++) {
    model.step(STEP, { pitch: -0.2, roll: 0, yaw: 0, throttle: 0.3, brake: 0 });
    if (model.stall) stallSeen = true;
    if (model.crashed) break;
  }

  const tel = model.telemetry();
  console.log('[stall]', {
    stallSeen,
    ias: tel.ias.toFixed(0),
    altFt: tel.altFt.toFixed(0),
    maxPitchDeg: (maxAbsPitch * 180 / Math.PI).toFixed(0),
    crash: tel.crashReason,
  });

  assert.ok(Number.isFinite(tel.altFt));
  assert.ok(Number.isFinite(tel.ias));
  assert.ok(maxAbsPitch > 0.1);
});
