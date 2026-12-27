// main.js - the demo page: a pretend radio stack tuned from one or more radio panels.
//
//   index.html            real panels (Chrome / Edge): click Connect panel, pick the panel
//   index.html?mock=1     two pretend panels (add &panels=4 for four): click Connect panel once per panel, then
//                         click the pictures to work their selectors, knobs and buttons
// Without any panel the page shows a pretend panel ("preview") you can click, so it works everywhere.
import { RadioPanels, createMockRadioPanels } from '../src/index.js';
import { createRadioStack, turnKnob, swap, step, displayFor, formatCom, formatNav, formatAdf, formatSquawk } from './radios.js';
import { drawPicture, hitTest, PICTURE_W, PICTURE_H } from './picture.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const mockCount = params.has('mock') ? Math.max(1, Math.min(8, Number(params.get('panels')) || 2)) : 0;
const bus = mockCount ? createMockRadioPanels(mockCount) : null;
const panels = new RadioPanels(bus ? { hid: bus.hid } : {});
const radios = createRadioStack();                 // ONE radio stack, shared by every panel and both rows
const canUseHid = !!bus || (RadioPanels.support().hid && RadioPanels.support().secure);

// ---------------------------------------------------------------- what the panel controls do
function wire(panel, label) {
  panel.addEventListener('mode', (e) => log(`${label}: ${e.detail.row} selector → ${e.detail.mode}`));
  panel.addEventListener('knob', (e) => {
    const { row, ring, delta } = e.detail, mode = panel.modes[row];
    turnKnob(radios, mode, ring, delta);
    log(`${label}: ${row} ${ring} knob ${delta > 0 ? '+1 (clockwise)' : '-1'}${mode ? ` on ${mode}` : ' (turn that selector once first)'}`);
  });
  panel.addEventListener('swap', (e) => {
    const { row, pressed } = e.detail, mode = panel.modes[row];
    if (pressed) swap(radios, mode);             // swap on press, like a real radio
    if (pressed) log(`${label}: ${row} ACT/STBY${mode ? ` swaps ${mode}` : ' (turn that selector once first)'}`);
  });
  panel.addEventListener('error', (e) => log(`${label}: ⚠ ${e.detail.message}`));
}

// Mouse on a picture -> the pretend panel's controls (only pretend panels can be clicked; a real one is mirrored)
function clickable(canvas, mock) {
  let held = null;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * PICTURE_W / r.width, (e.clientY - r.top) * PICTURE_H / r.height]; };
  canvas.addEventListener('pointerdown', (e) => {
    const hit = hitTest(...pos(e));
    if (!hit) return;
    if (hit.kind === 'mode') mock.setMode(hit.row, hit.mode);
    if (hit.kind === 'knob') mock.turn(hit.row, hit.ring, hit.delta);
    if (hit.kind === 'swap') { mock.press(hit.row); held = () => mock.release(hit.row); }
  });
  const letGo = () => { if (held) { held(); held = null; } };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointerleave', letGo);
}

// ---------------------------------------------------------------- one card per connected panel
panels.addEventListener('connect', (e) => {
  const panel = e.detail.panel;
  const mock = bus?.panels.find((m) => m.hidDevice === panel.hidDevice);
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `<h3></h3> <button type="button" class="identify" title="Shows this panel's number in all its digits for 3 seconds">Identify</button>
    <button type="button" class="forget" title="Disconnect this panel and make the browser forget it">Disconnect &amp; forget</button>
    <p class="hint"></p><canvas width="${PICTURE_W}" height="${PICTURE_H}"></canvas>`;
  card.querySelector('h3').textContent = `Radio panel “${panel.id}”${mock ? ' (pretend)' : ''}`;
  card.querySelector('.identify').onclick = () => panel.identify();
  card.querySelector('.forget').onclick = () => panels.forget(panel).catch((err) => log('⚠ ' + err.message));
  panel.userData.card = card;
  panel.userData.ctx = card.querySelector('canvas').getContext('2d');
  if (mock) clickable(card.querySelector('canvas'), mock);
  wire(panel, panel.id);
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
clickable($('preview'), previewBus.panels[0]);
previewBus.panels[0].setMode('top', 'COM1');   // the pretend panel reports where its selectors sit
previewBus.panels[0].setMode('bottom', 'NAV1');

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
    const [ta, ts] = displayFor(radios, p.modes.top);
    const [ba, bs] = displayFor(radios, p.modes.bottom);
    p.setWindows({ topActive: ta, topStandby: ts, bottomActive: ba, bottomStandby: bs });   // unchanged = not resent
    drawPicture(p.userData.ctx, { state: p.state, shown: p.shown });
    const hint = p.userData.card?.querySelector('.hint');
    if (hint) {
      const m = p.modes;
      hint.textContent = m.top && m.bottom ? `Top row on ${m.top}, bottom row on ${m.bottom}.`
        : 'Turn each mode selector once so the page knows where it points (the panel only reports changes).';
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
