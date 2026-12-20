/**
 * Global prayer field: the prayer conditions of the whole Earth on a latitude/longitude grid.
 *
 * Why a plain grid: every prayer event at a place is "the Sun reaches altitude h before or after its transit".
 * With the Sun's declination and equation of time taken at each column's own transit, an event is one acos per
 * cell, so a 1° grid (64,800 cells) takes a few tens of milliseconds and needs no index structure. H3 or S2
 * cells would add a dependency and buy nothing: the field is smooth, the renderer samples it as a texture, and
 * equal-area cells do not matter for a picture. See docs/wave/PHASE_3_PRAYER_INTELLIGENCE.md.
 *
 * What a field holds: for each cell, the minutes from that column's solar transit to each event of its solar
 * day. Those offsets change by well under a minute an hour, so one field stays valid for hours; the state at
 * any instant is a subtraction, not a new astronomical calculation. Prayer math and drawing therefore run at
 * different rates: the field every few hours, the states every few seconds, the screen every frame.
 *
 * The same high-latitude rules, Asr factors, method offsets and interval rules as the personal schedule
 * (adhan-js) are applied, so the global picture and a city's timetable agree to within a minute or two away
 * from the polar circles. The tests check that against adhan-js and against praytimes.org.
 */
import { methodParameters, type HighLatitude, type Madhhab, type MethodId, type PrayerSettings, DEFAULT_PRAYER_SETTINGS } from '../prayer';
import { HORIZON, RAD, solarTransit, sunPosition } from './solar';

export interface GridSpec {
  cols: number;
  rows: number;
}

/** Grid sizes by use: distant globe, continent view and close exploration. */
export const GRID = {
  coarse: { cols: 120, rows: 60 },
  medium: { cols: 240, rows: 120 },
  fine: { cols: 360, rows: 180 },
} as const satisfies Record<string, GridSpec>;
export type GridLevel = keyof typeof GRID;

/** The events stored for each cell, in this order. */
export const EVENT = { fajr: 0, sunrise: 1, dhuhr: 2, asr: 3, sunset: 4, maghrib: 5, isha: 6, lastThird: 7 } as const;
export type GridEvent = keyof typeof EVENT;
const EVENTS = 8;

/** Cell flags. */
export const FLAG = { polarDay: 1, polarNight: 2, fajrRule: 4, ishaRule: 8 } as const;

/** The calculation profile the global picture uses. It is separate from the person's own schedule. */
export interface GlobalProfile {
  method: Exclude<MethodId, 'MoonsightingCommittee'>;
  madhab: Madhhab;
  highLatitude: HighLatitude;
}

/**
 * The reference profile: Muslim World League angles, the standard Asr and adhan-js's recommended
 * high-latitude rule. One profile for the whole Earth keeps the bands continuous; local mosques may differ.
 */
export const REFERENCE_PROFILE: GlobalProfile = { method: 'MuslimWorldLeague', madhab: 'shafi', highLatitude: 'auto' };

export const profileKey = (p: GlobalProfile, extra = '') => `${p.method}|${p.madhab}|${p.highLatitude}${extra ? `|${extra}` : ''}`;

export interface GlobalField {
  spec: GridSpec;
  /** UTC milliseconds the field was computed around. */
  basis: number;
  key: string;
  /** For each column, minutes from `basis` to the solar transit nearest it. */
  transit: Float64Array;
  /** cells × 8 minutes from the column's transit to each event (see EVENT); NaN when the event does not occur. */
  offsets: Float32Array;
  flags: Uint8Array;
  /** How long the computation took, in milliseconds. */
  computeMs: number;
}

/** Longitude and latitude of a cell's centre. */
export const cellLongitude = (spec: GridSpec, col: number) => -180 + ((col + 0.5) * 360) / spec.cols;
export const cellLatitude = (spec: GridSpec, row: number) => 90 - ((row + 0.5) * 180) / spec.rows;

/** The cell containing a point. Longitude wraps; latitude is clamped. */
export function cellAt(spec: GridSpec, latitude: number, longitude: number): { col: number; row: number; index: number } {
  const lon = ((((longitude + 180) % 360) + 360) % 360) / 360;
  const col = Math.min(spec.cols - 1, Math.floor(lon * spec.cols));
  const row = Math.max(0, Math.min(spec.rows - 1, Math.floor(((90 - latitude) / 180) * spec.rows)));
  return { col, row, index: row * spec.cols + col };
}

interface Resolved {
  fajrAngle: number;
  ishaAngle: number;
  ishaInterval: number;
  maghribAngle: number;
  adjust: { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number };
  asrFactor: 1 | 2;
  highLatitude: HighLatitude;
}

function resolve(profile: GlobalProfile, custom?: PrayerSettings['custom']): Resolved {
  const p = methodParameters({ ...DEFAULT_PRAYER_SETTINGS, method: profile.method, custom });
  return {
    fajrAngle: p.fajrAngle,
    ishaAngle: p.ishaAngle,
    ishaInterval: p.ishaInterval,
    maghribAngle: p.maghribAngle ?? 0,
    adjust: { ...p.methodAdjustments },
    asrFactor: profile.madhab === 'hanafi' ? 2 : 1,
    highLatitude: profile.highLatitude,
  };
}

/** Night portions of the high-latitude rules, as adhan-js defines them. 'auto' follows adhan-js's recommendation. */
function portions(rule: HighLatitude, latitude: number, r: Resolved): [number, number] {
  const effective = rule === 'auto' ? (latitude > 48 ? 'seventh' : 'middle') : rule;
  if (effective === 'seventh') return [1 / 7, 1 / 7];
  if (effective === 'angle') return [r.fajrAngle / 60, r.ishaAngle / 60];
  return [0.5, 0.5];
}

/**
 * A field computed in steps, so a large grid never blocks the interface: call `step` from timers or idle
 * callbacks until it returns true. `field` is complete only then.
 */
export function fieldJob(spec: GridSpec, basis: number, profile: GlobalProfile, options: { custom?: PrayerSettings['custom']; ramadan?: boolean } = {}) {
  const r = resolve(profile, options.custom);
  const cells = spec.cols * spec.rows;
  const transit = new Float64Array(spec.cols);
  const sinD = new Float64Array(spec.cols);
  const cosD = new Float64Array(spec.cols);
  const decl = new Float64Array(spec.cols);
  for (let c = 0; c < spec.cols; c++) {
    const t = solarTransit(cellLongitude(spec, c), basis);
    transit[c] = (t - basis) / 60_000;
    const d = sunPosition(t).declination;
    decl[c] = d;
    sinD[c] = Math.sin(d * RAD);
    cosD[c] = Math.cos(d * RAD);
  }
  const field: GlobalField = {
    spec,
    basis,
    key: profileKey(profile, options.ramadan ? 'ramadan' : ''),
    transit,
    offsets: new Float32Array(cells * EVENTS),
    flags: new Uint8Array(cells),
    computeMs: 0,
  };
  const sinHorizon = Math.sin(HORIZON * RAD);
  const sinFajr = Math.sin(-r.fajrAngle * RAD);
  const sinIsha = Math.sin(-r.ishaAngle * RAD);
  const sinMaghrib = Math.sin(-r.maghribAngle * RAD);
  const interval = r.ishaInterval > 0 ? r.ishaInterval + (options.ramadan && profile.method === 'UmmAlQura' ? 30 : 0) : 0;
  let row = 0;
  let spent = 0;
  const step = (rowsPerStep = spec.rows): boolean => {
    const begin = Date.now();
    const end = Math.min(spec.rows, row + rowsPerStep);
    for (; row < end; row++) {
      const lat = cellLatitude(spec, row);
      const sinP = Math.sin(lat * RAD);
      const cosP = Math.cos(lat * RAD);
      const [pf, pi] = portions(r.highLatitude, lat, r);
      for (let c = 0; c < spec.cols; c++) {
        const cell = row * spec.cols + c;
        const o = cell * EVENTS;
        const a = sinP * sinD[c]!;
        const b = cosP * cosD[c]!;
        const hour = (sinAlt: number) => {
          const x = (sinAlt - a) / b;
          return x >= -1 && x <= 1 ? (Math.acos(x) / RAD) * 4 : Number.NaN;
        };
        const half = hour(sinHorizon);
        const asrAlt = Math.atan(1 / (r.asrFactor + Math.tan(Math.abs(lat - decl[c]!) * RAD)));
        const asr = hour(Math.sin(asrAlt));
        const off = field.offsets;
        off[o + EVENT.dhuhr] = r.adjust.dhuhr;
        off[o + EVENT.asr] = asr + r.adjust.asr;
        if (!(half === half)) {
          // Polar day or night: no sunrise or sunset, so nothing that depends on them is drawn.
          field.flags[cell] = a > 0 ? FLAG.polarDay : FLAG.polarNight;
          off[o + EVENT.fajr] = Number.NaN;
          off[o + EVENT.sunrise] = Number.NaN;
          off[o + EVENT.sunset] = Number.NaN;
          off[o + EVENT.maghrib] = Number.NaN;
          off[o + EVENT.isha] = Number.NaN;
          off[o + EVENT.lastThird] = Number.NaN;
          continue;
        }
        let flags = 0;
        const sunrise = -half;
        const sunset = half;
        const night = 1440 - 2 * half;
        let fajr = -hour(sinFajr);
        const safeFajr = sunrise - pf * night;
        if (!(fajr === fajr) || safeFajr > fajr) {
          fajr = safeFajr;
          flags |= FLAG.fajrRule;
        }
        let isha: number;
        if (interval > 0) isha = sunset + interval;
        else {
          isha = hour(sinIsha);
          const safeIsha = sunset + pi * night;
          if (!(isha === isha) || safeIsha < isha) {
            isha = safeIsha;
            flags |= FLAG.ishaRule;
          }
        }
        let maghrib = sunset;
        if (r.maghribAngle) {
          const angle = hour(sinMaghrib);
          if (angle === angle && angle > sunset && angle < isha) maghrib = angle;
        }
        fajr += r.adjust.fajr;
        maghrib += r.adjust.maghrib;
        isha += r.adjust.isha;
        off[o + EVENT.fajr] = fajr;
        off[o + EVENT.sunrise] = sunrise + r.adjust.sunrise;
        off[o + EVENT.sunset] = sunset;
        off[o + EVENT.maghrib] = maghrib;
        off[o + EVENT.isha] = isha;
        // The last third of the night that ends at this Fajr began a third of the night before it.
        off[o + EVENT.lastThird] = fajr - (fajr + 1440 - maghrib) / 3;
        field.flags[cell] = flags;
      }
    }
    spent += Date.now() - begin;
    field.computeMs = spent;
    return row >= spec.rows;
  };
  return { field, step };
}

/** A whole field at once. Fine for tests and small grids; the app uses `fieldJob` for large ones. */
export function computeField(spec: GridSpec, basis: number, profile: GlobalProfile = REFERENCE_PROFILE, options?: Parameters<typeof fieldJob>[3]) {
  const job = fieldJob(spec, basis, profile, options);
  job.step();
  return job.field;
}

/** True while a field still describes `utc` well: within six hours of its basis (declination drifts ≤ 0.2°). */
export const fieldFresh = (field: GlobalField, utc: number) => Math.abs(utc - field.basis) <= 6 * 3_600_000;

// ------------------------------------------------------------------ states

/** Minutes into the solar day at a column: 0 at transit, wrapped to [-720, 720). */
export function solarMinutes(field: GlobalField, col: number, utc: number): number {
  const m = (utc - field.basis) / 60_000 - field.transit[col]!;
  return ((((m + 720) % 1440) + 1440) % 1440) - 720;
}

/** Minutes since the most recent occurrence of an event, in [0, 1440). NaN when it does not occur. */
export function minutesSince(field: GlobalField, cell: number, utc: number, event: GridEvent): number {
  const off = field.offsets[cell * EVENTS + EVENT[event]]!;
  if (!(off === off)) return Number.NaN;
  const m = solarMinutes(field, cell % field.spec.cols, utc);
  return (((m - off) % 1440) + 1440) % 1440;
}

/** The calculated prayer periods, in the order they begin. 'sunrise' is the forenoon, when no obligatory prayer begins. */
export const PERIODS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Period = (typeof PERIODS)[number];

/** The period a cell is in: the most recent event to have begun. 'unavailable' near the poles when sunrise or sunset is missing. */
export function periodAt(field: GlobalField, cell: number, utc: number): Period | 'unavailable' {
  if (field.flags[cell]! & (FLAG.polarDay | FLAG.polarNight)) return 'unavailable';
  let best: Period | 'unavailable' = 'unavailable';
  let least = Infinity;
  for (const p of PERIODS) {
    const since = minutesSince(field, cell, utc, p);
    if (since < least) {
      least = since;
      best = p;
    }
  }
  return best;
}

export type GlobalLayer = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | 'lastThird' | 'morning' | 'evening' | 'suhoor' | 'iftar';

/** One layer's window, as events and minute shifts. Application windows are marked; prayer windows are not. */
export interface LayerWindow {
  start: GridEvent;
  startShift?: number;
  /** End event, or a fixed length in minutes. */
  end: GridEvent | number;
  /** The window is an application setting (a reminder or session window), not the span of a prayer's time. */
  application: boolean;
}

export interface LayerOptions {
  morning?: 'fajr-sunrise' | 'fajr-dhuhr';
  evening?: 'asr-maghrib' | 'asr-isha' | 'maghrib-isha';
}

export function layerWindow(layer: GlobalLayer, options: LayerOptions = {}): LayerWindow {
  switch (layer) {
    case 'fajr':
      return { start: 'fajr', end: 'sunrise', application: false };
    case 'sunrise':
      return { start: 'sunrise', end: 20, application: false };
    case 'dhuhr':
      return { start: 'dhuhr', end: 'asr', application: false };
    case 'asr':
      return { start: 'asr', end: 'maghrib', application: false };
    case 'maghrib':
      return { start: 'maghrib', end: 'isha', application: false };
    case 'isha':
      return { start: 'isha', end: 'fajr', application: false };
    case 'lastThird':
      return { start: 'lastThird', end: 'fajr', application: false };
    case 'morning':
      return { start: 'fajr', end: options.morning === 'fajr-dhuhr' ? 'dhuhr' : 'sunrise', application: true };
    case 'evening':
      return options.evening === 'maghrib-isha'
        ? { start: 'maghrib', end: 'isha', application: true }
        : { start: 'asr', end: options.evening === 'asr-isha' ? 'isha' : 'maghrib', application: true };
    case 'suhoor':
      return { start: 'fajr', startShift: -60, end: 'fajr', application: true };
    case 'iftar':
      return { start: 'maghrib', end: 30, application: true };
  }
}

/** Cell state codes written by `layerStates`. */
export const STATE = { outside: 0, approaching: 1, entered: 2, unavailable: 3 } as const;

/**
 * Fills, for every cell, the layer's state at `utc` and the signed minutes from the start of its window
 * (negative before, positive after, wrapped to [-720, 720)). The signed minutes are what the boundaries are
 * traced on; the states are what the regions are coloured by.
 */
export function layerStates(
  field: GlobalField,
  utc: number,
  layer: GlobalLayer,
  approachMinutes: number,
  out: { state: Uint8Array; minutes: Float32Array; elapsed: Float32Array },
  options?: LayerOptions,
): void {
  const w = layerWindow(layer, options);
  const { cols, rows } = field.spec;
  const s = EVENT[w.start];
  const shift = w.startShift ?? 0;
  const fixed = typeof w.end === 'number' ? w.end : -1;
  const e = typeof w.end === 'number' ? -1 : EVENT[w.end];
  const approach = Math.max(0, approachMinutes);
  for (let c = 0; c < cols; c++) {
    const m = solarMinutes(field, c, utc);
    for (let r = 0; r < rows; r++) {
      const cell = r * cols + c;
      const o = cell * EVENTS;
      const start = field.offsets[o + s]! + shift;
      let length = fixed;
      if (e >= 0) {
        const end = field.offsets[o + e]!;
        length = ((((end - start) % 1440) + 1440) % 1440) || 1440;
      }
      if (!(start === start) || !(length === length)) {
        out.state[cell] = STATE.unavailable;
        out.minutes[cell] = Number.NaN;
        out.elapsed[cell] = Number.NaN;
        continue;
      }
      const since = (((m - start) % 1440) + 1440) % 1440;
      out.minutes[cell] = since < 720 ? since : since - 1440;
      out.elapsed[cell] = since < length ? since / length : Number.NaN;
      out.state[cell] = since < length ? STATE.entered : since >= 1440 - approach ? STATE.approaching : STATE.outside;
    }
  }
}

/** The per-cell `period` codes (index into PERIODS, 255 unavailable) and minutes since that period began. */
export function periodStates(field: GlobalField, utc: number, out: { period: Uint8Array; since: Float32Array }): void {
  const { cols, rows } = field.spec;
  const order = PERIODS.map((p) => EVENT[p]);
  for (let c = 0; c < cols; c++) {
    const m = solarMinutes(field, c, utc);
    for (let r = 0; r < rows; r++) {
      const cell = r * cols + c;
      if (field.flags[cell]! & (FLAG.polarDay | FLAG.polarNight)) {
        out.period[cell] = 255;
        out.since[cell] = Number.NaN;
        continue;
      }
      let best = 255;
      let least = Infinity;
      for (let i = 0; i < order.length; i++) {
        const off = field.offsets[cell * EVENTS + order[i]!]!;
        if (!(off === off)) continue;
        const since = (((m - off) % 1440) + 1440) % 1440;
        if (since < least) {
          least = since;
          best = i;
        }
      }
      out.period[cell] = best;
      out.since[cell] = best === 255 ? Number.NaN : least;
    }
  }
}

/** Share of the given places (by count, not population) whose cell is in a layer's window. */
export function coverage(field: GlobalField, utc: number, layer: GlobalLayer, places: readonly { lat: number; lng: number }[], options?: LayerOptions): number {
  if (!places.length) return 0;
  const w = layerWindow(layer, options);
  let inside = 0;
  for (const p of places) {
    const { index } = cellAt(field.spec, p.lat, p.lng);
    const start = field.offsets[index * EVENTS + EVENT[w.start]]! + (w.startShift ?? 0);
    const end = typeof w.end === 'number' ? start + w.end : field.offsets[index * EVENTS + EVENT[w.end]]!;
    if (!(start === start) || !(end === end)) continue;
    const length = ((((end - start) % 1440) + 1440) % 1440) || 1440;
    const m = solarMinutes(field, index % field.spec.cols, utc);
    if ((((m - start) % 1440) + 1440) % 1440 < length) inside++;
  }
  return inside / places.length;
}

/** The event times of one cell, as UTC instants of the solar day nearest `utc`. For inspection and tests. */
export function cellTimes(field: GlobalField, latitude: number, longitude: number, utc: number) {
  const { index, col, row } = cellAt(field.spec, latitude, longitude);
  const m = solarMinutes(field, col, utc);
  const transit = utc - m * 60_000;
  const out = {} as Record<GridEvent, Date | null>;
  for (const [name, i] of Object.entries(EVENT) as [GridEvent, number][]) {
    const off = field.offsets[index * EVENTS + i]!;
    out[name] = off === off ? new Date(Math.round(transit + off * 60_000)) : null;
  }
  return { cell: index, col, row, latitude: cellLatitude(field.spec, row), longitude: cellLongitude(field.spec, col), transit: new Date(Math.round(transit)), flags: field.flags[index]!, times: out };
}
