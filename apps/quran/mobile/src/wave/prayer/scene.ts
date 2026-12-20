/**
 * Turns the global prayer field into what the globe draws: a colour texture laid over the Earth (regions)
 * and lines where a prayer time has just begun (boundaries). Pure and synchronous, so it can be tested and
 * timed; the hook in ./engine.ts decides when to run it.
 *
 * Every pixel and every line comes from the field's calculated times. Nothing here represents people.
 */
import {
  cellAt,
  contours,
  EVENT,
  FLAG,
  layerWindow,
  simplify,
  worldCities,
  type GlobalField,
  type GlobalLayer,
  type GridEvent,
  type LayerOptions,
} from '@noor/lifestyle';
import type { PrayerFieldTexture, PrayerGeometry } from '../globe/contract';
import type { PrayerLayerChoice } from '../types';

/** The colour of each layer: soft gold Fajr, ivory Dhuhr, amber Asr, sunset Maghrib, indigo Isha, violet night. */
export const LAYER_COLOR: Record<GlobalLayer, string> = {
  fajr: '#FFC371',
  sunrise: '#FFE2A6',
  dhuhr: '#FFF3D1',
  asr: '#E8A15A',
  maghrib: '#FF7E57',
  isha: '#6E6BF2',
  lastThird: '#9A7CFF',
  morning: '#FFF1C4',
  evening: '#CFC2FF',
  suhoor: '#5FD9AE',
  iftar: '#F2CF72',
};

/** Line colours, a little lighter than the regions so they read against them. Asr's line carries the emerald accent. */
export const LINE_COLOR: Record<GlobalLayer, string> = {
  ...LAYER_COLOR,
  fajr: '#FFD89A',
  asr: '#7FE0B8',
  isha: '#F4EBDD',
  lastThird: '#C9B8FF',
};

export type ResolvedLayer = GlobalLayer | 'all' | 'none';

/** 'auto' shows every prayer, so the default view always says something about the whole Earth. */
export const resolveLayer = (choice: PrayerLayerChoice): ResolvedLayer => (choice === 'auto' ? 'all' : choice);

export interface PrayerView extends LayerOptions {
  layer: ResolvedLayer;
  intensity: number;
  regions: boolean;
  boundaries: boolean;
  upcoming: boolean;
  approachMinutes: number;
  reduced: boolean;
  /** Lines are thinned to this many degrees. */
  tolerance?: number;
}

export interface PrayerScene {
  field: PrayerFieldTexture;
  overlays: PrayerGeometry[];
  /** Listed places, by count, inside each window now. A share of places, never of people. */
  cities: { inside: number; approaching: number; total: number };
  composeMs: number;
}

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

const PERIOD_EVENTS: { layer: GlobalLayer; event: GridEvent; alpha: number }[] = [
  { layer: 'fajr', event: 'fajr', alpha: 0.34 },
  { layer: 'sunrise', event: 'sunrise', alpha: 0 },
  { layer: 'dhuhr', event: 'dhuhr', alpha: 0.15 },
  { layer: 'asr', event: 'asr', alpha: 0.22 },
  { layer: 'maghrib', event: 'maghrib', alpha: 0.34 },
  { layer: 'isha', event: 'isha', alpha: 0.3 },
];
const STRIDE = 8;
const wrap = (v: number) => (((v % 1440) + 1440) % 1440);

let version = 0;

/** Signed minutes since an event at every cell, wrapped to [-720, 720): what the boundary lines are traced on. */
function signedSince(field: GlobalField, utc: number, event: number, shift: number, out: Float32Array) {
  const { cols, rows } = field.spec;
  for (let c = 0; c < cols; c++) {
    const m = (utc - field.basis) / 60_000 - field.transit[c]!;
    for (let r = 0; r < rows; r++) {
      const cell = r * cols + c;
      const off = field.offsets[cell * STRIDE + event]! + shift;
      if (!(off === off)) {
        out[cell] = Number.NaN;
        continue;
      }
      const since = wrap(m - off);
      out[cell] = since < 720 ? since : since - 1440;
    }
  }
}

function lines(field: GlobalField, values: Float32Array, level: number, kind: GlobalLayer, color: string, width: number, opacity: number, view: PrayerView): PrayerGeometry[] {
  return contours(field.spec, values, level)
    .filter((c) => c.points.length > 3)
    .map((c) => ({
      kind,
      path: simplify(c.points, view.tolerance ?? 0.08),
      shape: 'curve' as const,
      width,
      color,
      opacity,
      travelSeconds: view.reduced ? undefined : 40,
    }));
}

/** Builds the texture and lines for one instant. `scratch` arrays are reused between calls when sizes match. */
export function composeScene(field: GlobalField, utc: number, view: PrayerView, scratch?: { a?: Float32Array; b?: Float32Array }): PrayerScene {
  const begin = Date.now();
  const { cols, rows } = field.spec;
  const cells = cols * rows;
  const pixels = new Uint8Array(cells * 4);
  const a = scratch?.a?.length === cells ? scratch.a : new Float32Array(cells);
  const b = scratch?.b?.length === cells ? scratch.b : new Float32Array(cells);
  if (scratch) {
    scratch.a = a;
    scratch.b = b;
  }
  const overlays: PrayerGeometry[] = [];
  const intensity = Math.max(0, Math.min(1, view.intensity));
  const put = (cell: number, color: [number, number, number], alpha: number) => {
    const k = Math.max(0, Math.min(1, alpha * intensity));
    const o = cell * 4;
    // Premultiplied, so the GPU's filtering blends edges without dark fringes.
    pixels[o] = Math.round(color[0] * k);
    pixels[o + 1] = Math.round(color[1] * k);
    pixels[o + 2] = Math.round(color[2] * k);
    pixels[o + 3] = Math.round(255 * k);
  };
  const grey: [number, number, number] = [190, 200, 215];
  // Places where the sun does not rise or set get rings of light and shade, so they read without relying on colour.
  const polar = (cell: number) => put(cell, grey, Math.floor(cell / cols / 2) % 2 ? 0.26 : 0.12);
  let inside = 0;
  let approaching = 0;
  const places = worldCities();

  if (view.layer === 'all') {
    // Each cell shows the prayer whose time began most recently there, brightest just after it began.
    const since = new Float32Array(cells).fill(Infinity);
    const which = new Int8Array(cells).fill(-1);
    for (let i = 0; i < PERIOD_EVENTS.length; i++) {
      signedSince(field, utc, EVENT[PERIOD_EVENTS[i]!.event], 0, a);
      for (let cell = 0; cell < cells; cell++) {
        const v = a[cell]!;
        if (!(v === v)) continue;
        const pos = v < 0 ? v + 1440 : v;
        if (pos < since[cell]!) {
          since[cell] = pos;
          which[cell] = i;
        }
      }
      if (view.boundaries && PERIOD_EVENTS[i]!.alpha > 0) {
        const p = PERIOD_EVENTS[i]!;
        overlays.push(...lines(field, a, 0, p.layer, LINE_COLOR[p.layer], 3.4, 0.9, view));
      }
    }
    // Where the last third of the night has begun, the Isha colour deepens toward violet.
    signedSince(field, utc, EVENT.lastThird, 0, b);
    for (let cell = 0; cell < cells; cell++) {
      if (field.flags[cell]! & (FLAG.polarDay | FLAG.polarNight)) {
        polar(cell);
        continue;
      }
      const i = which[cell]!;
      if (i < 0 || !view.regions) continue;
      const p = PERIOD_EVENTS[i]!;
      const fresh = p.alpha > 0 ? 0.32 * Math.exp(-since[cell]! / 14) : 0;
      const lt = b[cell]!;
      const night = p.layer === 'isha' && lt === lt && lt >= 0;
      put(cell, rgb(night ? LAYER_COLOR.lastThird : LAYER_COLOR[p.layer]), p.alpha + fresh + (night ? 0.06 : 0));
    }
    for (const place of places) {
      const i = which[cellAt(field.spec, place.lat, place.lng).index]!;
      if (i >= 0 && PERIOD_EVENTS[i]!.alpha > 0 && since[cellAt(field.spec, place.lat, place.lng).index]! < 20) inside++;
    }
  } else if (view.layer !== 'none') {
    const layer = view.layer;
    const w = layerWindow(layer, view);
    const color = rgb(LAYER_COLOR[layer]);
    const soft: [number, number, number] = [color[0] * 0.6 + 255 * 0.4, color[1] * 0.6 + 255 * 0.4, color[2] * 0.6 + 255 * 0.4];
    signedSince(field, utc, EVENT[w.start], w.startShift ?? 0, a);
    // Window lengths per cell.
    if (typeof w.end === 'number') b.fill(w.end);
    else {
      const e = EVENT[w.end];
      const s = EVENT[w.start];
      for (let cell = 0; cell < cells; cell++) {
        const start = field.offsets[cell * STRIDE + s]! + (w.startShift ?? 0);
        const end = field.offsets[cell * STRIDE + e]!;
        b[cell] = start === start && end === end ? wrap(end - start) || 1440 : Number.NaN;
      }
    }
    const approach = view.upcoming ? Math.max(0, view.approachMinutes) : 0;
    for (let cell = 0; cell < cells; cell++) {
      const v = a[cell]!;
      const length = b[cell]!;
      if (!(v === v) || !(length === length)) {
        if (field.flags[cell]! & (FLAG.polarDay | FLAG.polarNight)) polar(cell);
        continue;
      }
      if (!view.regions) continue;
      const pos = v < 0 ? v + 1440 : v;
      // The far edge, where the window closes, fades over its last minutes instead of ending in grid steps.
      if (pos < length) put(cell, color, (0.36 + 0.3 * Math.exp(-pos / 15)) * Math.min(1, (length - pos) / 14));
      else if (approach && pos >= 1440 - approach) put(cell, soft, 0.24 * (1 - (1440 - pos) / approach) + 0.06);
    }
    for (const place of places) {
      const cell = cellAt(field.spec, place.lat, place.lng).index;
      const v = a[cell]!;
      const length = b[cell]!;
      if (!(v === v) || !(length === length)) continue;
      const pos = v < 0 ? v + 1440 : v;
      if (pos < length) inside++;
      else if (approach && pos >= 1440 - approach) approaching++;
    }
    if (view.boundaries) {
      overlays.push(...lines(field, a, 0, layer, LINE_COLOR[layer], 4.2, 1, view));
      if (approach) overlays.push(...lines(field, a, -approach, layer, LINE_COLOR[layer], 2.2, 0.45, view));
    }
  }

  return {
    field: { width: cols, height: rows, pixels, version: ++version, strength: view.layer === 'none' ? 0 : 1 },
    overlays,
    cities: { inside, approaching, total: places.length },
    composeMs: Date.now() - begin,
  };
}
