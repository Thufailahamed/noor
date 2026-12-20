// Synthetic local benchmark for the Phase 6.1 Our Deen data layer (SQLite in memory, not D1).
// Run: node noor-together/scripts/deen-benchmark.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const db = new DatabaseSync(':memory:');
let t = performance.now();
for (const f of readdirSync(`${root}database/migrations`).sort()) db.exec(readFileSync(`${root}database/migrations/${f}`, 'utf8'));
const migrationMs = performance.now() - t;
t = performance.now();
for (const f of ['reference.sql', 'questions.sql', 'connection_content.sql', 'phase41_content.sql', 'deen_content.sql', 'deen_v2_content.sql']) db.exec(readFileSync(`${root}database/seeds/${f}`, 'utf8'));
const seedMs = performance.now() - t;

const stats = (arr) => { const s = [...arr].sort((a, b) => a - b); return { avg: +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(3), p95: +s[Math.floor(s.length * 0.95)].toFixed(3), max: +s[s.length - 1].toFixed(3) }; };
function bench(name, fn, iterations = 250) {
  for (let i = 0; i < 10; i++) fn(i);
  const times = [];
  for (let i = 0; i < iterations; i++) { const start = performance.now(); fn(i); times.push(performance.now() - start); }
  return { name, iterations, ...stats(times) };
}

const q = {
  surahPassage: db.prepare('SELECT surah,ayah,text_uthmani,juz,page,sajda FROM quran_ayahs WHERE surah=? AND ayah BETWEEN ? AND ? ORDER BY ayah'),
  translations: db.prepare("SELECT t.edition_key,t.surah,t.ayah,t.text,t.footnotes,e.title,e.version FROM quran_ayah_translations t JOIN quran_translation_editions e ON e.key=t.edition_key WHERE t.surah=? AND t.ayah BETWEEN ? AND ? AND t.edition_key='english_saheeh' ORDER BY t.ayah"),
  journey: db.prepare("SELECT * FROM deen_ramadan_journey_days WHERE ramadan_day=? AND content_status='published'"),
  journeyAll: db.prepare("SELECT ramadan_day,slug,title,theme,environment_key,quran_surah,quran_from,quran_to FROM deen_ramadan_journey_days WHERE content_status='published' ORDER BY ramadan_day"),
  discovery: db.prepare("SELECT id,category,kind,title,summary,body,payload,art_key,source_note FROM deen_discovery_cards WHERE status='published' ORDER BY position,id"),
  duas: db.prepare("SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id WHERE publication_status='published' AND review_status='approved' AND content_type IN ('dua','dhikr') ORDER BY i.id"),
  transliteration: db.prepare("SELECT COUNT(*) AS n FROM quran_ayah_translations t WHERE t.edition_key='english_saheeh' AND t.text LIKE ?"),
  surahs: db.prepare('SELECT number,name_arabic,name_simple,name_translated,revelation_place,ayah_count,page_start,page_end FROM quran_surahs ORDER BY number'),
};

const results = [
  bench('surah passage 20 ayahs (Arabic rows)', () => q.surahPassage.all(2, 1, 20)),
  bench('surah passage 20 ayahs + translation rows', () => { q.surahPassage.all(2, 1, 20); q.translations.all(2, 1, 20); }),
  bench('journey overview (listed + day 12)', () => { q.journey.all(1); q.journeyAll.all(); }),
  bench('journey day 12 row + passage + translation', () => { const d = q.journey.get(12); q.surahPassage.all(d.quran_surah, d.quran_from, d.quran_to); q.translations.all(d.quran_surah, d.quran_from, d.quran_to); q.journeyAll.all(); }),
  bench('discovery catalogue (28 cards)', () => q.discovery.all()),
  bench('sourced duas/adhkar catalogue (113 rows)', () => q.duas.all()),
  bench('translation LIKE search (no FTS)', () => q.transliteration.all('%mercy%'), 120),
  bench('all 114 surahs metadata', () => q.surahs.all(), 120),
];
const totalAyahs = db.prepare('SELECT COUNT(*) AS n FROM quran_ayahs').get().n;
const totalTranslations = db.prepare('SELECT COUNT(*) AS n FROM quran_ayah_translations').get().n;
const pageCount = db.prepare("SELECT COUNT(*) AS n FROM (SELECT DISTINCT page FROM quran_ayahs)").get().n;
console.log(JSON.stringify({ environment: 'node:sqlite in-memory (synthetic, not Cloudflare D1 or device)', node: process.version, migrationMs: +migrationMs.toFixed(1), seedMs: +seedMs.toFixed(1), counts: { surahs: 114, ayahs: totalAyahs, translationRows: totalTranslations, pages: pageCount }, results }, null, 2));
