/** The widget registry: one typed, versioned definition per widget kind. */
import type { ImplementationStatus, WidgetActionKind, WidgetCategory, WidgetKind, WidgetPlatform, WidgetPrivacyKey, WidgetSize } from './contracts';
import type { ExpiryPolicy } from './contracts';

export interface RefreshPolicy {
  /** Shortest interval the native timeline asks for. The OS may refresh later, never guaranteed. */
  minIntervalMinutes: number;
  /** Data source events that should trigger a coalesced reload request from the app. */
  invalidatedBy: string[];
  /** Native timeline can advance on its own (e.g. prayer boundaries, day rollover) without network. */
  localTimeline: boolean;
}

export interface WidgetDefinition {
  kind: WidgetKind;
  version: number;
  name: string;
  description: string;
  category: WidgetCategory;
  platforms: WidgetPlatform[];
  sizes: { ios: WidgetSize[]; android: WidgetSize[] };
  /** Minimum OS for the native widget; interactive buttons need iOS 17 / Android 12 Glance actions. */
  minOs: { ios: string; android: number };
  interactiveMinOs?: { ios: string; android: number };
  dataRequirements: string[];
  configurable: (keyof import('./contracts').WidgetConfigOptions)[];
  actions: WidgetActionKind[];
  refresh: RefreshPolicy;
  expiry: ExpiryPolicy;
  /** Privacy toggles that must be on before content (not just a neutral state) is shown. */
  privacy: WidgetPrivacyKey[];
  /** Content that must never appear on a lock-screen accessory unless lockScreenSensitive is on. */
  sensitive: boolean;
  needsPartner: boolean;
  themes: 'all' | string[];
  /** null = free; otherwise the entitlement unlocking premium designs (never the data itself). */
  premiumDesigns: string | null;
  previewArt: string;
  /** App route opened by a body tap; must pass safeRoute. */
  route: string;
  status: ImplementationStatus;
}

const BOTH: WidgetPlatform[] = ['ios', 'android'];
const HOME: WidgetDefinition['sizes'] = { ios: ['systemSmall', 'systemMedium'], android: ['2x2', '4x2'] };
const HOME_L: WidgetDefinition['sizes'] = { ios: ['systemSmall', 'systemMedium', 'systemLarge'], android: ['2x2', '4x2', '4x4'] };
const MIN = { ios: '17.0', android: 26 };
const INTERACTIVE = { ios: '17.0', android: 26 };

function def(d: Omit<WidgetDefinition, 'version' | 'platforms' | 'minOs' | 'themes'> & Partial<Pick<WidgetDefinition, 'platforms' | 'minOs' | 'themes'>>): WidgetDefinition {
  return { version: 1, platforms: BOTH, minOs: MIN, themes: 'all', ...d };
}

const planned = (kind: WidgetKind, name: string, description: string, category: WidgetCategory, route: string, extra: Partial<WidgetDefinition> = {}): WidgetDefinition =>
  def({
    kind, name, description, category, route, sizes: HOME, dataRequirements: [], configurable: [], actions: [],
    refresh: { minIntervalMinutes: 60, invalidatedBy: [], localTimeline: false }, expiry: 'day', privacy: [], sensitive: false,
    needsPartner: true, premiumDesigns: 'widgets.premium', previewArt: `widget-${kind}`, status: 'planned', ...extra,
  });

export const WIDGET_DEFINITIONS: readonly WidgetDefinition[] = [
  def({
    kind: 'our-pet', name: 'Our Pet', description: 'Your shared companion, resting in its favourite spot. Pet, feed or play from the home screen.',
    category: 'pets-home', sizes: HOME_L, interactiveMinOs: INTERACTIVE, dataRequirements: ['world.pet'], configurable: ['petActions', 'environment'],
    actions: ['pet.care'], refresh: { minIntervalMinutes: 60, invalidatedBy: ['world.updated'], localTimeline: true }, expiry: 'day',
    privacy: [], sensitive: false, needsPartner: false, premiumDesigns: 'widgets.premium', previewArt: 'widget-pet', route: '/home/pets', status: 'native',
  }),
  def({
    kind: 'love-notes', name: 'Love Notes', description: 'The latest note from your spouse, on stationery. Hidden until you turn it on.',
    category: 'love', sizes: HOME_L, dataRequirements: ['love_notes.inbox'], configurable: ['stationery'], actions: ['note.react'], interactiveMinOs: INTERACTIVE,
    refresh: { minIntervalMinutes: 30, invalidatedBy: ['love_note.created', 'love_note.updated'], localTimeline: false }, expiry: 'short',
    privacy: ['showLoveNotes'], sensitive: true, needsPartner: true, premiumDesigns: 'widgets.premium', previewArt: 'widget-love-note',
    route: '/connect/letters', status: 'native',
  }),
  def({
    kind: 'love-canvas', name: 'Love Canvas', description: 'A handwritten drawing from your spouse. Tap to reply with your own.',
    category: 'love', sizes: HOME_L, dataRequirements: ['drawings.received'], configurable: [], actions: ['drawing.react'], interactiveMinOs: INTERACTIVE,
    refresh: { minIntervalMinutes: 30, invalidatedBy: ['drawing.created'], localTimeline: false }, expiry: 'short',
    privacy: ['showDrawings'], sensitive: true, needsPartner: true, premiumDesigns: 'widgets.premium', previewArt: 'widget-canvas',
    route: '/connect/drawing', status: 'native',
  }),
  def({
    kind: 'together-since', name: 'Together Since', description: 'Years, months and days since your Nikah or wedding. Counted on device.',
    category: 'countdowns', sizes: { ios: ['systemSmall', 'systemMedium', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular'], android: ['2x2', '4x2'] },
    dataRequirements: ['memories.anniversary'], configurable: ['anniversaryId', 'caption'], actions: [],
    refresh: { minIntervalMinutes: 720, invalidatedBy: ['anniversary.updated'], localTimeline: true }, expiry: 'schedule',
    privacy: [], sensitive: false, needsPartner: false, premiumDesigns: 'widgets.premium', previewArt: 'widget-together', route: '/memories/anniversary', status: 'native',
  }),
  def({
    kind: 'thinking-of-you', name: 'Thinking of You', description: 'Send a hug, a flower or a smile in one tap. No pressure to reply.',
    category: 'love', sizes: { ios: ['systemSmall', 'systemMedium', 'accessoryCircular'], android: ['2x2', '4x2'] }, interactiveMinOs: INTERACTIVE,
    dataRequirements: ['interactions.definitions'], configurable: ['gestureKeys'], actions: ['affection.send'],
    refresh: { minIntervalMinutes: 120, invalidatedBy: ['interaction.created'], localTimeline: false }, expiry: 'schedule',
    privacy: [], sensitive: false, needsPartner: true, premiumDesigns: null, previewArt: 'widget-thinking', route: '/connect/send-love', status: 'native',
  }),
  def({
    kind: 'prayer-times', name: 'Prayer Times', description: 'Next prayer and today’s schedule for your chosen location and method. Works offline for three days.',
    category: 'deen', sizes: { ios: ['systemSmall', 'systemMedium', 'systemLarge', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular'], android: ['2x2', '4x2', '4x4'] },
    dataRequirements: ['deen.prayer.times'], configurable: [], actions: [],
    refresh: { minIntervalMinutes: 720, invalidatedBy: ['deen.preferences.updated'], localTimeline: true }, expiry: 'schedule',
    privacy: [], sensitive: false, needsPartner: false, premiumDesigns: null, previewArt: 'widget-prayer', route: '/deen/salah', status: 'native',
  }),
  def({
    kind: 'our-tasks', name: 'Our Tasks', description: 'Today’s shared household tasks. Tick one off without opening the app.',
    category: 'life', sizes: HOME_L, interactiveMinOs: INTERACTIVE, dataRequirements: ['life.tasks.today'], configurable: ['taskListId', 'includePersonalTasks'],
    actions: ['task.complete'], refresh: { minIntervalMinutes: 30, invalidatedBy: ['task.completed', 'task.updated', 'task.created'], localTimeline: false }, expiry: 'short',
    privacy: [], sensitive: false, needsPartner: false, premiumDesigns: null, previewArt: 'widget-tasks', route: '/future/tasks', status: 'native',
  }),
  planned('our-home', 'Our Home', 'A snapshot of your saved room, furniture and all.', 'pets-home', '/home/rooms'),
  planned('our-garden', 'Our Garden', 'Your shared garden in its current season.', 'pets-home', '/home/pets'),
  planned('our-memories', 'Our Memories', 'Photos you approve, rotating gently.', 'memories', '/memories/overview', { privacy: ['showPhotos'], sensitive: true }),
  planned('anniversary-countdown', 'Anniversary', 'Days until your next anniversary.', 'countdowns', '/memories/anniversary', { needsPartner: false }),
  planned('reunion-countdown', 'Reunion', 'Days until you are together again.', 'countdowns', '/connect/long-distance'),
  planned('daily-question', 'Daily Question', 'Today’s question, never your spouse’s answer before reveal.', 'love', '/connect/question'),
  planned('mood-together', 'Mood Together', 'Only the mood your spouse chose to share.', 'love', '/connect/partner-mood', { privacy: ['showMoods'], sensitive: true }),
  planned('daily-appreciation', 'Appreciation', 'A saved appreciation note.', 'love', '/connect/appreciations', { sensitive: true }),
  planned('future-letter', 'Future Letter', 'A countdown to a sealed letter. Contents stay sealed.', 'love', '/connect/scheduled-letters'),
  planned('quran-together', 'Quran Together', 'Your shared Quran goal, without comparison.', 'deen', '/deen/goals', { privacy: ['showQuranProgress'], premiumDesigns: null }),
  planned('daily-dua', 'Daily Dua', 'A source-verified dua with translation.', 'deen', '/deen/duas', { needsPartner: false, premiumDesigns: null }),
  planned('ramadan-together', 'Ramadan', 'Suhoor, Iftar and the day of Ramadan.', 'ramadan', '/deen/ramadan', { needsPartner: false, premiumDesigns: null }),
  planned('our-calendar', 'Our Calendar', 'Upcoming shared events.', 'life', '/future/calendar', { privacy: ['showEventTitles'] }),
  planned('grocery-list', 'Groceries', 'Remaining shopping items, tick as you go.', 'life', '/future/shopping', { premiumDesigns: null }),
  planned('dream-together', 'Dream Together', 'A shared goal’s progress. Amounts hidden by default.', 'goals', '/future/savings-visual', { privacy: ['showFinancialAmounts'] }),
  planned('our-day', 'Our Day', 'Next appointment, task and meal.', 'life', '/future/planner'),
  planned('game-together', 'Game Together', 'Pending invitations and your turn.', 'games', '/play/history'),
  planned('daily-lesson', 'Daily Lesson', 'Today’s short NOOR Academy lesson. Reviewed, non-sensitive content only — never private progress or safety topics. Native rendering pending.', 'deen', '/learn/daily', { needsPartner: false, premiumDesigns: null }),
];

export const definitionFor = (kind: WidgetKind) => WIDGET_DEFINITIONS.find((d) => d.kind === kind);

export function supportsSize(d: WidgetDefinition, size: WidgetSize): boolean {
  return [...d.sizes.ios, ...d.sizes.android].includes(size);
}

export function validateRegistry(defs: readonly WidgetDefinition[] = WIDGET_DEFINITIONS): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const d of defs) {
    if (seen.has(d.kind)) problems.push(`${d.kind}: duplicate kind`);
    seen.add(d.kind);
    if (!d.sizes.ios.length && !d.sizes.android.length) problems.push(`${d.kind}: no sizes`);
    if (!d.route.startsWith('/')) problems.push(`${d.kind}: route must be an app path`);
    if (d.sensitive && d.sizes.ios.some((s) => s.startsWith('accessory')) && d.privacy.length === 0) problems.push(`${d.kind}: sensitive lock-screen widget needs a privacy key`);
    if (d.actions.length && !d.interactiveMinOs) problems.push(`${d.kind}: actions need interactiveMinOs`);
    if (d.status === 'native' && d.refresh.minIntervalMinutes < 15) problems.push(`${d.kind}: refresh below platform budget`);
  }
  return problems;
}
