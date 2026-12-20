/**
 * Versioned widget contracts shared by the API, the mobile app and (by hand-mirrored Codable /
 * kotlinx types) the native iOS and Android widget extensions.
 *
 * Rule: a snapshot carries only what a widget renders. No access tokens, no complete records,
 * no unrevealed answers, no undelivered letter content.
 */
import { z } from 'zod';

/** Bump on any breaking change to the snapshot shape. Native readers accept MIN..CURRENT. */
export const SNAPSHOT_SCHEMA_VERSION = 1;
export const MIN_SUPPORTED_SNAPSHOT_SCHEMA = 1;
/** Bump on any breaking change to the configuration options shape. */
export const CONFIG_SCHEMA_VERSION = 1;

export const PLATFORMS = ['ios', 'android'] as const;
export type WidgetPlatform = (typeof PLATFORMS)[number];

/** Platform size families. Android sizes are launcher cells; launchers differ, layouts are responsive. */
export const IOS_SIZES = ['systemSmall', 'systemMedium', 'systemLarge', 'accessoryCircular', 'accessoryRectangular', 'accessoryInline'] as const;
export const ANDROID_SIZES = ['1x1', '2x2', '4x2', '4x4'] as const;
export const WIDGET_SIZES = [...IOS_SIZES, ...ANDROID_SIZES] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];
export const LOCK_SCREEN_SIZES: readonly WidgetSize[] = ['accessoryCircular', 'accessoryRectangular', 'accessoryInline'];

export const WIDGET_KINDS = [
  'our-pet', 'love-notes', 'love-canvas', 'together-since', 'thinking-of-you', 'prayer-times', 'our-tasks',
  'our-home', 'our-garden', 'our-memories', 'anniversary-countdown', 'reunion-countdown', 'daily-question', 'mood-together',
  'daily-appreciation', 'future-letter', 'quran-together', 'daily-dua', 'ramadan-together', 'our-calendar', 'grocery-list',
  'dream-together', 'our-day', 'game-together', 'daily-lesson',
] as const;
export type WidgetKind = (typeof WIDGET_KINDS)[number];

export const CATEGORIES = ['love', 'pets-home', 'memories', 'deen', 'ramadan', 'countdowns', 'life', 'goals', 'games', 'minimal'] as const;
export type WidgetCategory = (typeof CATEGORIES)[number];

/**
 * Honest implementation state. Only `native` means a real WidgetKit + Glance widget renders a
 * server-authorized snapshot. `preview` = in-app preview and contract only, no native widget yet.
 */
export const IMPLEMENTATION_STATUSES = ['native', 'preview', 'planned'] as const;
export type ImplementationStatus = (typeof IMPLEMENTATION_STATUSES)[number];

export const ACTION_KINDS = ['pet.care', 'task.complete', 'affection.send', 'note.react', 'drawing.react'] as const;
export type WidgetActionKind = (typeof ACTION_KINDS)[number];

/** How long a rendered snapshot may be shown before the widget falls back to a neutral state. */
export const EXPIRY_POLICIES = { short: 6 * 3_600_000, day: 26 * 3_600_000, schedule: 3 * 86_400_000 } as const;
export type ExpiryPolicy = keyof typeof EXPIRY_POLICIES;

/* ------------------------------------------------------------------ configuration ------------------------------------------------------------------ */

const id = z.string().regex(/^[\w-]{1,64}$/);
export const widgetConfigOptionsSchema = z.strictObject({
  /** Together Since: which anniversary date to count from (id from /memories/anniversary). Null = wedding date. */
  anniversaryId: id.nullable().optional(),
  /** Tasks: restrict to one task list. */
  taskListId: id.nullable().optional(),
  /** Tasks: include your own personal tasks (still needs the privacy toggle). */
  includePersonalTasks: z.boolean().optional(),
  /** Thinking of You: which gestures the buttons send, in order. */
  gestureKeys: z.array(z.string().regex(/^[a-z-]{1,40}$/)).max(4).optional(),
  /** Pet: which care actions to offer. */
  petActions: z.array(z.enum(['pet', 'feed', 'play'])).max(3).optional(),
  /** Pet: scene backdrop. */
  environment: z.string().regex(/^[a-z-]{1,40}$/).optional(),
  /** Love notes: stationery fallback when a note has none. */
  stationery: z.string().regex(/^[a-z-]{1,40}$/).optional(),
  /** Custom caption, user-written, shown on countdown-like widgets. */
  caption: z.string().trim().max(60).optional(),
});
export type WidgetConfigOptions = z.infer<typeof widgetConfigOptionsSchema>;

export const widgetConfigurationInputSchema = z.strictObject({
  kind: z.enum(WIDGET_KINDS),
  name: z.string().trim().min(1).max(40),
  size: z.enum(WIDGET_SIZES),
  platform: z.enum(PLATFORMS),
  themeKey: z.string().regex(/^[a-z-]{1,40}$/),
  appearance: z.enum(['system', 'light', 'dark']).default('system'),
  accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional(),
  options: widgetConfigOptionsSchema.default({}),
});
export type WidgetConfigurationInput = z.input<typeof widgetConfigurationInputSchema>;
export const widgetConfigurationUpdateSchema = widgetConfigurationInputSchema.omit({ kind: true, platform: true }).partial().extend({
  baseVersion: z.int().nonnegative(),
});

export interface WidgetConfigurationDto {
  id: string;
  kind: WidgetKind;
  name: string;
  size: WidgetSize;
  platform: WidgetPlatform;
  themeKey: string;
  appearance: 'system' | 'light' | 'dark';
  accent: string | null;
  options: WidgetConfigOptions;
  schemaVersion: number;
  version: number;
  createdAt: number;
  updatedAt: number;
}

/* ------------------------------------------------------------------ privacy ------------------------------------------------------------------ */

export const PRIVACY_KEYS = [
  'showLoveNotes', 'showDrawings', 'showPhotos', 'showMoods', 'showEventTitles', 'showFinancialAmounts',
  'showQuranProgress', 'showPersonalTasks', 'showSpouseName', 'lockScreenSensitive',
] as const;
export type WidgetPrivacyKey = (typeof PRIVACY_KEYS)[number];
export type WidgetPrivacy = Record<WidgetPrivacyKey, boolean>;
export const widgetPrivacyUpdateSchema = z.strictObject(Object.fromEntries(PRIVACY_KEYS.map((k) => [k, z.boolean().optional()])) as Record<WidgetPrivacyKey, z.ZodOptional<z.ZodBoolean>>);

/* ------------------------------------------------------------------ snapshots ------------------------------------------------------------------ */

export type PrivacyState = 'visible' | 'neutral' | 'hidden';
export type SnapshotState = 'ready' | 'empty' | 'needs_setup' | 'needs_pairing' | 'unavailable' | 'signed_out';

export interface SnapshotAction {
  /** Stable action kind the native layer posts back. */
  kind: WidgetActionKind;
  /** Accessibility + button label, already localized. */
  label: string;
  /** Opaque, server-issued resource reference (never trusted as authorization). */
  ref: string;
  /** Optimistic concurrency token where the underlying feature has one. */
  expectedRevision?: number;
  params?: Record<string, string>;
}

export interface PetDisplay {
  name: string;
  species: 'snow' | 'maple' | 'mist' | 'honey';
  pose: PetPose;
  accessory: string | null;
  environment: string;
  ageStage: 'Young' | 'Growing' | 'Adult';
  careToday: number;
}
export const PET_POSES = ['sleeping', 'sitting', 'playing', 'eating', 'resting', 'curious', 'garden'] as const;
export type PetPose = (typeof PET_POSES)[number];

export interface LoveNoteDisplay { id: string; title: string | null; excerpt: string | null; stationery: string; from: string | null; sentAt: number; opened: boolean }
export interface DrawingDisplay { id: string; background: string; aspect: number; strokes: { c: string; w: number; p: number[] }[]; from: string | null; sentAt: number }
export interface TogetherSinceDisplay { since: string; label: string; caption: string | null }
export interface PrayerDisplay { timeZone: string; method: string; location: string | null; days: { day: string; times: { name: string; at: string }[] }[]; notice: string | null }
export interface TaskDisplay { listName: string | null; items: { id: string; title: string; shared: boolean; version: number; due: string | null }[]; openCount: number }
export interface AffectionDisplay { gestures: { key: string; label: string; art: string }[]; lastReceived: { label: string; at: number } | null }

export type SnapshotData =
  | { kind: 'our-pet'; pet: PetDisplay | null }
  | { kind: 'love-notes'; note: LoveNoteDisplay | null }
  | { kind: 'love-canvas'; drawing: DrawingDisplay | null }
  | { kind: 'together-since'; together: TogetherSinceDisplay | null }
  | { kind: 'thinking-of-you'; affection: AffectionDisplay }
  | { kind: 'prayer-times'; prayer: PrayerDisplay | null }
  | { kind: 'our-tasks'; tasks: TaskDisplay }
  /** NOOR Academy daily lesson (Phase 10). Non-sensitive reviewed content only:
   *  safety/adult topics and private progress can never appear in a snapshot. */
  | { kind: 'daily-lesson'; lesson: { key: string; title: string; insight: string; minutes: number } | null };

export interface WidgetTheme {
  key: string;
  primary: string;
  soft: string;
  background: string;
  text: string;
  muted: string;
  dark: { primary: string; soft: string; background: string; text: string; muted: string };
}

export interface WidgetSnapshot {
  schemaVersion: number;
  widgetKind: WidgetKind;
  configurationId: string;
  /** Hashed account scope: lets the native layer drop snapshots that belong to another account. */
  accountScope: string;
  generatedAt: number;
  expiresAt: number;
  revision: string;
  state: SnapshotState;
  privacy: PrivacyState;
  /** Fully resolved light+dark palette, so native code never re-derives themes. */
  theme: WidgetTheme;
  appearance: 'system' | 'light' | 'dark';
  size: WidgetSize;
  title: string;
  /** Deep link opened when the widget body is tapped. Always a validated app route. */
  link: string;
  actions: SnapshotAction[];
  data: SnapshotData | null;
}

export interface SnapshotBundle {
  schemaVersion: number;
  accountScope: string;
  generatedAt: number;
  snapshots: WidgetSnapshot[];
}

/* ------------------------------------------------------------------ actions ------------------------------------------------------------------ */

export const widgetActionSchema = z.strictObject({
  kind: z.enum(ACTION_KINDS),
  configurationId: z.uuid(),
  ref: z.string().min(1).max(80),
  expectedRevision: z.int().nonnegative().optional(),
  idempotencyKey: z.string().regex(/^[\w-]{16,64}$/),
  createdAt: z.int().positive(),
  params: z.record(z.string().regex(/^[a-zA-Z]{1,20}$/), z.string().max(60)).optional(),
});
export type WidgetActionInput = z.infer<typeof widgetActionSchema>;
export type WidgetActionStatus = 'succeeded' | 'conflict' | 'rejected' | 'expired' | 'failed';
export interface WidgetActionReceipt { idempotencyKey: string; status: WidgetActionStatus; message: string; replayed: boolean; completedAt: number }

/** Offline queued actions older than this are dropped rather than replayed. */
export const ACTION_MAX_AGE_MS = 24 * 3_600_000;
