import { describe, it, expect } from 'vitest';
import { geo, normal, wrap, route, bounds, project, pick, distance, intersect, dot } from '../src/wave/globe/geo';
import { atlas, labels } from '../src/wave/globe/places';
import { Camera } from '../src/wave/globe/camera';
import { subsolar, daylight } from '../src/wave/globe/sun';
import { sphere } from '../src/wave/globe/earth';
import { Layers, cluster } from '../src/wave/globe/layers';
import { choose, Monitor } from '../src/wave/globe/quality';
import { GLOBE_THEMES } from '../src/wave/themes';
import type { GlobeData } from '../src/wave/globe/contract';
const p = (latitude: number, longitude: number) => ({ latitude, longitude });
describe('Earth orientation', () => {
  it.each(atlas)('$name projects and picks on a tilted camera', (city) => {
    const c = { ...p(city.latitude - 8, city.longitude + 10), zoom: 2 };
    const screen = project(city, c, 391);
    expect(screen.visible).toBe(true);
    expect(distance(pick(screen.x, screen.y, 391, c)!, city)).toBeLessThan(0.00001);
    expect(distance(geo(normal(city)), city)).toBeLessThan(0.00001);
    expect(project(p(-city.latitude, city.longitude + 180), c, 391).visible).toBe(false);
  });
  it('handles polar and antipodal paths and the date line', () => {
    expect(wrap(-541)).toBe(179);
    expect(() => normal(p(91, 0))).toThrow();
    expect(geo(normal(p(-90, 140))).latitude).toBe(-90);
    const box = bounds(-20, 170, 30, -170);
    expect(box.contains(p(10, -175))).toBe(true);
    expect(box.contains(p(0, 0))).toBe(false);
    expect(box.center.longitude).toBe(-180);
    expect(geo(route(p(0, 179), p(0, -179))(0.5)).longitude).toBeCloseTo(-180);
    expect(distance(p(0, 0), p(0, 180))).toBeCloseTo(20015.114, 2);
    expect(distance(atlas[8]!, atlas[9]!)).toBeCloseTo(5570, -1);
    expect(dot(route(p(0, 0), p(0, 180))(0.5), normal(p(0, 0)))).toBeCloseTo(0);
    expect(route(p(0, 0), p(0, 0))(0.5)).toEqual(normal(p(0, 0)));
    expect(intersect([0, 0, 0], [0, 1, 0])).toEqual([0, 1, 0]);
    expect(intersect([0, 0, 2], [0, 1, 0])).toBe(null);
  });
  it.each([80, 144, 224])('joins the seam with independent UVs at %i', (n) => {
    const { vertices: v, indices } = sphere(n);
    expect(indices.length).toBe(n * n * 3);
    for (let j = 0; j <= n / 2; j++) {
      const a = j * (n + 1) * 5,
        b = a + n * 5;
      expect(v.slice(a, a + 3)).toEqual(v.slice(b, b + 3));
      expect(v[a + 3]).toBe(0);
      expect(v[b + 3]).toBe(1);
    }
    expect(v[1]).toBe(1);
    expect(v[v.length - 4]).toBe(-1);
  });
});
describe('UTC daylight', () => {
  it.each([
    [2, 20, 0],
    [5, 21, 23.44],
    [8, 23, 0],
    [11, 21, -23.44],
  ])('season %i', (m, d, lat) => {
    const noon = Date.UTC(2026, m, d, 12),
      s = subsolar(noon);
    expect(Math.abs(s.latitude - lat)).toBeLessThan(0.38);
    expect(Math.abs(s.longitude)).toBeLessThan(3);
    expect(subsolar(noon - 21600000).longitude - s.longitude).toBeCloseTo(90, 0);
    expect(daylight(p(0, 0), noon)).toBe(true);
    expect(daylight(p(0, 0), noon + 43200000)).toBe(false);
    expect(distance(s, subsolar(noon + 1000))).toBeLessThan(0.5);
  });
  it('matches the 2024 June solstice and polar day', () => {
    const t = Date.parse('2024-06-20T20:51Z');
    expect(subsolar(t).latitude).toBeCloseTo(23.44, 2);
    expect(subsolar(t).longitude).toBeCloseTo(-132.3, 0);
    expect(daylight(p(89, 0), t)).toBe(true);
    expect(daylight(p(-89, 0), t)).toBe(false);
  });
});
it('limits zoom, damps inertia, honors motion and prevents label collisions', () => {
  const c = new Camera(p(0, 179));
  c.drag(25, 3, 10, 340, 0.02);
  expect(c.view.zoom).toBe(5);
  c.step(1, false, 0);
  expect(Math.abs(c.vx)).toBeLessThan(2);
  c.focus(p(15, -179), 2);
  c.step(0.02, true, 1);
  c.step(30, true, 1);
  expect(c.view).toEqual({ ...p(15, -179), zoom: 2 });
  const l = labels(atlas, { ...p(24, 50), zoom: 2 }, 420);
  expect(l.length).toBeGreaterThan(1);
  for (const a of l) for (const b of l) if (a !== b) expect(Math.abs(a.x - b.x) >= 104 || Math.abs(a.y - b.y) >= 36).toBe(true);
});
it('filters small buckets, splits approved cities, expires presence and bounds 5000 aggregates', () => {
  const data: GlobeData = {
    expiresAt: 5000,
    beacons: Array.from({ length: 5000 }, (_, i) => ({
      region: 'middle-east',
      city: atlas[i % 2]!.name,
      approximate: i === 0 ? 2 : 10,
    })),
  };
  const layers = new Layers();
  expect(cluster(data, 1)[0]?.approximate).toBe(49990);
  expect(cluster(data, 3)).toHaveLength(2);
  expect(layers.build(data, 2000, 1, false, GLOBE_THEMES[0]!, false).length).toBe(27);
  expect(layers.build(data, 6000, 1, false, GLOBE_THEMES[0]!, false)).toHaveLength(0);
  expect(layers.groups).toHaveLength(0);
});
it('accepts calculated surfaces and expires arcs', () => {
  const data: GlobeData = {
    overlays: [{ shape: 'polygon', path: atlas.slice(0, 3), kind: 'lastThird', end: 3000 }],
    duaArcs: [{ id: 'a', from: 'east-asia', to: 'middle-east', start: 0 }],
  };
  const layers = new Layers();
  for (const theme of GLOBE_THEMES) {
    const points = layers.build(data, 2000, 1, false, theme, false);
    expect(points.length).toBeGreaterThan(500);
    expect(points.every(Number.isFinite)).toBe(true);
    expect(layers.build(data, 8000, 1, false, theme, false)).toHaveLength(0);
  }
});
it('caps by GPU, power and RAM and ignores isolated slow frames', () => {
  expect(choose('auto', 8e9, 1300, 8192, false)).toBe(2);
  expect(choose('auto', 4e9, 1300, 8192, false)).toBe(1);
  expect(choose('high', 8e9, 1300, 1024, false)).toBe(0);
  expect(choose('high', 8e9, 1300, 8192, true)).toBe(0);
  const m = new Monitor();
  for (let i = 0; i < 89; i++) expect(m.record(73, true)).toBe(false);
  expect(m.record(74, true)).toBe(true);
});

it('reports approximate solar events across midnight and omits polar crossings', async () => {
  const { solarEvents } = await import('../src/wave/globe/sun');
  const noon = Date.UTC(2026, 2, 20, 12);
  const { rise, set } = solarEvents(p(0, 0), noon);
  expect((rise! - noon) / 36e5).toBeCloseTo(18, 0);
  expect((set! - noon) / 36e5).toBeCloseTo(6, 0);
  expect(solarEvents(p(89, 0), Date.UTC(2026, 5, 21))).toEqual({ rise: undefined, set: undefined });
});
it('keeps automatic rotation independent of cadence and stops under touch', () => {
  function spin(n: number) {
    const c = new Camera(p(0, 0));
    c.idle = 10;
    for (let i = 0; i < n; i++) c.step(1 / n, false, 0.75);
    c.touching = true;
    c.step(2, false, 0.75);
    return c.view.longitude;
  }
  expect(spin(30)).toBeCloseTo(0.75);
  expect(spin(60)).toBeCloseTo(spin(30));
});
