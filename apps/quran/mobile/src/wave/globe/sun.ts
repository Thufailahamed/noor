import { rad, wrap } from './geo';
// Apparent ecliptic longitude and equation of time, NOAA solar calculator.
export function subsolar(utc: number) {
  const t = (utc / 86400000 - 10957.5) / 36525;
  const l = (280.46646 + t * (36000.76983 + 0.0003032 * t)) * rad;
  const m = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * rad;
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    (1.914602 - t * (0.004817 + 0.000014 * t)) * Math.sin(m) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * m) +
    0.000289 * Math.sin(3 * m);
  const w = (125.04 - 1934.136 * t) * rad;
  const tilt = (23.439291 - 0.0130042 * t + 0.00256 * Math.cos(w)) * rad;
  const y = Math.tan(tilt / 2) ** 2;
  const equation =
    y * Math.sin(2 * l) -
    2 * e * Math.sin(m) +
    4 * e * y * Math.sin(m) * Math.cos(2 * l) -
    0.5 * y * y * Math.sin(4 * l) -
    1.25 * e * e * Math.sin(2 * m);
  return {
    latitude: Math.asin(Math.sin(tilt) * Math.sin(l + (c - 0.00569 - 0.00478 * Math.sin(w)) * rad)) / rad,
    longitude: wrap(180 - (utc % 86400000) / 240000 - equation / rad),
  };
}
export function daylight(g: { latitude: number; longitude: number }, utc: number) {
  const sun = subsolar(utc);
  return (
    Math.sin(g.latitude * rad) * Math.sin(sun.latitude * rad) +
      Math.cos(g.latitude * rad) * Math.cos(sun.latitude * rad) * Math.cos((g.longitude - sun.longitude) * rad) >
    0
  );
}

// Search for the next apparent limb crossings. Polar night or day can have none.
export function solarEvents(g: { latitude: number; longitude: number }, utc: number) {
  const sin = (v: number) => Math.sin(v * rad),
    cos = (v: number) => Math.cos(v * rad);
  function above(t: number) {
    const s = subsolar(t);
    return sin(g.latitude) * sin(s.latitude) + cos(g.latitude) * cos(s.latitude) * cos(g.longitude - s.longitude) > sin(-0.833);
  }
  let rise: number | undefined, set: number | undefined;
  const step = 900000;
  let previous = above(utc);
  for (let i = 1; i <= 100 && (!rise || !set); i++) {
    let hi = utc + i * step,
      lo = hi - step;
    const next = above(hi);
    if (next === previous) continue;
    while (hi - lo > 1000) {
      const mid = (hi + lo) / 2;
      if (above(mid) === next) hi = mid;
      else lo = mid;
    }
    if (next) rise ??= hi;
    else set ??= hi;
    previous = next;
  }
  return { rise, set };
}
