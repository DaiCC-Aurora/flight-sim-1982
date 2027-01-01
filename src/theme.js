// Palettes for the three CRT skins.  The 1982 IBM PC release was monochrome;
// the green and CGA versions are optional "what if" looks.

const SKINS = {
  mono: {
    label: 'MONO 1982',
    line: '#ced6cf',
    bright: '#ffffff',
    dim: '#4a514b',
    grid: '#59615b',
    panel: '#d7ded8',
    panelDim: '#5b625c',
    accent: '#ffffff',
    warn: '#ffffff',
    ok: '#aab2ab',
    caution: '#d7ded8',
    danger: '#ffffff',
    runway: '#9aa29b',
    fill: '#0b0d0c',
    water: '#000000',
    window: '#ffffff',
    light: '#ffffff',
    glow: 'rgba(255,255,255,0.055)',
  },
  green: {
    label: 'GREEN CRT',
    line: '#3dff86',
    bright: '#d8ffe4',
    dim: '#0d5a2b',
    grid: '#1e7c3f',
    panel: '#67ffa2',
    panelDim: '#1c6536',
    accent: '#c6ff6a',
    warn: '#fbff86',
    ok: '#44ff8a',
    caution: '#c9ff5e',
    danger: '#f4ff70',
    runway: '#8affb8',
    fill: '#00160a',
    water: '#000000',
    window: '#bdfed2',
    light: '#e2fff0',
    glow: 'rgba(60,255,135,0.07)',
  },
  color: {
    label: 'CGA COLOR',
    line: '#3de0d8',
    bright: '#efffff',
    dim: '#0f4f4b',
    grid: '#166b66',
    panel: '#86f8ef',
    panelDim: '#175e5a',
    accent: '#ff71c9',
    warn: '#ff7aa9',
    ok: '#41ffb0',
    caution: '#ffd35a',
    danger: '#ff5d7a',
    runway: '#a4fff8',
    fill: '#001018',
    water: '#000000',
    window: '#ffd27a',
    light: '#fff7b0',
    glow: 'rgba(70,240,255,0.07)',
  },
};

export const SKIN_ORDER = ['mono', 'green', 'color'];
export const SKIN_LABELS = {
  mono: 'MONO 1982',
  green: 'GREEN CRT',
  color: 'CGA COLOR',
};

export function paletteFor(skin = 'mono', tod = 'day') {
  const base = { ...(SKINS[skin] || SKINS.mono) };
  base.skin = skin;
  base.tod = tod;

  if (tod === 'dusk') {
    base.bgTop = '#060208';
    base.bgBottom = skin === 'color' ? '#1a0614' : skin === 'green' ? '#021307' : '#101010';
    base.horizon = skin === 'color' ? '#ff6fb7' : skin === 'green' ? '#3f8f55' : '#969696';
    base.ambient = 0.82;
    base.haze = skin === 'color' ? '#3a0a2a' : '#1b1b1b';
  } else if (tod === 'night') {
    base.bgTop = '#000000';
    base.bgBottom = skin === 'color' ? '#000b0d' : skin === 'green' ? '#000a03' : '#040404';
    base.horizon = skin === 'color' ? '#0b3431' : skin === 'green' ? '#0a2814' : '#191919';
    base.ambient = 0.62;
    base.haze = '#000000';
  } else {
    base.bgTop = '#000000';
    base.bgBottom = skin === 'color' ? '#00100e' : skin === 'green' ? '#001006' : '#070807';
    base.horizon = skin === 'color' ? '#0f5a55' : skin === 'green' ? '#176b34' : '#3a3a3a';
    base.ambient = 1;
    base.haze = '#000000';
  }
  return base;
}

export function rgba(hex, alpha = 1) {
  if (typeof hex !== 'string' || hex[0] !== '#') return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}
