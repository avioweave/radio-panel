// radios.js - a pretend radio stack for the demo: two COM radios, two NAV radios, an ADF, a DME and a
// transponder. Pure functions (no browser APIs), so the unit tests can check the frequency stepping.
//
// Frequencies are kept as whole kilohertz (122800 = 122.800 MHz) so there are no floating-point surprises.
// Each radio has an ACTIVE value (the one in use) and a STANDBY value (the one you are dialing); the ACT/STBY
// button swaps them, just like the radios in a real cockpit.

// The real-world tuning ranges (US/ICAO), simplified:
export const COM = { min: 118000, max: 136975, step: 25 };    // voice radios, 25 kHz channels
export const NAV = { min: 108000, max: 117950, step: 50 };    // VOR / ILS navigation receivers, 50 kHz channels
export const ADF = { min: 190, max: 1750 };                   // ADF receiver, whole kHz (AM radio band and NDBs)

export function createRadioStack() {
  return {
    COM1: { active: 122800, standby: 118000 },
    COM2: { active: 124350, standby: 121900 },
    NAV1: { active: 110500, standby: 113900 },
    NAV2: { active: 108200, standby: 115800 },
    ADF: { active: 362, standby: 1250 },
    XPDR: { active: 0o1200, standby: 0o1200 },                // squawk codes are octal: digits 0-7 only
    // DME: read-only. A pretend airplane flies past the station tuned on NAV1 at a steady ground speed.
    DME: { distance: 24.0, speed: 120, closing: true },
  };
}

const wrap = (v, lo, hi) => lo + ((((v - lo) % (hi - lo + 1)) + (hi - lo + 1)) % (hi - lo + 1));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// One click of a knob ring on a radio. ring 'outer' = coarse, 'inner' = fine; delta +1 clockwise, -1 the other way.
// Like most real radios, the knobs change the STANDBY value; the active one only changes when you swap.
export function turnKnob(stack, mode, ring, delta) {
  const r = stack[mode];
  if (!r || mode === 'DME') return;                             // DME only shows numbers, nothing to tune
  if (mode === 'COM1' || mode === 'COM2' || mode === 'NAV1' || mode === 'NAV2') {
    const band = mode.startsWith('COM') ? COM : NAV;
    let mhz = Math.floor(r.standby / 1000), khz = r.standby % 1000;
    // outer ring: whole megahertz, wrapping from the top of the band to the bottom
    if (ring === 'outer') mhz = wrap(mhz + delta, band.min / 1000, Math.floor(band.max / 1000));
    // inner ring: one channel; it wraps inside the megahertz (.975 -> .000) without carrying, like real radios
    else khz = wrap(khz / band.step + delta, 0, 1000 / band.step - 1) * band.step;   // counted in channels
    r.standby = mhz * 1000 + khz;
  } else if (mode === 'ADF') {
    r.standby = clamp(r.standby + delta * (ring === 'outer' ? 100 : 1), ADF.min, ADF.max);
  } else if (mode === 'XPDR') {
    // four octal digits = two pairs of 00-77; outer ring sets the left pair, inner ring the right pair
    let left = r.standby >> 6, right = r.standby & 0o77;
    if (ring === 'outer') left = wrap(left + delta, 0, 0o77); else right = wrap(right + delta, 0, 0o77);
    r.standby = (left << 6) | right;
  }
}

/**
 * What one click of each ring does in a selector position, as short words for the picture, or null when the knob
 * does nothing there (DME only shows numbers). The PANEL has no limits of its own: it only reports clicks, and the
 * program decides what a click means and where a value stops or wraps. These are the demo's choices.
 */
export function knobSteps(mode) {
  switch (mode) {
    case 'COM1': case 'COM2': return { outer: '1 MHz', inner: '25 kHz' };
    case 'NAV1': case 'NAV2': return { outer: '1 MHz', inner: '50 kHz' };
    case 'ADF': return { outer: '100 kHz', inner: '1 kHz' };
    case 'XPDR': return { outer: 'left 2 digits', inner: 'right 2 digits' };
    default: return null;
  }
}

/** ACT/STBY: swap the active and standby values of that radio. */
export function swap(stack, mode) {
  const r = stack[mode];
  if (!r || mode === 'DME') return;
  [r.active, r.standby] = [r.standby, r.active];
}

/** Move the pretend airplane `dt` seconds (only the DME reading changes). */
export function step(stack, dt) {
  const d = stack.DME;
  d.distance += (d.closing ? -1 : 1) * d.speed * dt / 3600;
  if (d.distance <= 0) { d.distance = -d.distance; d.closing = false; }   // flew over the station, now going away
  if (d.distance >= 40) d.closing = true;                                 // turn around and come back
}

// ---------------------------------------------------------------- what to show
// The panel has 5 digits per window. 118.025 MHz needs six, so the last digit is dropped ("118.02"): many real
// 25 kHz radios show it the same way.
export const formatCom = (khz) => `${Math.floor(khz / 1000)}.${String(khz % 1000).padStart(3, '0').slice(0, 2)}`;
export const formatNav = formatCom;                               // 110.500 -> "110.50"
export const formatAdf = (khz) => String(khz);                    // "362", "1250"
export const formatSquawk = (code) => code.toString(8).padStart(4, '0');   // 0o1200 -> "1200"

/** The two windows of one row for a selector position: [active, standby] as text for panel.setRow(). */
export function displayFor(stack, mode) {
  const r = stack[mode];
  switch (mode) {
    case 'COM1': case 'COM2': return [formatCom(r.active), formatCom(r.standby)];
    case 'NAV1': case 'NAV2': return [formatNav(r.active), formatNav(r.standby)];
    case 'ADF': return [formatAdf(r.active), formatAdf(r.standby)];
    case 'XPDR': return [formatSquawk(r.active), formatSquawk(r.standby)];
    case 'DME': return [Math.min(r.distance, 999.9).toFixed(1), String(Math.round(r.speed))];   // nm | knots
    default: return ['', ''];                                    // selector not reported yet: blank
  }
}
