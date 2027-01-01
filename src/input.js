// ---------------------------------------------------------------------------
// input.js — keyboard controls, in the spirit of the 1982 reference card.
//
//   Arrows   elevator / ailerons  (Up = nose down, Down = pull up)
//   A / D    rudder
//   W / S    throttle
//   F        flaps cycle          B  wheel brakes (hold)
//   Space    parking brake        T / G  pitch trim
//   X        sound on/off
//   P pause  R reset  M map  H help  1/2/3 skins  N time of day
// ---------------------------------------------------------------------------

import { clamp } from './world.js';

export class Input {
  constructor() {
    this.keys = new Set();
    this.pitch = 0;
    this.roll = 0;
    this.yaw = 0;
    this.throttleTarget = 0;
    this.trimTarget = 0;
    this.actions = [];
    this.anyKeyPressed = false;

    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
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

  drainActions() {
    const a = this.actions;
    this.actions = [];
    return a;
  }

  update(dt, model) {
    const has = (k) => this.keys.has(k);
    const approach = (cur, target, rate) => {
      const d = target - cur;
      const step = rate * dt;
      return Math.abs(d) <= step ? target : cur + Math.sign(d) * step;
    };

    const pitchTarget = (has('ArrowDown') ? 1 : 0) + (has('ArrowUp') ? -1 : 0);
    const rollTarget = (has('ArrowRight') ? 1 : 0) + (has('ArrowLeft') ? -1 : 0);
    const yawTarget = (has('d') ? 1 : 0) + (has('a') ? -1 : 0);

    this.pitch = approach(this.pitch, pitchTarget, 5);
    this.roll = approach(this.roll, rollTarget, 6);
    this.yaw = approach(this.yaw, yawTarget, 6);

    if (has('w')) this.throttleTarget = clamp(this.throttleTarget + dt * 0.55, 0, 1);
    if (has('s')) this.throttleTarget = clamp(this.throttleTarget - dt * 0.55, 0, 1);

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
    this.keys.clear();
  }
}
