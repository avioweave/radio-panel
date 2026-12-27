// picture.js - a simple 2D picture of the radio panel (not to scale) that mirrors what the library reports and
// what the panel was last sent: both selectors, the ACT/STBY buttons while held, and all four 5-digit windows.
// hitTest() turns a click on the picture into a control, so the demo can drive panels with the mouse.
//
// Layout, from public product photos and the printed user manual: two identical rows. Each row, left to right:
//   - a small black mode selector knob, its seven labels in an arc on its LEFT side: COM1 at the top, then COM2,
//     NAV1, NAV2, ADF, DME, and XPDR at the bottom;
//   - the ACTIVE window and the STANDBY window, side by side (the words ACTIVE and STANDBY are printed once, in the
//     strip between the two rows);
//   - a silver concentric tuning knob: a big outer ring around a small inner knob;
//   - a white square ACT/STBY push button with a double arrow (the manual also labels it "XPDR DIGIT").
export const PICTURE_W = 930, PICTURE_H = 330;

const ROW_Y = { top: 82, bottom: 248 };                // vertical middle of each row
const RED = '#ff4a2f', RED_OFF = '#200d0b';          // lit / unlit segment (unlit kept faint, like real LEDs)
const SELECTOR = { x: 104, r: 20, labelR: 56 };
// Label angles in degrees (screen coordinates: 0 = right, 90 = down, 270 = straight up), an arc on the left side.
const MODE_ANGLES = { COM1: 298, COM2: 256, NAV1: 222, NAV2: 188, ADF: 154, DME: 120, XPDR: 82 };
const ACTIVE = { x: 178, w: 240, h: 76 };
const STANDBY = { x: 436, w: 240, h: 76 };
const KNOB = { x: 784, outer: 50, inner: 27 };
const SWAP = { x: 854, w: 62, h: 58 };
// The guide that shows which window the knob changes: the standby window gets a colored outline, a line runs from it
// to an arc beside the knob, and the arc has + at the clockwise (upper) end and - at the lower end.
const TUNE = { r: 64, from: 145, to: 215, color: '#4cc9f0' };

const at = (row, deg, r) => [SELECTOR.x + Math.cos(deg * Math.PI / 180) * r, ROW_Y[row] + Math.sin(deg * Math.PI / 180) * r];
const box = (b, row) => ({ x: b.x, y: ROW_Y[row] - b.h / 2, w: b.w, h: b.h });
const inBox = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/**
 * Draw the panel.
 * view: { state: { top: { mode, swap }, bottom: { mode, swap } },
 *         shown: { topActive, topStandby, bottomActive, bottomStandby } | null,
 *         raw: the 22 bytes sent from the display lab, or null (then each digit's byte is printed under it),
 *         steps: { top, bottom }, each { outer, inner } words for what one knob click does, or null when the knob
 *                does nothing in that position (see knobSteps in radios.js) }
 */
export function drawPicture(ctx, view) {
  const st = view.state || { top: {}, bottom: {} };
  const shown = view.shown || {};
  ctx.save();
  ctx.fillStyle = '#16191d'; roundRect(ctx, 0, 0, PICTURE_W, PICTURE_H, 18); ctx.fill();
  ctx.strokeStyle = '#3a4048'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // ACTIVE and STANDBY are printed once, in the strip between the rows
  const mid = (ROW_Y.top + ROW_Y.bottom) / 2;
  ctx.fillStyle = '#c9d1d9'; ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('ACTIVE', ACTIVE.x + ACTIVE.w / 2, mid); ctx.fillText('STANDBY', STANDBY.x + STANDBY.w / 2, mid);

  for (const row of ['top', 'bottom']) {
    const y0 = ROW_Y[row], mode = st[row]?.mode;
    // mode selector: seven labels on the left, the pointer aims at the reported position
    for (const [m, deg] of Object.entries(MODE_ANGLES)) {
      const [x, y] = at(row, deg, SELECTOR.labelR);
      ctx.fillStyle = mode === m ? '#ffd166' : '#8b949e';
      ctx.font = `${mode === m ? 700 : 500} 11px system-ui, sans-serif`;
      ctx.fillText(m, x, y);
    }
    disc(ctx, SELECTOR.x, y0, SELECTOR.r, '#0b0c0e');
    ctx.strokeStyle = '#3a4048'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(SELECTOR.x, y0, SELECTOR.r, 0, Math.PI * 2); ctx.stroke();
    if (mode) {
      const [px, py] = at(row, MODE_ANGLES[mode], SELECTOR.r - 3);
      ctx.strokeStyle = '#f0f0f0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(SELECTOR.x, y0); ctx.lineTo(px, py); ctx.stroke();
    } else { ctx.fillStyle = '#8b949e'; ctx.font = '12px system-ui'; ctx.fillText('?', SELECTOR.x, y0); }

    // the two windows
    windowBox(ctx, box(ACTIVE, row), shown[row + 'Active'] ?? '', view.raw?.slice(row === 'top' ? 0 : 10, row === 'top' ? 5 : 15));
    windowBox(ctx, box(STANDBY, row), shown[row + 'Standby'] ?? '', view.raw?.slice(row === 'top' ? 5 : 15, row === 'top' ? 10 : 20));

    // silver concentric tuning knob: outer ring (big steps) around the inner knob (small steps); left half = turn left
    disc(ctx, KNOB.x, y0, KNOB.outer, '#8a9098');
    disc(ctx, KNOB.x, y0, KNOB.outer - 6, '#a9afb6');
    disc(ctx, KNOB.x, y0, KNOB.inner, '#e4e6e9');
    ctx.fillStyle = '#1b1f24'; ctx.font = '700 15px system-ui';
    ctx.fillText('↺', KNOB.x - 38, y0); ctx.fillText('↻', KNOB.x + 38, y0);
    ctx.font = '700 13px system-ui'; ctx.fillText('↺', KNOB.x - 13, y0); ctx.fillText('↻', KNOB.x + 13, y0);
    if (mode && !view.raw) tuningGuide(ctx, row, view.steps?.[row] ?? null);

    // ACT/STBY: a white square button (darker while held)
    const b = box(SWAP, row);
    ctx.fillStyle = '#c9d1d9'; ctx.font = '700 10px system-ui'; ctx.fillText('ACT/STBY', b.x + b.w / 2, b.y - 9);
    ctx.fillStyle = st[row]?.swap ? '#a3a8ae' : '#f2f2f2'; roundRect(ctx, b.x, b.y, b.w, b.h, 5); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = '700 22px system-ui'; ctx.fillText('⟷', b.x + b.w / 2, b.y + 22);
    ctx.font = '700 8px system-ui'; ctx.fillText('XPDR', b.x + b.w / 2, b.y + 40); ctx.fillText('DIGIT', b.x + b.w / 2, b.y + 49);
  }
  ctx.restore();
}

// Which window the knob changes and what a click does. Skipped in the display lab (raw bytes, no radios) and
// before the selector position is known.
function tuningGuide(ctx, row, steps) {
  const y0 = ROW_Y[row], rad = (d) => d * Math.PI / 180;
  const below = row === 'top';                                     // words go in the strip between the rows
  const ty = below ? y0 + KNOB.outer + 13 : y0 - KNOB.outer - 13;
  ctx.font = '600 10px system-ui, sans-serif';
  if (!steps) { ctx.fillStyle = '#8b949e'; ctx.fillText('read only: the knob does nothing here', KNOB.x - 20, ty); return; }
  const b = box(STANDBY, row);
  ctx.strokeStyle = TUNE.color; ctx.lineWidth = 2;
  roundRect(ctx, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 8); ctx.stroke();                     // the window it changes
  ctx.beginPath(); ctx.moveTo(b.x + b.w + 4, y0); ctx.lineTo(KNOB.x - TUNE.r, y0); ctx.stroke();   // line to the knob
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(KNOB.x, y0, TUNE.r, rad(TUNE.from), rad(TUNE.to)); ctx.stroke();
  const end = (deg, r) => [KNOB.x + Math.cos(rad(deg)) * r, y0 + Math.sin(rad(deg)) * r];
  ctx.fillStyle = TUNE.color; ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('+', ...end(TUNE.to + 9, TUNE.r));                  // clockwise end, above
  ctx.fillText('−', ...end(TUNE.from - 9, TUNE.r));                // other end, below
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText(`outer ${steps.outer} · inner ${steps.inner}`, KNOB.x - 20, ty);
}

// Shapes the demo needs for dragging.
export const GEOMETRY = { selector: SELECTOR, knob: KNOB, rowY: ROW_Y };

/** The selector position nearest to the angle of a point around that row's selector. */
export function nearestMode(row, x, y) {
  const deg = (Math.atan2(y - ROW_Y[row], x - SELECTOR.x) * 180 / Math.PI + 360) % 360;
  let best = null, bestD = Infinity;
  for (const [mode, d] of Object.entries(MODE_ANGLES)) {
    const diff = Math.abs(((deg - d + 540) % 360) - 180);
    if (diff < bestD) { bestD = diff; best = mode; }
  }
  return best;
}

/** What a click at picture coordinates (x, y) would operate, or null. */
export function hitTest(x, y) {
  for (const row of ['top', 'bottom']) {
    for (const [mode, deg] of Object.entries(MODE_ANGLES)) {
      const [lx, ly] = at(row, deg, SELECTOR.labelR);
      if (Math.hypot(x - lx, y - ly) < 15) return { kind: 'mode', row, mode };
    }
    if (Math.hypot(x - SELECTOR.x, y - ROW_Y[row]) <= SELECTOR.r + 6) return { kind: 'selector', row };
    if (inBox(box(SWAP, row), x, y)) return { kind: 'swap', row };
    const d = Math.hypot(x - KNOB.x, y - ROW_Y[row]);
    if (d <= KNOB.outer) return { kind: 'knob', row, ring: d <= KNOB.inner ? 'inner' : 'outer', delta: x < KNOB.x ? -1 : 1 };
  }
  return null;
}

// Where each control's middle is, for tests that click the picture.
//   controlPoint('mode', 'top', 'NAV1'), controlPoint('swap', 'bottom'), controlPoint('knob', 'top', 'outer+')
export function controlPoint(kind, row, name) {
  const y0 = ROW_Y[row];
  if (kind === 'mode') return at(row, MODE_ANGLES[name], SELECTOR.labelR);
  if (kind === 'selector') return [SELECTOR.x, y0];
  if (kind === 'tune') return [KNOB.x - TUNE.r, y0];               // middle of the tuning guide's arc
  if (kind === 'swap') { const b = box(SWAP, row); return [b.x + b.w / 2, b.y + b.h / 2]; }
  if (kind === 'knob') {
    const r = name.startsWith('outer') ? (KNOB.outer + KNOB.inner) / 2 : KNOB.inner / 2;
    return [KNOB.x + (name.endsWith('-') ? -r : r), y0];
  }
  return null;
}

/** Where digit `i` (0-4) of a window sits, for tests that read pixels: { x, y, w, h, dot: [x, y] }. */
export function digitBox(row, which, i) {
  const b = box(which === 'standby' ? STANDBY : ACTIVE, row);
  const x = b.x + 18 + i * 44, y = b.y + 10;
  return { x, y, w: 28, h: 52, dot: [x + 34, y + 49] };
}

// ---------------------------------------------------------------- drawing helpers
// Segments a-g of a 7-segment digit, the usual way: a top, b top right, c bottom right, d bottom, e bottom left,
// f top left, g middle.
const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };

function windowBox(ctx, b, text, raw) {
  ctx.strokeStyle = '#59616b'; ctx.lineWidth = 1.5; roundRect(ctx, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 8); ctx.stroke();
  ctx.fillStyle = '#050505'; roundRect(ctx, b.x, b.y, b.w, b.h, 6); ctx.fill();
  // split "118.02" into five cells, each with its own decimal point
  const cells = [];
  for (const c of text) { if (c === '.' && cells.length) cells[cells.length - 1].dot = true; else cells.push({ ch: c, dot: false }); }
  while (cells.length < 5) cells.unshift({ ch: ' ', dot: false });
  cells.slice(-5).forEach((cell, i) => {
    const x = b.x + 18 + i * 44;
    digit(ctx, cell, x, b.y + 10);
    // display lab: the byte sent to this digit, in hex, under it
    if (raw) { ctx.fillStyle = '#ffd166'; ctx.font = '600 10px ui-monospace, monospace'; ctx.fillText(raw[i].toString(16).padStart(2, '0'), x + 14, b.y + b.h - 6); }
  });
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
