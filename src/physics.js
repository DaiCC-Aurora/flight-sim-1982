// ---------------------------------------------------------------------------
// physics.js — a deliberately small, hand-tuned Cessna 182 flight model.
//
// It is not an engineering-grade simulation.  It captures the parts that make
// a keyboard flight sim feel right: airspeed-dependent control authority,
// lift/drag, stalls, coordinated turns, wind, ground roll and landings.
//
// Units: metres, seconds, radians internally.  Telemetry is converted to the
// aviation units shown on the 1982 panel (knots, feet, feet per minute).
// ---------------------------------------------------------------------------

import { FT, KNOT, clamp } from './world.js';

export const G = 9.80665;

const RHO = 1.225;
const MASS = 1150;          // kg, light Cessna 182
const WING_AREA = 16.2;     // m^2
const MAX_THRUST = 3350;    // N, static
const NEAR_STALL_MARGIN = 0.82;

export class FlightModel {
  constructor(world, opts = {}) {
    this.world = world;
    this.reset(opts);
  }

  reset(opts = {}) {
    const start = this.world.start;
    this.position = { x: start.x, y: start.y, z: 0 };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.heading = start.heading;
    this.pitch = 0;
    this.roll = 0;
    this.pitchRate = 0;
    this.rollRate = 0;
    this.yawRate = 0;

    this.throttle = 0;
    this.flaps = 0;              // degrees: 0, 10, 20, 30
    this.trim = 0;               // radians of pitch trim, -0.18..0.18
    this.brake = 0;
    this.parkingBrake = false;

    this.onGround = true;
    this.crashed = false;
    this.crashReason = '';
    this.stall = false;
    this.stallWarning = false;
    this.wasStalling = false;

    this.alpha = 0;
    this.beta = 0;
    this.airspeed = 0;
    this.groundSpeed = 0;
    this.vspeed = 0;
    this.fuelGal = 48;
    this.engineOn = true;
    this.rpm = 0;

    this.time = 0;
    this.distance = 0;
    this.maxAltFt = 18;
    this.touchdownFpm = 0;
    this.touchdowns = 0;

    this.weather = opts.weather || 'calm';
    this.turbLevel = opts.turbulence ?? (this.weather === 'gusty' ? 0.75 : this.weather === 'breezy' ? 0.28 : 0);
    const from = (opts.windFromDeg ?? 250) * Math.PI / 180;
    const speed = (opts.windKt ?? (this.weather === 'gusty' ? 17 : this.weather === 'breezy' ? 8 : 0)) * KNOT;
    this.windBase = {
      x: Math.sin(from + Math.PI) * speed,
      y: Math.cos(from + Math.PI) * speed,
      z: 0,
    };
    this.wind = { ...this.windBase };
    this.events = [];

    if (opts.airborne) {
      this.onGround = false;
      this.position.z = opts.altitudeM ?? 900;
      this.velocity = { x: 0, y: opts.speedMs ?? 55, z: 0 };
      this.pitch = 0.03;
      this.trim = 0.01;
      this.throttle = 0.55;
      this.maxAltFt = 18 + this.position.z / FT;
    }
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  setFlaps(deg) {
    this.flaps = clamp(deg, 0, 30);
  }

  step(dt, c = {}) {
    if (this.crashed) return;
    dt = Math.min(dt, 0.05);

    const pitchIn = clamp(c.pitch || 0, -1, 1);
    const rollIn = clamp(c.roll || 0, -1, 1);
    const yawIn = clamp(c.yaw || 0, -1, 1);
    const throttleIn = clamp(c.throttle ?? this.throttle, 0, 1);
    this.brake = clamp(c.brake || 0, 0, 1);

    // Engine spool.
    this.throttle += (throttleIn - this.throttle) * Math.min(1, dt * 2.8);
    if (this.fuelGal <= 0) {
      this.fuelGal = 0;
      this.engineOn = false;
      this.throttle = 0;
    }
    this.rpm = this.engineOn ? 780 + this.throttle * 1930 : 0;

    // Gusty air.  Kept gentle: enough to feel alive, not enough to fight you.
    const t = this.time;
    const turb = this.turbLevel;
    this.wind = {
      x: this.windBase.x + (Math.sin(t * 0.83 + 1.2) * 0.65 + Math.sin(t * 2.21) * 0.35) * turb * 2.0,
      y: this.windBase.y + (Math.cos(t * 1.07 + 0.4) * 0.6 + Math.sin(t * 3.1) * 0.4) * turb * 1.6,
      z: Math.sin(t * 2.6 + 0.8) * turb * 0.75,
    };

    if (this.onGround) this.stepGround(dt, pitchIn, yawIn);
    else this.stepAir(dt, pitchIn, rollIn, yawIn, turb);

    // Fuel burn: roughly 14 gal/hour at full throttle.
    this.fuelGal = Math.max(0, this.fuelGal - dt * (0.0012 + this.throttle * 0.0028));
    this.time += dt;

    const maxFt = 18 + this.position.z / FT;
    if (maxFt > this.maxAltFt) this.maxAltFt = maxFt;
  }

  // -------------------------------------------------------------------------
  // Ground roll / taxi
  // -------------------------------------------------------------------------
  stepGround(dt, pitchIn, yawIn) {
    const hdg = this.heading;
    const fx = Math.sin(hdg);
    const fy = Math.cos(hdg);
    const rx = Math.cos(hdg);
    const ry = -Math.sin(hdg);

    let vF = this.velocity.x * fx + this.velocity.y * fy;
    let vSide = this.velocity.x * rx + this.velocity.y * ry;
    this.groundSpeed = Math.abs(vF);

    // Nose-wheel steering.  A little authority at walking pace, full authority
    // once the aircraft is moving.
    const steerAuth = clamp(Math.abs(vF) / 6, 0, 1);
    this.heading += yawIn * 0.42 * steerAuth * dt * (vF < -0.25 ? -1 : 1);
    this.yawRate = yawIn * 0.42 * steerAuth;

    const thrust = this.engineOn ? this.throttle * MAX_THRUST * 0.92 : 0;
    const aeroDrag = 0.5 * RHO * vF * vF * WING_AREA * 0.035;
    const rolling = 0.018 * MASS * G;
    const brakeForce = (this.brake * 4.4 + (this.parkingBrake ? 3.3 : 0)) * MASS;
    let decel = 0;

    if (Math.abs(vF) > 0.05) {
      decel = Math.sign(vF) * (aeroDrag + rolling + brakeForce);
    } else if (brakeForce > 0 || thrust < 1) {
      vF = 0;
    }

    const accel = (thrust - decel) / MASS;
    vF += accel * dt;
    if (vF < 0 && this.throttle < 0.02) vF = 0;
    if (vF > 85) vF = 85;

    // Sideways scrub while taxiing.
    vSide *= Math.exp(-dt * 5);

    this.velocity.x = fx * vF + rx * vSide;
    this.velocity.y = fy * vF + ry * vSide;
    this.velocity.z = 0;

    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z = 0;
    this.groundSpeed = Math.abs(vF);
    this.vspeed = 0;
    this.airspeed = Math.abs(vF);

    // Nose-wheel can be raised as the wing starts flying.
    if (vF > 27 && pitchIn > 0) {
      this.pitch = clamp(pitchIn * 0.18, 0, 0.18);
    } else {
      this.pitch += (0 - this.pitch) * Math.min(1, dt * 6);
    }
    this.roll = 0;
    this.rollRate = 0;

    this.pitchRate = 0;
    this.alpha = this.pitch * 0.7;
    this.beta = 0;

    // Rotate and fly.
    if (vF > 35.8 && pitchIn > 0.35 && this.pitch > 0.10) {
      this.liftoff();
    }

    this.checkContact(true);
    this.distance += Math.abs(vF) * dt;
  }

  liftoff() {
    if (!this.onGround || this.crashed) return;
    this.onGround = false;
    this.position.z = 0.3;
    this.velocity.z = 0.25;
    this.pitch = Math.max(this.pitch, 0.15);
    this.pitchRate = 0.08;
    this.events.push({ type: 'liftoff' });
  }

  // -------------------------------------------------------------------------
  // Airborne
  // -------------------------------------------------------------------------
  stepAir(dt, pitchIn, rollIn, yawIn, turb) {
    const airVel = {
      x: this.velocity.x - this.wind.x,
      y: this.velocity.y - this.wind.y,
      z: this.velocity.z - this.wind.z,
    };
    const V = Math.hypot(airVel.x, airVel.y, airVel.z);
    this.airspeed = V;
    this.groundSpeed = Math.hypot(this.velocity.x, this.velocity.y);
    this.vspeed = this.velocity.z;

    const fwd = this.forwardVector();
    const right = this.rightVector();
    const up = this.upVector();

    const u = airVel.x * fwd.x + airVel.y * fwd.y + airVel.z * fwd.z;
    const side = airVel.x * right.x + airVel.y * right.y + airVel.z * right.z;
    const wUp = airVel.x * up.x + airVel.y * up.y + airVel.z * up.z;

    // Angle of attack / sideslip.
    // Body z points down in the usual aviation convention, so positive angle
    // of attack is the relative wind arriving from below: -wUp.
    this.alpha = Math.atan2(-wUp, Math.max(u, 0.4));
    this.alpha = clamp(this.alpha, -1.45, 1.45);
    this.beta = V > 1 ? Math.asin(clamp(side / V, -1, 1)) : 0;

    // Wing lift.
    const flapF = this.flaps / 30;
    const CL0 = 0.22 + 0.4 * flapF;
    const CLalpha = 5.1;
    const CLmax = 1.42 + 0.42 * flapF;
    const alphaStall = (CLmax - CL0) / CLalpha;
    const stallAngle = Math.max(0.12, alphaStall);
    let CL;
    if (Math.abs(this.alpha) <= stallAngle) {
      CL = CL0 + CLalpha * this.alpha;
    } else {
      const over = (Math.abs(this.alpha) - stallAngle) / (Math.PI / 2 - stallAngle);
      const factor = Math.max(0.18, 1 - 0.72 * over);
      CL = Math.sign(this.alpha) * CLmax * factor;
    }

    const qbar = 0.5 * RHO * V * V;
    const liftMag = qbar * WING_AREA * CL;

    // Lift acts perpendicular to the relative wind, in the aircraft's plane of
    // symmetry.  This automatically produces the horizontal component in a bank.
    const vhat = V > 0.1
      ? { x: airVel.x / V, y: airVel.y / V, z: airVel.z / V }
      : { x: 0, y: 1, z: 0 };
    const dot = up.x * vhat.x + up.y * vhat.y + up.z * vhat.z;
    let liftDir = { x: up.x - vhat.x * dot, y: up.y - vhat.y * dot, z: up.z - vhat.z * dot };
    const ld = Math.hypot(liftDir.x, liftDir.y, liftDir.z);
    if (ld > 0.001) liftDir = { x: liftDir.x / ld, y: liftDir.y / ld, z: liftDir.z / ld };

    const stalled = Math.abs(this.alpha) > stallAngle;
    const CD = 0.031 + 0.045 * CL * CL + 0.055 * flapF + (stalled ? 0.075 : 0);
    const dragMag = qbar * WING_AREA * CD;

    const thrust = this.engineOn
      ? this.throttle * MAX_THRUST * Math.max(0.2, 1 - V / 140)
      : 0;

    const fx = fwd.x * thrust + liftDir.x * liftMag - vhat.x * dragMag;
    const fy = fwd.y * thrust + liftDir.y * liftMag - vhat.y * dragMag;
    const fz = fwd.z * thrust + liftDir.z * liftMag - vhat.z * dragMag - MASS * G;

    this.velocity.x += (fx / MASS) * dt;
    this.velocity.y += (fy / MASS) * dt;
    this.velocity.z += (fz / MASS) * dt;

    // Hard cap: keep numerical silliness out of the sim.
    const speed = Math.hypot(this.velocity.x, this.velocity.y, this.velocity.z);
    if (speed > 135) {
      const k = 135 / speed;
      this.velocity.x *= k;
      this.velocity.y *= k;
      this.velocity.z *= k;
    }

    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;
    this.distance += Math.hypot(this.velocity.x, this.velocity.y) * dt;

    // ---------------------------------------------------------------------
    // Attitude dynamics
    // ---------------------------------------------------------------------
    const qfac = clamp(V / 44, 0.12, 1.25);
    const gamma = Math.atan2(airVel.z, Math.max(Math.hypot(airVel.x, airVel.y), 2));

    let qCmd = pitchIn * 0.8 * qfac + (gamma - this.pitch + this.trim) * 0.9;
    if (stalled) qCmd -= 0.55 + Math.abs(this.alpha) * 0.35;
    qCmd += Math.sin(this.time * 2.42 + 0.7) * 0.006 * turb;
    qCmd = clamp(qCmd, -1.5, 1.5);
    this.pitchRate += (qCmd - this.pitchRate) * Math.min(1, dt * 6.0);
    this.pitch += this.pitchRate * dt;
    this.pitch = clamp(this.pitch, -1.35, 1.35);

    let pCmd = rollIn * 1.55 * qfac - this.roll * 0.28 - this.rollRate * 0.22;
    if (stalled) pCmd += Math.sin(this.time * 7.1) * 0.14 * Math.abs(this.alpha);
    pCmd += Math.sin(this.time * 1.8 + 0.2) * 0.02 * turb;
    this.rollRate += (pCmd - this.rollRate) * Math.min(1, dt * 7);
    this.roll += this.rollRate * dt;
    if (this.roll > 1.45) { this.roll = 1.45; this.rollRate = Math.min(0, this.rollRate); }
    if (this.roll < -1.45) { this.roll = -1.45; this.rollRate = Math.max(0, this.rollRate); }

    const coordinated = G * Math.tan(clamp(this.roll, -1.25, 1.25)) / Math.max(V, 22);
    let rCmd = coordinated * 0.9 + yawIn * 0.34 * qfac + this.beta * 1.25;
    rCmd = clamp(rCmd, -0.65, 0.65);
    this.yawRate += (rCmd - this.yawRate) * Math.min(1, dt * 4.5);
    this.heading += this.yawRate * dt;
    this.heading = ((this.heading + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

    this.stallWarning = this.alpha > stallAngle * NEAR_STALL_MARGIN || this.alpha < -stallAngle * NEAR_STALL_MARGIN;
    this.stall = stalled;
    if (this.stall && !this.wasStalling) this.events.push({ type: 'stall' });
    if (!this.stall && this.wasStalling) this.events.push({ type: 'stallRecovered' });
    this.wasStalling = this.stall;

    this.checkContact(false);
  }

  // -------------------------------------------------------------------------
  // Contact / crash checks
  // -------------------------------------------------------------------------
  checkContact(onGround) {
    const { x, y, z } = this.position;

    if (this.world.isWater(x, y) && z <= 1.2) {
      const what = this.world.waterName ? this.world.waterName(x, y) : 'Lake Michigan';
      this.crash(`Water contact — ${what}`);
      return;
    }

    if (z <= 0.0 && !onGround) {
      const sink = -this.velocity.z; // positive down
      const bankDeg = Math.abs(this.roll) * 180 / Math.PI;
      if (Math.abs(this.roll) > 0.34) {
        this.crash('Wingtip strike on touchdown');
        return;
      }
      if (sink > 4.6) {
        this.crash('Sink rate too high on touchdown');
        return;
      }
      // Touchdown.
      this.touchdownFpm = sink * 196.85;
      this.touchdowns++;
      this.position.z = 0;
      this.velocity.z = 0;
      this.onGround = true;
      this.roll = 0;
      this.rollRate = 0;
      this.pitch = 0;
      this.pitchRate = 0;
      this.yawRate = 0;
      this.groundSpeed = Math.hypot(this.velocity.x, this.velocity.y);
      this.events.push({
        type: 'touchdown',
        fpm: Math.round(this.touchdownFpm),
        bankDeg: Math.round(bankDeg),
        runway: this.world.onRunway(x, y),
      });
      return;
    }

    // Buildings.  A 1.6 m fuselage allowance keeps taxi strikes believable.
    if (z < 520) {
      const b = this.world.buildingAt(x, y, z + 1.6);
      if (b) {
        this.crash(`Collision — ${b.name || 'Chicago building'}`);
      }
    }
  }

  crash(reason) {
    if (this.crashed) return;
    this.crashed = true;
    this.crashReason = reason;
    this.engineOn = false;
    this.throttle = 0;
    this.rpm = 0;
    this.events.push({ type: 'crash', reason });
  }

  // -------------------------------------------------------------------------
  // Basis vectors (x east, y north, z up)
  // -------------------------------------------------------------------------
  forwardVector() {
    return {
      x: Math.sin(this.heading) * Math.cos(this.pitch),
      y: Math.cos(this.heading) * Math.cos(this.pitch),
      z: Math.sin(this.pitch),
    };
  }

  rightVector() {
    const base = { x: Math.cos(this.heading), y: -Math.sin(this.heading), z: 0 };
    const up0 = this.upNoRollVector();
    const c = Math.cos(this.roll);
    const s = Math.sin(this.roll);
    return {
      x: base.x * c - up0.x * s,
      y: base.y * c - up0.y * s,
      z: base.z * c - up0.z * s,
    };
  }

  upNoRollVector() {
    const sp = Math.sin(this.pitch);
    return {
      x: -Math.sin(this.heading) * sp,
      y: -Math.cos(this.heading) * sp,
      z: Math.cos(this.pitch),
    };
  }

  upVector() {
    const up0 = this.upNoRollVector();
    const base = { x: Math.cos(this.heading), y: -Math.sin(this.heading), z: 0 };
    const c = Math.cos(this.roll);
    const s = Math.sin(this.roll);
    return {
      x: up0.x * c + base.x * s,
      y: up0.y * c + base.y * s,
      z: up0.z * c + base.z * s,
    };
  }

  // -------------------------------------------------------------------------
  // Telemetry for the panel / HUD
  // -------------------------------------------------------------------------
  telemetry() {
    const ias = this.onGround && this.airspeed < 0.5 ? 0 : this.airspeed / KNOT;
    const altFt = this.world.runway.elevationFt + this.position.z / FT;
    const aglFt = this.position.z / FT;
    const vsFpm = this.onGround ? 0 : this.velocity.z * 60 / FT;
    const hdg = ((this.heading * 180 / Math.PI) % 360 + 360) % 360;
    return {
      ias: clamp(ias, 0, 999),
      altFt,
      aglFt: Math.max(0, aglFt),
      vsFpm,
      hdg,
      pitchDeg: this.pitch * 180 / Math.PI,
      rollDeg: this.roll * 180 / Math.PI,
      aoaDeg: this.alpha * 180 / Math.PI,
      slipDeg: this.beta * 180 / Math.PI,
      throttle: this.throttle,
      rpm: this.rpm,
      fuelGal: this.fuelGal,
      flaps: this.flaps,
      trim: this.trim,
      onGround: this.onGround,
      parkingBrake: this.parkingBrake,
      brake: this.brake,
      stall: this.stall,
      stallWarning: this.stallWarning,
      airspeedMs: this.airspeed,
      groundSpeedKt: Math.hypot(this.velocity.x, this.velocity.y) / KNOT,
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
      time: this.time,
      distanceNm: this.distance / 1852,
      maxAltFt: this.maxAltFt,
      touchdowns: this.touchdowns,
      crashed: this.crashed,
      crashReason: this.crashReason,
      touchdownFpm: this.touchdownFpm,
    };
  }
}
