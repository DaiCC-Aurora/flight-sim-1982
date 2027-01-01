// ---------------------------------------------------------------------------
// input.js — keyboard controls, in the spirit of the 1982 reference card,
// plus a touch layer (on-screen stick, throttle slider and hold buttons).
//
//   Arrows   elevator / ailerons  (Up = nose down, Down = pull up)
//   A / D    rudder
//   W / S    throttle
//   F        flaps cycle          B  wheel brakes (hold)
//   Space    parking brake        T / G  pitch trim
//   X        sound on/off
//   P pause  R reset  M map  H help  1/2/3 skins  N time of day
//
// Touch controls feed the same model: setStick() overrides pitch/roll,
// setTouchKey() acts like holding a key, trigger() is a one-shot action,
// and setThrottle() drives the throttle lever directly.
// ---------------------------------------------------------------------------

import { clamp } from './world.js';

export class Input {
  constructor() {
    this.keys = new Set();
    this.touchKeys = new Set();
    this.stick = { active: false, x: 0, y: 0 };
    this.touchThrottle = null;
    this.pitch = 0;
    this.roll = 0;
    this.yaw = 0;
    this.throttleTarget = 0;
    this.trimTarget = 0;
    this.actions = [];
    this.anyKeyPressed = false;

    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.releaseAll());
  }

  onKey(e, down) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    if (down) {
      this.anyKeyPressed = true;
      if (!e.repeat) {
        const oneShot = {
          f: 'flaps', ' ': 'parkbrake', p: 'pause', r: 'reset',
          m: 'map', h: 'help', x: 'mute', '1': 'skin-mono', '2': 'skin-green', '3': 'skin-color',
          n: 'tod', Escape: 'help-close',
        }[k];
        if (oneShot) this.actions.push(oneShot);
      }
      this.keys.add(k);
    } else {
      this.keys.delete(k);
    }
  }

  // --- touch layer --------------------------------------------------------

  setTouchKey(k, down) {
    if (down) {
      this.anyKeyPressed = true;
      this.touchKeys.add(k);
    } else {
      this.touchKeys.delete(k);
    }
  }

  trigger(action) {
    this.anyKeyPressed = true;
    this.actions.push(action);
  }

  setStick(x, y) {
    this.anyKeyPressed = true;
    this.stick.active = true;
    this.stick.x = clamp(x, -1, 1);
    this.stick.y = clamp(y, -1, 1);
  }

  releaseStick() {
    this.stick.active = false;
    this.stick.x = 0;
    this.stick.y = 0;
  }

  setThrottle(v) {
    this.anyKeyPressed = true;
    this.touchThrottle = clamp(v, 0, 1);
    this.throttleTarget = this.touchThrottle;
  }

  releaseThrottle() {
    this.touchThrottle = null;
  }

  releaseAll() {
    this.keys.clear();
    this.touchKeys.clear();
    this.stick.active = false;
    this.stick.x = 0;
    this.stick.y = 0;
  }

  // --- actions / continuous state -----------------------------------------

  drainActions() {
    const a = this.actions;
    this.actions = [];
    return a;
  }

  update(dt, model) {
    const has = (k) => this.keys.has(k) || this.touchKeys.has(k);
    const approach = (cur, target, rate) => {
      const d = target - cur;
      const step = rate * dt;
      return Math.abs(d) <= step ? target : cur + Math.sign(d) * step;
    };

    let pitchTarget = (has('ArrowDown') ? 1 : 0) + (has('ArrowUp') ? -1 : 0);
    let rollTarget = (has('ArrowRight') ? 1 : 0) + (has('ArrowLeft') ? -1 : 0);
    if (this.stick.active) {
      // Stick deflected: analog axis replaces the keyboard targets.
      pitchTarget = this.stick.y;
      rollTarget = this.stick.x;
    }
    const yawTarget = (has('d') ? 1 : 0) + (has('a') ? -1 : 0);

    this.pitch = approach(this.pitch, pitchTarget, 5);
    this.roll = approach(this.roll, rollTarget, 6);
    this.yaw = approach(this.yaw, yawTarget, 6);

    if (this.touchThrottle != null) {
      this.throttleTarget = this.touchThrottle;
    } else {
      if (has('w')) this.throttleTarget = clamp(this.throttleTarget + dt * 0.55, 0, 1);
      if (has('s')) this.throttleTarget = clamp(this.throttleTarget - dt * 0.55, 0, 1);
    }

    if (has('t')) this.trimTarget = clamp(this.trimTarget + dt * 0.07, -0.18, 0.18);
    if (has('g')) this.trimTarget = clamp(this.trimTarget - dt * 0.07, -0.18, 0.18);
    model.trim = this.trimTarget;

    return {
      pitch: this.pitch,
      roll: this.roll,
      yaw: this.yaw,
      throttle: this.throttleTarget,
      brake: has('b') ? 1 : 0,
    };
  }

  reset(model) {
    this.pitch = 0;
    this.roll = 0;
    this.yaw = 0;
    this.throttleTarget = 0;
    this.trimTarget = 0;
    this.touchThrottle = null;
    this.keys.clear();
    this.touchKeys.clear();
    this.stick.active = false;
    this.stick.x = 0;
    this.stick.y = 0;
  }
}
