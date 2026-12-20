/**
 * Phase 6.1 pure domain helpers: seasonal environments, deterministic personalization,
 * Ramadan day segments, stationery catalogues and small scheduling utilities. No I/O, no AI.
 */
export interface PersonalizationTopic {
  key: string;
  title: string;
  description: string;
}
export const PERSONALIZATION_TOPICS: readonly PersonalizationTopic[] = [
  { key: 'quran_reading', title: 'Quran reading', description: 'Reading plans, continue reading and reader shortcuts.' },
  { key: 'quran_listening', title: 'Quran listening', description: 'Quran Immersion, shared listening and audio.' },
  { key: 'duas', title: 'Duas', description: 'Dua library, Dua Letters and journal.' },
  { key: 'dhikr', title: 'Dhikr', description: 'Tasbih and morning/evening adhkar.' },
  { key: 'learning', title: 'Islamic learning', description: 'Marriage and lifestyle lessons plus Discovery.' },
  { key: 'ramadan', title: 'Ramadan planning', description: 'Ramadan Journey, calendar, meals and plans.' },
  { key: 'calendar', title: 'Islamic calendar', description: 'Hijri dates, occasions and personal events.' },
  { key: 'marriage', title: 'Marriage education', description: 'Editorial marriage and family collections.' },
  { key: 'hajj_umrah', title: 'Hajj & Umrah', description: 'Pilgrimage preparation, lists and savings.' },
  { key: 'shared_activities', title: 'Shared activities', description: 'Together Time sessions, shared goals and activities.' },
] as const;
export const PERSONALIZATION_TOPIC_KEYS = PERSONALIZATION_TOPICS.map((t) => t.key);

/** Optional dashboard sections in a deterministic order driven only by explicit topic choices. */
export const DASHBOARD_SECTIONS = ['quran', 'ramadan', 'duas', 'dhikr', 'learning', 'calendar', 'marriage', 'hajj_umrah', 'shared'] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];

const SECTION_TOPICS: Record<DashboardSection, string[]> = {
  quran: ['quran_reading', 'quran_listening'],
  ramadan: ['ramadan'],
  duas: ['duas'],
  dhikr: ['dhikr'],
  learning: ['learning'],
  calendar: ['calendar'],
  marriage: ['marriage'],
  hajj_umrah: ['hajj_umrah'],
  shared: ['shared_activities'],
};

/**
 * Deterministic section order. With personalization disabled or no topics chosen, every section
 * is shown in the default order. No religious or sensitive inference is performed.
 */
export function personalizationSections(enabled: boolean, topics: readonly string[]): DashboardSection[] {
  if (!enabled) return [...DASHBOARD_SECTIONS];
  const chosen = new Set(topics.filter((t) => PERSONALIZATION_TOPIC_KEYS.includes(t)));
  if (!chosen.size) return [...DASHBOARD_SECTIONS];
  const matching = DASHBOARD_SECTIONS.filter((section) => SECTION_TOPICS[section].some((topic) => chosen.has(topic)));
  // Keep one gentle baseline of core entry points; the rest follow the explicitly chosen topics.
  const baseline: DashboardSection[] = ['quran'];
  return [...new Set([...baseline, ...matching])];
}

export const RAMADAN_JOURNEY_ENVIRONMENTS = [
  { key: 'crescent-courtyard', name: 'Crescent Courtyard', description: 'A moonlit courtyard with a pale crescent above the arches.', palette: ['#142039', '#245447', '#D6B477', '#F8EDDA'] },
  { key: 'lantern-market', name: 'Lantern Market', description: 'Warm lanterns strung between market stalls at dusk.', palette: ['#2B1F2E', '#7A4B3A', '#E7B66B', '#F8EDDA'] },
  { key: 'peaceful-garden', name: 'Peaceful Garden', description: 'Jasmine, palms and a still fountain in soft light.', palette: ['#173B31', '#3E7D60', '#E9D3A7', '#FAF7EF'] },
  { key: 'quiet-library', name: 'Quiet Library', description: 'Tall shelves, a reading lamp and a still desk.', palette: ['#1E2C26', '#4B3D2C', '#D6B477', '#F4EBDD'] },
  { key: 'desert-sunrise', name: 'Desert Sunrise', description: 'Dunes opening into a wide golden horizon.', palette: ['#3C2A33', '#B66C4A', '#F2C67F', '#FBF1DD'] },
  { key: 'mountain-dawn', name: 'Mountain Dawn', description: 'Layered ridges under a quiet pale sky.', palette: ['#1D2E3D', '#3F6572', '#D9B77E', '#EEF4F4'] },
  { key: 'evening-village', name: 'Evening Village', description: 'Lit windows and rooftops in a peaceful village.', palette: ['#1A2438', '#384B57', '#E0B36D', '#F6E8D5'] },
  { key: 'moonlit-arches', name: 'Moonlit Arches', description: 'A long arcade washed in moonlight and lantern glow.', palette: ['#101C31', '#29455C', '#E5CC97', '#F8F2E6'] },
  { key: 'eid-courtyard', name: 'Eid Courtyard', description: 'A flower-filled courtyard prepared for celebration.', palette: ['#274A3E', '#6E9B7C', '#E7C27D', '#FFF4E6'] },
  { key: 'river-lanterns', name: 'River of Lanterns', description: 'Small lights drifting on calm evening water.', palette: ['#0F2635', '#2B5B6B', '#E9C27C', '#F3EDE1'] },
] as const;
export type RamadanEnvironmentKey = (typeof RAMADAN_JOURNEY_ENVIRONMENTS)[number]['key'];
export const RAMADAN_ENVIRONMENT_KEYS = RAMADAN_JOURNEY_ENVIRONMENTS.map((e) => e.key);

export const IMMERSION_AMBIENTS = ['stars', 'ocean', 'rain', 'sunrise', 'desert', 'moon', 'garden', 'waterfall', 'clouds', 'room', 'snow', 'lanterns'] as const;
export type ImmersionAmbient = (typeof IMMERSION_AMBIENTS)[number];
export const IMMERSION_ENVIRONMENT_KEYS = [
  'galaxy-stars', 'peaceful-ocean', 'rainy-forest', 'mountain-sunrise', 'desert-sunset', 'moonlit-courtyard',
  'flower-garden', 'waterfall', 'cloud-night-sky', 'reading-room', 'snow-mountain', 'ramadan-lantern-courtyard',
] as const;

export const GARDEN_CATEGORIES = [
  { key: 'family', title: 'Family', flower: 'jasmine' },
  { key: 'marriage', title: 'Marriage', flower: 'rose' },
  { key: 'health', title: 'Health', flower: 'daisy' },
  { key: 'career', title: 'Career', flower: 'lavender' },
  { key: 'education', title: 'Education', flower: 'tulip' },
  { key: 'children', title: 'Children', flower: 'daisy' },
  { key: 'home', title: 'Home', flower: 'olive' },
  { key: 'travel', title: 'Travel', flower: 'bluebell' },
  { key: 'aspirations', title: 'Personal aspirations', flower: 'lotus' },
] as const;
export type GardenCategory = (typeof GARDEN_CATEGORIES)[number]['key'];
export const GARDEN_CATEGORY_KEYS = GARDEN_CATEGORIES.map((c) => c.key);
export const GARDEN_FLOWERS = ['jasmine', 'rose', 'daisy', 'lavender', 'tulip', 'olive', 'bluebell', 'lotus', 'marigold', 'iris'] as const;

export const TASBIH_STYLE_META = [
  { key: 'wood', label: 'Natural wooden beads', bead: '#A97448', highlight: '#D9B48A', thread: '#6E4A2E', dark: false },
  { key: 'pearl', label: 'Pearl', bead: '#F3EEE4', highlight: '#FFFFFF', thread: '#C9BFAE', dark: false },
  { key: 'emerald', label: 'Emerald stone', bead: '#327A62', highlight: '#7EC3A5', thread: '#1D4B3B', dark: false },
  { key: 'midnight', label: 'Midnight blue', bead: '#243A63', highlight: '#6F8BC4', thread: '#142039', dark: true },
  { key: 'rose_quartz', label: 'Rose quartz-inspired', bead: '#E7B6C7', highlight: '#FBE1EA', thread: '#B87990', dark: false },
  { key: 'blossom', label: 'Blossom', bead: '#D45D8C', highlight: '#F5A6C3', thread: '#8E3558', dark: false },
  { key: 'amber', label: 'Amber', bead: '#C8832F', highlight: '#F1BE78', thread: '#7D4E1C', dark: false },
  { key: 'minimal', label: 'Minimal digital', bead: '#7A8A82', highlight: '#C7D3CC', thread: '#4D5E56', dark: false },
] as const;
export type TasbihStyleKey = (typeof TASBIH_STYLE_META)[number]['key'];
export function normalizeTasbihStyle(style: string | null | undefined): TasbihStyleKey {
  if (style === 'roseQuartz' || style === 'rose-quartz') return 'rose_quartz';
  return TASBIH_STYLE_META.some((s) => s.key === style) ? (style as TasbihStyleKey) : 'wood';
}

export const DUA_LETTER_COLLECTIONS = ['Moonlight', 'Rose Garden', 'Ramadan Lanterns', 'Ocean Blue', 'Blossom Pink', 'Golden Anniversary', 'Arabian Courtyard', 'Minimal Ivory', 'Eid Celebration'] as const;
export const EID_CARD_KEYS = ['eid-lantern', 'eid-crescent', 'eid-garden', 'eid-stars', 'eid-bunting', 'eid-rose', 'eid-ivory', 'eid-emerald'] as const;

export type DaySegment = 'night' | 'before_fajr' | 'morning' | 'afternoon' | 'evening';
/**
 * Deterministic day segment. When prayer times are available (computed locally from the user's
 * saved preferences) the segment follows Fajr, Maghrib and Isha; otherwise it falls back to a
 * gentle local-clock approximation. Never infers fasting or prayer completion.
 */
export function daySegmentFor(input: { hour: number; fajr?: number | null; maghrib?: number | null; isha?: number | null }): DaySegment {
  const h = ((input.hour % 24) + 24) % 24;
  const minutes = h * 60;
  if (typeof input.fajr === 'number' && typeof input.maghrib === 'number' && typeof input.isha === 'number') {
    const fajr = input.fajr * 60;
    const maghrib = input.maghrib * 60;
    const isha = input.isha * 60;
    if (minutes < fajr - 60) return 'night';
    if (minutes < fajr) return 'before_fajr';
    if (minutes < 12 * 60) return 'morning';
    if (minutes < maghrib) return 'afternoon';
    if (minutes < isha) return 'evening';
    return 'night';
  }
  if (h < 4) return 'night';
  if (h < 6) return 'before_fajr';
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  if (h < 20) return 'evening';
  return 'night';
}

/** Ramadan has 29 or 30 days depending on the calculated/locally adjusted month; never assume 30. */
export function journeyLengthFromDates(dates: { length: number }): 29 | 30 {
  return dates.length === 30 ? 30 : 29;
}
export function clampJourneyDay(day: number | null | undefined, length: 29 | 30): number | null {
  if (day === null || day === undefined || !Number.isFinite(day) || day < 1) return null;
  return Math.min(length, Math.floor(day));
}

/** Days until Ramadan, returned only when a date is in the future; configured countdown can be hidden. */
export function ramadanCountdownEnabled(pref: { ramadanCountdownEnabled?: boolean }): boolean {
  return pref.ramadanCountdownEnabled !== false;
}

export function canCancelScheduledLetter(letter: { status: string; scheduledFor: number | null }, now = Date.now()): boolean {
  return letter.status === 'scheduled' && typeof letter.scheduledFor === 'number' && letter.scheduledFor > now;
}

export function dueScheduledLetters<T extends { status: string; scheduledFor: number | null }>(letters: readonly T[], now = Date.now()): T[] {
  return letters.filter((l) => l.status === 'scheduled' && typeof l.scheduledFor === 'number' && l.scheduledFor <= now);
}

export type AudioRepeatMode = 'off' | 'one' | 'surah';
/** Repeat single surah or single ayah-style loop control. Pure helper for the audio player UI. */
export function nextRepeatMode(mode: AudioRepeatMode): AudioRepeatMode {
  if (mode === 'off') return 'surah';
  if (mode === 'surah') return 'one';
  return 'off';
}

export function sleepTimerRemaining(targetAt: number | null, now = Date.now()): number | null {
  if (!targetAt) return null;
  return Math.max(0, Math.ceil((targetAt - now) / 1000));
}

export function createInviteCode(seed: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < 8; i++) out += Math.floor(seed() * 10) % 10;
  return out;
}

export const RAMADAN_CALENDAR_VIEWS = ['day', 'week', 'month', 'agenda'] as const;
export type RamadanCalendarView = (typeof RAMADAN_CALENDAR_VIEWS)[number];

export function weekRangeFor(day: string, startWeekday = 1): string[] {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return [];
  const offset = (date.getUTCDay() - startWeekday + 7) % 7;
  const start = new Date(date.getTime() - offset * 86_400_000);
  return Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10));
}
