// ---------------------------------------------------------------------------
// touch.js — on-screen controls for phones and tablets.
//
//   Left pad : pitch/roll stick, rudder hold buttons, view buttons
//              (HELP / SOUND / skin / time of day)
//   Right pad: vertical throttle slider + flight/system buttons
//              (MAP / PAUSE / PARK / RESET / TRIM / FLAPS / BRAKE)
//
// Enabled automatically on coarse-pointer devices (or after the first
// touch event), and can be forced for testing with ?touch=1 / ?touch=0.
// Every control is multi-touch safe (each pointer is tracked separately)
// and feeds the same Input object the keyboard uses.
// ---------------------------------------------------------------------------

import { clamp } from './world.js';

const DEADZONE = 0.14;
const EXPO = 1.35;
const SKIN_SHORT = { mono: 'MONO', green: 'GREEN', color: 'CGA' };

export function initTouch(input) {
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  const params = new URLSearchParams(location.search);
  const forced = params.get('touch');
  const coarse = window.matchMedia
    ? window.matchMedia('(pointer: coarse)').matches
    : false;
  const noHover = window.matchMedia
    ? window.matchMedia('(hover: none)').matches
    : false;

  let enabled = false;
  function setEnabled(on) {
    if (enabled === on) return;
    enabled = on;
    body.classList.toggle('touch', on);
    if (!on) releaseAll();
  }

  if (forced === '1') setEnabled(true);
  else if (forced === '0') setEnabled(false);
  else setEnabled(coarse || (navigator.maxTouchPoints > 0 && noHover));

  // Hybrid devices (or browsers that mis-report): reveal pads on first touch.
  if (forced !== '0') {
    window.addEventListener('touchstart', () => { if (!enabled) setEnabled(true); }, { passive: true });
  }

  // ------------------------------------------------------------------ stick
  const stickEl = $('stick');
  const knobEl = $('stickKnob');
  let stickPid = null;

  function stickMove(e) {
    const r = stickEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const range = r.width * 0.31;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > range) {
      dx *= range / d;
      dy *= range / d;
    }
    knobEl.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;

    // Normalise, apply dead zone, then a mild expo curve for fine control.
    let nx = dx / range;
    let ny = dy / range;
    const m = Math.hypot(nx, ny);
    if (m < DEADZONE) {
      nx = 0;
      ny = 0;
    } else {
      const k = Math.pow((Math.min(m, 1) - DEADZONE) / (1 - DEADZONE), EXPO) / m;
      nx *= k;
      ny *= k;
    }
    // Screen down (positive y) = pull back = nose up, matching ArrowDown.
    input.setStick(nx, ny);
  }

  function stickDown(e) {
    if (stickPid !== null) return;
    e.preventDefault();
    stickPid = e.pointerId;
    try { stickEl.setPointerCapture(stickPid); } catch { /* ignore */ }
    stickEl.classList.add('active');
    stickMove(e);
  }

  function stickEnd(e) {
    if (e.pointerId !== stickPid) return;
    stickPid = null;
    stickEl.classList.remove('active');
    knobEl.style.transform = 'translate(-50%, -50%)';
    input.releaseStick();
  }

  stickEl.addEventListener('pointerdown', stickDown);
  stickEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickPid) return;
    e.preventDefault();
    stickMove(e);
  });
  stickEl.addEventListener('pointerup', stickEnd);
  stickEl.addEventListener('pointercancel', stickEnd);
  stickEl.addEventListener('lostpointercapture', stickEnd);
  stickEl.addEventListener('contextmenu', (e) => e.preventDefault());
  // Mark custom-drawn controls as clickable so Chrome's touch adjustment
  // never retargets a grab near the edge to a neighbouring button.
  stickEl.addEventListener('click', () => {});

  // --------------------------------------------------------------- throttle
  const thrTrack = $('thrTrack');
  const thrPct = $('thrPct');
  let thrPid = null;

  function thrFromEvent(e) {
    const r = thrTrack.getBoundingClientRect();
    if (r.height <= 0) return;
    input.setThrottle(clamp(1 - (e.clientY - r.top) / r.height, 0, 1));
  }

  function thrDown(e) {
    if (thrPid !== null) return;
    e.preventDefault();
    thrPid = e.pointerId;
    try { thrTrack.setPointerCapture(thrPid); } catch { /* ignore */ }
    thrTrack.classList.add('active');
    thrFromEvent(e);
  }

  function thrEnd(e) {
    if (e.pointerId !== thrPid) return;
    thrPid = null;
    thrTrack.classList.remove('active');
    input.releaseThrottle();
  }

  thrTrack.addEventListener('pointerdown', thrDown);
  thrTrack.addEventListener('pointermove', (e) => {
    if (e.pointerId !== thrPid) return;
    e.preventDefault();
    thrFromEvent(e);
  });
  thrTrack.addEventListener('pointerup', thrEnd);
  thrTrack.addEventListener('pointercancel', thrEnd);
  thrTrack.addEventListener('lostpointercapture', thrEnd);
  thrTrack.addEventListener('contextmenu', (e) => e.preventDefault());
  thrTrack.addEventListener('click', () => {});

  // ---------------------------------------------------------------- buttons
  const holds = []; // [element, key, releaseFn]

  document.querySelectorAll('.tbtn').forEach((el) => {
    const hold = el.dataset.hold;
    const action = el.dataset.action;
    let pid = null;

    const press = (e) => {
      if (pid !== null) return;
      e.preventDefault();
      pid = e.pointerId;
      try { el.setPointerCapture(pid); } catch { /* ignore */ }
      el.classList.add('on');
      if (hold) input.setTouchKey(hold, true);
      else if (action) input.trigger(action);
    };

    const release = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      el.classList.remove('on');
      if (hold) input.setTouchKey(hold, false);
    };

    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    if (hold) holds.push({ el, key: hold });
  });

  function releaseAll() {
    stickPid = null;
    stickEl.classList.remove('active');
    knobEl.style.transform = 'translate(-50%, -50%)';
    thrPid = null;
    thrTrack.classList.remove('active');
    input.releaseAll();
    input.releaseThrottle();
    for (const h of holds) {
      h.el.classList.remove('on');
      input.setTouchKey(h.key, false);
    }
    // Toggle-button highlights are restored by the next sync().
  }

  window.addEventListener('blur', releaseAll);

  // ------------------------------------------------------------------- sync
  const els = {
    flaps: $('btnFlaps'),
    park: $('btnPark'),
    map: $('btnMap'),
    pause: $('btnPause'),
    help: $('btnHelp'),
    mute: $('btnMute'),
    skin: $('btnSkin'),
    tod: $('btnTod'),
  };
  const cache = {};

  function setText(key, el, val) {
    if (cache[key] === val) return;
    cache[key] = val;
    el.textContent = val;
  }

  function setOn(key, el, on) {
    const v = !!on;
    if (cache[key] === v) return;
    cache[key] = v;
    el.classList.toggle('on', v);
  }

  // Called every frame with the current simulator state. Writes to the DOM
  // only when a displayed value actually changes.
  function sync(s) {
    // Throttle slider follows input.throttleTarget, so keyboard W/S moves it too.
    const thr = clamp(s.throttle, 0, 1);
    const thrKey = thr.toFixed(3);
    if (cache.thr !== thrKey) {
      cache.thr = thrKey;
      thrTrack.style.setProperty('--thr', thrKey);
      setText('thrPct', thrPct, `${Math.round(thr * 100)}%`);
    }

    setText('flaps', els.flaps, `FLAPS ${s.flaps}°`);
    setOn('parkOn', els.park, s.parkingBrake);
    setOn('mapOn', els.map, s.map);
    setOn('pauseOn', els.pause, s.paused);
    setText('pause', els.pause, s.paused ? 'RESUME' : 'PAUSE');
    setOn('helpOn', els.help, s.help);
    setOn('muteOn', els.mute, !s.muted);
    setText('mute', els.mute, s.muted ? 'MUTED' : 'SOUND');
    setText('skin', els.skin, SKIN_SHORT[s.skin] || s.skin);
    setText('tod', els.tod, String(s.tod).toUpperCase());
  }

  return {
    sync,
    setEnabled,
    releaseAll,
    get enabled() { return enabled; },
  };
}
