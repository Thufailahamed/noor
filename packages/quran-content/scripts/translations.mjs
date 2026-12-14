#!/usr/bin/env node
/**
 * Translations from QuranEnc.com. Its terms: no modification, name the publisher and QuranEnc.com,
 * state the version, and keep up to date with the latest version.
 *
 *   build    fetch every edition, write the packs to .translations/ and rewrite the catalog
 *   check    fail if QuranEnc has a newer version than the catalog
 *   publish  upload the built packs to R2: publish --local | publish --env staging|production
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const outDir = `${root}.translations`;
const catalogPath = fileURLToPath(new URL('../src/translation-catalog.json', import.meta.url));
const API = 'https://quranenc.com/api/v1';

/** One entry per edition the app offers: [QuranEnc key, language name in that language]. */
const EDITIONS = [
  ['english_rwwad', 'English'],
  ['english_saheeh', 'English'],
  ['french_rashid', 'Français'],
  ['spanish_garcia', 'Español'],
  ['portuguese_nasr', 'Português'],
  ['german_rwwad', 'Deutsch'],
  ['turkish_rwwad', 'Türkçe'],
  ['indonesian_affairs', 'Bahasa Indonesia'],
  ['urdu_junagarhi', 'اردو'],
  ['hindi_omari', 'हिन्दी'],
  ['bengali_rwwad', 'বাংলা'],
  ['tamil_omar', 'தமிழ்'],
  ['sinhalese_mahir', 'සිංහල'],
  ['malayalam_kunhi', 'മലയാളം'],
  ['persian_ih', 'فارسی'],
  ['chinese_suliman', '中文'],
  ['swahili_rwwad', 'Kiswahili'],
  ['hausa_gummi', 'Hausa'],
];

const AYAH_COUNTS = [
  ...readFileSync(new URL('../src/reference.ts', import.meta.url), 'utf8')
    .match(/AYAH_COUNTS[^=]*=\s*\[([^\]]+)\]/)[1]
    .matchAll(/\d+/g),
].map(Number);

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === 4) throw new Error(`${url}: ${error.message}`, { cause: error });
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
}

async function upstream() {
  const { translations } = await getJson(`${API}/translations/list/?localization=en`);
  return new Map(translations.map((t) => [t.key, t]));
}

async function fetchSurah(key, surah) {
  const { result } = await getJson(`${API}/translation/sura/${key}/${surah}`);
  if (result.length !== AYAH_COUNTS[surah - 1]) throw new Error(`${key} ${surah}: wrong ayah count`);
  return result.map((row, i) => {
    if (Number(row.sura) !== surah || Number(row.aya) !== i + 1) throw new Error(`${key} ${surah}: out of order`);
    if (typeof row.translation !== 'string' || row.translation.trim() === '') {
      throw new Error(`${key} ${surah}:${i + 1}: empty translation`);
    }
    // Verbatim. The source's Arabic column is dropped: the app shows only the verified Tanzil text.
    return [row.translation, row.footnotes ?? ''];
  });
}

async function build() {
  const list = await upstream();
  mkdirSync(outDir, { recursive: true });
  const catalog = [];
  const failed = [];
  for (const [key, languageName] of EDITIONS) {
    try {
      const info = list.get(key);
      if (!info) throw new Error(`${key}: not listed by QuranEnc`);
      const surahs = [];
      for (let first = 1; first <= 114; first += 6) {
        const batch = Array.from({ length: Math.min(6, 115 - first) }, (_, i) => fetchSurah(key, first + i));
        surahs.push(...(await Promise.all(batch)));
      }
      const entry = {
        key,
        language: info.language_iso_code,
        languageName,
        direction: info.direction,
        title: info.title,
        version: info.version,
      };
      const pack = JSON.stringify({ key, version: info.version, title: info.title, source: 'QuranEnc.com', surahs });
      writeFileSync(`${outDir}/${key}.json`, pack);
      catalog.push({ ...entry, bytes: Buffer.byteLength(pack), sha256: createHash('sha256').update(pack).digest('hex') });
      console.log(`ok ${key} ${info.version} ${(Buffer.byteLength(pack) / 1e6).toFixed(2)} MB`);
    } catch (error) {
      failed.push(key);
      console.error(`FAILED ${error.message}`);
    }
  }
  writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
  console.log(`${catalog.length} editions written to the catalog`);
  if (failed.length) process.exit(1);
}

const readCatalog = () => JSON.parse(readFileSync(catalogPath, 'utf8'));

async function check() {
  const list = await upstream();
  const stale = readCatalog().filter((e) => list.get(e.key)?.version !== e.version);
  for (const e of stale) console.error(`${e.key}: catalog ${e.version}, QuranEnc ${list.get(e.key)?.version ?? 'gone'}`);
  if (stale.length) process.exit(1);
  console.log('All editions are at the latest version');
}

function publish(args) {
  const local = args.includes('--local');
  const env = args[args.indexOf('--env') + 1];
  if (!local && !(args.includes('--env') && ['staging', 'production'].includes(env))) {
    console.error('usage: publish --local | publish --env staging|production');
    process.exit(1);
  }
  const bucket = `noor-media-${local ? 'local' : env}`;
  for (const entry of readCatalog()) {
    const file = `${outDir}/${entry.key}.json`;
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== entry.sha256) {
      throw new Error(`${entry.key}: built file does not match the catalog; run build again`);
    }
    const target = `${bucket}/translations/${entry.key}/${entry.version}.json`;
    execFileSync(
      'pnpm',
      ['--filter', '@noor/api', 'exec', 'wrangler', 'r2', 'object', 'put', target, '--file', file,
        '--content-type', 'application/json; charset=utf-8', ...(local ? ['--local'] : ['--remote', '--env', env])],
      { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] },
    );
    console.log(`published ${entry.key} ${entry.version}`);
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === 'build') await build();
else if (command === 'check') await check();
else if (command === 'publish') publish(args);
else {
  console.error('usage: translations.mjs build | check | publish');
  process.exit(1);
}
