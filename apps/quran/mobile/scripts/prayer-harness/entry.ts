/**
 * Browser harness for the prayer layer: draws the real globe renderer (src/wave/globe/scene.ts) with the real
 * prayer picture (src/wave/prayer/scene.ts) in headless Chromium, for screenshots and timings. Run by run.mjs.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- the page exposes plain functions to the driver. */
import { computeField, GRID, REFERENCE_PROFILE, prayerTimes, DEFAULT_PRAYER_SETTINGS, worldCities } from '@noor/lifestyle';
import { createScene } from '../../src/wave/globe/scene';
import { composeScene, type PrayerView } from '../../src/wave/prayer/scene';
import { GLOBE_THEMES } from '../../src/wave/themes';

const load = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });

const view = (over: Partial<PrayerView>): PrayerView => ({ layer: 'all', intensity: 0.75, regions: true, boundaries: true, upcoming: true, approachMinutes: 20, reduced: false, tolerance: 0.08, ...over });

(window as any).setup = async () => {
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true, premultipliedAlpha: false })!;
  const images = await Promise.all(['day-2048.jpg', 'city-2048.jpg', 'cloud-2048.jpg'].map((f) => load('/assets/wave/' + f)));
  const scene = createScene(gl, images, 1);
  (window as any).scene = scene;
  (window as any).gl = gl;
  return 'ok';
};

(window as any).render = (opts: { utc: number; layer: PrayerView['layer']; lat: number; lon: number; zoom?: number; level?: 'fine' | 'medium' | 'coarse'; theme?: string; strength?: number; boundaries?: boolean }) => {
  const gl = (window as any).gl as WebGL2RenderingContext;
  const scene = (window as any).scene as ReturnType<typeof createScene>;
  const t0 = performance.now();
  const field = computeField(GRID[opts.level ?? 'fine'], opts.utc, REFERENCE_PROFILE);
  const t1 = performance.now();
  const ps = composeScene(field, opts.utc, view({ layer: opts.layer, boundaries: opts.boundaries ?? true }));
  const t2 = performance.now();
  const theme = GLOBE_THEMES.find((t) => t.id === (opts.theme ?? GLOBE_THEMES[0]!.id)) ?? GLOBE_THEMES[0]!;
  const prefs = { theme: theme.id, quality: 'high', autoRotate: false, atmosphere: true, stars: false, reduceMotion: 'never', clouds: true, cloudMotion: false, cityLights: true, labels: false } as any;
  const frame = (data: any) => scene.draw({ camera: { latitude: opts.lat, longitude: opts.lon, zoom: opts.zoom ?? 1 }, prefs, theme, size: 800, utc: opts.utc, reduced: true, data });
  // Reduced motion means no crossfade: the picture is shown at once.
  frame({ field: ps.field, overlays: ps.overlays });
  gl.finish();
  const t3 = performance.now();
  const times: number[] = [];
  for (let i = 0; i < 20; i++) { const a = performance.now(); frame({ field: ps.field, overlays: ps.overlays }); gl.finish(); times.push(performance.now() - a); }
  times.sort((a, b) => a - b);
  return { fieldMs: t1 - t0, composeMs: t2 - t1, firstDrawMs: t3 - t2, drawMedianMs: times[10], drawP95Ms: times[18], overlays: ps.overlays.length, points: ps.overlays.reduce((n, o) => n + o.path.length, 0), cities: ps.cities, cells: field.spec.cols * field.spec.rows };
};
(window as any).makkahMaghrib = (day: string) => prayerTimes({ latitude: 21.4225, longitude: 39.8262, tz: 'Asia/Riyadh' }, day, DEFAULT_PRAYER_SETTINGS)!.maghrib.getTime();
(window as any).cityCount = () => worldCities().length;
