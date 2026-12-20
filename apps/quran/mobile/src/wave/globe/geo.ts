import type { GlobeCamera } from './contract';
export type Geo = { latitude: number; longitude: number };
export type Vec = [number, number, number];
export const rad = Math.PI / 180;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function wrap(l: number) {
  if (!Number.isFinite(l)) throw RangeError('longitude');
  return ((((l + 180) % 360) + 360) % 360) - 180;
}
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const scale = (a: Vec, t: number): Vec => [a[0] * t, a[1] * t, a[2] * t];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export function normal({ latitude, longitude }: Geo): Vec {
  if (!(Math.abs(latitude) <= 90)) throw RangeError('latitude');
  const p = latitude * rad,
    l = wrap(longitude) * rad;
  return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
}
export function geo([x, y, z]: Vec): Geo {
  if (!Math.hypot(x, y, z)) throw RangeError('zero vector');
  return { latitude: Math.atan2(y, Math.hypot(x, z)) / rad, longitude: wrap(Math.atan2(x, z) / rad) };
}
export function basis(c: Geo): [Vec, Vec, Vec] {
  const a = c.longitude * rad,
    b = c.latitude * rad;
  return [[Math.cos(a), 0, -Math.sin(a)], [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)], normal(c)];
}
export function angle(a: Vec, b: Vec) {
  return 2 * Math.asin(Math.min(1, Math.hypot(...add(a, scale(b, -1))) / 2));
}
export const distance = (a: Geo, b: Geo) => 6371.0088 * angle(normal(a), normal(b));
export function route(a: Geo, b: Geo) {
  const u = normal(a),
    v = normal(b),
    theta = angle(u, v);
  const d = add(v, scale(u, -dot(u, v))),
    len = Math.hypot(...d);
  const tangent = len < 1e-10 ? basis(a)[0] : scale(d, 1 / len);
  return (t: number) => (t === 1 ? v : add(scale(u, Math.cos(t * theta)), scale(tangent, Math.sin(t * theta))));
}
export function bounds(south: number, west: number, north: number, east: number) {
  normal({ latitude: south, longitude: west });
  normal({ latitude: north, longitude: east });
  if (south > north) throw RangeError('latitude order');
  const span = Math.abs(east - west) >= 360 ? 360 : (wrap(east - west) + 360) % 360;
  return {
    center: { latitude: (south + north) / 2, longitude: wrap(west + span / 2) },
    contains: (g: Geo) => g.latitude >= south && g.latitude <= north && (wrap(g.longitude - west) + 360) % 360 <= span,
  };
}
export function intersect(o: Vec, d: Vec) {
  const a = dot(d, d),
    b = dot(o, d),
    det = b * b - a * (dot(o, o) - 1);
  if (!a || det < 0) return null;
  const t = (-b - Math.sqrt(det)) / a;
  const exit = (-b + Math.sqrt(det)) / a;
  return exit < 0 ? null : add(o, scale(d, t < 0 ? exit : t));
}
export const fit = 0.925;
export function project(g: Geo, c: GlobeCamera, size: number) {
  const [r, u, f] = basis(c),
    p = normal(g),
    z = dot(f, p),
    k = fit * c.zoom;
  const x = ((1 + k * dot(r, p)) * size) / 2,
    y = ((1 - k * dot(u, p)) * size) / 2;
  return { x, y, z, visible: z > 0 && x >= 0 && y >= 0 && x <= size && y <= size };
}
export function pick(x: number, y: number, size: number, c: GlobeCamera) {
  const [r, u, f] = basis(c),
    k = fit * c.zoom;
  const v = intersect(add(scale(f, 2), add(scale(r, ((2 * x) / size - 1) / k), scale(u, (1 - (2 * y) / size) / k))), scale(f, -1));
  return v ? geo(v) : null;
}
