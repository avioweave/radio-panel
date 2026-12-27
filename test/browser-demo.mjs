// Browser smoke test for the demo page (headless Chromium via Playwright).
//   python3 -m http.server 8765 &   then   node test/browser-demo.mjs http://127.0.0.1:8765/ [out-dir]
// Clicks the pictures with the real mouse, so every input goes through the library exactly like a real panel's
// reports would (mock HID device -> RadioPanel -> events -> pretend radios -> setWindows -> feature report).
// Prints a pass/fail count and exits non-zero on any failure.
// require() honors NODE_PATH (ESM imports don't), so a shared Playwright install works: NODE_PATH=... node ...
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] || 'http://127.0.0.1:8765/';
const out = process.argv[3] || '.';
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1300 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// mouse helpers: picture coordinates -> page coordinates of a given canvas
async function point(selector, kind, row, name) {
  return page.evaluate(async ([selector, kind, row, name]) => {
    const { controlPoint, PICTURE_W, PICTURE_H } = await import('./demo/picture.js');
    const [x, y] = controlPoint(kind, row, name);
    document.querySelector(selector).scrollIntoView({ block: 'center' });
    const r = document.querySelector(selector).getBoundingClientRect();
    return [r.left + x * r.width / PICTURE_W, r.top + y * r.height / PICTURE_H];
  }, [selector, kind, row, name]);
}
async function click(selector, kind, row, name, times = 1) {
  for (let i = 0; i < times; i++) {
    const [x, y] = await point(selector, kind, row, name);
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up();
  }
}
const wait = (ms = 250) => page.waitForTimeout(ms);
const pixel = (selector, x, y) => page.evaluate(([s, x, y]) => [...document.querySelector(s).getContext('2d').getImageData(x, y, 1, 1).data], [selector, x, y]);
const digitBox = (row, which, i) => page.evaluate(async (a) => (await import('./demo/picture.js')).digitBox(...a), [row, which, i]);

// ---- 1. no panel: the pretend preview panel works by itself
await page.goto(base);
await page.waitForFunction(() => window.demo, null, { timeout: 30000 });
const ui = await page.evaluate(() => ({ connect: !document.getElementById('connectBox').hidden, preview: !document.getElementById('previewBox').hidden }));
check('preview panel visible without hardware', ui.preview);
check('Connect shown (Chromium has WebHID on localhost)', ui.connect);
await wait();
let s = await page.evaluate(() => demo.preview.shown);
check('preview starts on COM1 over NAV1', s?.topActive === '122.80' && s?.topStandby === '118.00' && s?.bottomActive === '110.50' && s?.bottomStandby === '113.90', JSON.stringify(s));
const tunePt = (row) => page.evaluate(async (r) => (await import('./demo/picture.js')).controlPoint('tune', r), row);
let px = await pixel('#preview', ...(await tunePt('top')));
check('tuning guide: arc drawn beside the top knob on COM1', px[2] > 180 && px[0] < 140, JSON.stringify(px));
await click('#preview', 'knob', 'top', 'outer+', 2);      // 118 -> 120 MHz
await click('#preview', 'knob', 'top', 'inner+', 3);      // .000 -> .075
await wait();
s = await page.evaluate(() => ({ r: demo.radios.COM1, shown: demo.preview.shown, mock: demo.previewBus.panels[0].shown }));
check('COM1 standby dialed to 120.075 (shown "120.07")', s.r.standby === 120075 && s.shown.topStandby === '120.07', JSON.stringify(s.shown));
check('page mirror = bytes the pretend panel received', JSON.stringify(s.shown) === JSON.stringify(s.mock));
await click('#preview', 'swap', 'top');
await wait();
s = await page.evaluate(() => demo.preview.shown);
check('ACT/STBY swaps: active 120.07, standby 122.80', s.topActive === '120.07' && s.topStandby === '122.80', JSON.stringify(s));
// the picture really lights the decimal point after the third digit, and not after the fourth
const dotOn = (await digitBox('top', 'active', 2)).dot, dotOff = (await digitBox('top', 'active', 3)).dot;
const [on, off] = [await pixel('#preview', ...dotOn), await pixel('#preview', ...dotOff)];
check('decimal point drawn lit after "120", dark after the next digit', on[0] > 200 && off[0] < 80, JSON.stringify({ on, off }));
await click('#preview', 'mode', 'bottom', 'XPDR');
await click('#preview', 'knob', 'bottom', 'outer-', 2);   // 12 -> 10 (left pair)
await click('#preview', 'knob', 'bottom', 'inner-', 1);   // 00 -> 77 (right pair, octal)
await wait();
s = await page.evaluate(() => demo.preview.shown);
check('bottom row on XPDR: active " 1200", standby dialed to " 1077" (octal digits only)', s.bottomActive === ' 1200' && s.bottomStandby === ' 1077', JSON.stringify(s));
await click('#preview', 'mode', 'top', 'NAV2');
await click('#preview', 'knob', 'top', 'inner-', 1);
await wait();
s = await page.evaluate(() => demo.preview.shown);
check('top row on NAV2: 108.20 / 115.75 (50 kHz step)', s.topActive === '108.20' && s.topStandby === '115.75', JSON.stringify(s));
// drag: the top outer ring a quarter turn clockwise (1 click on press + 4 more, one per 20 degrees)
async function drag(selector, from, to, path) {
  const pts = [];
  for (const [kind, row, name, dx, dy] of path) {
    const [x, y] = await point(selector, kind, row, name);
    pts.push([x + dx, y + dy]);
  }
  await page.mouse.move(...pts[0]); await page.mouse.down();
  for (const pt of pts.slice(1)) await page.mouse.move(...pt, { steps: 3 });
  await page.mouse.up();
}
const scale = await page.evaluate(async () => { const { PICTURE_W } = await import('./demo/picture.js'); return document.querySelector('#preview').getBoundingClientRect().width / PICTURE_W; });
const arc = Array.from({ length: 11 }, (_, i) => { const a = i * 9 * Math.PI / 180, r = 38.5; return ['knob', 'top', 'outer+', (Math.cos(a) * r - r) * scale, Math.sin(a) * r * scale]; });
await drag('#preview', null, null, arc);
// drag the bottom selector from its knob to the COM2 label
await drag('#preview', null, null, [['selector', 'bottom', null, 0, 0], ['mode', 'bottom', 'ADF', 0, 0], ['mode', 'bottom', 'COM2', 0, 0]]);
await wait();
s = await page.evaluate(() => demo.preview.shown);
check('dragging the outer ring a quarter turn: NAV2 115.75 -> 110.75 (5 MHz, wraps at 117)', s.topStandby === '110.75', JSON.stringify(s));
check('dragging the bottom selector to COM2 shows COM2', s.bottomActive === '124.35' && s.bottomStandby === '121.90', JSON.stringify(s));
await page.screenshot({ path: `${out}/demo-preview.png`, fullPage: true });

// ---- 2. ?mock=1: two pretend panels through Connect, sharing one radio stack
await page.goto(base + '?mock=1');
await page.waitForFunction(() => window.demo, null, { timeout: 30000 });
await page.click('#connect'); await page.click('#connect');
await page.waitForFunction(() => document.querySelectorAll('#panelList .card').length === 2, null, { timeout: 10000 });
check('two panel cards after two Connect clicks', true);
check('preview hidden once panels are connected', await page.evaluate(() => document.getElementById('previewBox').hidden));
const c1 = '#panelList .card:nth-child(1) canvas', c2 = '#panelList .card:nth-child(2) canvas';
await wait();
s = await page.evaluate(() => demo.panels.panels.map((p) => ({ modes: p.modes, shown: p.shown })));
check('selectors read on connect: COM1 over NAV1 without a touch', s.every((p) => p.modes.top === 'COM1' && p.modes.bottom === 'NAV1' && p.shown?.topActive === '122.80' && p.shown?.bottomActive === '110.50'), JSON.stringify(s));
await click(c1, 'mode', 'top', 'COM2');
await click(c1, 'knob', 'top', 'outer-', 1);              // 121.900 -> 120.900
await click(c2, 'mode', 'top', 'ADF');
await click(c2, 'knob', 'top', 'outer+', 2);              // 1250 -> 1450
await click(c2, 'knob', 'top', 'inner-', 5);              // 1450 -> 1445
await click(c2, 'swap', 'top');
await click(c2, 'mode', 'bottom', 'DME');
await click(c2, 'mode', 'bottom', 'COM2');                 // panel 2 bottom row also on COM2: same radio
await wait(400);
s = await page.evaluate(() => ({ mock: demo.bus.panels.map((m) => m.shown), shown: demo.panels.panels.map((p) => p.shown), modes: demo.panels.panels.map((p) => p.modes) }));
check('panel 1: top COM2, bottom NAV1', s.modes[0].top === 'COM2' && s.modes[0].bottom === 'NAV1', JSON.stringify(s.modes));
check('panel 1 shows COM2 124.35 / 120.90', s.mock[0].topActive === '124.35' && s.mock[0].topStandby === '120.90', JSON.stringify(s.mock[0]));
check('panel 2 ADF swapped: active " 1445", standby "  362"', s.mock[1].topActive === ' 1445' && s.mock[1].topStandby === '  362', JSON.stringify(s.mock[1]));
check('panel 2 bottom shows the same COM2 as panel 1', s.mock[1].bottomActive === '124.35' && s.mock[1].bottomStandby === '120.90', JSON.stringify(s.mock[1]));
check('each page mirror = its panel\'s received bytes', JSON.stringify(s.shown) === JSON.stringify(s.mock));
await click(c2, 'mode', 'bottom', 'DME');
await wait();
s = await page.evaluate(() => ({ shown: demo.bus.panels[1].shown, d: demo.radios.DME }));
px = await pixel(c2, ...(await tunePt('bottom')));
check('tuning guide: no arc on DME (read only)', px[2] < 120, JSON.stringify(px));
check('DME shows distance with a decimal point and speed 120', /^ *\d+\.\d$/.test(s.shown.bottomActive) && s.shown.bottomStandby === '  120', JSON.stringify(s.shown));
await page.click('#panelList .card:nth-child(2) .identify');
await wait();
s = await page.evaluate(() => demo.bus.panels[1].shown);
check('Identify shows "22222" in every window', Object.values(s).every((t) => t === '22222'), JSON.stringify(s));
await wait(3000);                                           // Identify lasts 3 seconds
// display lab on panel 2: send raw bytes, step one, all off, back to radios, describe
const card2 = '#panelList .card:nth-child(2)';
await page.click(`${card2} .lab summary`);
await page.fill(`${card2} .lab .byterow.g0 label:nth-of-type(1) input`, 'd8');
await page.click(`${card2} .lab .send`);
await wait();
s = await page.evaluate(() => Array.from(demo.bus.panels[1].reports.at(-1).bytes));
check('lab: Send puts the typed bytes on the panel (d8 then blanks)', s.length === 22 && s[0] === 0xd8 && s[1] === 0x0f && s[21] === 0, JSON.stringify(s));
await page.click(`${card2} .lab .next`);
await wait();
s = await page.evaluate(() => ({ b: demo.bus.panels[1].reports.at(-1).bytes[0], now: document.querySelector('#panelList .card:nth-child(2) .lab .now').textContent }));
check('lab: Next steps byte "top active 1" d8 -> d9', s.b === 0xd9 && s.now.startsWith('top active 1 = d9'), JSON.stringify(s));
await page.click(`${card2} .lab .describe`);
s = await page.evaluate(() => document.querySelector('#panelList .card:nth-child(2) .lab .described').textContent);
check('lab: Ask the panel lists the 22-byte feature report', /feature \(both ways\): report id 0, 22 bytes/.test(s), s.slice(0, 200));
check('lab: pretend descriptor reads like the real panel (14x1 bits, 2 padding bits)', /bits 160-173: 14x1 bits, data, usages 0x00090001-0x0009000e/.test(s) && /bits 174-175: 1x2 bits, PADDING/.test(s), s.slice(0, 400));
await page.screenshot({ path: `${out}/demo-lab.png`, fullPage: true });
await page.click(`${card2} .lab .off`);
await wait();
s = await page.evaluate(() => Array.from(demo.bus.panels[1].reports.at(-1).bytes));
check('lab: All off blanks every digit', s.slice(0, 20).every((b) => b === 0x0f) && s[20] === 0 && s[21] === 0, JSON.stringify(s));
await page.click(`${card2} .lab .stop`);
await wait();
s = await page.evaluate(() => demo.bus.panels[1].shown);
check('lab: Back to radios restores the windows', s.topActive === ' 1445', JSON.stringify(s));
await page.click(`${card2} .lab summary`);
await page.screenshot({ path: `${out}/demo-mock.png`, fullPage: true });

// a panel that is not pretend (stands in for real hardware): its picture works the radios directly, and the
// panel's own controls still win
await page.evaluate(async () => {
  const { createMockRadioPanels } = await import('./src/index.js');
  window.other = createMockRadioPanels(1);
  await demo.panels._open(window.other.panels[0].hidDevice);
});
await wait();
const c3 = '#panelList .card:nth-child(3) canvas';
check('a non-pretend panel gets a card without "(pretend)"', await page.evaluate(() => !/pretend/.test(document.querySelector('#panelList .card:nth-child(3) h3').textContent)));
await click(c3, 'mode', 'top', 'NAV2');
await click(c3, 'knob', 'top', 'inner+', 2);              // 115.80 -> 115.90
await click(c3, 'swap', 'top');
await wait(400);
s = await page.evaluate(() => ({ nav2: demo.radios.NAV2, shown: window.other.panels[0].shown, log: [...document.querySelectorAll('#log li')].slice(0, 6).map((l) => l.textContent) }));
check('on-screen clicks on that picture: top row NAV2, tuned and swapped (108.20 <-> 115.90)', s.nav2.active === 115900 && s.shown.topActive === '115.90' && s.shown.topStandby === '108.20', JSON.stringify(s));
await page.evaluate(() => window.other.panels[0].setMode('top', 'XPDR'));
await wait();
s = await page.evaluate(() => window.other.panels[0].shown);
check('the panel\'s own selector overrides the on-screen one', s.topActive === ' 1200', JSON.stringify(s));
await page.click('#panelList .card:nth-child(1) .forget');
await wait();
check('Disconnect & forget removes the card', await page.evaluate(() => document.querySelectorAll('#panelList .card').length === 2));

check('no page errors', errors.length === 0, errors.join(' | '));
console.log(`\nbrowser demo: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
