/**
 * Renders the prayer layer in headless Chromium and writes screenshots and timings.
 *
 *   node apps/quran/mobile/scripts/prayer-harness/run.mjs [output-dir]
 *
 * Needs Playwright with Chromium (npx playwright install chromium) and esbuild (any copy in node_modules).
 */
import { createServer } from 'node:http';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const mobile = resolve(here, '../..');
const root = resolve(mobile, '../../..');
const out = resolve(process.argv[2] ?? join(root, 'docs/wave/screenshots/phase3'));

async function loadEsbuild() {
  try {
    return await import('esbuild');
  } catch {
    const store = join(root, 'node_modules/.pnpm');
    const found = (await readdir(store)).filter((d) => d.startsWith('esbuild@')).sort().pop();
    if (!found) throw new Error('esbuild not found: run pnpm install');
    return createRequire(import.meta.url)(join(store, found, 'node_modules/esbuild'));
  }
}

const esbuild = await loadEsbuild();
const bundle = await esbuild.build({
  entryPoints: [join(here, 'entry.ts')],
  bundle: true,
  format: 'iife',
  write: false,
  define: { __DEV__: 'false' },
  alias: { '@noor/lifestyle': join(root, 'packages/lifestyle/src/index.ts') },
  logLevel: 'warning',
});
const page = `<!doctype html><html><body style="margin:0;background:#050810"><canvas id="c" width="800" height="800"></canvas><script src="/bundle.js"></script></body></html>`;
const server = createServer(async (req, res) => {
  try {
    if (req.url === '/' || req.url === '/index.html') return res.end(page);
    if (req.url === '/bundle.js') return res.end(bundle.outputFiles[0].contents);
    if (req.url?.startsWith('/assets/wave/') && /^[\w/.-]+$/.test(req.url) && !req.url.includes('..')) {
      return res.end(await readFile(join(mobile, req.url)));
    }
    res.statusCode = 404;
    res.end();
  } catch {
    res.statusCode = 500;
    res.end();
  }
});
await new Promise((ok) => server.listen(0, ok));
const port = server.address().port;

// Playwright may be installed globally (NODE_PATH) rather than in the workspace, which only require() finds.
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const tab = await browser.newPage({ viewport: { width: 800, height: 800 } });
tab.on('pageerror', (e) => console.error('page error:', e.message));
await tab.goto(`http://localhost:${port}/`);
await tab.evaluate(() => globalThis.setup());
const maghrib = await tab.evaluate(() => globalThis.makkahMaghrib('2026-03-20'));
const shots = [
  ['all-prayers', { utc: maghrib, layer: 'all', lat: 20, lon: 40 }],
  ['maghrib-layer', { utc: maghrib, layer: 'maghrib', lat: 22, lon: 30, zoom: 1.15 }],
  ['fajr-layer', { utc: Date.UTC(2026, 5, 21, 20, 30), layer: 'fajr', lat: 5, lon: 115 }],
  ['last-third', { utc: Date.UTC(2026, 11, 21, 0), layer: 'lastThird', lat: 25, lon: 50 }],
  ['polar-december', { utc: Date.UTC(2026, 11, 21, 11), layer: 'all', lat: 58, lon: 15 }],
  ['isha-antimeridian', { utc: Date.UTC(2026, 8, 22, 8), layer: 'isha', lat: 0, lon: 178 }],
  ['natural-earth', { utc: maghrib, layer: 'none', lat: 20, lon: 40 }],
  ['all-medium-grid', { utc: maghrib, layer: 'all', lat: 20, lon: 40, level: 'medium' }],
];
await mkdir(out, { recursive: true });
const timings = {};
for (const [name, options] of shots) {
  timings[name] = await tab.evaluate((o) => globalThis.render(o), options);
  const url = await tab.evaluate(() => globalThis.document.getElementById('c').toDataURL('image/jpeg', 0.86));
  await writeFile(join(out, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(name, JSON.stringify(timings[name]));
}
await writeFile(join(out, 'timings.json'), JSON.stringify(timings, null, 2) + '\n');
await browser.close();
server.close();
