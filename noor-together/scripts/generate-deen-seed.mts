/**
 * Generates noor-together/database/seeds/deen_content.sql from verified local sources.
 *
 *   node_modules/.bin/tsx noor-together/scripts/generate-deen-seed.mts
 *
 * Requirements enforced by this script:
 *  - Quran text, metadata and translation packs are hash-verified against the checked-in catalog before use.
 *  - Dua/adhkar rows are projected from packages/lifestyle (already audited) and retain exact citations.
 *  - Religious content is never invented; only original NOOR editorial reflections and general
 *    relationship activities are authored here, and they are labelled as editorial, not religious rulings.
 *  - Sensitive fiqh material (Ramadan rulings, marriage jurisprudence, pilgrimage ritual instructions,
 *    Zakat rules) is deliberately NOT generated as published content.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ADHKAR, ALL_DUAS, CORE_SOURCES, DUA_EXTRA, citationSourceId, duaCategories, duaCatalogItem } from '../packages/deen/src/index';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = fileURLToPath(new URL('../database/seeds/deen_content.sql', import.meta.url));
const sha = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const q = (v: unknown): string => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
};
const NOW = 1_785_000_000_000; // fixed seed timestamp for deterministic files

const lines: string[] = [];
const push = (sql: string) => lines.push(sql.endsWith(';') ? sql : `${sql};`);
const batchInsert = (table: string, columns: string[], rows: unknown[][], chunk = 80) => {
  for (let i = 0; i < rows.length; i += chunk) {
    const slice = rows.slice(i, i + chunk);
    push(`INSERT OR IGNORE INTO ${table} (${columns.join(',')}) VALUES ${slice.map((r) => `(${r.map(q).join(',')})`).join(',')}`);
  }
};

// ---- Quran corpus verification ----------------------------------------------------------------------------------
const tanzilMeta = (await import('../../packages/quran-content/src/tanzil')).TANZIL as { textSha256: string; metadataSha256: string; searchTextSha256: string; textVersion: string };
const textBuf = readFileSync(`${root}packages/quran-content/data/quran-uthmani.txt`);
const metaBuf = readFileSync(`${root}packages/quran-content/data/quran-data.xml.txt`);
const simpleBuf = readFileSync(`${root}packages/quran-content/data/quran-simple-clean.txt`);
if (sha(textBuf) !== tanzilMeta.textSha256) throw new Error('Quran Uthmani text failed its sha256 integrity check');
if (sha(metaBuf) !== tanzilMeta.metadataSha256) throw new Error('Quran metadata failed its sha256 integrity check');
if (sha(simpleBuf) !== tanzilMeta.searchTextSha256) throw new Error('Quran Simple Clean search text failed its sha256 integrity check');

const { parseTanzilMetadata, parseTanzilText, AYAH_COUNTS, containing, juzOfAyah, pageOf } = await import('../../packages/quran-content/src/index');
const verses = parseTanzilText(textBuf.toString('utf8')) as string[][];
const simpleVerses = parseTanzilText(simpleBuf.toString('utf8')) as string[][];
const structure = parseTanzilMetadata(metaBuf.toString('utf8')) as {
  surahs: { number: number; nameArabic: string; nameSimple: string; nameTranslated: string; revelationPlace: string; ayahCount: number; pages: [number, number] }[];
  juzs: { index: number; surah: number; ayah: number }[];
  pages: { index: number; surah: number; ayah: number }[];
  quarters: { index: number; surah: number; ayah: number }[];
  manzils: { index: number; surah: number; ayah: number }[];
  sajdas: { index: number; surah: number; ayah: number; obligatory: boolean }[];
};
if (verses.length !== 114 || verses.flat().length !== 6236) throw new Error('Quran text structure check failed');

const catalog = JSON.parse(readFileSync(`${root}packages/quran-content/src/translation-catalog.json`, 'utf8')) as { key: string; language: string; languageName: string; direction: string; title: string; version: string; bytes: number; sha256: string }[];
const editionsToSeed = ['english_saheeh', 'english_rwwad'];
const translations: { key: string; pack: { surahs: [string, string][][] } }[] = [];
for (const key of editionsToSeed) {
  const buffer = readFileSync(`${root}.translations/${key}.json`);
  const meta = catalog.find((c) => c.key === key);
  if (!meta) throw new Error(`Translation ${key} missing from catalog`);
  if (buffer.byteLength !== meta.bytes || sha(buffer) !== meta.sha256) throw new Error(`Translation ${key} failed its sha256/byte check`);
  const pack = JSON.parse(buffer.toString('utf8')) as { key: string; version: string; surahs: [string, string][][] };
  if (pack.version !== meta.version || pack.surahs.length !== 114) throw new Error(`Translation ${key} pack metadata mismatch`);
  translations.push({ key, pack });
}

// ---- Content sources --------------------------------------------------------------------------------------------
const sourceRows: unknown[][] = [];
const sourceCols = ['id', 'title', 'reference', 'url', 'license', 'created_at', 'kind', 'author', 'publisher', 'edition', 'language', 'reference_format', 'license_url', 'verification_status', 'verified_by', 'verified_at', 'content_version', 'notes', 'updated_at'];
for (const s of CORE_SOURCES) {
  sourceRows.push([
    s.id, s.title, s.referenceFormat, s.url ?? null, s.license, NOW, s.kind, s.author ?? null, s.publisher ?? null, s.edition ?? null,
    s.language, s.referenceFormat, s.licenseUrl ?? null, s.verificationStatus, s.verifiedBy ?? null, s.verifiedAt ?? null, s.contentVersion ?? null, s.notes ?? null, NOW,
  ]);
}
const citationMap = new Map<string, string>();
for (const d of ALL_DUAS) {
  const citation = d.source.trim();
  const id = citationSourceId(citation);
  if (!citationMap.has(citation)) {
    citationMap.set(citation, id);
    sourceRows.push([
      id, `Cited in: ${citation}`, 'collection number', 'https://sunnah.com', 'Citation reference; wording rendered in our own words', NOW,
      'hadith', null, 'Published hadith collection', null, 'en', 'collection number', null, 'cited',
      'Imported from @noor/lifestyle library; scholarly review pending', '2026-12-18', null,
      'Reference retained verbatim from the curated library. Independent scholarship review pending.', NOW,
    ]);
  }
}
// Generic fallback source for Quranic supplications and verse-based daily knowledge.
batchInsert('content_sources', sourceCols, sourceRows);

// ---- Quran corpus -----------------------------------------------------------------------------------------------
push('DELETE FROM quran_ayah_translations');
push('DELETE FROM quran_ayahs');
push('DELETE FROM quran_surahs');
push('DELETE FROM quran_translation_editions');
push('DELETE FROM quran_metadata');

batchInsert('quran_translation_editions',
  ['key', 'title', 'language', 'language_name', 'direction', 'version', 'sha256', 'bytes', 'license', 'source_url', 'status', 'created_at'],
  editionsToSeed.map((key) => {
    const e = catalog.find((c) => c.key === key)!;
    return [e.key, e.title, e.language, e.languageName, e.direction, e.version, e.sha256, e.bytes,
      'QuranEnc.com terms: verbatim, attributed, version retained', 'https://quranenc.com', 'published', NOW];
  }));

batchInsert('quran_surahs', ['number', 'name_arabic', 'name_simple', 'name_translated', 'revelation_place', 'ayah_count', 'page_start', 'page_end'],
  structure.surahs.map((s) => [s.number, s.nameArabic, s.nameSimple, s.nameTranslated, s.revelationPlace, s.ayahCount, s.pages[0], s.pages[1]]));

const ayahRows: unknown[][] = [];
for (let s = 0; s < 114; s++) {
  for (let a = 0; a < verses[s]!.length; a++) {
    const surah = s + 1;
    const ayah = a + 1;
    ayahRows.push([surah, ayah, verses[s]![a]!, simpleVerses[s]![a]!, juzOfAyah(surah, ayah), pageOf(structure.pages, surah, ayah), 0]);
  }
}
const sajdaSet = new Set((structure as unknown as { sajdas: { surah: number; ayah: number }[] }).sajdas.map((x) => `${x.surah}:${x.ayah}`));
for (const row of ayahRows) if (sajdaSet.has(`${row[0]}:${row[1]}`)) row[6] = 1;
batchInsert('quran_ayahs', ['surah', 'ayah', 'text_uthmani', 'text_simple', 'juz', 'page', 'sajda'], ayahRows, 100);

for (const { key, pack } of translations) {
  const rows: unknown[][] = [];
  for (let s = 0; s < 114; s++) {
    for (let a = 0; a < verses[s]!.length; a++) {
      const entry = pack.surahs[s]?.[a];
      if (!entry || typeof entry[0] !== 'string' || !entry[0].trim()) throw new Error(`Translation ${key} missing ${s + 1}:${a + 1}`);
      rows.push([key, s + 1, a + 1, entry[0], entry[1] ?? '']);
    }
  }
  batchInsert('quran_ayah_translations', ['edition_key', 'surah', 'ayah', 'text', 'footnotes'], rows, 120);
}

const metadataRows: unknown[][] = [
  ['uthmani_sha256', tanzilMeta.textSha256], ['metadata_sha256', tanzilMeta.metadataSha256], ['tanzil_version', tanzilMeta.textVersion],
  ['surah_count', '114'], ['ayah_count', '6236'], ['juz_count', '30'], ['page_count', '604'],
  ['juz_starts', JSON.stringify(structure.juzs)], ['page_starts', JSON.stringify(structure.pages)],
  ['quarters', JSON.stringify(structure.quarters)], ['manzils', JSON.stringify(structure.manzils)],
  ['sajdas', JSON.stringify(structure.sajdas)],
];
batchInsert('quran_metadata', ['key', 'value'], metadataRows);

// ---- Duas and adhkar as reviewed catalogue content --------------------------------------------------------------
push("DELETE FROM islamic_content WHERE id LIKE 'dua:%'");
const extraIds = new Set(DUA_EXTRA.map((d) => d.id));
const adhkarIds = new Set(ADHKAR.map((d) => d.id));
const contentCols = [
  'id', 'classification', 'title', 'body', 'language', 'translator', 'source_id', 'version', 'review_status', 'publication_status',
  'created_at', 'updated_at', 'content_type', 'summary', 'workflow_status', 'approval_kind', 'approval_notes', 'source_reference', 'tags', 'sensitivity',
  'scholarly_review', 'metadata', 'published_at',
];
const contentRows: unknown[][] = [];
const reviewRows: unknown[][] = [];
const seen = new Set<string>();
for (const d of ALL_DUAS) {
  if (seen.has(d.id)) continue;
  seen.add(d.id);
  const item = duaCatalogItem(d);
  const contentId = `dua:${d.id}`;
  const isExtra = extraIds.has(d.id);
  const quranic = item.kind === 'quranic';
  const sourceId = quranic ? 'tanzil-uthmani' : (citationMap.get(d.source.trim()) ?? 'sunnah-collections');
  const title = d.title?.en ?? (d.transliteration ? d.transliteration.slice(0, 70) : `Supplement ${d.id}`);
  const body = quranic ? (d.quran ?? []).map((r) => `Quran ${r.surah}:${r.from}${r.to !== r.from ? `-${r.to}` : ''}`).join('; ') : (d.arabic ?? '');
  const contentType = (isExtra || !adhkarIds.has(d.id)) ? 'dua' : 'dhikr';
  const metadata = {
    originalId: d.id, titleAr: d.title?.ar ?? null, categories: duaCategories(d), quran: d.quran ?? null,
    transliteration: d.transliteration ?? null, meaning: d.meaning ?? null, count: d.count, source: d.source,
    virtue: d.virtue ?? null, spouseRelevant: item.spouseRelevant,
  };
  contentRows.push([
    contentId, quranic ? 'quran' : 'dua', title, body, quranic ? 'ar' : 'ar', null, sourceId, 1, 'approved', 'published',
    NOW, NOW, contentType, (item.meaning ?? body).slice(0, 240), 'published', 'source_verification',
    'Citation and wording retained from the audited NOOR lifestyle library. Independent scholarly authenticity review is pending.',
    d.source, JSON.stringify(item.categories), 'religious', 'pending', JSON.stringify(metadata), NOW,
  ]);
  reviewRows.push([`review:${contentId}:1`, contentId, 1, null, 'approved', 'Source verification completed from the cited collection; scholarly review pending.', NOW, 'content_editor', 'source_verification']);
}
batchInsert('islamic_content', contentCols, contentRows, 40);
batchInsert('content_reviews', ['id', 'content_id', 'content_version', 'reviewer_id', 'status', 'notes', 'created_at', 'reviewer_role', 'approval_kind'], reviewRows, 60);

// ---- Original editorial reflections (no religious rulings or invented citations) --------------------------------
const reflections = [
  ['small-time', 'Make a little time', 'A quiet minute set aside on purpose can change the tone of a whole day. It does not need to be long or impressive. Choose one small moment today and give it your full attention.'],
  ['kind-words', 'The weight of a kind word', 'A gentle sentence costs very little and can stay with someone for years. Notice one opportunity today to say something true and kind, and say it plainly.'],
  ['listening', 'Listening without fixing', 'Sometimes the most helpful response is not a solution but presence. Try hearing your spouse all the way to the end before offering your own view.'],
  ['gratitude', 'Noticing what is already here', 'Gratitude grows when we name specifics. Think of one ordinary thing your spouse did recently and thank them for it in detail.'],
  ['patience', 'Room to be human', 'Every person has slow days. Patience makes room for that without keeping score. Ask what would help, and accept the answer.'],
  ['mercy', 'Begin with mercy', 'When a conversation gets tense, start again gently. A soft opening tends to invite a soft answer.'],
  ['home', 'A peaceful home is built', 'Peace at home is made of small habits: greeting each other, tidying up after ourselves, and repairing quickly after a disagreement.'],
  ['forgiveness', 'Repair over resentment', 'An apology that names the hurt is a gift to a relationship. So is the willingness to accept a sincere apology without making the person earn it repeatedly.'],
  ['consistency', 'Small and steady', 'Grand plans fade; small consistent ones remain. Choose one shared habit that fits your real life and return to it gently when you miss a day.'],
  ['together', 'Shared silence', 'You do not need constant conversation to feel close. Sitting together without screens can be its own kind of company.'],
] as const;
const editorialRows: unknown[][] = reflections.map(([slug, title, body]) => [
  `reflect:${slug}`, 'editorial', title, body, 'en', null, 'noor-editorial', 1, 'approved', 'published', NOW, NOW,
  'reflection', body.slice(0, 140), 'published', 'editorial', 'Original NOOR editorial writing. Not a religious ruling or interpretation.', 'Noor editorial',
  JSON.stringify(['reflection', 'editorial']), 'general', 'not_required', JSON.stringify({ slug, author: 'NOOR editorial', kind: 'original reflection' }), NOW,
]);
batchInsert('islamic_content', contentCols, editorialRows, 20);
batchInsert('content_reviews', ['id', 'content_id', 'content_version', 'reviewer_id', 'status', 'notes', 'created_at', 'reviewer_role', 'approval_kind'],
  reflections.map(([slug]) => [`review:reflect:${slug}:1`, `reflect:${slug}`, 1, null, 'approved', 'Editorial review: original general reflection, no religious ruling.', NOW, 'editor', 'editorial']));

// ---- Daily knowledge: verified Quran verse + verified translation (no tafsir/ruling) ----------------------------
const verseChoices: [number, number, string][] = [
  [2, 286, 'Allah does not burden a soul beyond what it can bear'],
  [3, 159, 'By mercy from Allah, you were gentle with them'],
  [65, 3, 'Whoever relies upon Allah — He is sufficient for them'],
  [94, 5, 'For indeed, with hardship comes ease'],
  [16, 90, 'Indeed, Allah orders justice and good conduct'],
];
const saheeh = translations.find((t) => t.key === 'english_saheeh')!;
const dailyRows: unknown[][] = [];
for (const [surah, ayah, theme] of verseChoices) {
  const arabic = verses[surah - 1]![ayah - 1]!;
  const translated = saheeh.pack.surahs[surah - 1]![ayah - 1]!;
  const id = `knowledge:quran:${surah}:${ayah}`;
  dailyRows.push([
    id, 'quran', `Quran ${surah}:${ayah}`, `${arabic}\n\n${translated[0]}`, 'en', 'Noor International Center', 'tanzil-uthmani', 1, 'approved', 'published',
    NOW, NOW, 'daily_knowledge', theme, 'published', 'source_verification',
    'Arabic and translation verified byte-for-byte against the Tanzil and QuranEnc source files. No tafsir or ruling added.',
    `Quran ${surah}:${ayah} · English translation: QuranEnc.com english_saheeh ${catalog.find((c) => c.key === 'english_saheeh')!.version}`,
    JSON.stringify(['quran', 'daily_knowledge']), 'general', 'pending', JSON.stringify({ surah, ayah, translationKey: 'english_saheeh', theme, footnotes: translated[1] ?? '' }), NOW,
  ]);
}
batchInsert('islamic_content', contentCols, dailyRows, 20);
batchInsert('content_reviews', ['id', 'content_id', 'content_version', 'reviewer_id', 'status', 'notes', 'created_at', 'reviewer_role', 'approval_kind'],
  verseChoices.map(([s, a]) => [`review:knowledge:quran:${s}:${a}:1`, `knowledge:quran:${s}:${a}`, 1, null, 'approved', 'Exact source integrity check passed; translation stored verbatim.', NOW, 'content_editor', 'source_verification']));

// ---- Islamic learning collections (original editorial relationship guidance) ------------------------------------
const collections = [
  ['mercy', 'A Marriage Built on Mercy', 'Beginning with gentleness and room to grow.', ['mercy-begin', 'mercy-repair']],
  ['kindness', 'Kindness in Everyday Life', 'Small daily courtesies that soften a home.', ['kindness-small', 'kindness-words']],
  ['listening', 'The Art of Listening', 'Hearing each other fully before responding.', ['listen-pause', 'listen-reflect']],
  ['gratitude', 'Gratitude Between Spouses', 'Noticing and naming what is good.', ['grateful-notice', 'grateful-thank']],
  ['trust', 'Building Trust', 'Honesty, reliability and privacy.', ['trust-honesty', 'trust-privacy']],
  ['peaceful-home', 'A Peaceful Muslim Home', 'Calm routines and a welcoming atmosphere.', ['home-rhythm', 'home-welcome']],
  ['growing-faith', 'Growing Together in Faith', 'Supporting each other’s learning without pressure.', ['faith-support', 'faith-space']],
  ['family', 'Managing Family Responsibilities', 'Sharing the load and planning together.', ['family-share', 'family-plans']],
  ['parenthood', 'Preparing for Parenthood', 'Conversations to have before and after a child arrives.', ['parent-talk', 'parent-support']],
  ['first-ramadan', 'Our First Ramadan Together', 'Preparing practical routines with gentleness.', ['ramadan-plan', 'ramadan-gentle']],
] as const;
const lessonText: Record<string, { title: string; body: string }> = {
  'mercy-begin': { title: 'Begin with mercy', body: 'Mercy is not a mood; it is a practice. It shows up in the tone we choose when we are tired, in the assumption that our spouse meant well, and in the way we begin a difficult conversation. Try starting one hard conversation this week with a sentence of care before naming the problem. The goal is not to avoid disagreement, but to remember that the person across from you is someone you love.' },
  'mercy-repair': { title: 'Repair quickly and gently', body: 'Every marriage has ruptures: sharp words, missed promises, moments of impatience. What matters is what happens next. A simple repair such as “I spoke too harshly, I’m sorry,” makes it easier for both of you to return to peace. Agree with your spouse on a small ritual for reconnecting after a tense moment — a cup of tea, a short pause, or a sincere apology without excuses.' },
  'kindness-small': { title: 'Kindness in small things', body: 'Kindness rarely arrives in grand gestures. It is the cup of water brought without being asked, the chore finished quietly, the message sent to say “thinking of you.” Choose one small act of kindness each day and let it become ordinary.' },
  'kindness-words': { title: 'Words that build', body: 'Before you speak in a tense moment, ask yourself whether the sentence is true, necessary, and kind. You can be honest without being harsh. Practice speaking about the behavior you would like to change, rather than labelling your spouse.' },
  'listen-pause': { title: 'Pause before answering', body: 'Most arguments escalate because we are preparing our reply while the other person is still speaking. Try taking one slow breath before responding. A short pause signals that what your spouse said mattered.' },
  'listen-reflect': { title: 'Reflect what you heard', body: 'Before offering your view, summarize what your spouse said in your own words and ask if you understood. Being heard is often more needed than being advised.' },
  'grateful-notice': { title: 'Notice out loud', body: 'Gratitude stays invisible when we only feel it. Once a day, name one specific thing you noticed: a meal prepared, a call made, a burden lifted. Specific thanks travels further than a general one.' },
  'grateful-thank': { title: 'A weekly appreciation', body: 'Set aside a few minutes each week to share one thing you appreciated about your spouse. Keep it simple and honest. Over time, this becomes a record of the good you have seen in each other.' },
  'trust-honesty': { title: 'Honesty in small matters', body: 'Trust is built in ordinary honesty: saying what you actually did, following through on small promises, admitting uncertainty. Do not let small inaccuracies become habits.' },
  'trust-privacy': { title: 'Protecting each other’s privacy', body: 'Private disagreements, personal worship, health details and finances should never be shared outside the marriage without consent. Ask before sharing anything personal about your spouse with family or friends.' },
  'home-rhythm': { title: 'A gentle rhythm for home', body: 'Homes feel calmer when there are predictable rhythms: a weekly tidy-up, a shared meal, a quiet hour without screens. Choose one rhythm that fits your actual life and protect it.' },
  'home-welcome': { title: 'Make welcome a habit', body: 'A greeting at the door, a ready cup of tea, a kind tone when someone walks in — these small habits shape how it feels to come home.' },
  'faith-support': { title: 'Support without pressure', body: 'Faith is personal. Support each other’s learning and practice by making it easier, not by monitoring or scoring. Ask what would be helpful and respect the answer.' },
  'faith-space': { title: 'Make room for quiet', body: 'Create a small place or time in the home for reading, reflection or prayer. A tidy corner with a cushion and a lamp can invite calm without adding pressure.' },
  'family-share': { title: 'Share the load fairly', body: 'Write down the regular responsibilities of your home and talk honestly about what feels balanced. Revisit the list when circumstances change rather than waiting for resentment to build.' },
  'family-plans': { title: 'Plan for family together', body: 'Discuss upcoming family visits, obligations and gatherings before they arrive. A short plan helps you both feel considered and reduces last-minute tension.' },
  'parent-talk': { title: 'Talk before the baby comes', body: 'Discuss expectations around sleep, support, family help and finances before childbirth. You will not have every answer, but you will know you are on the same team.' },
  'parent-support': { title: 'Protect rest for each other', body: 'New parenthood is exhausting. Agree on small ways to let each other rest — an hour of uninterrupted sleep, a prepared meal, a walk alone — and ask for help when you need it.' },
  'ramadan-plan': { title: 'Plan a gentle Ramadan', body: 'Before Ramadan begins, talk about practical routines: work hours, meals, sleep and family visits. Keep expectations realistic and adjust as needed. The month is not a performance test.' },
  'ramadan-gentle': { title: 'Keep mercy central', body: 'When one of you is tired or unwell, children are restless, or plans slip, return to gentleness. Support does not need to look identical for both of you.' },
};
const collectionRows: unknown[][] = [];
const lessonRows: unknown[][] = [];
collections.forEach(([key, title, description, lessons], i) => {
  const cid = `lc:${key}`;
  collectionRows.push([cid, key, title, description, 'marriage', 'deen', i, 'published', 'editorial_approved', NOW, NOW]);
  lessons.forEach((lessonKey, pos) => {
    const text = lessonText[lessonKey]!;
    lessonRows.push([`ll:${lessonKey}`, cid, pos, text.title, description, text.body, 'editorial', '[]', JSON.stringify(['noor-editorial']), 4, 'published', 'editorial_approved', NOW, NOW]);
  });
});
push('DELETE FROM deen_learning_lessons');
push('DELETE FROM deen_learning_collections');
batchInsert('deen_learning_collections', ['id', 'key', 'title', 'description', 'category', 'cover', 'position', 'status', 'review_status', 'created_at', 'updated_at'], collectionRows, 20);
batchInsert('deen_learning_lessons', ['id', 'collection_id', 'position', 'title', 'summary', 'body', 'classification', 'citations', 'source_ids', 'estimated_minutes', 'status', 'review_status', 'created_at', 'updated_at'], lessonRows, 20);

// ---- Sunnah-inspired and general beneficial activities ----------------------------------------------------------
const activities: [string, string, string, string, 'sunnah' | 'beneficial' | 'editorial', string | null, string, string][] = [
  ['kind-note', 'Leave a kind note', 'Write a short note of encouragement or thanks and leave it where your spouse will find it.', 'kindness', 'beneficial', null, 'published', 'editorial'],
  ['share-meal', 'Share a meal without screens', 'Eat one meal together with phones and screens put away.', 'connection', 'beneficial', null, 'published', 'editorial'],
  ['help-chores', 'Lighten one task', 'Choose one household task your spouse usually handles and do it before they ask.', 'support', 'beneficial', null, 'published', 'editorial'],
  ['make-dua', 'Make dua for one another', 'Take a quiet moment to make a personal dua for your spouse.', 'faith', 'beneficial', null, 'published', 'editorial'],
  ['visit-family', 'Visit or call family', 'Reach out to a family member together, or plan a visit.', 'family', 'beneficial', null, 'published', 'editorial'],
  ['listen-ten', 'Ten minutes of listening', 'Ask how your spouse’s day was and listen without interrupting or fixing.', 'communication', 'beneficial', null, 'published', 'editorial'],
  ['cook-together', 'Prepare a meal together', 'Choose a simple dish and cook it together, sharing the tasks.', 'home', 'beneficial', null, 'published', 'editorial'],
  ['walk-together', 'Take a slow walk', 'Go for a short walk together, with no destination or agenda.', 'connection', 'beneficial', null, 'published', 'editorial'],
  ['read-together', 'Read something beneficial together', 'Read a short passage from a beneficial book or article and share one thought each.', 'learning', 'beneficial', null, 'published', 'editorial'],
  ['give-gift', 'Offer a small thoughtful gift', 'Give something small that shows you noticed what your spouse likes.', 'kindness', 'beneficial', null, 'published', 'editorial'],
  ['thank-specific', 'Thank your spouse specifically', 'Name one specific thing you appreciate and tell them why it mattered.', 'gratitude', 'beneficial', null, 'published', 'editorial'],
  ['tidy-together', 'Tidy one shared space', 'Spend fifteen minutes tidying a shared room together.', 'home', 'beneficial', null, 'published', 'editorial'],
  ['plan-date', 'Plan a simple date', 'Agree on a low-cost, realistic date idea and put it in the calendar.', 'connection', 'beneficial', null, 'published', 'editorial'],
  ['charity-together', 'Plan a small charity', 'Choose a cause together and decide on a modest contribution or action.', 'charity', 'beneficial', null, 'published', 'editorial'],
  ['forgive-small', 'Let go of a small annoyance', 'Choose a minor irritation to release instead of bringing it up again.', 'forgiveness', 'beneficial', null, 'published', 'editorial'],
  ['check-in', 'Ask a caring question', 'Ask “What would make today easier for you?” and listen to the answer.', 'support', 'beneficial', null, 'published', 'editorial'],
  ['unplug-hour', 'An hour without screens', 'Agree on one hour together with no phones or television.', 'connection', 'beneficial', null, 'published', 'editorial'],
  ['learn-topic', 'Learn something new together', 'Pick a topic you both want to understand better and spend twenty minutes learning about it.', 'learning', 'beneficial', null, 'published', 'editorial'],
  ['prepare-tea', 'Prepare a warm drink', 'Make tea or coffee for your spouse and sit together for a few minutes.', 'kindness', 'beneficial', null, 'published', 'editorial'],
  ['review-week', 'Look back on the week', 'Share one good moment and one thing you would like to do differently next week.', 'communication', 'beneficial', null, 'published', 'editorial'],
  ['family-gathering', 'Arrange a family gathering', 'Plan a simple meal or visit with family, keeping it manageable.', 'family', 'beneficial', null, 'published', 'editorial'],
  ['help-parents', 'Support your parents', 'Call or help your parents with something practical this week.', 'family', 'beneficial', null, 'published', 'editorial'],
  ['sunnah-smile', 'Meet your spouse with a smile', "A smiling face is mentioned as a form of charity in Jami' at-Tirmidhi 1956. Citation retained for review; not published as Sunnah until reviewed.", 'kindness', 'sunnah', "Jami' at-Tirmidhi 1956", 'draft', 'pending'],
  ['sunnah-gift', 'Exchange a gift', 'Giving gifts is encouraged in the narrated tradition. Source citation to be confirmed by reviewers before labelling as Sunnah.', 'kindness', 'sunnah', 'Pending verified citation', 'draft', 'pending'],
];
// Source ids for published beneficial activities are not required; they are general suggestions, not religious claims.
push('DELETE FROM deen_activity_definitions');
batchInsert('deen_activity_definitions', ['key', 'title', 'description', 'category', 'classification', 'source', 'source_id', 'review_status', 'status', 'position'],
  activities.map((a, i) => [a[0], a[1], a[2], a[3], a[4], a[5], null, a[7], a[6], i]), 30);

// ---- Reading room interaction points (existing home_object_actions registry) ---------------------------------
batchInsert('home_object_actions', ['id', 'object_key', 'action_key', 'label', 'description', 'route', 'illustration_key', 'position', 'enabled'], [
  ['deen-quran-stand-quran', 'quran_stand', 'quran', 'Open the Quran reader', 'Read the verified Quran from the quran stand.', '/deen/quran', 'deen', 101, 1],
  ['deen-bookshelf-learning', 'bookshelf', 'learning', 'Open Islamic learning', 'Browse reviewed Islamic knowledge collections.', '/deen/learning', 'learn', 102, 1],
  ['deen-prayer-rug-salah', 'prayer_rug', 'salah', 'Open the Salah companion', 'Prayer times, Qibla and private prayer journal.', '/deen/salah', 'heart', 103, 1],
  ['deen-tasbih-dhikr', 'tasbih_beads', 'dhikr', 'Open Dhikr & Tasbih', 'Count privately with sourced adhkar and custom targets.', '/deen/dhikr', 'deen', 104, 1],
  ['deen-writing-desk-reflections', 'writing_desk', 'reflections', 'Open the reflection journal', 'Write a private Quran reflection in your own words.', '/deen/reflections', 'mail', 105, 1],
  ['deen-lantern-ramadan', 'ramadan_lantern', 'ramadan', 'Open Ramadan Together', 'Ramadan dashboard, fasting journal and shared plans.', '/deen/ramadan', 'deen', 106, 1],
  ['deen-wall-calendar', 'wall_calendar', 'calendar', 'Open the Islamic calendar', 'Hijri dates, occasions and personal events.', '/deen/calendar', 'calendar', 107, 1],
], 20);

// ---- Seasonal home themes (cosmetic; available to every couple, never earned by worship counts) ---------------
batchInsert('home_seasonal_themes', ['key', 'name', 'season', 'description', 'preview_art', 'status', 'position'], [
  ['ramadan-nights', 'Ramadan Nights', 'ramadan', 'Warm lantern light, crescent motifs and an iftar table setting for the shared home.', 'deen', 'published', 0],
  ['eid-celebration', 'Eid Celebration', 'eid', 'Soft festive bunting, gold lanterns and a welcoming celebration corner.', 'celebrate', 'published', 1],
]);
batchInsert('home_seasonal_items', ['key', 'theme_key', 'name', 'description', 'art_key', 'slot', 'status', 'position'], [
  ['rn-lantern-gold', 'ramadan-nights', 'Golden lantern', 'A softly glowing lantern for the main room.', 'memory-festive-gold-lantern', 'lamp', 'published', 0],
  ['rn-crescent', 'ramadan-nights', 'Crescent ornament', 'A hanging crescent on the wall.', 'memory-festive-crescent-ornament', 'wall', 'published', 1],
  ['rn-rug', 'ramadan-nights', 'Woven prayer rug', 'A warm patterned rug for evening reading.', 'memory-rug', 'rug', 'published', 2],
  ['rn-dates', 'ramadan-nights', 'Date bowl', 'A table bowl of dates for iftar.', 'memory-festive-date-bowl', 'table', 'published', 3],
  ['rn-lantern-classic', 'ramadan-nights', 'Classic lantern', 'A traditional hanging lantern near the window.', 'memory-lantern', 'ceiling', 'published', 4],
  ['eid-bunting', 'eid-celebration', 'Festive bunting', 'Colourful bunting for the entryway.', 'memory-festive-bunting', 'wall', 'published', 0],
  ['eid-teapot', 'eid-celebration', 'Festive tea pot', 'A tea set ready for guests.', 'memory-festive-tea-pot', 'table', 'published', 1],
  ['eid-cushion', 'eid-celebration', 'Patterned cushion', 'A bright cushion for the sofa.', 'memory-festive-patterned-cushion', 'seating', 'published', 2],
  ['eid-gift', 'eid-celebration', 'Wrapped gift', 'A small gift box under the lantern.', 'memory-festive-gift-box', 'floor', 'published', 3],
  ['eid-garland', 'eid-celebration', 'Flower garland', 'A soft floral garland for the doorway.', 'memory-festive-flower-garland', 'wall', 'published', 4],
]);

// ---- Write file -------------------------------------------------------------------------------------------------
const header = `-- Generated by noor-together/scripts/generate-deen-seed.mts. Do not edit by hand.
-- Verified sources: Quran text & metadata (Tanzil CC BY 3.0, sha256 checked), translations (QuranEnc terms, sha256 checked),
-- supplications (NOOR lifestyle library citations). Scholarly review of transmitted supplications remains pending.
-- Quran text is verbatim; never reformat this section by hand.
`;
writeFileSync(out, `${header}${lines.join('\n')}\n`);
console.log(`wrote ${out}: ${lines.length} statements, ${(lines.join('\n').length / 1e6).toFixed(2)} MB`);
console.log(`quran ayahs: ${ayahRows.length}; translations: ${translations.map((t) => `${t.key}(${t.pack.surahs.flat().length})`).join(', ')}; duas: ${contentRows.length}; lessons: ${lessonRows.length}; activities: ${activities.length}`);
