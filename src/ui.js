// Small canvas text / line helpers shared by the panel, HUD and menus.

export const MONO = '"Consolas", "SFMono-Regular", "DejaVu Sans Mono", "Courier New", monospace';

export function text(ctx, str, x, y, opts = {}) {
  const {
    size = 12,
    color = '#fff',
    align = 'left',
    baseline = 'alphabetic',
    weight = 400,
    spacing = 0,
    alpha = 1,
  } = opts;
  ctx.save();
  ctx.font = `${weight} ${size}px ${MONO}`;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.textBaseline = baseline;
  if (!spacing) {
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
  } else {
    const chars = [...str];
    const widths = chars.map((c) => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
    let cur = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    ctx.textAlign = 'left';
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cur, y);
      cur += widths[i] + spacing;
    }
  }
  ctx.restore();
}

export function line(ctx, x1, y1, x2, y2, color, width = 1, alpha = 1) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function rect(ctx, x, y, w, h, color, width = 1, alpha = 1) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

export function fillRect(ctx, x, y, w, h, color, alpha = 1) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export function blink(time, hz = 2) {
  return Math.sin(time * Math.PI * 2 * hz) > 0;
}

export function corners(ctx, x, y, w, h, size, color, alpha = 0.5) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x, y + size); ctx.lineTo(x, y); ctx.lineTo(x + size, y);
  ctx.moveTo(x + w - size, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + size);
  ctx.moveTo(x + w, y + h - size); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - size, y + h);
  ctx.moveTo(x + size, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - size);
  ctx.stroke();
  ctx.restore();
}

export function formatClock(minutes) {
  const total = Math.floor(minutes) % (24 * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
