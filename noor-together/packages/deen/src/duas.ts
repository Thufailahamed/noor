/**
 * Dua library projection over the curated, sourced NOOR lifestyle dataset.
 *
 * - Quranic supplications are references only; the Arabic shown is the verified Tanzil text.
 * - Transmitted supplications carry Arabic, transliteration, meaning and the cited collection.
 * - Personal supplications (user-written) are never labelled Quran or Hadith.
 *
 * The NOOR editorial meanings are our own renderings, not a published translation. Scholarly
 * review status is tracked separately from source citation.
 */
import { ALL_DUAS, ADHKAR, DUA_COLLECTIONS, DUA_EXTRA, duaOfTheDay, duaMeaning, searchDuas, type AdhkarCategory, type Dua } from '@noor/lifestyle';

export { ALL_DUAS, ADHKAR, DUA_COLLECTIONS, DUA_EXTRA, duaOfTheDay, duaMeaning, searchDuas, type AdhkarCategory, type Dua };

/** Dua categories requested for the NOOR Together library. */
export const DUA_CATEGORIES = [
  'morning', 'evening', 'before_sleep', 'after_waking', 'after_prayer', 'forgiveness', 'gratitude', 'protection', 'guidance',
  'marriage', 'family', 'children', 'parents', 'health', 'hardship', 'travel', 'ramadan', 'hajj', 'umrah', 'rizq', 'general',
] as const;
export type DuaCategory = (typeof DUA_CATEGORIES)[number];

export const DUA_CATEGORY_META: Record<DuaCategory, { title: string; description: string }> = {
  morning: { title: 'Morning', description: 'Supplications for the start of the day.' },
  evening: { title: 'Evening', description: 'Supplications for the evening.' },
  before_sleep: { title: 'Before sleep', description: 'Supplications before resting.' },
  after_waking: { title: 'After waking', description: 'Supplications on waking.' },
  after_prayer: { title: 'After prayer', description: 'Remembrances after the prayer.' },
  forgiveness: { title: 'Forgiveness', description: 'Seeking forgiveness.' },
  gratitude: { title: 'Gratitude', description: 'Thanking Allah.' },
  protection: { title: 'Protection', description: 'Seeking protection.' },
  guidance: { title: 'Guidance', description: 'Asking for guidance and steadfastness.' },
  marriage: { title: 'Marriage', description: 'Supplications for marriage and a peaceful home.' },
  family: { title: 'Family', description: 'Supplications for family.' },
  children: { title: 'Children', description: 'Supplications for children.' },
  parents: { title: 'Parents', description: 'Supplications for parents.' },
  health: { title: 'Health', description: 'Supplications for wellbeing.' },
  hardship: { title: 'Hardship', description: 'Supplications in difficulty and distress.' },
  travel: { title: 'Travel', description: 'Supplications for travel.' },
  ramadan: { title: 'Ramadan', description: 'Supplications for fasting and Ramadan.' },
  hajj: { title: 'Hajj', description: 'Supplications relevant to Hajj.' },
  umrah: { title: 'Umrah', description: 'Supplications relevant to Umrah.' },
  rizq: { title: 'Rizq', description: 'Supplications for provision.' },
  general: { title: 'General', description: 'Everyday supplications.' },
};

const MAP: Record<string, DuaCategory[]> = {
  'ayat-al-kursi': ['morning', 'evening', 'before_sleep', 'protection'],
  'three-quls': ['morning', 'evening', 'before_sleep', 'protection'],
  'baqarah-end': ['before_sleep', 'protection'],
  'q-2-201': ['general', 'rizq', 'guidance'],
  'q-2-127': ['marriage', 'family'],
  'q-2-286': ['forgiveness', 'hardship'],
  'q-3-8': ['guidance'],
  'q-7-23': ['forgiveness'],
  'q-14-40': ['family', 'marriage', 'children'],
  'q-17-24': ['parents', 'family'],
  'q-18-10': ['guidance', 'hardship'],
  'q-20-25': ['general'],
  'q-20-114': ['general'],
  'q-21-87': ['hardship'],
  'q-23-118': ['forgiveness'],
  'q-25-74': ['marriage', 'family', 'children'],
  'q-59-10': ['forgiveness', 'family'],
  'q-43-13': ['travel', 'gratitude'],
  asbahna: ['morning'], amsayna: ['evening'], 'bika-asbahna': ['morning'], 'bika-amsayna': ['evening'],
  'sayyid-al-istighfar': ['morning', 'evening', 'forgiveness'],
  'bismillah-la-yadurru': ['morning', 'evening', 'protection'],
  raditu: ['morning', 'evening', 'gratitude'],
  'subhanallah-wa-bihamdihi-100': ['morning', 'evening', 'gratitude'],
  'kalimat-tammat': ['evening', 'protection'],
  'istighfar-3': ['after_prayer', 'forgiveness'],
  'antas-salam': ['after_prayer'],
  'la-mania': ['after_prayer', 'gratitude'],
  'tasbih-33': ['after_prayer', 'before_sleep'], 'tahmid-33': ['after_prayer', 'before_sleep'], 'takbir-33': ['after_prayer'],
  'tahlil-100th': ['after_prayer', 'gratitude'], ainni: ['after_prayer', 'guidance'],
  'takbir-34-sleep': ['before_sleep'], 'bismika-amutu': ['before_sleep'], 'qini-adhabak': ['before_sleep', 'protection'],
  ahyana: ['after_waking'],
  'subhanallah-wa-bihamdihi-day': ['general'], 'tahlil-100': ['general'], 'two-light-words': ['general'], 'istighfar-100': ['forgiveness'], salawat: ['general'],
  'after-adhan': ['general'], 'enter-mosque': ['general'], 'leave-mosque': ['general'],
  'leave-home': ['general', 'travel'], 'enter-home': ['family', 'general'],
  'before-eating': ['gratitude'], 'forgot-bismillah': ['general'], 'after-eating': ['gratitude'],
  'breaking-fast': ['ramadan'], 'laylat-al-qadr': ['ramadan', 'forgiveness'], 'inni-saim': ['ramadan'],
  karb: ['hardship'], 'hamm-hazan': ['hardship'], 'ya-hayyu': ['hardship', 'guidance'], 'rahmataka-arju': ['hardship'],
  'difficult-matter': ['hardship'], anger: ['hardship'], debt: ['rizq', 'hardship'], qaddarallah: ['hardship'],
  'fear-of-people': ['protection', 'hardship'], 'bad-dream': ['protection'],
  'visit-sick': ['health'], ruqyah: ['health'], 'ask-shifa': ['health'], pain: ['health'], 'afiyah-body': ['health'], 'afw-afiyah': ['health', 'forgiveness'],
  rain: ['gratitude'], 'after-rain': ['gratitude'], wind: ['protection'], 'new-moon': ['general'], sneezing: ['gratitude'], 'good-news': ['gratitude'], 'bad-news': ['hardship'],
  'ilm-nafi': ['guidance'], anfani: ['guidance'], muqallib: ['guidance'], 'huda-tuqa': ['guidance'],
  'zawal-nimah': ['gratitude', 'protection'], 'ajz-kasal': ['hardship'], 'sharri-ma-amiltu': ['protection', 'forgiveness'],
  'protect-children': ['children', 'protection'], 'zalamtu-nafsi': ['forgiveness'], 'tub-alayya': ['forgiveness', 'hardship'], 'kaffarat-majlis': ['forgiveness'],
  greeting: ['general'], jazakallah: ['gratitude'], marriage: ['marriage', 'family'],
  'travel-ease': ['travel'], 'travel-return': ['travel'], 'farewell-traveller': ['travel'], 'travel-climb': ['travel'],
  'guest-for-host': ['general'], 'gave-drink': ['general'], 'fasting-guest': ['ramadan'],
  'enter-toilet': ['general'], 'leave-toilet': ['forgiveness'], 'before-wudu': ['general'], 'after-wudu': ['general', 'gratitude'],
  'getting-dressed': ['gratitude'], 'new-clothes': ['gratitude'], istiftah: ['after_prayer'], ruku: ['after_prayer'], 'rising-ruku': ['after_prayer'],
  sujud: ['after_prayer'], 'between-sajdas': ['after_prayer'], 'before-salam': ['after_prayer'], 'qunut-witr': ['after_prayer', 'guidance'],
  istikhara: ['guidance', 'marriage'],
};

const EXTRA_MAP: Record<string, DuaCategory[]> = {
  'protected-children': ['children'],
  'travel-ease': ['travel'],
  'protection-family': ['marriage', 'family', 'protection'],
  'for-spouse': ['marriage'],
  'for-home': ['family', 'marriage'],
};

export function duaCategories(dua: Pick<Dua, 'id' | 'categories' | 'title'>): DuaCategory[] {
  const mapped = new Set<DuaCategory>(MAP[dua.id] ?? EXTRA_MAP[dua.id] ?? []);
  if (!mapped.size) {
    if (dua.categories.includes('quranic')) mapped.add('general');
    if (dua.categories.includes('morning')) mapped.add('morning');
    if (dua.categories.includes('evening')) mapped.add('evening');
    if (dua.categories.includes('sleep')) mapped.add('before_sleep');
    if (dua.categories.includes('waking')) mapped.add('after_waking');
    if (dua.categories.includes('after-prayer')) mapped.add('after_prayer');
    if (dua.categories.includes('fasting')) mapped.add('ramadan');
    if (dua.categories.includes('travel')) mapped.add('travel');
    if (dua.categories.includes('distress')) mapped.add('hardship');
    if (dua.categories.includes('home')) mapped.add('family');
  }
  // Duas with titles under marriage/family keywords are offered for spouses too.
  const title = (dua.title?.en ?? '').toLowerCase();
  if (/spouse|marriage|married|husband|wife|home|family|child|parent/.test(title)) mapped.add('marriage');
  if (!mapped.size) mapped.add('general');
  return [...mapped];
}

/** Dua specifically relevant to "Dua for My Spouse". */
export function isSpouseRelevant(dua: Dua): boolean {
  const cats = duaCategories(dua);
  const title = (dua.title?.en ?? '').toLowerCase();
  return cats.some((c) => ['marriage', 'family', 'children', 'parents', 'health', 'guidance', 'rizq', 'hardship', 'protection', 'forgiveness', 'gratitude'].includes(c))
    || /spouse|marriage|married|husband|wife|home|family|child|parent/.test(title)
    || ['q-25-74', 'q-2-127', 'q-14-40', 'q-17-24', 'protect-children', 'for-spouse', 'for-home'].includes(dua.id);
}

export interface DuaCatalogItem {
  id: string;
  kind: 'quranic' | 'transmitted';
  title: { en: string; ar: string } | null;
  categories: DuaCategory[];
  spouseRelevant: boolean;
  /** Present only for transmitted supplications; Quranic items reference verified verses instead. */
  arabic: string | null;
  transliteration: string | null;
  meaning: string | null;
  quran: { surah: number; from: number; to: number }[] | null;
  count: number;
  source: string;
  virtue: { en: string; ar: string } | null;
  contentClassification: 'quranic_reference' | 'transmitted_dua';
  reviewNote: string;
}

export function duaCatalogItem(dua: Dua): DuaCatalogItem {
  const quranic = Boolean(dua.quran?.length);
  return {
    id: dua.id,
    kind: quranic ? 'quranic' : 'transmitted',
    title: dua.title ?? null,
    categories: duaCategories(dua),
    spouseRelevant: isSpouseRelevant(dua),
    arabic: quranic ? null : (dua.arabic ?? null),
    transliteration: quranic ? null : (dua.transliteration ?? null),
    meaning: quranic ? null : (dua.meaning ?? null),
    quran: dua.quran ?? null,
    count: dua.count,
    source: dua.source,
    virtue: dua.virtue ?? null,
    contentClassification: quranic ? 'quranic_reference' : 'transmitted_dua',
    reviewNote: 'Citation retained from the NOOR lifestyle library. Scholarly authenticity review is pending before production release.',
  };
}

export const DUA_CATALOG: DuaCatalogItem[] = ALL_DUAS.map(duaCatalogItem);

export function duasByCategory(category: DuaCategory): DuaCatalogItem[] {
  return DUA_CATALOG.filter((d) => d.categories.includes(category));
}

export function spouseDuas(): DuaCatalogItem[] {
  return DUA_CATALOG.filter((d) => d.spouseRelevant);
}

/** Category labels for user-written personal duas (not sourced content). */
export const JOURNAL_CATEGORIES = ['marriage', 'family', 'health', 'children', 'education', 'career', 'rizq', 'home', 'travel', 'hajj_umrah', 'growth', 'gratitude', 'other'] as const;
export type JournalCategory = (typeof JOURNAL_CATEGORIES)[number];

/** Mapping from the source dataset's categories for institution/legacy rows. */
export const ADHKAR_CATEGORY_LABELS: Record<AdhkarCategory, string> = {
  morning: 'Morning', evening: 'Evening', 'after-prayer': 'After prayer', sleep: 'Before sleep', waking: 'After waking',
  daily: 'Through the day', quranic: 'Quranic supplications', mosque: 'Mosque', home: 'Home', food: 'Food & drink',
  fasting: 'Fasting', travel: 'Travel', distress: 'Hardship & distress',
};

/** Stable deterministic daily index (no randomness, same for all users on the same local day). */
export function dailyIndex(day: string, size: number): number {
  if (size <= 0) return 0;
  let hash = 2166136261;
  for (const c of day) {
    hash ^= c.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash % size;
}
