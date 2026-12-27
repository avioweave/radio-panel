// Unit tests: the library against pretend panels (no hardware, no browser).   node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RadioPanels, RadioPanel, createMockRadioPanels, INPUTS, MODES, REPORT_BYTES,
  decodeInput, encodeWindow, decodeWindow, buildReport, decodeReport, toHex,
} from '../src/index.js';
import { createRadioStack, turnKnob, swap, step, displayFor, knobSteps } from '../demo/radios.js';

const tick = () => new Promise((r) => setTimeout(r, 5));
const events = (target, type) => { const list = []; target.addEventListener(type, (e) => list.push(e.detail)); return list; };
async function setup(n = 1, opts = {}) {
  const bus = createMockRadioPanels(n, opts);
  const panels = new RadioPanels({ hid: bus.hid, ...opts });
  return { bus, panels };
}

test('input bit table matches the sources (fpanels, saitek-plugin-xplane, SaitekBridge)', () => {
  // the 14 selector bits run COM1..XPDR for the top row, then COM1..XPDR for the bottom row, from byte 0 bit 0
  const order = [...MODES.map((m) => 'TOP_' + m), ...MODES.map((m) => 'BOTTOM_' + m), 'TOP_SWAP', 'BOTTOM_SWAP'];
  order.forEach((name, i) => assert.deepEqual(INPUTS[name], [i >> 3, 1 << (i & 7)], name));
  assert.deepEqual(INPUTS.TOP_INNER_CW, [2, 0x01]); assert.deepEqual(INPUTS.TOP_OUTER_CCW, [2, 0x08]);
  assert.deepEqual(INPUTS.BOTTOM_INNER_CW, [2, 0x10]); assert.deepEqual(INPUTS.BOTTOM_OUTER_CCW, [2, 0x80]);
  const d = decodeInput([0x04, 0x48, 0x14]);    // top NAV1, bottom ADF, top swap held, top outer cw, bottom inner cw
  assert.equal(d.top.mode, 'NAV1'); assert.equal(d.bottom.mode, 'ADF');
  assert.equal(d.top.swap, true); assert.equal(d.bottom.swap, false);
  assert.equal(d.top.outerCW, true); assert.equal(d.bottom.innerCW, true); assert.equal(d.top.innerCW, false);
  assert.equal(decodeInput([0x03, 0, 0]).top.mode, null, 'two bits = between positions');
});

test('encodeWindow: digits, decimal point, blanks, dash, errors', () => {
  assert.equal(toHex(encodeWindow('118.25')), '01 01 d8 02 05');   // SaitekBridge's own example
  assert.equal(toHex(encodeWindow('118.02')), '01 01 d8 00 02');
  assert.equal(toHex(encodeWindow('362')), '0f 0f 03 06 02');
  assert.equal(toHex(encodeWindow('')), '0f 0f 0f 0f 0f');
  assert.equal(toHex(encodeWindow(null)), '0f 0f 0f 0f 0f');
  assert.equal(toHex(encodeWindow('1 2')), '0f 0f 01 0f 02');
  assert.equal(toHex(encodeWindow('8.8.8.8.8.')), 'd8 d8 d8 d8 d8');
  assert.equal(toHex(encodeWindow('-12')), '0f 0f e0 01 02');
  assert.equal(toHex(encodeWindow(12.4)), '0f 0f 01 d2 04');
  assert.throws(() => encodeWindow('118.025'), /does not fit/);
  assert.throws(() => encodeWindow('.5'), /decimal point must follow a digit/);
  assert.throws(() => encodeWindow('1..2'), /decimal point/);
  assert.throws(() => encodeWindow('12A'), /can't show "A"/);
  for (const t of ['118.02', '  362', ' 1200', '12.4', '-----', '8.8.8.8.8.']) assert.equal(decodeWindow(encodeWindow(t)).trim(), t.trim());
  assert.equal(decodeWindow([0xff, 0x0a, 0x0f, 0xd3, 0x07]), '   3.7', 'any non-digit blanks (0xFF in saitek-plugin-xplane)');
  assert.equal(decodeWindow([0x13, 0xd3, 0xe0, 0xff, 0x0f]), '33.-  ', 'seen on a real panel: 13 D3 E0 FF -> "33.-" and a blank');
});

test('buildReport: 22 bytes, windows in the order top active, top standby, bottom active, bottom standby', () => {
  const r = buildReport({ topActive: '118.00', topStandby: '121.50', bottomActive: '110.50', bottomStandby: '' });
  assert.equal(r.length, REPORT_BYTES);
  assert.equal(toHex(r), '01 01 d8 00 00 01 02 d1 05 00 01 01 d0 05 00 0f 0f 0f 0f 0f 00 00');
  assert.deepEqual(decodeReport(r), { topActive: '118.00', topStandby: '121.50', bottomActive: '110.50', bottomStandby: '     ' });
});

test('panel: modes, swap buttons and knob rings become events', async () => {
  const { bus, panels } = await setup(1, { noReadBack: true });   // a panel that can't say where its selectors are
  const p = await panels.connect();
  const mode = events(p, 'mode'), knob = events(p, 'knob'), sw = events(p, 'swap');
  assert.deepEqual(p.modes, { top: null, bottom: null }, 'unknown until the panel reports');
  const m = bus.panels[0];
  m.setMode('top', 'COM2'); m.setMode('bottom', 'XPDR');
  m.turn('top', 'outer', 2); m.turn('top', 'inner', -1); m.turn('bottom', 'inner', 3); m.turn('bottom', 'outer', -2);
  m.swap('bottom');
  assert.deepEqual(p.modes, { top: 'COM2', bottom: 'XPDR' });
  // the first report already carries both selector positions, so both rows are known after one touch
  assert.deepEqual(mode.map((e) => `${e.row}:${e.mode}`), ['top:COM2', 'bottom:NAV1', 'bottom:XPDR']);
  const sum = (row, ring) => knob.filter((e) => e.row === row && e.ring === ring).reduce((s, e) => s + e.delta, 0);
  assert.equal(sum('top', 'outer'), 2); assert.equal(sum('top', 'inner'), -1);
  assert.equal(sum('bottom', 'inner'), 3); assert.equal(sum('bottom', 'outer'), -2);
  assert.equal(knob.length, 8, 'one event per click');
  assert.deepEqual(sw.map((e) => `${e.row}:${e.pressed}`), ['bottom:true', 'bottom:false']);
});

test('knob clicks count the same if the panel sends ONE report per click (saitek-plugin-xplane wording)', async () => {
  const { bus, panels } = await setup(1, { singleReportKnobs: true });
  const p = await panels.connect();
  const knob = events(p, 'knob'), sw = events(p, 'swap');
  const m = bus.panels[0];
  m.turn('top', 'inner', 3);                    // three identical reports, bit never cleared
  m.swap('top');                                // the stale knob bit rides along: must NOT count as a click
  m.turn('top', 'inner', -2); m.turn('bottom', 'outer', 1);
  assert.deepEqual(knob.map((e) => `${e.row}:${e.ring}:${e.delta}`),
    ['top:inner:1', 'top:inner:1', 'top:inner:1', 'top:inner:-1', 'top:inner:-1', 'bottom:outer:1']);
  assert.equal(sw.length, 2);
});

test('reverseKnobs flips every ring', async () => {
  const { bus, panels } = await setup(1, { reverseKnobs: true });
  const p = await panels.connect();
  const knob = events(p, 'knob');
  bus.panels[0].turn('top', 'outer', 1);
  assert.equal(knob[0].delta, -1);
});

test('display: setRow / setWindows reach the panel, coalesce, skip repeats, reject bad text early', async () => {
  const { bus, panels } = await setup(1, { writeMs: 3 });
  const p = await panels.connect();
  await p.settled();
  const m = bus.panels[0];
  assert.deepEqual(m.shown, { topActive: '     ', topStandby: '     ', bottomActive: '     ', bottomStandby: '     ' }, 'blank on open');
  const before = m.reports.length;
  for (let i = 0; i < 20; i++) p.setRow('top', `1${String(i).padStart(2, '0')}.00`, '121.50');
  await tick(); await p.settled();
  assert.ok(m.reports.length - before <= 3, `newest wins, not 20 writes (${m.reports.length - before})`);
  assert.equal(m.shown.topActive, '119.00'); assert.equal(m.shown.topStandby, '121.50');
  const n = m.reports.length;
  p.setRow('top', '119.00', '121.50'); await p.settled();
  assert.equal(m.reports.length, n, 'identical report not sent again');
  p.setWindows({ bottomActive: '362', bottomStandby: '1250' }); await p.settled();
  assert.deepEqual(m.shown, { topActive: '119.00', topStandby: '121.50', bottomActive: '  362', bottomStandby: ' 1250' });
  assert.equal(m.reports.at(-1).bytes.length, 22); assert.equal(m.reports.at(-1).reportId, 0);
  assert.throws(() => p.setRow('top', '118.025'), /does not fit/);
  assert.throws(() => p.setRow('middle', '1'), /row must be/);
  assert.equal(m.shown.topActive, '119.00', 'a bad value changes nothing');
  p.clear(); await p.settled();
  assert.equal(m.shown.topActive, '     ');
  assert.deepEqual(p.shown, m.shown, 'panel.shown mirrors what the panel got');
});

test('feature report length follows the HID descriptor, 22 without one', async () => {
  const { bus, panels } = await setup(1, { noDescriptor: true });
  const p = await panels.connect(); await p.settled();
  assert.equal(p.featureBytes, 22);
  assert.equal(bus.panels[0].reports[0].bytes.length, 22);
});

test('identify shows the number everywhere, keeps app updates aside, then restores them', async () => {
  const { bus, panels } = await setup(2);
  await panels.connect(); const p2 = await panels.connect();
  p2.setRow('top', '118.00', '121.50'); await p2.settled();
  p2.identify(30); await p2.settled();
  assert.deepEqual(bus.panels[1].shown, { topActive: '22222', topStandby: '22222', bottomActive: '22222', bottomStandby: '22222' });
  p2.setRow('bottom', '110.50'); await p2.settled();
  assert.equal(bus.panels[1].shown.bottomActive, '22222', 'still identifying');
  await new Promise((r) => setTimeout(r, 50)); await p2.settled();
  assert.deepEqual(bus.panels[1].shown, { topActive: '118.00', topStandby: '121.50', bottomActive: '110.50', bottomStandby: '     ' });
});

test('several panels: numbering, already-connected error, unplug, reconnect, forget', async () => {
  const { bus, panels } = await setup(3);
  const a = await panels.connect(), b = await panels.connect();
  assert.deepEqual([a.id, b.id], ['panel 1', 'panel 2']);
  bus.pickNext(0);
  await assert.rejects(panels.connect(), /already connected/);
  bus.panels[0].unplug(); await tick();
  assert.deepEqual(panels.panels.map((p) => p.id), ['panel 2']);
  bus.panels[0].plugIn(); await tick();
  assert.deepEqual(panels.panels.map((p) => p.id).sort(), ['panel 1', 'panel 2'], 'replugged panel reopens with the free number');
  await panels.forget(panels.panels.find((p) => p.number === 2));
  assert.equal((await bus.hid.getDevices()).length, 1);
  await panels.forgetAll();
  assert.equal(panels.panels.length, 0); assert.equal((await bus.hid.getDevices()).length, 0);
});

test('reconnect reopens allowed panels without a chooser; open failure is a plain error', async () => {
  const bus = createMockRadioPanels(2);
  const first = new RadioPanels({ hid: bus.hid });
  await first.connect(); await first.connect();
  for (const p of [...first.panels]) await p.close();
  const second = new RadioPanels({ hid: bus.hid });
  assert.equal((await second.reconnect()).length, 2);
  const bad = createMockRadioPanels(1, { failOpen: true });
  await assert.rejects(new RadioPanels({ hid: bad.hid }).connect(), /Could not open the panel/);
});

test('demo radio stack: realistic stepping and wrapping', () => {
  const r = createRadioStack();
  r.COM1.standby = 136975;
  turnKnob(r, 'COM1', 'inner', 1); assert.equal(r.COM1.standby, 136000, 'inner wraps .975 -> .000 without carrying');
  turnKnob(r, 'COM1', 'outer', 1); assert.equal(r.COM1.standby, 118000, 'outer wraps 136 -> 118 MHz');
  turnKnob(r, 'COM1', 'inner', -1); assert.equal(r.COM1.standby, 118975);
  assert.deepEqual(displayFor(r, 'COM1'), ['122.80', '118.97']);
  r.NAV1.standby = 108000;
  turnKnob(r, 'NAV1', 'inner', -1); assert.equal(r.NAV1.standby, 108950, 'NAV inner: 50 kHz channels');
  turnKnob(r, 'NAV1', 'outer', -1); assert.equal(r.NAV1.standby, 117950, 'outer wraps 108 -> 117 MHz');
  swap(r, 'NAV1'); assert.deepEqual(displayFor(r, 'NAV1'), ['117.95', '110.50']);
  turnKnob(r, 'ADF', 'outer', 10); turnKnob(r, 'ADF', 'outer', 1); assert.equal(r.ADF.standby, 1750, 'ADF stops at 1750 kHz');
  turnKnob(r, 'ADF', 'inner', -1); assert.equal(r.ADF.standby, 1749);
  r.XPDR.standby = 0o7777;
  turnKnob(r, 'XPDR', 'inner', 1); assert.equal(r.XPDR.standby.toString(8), '7700', 'squawk digits only 0-7');
  turnKnob(r, 'XPDR', 'outer', -0o12); assert.equal(r.XPDR.standby.toString(8).padStart(4, '0'), '6500');
  swap(r, 'XPDR'); assert.deepEqual(displayFor(r, 'XPDR'), ['6500', '1200']);
  step(r, 3600 / 120); assert.equal(displayFor(r, 'DME')[0], '23.0', 'one nautical mile closer at 120 kt');
  swap(r, 'DME'); turnKnob(r, 'DME', 'inner', 1); assert.equal(displayFor(r, 'DME')[1], '120', 'DME cannot be tuned');
  for (const m of MODES) for (const t of displayFor(r, m)) encodeWindow(t);   // every window fits the panel
  assert.deepEqual(displayFor(r, null), ['', '']);
});

test('open: reads both selectors without a touch; ignores answers that look wrong; falls back to null', async () => {
  const bus = createMockRadioPanels(1);
  bus.panels[0].setMode('top', 'ADF'); bus.panels[0].setMode('bottom', 'XPDR');   // moved while unplugged
  const p = await new RadioPanels({ hid: bus.hid }).connect();
  assert.deepEqual(p.modes, { top: 'ADF', bottom: 'XPDR' });
  // stale knob bits in the answer must not count as clicks
  const knobs = [];
  const bus2 = createMockRadioPanels(1, { readBack: [0x01, 0x02, 0xff] });
  const p2 = new RadioPanel(bus2.panels[0].hidDevice);              // listen before open() so no event is missed
  p2.addEventListener('knob', (e) => knobs.push(e.detail));
  await p2.open();
  assert.deepEqual(p2.modes, { top: 'COM1', bottom: 'NAV1' }); assert.equal(knobs.length, 0);
  for (const readBack of [[0x03, 0x02, 0], [0x01, 0x00, 0], [0x01]]) {   // two top bits / no bottom bit / too short
    const b = createMockRadioPanels(1, { readBack });
    assert.deepEqual((await new RadioPanels({ hid: b.hid }).connect()).modes, { top: null, bottom: null }, toHex(readBack));
  }
  const none = createMockRadioPanels(1, { noReadBack: true });
  assert.deepEqual((await new RadioPanels({ hid: none.hid }).connect()).modes, { top: null, bottom: null });
});

test('sendRaw sends exact bytes until stopRaw, then the app output comes back', async () => {
  const { bus, panels } = await setup();
  const p = await panels.connect();
  p.setRow('top', '118.00', '121.50'); await p.settled();
  const raw = Array.from({ length: 22 }, (_, i) => i);
  p.sendRaw(raw); await p.settled();
  assert.equal(toHex(bus.panels[0].reports.at(-1).bytes), toHex(raw));
  p.setRow('top', '119.00'); await p.settled();
  assert.equal(toHex(bus.panels[0].reports.at(-1).bytes), toHex(raw), 'app updates wait while raw');
  p.stopRaw(); await p.settled();
  assert.equal(bus.panels[0].shown.topActive, '119.00');
});

test('demo: knobSteps says what each ring does, and null where the knob does nothing', () => {
  assert.deepEqual(knobSteps('COM1'), { outer: '1 MHz', inner: '25 kHz' });
  assert.deepEqual(knobSteps('NAV2'), { outer: '1 MHz', inner: '50 kHz' });
  assert.equal(knobSteps('DME'), null);
  assert.equal(knobSteps(null), null);
});
