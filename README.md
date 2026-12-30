<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" height="32" alt="AvioWeave" align="left"></a>

# AvioWeave Radio Panel

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


![AvioWeave Radio Panel: From browser to cockpit](docs/social-preview-640.jpg)

AvioWeave Radio Panel. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software.

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) is a browser sim where you drive and fly a real county (Warren County, Virginia). Live demo: https://avioweave.github.io/sim/ All AvioWeave libraries: https://github.com/avioweave and https://avioweave.github.io/

This library talks to a USB flight simulator **radio panel** straight from a web page: it reads the panel's two mode
selectors, its two ACT/STBY buttons and its two double (concentric) tuning knobs, and it sets the panel's four
windows of five 7-segment digits, including their decimal points. Plain JavaScript modules (WebHID), no
dependencies, no build step.

Works with the **Logitech G Flight Radio Panel** (formerly Saitek Pro Flight Radio Panel), USB id `06A3:0D05`.
Not made, endorsed or supported by Logitech; the names are used only to say which hardware this talks to.

**Live demo:** https://avioweave.github.io/radio-panel/ (Chrome or Edge; works without a panel too)

> Status: 0.2.0. Built from published protocol notes, tested against pretend (mock) panels, and **tried on one
> real panel with macOS + Chrome** (see Tested hardware). Windows and Linux not tested yet.

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Never flown? What a radio panel is for

You don't need to know anything about airplanes to use this library, but the labels on the panel make more sense
with a little background. (Sources for these facts are listed under Sources.)

In the middle of a real small airplane's instrument panel sits a **radio stack**: a column of radios, one above the
other. This USB panel is a pretend radio stack for flight simulators. It has **two identical rows** (top and bottom),
and each row can act as any one of seven radios:

| Label | What it is, in plain words | Numbers it shows |
| --- | --- | --- |
| **COM1**, **COM2** | The two voice radios ("communication"), for talking with air traffic control and other pilots. Having two lets a pilot listen to the airport's recorded weather on one while staying on the tower's frequency on the other. | A frequency in megahertz (MHz) between 118.000 and 136.975, in steps of 0.025 MHz (25 kHz). |
| **NAV1**, **NAV2** | The two navigation receivers. They listen to radio beacons on the ground: a **VOR** tells the airplane which direction it is from the beacon, and an **ILS** lines the airplane up with a runway for landing. | A frequency between 108.00 and 117.95 MHz, in steps of 0.05 MHz (50 kHz). |
| **ADF** | The Automatic Direction Finder: a needle in the cockpit points toward a low-frequency ground beacon (an NDB), or even toward an AM broadcast station. | A frequency in kilohertz (kHz), roughly 190 to 1750. |
| **DME** | Distance Measuring Equipment: how far the airplane is from the beacon tuned on a NAV radio, in nautical miles, and how fast it is moving toward or away from it, in knots. Nothing to tune: it only shows numbers. | Distance (e.g. `12.4`) and speed (e.g. `120`). |
| **XPDR** | The transponder. It answers ground radar with a four-digit code (the "squawk") so controllers can tell airplanes apart on their screens. Each digit is 0 to 7 only (no 8s or 9s), giving 4096 codes. In the US, 1200 means "flying by sight, not talking to anyone"; 7500, 7600 and 7700 are the hijack, radio-failure and emergency codes. | A four-digit code such as `1200`. |

### Active and standby, and why you swap

Each row has **two windows**. The left one is the **active** frequency: the one the radio is using right now. The
right one is the **standby** frequency: the next one, which you set up in advance.

Why two? If you turned the knob on the frequency you are talking on, the radio would sweep through every
frequency in between and you would lose contact while dialing. So pilots dial the *next* frequency into standby
while still talking on the active one. When the controller says "contact departure on 124.35", one push of the
**ACT/STBY** button (some radios call it the flip-flop button) swaps the two windows: 124.35 becomes active
instantly, and the old frequency stays in standby in case you need to go back.

### The double knob

Each row has one knob that is really **two knobs on one shaft**: a big **outer ring** and a small **inner knob** on
top of it. The outer ring makes big steps (for a COM radio: one whole megahertz, 118 → 119), the inner knob makes
small steps (one channel: 118.000 → 118.025). With two knobs you can reach any frequency in a few turns.

### The mode selector

Each row has a seven-position switch on its left: COM1, COM2, NAV1, NAV2, ADF, DME, XPDR. It picks which radio that
row shows and tunes. Both rows can point at the same radio.

### Five digits only

Every window has exactly five digits, and each digit has a decimal point after it. A COM frequency like 118.025
needs six digits, so it is shown as `118.02`; many real 25 kHz radios do the same.

## What the panel is

The panel is a simple input and display device. It reports raw bits: where each of the two selectors points, one
pulse per click of each of the four knob rings, and whether each ACT/STBY button is held down.

It shows exactly the digits the computer sends: twenty digits (0-9 or blank, each with or without its decimal
point). It knows nothing about radios, frequencies or swapping: the labels COM1 ... XPDR, ACTIVE and STANDBY are
just printed on it. Your page holds the radios (or anything else) and decides what the digits mean. The demo's
pretend radio stack is one example of that.

This is what the publicly available documentation and open-source projects show (see Sources). We did not and will
not reverse engineer the manufacturer's driver or software.

## Tested hardware

Written for the Logitech G Saitek Pro Flight Radio Panel. Logitech's specification page lists model number
**J-U0010**, USB `VID_06A3&PID_0D05`, USB 2.0 full speed. The panel this was tested with is labeled model **JU0022**
(as iFixit also writes it), so both numbers are in use for the same USB id.

| System | Status |
| --- | --- |
| macOS + Chrome | **Confirmed**, December 2026, one panel (model JU0022): Chrome lists it in the WebHID chooser with no driver; both selectors, both rings of both knobs and both ACT/STBY buttons work; all four windows show the demo's numbers with their decimal points in every selector position (steps 1-11 of the hands-on test below behaved as expected). Both selectors are read correctly right after connecting; the panel's own report descriptor reads as shown under "What the panel says about itself". In the Display lab, stepping through the digit bytes: only the low hex digit shows (0-9), `D0`-`D9` add the decimal point, `E0`-`EF` are a dash, in all four windows (see Digit codes). |
| Windows + Chrome/Edge | Not yet tested on real hardware. |
| Linux + Chrome (udev rule) | Not yet tested on real hardware. |

### What we learned on real hardware

In short (details in the sections linked):

- Chrome on macOS lists the panel with no driver, and every control reports as described in "How it works".
- Asking for feature report 0 returns the 3 switch bytes, so both selectors are known the moment the page connects.
- Digits: only the low hex digit shows (0-9); `D0`-`D9` add the decimal point and `E0`-`EF` are a dash, in all four
  windows; a low hex digit of A-F is blank (see Digit codes).
- The panel's own descriptor: 24 switch bits in; 20 digit bytes plus 14 unexplained bits out (see "What the panel
  says about itself").
- There is no brightness control; the digits look brighter when fewer segments are lit.

### Hands-on test (for whoever has the panel)

1. Plug the panel straight into the computer (not a USB 3 hub). Quit any other program that drives it.
2. Open the live demo (https://avioweave.github.io/radio-panel/) in Chrome, or in this folder run
   `python3 -m http.server 8000` and open `http://localhost:8000/`.
3. Click **Connect panel**. Expected: the chooser lists the radio panel; pick it. A card "Radio panel “panel 1”"
   appears. Note whether the card's picture already points both selectors at the right labels (the page asks the
   panel where they are; see "Knowing the selectors right after connecting") or shows `?`.
4. Turn the **top** selector one click and back. Expected: the card's picture points at the same label as the panel,
   and the top row shows two frequencies (e.g. COM1: `122.80` left, `118.00` right) **on the panel itself**, with
   the decimal point after the third digit.
5. Turn the top **outer ring** one click clockwise. Expected: the right (standby) window goes up by one MHz
   (`118.00` → `119.00`). If it goes down, note it (the fix is `reverseKnobs`).
6. Turn the top **inner knob** clockwise four clicks. Expected: `119.00` → `119.10` (four 25 kHz steps; `.025` and
   `.075` show as `.02` and `.07`). Count clicks vs steps: one click must be exactly one step.
7. Press **ACT/STBY** on the top row. Expected: the two windows swap.
8. Repeat 4-7 on the **bottom** row.
9. Turn a selector through all seven positions. Expected: each position shows the matching radio (ADF shows `362`,
   DME shows a distance like `23.9` with a lit decimal point and `120`, XPDR shows `1200`).
10. Click **Identify**. Expected: all twenty digits show `11111` for three seconds, then the radios come back.
11. Reload the page. Expected: the panel reconnects with no click. Then click **Disconnect & forget**: the card goes
    away and the next Connect shows the chooser again.
12. Open **Display lab** under the card, click **Ask the panel** and **Read back**, and copy both results. Then
    try a few digit bytes in "Step one byte" (for example `13`, `D3`, `E0`, `FF` in "top active 1") and note
    what the panel shows.
13. Report: anything that differed, the Display lab results, and a few lines from the knob and button log.

## Try the demo

Open `index.html` through any web server (static files, relative paths):

```sh
python3 -m http.server 8000     # then open http://localhost:8000/
```

The page has a tiny pretend radio stack (COM1, COM2, NAV1, NAV2, ADF, DME, XPDR). Pick a radio with a row's
selector, dial the **standby** (right) number with the knob, and press ACT/STBY to swap it into **active** (left):

| Radio | Outer ring | Inner knob | ACT/STBY |
| --- | --- | --- | --- |
| COM1, COM2 | 1 MHz (118-136, wraps) | 25 kHz (.000-.975, wraps without changing the MHz) | swap |
| NAV1, NAV2 | 1 MHz (108-117, wraps) | 50 kHz (.00-.95, wraps) | swap |
| ADF | 100 kHz | 1 kHz (stops at 190 and 1750) | swap |
| XPDR | left two digits (00-77) | right two digits (00-77) | swap |
| DME | - | - | - (a pretend airplane flies past the NAV1 beacon at 120 knots) |

**Where the limits come from.** The panel itself has no minimum or maximum: it only reports "this ring turned one
click this way", and the program decides what a click means and where a number stops or wraps. The demo uses the
real-world bands: COM 118.000-136.975 MHz (aircraft voice radio), NAV 108.00-117.95 MHz (VOR and ILS beacons), ADF
190-1750 kHz (low-frequency beacons and AM broadcast), and transponder codes 0000-7777 (each digit 0-7, because
squawk codes are octal). A flight simulator would use its own limits. **DME** (distance measuring equipment) is
not something you tune: it shows the distance to the beacon a NAV radio is tuned to (and here the speed toward it),
so the knob and ACT/STBY do nothing in that position.

**Which window the knob changes.** In each row of the picture the standby window has a blue outline joined by a
line to an arc beside the knob; the arc has **+** at its upper end (turn clockwise) and **-** at its lower end, and
the small words next to the knob say what one click of each ring does in the current position. In DME the guide is
replaced by "read only".

(The panel's printed manual uses ACT/STBY in XPDR mode to choose which two digits the knobs set, hence the "XPDR
DIGIT" label on the button. The demo keeps it simpler: the outer ring sets the left pair, the inner knob the right
pair, and ACT/STBY swaps like on the other radios.)

A picture of each panel on the page mirrors its selectors, buttons and all four windows. It follows the real
panel's layout (from product photos and the printed user manual): two identical rows; on the left of each row a
small black selector knob with its seven labels in an arc on its left side (COM1 at the top, then COM2, NAV1,
NAV2, ADF, DME, and XPDR at the bottom); then the ACTIVE and STANDBY windows side by side (the words ACTIVE and
STANDBY are printed once, between the rows); then the silver double knob; and on the far right a white square
ACT/STBY button with a double arrow, also labeled "XPDR DIGIT". The picture is not to scale.

Every picture can be clicked or dragged: click a selector label or drag around the selector knob, click the left
(turn left) or right (turn right) half of the outer ring or the inner knob, or drag around the knob (one click per
20 degrees), and press ACT/STBY. On a real panel's picture this works the pretend radios directly (a web page
can't move the real knobs); the real panel's own controls still win when you use them.

**Display lab:** under each picture, "Display lab" lets you type any value into any of the 22 display bytes and send
it, or step one byte through a range of values (by hand or once a second), so you can see what your own panel does.
"All off" blanks every digit. In code that is `panel.sendRaw(bytes)` (22 bytes, kept on the panel until
`panel.stopRaw()`). "What the panel accepts" lists every message the panel says it can send and receive (its HID
report descriptor, from `HIDDevice.collections`, field by field), and "Read back" asks the panel for its feature
report. The digit encoding is the least certain part of this library (see "Not confirmed yet"), which is why the
lab exists. If you find something, please open an issue with the byte, the value and a photo.

Without a panel the page shows a **pretend panel** you can click or drag. Add `?mock=1` to the address for two
pretend panels behind the Connect button (`&panels=4` for four): the same code path as real panels.

## Install

The package name is **`@avioweave/radio-panel`**. It is plain ES modules with no build step, so you can
also copy the `src/` folder into your project, or install straight from GitHub (it is not on the npm registry yet):

```sh
npm install github:avioweave/radio-panel
```

```js
import { RadioPanels } from '@avioweave/radio-panel';
```

## Connect, show digits, read the knobs

```js
import { RadioPanels } from './src/index.js';

const panels = new RadioPanels();
connectButton.onclick = async () => {               // browsers only show a chooser after a click
  const panel = await panels.connect();             // pick the panel in Chrome's window
  panel.setRow('top', '118.00', '121.50');          // top row: active 118.00, standby 121.50
  panel.setRow('bottom', '362', '');                // bottom row: "  362" and a blank window
  panel.addEventListener('mode', (e) => console.log(e.detail.row, e.detail.mode));          // 'top' 'NAV1'
  panel.addEventListener('knob', (e) => console.log(e.detail.row, e.detail.ring, e.detail.delta));   // 'top' 'outer' 1
  panel.addEventListener('swap', (e) => console.log(e.detail.row, e.detail.pressed));       // 'bottom' true
};
panels.reconnect();                                 // next visit: reopens allowed panels, no clicks at all
```

## API in short

- `new RadioPanels(options)`: finds panels. Options: `reverseKnobs` (flip every knob's direction), `hid` (tests).
  - `connect()` → a `RadioPanel` (shows the chooser; call it from a click)
  - `reconnect()` reopens every panel the site is already allowed to use (also happens by itself when an allowed
    panel is plugged back in)
  - `forget(panel)` / `forgetAll()` disconnect and drop the browser's permission, so the chooser shows again
  - `panels` lists the open panels; events `connect`, `disconnect`, `error`
  - `RadioPanels.support()` → `{ hid, secure }`
- `RadioPanel`: one physical panel.
  - `id` (`panel 1`, `panel 2` …) and `number`
  - `setRow(row, active, standby)`: `row` is `'top'` or `'bottom'`; text for each window, up to five digits of
    `0-9`, space and `-`, and a `.` right after a digit lights that digit's decimal point (`'118.02'`). `''` or
    `null` = blank. Text is lined up on the right. Too long or a letter is an error at once.
  - `setWindows({ topActive, topStandby, bottomActive, bottomStandby })`: any of the four at once
  - `clear()`, `identify(ms = 3000)` (shows the panel's number in every digit), `close()`, `forget()`
  - `sendRaw(bytes)` / `stopRaw()`: for testers, send exactly these 22 bytes (kept until `stopRaw()`)
  - `readSwitches()`: ask the panel where its selectors are (runs by itself in `open()`; see below)
  - `modes` (`{ top, bottom }`, each `null` until the panel first reports), `state`
    `{ top: { mode, swap }, bottom: { mode, swap } }`, `shown` (decoded from the last report the panel accepted,
    for on-page mirrors)
  - events `mode` `{row, mode}`, `knob` `{row, ring: 'inner' | 'outer', delta: +1 | -1}`, `swap` `{row, pressed}`,
    `input` (every raw report), `disconnect`, `error`
  - `userData`: free space for your app
- Calling `setRow()` every frame is fine: one report travels at a time, the newest values win, and a report
  identical to the last one is not sent again.
- `createMockRadioPanels(n, opts)`: pretend panels for tests (`setMode(row, mode)`, `press(row)`, `release(row)`,
  `swap(row)`, `turn(row, ring, steps)`, `raw`, `shown`, `reports`, `unplug`, `plugIn`; options
  `singleReportKnobs` imitates the other knob reporting style described below, `noReadBack` / `readBack` change
  what the pretend panel answers to `readSwitches()`).
- Pure helpers from `protocol.js`: `decodeInput`, `encodeWindow`, `decodeWindow`, `buildReport`, `decodeReport`.

### Knowing the selectors right after connecting

The panel sends a report only when something changes. On the multi panel from the same family, asking the panel
for its feature report (`receiveFeatureReport(0)`) answers with its switch bytes, so the page knows the selector
straight away. **The radio panel does the same** (seen on a real panel: Read back gave `10 01 00`, which is the top
selector on ADF and the bottom on COM2, and both selectors were right on connect). So `open()` asks, and trusts
the answer only if it looks like switch bytes (exactly one position set for each row); then `modes` is known and
`mode` events fire. Otherwise `panel.modes` stays `{ top: null, bottom: null }` until the first touch of any control
(every report carries both selector positions), and the demo says "Turn each mode selector once".

### More than one panel

Every panel is its own `RadioPanel` with its own windows and events, so several panels work at once (one
`connect()` click per panel). There is no pairing step: everything on this panel is one HID device, so one pick in
the chooser is one complete panel.

WebHID gives no serial number, and Chrome lists every radio panel under the same name. So panels are numbered in
the order they open (`panel 1`, `panel 2`, the lowest free number), and `panel.identify()` shows that number in all
its digits for three seconds. After a reload the browser may hand them back in another order; press Identify again.
Picking a panel that is already connected gives a plain "already connected, pick the other one" error.

## Browser support

| Browser | Radio panel (WebHID) |
| --- | --- |
| Chrome, Edge (desktop) | yes |
| Opera and other Chromium browsers | usually |
| Firefox, Safari | no (the demo's pretend panel still works) |

WebHID needs a **secure context**: `https://…` or `http://localhost`, and a click the first time (the browser asks
which device to allow). Chrome hides HID devices whose collections it protects (keyboards, mice, security keys);
whether it lists this panel has not been checked on real hardware.

### macOS

Nothing should need installing: the panel is a standard HID device, which WebHID reads through macOS's own HID
driver. Quit any other program that drives the panel first. (Not yet confirmed on real hardware. fpanels, a Go
library that uses its own USB layer, reports an error on macOS 11.1; WebHID does not use that layer.)

### Windows

The panel is a standard HID device, so WebHID should reach it alongside or without the Logitech software. If the
vendor software is running and keeps writing the display, quit it. (Not yet confirmed on real hardware.)

### Linux

Your user needs permission to open the device. A udev rule, for example `/etc/udev/rules.d/70-radio-panel.rules`:

```
KERNEL=="hidraw*", ATTRS{idVendor}=="06a3", ATTRS{idProduct}=="0d05", MODE="0660", TAG+="uaccess"
```

then `sudo udevadm control --reload` and replug the panel.

## If something looks wrong

- Knobs go the wrong way: `new RadioPanels({ reverseKnobs: true })`.
- One knob click moves two steps, or every other click is lost: please report it with the raw `input` events (the
  two sources describe the knob reports differently; see below).
- Digits stay dark but knobs and buttons work: one project reports that on USB 3 hubs; plug the panel straight into
  the computer.
- Listen to the `input` event to see every raw report while testing.

## How it works (protocol)

The panel is one USB HID device, vendor `0x06A3`, product `0x0D05`, report id 0 throughout.

**Input report** (panel → computer), 3 bytes (tools that include the report id read 4):

| Byte | Bit | Meaning | Sources |
| --- | --- | --- | --- |
| 0 | 0-6 | top selector: COM1, COM2, NAV1, NAV2, ADF, DME, XPDR (exactly one set while it rests on a position) | fpanels, xplane, Bridge |
| 0 | 7 | bottom selector: COM1 | fpanels, xplane, Bridge |
| 1 | 0-5 | bottom selector: COM2, NAV1, NAV2, ADF, DME, XPDR | fpanels, xplane, Bridge |
| 1 | 6 / 7 | ACT/STBY button, top / bottom (1 while held) | fpanels, xplane, Bridge |
| 2 | 0 / 1 | top inner knob: one click clockwise / counter-clockwise | fpanels, xplane, Bridge |
| 2 | 2 / 3 | top outer ring: clockwise / counter-clockwise | fpanels, xplane, Bridge |
| 2 | 4 / 5 | bottom inner knob: clockwise / counter-clockwise | fpanels, xplane, Bridge |
| 2 | 6 / 7 | bottom outer ring: clockwise / counter-clockwise | fpanels, xplane, Bridge |

(fpanels = bjanders fpanels, xplane = saitek-plugin-xplane, Bridge = SaitekBridge-MSFS2024; see Sources.)
Every report carries both selector positions.

**Feature report** (computer → panel; HID SET_REPORT, type feature, report id 0), 22 bytes:

| Bytes | Window | Sources |
| --- | --- | --- |
| 0-4 | top row, active (left), one byte per digit, left to right | fpanels, Bridge (xplane marks its order with "?") |
| 5-9 | top row, standby (right) | fpanels, Bridge (xplane: "?") |
| 10-14 | bottom row, active | fpanels, Bridge (xplane: "?") |
| 15-19 | bottom row, standby | fpanels, Bridge (xplane: "?") |
| 20-21 | 14 one-bit fields plus 2 bits of padding in the panel's own descriptor; nothing known to use them (we send 0) | fpanels, Bridge: 0; xplane: `0xFF 0xFF`; descriptor read from a real panel |

**Digit codes:**

| Byte | Shows | Sources |
| --- | --- | --- |
| `0x00`-`0x09` | digit 0-9 | fpanels, xplane, Bridge |
| `0x0F` | blank | fpanels, Bridge (xplane uses `0xFF`); `0xFF` blank seen on a real panel |
| `0xD0` + digit | that digit with its decimal point lit (`0xD8` = `8.`) | fpanels, xplane, Bridge |
| `0xE0`-`0xEF` | dash / minus (any low hex digit) | fpanels ("1110xxxx"); **seen on a real panel**, in all four windows |
| other high hex digit | only the low hex digit counts: `0x13` shows `3` | **seen on a real panel** stepping through the values (same as the multi panel) |

Decimal points (`0xD0`-`0xD9`) and dashes work in all four windows, top and bottom, active and standby (seen on a
real panel).

**Brightness:** there is no brightness setting (nothing in the panel's descriptor for it). On a real panel the
digits look brighter when fewer segments are lit at once, and dimmer when many are, as if the LEDs share a fixed
amount of power. That's the panel's electronics, not something a program can change; a dash or a `1` will simply
look brighter than `8.8.8.8.8.`.

So on the radio panel the high hex digit picks the extra: `D` adds the decimal point, `E` makes a dash, anything
else adds nothing. This differs from the multi panel, where a *low* hex digit of `E` was the dash (bottom row only).

Example from SaitekBridge: `118.25` → `01 01 D8 02 05`. With hidapi-style tools the buffer is 23 bytes because the
report id `0x00` goes first; in WebHID it is `device.sendFeatureReport(0, twentyTwoBytes)`. The library sends as many
bytes as the panel's HID descriptor declares (22 per the sources).

### What the panel says about itself (seen on a real panel)

Chrome's view of the panel's HID report descriptor ("Ask the panel" in the Display lab):

```
Logitech Flight Radio Panel  vendor 0x06a3 product 0x0d05
collection: usage page 0x0001, usage 0x0000
  in (panel -> computer): report id 0, 3 bytes
    bits 0-23: 24x1 bits, data, usages 0x00090001-0x00090018
  feature (both ways): report id 0, 22 bytes
    bits 0-159: 20x8 bits, data, usages 0x00010001-0x00010014
    bits 160-173: 14x1 bits, data, usages 0x00090001-0x0009000e
    bits 174-175: 1x2 bits, PADDING (constant), no usage
```

In plain words: the panel sends 3 bytes of 24 on/off switches (the 14 selector positions, 2 buttons and 8 knob
directions, which fills all 24); it takes 22 bytes back: 20 digit bytes (one per digit, four windows of five) and
then 14 on/off fields and 2 padding bits. The descriptor doesn't say what the 14 fields do; their count matches the
14 selector positions, the same pattern as the multi panel, whose extra bits did nothing visible. The pretend panel
now answers with this same descriptor.

### Where the sources agree and where they don't

- Input bits, the window order, digit codes 0-9, the `0xD0` decimal point and the 22-byte report: all three agree
  (saitek-plugin-xplane marks its window order with question marks; the other two state it plainly).
- **Blank:** `0x0F` in fpanels and SaitekBridge, `0xFF` in saitek-plugin-xplane. Both blank a digit; we send `0x0F`.
- **The last two bytes:** fpanels says they must be sent (zero) for the display to work on Windows; SaitekBridge
  sends zero; saitek-plugin-xplane lists `0xFF 0xFF`. We send zero.
- **Knob reports:** SaitekBridge says each click sends a report with the knob's bit set, then one with it cleared;
  saitek-plugin-xplane says one report per click. The library counts a click when a knob bit appears, or when it is
  still set in a report where nothing else changed (the panel only reports changes, so a repeated report means
  another click). That counts correctly under both descriptions; the unit tests check both. Real hardware decides.
- **Dash:** only fpanels describes one (`1110xxxx`), and the real panel agrees (`0xE0` showed `-`). The library sends `0xE0` for `-`; nothing in the demo uses it.

### Not confirmed yet (needs the real panel)

- Which of the two knob report styles (above) the panel uses (the library handles both, and counting worked on the real panel).

### Sources

Reimplemented from the documented behavior below; no code was copied from any of them, and only their documentation
was read. Read on 2026-12-27.

- Björn Andersson (bjanders), **fpanels** ([GitHub](https://github.com/bjanders/fpanels), MIT): `README.adoc`,
  "Flight radio panel" section: USB id, input bits, the 22-byte display message, digit, blank, decimal point and dash
  codes.
- Joseph D Poirier, **saitek-plugin-xplane** ([GitHub](https://github.com/saitek-xplane/saitek-plugin-xplane),
  BSD-3-Clause): `panel_info.txt`, "Radio Panel" section: input bits, message counts, window order, `0xD0` decimal
  point, `0xFF` blank and trailing bytes.
- agentkyo, **SaitekBridge-MSFS2024** ([GitHub](https://github.com/agentkyo/SaitekBridge-MSFS2024), MIT):
  `docs/PROTOCOL.md` (same layout, stated as verified on real hardware by its author; the `118.25` example; the
  USB 3 hub note) and its README (how it maps each radio to the knobs). Its README says its author cross-checked
  against other projects; we read none of those projects.
- Saitek, **Pro Flight Radio Panel user manual** (2009, for example the copy at
  [manualzilla](https://manualzilla.com/doc/6303227/manual-pro-flight-radio-panel)): the layout (selector on the
  left, windows, double knob and ACT/STBY button on the right, "XPDR DIGIT"), and that the outer ring makes whole
  steps and the inner knob the decimals. Only facts were taken; no text or pictures were copied.
- Product photo on [my737NG](https://my737ng.com/hardware/saitek/saitek-pro-flight-radio-panel), used only to
  describe the layout in words and draw our own picture.
- Logitech support, [Flight Radio Panel Technical Specifications](https://support.logi.com/hc/en-us/articles/360023462933)
  (model J-U0010, `VID_06A3&PID_0D05`, USB 2.0 full speed), and iFixit's device page (M/N JU0022).
- Chrome for Developers, [Connecting to uncommon HID devices](https://developer.chrome.com/docs/capabilities/hid)
  (WebHID, feature reports, protected collections).

Background for "Never flown?" and the demo's tuning ranges (public domain US government works, plus one
encyclopedia article):

- FAA, [Pilot's Handbook of Aeronautical Knowledge, chapter 16: Navigation](https://www.faa.gov/regulationspolicies/handbooksmanuals/aviation/phak/chapter-16-navigation)
  (VOR band 108.0-117.95 MHz, DME distance in nautical miles and ground speed in knots, ADF and NDBs).
- FAA, [AIP ENR 4.1 Navigation Aids](https://www.faa.gov/air_traffic/publications/atpubs/aip_html/part2_enr_section_4.1.html)
  (NDB range 190-1750 kHz per ICAO Annex 10).
- FAA, [Aeronautical Information Manual 4-1-20, Transponder Operation](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap4_section_1.html)
  (4096 four-digit codes, 1200 for VFR, 7500 / 7600 / 7700).
- Wikipedia, [Airband](https://en.wikipedia.org/wiki/Airband) (CC BY-SA; voice channels 118-136.975 MHz in 25 kHz
  steps).

## Tests

```sh
node --test test/                 # library and demo radio logic against mock panels (no hardware, no browser)
node test/browser-demo.mjs URL    # demo page smoke test with Playwright (clicks the pictures)
```

## License

MIT, see [LICENSE](LICENSE).
