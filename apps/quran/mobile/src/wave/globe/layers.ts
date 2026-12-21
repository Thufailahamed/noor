import { add, angle, geo, normal, route, scale, clamp, type Vec, type Geo } from './geo';
import { cityIndex, center, type Place } from './places';
import type { Beacon, GlobeData, PrayerBand, PrayerGeometry } from './contract';
import type { GlobeTheme } from '../types';
export const rgb = (hex: string): Vec => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];
const palette = {
  salah: '#edd492',
  fajr: '#ffbc61',
  quran: '#36c99b',
  kahf: '#5affe2',
  tahajjud: '#8074ee',
  morning: '#fff4cf',
  evening: '#ded2ff',
  ramadan: '#71ddac',
  silent: '#cdd5df',
};
const prayer = {
  fajr: '#ffb466',
  dhuhr: '#ffecaa',
  asr: '#e29753',
  maghrib: '#fa7751',
  isha: '#917ffc',
  sunrise: '#ffbe6b',
  sunset: '#ff8444',
  lastThird: '#8577ed',
  tahajjud: '#766fec',
  morning: '#fff4cf',
  evening: '#ded2ff',
  suhoor: '#59dbad',
  iftar: '#eecd73',
};
const events = { send: '#ffdc92', receive: '#fcefd5', ameen: '#94e9ba', regional: '#89cff7', lantern: '#ffc275', seasonal: '#66dbad' };
export type Cluster = Place & { beacon: Beacon; approximate: number; members: number };
/** Regional beacons fade in and out over this long, never flashing. */
const FADE_MS = 1600;
export function cluster(data: GlobeData, zoom: number): Cluster[] {
  const groups = new Map<string, Cluster>();
  for (const b of data.beacons ?? []) {
    if (b.visible === false || !Number.isFinite(b.approximate) || b.approximate < Math.max(10, data.threshold ?? 10)) continue;
    const city = zoom >= 2 && b.city ? cityIndex.get(b.city) : undefined;
    const key = city?.name ?? b.region;
    const prev = groups.get(key);
    if (prev) {
      prev.approximate += b.approximate;
      prev.members++;
    } else groups.set(key, { ...(city ?? { ...center(b.region), name: key }), beacon: b, approximate: b.approximate, members: 1 });
  }
  return [...groups.values()];
}
type Dot = (x: number, y: number, z: number, size: number, color: Vec, alpha: number, ring?: number) => void;
function stroke(points: readonly Geo[], fn: (p: Vec, t: number) => void) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!,
      at = route(a, b);
    const steps = Math.max(1, Math.ceil(angle(normal(a), normal(b)) * 185));
    for (let j = 0; j <= steps; j++) fn(at(j / steps), (i - 1 + j / steps) / (points.length - 1));
  }
}
/** Where an overlay's dots sit on the sphere. It never changes, so it is worked out once per overlay, not every frame. */
interface Shape {
  /** x, y, z of each fill dot. */
  fill: Float32Array;
  /** x, y, z and the distance along the path (0 to 1) of each line dot. */
  line: Float32Array;
}
const shapes = new WeakMap<PrayerGeometry, Shape>();
function shape(o: PrayerGeometry): Shape {
  const known = shapes.get(o);
  if (known) return known;
  const fill: number[] = [],
    line: number[] = [];
  const path = o.path;
  if (o.shape === 'polygon' && path.length > 2) {
    const p = path[0]!;
    for (let i = 2; i < path.length; i++) {
      const l = route(p, path[i - 1]!),
        r = route(p, path[i]!);
      const steps = Math.min(180, Math.ceil(Math.max(angle(normal(p), l(1)), angle(normal(p), r(1))) * 90));
      for (let j = 1; j <= steps; j++) stroke([geo(l(j / steps)), geo(r(j / steps))], (v) => fill.push(v[0], v[1], v[2]));
    }
  }
  stroke(o.shape === 'polygon' && path.length ? [...path, path[0]!] : path, (v, t) => line.push(v[0], v[1], v[2], t));
  const made = { fill: Float32Array.from(fill), line: Float32Array.from(line) };
  shapes.set(o, made);
  return made;
}
// Fill convex cells supplied by the prayer engine with spherical strips.
function geometry(o: PrayerGeometry, dot: Dot, time: number, reduced: boolean) {
  if (time < (o.start ?? -Infinity) || time >= (o.end ?? Infinity)) return;
  const c = rgb(o.color ?? prayer[o.kind]),
    w = o.width ?? (o.shape === 'band' ? 22 : 5);
  const a =
    (o.opacity ?? 0.46) * (reduced ? 1 : Math.min(1, (time - (o.start ?? -Infinity)) / 650, ((o.end ?? Infinity) - time) / 650));
  const { fill, line } = shape(o);
  for (let i = 0; i < fill.length; i += 3) dot(fill[i]!, fill[i + 1]!, fill[i + 2]!, 7, c, a * 0.12);
  const travel = o.travelSeconds && !reduced ? time / (1000 * o.travelSeconds) : null;
  for (let i = 0; i < line.length; i += 4) {
    const x = line[i]!,
      y = line[i + 1]!,
      z = line[i + 2]!;
    const gradient = travel === null ? 1 : 0.55 + 0.45 * Math.cos(6.283 * (line[i + 3]! - travel));
    dot(x, y, z, w * 2, c, a * 0.14 * gradient);
    dot(x, y, z, w, c, a * gradient);
  }
}
/** A prayer band as a curve along its two edges. Kept per band so the path is not rebuilt every frame. */
const bands = new WeakMap<PrayerBand, PrayerGeometry>();
function band(b: PrayerBand): PrayerGeometry {
  let g = bands.get(b);
  if (!g) {
    const path = Array.from({ length: 61 }, (_, i) => ({ latitude: i * 3 - 90, longitude: b.west }));
    g = { kind: b.prayer, path: [...path, ...path.reverse().map((p) => ({ ...p, longitude: b.east }))], shape: 'curve' };
    bands.set(b, g);
  }
  return g;
}
export class Layers {
  data?: GlobeData;
  groups: Cluster[] = [];
  wide: Cluster[] = [];
  near: Cluster[] = [];
  private colors = new Map<string, Vec>();
  /** When each regional beacon first appeared, so it fades in rather than popping. */
  private born = new Map<string, number>();
  /** Beacons that just left the data, fading out from where they were. */
  private leaving = new Map<string, { group: Cluster; from: number }>();
  points = new Float32Array(9 * 256);
  count = 0;
  /** Bumped whenever points changes, so the renderer uploads it to the GPU only then. */
  version = 0;
  private built?: { data: GlobeData; time: number; zoom: number; reduced: boolean; theme: GlobeTheme; low: boolean };
  build(data: GlobeData, time: number, zoom: number, reduced: boolean, theme: GlobeTheme, low: boolean) {
    // Pulses and fades read well at 30 updates a second. Rebuilding on every 60 Hz frame only burned the JS thread.
    const b = this.built;
    if (
      b &&
      b.data === data &&
      b.zoom === zoom &&
      b.reduced === reduced &&
      b.theme === theme &&
      b.low === low &&
      time >= b.time &&
      time - b.time < 33
    )
      return this.points.subarray(0, this.count * 9);
    this.built = { data, time, zoom, reduced, theme, low };
    this.version++;
    this.count = 0;
    const dot: Dot = (x, y, z, size, c, a, ring = 0) => {
      if (this.count >= 120000) return;
      if (this.count * 9 === this.points.length) {
        const next = new Float32Array(this.points.length * 2);
        next.set(this.points);
        this.points = next;
      }
      const p = this.points,
        index = this.count++ * 9;
      p[index] = x;
      p[index + 1] = y;
      p[index + 2] = z;
      p[index + 3] = size;
      p[index + 4] = c[0];
      p[index + 5] = c[1];
      p[index + 6] = c[2];
      p[index + 7] = a;
      p[index + 8] = ring;
    };
    if (data !== this.data) {
      const before = new Map(this.wide.map((g) => [g.name, g]));
      this.data = data;
      this.wide = cluster(data, 1);
      this.near = cluster(data, 3);
      const kept = new Set(this.wide.map((g) => g.name));
      for (const [name, group] of before) if (!kept.has(name) && !reduced) this.leaving.set(name, { group, from: time });
      for (const g of this.wide) {
        this.leaving.delete(g.name);
        if (!before.has(g.name)) this.born.set(g.name, time);
      }
    }
    const blend = clamp((zoom - 1.8) / 0.4, 0, 1);
    this.groups = time < (data.expiresAt ?? 0) ? (blend < 0.5 ? this.wide : this.near) : [];
    for (const o of data.overlays ?? []) geometry(o, dot, time, reduced);
    for (const b of data.prayerBands ?? []) geometry(band(b), dot, time, reduced);
    for (const [groups, weight] of [
      [this.wide, 1 - blend],
      [this.near, blend],
    ] as const) {
      if (!weight || time >= (data.expiresAt ?? 0)) continue;
      for (const g of groups) {
        const b = g.beacon,
          p = normal(g);
        const target = rgb(
          b.color ??
            (theme.id === 'natural' ? palette[b.category ?? 'salah'] : theme.beacon[b.category === 'quran' ? 'quran' : 'prayer']),
        );
        const old = this.colors.get(g.name);
        const color: Vec = old && !reduced ? add(scale(old, 0.75), scale(target, 0.25)) : target;
        this.colors.set(g.name, color);
        const pulse =
          reduced || low || b.animated === false ? 1 : 0.83 + 0.17 * Math.sin((time * 0.00628) / Math.max(3, b.period ?? 6));
        const appear = reduced ? 1 : clamp((time - (this.born.get(g.name) ?? 0)) / FADE_MS, 0, 1);
        const a = (b.opacity ?? 1) * pulse * weight * appear * Math.min(1, ((data.expiresAt ?? 0) - time) / 1000);
        const size = (b.size ?? clamp(5 + Math.log2(g.approximate), 7, 22)) * Math.sqrt(zoom);
        if (!low) dot(p[0], p[1], p[2], size * 2.7, color, a * 0.35);
        dot(p[0], p[1], p[2], size, color, a, 1);
        dot(p[0], p[1], p[2], size * 0.6, color, a);
      }
    }
    for (const [name, { group, from }] of this.leaving) {
      const left = 1 - (time - from) / FADE_MS;
      if (left <= 0 || time < from) {
        this.leaving.delete(name);
        continue;
      }
      const p = normal(group),
        color = this.colors.get(name) ?? rgb(palette[group.beacon.category ?? 'salah']);
      const size = (group.beacon.size ?? clamp(5 + Math.log2(group.approximate), 7, 22)) * Math.sqrt(zoom);
      dot(p[0], p[1], p[2], size, color, (group.beacon.opacity ?? 1) * left * left, 1);
    }
    for (const arc of (data.duaArcs ?? []).slice(0, 12)) {
      const t = (time - arc.start) / Math.max(1000, arc.duration ?? 6000);
      if (t < 0 || t >= 1) continue;
      const c = rgb(arc.color ?? events[arc.kind ?? 'send']),
        at = route(center(arc.from), center(arc.to));
      const a = Math.min(1, t * 8, (1 - t) * 5);
      const from = at(0);
      dot(from[0], from[1], from[2], 18, c, a * 0.65);
      const head = reduced ? 1 : Math.min(1, t * 1.4);
      for (let j = 0; j <= 240 * head; j++) {
        const u = j / 240;
        const v = scale(at(u), 1 + clamp(arc.height ?? 0.16, 0, 0.35) * Math.sin(u * Math.PI));
        dot(v[0], v[1], v[2], 4, c, a * (0.14 + 0.75 * Math.exp((u - head) * 24)));
      }
      if (head === 1) {
        const to = at(1);
        dot(to[0], to[1], to[2], reduced ? 15 : 8 + 80 * (t - 0.71), c, a, 1);
      }
    }
    return this.points.subarray(0, this.count * 9);
  }
}
export const dotVertex = `
attribute vec4 position;
attribute vec4 color;
attribute float ring;
uniform mat3 camera;
uniform vec2 zoom; uniform float ratio;
varying vec4 tint;
varying float outline;
void main(){
 vec3 p=camera*position.xyz;
 gl_Position=vec4(p.xy*zoom,-p.z*.7,1.);
 gl_PointSize=position.w*ratio;
 tint=color;
 if(p.z<0. && dot(p.xy,p.xy)<1.)tint.a=0.;
 outline=ring;
}`;
export const dotFragment = `
precision mediump float;
varying vec4 tint;
varying float outline;
void main(){
 float r=length(gl_PointCoord*2.-1.);
 float a=mix(exp(-5.*r*r),1.-smoothstep(.02,.18,abs(r-.69)),outline);
 gl_FragColor=vec4(tint.rgb,tint.a*a);
}`;
