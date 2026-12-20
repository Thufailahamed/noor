/** Guest data. Lives on the device in SQLite and works without an account or a network. */
import {
  DEFAULT_ADHKAR,
  DEFAULT_FRIDAY,
  DEFAULT_POST_SALAH,
  DEFAULT_PRAYER_ALERTS,
  DEFAULT_PRAYER_SETTINGS,
  normaliseEntry,
  type AdhkarPreferences,
  type FastEntry,
  type FastLog,
  type FridayPreferences,
  type PostSalahPreferences,
  type PrayerAlertSettings,
  type PrayerSettings,
  type Salah,
} from '@noor/lifestyle';
import {
  addHifz,
  hifzKey,
  isValidAyah,
  localDay,
  recordPlanRead,
  reviewHifz,
  type HifzItem,
  type KhatamPlan,
  type Reflection,
  type HifzRating,
  type Reciter,
  type TafsirSource,
  type TranslationEntry,
} from '@noor/quran-content';
import Storage from 'expo-sqlite/kv-store';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { strings, type Language, type StringKey } from './i18n';
import { fromLibrary, setCount, type Habit, type HabitLog } from './habits/engine';
import type { LibraryHabit } from './habits/library';
import { RAMADAN_ITEMS, type RamadanCheckin, type RamadanItem } from './ramadan-checkin';
import { DEFAULT_SHARE_CARD, type ShareCardPrefs } from './share-card-layout';

export type Goal = 'read' | 'understand' | 'memorise' | 'arabic' | 'recitation';

export interface Ref {
  surah: number;
  ayah: number;
}

export interface MyDua {
  id: string;
  title: string;
  text: string;
  at: number;
}

export interface DuaPrefs {
  /** Arabic size in the dua reader, in points. */
  arabicSize: number;
  transliteration: boolean;
  meaning: boolean;
  /** Language of dua meanings; '' follows the Quran translation. */
  language: string;
}

export const DEFAULT_DUA_PREFS: DuaPrefs = { arabicSize: 30, transliteration: true, meaning: true, language: '' };

export type ReaderMode = 'study' | 'mushaf';
export type ReaderTheme = 'auto' | 'light' | 'sepia' | 'dark' | 'night';
export type ReaderScript = 'uthmani' | 'indopak';

export interface ReaderSettings {
  mode: ReaderMode;
  script: ReaderScript;
  theme: ReaderTheme;
  /** Arabic size in study mode, in points. */
  arabicSize: number;
  /** Arabic size in mushaf mode, in points. */
  mushafSize: number;
  translationSize: number;
  showTranslation: boolean;
  showWords: boolean;
  showTransliteration: boolean;
}

export const DEFAULT_READER: ReaderSettings = {
  mode: 'study',
  script: 'uthmani',
  theme: 'auto',
  arabicSize: 38,
  mushafSize: 26,
  translationSize: 15.5,
  showTranslation: true,
  showWords: false,
  showTransliteration: false,
};

export const SIZE_LIMITS = {
  arabicSize: [22, 52],
  mushafSize: [18, 40],
  translationSize: [12, 24],
} as const;

export interface Collection {
  id: string;
  name: string;
  /** One of COLLECTION_COLORS. */
  color: string;
  createdAt: number;
  updatedAt: number;
  /** Newest first. */
  items: (Ref & { addedAt: number })[];
}

export const COLLECTION_COLORS = ['#B88A45', '#0E7A5F', '#3D6FB6', '#A4475E', '#7A5AB0', '#5E7F2A'];

export interface HistoryEntry {
  surah: number;
  ayah: number;
  mode: ReaderMode;
  /** Mushaf page, when read in mushaf mode. */
  page?: number;
  at: number;
}

/** A visit continues the last entry if it is the same surah within this long. */
const HISTORY_SESSION_MS = 30 * 60 * 1000;
const HISTORY_LIMIT = 100;

export interface SavedRecitation {
  /** The address the file came from. A new address means the recording was replaced. */
  url: string;
  bytes?: number;
  sha256?: string;
  reciter: Reciter;
}

export interface DailyActivity {
  ayahsRead: number;
  hifzReviewed: number;
  tafsirViewed: number;
  audioSeconds: number;
  aiExplained: number;
}

const EMPTY_DAY: DailyActivity = {
  ayahsRead: 0,
  hifzReviewed: 0,
  tafsirViewed: 0,
  audioSeconds: 0,
  aiExplained: 0,
};

function bumpDay(
  activity: Record<string, DailyActivity> | undefined,
  day: string,
  delta: Partial<DailyActivity>,
): Record<string, DailyActivity> {
  const base = activity ?? {};
  const prev = { ...EMPTY_DAY, ...base[day] };
  return {
    ...base,
    [day]: {
      ayahsRead: prev.ayahsRead + (delta.ayahsRead ?? 0),
      hifzReviewed: prev.hifzReviewed + (delta.hifzReviewed ?? 0),
      tafsirViewed: prev.tafsirViewed + (delta.tafsirViewed ?? 0),
      audioSeconds: prev.audioSeconds + (delta.audioSeconds ?? 0),
      aiExplained: prev.aiExplained + (delta.aiExplained ?? 0),
    },
  };
}

/** Where prayer times and the qibla are worked out for. */
export interface Place {
  name: string;
  country?: string;
  /** ISO 3166-1 alpha-2, when known. */
  cc?: string;
  latitude: number;
  longitude: number;
  /** IANA zone of the place, so its times and its day follow its own clock. Absent only in places saved before zones were kept. */
  tz?: string;
  source: 'gps' | 'city';
}

export interface ReminderSettings {
  reading: {
    enabled: boolean;
    time: string;
    second: string | null;
    days: number[];
    skipWhenDone: boolean;
  };
  suhoor: boolean;
  iftar: boolean;
  adhkar: boolean;
  fasting: boolean;
  /** When the morning and evening adhkar windows run and when their reminders come. App settings, not rulings. */
  adhkarTimes: AdhkarPreferences;
  /** A reminder as the last third of the night begins, `minutes` after its start (0 = at its start). */
  lastThird: { enabled: boolean; minutes: number };
  /** Surah Al-Kahf on Friday, by the place's own Thursday Maghrib and Friday morning. */
  kahf: FridayPreferences;
  /** A gentle reminder some minutes after each prayer time; the person starts any remembrance themselves. */
  postSalah: PostSalahPreferences;
  /** Optional reminder this many minutes before Fajr in Ramadan; 0 for none. A reminder, not a fasting rule. */
  suhoorPrecaution: number;
}

/** Sounds an adhan alert can play; see src/adhan-sounds.ts. */
export type AdhanSoundId = 'azan' | 'chime' | 'bells' | 'system';

/** Prayer alerts: how each prayer is announced, the sounds, and the screen shown at prayer time. */
export interface AdhanSettings extends PrayerAlertSettings {
  sound: AdhanSoundId;
  /** Fajr can have its own, gentler sound. */
  fajrSound: AdhanSoundId;
  /** Open the adhan screen when a prayer comes in while the app is open. */
  inApp: boolean;
}

export const DEFAULT_ADHAN: AdhanSettings = { ...DEFAULT_PRAYER_ALERTS, sound: 'azan', fajrSound: 'azan', inApp: true };

export const DEFAULT_REMINDERS: ReminderSettings = {
  reading: {
    enabled: false,
    time: '20:00',
    second: null,
    days: [0, 1, 2, 3, 4, 5, 6],
    skipWhenDone: true,
  },
  suhoor: false,
  iftar: false,
  adhkar: false,
  fasting: false,
  adhkarTimes: DEFAULT_ADHKAR,
  lastThird: { enabled: false, minutes: 0 },
  kahf: DEFAULT_FRIDAY,
  postSalah: DEFAULT_POST_SALAH,
  suhoorPrecaution: 0,
};

type Settable =
  | 'onboarded'
  | 'language'
  | 'goal'
  | 'dailyTarget'
  | 'position'
  | 'translationKey'
  | 'reciter'
  | 'tafsir'
  | 'rate'
  | 'hifzVoice'
  | 'hifzRepeat'
  | 'listeningTarget'
  | 'streaksEnabled'
  | 'qiblaCompass'
  | 'duaBookmarks'
  | 'duaRecents'
  | 'myDuas'
  | 'duaPrefs'
  | 'duaRead'
  | 'place'
  | 'prayer'
  | 'prayerAuto'
  | 'placeAuto'
  | 'placeCheckedAt'
  | 'hijriOffset'
  | 'imsakMinutes'
  | 'qadaCarried'
  | 'reminders'
  | 'adhan'
  | 'lastPage'
  | 'circleName'
  | 'shareCard'
  | 'immersiveDataSaver';

interface State {
  immersiveDataSaver: boolean;
  /** The reader's chosen habits and the days they were kept. Synced with the account. */
  habits: Habit[];
  habitLog: HabitLog;
  /** Personal Ramadan check-ins by day. On the device only; a circle learns only that you checked in. */
  ramadanCheckins: Record<string, RamadanCheckin>;
  /** The name last used in a circle, offered for the next one. */
  circleName: string;
  /** The look last chosen for share cards. */
  shareCard: ShareCardPrefs;
  setRamadanCheckin(day: string, item: RamadanItem, done: boolean): void;
  addLibraryHabit(item: LibraryHabit, title: string): void;
  addCustomHabit(title: string): void;
  editHabit(id: string, patch: Partial<Pick<Habit, 'title' | 'schedule' | 'target' | 'reminder' | 'archived'>>): void;
  toggleHabitPause(id: string): void;
  deleteHabit(id: string): void;
  logHabit(id: string, day: string, count: number): void;
  onboarded: boolean;
  language: Language;
  goal: Goal;
  dailyTarget: number;
  position: Ref | null;
  /** When the position was last read on this device, for sync: the newest one wins. */
  positionAt: number | null;
  bookmarks: Ref[];
  reader: ReaderSettings;
  collections: Collection[];
  /** Newest first. */
  history: HistoryEntry[];
  /** The last mushaf page opened. */
  lastPage: number | null;
  /** The signed in account. Its session tokens are in the device's secure storage, not here. */
  account: { email: string; id?: string; googleConnected?: boolean; passwordEnabled?: boolean } | null;
  /** Bookmarks the device and the account agreed on at the last sync, and whose they are. */
  synced: { email: string; keys: string[] } | null;
  lastSync: number | null;
  /** Editions saved on this device, as they were when downloaded. */
  downloaded: Record<string, TranslationEntry>;
  translationKey: string | null;
  reciter: Reciter | null;
  /** The chosen work only. Its commentary is never stored. */
  tafsir: TafsirSource | null;
  rate: number;
  /** The ayah by ayah recitation chosen for memorisation; null picks one. */
  hifzVoice: { id: number; name: string } | null;
  /** How many times memorisation plays an ayah; 0 repeats until stopped. */
  hifzRepeat: number;
  /** Surah recitations saved on this device, keyed "reciter:surah". */
  recitations: Record<string, SavedRecitation>;
  /** Memorisation plan, keyed "surah:ayah". */
  hifz: Record<string, HifzItem>;
  /** Per-day activity counts keyed by localDay() (YYYY-MM-DD). */
  dailyActivity: Record<string, DailyActivity>;
  /** Unique ayahs read per surah, keyed by surah number as string, sorted ascending. */
  readAyahs: Record<string, number[]>;
  /** Ayahs ("surah:ayah") already counted towards today's goal, so re-reading never counts twice. */
  readToday: { day: string; keys: string[] } | null;
  totalTafsirViewed: number;
  totalAiExplained: number;
  totalAudioSeconds: number;
  /** Daily listening goal in minutes; 0 turns it off. */
  listeningTarget: number;
  /** Streaks are optional: off hides them everywhere. */
  streaksEnabled: boolean;
  /** The compass face picked on the Qibla screen. */
  qiblaCompass: string;
  /** Saved duas, newest first. */
  duaBookmarks: string[];
  /** Recently opened duas, newest first. */
  duaRecents: string[];
  /** Supplications the reader wrote for themselves. */
  myDuas: MyDua[];
  duaPrefs: DuaPrefs;
  /** Duas marked as read today. */
  duaRead: { day: string; ids: string[] };
  /** Khatam plans, the active one (no completedDay) first or anywhere; completed ones are kept as history. */
  plans: KhatamPlan[];
  reflections: Reflection[];
  /** Reflections deleted here that the account may still hold. */
  reflectionTombstones: string[];
  /** The account the reflections were last synced with. */
  reflectionsBase: string | null;
  /** Day each milestone was first reached. */
  milestonesAt: Record<string, string>;
  reminders: ReminderSettings;
  adhan: AdhanSettings;
  place: Place | null;
  /** The place follows the device's location, checked whenever the app opens or comes back. */
  placeAuto: boolean;
  /** When the device's location was last checked, in ms. */
  placeCheckedAt: number | null;
  prayer: PrayerSettings;
  /** Method and Asr follow the place's country until the reader picks their own. */
  prayerAuto: boolean;
  /** Days added to the Hijri date for the local moon sighting, -3 to 3. */
  hijriOffset: number;
  imsakMinutes: number;
  fasts: FastLog;
  qadaCarried: number;
  /** Counts for today's adhkar, reset by day. */
  adhkarCounts: { day: string; counts: Record<string, number> };
  startPlan(plan: KhatamPlan): void;
  extendPlan(id: string, days: number): void;
  removePlan(id: string): void;
  saveReflection(input: { id: string; surah: number; ayah: number; text: string }): void;
  deleteReflection(id: string): void;
  recordMilestones(ids: string[], day: string): void;
  setFast(day: string, entry: FastEntry | null): void;
  countDhikr(id: string, count: number): void;
  resetAdhkar(ids: string[]): void;
  addToHifz(surah: number, from: number, to: number): void;
  rateHifz(surah: number, ayah: number, rating: HifzRating): void;
  removeHifzSurah(surah: number): void;
  recordAyahRead(surah: number, ayah: number): void;
  recordTafsirView(): void;
  recordAiExplain(): void;
  recordAudioSeconds(seconds: number): void;
  addRecitation(key: string, saved: SavedRecitation): void;
  removeRecitations(keys: string[]): void;
  addTranslation(entry: TranslationEntry): void;
  removeTranslation(key: string): void;
  update(patch: Partial<Pick<State, Settable>>): void;
  setReader(patch: Partial<ReaderSettings>): void;
  createCollection(name: string, color?: string): string;
  renameCollection(id: string, name: string, color?: string): void;
  deleteCollection(id: string): void;
  toggleInCollection(id: string, ref: Ref): void;
  removeFromCollection(id: string, ref: Ref): void;
  recordHistory(entry: Omit<HistoryEntry, 'at'>): void;
  clearHistory(): void;
  toggleBookmark(ref: Ref): void;
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      onboarded: false,
      language: 'en',
      goal: 'read',
      dailyTarget: 10,
      position: null,
      positionAt: null,
      bookmarks: [],
      immersiveDataSaver: false,
      reader: DEFAULT_READER,
      collections: [],
      history: [],
      lastPage: null,
      account: null,
      synced: null,
      lastSync: null,
      downloaded: {},
      translationKey: null,
      reciter: null,
      tafsir: null,
      rate: 1,
      hifzVoice: null,
      hifzRepeat: 3,
      recitations: {},
      hifz: {},
      dailyActivity: {},
      readAyahs: {},
      readToday: null,
      totalTafsirViewed: 0,
      totalAiExplained: 0,
      totalAudioSeconds: 0,
      listeningTarget: 10,
      streaksEnabled: true,
      qiblaCompass: 'emerald',
      duaBookmarks: [],
      duaRecents: [],
      myDuas: [],
      duaPrefs: DEFAULT_DUA_PREFS,
      duaRead: { day: '', ids: [] },
      plans: [],
      reflections: [],
      reflectionTombstones: [],
      reflectionsBase: null,
      milestonesAt: {},
      reminders: DEFAULT_REMINDERS,
      adhan: DEFAULT_ADHAN,
      place: null,
      placeAuto: true,
      placeCheckedAt: null,
      prayer: DEFAULT_PRAYER_SETTINGS,
      prayerAuto: true,
      hijriOffset: 0,
      imsakMinutes: 10,
      fasts: {},
      qadaCarried: 0,
      habits: [],
      habitLog: {},
      ramadanCheckins: {},
      circleName: '',
      shareCard: DEFAULT_SHARE_CARD,
      setRamadanCheckin: (day, item, done) =>
        set((s) => {
          const next = { ...s.ramadanCheckins[day], [item]: done || undefined };
          const ramadanCheckins = { ...s.ramadanCheckins };
          if (RAMADAN_ITEMS.some((k) => next[k])) ramadanCheckins[day] = next;
          else delete ramadanCheckins[day];
          return { ramadanCheckins };
        }),
      addLibraryHabit: (item, title) =>
        set((s) =>
          s.habits.some((h) => h.libraryId === item.id && !h.archived)
            ? s
            : { habits: [...s.habits, fromLibrary(item, title, randomUUID(), localDay(new Date()))] },
        ),
      addCustomHabit: (title) =>
        set((s) => {
          const clean = title.trim().slice(0, 80);
          if (!clean) return s;
          return {
            habits: [
              ...s.habits,
              {
                id: randomUUID(),
                title: clean,
                category: 'sunnah',
                schedule: { kind: 'daily' },
                target: 1,
                reminder: null,
                createdDay: localDay(new Date()),
                pauses: [],
                archived: false,
              },
            ],
          };
        }),
      editHabit: (id, patch) => set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)) })),
      toggleHabitPause: (id) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h;
            const today = localDay(new Date());
            const open = h.pauses.find((p) => !p.to);
            return {
              ...h,
              pauses: open ? h.pauses.map((p) => (p === open ? { ...p, to: today } : p)) : [...h.pauses, { from: today }],
            };
          }),
        })),
      deleteHabit: (id) =>
        set((s) => {
          const habitLog: HabitLog = {};
          for (const [day, counts] of Object.entries(s.habitLog)) {
            const rest = { ...counts };
            delete rest[id];
            if (Object.keys(rest).length) habitLog[day] = rest;
          }
          return { habits: s.habits.filter((h) => h.id !== id), habitLog };
        }),
      logHabit: (id, day, count) =>
        set((s) => {
          const habit = s.habits.find((h) => h.id === id);
          return habit ? { habitLog: setCount(s.habitLog, habit, day, count) } : s;
        }),
      adhkarCounts: { day: '', counts: {} },
      startPlan: (plan) =>
        set((s) => ({
          plans: [plan, ...s.plans.filter((p) => p.completedDay)],
        })),
      extendPlan: (id, days) =>
        set((s) => ({
          plans: s.plans.map((p) => {
            if (p.id !== id) return p;
            const end = new Date(`${p.endDay}T00:00:00Z`);
            end.setUTCDate(end.getUTCDate() + days);
            return { ...p, endDay: end.toISOString().slice(0, 10) };
          }),
        })),
      removePlan: (id) => set((s) => ({ plans: s.plans.filter((p) => p.id !== id) })),
      saveReflection: ({ id, surah, ayah, text }) =>
        set((s) => {
          const now = Date.now();
          const existing = s.reflections.find((r) => r.id === id);
          // The account's notes cannot move to another ayah: a moved reflection is a new note, and the old one goes.
          const moved = existing && existing.remoteAt !== null && (existing.surah !== surah || existing.ayah !== ayah);
          const next: Reflection =
            existing && !moved
              ? { ...existing, surah, ayah, text, updatedAt: now, dirty: true }
              : {
                  id: moved ? randomUUID() : id,
                  surah,
                  ayah,
                  text,
                  createdAt: existing?.createdAt ?? now,
                  updatedAt: now,
                  dirty: true,
                  remoteAt: null,
                };
          return {
            reflections: [next, ...s.reflections.filter((r) => r.id !== id)],
            ...(moved ? { reflectionTombstones: [...s.reflectionTombstones, id] } : null),
          };
        }),
      deleteReflection: (id) =>
        set((s) => {
          const existing = s.reflections.find((r) => r.id === id);
          return {
            reflections: s.reflections.filter((r) => r.id !== id),
            reflectionTombstones: existing?.remoteAt != null ? [...s.reflectionTombstones, id] : s.reflectionTombstones,
          };
        }),
      recordMilestones: (ids, day) =>
        set((s) => {
          const fresh = ids.filter((id) => !s.milestonesAt[id]);
          return fresh.length
            ? {
                milestonesAt: {
                  ...s.milestonesAt,
                  ...Object.fromEntries(fresh.map((id) => [id, day])),
                },
              }
            : s;
        }),
      setFast: (day, entry) =>
        set((s) => {
          const fasts = { ...s.fasts };
          if (entry) fasts[day] = normaliseEntry(entry);
          else delete fasts[day];
          return { fasts };
        }),
      countDhikr: (id, count) =>
        set((s) => {
          const day = localDay(new Date());
          const counts = s.adhkarCounts.day === day ? s.adhkarCounts.counts : {};
          return {
            adhkarCounts: {
              day,
              counts: { ...counts, [id]: Math.max(0, count) },
            },
          };
        }),
      resetAdhkar: (ids) =>
        set((s) => {
          const day = localDay(new Date());
          const counts = {
            ...(s.adhkarCounts.day === day ? s.adhkarCounts.counts : {}),
          };
          for (const id of ids) delete counts[id];
          return { adhkarCounts: { day, counts } };
        }),
      addToHifz: (surah, from, to) =>
        set((s) => ({
          hifz: addHifz(s.hifz, surah, from, to, localDay(new Date())),
        })),
      rateHifz: (surah, ayah, rating) =>
        set((s) => {
          const key = hifzKey(surah, ayah);
          const item = s.hifz[key];
          if (!item) return s;
          const day = localDay(new Date());
          return {
            hifz: { ...s.hifz, [key]: reviewHifz(item, rating, day) },
            dailyActivity: bumpDay(s.dailyActivity, day, { hifzReviewed: 1 }),
          };
        }),
      removeHifzSurah: (surah) =>
        set((s) => ({
          hifz: Object.fromEntries(Object.entries(s.hifz).filter(([key]) => !key.startsWith(`${surah}:`))),
        })),
      recordAyahRead: (surah, ayah) =>
        set((s) => {
          if (!isValidAyah(surah, ayah)) return s;
          const day = localDay(new Date());
          const key = String(surah);
          const ref = `${surah}:${ayah}`;
          const current = s.readAyahs?.[key] ?? [];
          const todayKeys = s.readToday?.day === day ? s.readToday.keys : [];
          const newEver = !current.includes(ayah);
          const newToday = !todayKeys.includes(ref);
          // A khatam plan counts its own reading, so a second khatam needs the ayahs read again.
          let plansChanged = false;
          const plans = s.plans.map((p) => {
            if (p.completedDay || day < p.startDay) return p;
            const next = recordPlanRead(p, surah, ayah, day);
            if (next !== p) plansChanged = true;
            return next;
          });
          if (!newEver && !newToday && !plansChanged) return s;
          return {
            plans: plansChanged ? plans : s.plans,
            readAyahs: newEver
              ? {
                  ...(s.readAyahs ?? {}),
                  [key]: [...current, ayah].sort((a, b) => a - b),
                }
              : s.readAyahs,
            readToday: newToday ? { day, keys: [...todayKeys, ref] } : s.readToday,
            dailyActivity: newToday ? bumpDay(s.dailyActivity, day, { ayahsRead: 1 }) : s.dailyActivity,
          };
        }),
      recordTafsirView: () =>
        set((s) => ({
          totalTafsirViewed: (s.totalTafsirViewed ?? 0) + 1,
          dailyActivity: bumpDay(s.dailyActivity, localDay(new Date()), {
            tafsirViewed: 1,
          }),
        })),
      recordAiExplain: () =>
        set((s) => ({
          totalAiExplained: (s.totalAiExplained ?? 0) + 1,
          dailyActivity: bumpDay(s.dailyActivity, localDay(new Date()), {
            aiExplained: 1,
          }),
        })),
      recordAudioSeconds: (seconds) =>
        set((s) => {
          const delta = Math.round(seconds);
          if (!Number.isFinite(delta) || delta <= 0) return s;
          return {
            totalAudioSeconds: (s.totalAudioSeconds ?? 0) + delta,
            dailyActivity: bumpDay(s.dailyActivity, localDay(new Date()), {
              audioSeconds: delta,
            }),
          };
        }),
      addRecitation: (key, saved) => set((s) => ({ recitations: { ...s.recitations, [key]: saved } })),
      removeRecitations: (keys) =>
        set((s) => ({
          recitations: Object.fromEntries(Object.entries(s.recitations).filter(([k]) => !keys.includes(k))),
        })),
      addTranslation: (entry) =>
        set((s) => ({
          downloaded: { ...s.downloaded, [entry.key]: entry },
          translationKey: entry.key,
        })),
      removeTranslation: (key) =>
        set((s) => {
          const downloaded = { ...s.downloaded };
          delete downloaded[key];
          return {
            downloaded,
            translationKey: s.translationKey === key ? null : s.translationKey,
          };
        }),
      setReader: (patch) => set((s) => ({ reader: { ...s.reader, ...patch } })),
      createCollection: (name, color) => {
        const id = randomUUID();
        set((s) => {
          const now = Date.now();
          return {
            collections: [
              {
                id,
                name: name.trim().slice(0, 60),
                color: color ?? COLLECTION_COLORS[s.collections.length % COLLECTION_COLORS.length]!,
                createdAt: now,
                updatedAt: now,
                items: [],
              },
              ...s.collections,
            ],
          };
        });
        return id;
      },
      renameCollection: (id, name, color) =>
        set((s) => ({
          collections: s.collections.map((c) =>
            c.id === id ? { ...c, name: name.trim().slice(0, 60) || c.name, color: color ?? c.color, updatedAt: Date.now() } : c,
          ),
        })),
      deleteCollection: (id) => set((s) => ({ collections: s.collections.filter((c) => c.id !== id) })),
      toggleInCollection: (id, ref) =>
        set((s) => ({
          collections: s.collections.map((c) => {
            if (c.id !== id) return c;
            const has = c.items.some((i) => i.surah === ref.surah && i.ayah === ref.ayah);
            return {
              ...c,
              updatedAt: Date.now(),
              items: has
                ? c.items.filter((i) => !(i.surah === ref.surah && i.ayah === ref.ayah))
                : [{ surah: ref.surah, ayah: ref.ayah, addedAt: Date.now() }, ...c.items],
            };
          }),
        })),
      removeFromCollection: (id, ref) =>
        set((s) => ({
          collections: s.collections.map((c) =>
            c.id === id
              ? { ...c, updatedAt: Date.now(), items: c.items.filter((i) => !(i.surah === ref.surah && i.ayah === ref.ayah)) }
              : c,
          ),
        })),
      recordHistory: (entry) =>
        set((s) => {
          if (!isValidAyah(entry.surah, entry.ayah)) return s;
          const now = Date.now();
          const [last, ...rest] = s.history;
          // Scrolling through one surah is one visit: move its entry forward instead of adding many.
          if (last && last.surah === entry.surah && last.mode === entry.mode && now - last.at < HISTORY_SESSION_MS) {
            if (last.ayah === entry.ayah && last.page === entry.page && now - last.at < 60_000) return s;
            return { history: [{ ...entry, at: now }, ...rest] };
          }
          return { history: [{ ...entry, at: now }, ...s.history].slice(0, HISTORY_LIMIT) };
        }),
      clearHistory: () => set({ history: [] }),
      update: (patch) => set('position' in patch ? { ...patch, positionAt: Date.now() } : patch),
      toggleBookmark: (ref) =>
        set((s) => {
          const same = (b: Ref) => b.surah === ref.surah && b.ayah === ref.ayah;
          return {
            bookmarks: s.bookmarks.some(same) ? s.bookmarks.filter((b) => !same(b)) : [ref, ...s.bookmarks],
          };
        }),
    }),
    {
      name: 'noor-guest-v1',
      storage: createJSONStorage(() => Storage),
      merge: (persisted, current) => {
        const p = (persisted as Partial<State> | undefined) ?? {};
        return {
          ...current,
          ...p,
          // Someone who picked a city keeps it; a device location, or none yet, follows the device.
          placeAuto: p.placeAuto ?? (!p.place || p.place.source === 'gps'),
          dailyActivity: p.dailyActivity ?? current.dailyActivity,
          readAyahs: p.readAyahs ?? current.readAyahs,
          readToday: p.readToday ?? current.readToday,
          totalTafsirViewed: p.totalTafsirViewed ?? current.totalTafsirViewed,
          totalAiExplained: p.totalAiExplained ?? current.totalAiExplained,
          totalAudioSeconds: p.totalAudioSeconds ?? current.totalAudioSeconds,
          // Settings added later merge over their defaults, so a field added in an update is never missing.
          reminders: {
            ...current.reminders,
            ...p.reminders,
            reading: { ...current.reminders.reading, ...p.reminders?.reading },
            adhkarTimes: { ...current.reminders.adhkarTimes, ...p.reminders?.adhkarTimes },
            lastThird: { ...current.reminders.lastThird, ...p.reminders?.lastThird },
            kahf: { ...current.reminders.kahf, ...p.reminders?.kahf },
            postSalah: { ...current.reminders.postSalah, ...p.reminders?.postSalah },
            suhoorPrecaution:
              typeof p.reminders?.suhoorPrecaution === 'number' ? Math.max(0, Math.min(60, p.reminders.suhoorPrecaution)) : 0,
          },
          adhan: mergeAdhan(current.adhan, p.adhan, (p.reminders as { prayers?: Partial<Record<Salah, boolean>> } | undefined)?.prayers),
          prayer: {
            ...current.prayer,
            ...p.prayer,
            adjustments: {
              ...current.prayer.adjustments,
              ...p.prayer?.adjustments,
            },
          },
          adhkarCounts: p.adhkarCounts ?? current.adhkarCounts,
          reader: { ...current.reader, ...p.reader },
          duaPrefs: { ...current.duaPrefs, ...p.duaPrefs },
          ramadanCheckins: p.ramadanCheckins ?? current.ramadanCheckins,
          habits: p.habits ?? current.habits,
          habitLog: p.habitLog ?? current.habitLog,
          shareCard: { ...current.shareCard, ...p.shareCard },
          collections: p.collections ?? current.collections,
          history: p.history ?? current.history,
        };
      },
    },
  ),
);

export function useT() {
  const language = useStore((s) => s.language);
  return (key: StringKey) => strings[language][key];
}

/**
 * Prayer alerts over their defaults. Before adhan settings existed, each prayer had an on/off reminder;
 * those carry over as a notification with the system sound.
 */
function mergeAdhan(current: AdhanSettings, saved: Partial<AdhanSettings> | undefined, legacy: Partial<Record<Salah, boolean>> | undefined): AdhanSettings {
  if (!saved) {
    if (!legacy) return current;
    const prayers = { ...current.prayers };
    for (const name of Object.keys(prayers) as Salah[]) if (legacy[name]) prayers[name] = { style: 'notify', before: 0 };
    return { ...current, prayers };
  }
  return {
    ...current,
    ...saved,
    prayers: Object.fromEntries(
      (Object.keys(current.prayers) as Salah[]).map((name) => [name, { ...current.prayers[name], ...saved.prayers?.[name] }]),
    ) as AdhanSettings['prayers'],
    jumuah: { ...current.jumuah, ...saved.jumuah },
  };
}
