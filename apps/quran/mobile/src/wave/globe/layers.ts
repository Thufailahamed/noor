import { add, angle, geo, normal, route, scale, clamp, type Vec, type Geo } from './geo';
import { cityIndex, center, type Place } from './places';
import type { Beacon, GlobeData, PrayerGeometry } from './contract';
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
type Dot = (v: Vec, size: number, color: Vec, alpha: number, ring?: number) => void;
function stroke(points: readonly Geo[], fn: (p: Vec, t: number) => void) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!,
      at = route(a, b);
    const steps = Math.max(1, Math.ceil(angle(normal(a), normal(b)) * 185));
    for (let j = 0; j <= steps; j++) fn(at(j / steps), (i - 1 + j / steps) / (points.length - 1));
  }
}
// Fill convex cells supplied by the prayer engine with spherical strips.
function geometry(o: PrayerGeometry, dot: Dot, time: number, reduced: boolean) {
  if (time < (o.start ?? -Infinity) || time >= (o.end ?? Infinity)) return;
  const c = rgb(o.color ?? prayer[o.kind]),
    w = o.width ?? (o.shape === 'band' ? 22 : 5);
  const a =
    (o.opacity ?? 0.46) * (reduced ? 1 : Math.min(1, (time - (o.start ?? -Infinity)) / 650, ((o.end ?? Infinity) - time) / 650));
  const path = o.path;
  if (o.shape === 'polygon' && path.length > 2) {
    const p = path[0]!;
    for (let i = 2; i < path.length; i++) {
      const l = route(p, path[i - 1]!),
        r = route(p, path[i]!);
      const steps = Math.min(180, Math.ceil(Math.max(angle(normal(p), l(1)), angle(normal(p), r(1))) * 90));
      for (let j = 1; j <= steps; j++) stroke([geo(l(j / steps)), geo(r(j / steps))], (v) => dot(v, 7, c, a * 0.12));
    }
  }
  stroke(o.shape === 'polygon' && path.length ? [...path, path[0]!] : path, (p, t) => {
    const gradient = o.travelSeconds && !reduced ? 0.55 + 0.45 * Math.cos(6.283 * (t - time / (1000 * o.travelSeconds))) : 1;
    dot(p, w * 2, c, a * 0.14 * gradient);
    dot(p, w, c, a * gradient);
  });
}
export class Layers {
  data?: GlobeData;
  groups: Cluster[] = [];
  wide: Cluster[] = [];
  near: Cluster[] = [];
  private colors = new Map<string, Vec>();
  points = new Float32Array(9 * 256);
  count = 0;
  build(data: GlobeData, time: number, zoom: number, reduced: boolean, theme: GlobeTheme, low: boolean) {
    this.count = 0;
    const dot: Dot = (v, size, c, a, ring = 0) => {
      if (this.count >= 120000) return;
      if (this.count * 9 === this.points.length) {
        const next = new Float32Array(this.points.length * 2);
        next.set(this.points);
        this.points = next;
      }
      const index = this.count++ * 9;
      this.points.set(v, index);
      this.points[index + 3] = size;
      this.points.set(c, index + 4);
      this.points[index + 7] = a;
      this.points[index + 8] = ring;
    };
    if (data !== this.data) {
      this.data = data;
      this.wide = cluster(data, 1);
      this.near = cluster(data, 3);
    }
    const blend = clamp((zoom - 1.8) / 0.4, 0, 1);
    this.groups = time < (data.expiresAt ?? 0) ? (blend < 0.5 ? this.wide : this.near) : [];
    for (const o of data.overlays ?? []) geometry(o, dot, time, reduced);
    for (const b of data.prayerBands ?? []) {
      const path = Array.from({ length: 61 }, (_, i) => ({ latitude: i * 3 - 90, longitude: b.west }));
      geometry(
        { kind: b.prayer, path: [...path, ...path.reverse().map((p) => ({ ...p, longitude: b.east }))], shape: 'curve' },
        dot,
        time,
        reduced,
      );
    }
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
        const a = (b.opacity ?? 1) * pulse * weight * Math.min(1, ((data.expiresAt ?? 0) - time) / 1000);
        const size = (b.size ?? clamp(5 + Math.log2(g.approximate), 7, 22)) * Math.sqrt(zoom);
        if (!low) dot(p, size * 2.7, color, a * 0.35);
        dot(p, size, color, a, 1);
        dot(p, size * 0.6, color, a);
      }
    }
    for (const arc of (data.duaArcs ?? []).slice(0, 12)) {
      const t = (time - arc.start) / Math.max(1000, arc.duration ?? 6000);
      if (t < 0 || t >= 1) continue;
      const c = rgb(arc.color ?? events[arc.kind ?? 'send']),
        at = route(center(arc.from), center(arc.to));
      const a = Math.min(1, t * 8, (1 - t) * 5);
      dot(at(0), 18, c, a * 0.65);
      const head = reduced ? 1 : Math.min(1, t * 1.4);
      for (let j = 0; j <= 240 * head; j++) {
        const u = j / 240;
        dot(
          scale(at(u), 1 + clamp(arc.height ?? 0.16, 0, 0.35) * Math.sin(u * Math.PI)),
          4,
          c,
          a * (0.14 + 0.75 * Math.exp((u - head) * 24)),
        );
      }
      if (head === 1) dot(at(1), reduced ? 15 : 8 + 80 * (t - 0.71), c, a, 1);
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
