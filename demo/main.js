// main.js - the demo page: a pretend radio stack tuned from one or more radio panels.
//
//   index.html            real panels (Chrome / Edge): click Connect panel, pick the panel
//   index.html?mock=1     two pretend panels (add &panels=4 for four): click Connect panel once per panel, then
//                         click the pictures to work their selectors, knobs and buttons
// Without any panel the page shows a pretend panel ("preview") you can click, so it works everywhere.
import { RadioPanels, createMockRadioPanels } from '../src/index.js';
import { createRadioStack, turnKnob, swap, step, displayFor, knobSteps, formatCom, formatNav, formatAdf, formatSquawk } from './radios.js';
import { drawPicture, hitTest, nearestMode, GEOMETRY, PICTURE_W, PICTURE_H } from './picture.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const mockCount = params.has('mock') ? Math.max(1, Math.min(8, Number(params.get('panels')) || 2)) : 0;
const bus = mockCount ? createMockRadioPanels(mockCount) : null;
const panels = new RadioPanels(bus ? { hid: bus.hid } : {});
const radios = createRadioStack();                 // ONE radio stack, shared by every panel and both rows
const canUseHid = !!bus || (RadioPanels.support().hid && RadioPanels.support().secure);

// ---------------------------------------------------------------- what the panel controls do
function wire(panel, label) {
  panel.userData.modes = {};                     // selector positions picked on the picture (a real panel's own win)
  panel.userData.held = {};                      // ACT/STBY held down on the picture
  panel.addEventListener('mode', (e) => { panel.userData.modes[e.detail.row] = e.detail.mode; log(`${label}: ${e.detail.row} selector → ${e.detail.mode}`); });
  panel.addEventListener('knob', (e) => {
    const { row, ring, delta } = e.detail, mode = modeOf(panel, row);
    turnKnob(radios, mode, ring, delta);
    log(`${label}: ${row} ${ring} knob ${delta > 0 ? '+1 (clockwise)' : '-1'}${mode ? ` on ${mode}` : ' (turn that selector once first)'}`);
  });
  panel.addEventListener('swap', (e) => {
    const { row, pressed } = e.detail, mode = modeOf(panel, row);
    if (pressed) swap(radios, mode);             // swap on press, like a real radio
    if (pressed) log(`${label}: ${row} ACT/STBY${mode ? ` swaps ${mode}` : ' (turn that selector once first)'}`);
  });
  panel.addEventListener('error', (e) => log(`${label}: ⚠ ${e.detail.message}`));
}

// The selector position the page uses for a row: the panel's own report, or the last one picked on the picture.
const modeOf = (p, row) => p.userData.modes?.[row] ?? p.modes[row];

// What a click or drag on a picture does. A pretend panel gets its controls worked (the library then reports them
// like real hardware). A real panel can't be moved from the page, so its picture works the pretend radios directly,
// the same as if you had used the hardware; the real panel's own controls still win when you use them.
function mockControls(mock) {
  return {
    setMode: (row, m) => mock.setMode(row, m), turn: (row, ring, d) => mock.turn(row, ring, d),
    press: (row) => mock.press(row), release: (row) => mock.release(row),
  };
}
function pageControls(panel, label) {
  return {
    setMode: (row, m) => { if (modeOf(panel, row) !== m) { panel.userData.modes[row] = m; log(`${label}: ${row} selector → ${m} (on screen)`); } },
    turn: (row, ring, d) => { const mode = modeOf(panel, row); turnKnob(radios, mode, ring, d); log(`${label}: ${row} ${ring} knob ${d > 0 ? '+1 (clockwise)' : '-1'}${mode ? ` on ${mode}` : ''} (on screen)`); },
    press: (row) => { const mode = modeOf(panel, row); swap(radios, mode); panel.userData.held[row] = true; log(`${label}: ${row} ACT/STBY${mode ? ` swaps ${mode}` : ''} (on screen)`); },
    release: (row) => { panel.userData.held[row] = false; },
  };
}

// Click, or drag: drag around a selector to turn it, around a knob to turn that ring (one click per 20 degrees).
function clickable(canvas, controls) {
  let held = null, drag = null;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * PICTURE_W / r.width, (e.clientY - r.top) * PICTURE_H / r.height]; };
  const knobAngle = (row, x, y) => Math.atan2(y - GEOMETRY.rowY[row], x - GEOMETRY.knob.x) * 180 / Math.PI;
  canvas.addEventListener('pointerdown', (e) => {
    const [x, y] = pos(e);
    const hit = hitTest(x, y);
    if (!hit) return;
    canvas.setPointerCapture?.(e.pointerId);
    if (hit.kind === 'mode') { controls.setMode(hit.row, hit.mode); drag = { kind: 'selector', row: hit.row }; }
    if (hit.kind === 'selector') drag = { kind: 'selector', row: hit.row };
    if (hit.kind === 'knob') { controls.turn(hit.row, hit.ring, hit.delta); drag = { kind: 'knob', row: hit.row, ring: hit.ring, last: knobAngle(hit.row, x, y), acc: 0 }; }
    if (hit.kind === 'swap') { controls.press(hit.row); held = () => controls.release(hit.row); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [x, y] = pos(e);
    if (drag.kind === 'selector') controls.setMode(drag.row, nearestMode(drag.row, x, y));
    if (drag.kind === 'knob') {
      const a = knobAngle(drag.row, x, y);
      drag.acc += ((a - drag.last + 540) % 360) - 180; drag.last = a;
      while (drag.acc >= 20) { controls.turn(drag.row, drag.ring, 1); drag.acc -= 20; }     // clockwise = +1
      while (drag.acc <= -20) { controls.turn(drag.row, drag.ring, -1); drag.acc += 20; }
    }
  });
  const letGo = () => { if (held) { held(); held = null; } drag = null; };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
}

// ---------------------------------------------------------------- display lab: send any 22 bytes, see what lights
// The sources describe digit codes (0-9, 0x0F blank, 0xD0 + digit = digit with its decimal point, maybe 0xE0 dash)
// but disagree in places, and on the multi panel (same family) the real panel turned out to read only the low hex
// digit. This lab lets a tester send any value to any byte, or step one byte through a range, and see for themselves.
function describeDevice(dev) {
  if (!dev?.collections) return 'No device behind this picture (the on-screen panel is pretend). Open the lab on a connected real panel.';
  const hex = (n, w = 4) => '0x' + (n ?? 0).toString(16).padStart(w, '0');
  const lines = [`${dev.productName || 'panel'}  vendor ${hex(dev.vendorId)} product ${hex(dev.productId)}`];
  const walk = (cols, depth) => {
    for (const c of cols || []) {
      const pad = '  '.repeat(depth);
      lines.push(`${pad}collection: usage page ${hex(c.usagePage)}, usage ${hex(c.usage)}`);
      for (const [kind, list] of [['in (panel -> computer)', c.inputReports], ['out (computer -> panel)', c.outputReports], ['feature (both ways)', c.featureReports]]) {
        for (const r of list || []) {
          const bits = (r.items || []).reduce((n, it) => n + (it.reportSize || 0) * (it.reportCount || 0), 0);
          lines.push(`${pad}  ${kind}: report id ${r.reportId || 0}, ${bits / 8} bytes`);
          // each item: how many fields of how many bits, whether it is padding (constant), and what it is for (usage)
          let bit = 0;
          for (const it of r.items || []) {
            const n = (it.reportSize || 0) * (it.reportCount || 0);
            const use = it.isRange || (it.usageMinimum !== undefined && it.usages?.length === 0)
              ? `usages ${hex(it.usageMinimum, 8)}-${hex(it.usageMaximum, 8)}`
              : it.usages?.length ? `usages ${it.usages.slice(0, 8).map((u) => hex(u, 8)).join(' ')}${it.usages.length > 8 ? ' ...' : ''}` : 'no usage';
            lines.push(`${pad}    bits ${bit}-${bit + n - 1}: ${it.reportCount}x${it.reportSize} bits, ${it.isConstant ? 'PADDING (constant)' : 'data'}, ${use}`);
            bit += n;
          }
        }
      }
      walk(c.children, depth + 1);
    }
  };
  walk(dev.collections, 0);
  if (lines.length === 1) lines.push('The browser gave no description for this device.');
  return lines.join('\n');
}

const BYTE_GROUPS = [['top active', 'ta'], ['top standby', 'ts'], ['bottom active', 'ba'], ['bottom standby', 'bs']];
const BYTE_NAMES = [...BYTE_GROUPS.flatMap(([name]) => [1, 2, 3, 4, 5].map((i) => `${name} ${i}`)), 'unused 1', 'unused 2'];
const LAB_START = (i) => (i < 20 ? '0f' : '00');  // every digit blank, unused bytes 0
function addLab(container, panel, label) {
  const box = document.createElement('details');
  box.className = 'lab';
  box.innerHTML = `<summary>Display lab: send raw bytes (find out what each value shows)</summary>
    <p class="hint">Seen on a real panel: the low hex digit 0-9 is the digit (13 shows 3), D_ adds its decimal point, E_ is a dash, a low hex digit A-F blanks (0F, FF).
      Anything else is untested: try it and note what you see. The picture prints the byte sent under each digit
      (the digits themselves are drawn the way the sources describe, so compare with the real panel).
      "Back to radios" returns the panel to normal.</p>
    <fieldset class="group"><legend>Send these bytes</legend>
      <div class="byterows"></div>
      <p><button type="button" class="send">Send these bytes</button>
         <button type="button" class="off" title="Every digit 0F (blank), unused bytes 00: all four windows go dark">All off (reset)</button>
         <button type="button" class="stop">Back to radios</button></p>
    </fieldset>
    <fieldset class="group"><legend>Step one byte</legend>
      <p>Byte <select class="which"></select>
         from <input type="text" class="lo" size="2" maxlength="2" value="00" title="lowest value to step through (hex)">
         to <input type="text" class="hi" size="2" maxlength="2" value="ff" title="highest value to step through (hex)">
         <span class="hint">Auto steps once a second; Prev/Next step by hand (left/right arrow keys too, space = Auto/Pause).
         Steps wrap around inside the range.</span></p>
      <p class="stepper"><button type="button" class="prev" title="One value down (left arrow)">◀ Prev</button>
         <span class="now">--</span>
         <button type="button" class="next" title="One value up (right arrow)">Next ▶</button>
         <button type="button" class="auto">▶ Auto</button></p>
    </fieldset>
    <fieldset class="group"><legend>What the panel accepts</legend>
      <p class="hint">When the browser connects, the panel describes every message it can send and receive, and how
        many bytes each holds (its "report descriptor"). "Read back" asks the panel for its feature report: on the
        multi panel that answers with the switch bytes; on this panel nobody has checked yet.</p>
      <p><button type="button" class="describe">Ask the panel</button>
         <button type="button" class="readback">Read back</button></p>
      <pre class="described"></pre>
    </fieldset>`;
  const rows = box.querySelector('.byterows');
  const inputs = BYTE_NAMES.map((name, i) => {
    const groupIndex = Math.floor(i / 5);
    let rowEl = rows.querySelector(`.g${groupIndex}`);
    if (!rowEl) {
      rowEl = document.createElement('div'); rowEl.className = `byterow g${groupIndex}`;
      rowEl.innerHTML = `<span class="rowname">${groupIndex < 4 ? BYTE_GROUPS[groupIndex][0] : 'unused'}</span>`;
      rows.append(rowEl);
    }
    const l = document.createElement('label');
    l.innerHTML = `${i < 20 ? (i % 5) + 1 : i - 19}<input type="text" size="2" maxlength="2" value="${LAB_START(i)}">`;
    rowEl.append(l);
    box.querySelector('.which').append(new Option(name, i));
    return l.querySelector('input');
  });
  const read = () => inputs.map((el) => parseInt(el.value, 16) & 0xff || 0);
  const which = () => Number(box.querySelector('.which').value);
  const autoBtn = box.querySelector('.auto');
  const h2 = (x) => x.toString(16).padStart(2, '0');
  let timer = null;
  const send = (bytes) => { panel.sendRaw(bytes); panel.userData.raw = Uint8Array.from(bytes); };
  const hex = (sel, dflt) => { const v = parseInt(box.querySelector(sel).value, 16); return Number.isFinite(v) ? v & 0xff : dflt; };
  const range = () => { const a = hex('.lo', 0), b = hex('.hi', 255); return a <= b ? [a, b] : [b, a]; };   // swapped if backwards
  const show = () => { const i = which(), v = read()[i], [lo, hi] = range(); box.querySelector('.now').textContent = `${BYTE_NAMES[i]} = ${h2(v)} (${v}) · ${h2(lo)}-${h2(hi)}${timer ? '' : ' · paused'}`; };
  // step the chosen byte by +1 / -1 inside the range (wrapping from the top back to the bottom) and send
  const step = (d) => {
    const i = which(), [lo, hi] = range(), n = hi - lo + 1, cur = read()[i];
    const next = cur < lo || cur > hi ? (d > 0 ? lo : hi) : lo + ((cur - lo + d + n) % n);
    inputs[i].value = h2(next); send(read()); show();
  };
  const pause = () => { clearInterval(timer); timer = null; autoBtn.textContent = '▶ Auto'; show(); };
  const auto = () => { clearInterval(timer); timer = setInterval(() => step(1), 1000); autoBtn.textContent = '⏸ Pause'; send(read()); show(); };
  box.querySelector('.send').onclick = () => { pause(); send(read()); show(); log(`${label}: raw ${read().map(h2).join(' ')}`); };
  autoBtn.onclick = () => (timer ? pause() : auto());
  box.querySelector('.prev').onclick = () => { pause(); step(-1); };
  box.querySelector('.next').onclick = () => { pause(); step(1); };
  box.querySelector('.which').onchange = () => { pause(); };
  document.addEventListener('keydown', (e) => {
    if (!box.open || ['INPUT', 'SELECT', 'BUTTON', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') { pause(); step(-1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { pause(); step(1); e.preventDefault(); }
    if (e.key === ' ') { if (timer) pause(); else auto(); e.preventDefault(); }
  });
  box.querySelector('.off').onclick = () => { pause(); inputs.forEach((el, i) => { el.value = LAB_START(i); }); send(read()); show(); log(`${label}: all off`); };
  const out = box.querySelector('.described');
  box.querySelector('.describe').onclick = () => { out.textContent = describeDevice(panel.hidDevice); };
  box.querySelector('.readback').onclick = async () => {
    const dev = panel.hidDevice;
    if (!dev?.receiveFeatureReport) { out.textContent = 'This panel cannot be asked (the browser has no receiveFeatureReport).'; return; }
    try {
      const v = await dev.receiveFeatureReport(0);
      const bytes = Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), h2);
      out.textContent = `Read back ${bytes.length} bytes: ${bytes.join(' ')}`;
      log(`${label}: read back ${bytes.join(' ')}`);
    } catch (err) { out.textContent = `The panel refused to read back: ${err.message}`; }
  };
  box.querySelector('.stop').onclick = () => { pause(); panel.stopRaw(); panel.userData.raw = null; box.querySelector('.now').textContent = '--'; log(`${label}: back to radios`); };
  container.append(box);
}

// ---------------------------------------------------------------- one card per connected panel
panels.addEventListener('connect', (e) => {
  const panel = e.detail.panel;
  const mock = bus?.panels.find((m) => m.hidDevice === panel.hidDevice);
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `<h3></h3> <button type="button" class="identify" title="Shows this panel's number in all its digits for 3 seconds">Identify</button>
    <button type="button" class="forget" title="Disconnect this panel and make the browser forget it">Disconnect &amp; forget</button>
    <p class="hint">&nbsp;</p><canvas width="${PICTURE_W}" height="${PICTURE_H}"></canvas>`;
  card.querySelector('h3').textContent = `Radio panel “${panel.id}”${mock ? ' (pretend)' : ''}`;
  card.querySelector('.identify').onclick = () => panel.identify();
  card.querySelector('.forget').onclick = () => panels.forget(panel).catch((err) => log('⚠ ' + err.message));
  panel.userData.card = card;
  panel.userData.ctx = card.querySelector('canvas').getContext('2d');
  wire(panel, panel.id);
  clickable(card.querySelector('canvas'), mock ? mockControls(mock) : pageControls(panel, panel.id));
  addLab(card, panel, panel.id);
  $('panelList').append(card);
  $('previewBox').hidden = true;                 // real (or pretend) panels replace the preview
  log(`${panel.id} connected`);
});
panels.addEventListener('disconnect', (e) => {
  e.detail.panel.userData.card?.remove();
  $('previewBox').hidden = panels.panels.length > 0;
  log(`${e.detail.panel.id} disconnected`);
});
panels.addEventListener('error', (e) => log('⚠ ' + e.detail.message));

// ---------------------------------------------------------------- the preview: a pretend panel for everyone
const previewBus = createMockRadioPanels(1);
const previewPanels = new RadioPanels({ hid: previewBus.hid });
const preview = await previewPanels.connect();
wire(preview, 'preview');
preview.userData.ctx = $('preview').getContext('2d');
clickable($('preview'), mockControls(previewBus.panels[0]));
addLab($('previewBox'), preview, 'preview');   // works on the pretend panel too (it has no real descriptor)

// ---------------------------------------------------------------- buttons on the page
$('connectBox').hidden = !canUseHid;
$('noHid').hidden = canUseHid;
$('connect').onclick = async () => {
  try { await panels.connect(); } catch (err) { if (err.name !== 'NotFoundError') log('⚠ ' + err.message); }
};
$('forgetAll').onclick = () => panels.forgetAll().then(() => log('All panels disconnected and forgotten.')).catch((err) => log('⚠ ' + err.message));
if (canUseHid) panels.reconnect();               // panels allowed on an earlier visit come back with no click

// ---------------------------------------------------------------- 10 times a second: fly, show, draw
function tick() {
  step(radios, 0.1);
  const all = [...panels.panels, ...($('previewBox').hidden ? [] : [preview])];
  for (const p of all) {
    const m = { top: modeOf(p, 'top'), bottom: modeOf(p, 'bottom') };
    const [ta, ts] = displayFor(radios, m.top);
    const [ba, bs] = displayFor(radios, m.bottom);
    p.setWindows({ topActive: ta, topStandby: ts, bottomActive: ba, bottomStandby: bs });   // unchanged = not resent
    const state = Object.fromEntries(['top', 'bottom'].map((row) => [row, { mode: m[row], swap: p.state[row].swap || !!p.userData.held?.[row] }]));
    drawPicture(p.userData.ctx, { state, shown: p.shown, raw: p.userData.raw, steps: { top: knobSteps(m.top), bottom: knobSteps(m.bottom) } });
    const hint = p.userData.card?.querySelector('.hint');
    if (hint) {
      hint.textContent = m.top && m.bottom ? `Top row on ${m.top}, bottom row on ${m.bottom}. You can also click or drag the picture.`
        : 'Turn each mode selector once so the page knows where it points (the panel only reports changes), or click the picture.';
    }
  }
  const r = radios;
  $('readout').textContent =
    `COM1 ${formatCom(r.COM1.active)} / ${formatCom(r.COM1.standby)} · COM2 ${formatCom(r.COM2.active)} / ${formatCom(r.COM2.standby)} · ` +
    `NAV1 ${formatNav(r.NAV1.active)} / ${formatNav(r.NAV1.standby)} · NAV2 ${formatNav(r.NAV2.active)} / ${formatNav(r.NAV2.standby)} · ` +
    `ADF ${formatAdf(r.ADF.active)} / ${formatAdf(r.ADF.standby)} kHz · XPDR ${formatSquawk(r.XPDR.active)} / ${formatSquawk(r.XPDR.standby)} · ` +
    `DME ${r.DME.distance.toFixed(1)} nm at ${r.DME.speed} kt`;
}
setInterval(tick, 100);
tick();

function log(text) {
  const logList = $('log');
  const li = document.createElement('li'); li.textContent = text;
  logList.prepend(li);
  while (logList.children.length > 14) logList.lastChild.remove();
}

// for tests and the browser console
window.demo = { radios, panels, bus, preview, previewBus, tick };
