/**
 * Boundaries traced from the global field with marching squares. Longitude wraps, so a line crossing the
 * antimeridian stays one line. Squares that straddle a jump in the wrapped minutes (the opposite side of the
 * solar day) or touch a missing value (polar day or night) are skipped, so no line is drawn where the
 * calculation has nothing to say. Lines are then thinned with Douglas–Peucker on the sphere.
 */
import { cellLatitude, cellLongitude, type GridSpec } from './grid';

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface Contour {
  points: GeoPoint[];
  /** The line closes on itself. */
  closed: boolean;
}

const wrapLon = (l: number) => ((((l + 180) % 360) + 360) % 360) - 180;

/**
 * Lines where `values` crosses `level`. `values` is cols × rows, row 0 at the north. `jump` is the largest
 * change across one square that is still treated as continuous.
 */
export function contours(spec: GridSpec, values: Float32Array, level: number, jump = 360): Contour[] {
  const { cols, rows } = spec;
  const dLon = 360 / cols;
  const at = (c: number, r: number) => values[r * cols + (c % cols)]! - level;
  // Each crossing point is keyed by its edge: 2 × (cell index) for the edge to the east, +1 for the edge to the south.
  const points = new Map<number, GeoPoint>();
  const segments: [number, number][] = [];
  const point = (key: number, a: number, b: number): number => {
    if (!points.has(key)) {
      const cell = key >> 1;
      const c = cell % cols;
      const r = (cell - c) / cols;
      const t = a / (a - b);
      points.set(
        key,
        key & 1
          ? { latitude: cellLatitude(spec, r) - (t * 180) / rows, longitude: cellLongitude(spec, c) }
          : { latitude: cellLatitude(spec, r), longitude: wrapLon(cellLongitude(spec, c) + t * dLon) },
      );
    }
    return key;
  };
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const tl = at(c, r);
      const tr = at(c + 1, r);
      const br = at(c + 1, r + 1);
      const bl = at(c, r + 1);
      if (!(tl === tl && tr === tr && br === br && bl === bl)) continue;
      const hi = Math.max(tl, tr, br, bl);
      const lo = Math.min(tl, tr, br, bl);
      if (hi - lo > jump || hi < 0 || lo >= 0) continue;
      const cn = (c + 1) % cols;
      const top = () => point(2 * (r * cols + c), tl, tr);
      const bottom = () => point(2 * ((r + 1) * cols + c), bl, br);
      const left = () => point(2 * (r * cols + c) + 1, tl, bl);
      const right = () => point(2 * (r * cols + cn) + 1, tr, br);
      const code = (tl >= 0 ? 8 : 0) | (tr >= 0 ? 4 : 0) | (br >= 0 ? 2 : 0) | (bl >= 0 ? 1 : 0);
      switch (code) {
        case 1:
        case 14:
          segments.push([left(), bottom()]);
          break;
        case 2:
        case 13:
          segments.push([bottom(), right()]);
          break;
        case 3:
        case 12:
          segments.push([left(), right()]);
          break;
        case 4:
        case 11:
          segments.push([top(), right()]);
          break;
        case 6:
        case 9:
          segments.push([top(), bottom()]);
          break;
        case 7:
        case 8:
          segments.push([left(), top()]);
          break;
        case 5:
        case 10: {
          // Saddle: the centre decides which corners join.
          const centre = (tl + tr + br + bl) / 4 >= 0;
          if ((code === 5) === centre) {
            segments.push([left(), top()]);
            segments.push([bottom(), right()]);
          } else {
            segments.push([left(), bottom()]);
            segments.push([top(), right()]);
          }
          break;
        }
      }
    }
  }
  // Join segments that share a crossing point into lines.
  const byPoint = new Map<number, number[]>();
  segments.forEach(([a, b], i) => {
    for (const k of [a, b]) {
      const list = byPoint.get(k);
      if (list) list.push(i);
      else byPoint.set(k, [i]);
    }
  });
  const used = new Uint8Array(segments.length);
  const lines: Contour[] = [];
  const walk = (from: number, seg: number, out: number[]) => {
    let key = from;
    let s = seg;
    for (;;) {
      used[s] = 1;
      const [a, b] = segments[s]!;
      const next = a === key ? b : a;
      out.push(next);
      const candidates = byPoint.get(next)!;
      const following = candidates.find((i) => !used[i]);
      if (following === undefined) return next;
      key = next;
      s = following;
    }
  };
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    const a = segments[i]![0];
    const forward: number[] = [a];
    const end = walk(a, i, forward);
    // Extend backwards from the start, if the line did not close.
    const back: number[] = [];
    if (end !== a) {
      const before = byPoint.get(a)!.find((j) => !used[j]);
      if (before !== undefined) walk(a, before, back);
    }
    const keys = [...back.reverse(), ...forward];
    const closed = keys.length > 3 && keys[0] === keys[keys.length - 1];
    lines.push({ points: keys.map((k) => points.get(k)!), closed });
  }
  return lines;
}

// ------------------------------------------------------------- simplify

const RAD = Math.PI / 180;
type V = [number, number, number];
const vec = (p: GeoPoint): V => {
  const phi = p.latitude * RAD;
  const lam = p.longitude * RAD;
  return [Math.cos(phi) * Math.sin(lam), Math.sin(phi), Math.cos(phi) * Math.cos(lam)];
};

/** Angular distance in degrees from p to the great-circle segment a–b (or to its nearer end). */
function offLine(p: V, a: V, b: V): number {
  const n: V = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = Math.hypot(...n);
  const angle = (u: V, v: V) => Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) / RAD;
  if (len < 1e-12) return angle(p, a);
  const d = Math.abs((p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / len);
  return Math.asin(Math.min(1, d)) / RAD;
}

/** Douglas–Peucker on the sphere with a tolerance in degrees. Keeps both ends. */
export function simplify(points: GeoPoint[], tolerance: number): GeoPoint[] {
  if (points.length < 3 || tolerance <= 0) return points;
  const v = points.map(vec);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    let worst = -1;
    let at = -1;
    for (let k = i + 1; k < j; k++) {
      const d = offLine(v[k]!, v[i]!, v[j]!);
      if (d > worst) {
        worst = d;
        at = k;
      }
    }
    if (at >= 0 && worst > tolerance) {
      keep[at] = 1;
      stack.push([i, at], [at, j]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Longest step between consecutive points, in degrees: lines must never jump across the globe. */
export function largestStep(points: GeoPoint[]): number {
  let most = 0;
  for (let i = 1; i < points.length; i++) {
    const a = vec(points[i - 1]!);
    const b = vec(points[i]!);
    most = Math.max(most, Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / RAD);
  }
  return most;
}
