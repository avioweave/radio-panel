// picture.js - a simple 2D picture of the radio panel (not to scale) that mirrors what the library reports and
// what the panel was last sent: both selectors, the ACT/STBY buttons while held, and all four 5-digit windows.
// hitTest() turns a click on the picture into a control, so the demo can drive pretend panels with the mouse.
//
// Each of the two rows, left to right: mode selector, ACTIVE window, ACT/STBY button, STANDBY window, and the
// concentric tuning knob (a big outer ring around a small inner knob).
export const PICTURE_W = 900, PICTURE_H = 330;

const MODES = ['COM1', 'COM2', 'NAV1', 'NAV2', 'ADF', 'DME', 'XPDR'];
const ROW_Y = { top: 15, bottom: 170 };              // top edge of each row
const RED = '#ff4a2f', RED_OFF = '#200d0b';      // lit / unlit segment (unlit kept faint, like real LEDs)
const SELECTOR = { x: 90, dy: 75, r: 26, labelR: 56 };
// Label angles in degrees (screen coordinates, 270 = straight up): clockwise from lower left.
const MODE_ANGLES = { COM1: 135, COM2: 180, NAV1: 225, NAV2: 270, ADF: 315, DME: 0, XPDR: 45 };
const ACTIVE = { x: 185, dy: 38, w: 232, h: 76 };
const SWAP = { x: 430, dy: 53, w: 52, h: 44 };
const STANDBY = { x: 495, dy: 38, w: 232, h: 76 };
const KNOB = { x: 820, dy: 75, outer: 56, inner: 30 };

const at = (row, deg, r) => [SELECTOR.x + Math.cos(deg * Math.PI / 180) * r, ROW_Y[row] + SELECTOR.dy + Math.sin(deg * Math.PI / 180) * r];
const box = (b, row) => ({ x: b.x, y: ROW_Y[row] + b.dy, w: b.w, h: b.h });
const inBox = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/**
 * Draw the panel.
 * view: { state: panel.state ({ top: { mode, swap }, bottom: { mode, swap } }),
 *         shown: { topActive, topStandby, bottomActive, bottomStandby } | null }
 */
export function drawPicture(ctx, view) {
  const st = view.state || { top: {}, bottom: {} };
  const shown = view.shown || {};
  ctx.save();
  ctx.fillStyle = '#16191d'; roundRect(ctx, 0, 0, PICTURE_W, PICTURE_H, 18); ctx.fill();
  ctx.strokeStyle = '#3a4048'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#2b3036'; ctx.beginPath(); ctx.moveTo(20, 165); ctx.lineTo(PICTURE_W - 20, 165); ctx.stroke();

  for (const row of ['top', 'bottom']) {
    const y0 = ROW_Y[row], mode = st[row]?.mode;
    // mode selector: seven labels around the knob, the pointer aims at the reported position
    for (const [m, deg] of Object.entries(MODE_ANGLES)) {
      const [x, y] = at(row, deg, SELECTOR.labelR);
      ctx.fillStyle = mode === m ? '#ffd166' : '#8b949e';
      ctx.font = `${mode === m ? 700 : 500} 12px system-ui, sans-serif`;
      ctx.fillText(m, x, y);
    }
    disc(ctx, SELECTOR.x, y0 + SELECTOR.dy, SELECTOR.r, '#2b3036');
    if (mode) {
      const [px, py] = at(row, MODE_ANGLES[mode], SELECTOR.r - 5);
      ctx.strokeStyle = '#f0f0f0'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(SELECTOR.x, y0 + SELECTOR.dy); ctx.lineTo(px, py); ctx.stroke();
    } else { ctx.fillStyle = '#8b949e'; ctx.font = '12px system-ui'; ctx.fillText('?', SELECTOR.x, y0 + SELECTOR.dy); }

    // the two windows
    windowBox(ctx, box(ACTIVE, row), 'ACTIVE', shown[row + 'Active'] ?? '');
    windowBox(ctx, box(STANDBY, row), 'STANDBY', shown[row + 'Standby'] ?? '');

    // ACT/STBY button (lighter while held)
    const b = box(SWAP, row);
    ctx.fillStyle = st[row]?.swap ? '#59616b' : '#2b3036'; roundRect(ctx, b.x, b.y, b.w, b.h, 6); ctx.fill();
    ctx.fillStyle = '#e6edf3'; ctx.font = '700 18px system-ui'; ctx.fillText('⇄', b.x + b.w / 2, b.y + b.h / 2);
    ctx.fillStyle = '#8b949e'; ctx.font = '600 10px system-ui'; ctx.fillText('ACT/STBY', b.x + b.w / 2, b.y - 9);

    // concentric tuning knob: outer ring (coarse) around the inner knob (fine); left half = turn left
    const ky = y0 + KNOB.dy;
    disc(ctx, KNOB.x, ky, KNOB.outer, '#2b3036');
    disc(ctx, KNOB.x, ky, KNOB.inner, '#454c55');
    ctx.fillStyle = '#c9d1d9'; ctx.font = '600 15px system-ui';
    ctx.fillText('↺', KNOB.x - 43, ky); ctx.fillText('↻', KNOB.x + 43, ky);
    ctx.font = '600 13px system-ui'; ctx.fillText('↺', KNOB.x - 14, ky); ctx.fillText('↻', KNOB.x + 14, ky);
    ctx.fillStyle = '#8b949e'; ctx.font = '600 9px system-ui';
    ctx.fillText('OUTER', KNOB.x, ky - 44); ctx.fillText('INNER', KNOB.x, ky - 19);
  }
  ctx.restore();
}

/** What a click at picture coordinates (x, y) would operate, or null. */
export function hitTest(x, y) {
  for (const row of ['top', 'bottom']) {
    for (const [mode, deg] of Object.entries(MODE_ANGLES)) {
      const [lx, ly] = at(row, deg, SELECTOR.labelR);
      if (Math.hypot(x - lx, y - ly) < 17) return { kind: 'mode', row, mode };
    }
    if (inBox(box(SWAP, row), x, y)) return { kind: 'swap', row };
    const d = Math.hypot(x - KNOB.x, y - (ROW_Y[row] + KNOB.dy));
    if (d <= KNOB.outer) return { kind: 'knob', row, ring: d <= KNOB.inner ? 'inner' : 'outer', delta: x < KNOB.x ? -1 : 1 };
  }
  return null;
}

// Where each control's middle is, for tests that click the picture.
//   controlPoint('mode', 'top', 'NAV1'), controlPoint('swap', 'bottom'), controlPoint('knob', 'top', 'outer+')
export function controlPoint(kind, row, name) {
  const y0 = ROW_Y[row];
  if (kind === 'mode') return at(row, MODE_ANGLES[name], SELECTOR.labelR);
  if (kind === 'swap') { const b = box(SWAP, row); return [b.x + b.w / 2, b.y + b.h / 2]; }
  if (kind === 'knob') {
    const r = name.startsWith('outer') ? (KNOB.outer + KNOB.inner) / 2 : KNOB.inner / 2;
    return [KNOB.x + (name.endsWith('-') ? -r : r), y0 + KNOB.dy];
  }
  return null;
}

/** Where digit `i` (0-4) of a window sits, for tests that read pixels: { x, y, w, h, dot: [x, y] }. */
export function digitBox(row, which, i) {
  const b = box(which === 'standby' ? STANDBY : ACTIVE, row);
  const x = b.x + 16 + i * 44, y = b.y + 12;
  return { x, y, w: 28, h: 52, dot: [x + 34, y + 49] };
}

// ---------------------------------------------------------------- drawing helpers
// Segments a-g of a 7-segment digit, the usual way: a top, b top right, c bottom right, d bottom, e bottom left,
// f top left, g middle.
const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };

function windowBox(ctx, b, label, text) {
  ctx.fillStyle = '#8b949e'; ctx.font = '600 10px system-ui'; ctx.fillText(label, b.x + b.w / 2, b.y - 9);
  ctx.fillStyle = '#050505'; roundRect(ctx, b.x, b.y, b.w, b.h, 6); ctx.fill();
  // split "118.02" into five cells, each with its own decimal point
  const cells = [];
  for (const c of text) { if (c === '.' && cells.length) cells[cells.length - 1].dot = true; else cells.push({ ch: c, dot: false }); }
  while (cells.length < 5) cells.unshift({ ch: ' ', dot: false });
  cells.slice(-5).forEach((cell, i) => digit(ctx, cell, b.x + 16 + i * 44, b.y + 12));
}

function digit(ctx, { ch, dot }, x, y) {
  const on = SEGMENTS[ch] ?? '';
  const w = 28, h = 52, t = 5;
  const seg = { a: [x + t, y, w - 2 * t, t], d: [x + t, y + h - t, w - 2 * t, t], g: [x + t, y + h / 2 - t / 2, w - 2 * t, t],
    f: [x, y + t, t, h / 2 - t], b: [x + w - t, y + t, t, h / 2 - t], e: [x, y + h / 2, t, h / 2 - t], c: [x + w - t, y + h / 2, t, h / 2 - t] };
  for (const [name, [sx, sy, sw, sh]] of Object.entries(seg)) { ctx.fillStyle = on.includes(name) ? RED : RED_OFF; ctx.fillRect(sx, sy, sw, sh); }
  disc(ctx, x + w + 6, y + h - 3, 3.5, dot ? RED : RED_OFF);    // the decimal point, low and to the right
}

function disc(ctx, x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
