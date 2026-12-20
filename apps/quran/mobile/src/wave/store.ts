/**
 * What NOOR Wave keeps on the device, in its own entry of the app's SQLite store. It is apart from the guest data so
 * that it can be cleared alone, never reaches account sync, and never makes Quran screens re-render.
 */
import { randomUUID } from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { METHODS, type GlobalProfile } from '@noor/lifestyle';
import { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isWaveId } from './catalog';
import { REGIONS } from './regions';
import { beginSession, endSession, pauseSession, recordOf, restoreSession, resumeSession, settleSession } from './session';
import { inOrder } from './storage';
import { GLOBE_THEMES } from './themes';
import type {
  CirclePreferences,
  CircleType,
  ExplorerCities,
  GlobalPrayerPreferences,
  DurationOption,
  JournalKind,
  LanternCircle,
  PersonalReflection,
  RenderingPreferences,
  SessionRecord,
  WaveId,
  WaveNotificationPreferences,
  WavePrivacyPreferences,
  WaveSession,
} from './types';

export const DEFAULT_RENDERING: RenderingPreferences = { theme: 'natural', quality: 'auto', autoRotate: true, atmosphere: true, stars: true, reduceMotion: 'system' };
/** Everything that could share or keep something starts off. */
export const DEFAULT_PRIVACY: WavePrivacyPreferences = { anonymousParticipation: false, shareRegion: false, receiveDuas: false, saveHistory: false, region: null };
export const DEFAULT_NOTIFICATIONS: WaveNotificationPreferences = { waves: {}, sessionEnd: true, quietHours: { enabled: false, from: '22:00', to: '05:00' } };
export const DEFAULT_GLOBAL_PRAYER: GlobalPrayerPreferences = {
  layer: 'auto',
  intensity: 0.75,
  boundaries: true,
  regions: true,
  upcoming: true,
  autoFocus: false,
  approachMinutes: 20,
  profile: { mode: 'reference', method: 'MuslimWorldLeague', madhab: 'shafi', highLatitude: 'auto' },
};
export const EXPLORER_LIMIT = 12;
export const DEFAULT_CIRCLE: CirclePreferences = { shareSessions: true, fajrNudge: false, nudgeNotBefore: '04:30', muted: false, hidden: false };

export const HISTORY_LIMIT = 1000;
export const JOURNAL_MAX = 4000;
const CIRCLE_LIMIT = 10;

const clean = (v: string) => v.replace(/\s+/g, ' ').trim();
/** Letters of any script are welcome; control characters and angle brackets are not. */
const plain = /^[^\p{Cc}<>]*$/u;
const CIRCLE_TYPES = ['family-fajr', 'friends-quran', 'couples', 'tahajjud', 'ramadan-family', 'custom'] as const;

export const circleFormSchema = z.object({
  name: z.string().transform(clean).pipe(z.string().min(2, 'short').max(40, 'long').regex(plain, 'characters')),
  type: z.enum(CIRCLE_TYPES),
  intention: z.string().transform(clean).pipe(z.string().max(120, 'long').regex(plain, 'characters')),
});
export type CircleForm = { name: string; type: CircleType; intention: string };

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

// Each saved part is checked by itself, so damage to one never costs the others.
const renderingSchema = z.object({
  theme: z.enum(GLOBE_THEMES.map((t) => t.id)),
  quality: z.enum(['auto', 'high', 'balanced', 'low', 'still']),
  clouds: z.boolean().optional(),
  cloudMotion: z.boolean().optional(),
  cityLights: z.boolean().optional(),
  labels: z.boolean().optional(),
  rotationSpeed: z.number().min(0).max(3).optional(),
  autoRotate: z.boolean(),
  atmosphere: z.boolean(),
  stars: z.boolean(),
  reduceMotion: z.enum(['system', 'always']),
});
const privacySchema = z.object({ anonymousParticipation: z.boolean(), shareRegion: z.boolean(), receiveDuas: z.boolean(), saveHistory: z.boolean(), region: z.enum(REGIONS).nullable() });
const notificationSchema = z.object({
  waves: z.record(z.string(), z.literal(true)).transform((w) => Object.fromEntries(Object.entries(w).filter(([id]) => isWaveId(id)))),
  sessionEnd: z.boolean(),
  quietHours: z.object({ enabled: z.boolean(), from: hhmm, to: hhmm }),
});
const globalPrayerSchema = z.object({
  layer: z.enum(['auto', 'all', 'fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha', 'lastThird', 'morning', 'evening', 'suhoor', 'iftar', 'none']),
  intensity: z.number().min(0.2).max(1),
  boundaries: z.boolean(),
  regions: z.boolean(),
  upcoming: z.boolean(),
  autoFocus: z.boolean(),
  approachMinutes: z.union([z.literal(10), z.literal(15), z.literal(20), z.literal(30)]),
  profile: z.object({
    mode: z.enum(['reference', 'mine', 'chosen']),
    method: z.enum(METHODS.filter((m) => m !== 'MoonsightingCommittee') as [GlobalProfile['method'], ...GlobalProfile['method'][]]),
    madhab: z.enum(['shafi', 'hanafi']),
    highLatitude: z.enum(['auto', 'middle', 'seventh', 'angle']),
  }),
});
const cityIds = z.array(z.string().max(80)).transform((ids) => [...new Set(ids)].slice(0, EXPLORER_LIMIT));
const explorerSchema = z.object({ favorites: cityIds, recent: cityIds });
const recordSchema = z.object({ id: z.string(), waveId: z.custom<WaveId>(isWaveId), startedAt: z.number(), openMs: z.number().nonnegative() });
const journalSchema = z.object({ id: z.string(), kind: z.enum(['reflection', 'intention']), text: z.string().max(JOURNAL_MAX), createdAt: z.number(), updatedAt: z.number() });
const circleSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(CIRCLE_TYPES),
  intention: z.string(),
  createdAt: z.number(),
  preferences: z.object({ shareSessions: z.boolean(), fajrNudge: z.boolean(), nudgeNotBefore: hhmm, muted: z.boolean(), hidden: z.boolean() }),
});

/** A circle prepared on this device. Nobody else can see it, and it has no members but its maker. */
export type CircleDraft = z.infer<typeof circleSchema>;

export const draftToCircle = (d: CircleDraft, me: string): LanternCircle => ({
  ...d,
  status: 'draft',
  role: 'owner',
  members: [{ id: 'me', name: me, lantern: d.preferences.hidden ? 'private' : 'available', isMe: true, role: 'owner' }],
});

interface WaveData {
  rendering: RenderingPreferences;
  privacy: WavePrivacyPreferences;
  notifications: WaveNotificationPreferences;
  haptics: boolean;
  /** The session open now, or the one that just ended and is still on its completion screen. */
  session: WaveSession | null;
  history: SessionRecord[];
  journal: PersonalReflection[];
  circles: CircleDraft[];
  /** Day each reader invitation was last dismissed, by wave. */
  dismissed: Partial<Record<WaveId, string>>;
  /** How the globe shows calculated prayer times. */
  globalPrayer: GlobalPrayerPreferences;
  explorer: ExplorerCities;
}

interface WaveState extends WaveData {
  setRendering(patch: Partial<RenderingPreferences>): void;
  setPrivacy(patch: Partial<WavePrivacyPreferences>): void;
  setNotifications(patch: Partial<WaveNotificationPreferences>): void;
  setReminder(id: WaveId, on: boolean): void;
  setHaptics(on: boolean): void;
  setGlobalPrayer(patch: Partial<GlobalPrayerPreferences>): void;
  /** Adds a city to the recent list, newest first. */
  visitCity(id: string): void;
  toggleFavorite(id: string): void;
  start(id: WaveId, minutes: DurationOption, now?: number): WaveSession;
  pause(now?: number): void;
  resume(now?: number): void;
  end(now?: number): void;
  /** Closes the session if its time has passed. Safe to call often. */
  settle(now?: number): void;
  clearSession(): void;
  clearHistory(): void;
  removeRecord(id: string): void;
  saveEntry(entry: { id?: string; kind: JournalKind; text: string }, now?: number): string | null;
  deleteEntry(id: string): void;
  createCircle(form: CircleForm, now?: number): CircleDraft | null;
  editCircle(id: string, patch: { name?: string; intention?: string; preferences?: Partial<CirclePreferences> }): void;
  deleteCircle(id: string): void;
  dismiss(id: WaveId, day: string): void;
  clearAll(): void;
}

const EMPTY: WaveData = {
  rendering: DEFAULT_RENDERING,
  privacy: DEFAULT_PRIVACY,
  notifications: DEFAULT_NOTIFICATIONS,
  haptics: true,
  session: null,
  history: [],
  journal: [],
  circles: [],
  dismissed: {},
  globalPrayer: DEFAULT_GLOBAL_PRAYER,
  explorer: { favorites: [], recent: [] },
};

/** Adds a finished session to history, only if the person asked for history and it lasted long enough to mean something. */
function finish(s: Pick<WaveData, 'privacy' | 'history'>, session: WaveSession): Partial<WaveData> {
  const record = recordOf(session);
  const keep = s.privacy.saveHistory && record.openMs >= 30_000 && !s.history.some((r) => r.id === record.id);
  return { session, ...(keep ? { history: [record, ...s.history].slice(0, HISTORY_LIMIT) } : null) };
}

const list = <T>(schema: z.ZodType<T>, saved: unknown): T[] =>
  Array.isArray(saved)
    ? saved.flatMap((item) => {
        const parsed = schema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
      })
    : [];

const over = <T extends object>(schema: z.ZodType<T>, fallback: T, saved: unknown): T => {
  const parsed = schema.safeParse({ ...fallback, ...(saved && typeof saved === 'object' ? saved : null) });
  return parsed.success ? parsed.data : fallback;
};

export function mergeWave(saved: unknown): WaveData {
  const p = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof WaveData, unknown>>;
  return {
    rendering: over(renderingSchema, DEFAULT_RENDERING, p.rendering),
    privacy: over(privacySchema, DEFAULT_PRIVACY, p.privacy),
    notifications: over(notificationSchema as z.ZodType<WaveNotificationPreferences>, DEFAULT_NOTIFICATIONS, p.notifications),
    haptics: typeof p.haptics === 'boolean' ? p.haptics : true,
    session: restoreSession(p.session),
    history: list(recordSchema, p.history).slice(0, HISTORY_LIMIT),
    journal: list(journalSchema, p.journal),
    circles: list(circleSchema, p.circles),
    dismissed: p.dismissed && typeof p.dismissed === 'object' ? (p.dismissed as WaveData['dismissed']) : {},
    globalPrayer: over(globalPrayerSchema as z.ZodType<GlobalPrayerPreferences>, DEFAULT_GLOBAL_PRAYER, p.globalPrayer),
    explorer: over(explorerSchema as z.ZodType<ExplorerCities>, EMPTY.explorer, p.explorer),
  };
}

export const useWave = create<WaveState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      setRendering: (patch) => set((s) => ({ rendering: { ...s.rendering, ...patch } })),
      setPrivacy: (patch) => set((s) => ({ privacy: { ...s.privacy, ...patch } })),
      setNotifications: (patch) => set((s) => ({ notifications: { ...s.notifications, ...patch } })),
      setReminder: (id, on) =>
        set((s) => {
          const waves = { ...s.notifications.waves };
          if (on) waves[id] = true;
          else delete waves[id];
          return { notifications: { ...s.notifications, waves } };
        }),
      setHaptics: (haptics) => set({ haptics }),
      setGlobalPrayer: (patch) => set((s) => ({ globalPrayer: { ...s.globalPrayer, ...patch } })),
      visitCity: (id) => set((s) => ({ explorer: { ...s.explorer, recent: [id, ...s.explorer.recent.filter((r) => r !== id)].slice(0, EXPLORER_LIMIT) } })),
      toggleFavorite: (id) =>
        set((s) => {
          const has = s.explorer.favorites.includes(id);
          if (!has && s.explorer.favorites.length >= EXPLORER_LIMIT) return s;
          return { explorer: { ...s.explorer, favorites: has ? s.explorer.favorites.filter((f) => f !== id) : [id, ...s.explorer.favorites] } };
        }),
      start: (id, minutes, now = Date.now()) => {
        if (get().session) get().end(now);
        const session = beginSession(randomUUID(), id, minutes, now);
        set({ session });
        return session;
      },
      pause: (now = Date.now()) => set((s) => (s.session ? { session: pauseSession(s.session, now) } : s)),
      resume: (now = Date.now()) => set((s) => (s.session ? { session: resumeSession(s.session, now) } : s)),
      end: (now = Date.now()) =>
        set((s) => {
          if (!s.session || s.session.endedAt !== null) return s;
          return finish(s, endSession(settleSession(s.session, now), now));
        }),
      settle: (now = Date.now()) => {
        const s = get();
        if (!s.session) return;
        const next = settleSession(s.session, now);
        // Every set is also a save, so an unchanged session is left alone.
        if (next !== s.session) set(finish(s, next));
      },
      clearSession: () => set({ session: null }),
      clearHistory: () => set({ history: [] }),
      removeRecord: (id) => set((s) => ({ history: s.history.filter((r) => r.id !== id) })),
      saveEntry: ({ id, kind, text }, now = Date.now()) => {
        const body = text.trim().slice(0, JOURNAL_MAX);
        if (!body) return null;
        const key = id ?? randomUUID();
        set((s) => {
          const old = s.journal.find((e) => e.id === key);
          return { journal: [{ id: key, kind, text: body, createdAt: old?.createdAt ?? now, updatedAt: now }, ...s.journal.filter((e) => e.id !== key)] };
        });
        return key;
      },
      deleteEntry: (id) => set((s) => ({ journal: s.journal.filter((e) => e.id !== id) })),
      createCircle: (form, now = Date.now()) => {
        const parsed = circleFormSchema.safeParse(form);
        if (!parsed.success || get().circles.length >= CIRCLE_LIMIT) return null;
        const circle: CircleDraft = { id: randomUUID(), ...parsed.data, createdAt: now, preferences: DEFAULT_CIRCLE };
        set((s) => ({ circles: [circle, ...s.circles] }));
        return circle;
      },
      editCircle: (id, { preferences, ...patch }) =>
        set((s) => ({ circles: s.circles.map((c) => (c.id === id ? { ...c, ...patch, preferences: { ...c.preferences, ...preferences } } : c)) })),
      deleteCircle: (id) => set((s) => ({ circles: s.circles.filter((c) => c.id !== id) })),
      dismiss: (id, day) => set((s) => ({ dismissed: { ...s.dismissed, [id]: day } })),
      clearAll: () => set(EMPTY),
    }),
    {
      name: 'noor-wave-v1',
      version: 2,
      storage: createJSONStorage(() => inOrder(Storage)),
      migrate: (saved, version) => {
        const previous = saved as WaveState;
        // Phase 1 stored the user's Still choice as low.
        if (version < 2 && previous?.rendering?.quality === 'low') {
          return { ...previous, rendering: { ...previous.rendering, quality: 'still' as const } };
        }
        return previous;
      },
      merge: (saved, current) => ({ ...current, ...mergeWave(saved) }),
    },
  ),
);
