import { z } from 'zod';

export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const password = z.string().min(10, 'Use at least 10 characters').max(128);
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine((v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
}, 'Not a real date');
export const id = z.string().min(1).max(64);
export const languages = ['en', 'ar', 'ur', 'tr', 'id', 'ms', 'bn', 'fr', 'ta', 'si'] as const;
/** Moods offered in the check-in since Phase 4. */
export const currentMoods = [
  'happy', 'peaceful', 'excited', 'loved', 'grateful', 'hopeful', 'relaxed', 'tired',
  'stressed', 'worried', 'sad', 'lonely', 'overwhelmed', 'missing', 'thoughtful', 'space', 'frustrated',
] as const;
/** Earlier moods stay valid so older clients and stored entries keep working. */
export const legacyMoods = ['joyful', 'calm'] as const;
export const checkinMoods = [...currentMoods] as const;
export const moods = [...currentMoods, ...legacyMoods] as const;
export const sensibilities = ['general', 'reflective', 'sensitive', 'religious'] as const;
export const stages = ['newlywed', 'established', 'parents', 'expecting', 'long_distance'] as const;
export const contentMoods = currentMoods;

export const registerSchema = z.object({ email, password, displayName: z.string().trim().min(1).max(60) });
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });
export const forgotSchema = z.object({ email });
export const oneTimeCode = z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digit code');
export const verifyEmailSchema = z.object({ code: oneTimeCode });
export const resetSchema = z.object({ email, code: oneTimeCode, password });
export const appleSchema = z.object({
  identityToken: z.string().min(20).max(4096),
  nonce: z.string().min(16).max(128),
  displayName: z.string().trim().max(60).optional(),
});
export const deleteAccountSchema = z.object({ confirm: z.literal('DELETE'), password: z.string().max(128).optional() });

export const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
  language: z.enum(languages),
  timeZone: z.string().min(1).max(64),
  birthday: isoDate.nullable(),
}).partial();

const minuteOfDay = z.number().int().min(0).max(1439).nullable();
export const preferencesSchema = z.object({
  appearance: z.enum(['system', 'light', 'dark']),
  season: z.enum(['default', 'ramadan', 'eid']),
  reduceMotion: z.boolean(),
  haptics: z.boolean(),
  quietStart: minuteOfDay,
  quietEnd: minuteOfDay,
  showPreviews: z.boolean(),
  shareMood: z.boolean(),
  mutedCategories: z.array(z.string().max(30)).max(20),
  role: z.enum(['husband', 'wife']).nullable(),
  palette: z.enum(['auto', 'ocean', 'rose']),
}).partial();

export const consentSchema = z.object({ kind: z.enum(['terms', 'privacy', 'ai', 'analytics']), granted: z.boolean(), version: z.string().max(20) });
export const coupleSchema = z.object({ weddingDate: isoDate.nullable() });
export const inviteCode = z.string().trim().toUpperCase().transform((v) => v.replace(/[^0-9A-Z]/g, ''))
  .pipe(z.string().length(10, 'Invitation codes have 10 characters'));
export const joinSchema = z.object({ code: inviteCode });
export const unlinkSchema = z.object({ confirm: z.literal('UNLINK') });
export const answerSchema = z.object({
  body: z.string().trim().max(2000).optional().default(''),
  mediaId: id.nullable().optional(),
  drawingId: id.nullable().optional(),
  choice: z.string().trim().max(200).nullable().optional(),
});
export const answerDraftSchema = z.object({ body: z.string().trim().max(2000).optional().default(''), choice: z.string().trim().max(200).nullable().optional() });
export const questionSkipSchema = z.object({ reason: z.enum(['not_today', 'prefer_another', 'skip']).default('skip') });
export const questionReplaceSchema = z.object({ dailyId: id.optional() });
export const questionFeedbackSchema = z.object({ reason: z.enum(['uncomfortable', 'too_intrusive', 'unclear', 'duplicate', 'other']), note: z.string().trim().max(500).optional() });
export const questionReactionSchema = z.object({ reaction: z.enum(['heart', 'smile', 'touched', 'hug', 'thanks', 'wow']) });
export const answerFollowUpSchema = z.object({ body: z.string().trim().min(1).max(1000) });
export const moodSchema = z.object({
  mood: z.enum(moods),
  note: z.string().trim().max(280).nullable().default(null),
  whatHappened: z.string().trim().max(500).nullable().default(null),
  intensity: z.number().int().min(1).max(5).nullable().default(null),
  supportPreference: z.string().max(60).nullable().default(null),
  supportNote: z.string().trim().max(300).nullable().default(null),
  visibility: z.enum(['private', 'shared']).optional(),
});
export const moodUpdateSchema = z.object({
  visibility: z.enum(['private', 'shared']).optional(),
  note: z.string().trim().max(280).nullable().optional(),
  whatHappened: z.string().trim().max(500).nullable().optional(),
  intensity: z.number().int().min(1).max(5).nullable().optional(),
  supportPreference: z.string().max(60).nullable().optional(),
  supportNote: z.string().trim().max(300).nullable().optional(),
});
export const moodReactionSchema = z.object({ reaction: z.enum(['hug', 'encourage', 'love_note', 'ask_help', 'give_space', 'thoughtful', 'seen']), message: z.string().trim().max(280).nullable().default(null) });
export const reflectionSchema = z.object({ body: z.string().trim().min(1).max(4000), visibility: z.enum(['private', 'shared']).default('private'), moodEntryId: id.nullable().optional(), sourceType: z.string().max(40).optional(), sourceId: z.string().max(80).nullable().optional() });
export const reflectionUpdateSchema = reflectionSchema.partial();
export const connectionModes = ['quick', 'meaningful', 'deep', 'playful', 'long_distance', 'faith'] as const;
export const activityTypes = ['open_question', 'multiple_choice', 'playful_preference', 'shared_reflection', 'memory_prompt', 'appreciation_prompt', 'creative_challenge', 'photo_prompt', 'voice_reflection', 'future_planning', 'acts_of_kindness', 'conversation_starter'] as const;
export const revealStyles = ['envelopes', 'pages', 'scrapbook', 'cards', 'bloom', 'memory'] as const;
export const recommendationSettingsSchema = z.object({
  interests: z.array(z.string().max(40)).max(18),
  stage: z.enum(stages).nullable(),
  sensitivityPreference: z.enum(sensibilities),
  avoidCategories: z.array(z.string().max(40)).max(18),
  pacing: z.enum(['gentle', 'balanced', 'curious']),
  dailyMode: z.enum(connectionModes),
  revealStyle: z.enum(revealStyles),
  preferredDuration: z.enum(['short', 'medium', 'long']).nullable(),
  activityMix: z.array(z.enum(activityTypes)).max(12),
}).partial();
export const recommendationFeedbackSchema = z.object({ targetType: z.enum(['question', 'category', 'activity_type']), targetId: z.string().min(1).max(80), signal: z.enum(['more', 'less', 'hide']) });
export const stationeryKey = z.string().min(1).max(60);
export const stationeryCustomizationSchema = z.object({
  stationeryKey: stationeryKey.optional(),
  paperColor: z.string().max(20).nullable().optional(),
  textureKey: z.string().max(60).nullable().optional(),
  borderKey: z.string().max(60).nullable().optional(),
  floralKey: z.string().max(60).nullable().optional(),
  stickerKey: z.string().max(60).nullable().optional(),
  envelopeKey: z.string().max(80).nullable().optional(),
  fontKey: z.enum(['display', 'body', 'serif', 'hand']).nullable().optional(),
  animation: z.string().max(40).nullable().optional(),
});
export const loveNoteSchema = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().min(1).max(6000),
  stationeryKey: stationeryKey.nullable().optional(),
  mediaId: id.nullable().optional(),
  replyToId: id.nullable().optional(),
  drawingId: id.nullable().optional(),
  signature: z.string().trim().max(80).nullable().optional(),
  customizations: stationeryCustomizationSchema.nullable().optional(),
  kind: z.enum(['note', 'appreciation', 'hug', 'thinking_of_you', 'secret']).optional(),
  draft: z.boolean().optional(),
});
export const loveNoteUpdateSchema = loveNoteSchema.partial();
export const loveNoteReactionSchema = z.object({ reaction: z.enum(['heart', 'smile', 'touched', 'hug', 'thanks', 'wow', 'saved']) });
export const futureLetterSchema = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().min(1).max(8000),
  stationeryKey: stationeryKey.nullable().optional(),
  mediaId: id.nullable().optional(),
  deliverOn: isoDate.nullable().optional(),
  timezone: z.string().min(1).max(64).optional(),
  draft: z.boolean().optional(),
});
export const futureLetterUpdateSchema = futureLetterSchema.partial();
export const interactionSchema = z.object({
  interactionKey: z.string().min(1).max(60),
  message: z.string().trim().max(500).nullable().optional(),
  homeVisible: z.boolean().optional(),
});
export const interactionReactionSchema = z.object({ reaction: z.enum(['seen', 'loved', 'hug_back', 'smile', 'thanks']), message: z.string().trim().max(280).nullable().optional() });
export const appreciationSchema = z.object({
  promptKey: z.string().max(60).nullable().optional(),
  body: z.string().trim().min(1).max(3000),
  cardKey: z.string().max(40).optional(),
});
export const journeyStartSchema = z.object({ journeyKey: z.string().min(1).max(80) });
export const journeyCompleteSchema = z.object({
  activityId: z.string().min(1).max(100),
  reflection: z.string().trim().max(2000).nullable().optional(),
  privateReflection: z.string().trim().max(2000).nullable().optional(),
  skipped: z.boolean().optional(),
});
export const journeyUpdateSchema = z.object({ action: z.enum(['pause', 'resume', 'restart', 'abandon']) });
export const ritualSettingsSchema = z.object({ enabled: z.boolean(), reminderMinute: z.number().int().min(0).max(1439).nullable().optional() });
export const ritualCompleteSchema = z.object({ responses: z.record(z.string().max(40), z.string().trim().max(1000)) });
export const userPreferenceSchema = z.object({
  categoryKey: z.string().min(1).max(40),
  preferenceKey: z.string().max(80).nullable().optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(600).nullable().optional(),
  importance: z.number().int().min(1).max(5).optional(),
  shared: z.boolean().optional(),
});
export const userPreferenceUpdateSchema = userPreferenceSchema.partial();
export const preferenceResponseSchema = z.object({ questionKey: z.string().min(1).max(80), response: z.string().trim().min(1).max(500) });
export const messageSubtypes = ['drawing', 'postcard', 'voice_letter', 'appreciation', 'question_followup', 'open_when', 'future_letter', 'love_note', 'interaction', 'gift'] as const;
export const messageSchema = z.object({
  clientId: z.string().min(4).max(80).optional(),
  body: z.string().trim().max(4000).nullable().optional(),
  kind: z.enum(['text', 'photo', 'voice', 'love_note', 'interaction', 'gift']).optional(),
  subtype: z.enum(messageSubtypes).nullable().optional(),
  referenceId: id.nullable().optional(),
  replyToId: id.nullable().optional(),
  mediaIds: z.array(id).max(4).optional(),
  durationMs: z.number().int().min(0).max(600000).nullable().optional(),
});
export const messageReactionSchema = z.object({ reaction: z.enum(['heart', 'smile', 'laugh', 'touched', 'thanks', 'hug']) });
export const messageDeleteSchema = z.object({ scope: z.enum(['everyone', 'me']).default('everyone') });
export const connectionSettingsSchema = z.object({
  category: z.string().max(40).optional(),
  enabled: z.boolean().optional(),
  quietStart: minuteOfDay.optional(),
  quietEnd: minuteOfDay.optional(),
  notifyPrivacy: z.boolean().optional(),
  readReceipts: z.boolean().optional(),
  shareMood: z.boolean().optional(),
  contentSensitivity: z.enum(sensibilities).optional(),
  coupleTimeZone: z.string().min(1).max(64).nullable().optional(),
});
export const memorySaveSchema = z.object({ sourceType: z.enum(['question', 'love_note', 'appreciation', 'journey', 'interaction', 'message', 'postcard', 'voice_letter', 'open_when']), sourceId: id, title: z.string().trim().min(1).max(120), note: z.string().trim().max(1000).nullable().optional() });
export const pushTokenSchema = z.object({ token: z.string().min(10).max(255), platform: z.enum(['ios', 'android']) });
export const flagSchema = z.object({ enabled: z.boolean() });
export const reviewSchema = z.object({ status: z.enum(['approved', 'changes_requested', 'rejected']), notes: z.string().max(2000).default('') });
export const pageSchema = z.object({ cursor: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(50).default(20) });

// Contracts for modules that are not built yet. Their routes validate with these and answer 501.
export const noteSchema = z.object({ body: z.string().trim().min(1).max(2000), deliverAt: z.number().int().optional() });
export const gameStartSchema = z.object({ gameKey: z.string().max(40), mode: z.enum(['sync', 'async']) });
export const layoutSchema = z.object({
  baseVersion: z.number().int().min(0),
  items: z.array(z.object({ id, itemKey: id, x: z.number().int(), y: z.number().int(), layer: z.number().int(), rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]) })).max(200),
});
export const goalSchema = z.object({ title: z.string().trim().min(1).max(120), kind: z.string().max(30), targetAmount: z.number().int().positive().optional(), currency: z.string().length(3).optional(), dueDate: isoDate.optional() });
export const taskSchema = z.object({ title: z.string().trim().min(1).max(160), assigneeId: id.nullable().default(null), dueDate: isoDate.optional() });
export const eventSchema = z.object({ title: z.string().trim().min(1).max(120), startsAt: z.number().int(), endsAt: z.number().int().optional() });
export const memorySchema = z.object({ title: z.string().trim().min(1).max(120), happenedOn: isoDate, note: z.string().max(4000).optional(), mediaIds: z.array(id).max(30).default([]) });
export const duaSchema = z.object({ body: z.string().trim().min(1).max(2000), forPartner: z.boolean().default(false) });
export const quranGoalSchema = z.object({ kind: z.enum(['reading', 'listening']), target: z.number().int().positive(), unit: z.enum(['ayah', 'page', 'juz', 'minute']) });


// Phase 4.1 schemas ------------------------------------------------------------------------------------------
export const drawingPointSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
export const drawingStrokeSchema = z.object({
  color: z.string().max(20), width: z.number().min(1).max(48), points: z.array(drawingPointSchema).min(1).max(1500), erase: z.boolean().optional(),
});
export const drawingSchema = z.object({
  title: z.string().trim().max(80).nullable().optional(),
  strokes: z.array(drawingStrokeSchema).max(250),
  background: z.string().max(40).default('cream'),
  width: z.number().int().min(64).max(2048).default(320),
  height: z.number().int().min(64).max(2048).default(420),
});
export const voiceLetterSchema = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  mediaId: id.nullable().optional(),
  coverKey: z.string().max(60).default('voice-cover-1'),
  durationMs: z.number().int().min(0).max(300000).default(0),
  waveform: z.array(z.number().min(0).max(100)).max(200).default([]),
  draft: z.boolean().optional(),
});
export const postcardSchema = z.object({
  templateKey: z.string().min(1).max(60),
  title: z.string().trim().max(100).nullable().optional(),
  message: z.string().trim().max(1200).default(''),
  mediaId: id.nullable().optional(),
  drawingId: id.nullable().optional(),
  stampKey: z.string().max(60).nullable().optional(),
  locationLabel: z.string().trim().max(80).nullable().optional(),
  dateLabel: z.string().trim().max(80).nullable().optional(),
});
export const openWhenSchema = z.object({
  conditionKey: z.string().max(60).nullable().optional(),
  customCondition: z.string().trim().max(120).nullable().optional(),
  title: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().max(6000).default(''),
  stationeryKey: stationeryKey.nullable().optional(),
  mediaId: id.nullable().optional(),
  voiceLetterId: id.nullable().optional(),
  drawingId: id.nullable().optional(),
  availableFrom: isoDate.nullable().optional(),
  draft: z.boolean().optional(),
});
export const longDistanceSchema = z.object({
  enabled: z.boolean().optional(),
  reunionDate: isoDate.nullable().optional(),
  shareAvailability: z.boolean().optional(),
  slots: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
});
export const togetherStartSchema = z.object({
  kind: z.enum(['guided_conversation', 'daily_question', 'shared_reflection', 'appreciation', 'plan_date', 'memories', 'quiet_moment', 'quran_listening', 'quran_reading', 'islamic_learning', 'dua_reading', 'ramadan_planning', 'iftar_preparation', 'eid_preparation']),
  title: z.string().trim().max(120).optional(),
});
export const togetherActionSchema = z.object({
  action: z.enum(['accept', 'decline', 'advance', 'complete', 'leave', 'restart']),
  baseVersion: z.number().int().min(0).optional(),
  response: z.string().trim().max(1000).nullable().optional(),
});
export const dateIdeaActionSchema = z.object({
  action: z.enum(['save', 'unsave', 'suggest', 'accept', 'decline', 'plan', 'complete', 'reset']),
  note: z.string().trim().max(400).nullable().optional(),
  plannedFor: isoDate.nullable().optional(),
});
export const customRitualSchema = z.object({
  name: z.string().trim().min(2).max(80),
  period: z.enum(['morning', 'evening', 'weekly']).default('weekly'),
  scheduleNote: z.string().trim().max(120).nullable().optional(),
  steps: z.array(z.object({ key: z.string().trim().min(1).max(40), label: z.string().trim().min(1).max(120), placeholder: z.string().trim().max(160).default('') })).min(1).max(6),
  active: z.boolean().optional(),
});
export const recapSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  title: z.string().trim().min(1).max(100).default('Our month together'),
  note: z.string().trim().max(600).nullable().optional(),
  items: z.array(z.object({ type: z.string().max(40), id: z.string().max(80), title: z.string().max(160), subtitle: z.string().max(200).nullable().optional() })).max(40),
});
export const inboxActionSchema = z.object({ action: z.enum(['archive', 'unarchive', 'save', 'unsave']) });

// Phase 6 — Our Deen -------------------------------------------------------------------------------------------
export const prayerNameEnum = z.enum(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']);
export const salahEnum = z.enum(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
const minuteNumber = z.number().int().min(-60).max(60);
export const prayerSettingsSchema = z.object({
  method: z.enum(['MuslimWorldLeague', 'NorthAmerica', 'Egyptian', 'Karachi', 'UmmAlQura', 'Dubai', 'Kuwait', 'Qatar', 'Singapore', 'Turkey', 'Tehran', 'MoonsightingCommittee']).optional(),
  madhab: z.enum(['shafi', 'hanafi']).optional(),
  highLatitude: z.enum(['auto', 'middle', 'seventh', 'angle']).optional(),
  adjustments: z.record(prayerNameEnum, minuteNumber).optional(),
  locationMode: z.enum(['none', 'manual', 'device']).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  locationLabel: z.string().trim().max(120).nullable().optional(),
  timeZone: z.string().min(1).max(64).optional(),
  hijriMethod: z.enum(['arithmetic', 'umm_al_qura']).optional(),
  hijriOffsetDays: z.number().int().min(-3).max(3).optional(),
  imsakMinutes: z.number().int().min(0).max(60).optional(),
  trackingEnabled: z.boolean().optional(),
  quranFontSize: z.number().min(18).max(46).optional(),
  quranTranslationKey: z.string().max(64).nullable().optional(),
  quranShowTranslation: z.boolean().optional(),
  quranLayout: z.enum(['ayah', 'continuous', 'mushaf']).optional(),
  quranTheme: z.enum(['paper', 'night', 'sage', 'rose']).optional(),
  tasbihStyle: z.enum(['wood', 'emerald', 'pearl', 'midnight', 'blossom', 'minimal', 'rose_quartz', 'amber']).optional(),
  tasbihHaptics: z.boolean().optional(),
  tasbihSound: z.boolean().optional(),
  ramadanTheme: z.boolean().optional(),
  ramadanCountdownEnabled: z.boolean().optional(),
  personalizationEnabled: z.boolean().optional(),
  personalizationTopics: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  quranImmersionEnvironment: z.string().trim().min(1).max(60).optional(),
  quranImmersionStatic: z.boolean().optional(),
}).strict();

export const prayerRecordSchema = z.object({
  day: isoDate,
  prayer: salahEnum,
  state: z.enum(['prayed', 'qada', 'missed']),
  note: z.string().trim().max(500).nullable().optional(),
  visibility: z.enum(['private', 'shared']).optional(),
});

export const sharedPrayerReminderSchema = z.object({
  prayer: salahEnum,
  minutesBefore: z.number().int().min(0).max(120),
  enabled: z.boolean(),
  message: z.string().trim().max(200).nullable().optional(),
});
export const prayerRemindSchema = z.object({
  prayer: salahEnum,
  kind: z.enum(['approaching', 'reflection_invite']).default('approaching'),
});

export const qiblaQuerySchema = z.object({ latitude: z.coerce.number().min(-90).max(90).optional(), longitude: z.coerce.number().min(-180).max(180).optional() });

export const quranPositionSchema = z.object({ surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1).max(286), page: z.number().int().min(1).max(604).nullable().optional() });
export const quranBookmarkSchema = z.object({ surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1).max(286), label: z.string().trim().max(120).nullable().optional() });
export const quranReadSchema = z.object({
  surah: z.number().int().min(1).max(114), ayahFrom: z.number().int().min(1).max(286), ayahTo: z.number().int().min(1).max(286),
  mode: z.enum(['reading', 'listening', 'reflection']).default('reading'), seconds: z.number().int().min(0).max(86_400).nullable().optional(),
});
export const quranGoalPlanSchema = z.object({
  mode: z.enum(['surah', 'juz', 'khatam', 'range', 'study', 'discuss', 'surah_listen']).optional(),
  surah: z.number().int().min(1).max(114).nullable().optional(),
  juz: z.number().int().min(1).max(30).nullable().optional(),
  fromSurah: z.number().int().min(1).max(114).nullable().optional(),
  fromAyah: z.number().int().min(1).max(286).nullable().optional(),
  toSurah: z.number().int().min(1).max(114).nullable().optional(),
  toAyah: z.number().int().min(1).max(286).nullable().optional(),
  reciterId: z.number().int().positive().nullable().optional(),
  schedule: z.string().trim().max(120).nullable().optional(),
  reminderMinute: z.number().int().min(0).max(1439).nullable().optional(),
}).strict();
export const quranGoalCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(600).nullable().optional(),
  kind: z.enum(['reading', 'listening']),
  target: z.number().int().positive().max(100_000),
  unit: z.enum(['ayah', 'page', 'juz', 'minute']),
  plan: quranGoalPlanSchema.default({}),
  startDay: isoDate.optional(),
  endDay: isoDate.nullable().optional(),
  reminderEnabled: z.boolean().optional(),
});
export const quranGoalActionSchema = z.object({
  action: z.enum(['accept', 'decline', 'pause', 'resume', 'complete', 'cancel', 'adjust']),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(600).nullable().optional(),
  target: z.number().int().positive().max(100_000).optional(),
  endDay: isoDate.nullable().optional(),
  reminderEnabled: z.boolean().optional(),
  plan: quranGoalPlanSchema.optional(),
});
export const quranGoalProgressSchema = z.object({
  amount: z.number().positive().max(10_000),
  note: z.string().trim().max(300).nullable().optional(),
});

export const quranReflectionSchema = z.object({
  surah: z.number().int().min(1).max(114), ayah: z.number().int().min(1).max(286),
  body: z.string().trim().min(1).max(6000),
  tags: z.array(z.string().trim().min(1).max(30)).max(12).optional(),
  tafsirSource: z.string().trim().max(160).nullable().optional(),
  visibility: z.enum(['private', 'shared']).default('private'),
});
export const quranReflectionUpdateSchema = quranReflectionSchema.partial().omit({ surah: true, ayah: true });
export const quranReflectionCommentSchema = z.object({ body: z.string().trim().min(1).max(1500) });

export const listeningCreateSchema = z.object({
  surah: z.number().int().min(1).max(114),
  reciterId: z.number().int().positive().nullable().optional(),
  fromAyah: z.number().int().min(1).max(286).optional(),
  title: z.string().trim().max(120).nullable().optional(),
  environmentKey: z.string().trim().min(1).max(60).optional(),
});
export const listeningActionSchema = z.object({
  action: z.enum(['accept', 'decline', 'play', 'pause', 'seek', 'ayah', 'leave', 'complete', 'cancel', 'environment']),
  baseVersion: z.number().int().min(0).optional(),
  ayah: z.number().int().min(1).max(286).optional(),
  positionMs: z.number().int().min(0).max(86_400_000).optional(),
  environmentKey: z.string().trim().min(1).max(60).optional(),
});

export const duaPersonalSchema = z.object({
  kind: z.enum(['personal', 'spouse']).default('personal'),
  title: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().min(1).max(4000),
  category: z.string().trim().max(40).default('other'),
  forSpouse: z.boolean().optional(),
  visibility: z.enum(['private', 'shared']).default('private'),
  reflection: z.string().trim().max(2000).nullable().optional(),
  cardKey: z.string().trim().max(60).nullable().optional(),
  voiceMediaId: id.nullable().optional(),
  favorite: z.boolean().optional(),
});
export const duaPersonalUpdateSchema = duaPersonalSchema.partial();
export const duaShareSchema = z.object({ visibility: z.enum(['private', 'shared']), sendNotification: z.boolean().optional() });

export const dhikrSessionSchema = z.object({
  dhikrId: z.string().max(80).nullable().optional(),
  label: z.string().trim().min(1).max(120),
  target: z.number().int().min(1).max(100_000).default(33),
  origin: z.enum(['sourced', 'personal']).default('personal'),
  style: z.enum(['wood', 'emerald', 'pearl', 'midnight', 'blossom', 'minimal', 'rose_quartz', 'amber']).default('wood'),
  count: z.number().int().min(0).max(100_000).optional(),
});
export const dhikrSessionUpdateSchema = z.object({
  count: z.number().int().min(0).max(100_000).optional(),
  target: z.number().int().min(1).max(100_000).optional(),
  style: z.enum(['wood', 'emerald', 'pearl', 'midnight', 'blossom', 'minimal', 'rose_quartz', 'amber']).optional(),
  label: z.string().trim().min(1).max(120).optional(),
  completed: z.boolean().optional(),
});

export const fastingRecordSchema = z.object({
  day: isoDate,
  kind: z.enum(['ramadan', 'voluntary', 'qada', 'vow']).default('ramadan'),
  status: z.enum(['fasted', 'missed', 'excused', 'not_fasting']),
  note: z.string().trim().max(600).nullable().optional(),
  visibility: z.enum(['private', 'shared']).default('private'),
});
export const fastingUpdateSchema = fastingRecordSchema.partial().omit({ day: true, kind: true });

export const mealPlanSchema = z.object({
  day: isoDate,
  meal: z.enum(['suhoor', 'iftar']),
  title: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(600).nullable().optional(),
  recipeKey: z.string().trim().max(60).nullable().optional(),
  servings: z.number().int().min(1).max(50).default(2),
  assignedTo: id.nullable().optional(),
  guestCount: z.number().int().min(0).max(100).default(0),
  leftoverPlan: z.string().trim().max(600).nullable().optional(),
  prepTasks: z.array(z.object({ id: z.string().max(60), label: z.string().trim().min(1).max(160), done: z.boolean().default(false) })).max(30).optional(),
});
export const grocerySchema = z.object({ label: z.string().trim().min(1).max(120), quantity: z.string().trim().max(60).nullable().optional(), checked: z.boolean().optional() });
export const groceryUpdateSchema = grocerySchema.partial();

export const ramadanPlanSchema = z.object({
  year: z.number().int().min(1400).max(1500).optional(),
  plan: z.record(z.string().max(40), z.unknown()),
}).strict();
export const sharedPlanSchema = z.object({ plan: z.record(z.string().max(40), z.unknown()) }).strict();

export const eidGreetingSchema = z.object({
  kind: z.enum(['eid_al_fitr', 'eid_al_adha']),
  message: z.string().trim().min(1).max(600),
  cardKey: z.string().trim().max(60).default('eid-lantern'),
});
export const eidPlanSchema = z.object({ kind: z.enum(['eid_al_fitr', 'eid_al_adha']).optional(), year: z.number().int().min(1400).max(1500).optional(), plan: z.record(z.string().max(40), z.unknown()) }).strict();

const deenCalendarEventFields = z.object({
  title: z.string().trim().min(1).max(120),
  day: isoDate.nullable().optional(),
  hijriMonth: z.number().int().min(1).max(12).nullable().optional(),
  hijriDay: z.number().int().min(1).max(30).nullable().optional(),
  yearly: z.boolean().optional(),
  visibility: z.enum(['private', 'shared']).default('private'),
  note: z.string().trim().max(500).nullable().optional(),
});
export const deenCalendarEventSchema = deenCalendarEventFields.refine((v) => v.day || (v.hijriMonth && v.hijriDay), 'Choose a Gregorian date or a Hijri month and day');
export const deenCalendarEventUpdateSchema = deenCalendarEventFields.partial().refine((v) => v.day !== null || ((v.hijriMonth === undefined || v.hijriMonth === null) && (v.hijriDay === undefined || v.hijriDay === null)) || Boolean(v.hijriMonth && v.hijriDay), 'Choose a Hijri month and day together');

export const learningProgressSchema = z.object({
  saved: z.boolean().optional(),
  completed: z.boolean().optional(),
  reflection: z.string().trim().max(2000).nullable().optional(),
  shared: z.boolean().optional(),
});

export const activityActionSchema = z.object({
  action: z.enum(['save', 'unsave', 'suggest', 'accept', 'decline', 'complete', 'reset']),
  reflection: z.string().trim().max(1200).nullable().optional(),
});

export const pilgrimagePlanSchema = z.object({
  kind: z.enum(['hajj', 'umrah']),
  title: z.string().trim().min(1).max(120),
  targetYear: z.number().int().min(2026).max(2200).nullable().optional(),
  targetDate: isoDate.nullable().optional(),
  checklist: z.array(z.object({ id: z.string().max(60), label: z.string().trim().min(1).max(160), done: z.boolean().default(false), owner: z.enum(['shared', 'mine', 'partner']).nullable().optional() })).max(80).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  itinerary: z.array(z.object({ id: z.string().max(60), day: isoDate.nullable().optional(), title: z.string().trim().min(1).max(160), note: z.string().trim().max(500).nullable().optional(), done: z.boolean().default(false) })).max(60).optional(),
  contacts: z.array(z.object({ id: z.string().max(60), label: z.string().trim().min(1).max(120), detail: z.string().trim().min(1).max(240) })).max(40).optional(),
  expenses: z.array(z.object({ id: z.string().max(60), label: z.string().trim().min(1).max(120), amountMinor: z.number().int().min(0).max(1_000_000_000_000), currency: z.string().regex(/^[A-Z]{3}$/), note: z.string().trim().max(240).nullable().optional() })).max(80).optional(),
  packing: z.array(z.object({ id: z.string().max(60), label: z.string().trim().min(1).max(160), done: z.boolean().default(false) })).max(100).optional(),
  status: z.enum(['planning', 'ready', 'completed', 'archived']).optional(),
});
export const pilgrimageUpdateSchema = pilgrimagePlanSchema.partial().omit({ kind: true });

export const savingsGoalSchema = z.object({
  kind: z.enum(['hajj', 'umrah', 'other']).default('hajj'),
  title: z.string().trim().min(1).max(120),
  targetMinor: z.number().int().positive().max(1_000_000_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
  targetDate: isoDate.nullable().optional(),
});
export const savingsContributionSchema = z.object({
  amountMinor: z.number().int().positive().max(1_000_000_000_000),
  note: z.string().trim().max(300).nullable().optional(),
  visibility: z.enum(['private', 'shared']).default('private'),
});
export const savingsGoalUpdateSchema = savingsGoalSchema.partial().omit({ kind: true });

export const charityIntentionSchema = z.object({
  title: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(40).default('general'),
  currency: z.string().regex(/^[A-Z]{3}$/),
  targetMinor: z.number().int().positive().max(1_000_000_000_000).nullable().optional(),
  visibility: z.enum(['private', 'shared']).default('shared'),
  note: z.string().trim().max(600).nullable().optional(),
  active: z.boolean().optional(),
});
export const charityContributionSchema = z.object({
  intentionId: id.nullable().optional(),
  amountMinor: z.number().int().positive().max(1_000_000_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
  note: z.string().trim().max(300).nullable().optional(),
  contributedOn: isoDate.optional(),
  visibility: z.enum(['private', 'shared']).default('private'),
});
export const zakatPlanSchema = z.object({
  yearLabel: z.string().trim().min(1).max(40),
  currency: z.string().regex(/^[A-Z]{3}$/),
  assets: z.array(z.object({ category: z.string().trim().max(60), label: z.string().trim().max(120), valueMinor: z.number().int().min(0).max(1_000_000_000_000) })).max(40).default([]),
  liabilities: z.array(z.object({ label: z.string().trim().max(120), valueMinor: z.number().int().min(0).max(1_000_000_000_000) })).max(40).default([]),
  assumptions: z.object({
    nisabBasis: z.enum(['gold', 'silver', 'custom']).default('silver'),
    goldPriceMinor: z.number().int().min(0).nullable().optional(),
    silverPriceMinor: z.number().int().min(0).nullable().optional(),
    ratePercent: z.number().min(0).max(100).default(2.5),
    notes: z.string().trim().max(800).default(''),
  }),
  shared: z.boolean().default(false),
}).strict();
export const zakatPlanUpdateSchema = zakatPlanSchema.partial();

export const deenReminderSchema = z.object({
  category: z.enum(['prayer', 'quran', 'morning_adhkar', 'evening_adhkar', 'dua', 'quran_goal', 'ramadan', 'suhoor', 'iftar', 'learning', 'hijri', 'charity', 'pilgrimage']),
  label: z.string().trim().min(1).max(120),
  timeMinute: z.number().int().min(0).max(1439),
  days: z.array(z.number().int().min(0).max(6)).max(7).default([0, 1, 2, 3, 4, 5, 6]),
  timeZone: z.string().min(1).max(64).default('UTC'),
  enabled: z.boolean().default(true),
  relativeKind: z.enum(['suhoor_end', 'iftar']).nullable().optional(),
  relativeOffsetMinutes: z.number().int().min(-180).max(180).optional(),
});
export const deenReminderUpdateSchema = deenReminderSchema.partial();

export const sharingPermissionSchema = z.object({ scope: z.string().min(1).max(60), enabled: z.boolean() });
export const deenNotificationPrefsSchema = z.object({
  preferences: z.record(z.string().max(40), z.boolean()),
}).strict();

export const deenContentReportSchema = z.object({
  reason: z.enum(['incorrect_reference', 'inaccurate', 'inappropriate', 'translation_issue', 'typo', 'other']),
  note: z.string().trim().max(800).optional(),
});

export const deenContentAdminSchema = z.object({
  id: z.string().trim().min(2).max(80).regex(/^[a-z0-9][a-z0-9-_]*$/).optional(),
  contentType: z.string().trim().min(1).max(40),
  classification: z.enum(['quran', 'hadith', 'dua', 'scholarly', 'editorial']),
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(600).nullable().optional(),
  body: z.string().trim().min(1).max(20_000),
  sourceId: z.string().trim().max(80).nullable().optional(),
  sourceReference: z.string().trim().max(240).nullable().optional(),
  language: z.string().max(10).default('en'),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  sensitivity: z.enum(['general', 'religious', 'sensitive']).default('religious'),
});
export const deenSourceAdminSchema = z.object({
  id: z.string().trim().min(2).max(80).regex(/^[a-z0-9][a-z0-9-_]*$/),
  kind: z.enum(['quran', 'translation', 'hadith', 'tafsir', 'editorial', 'reference', 'audio', 'artwork']),
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(160).nullable().optional(),
  publisher: z.string().trim().max(160).nullable().optional(),
  edition: z.string().trim().max(80).nullable().optional(),
  language: z.string().max(10).default('en'),
  referenceFormat: z.string().max(60).default('citation'),
  license: z.string().trim().min(1).max(300),
  licenseUrl: z.string().url().max(300).nullable().optional(),
  url: z.string().url().max(300).nullable().optional(),
  verificationStatus: z.enum(['verified', 'cited', 'pending', 'failed']).default('pending'),
  verifiedBy: z.string().trim().max(160).nullable().optional(),
  contentVersion: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(1200).nullable().optional(),
});
export const deenReviewAdminSchema = z.object({
  action: z.enum(['verify_source', 'approve', 'publish', 'require_correction', 'archive', 'reopen']),
  approvalKind: z.enum(['source_integrity', 'source_verification', 'editorial', 'scholarly']).optional(),
  notes: z.string().trim().max(2000).default(''),
});
export const deenLearningAdminSchema = z.object({
  collectionKey: z.string().min(2).max(80), title: z.string().min(1).max(160), summary: z.string().max(600).default(''),
  body: z.string().min(1).max(20_000), classification: z.enum(['editorial', 'quranic', 'hadith', 'scholarly']).default('editorial'),
  citations: z.array(z.string().max(160)).max(20).default([]), position: z.number().int().min(0).max(999).default(0),
});

export const readingPlanParamsSchema = z.object({
  surah: z.number().int().min(1).max(114).nullable().optional(),
  juz: z.number().int().min(1).max(30).nullable().optional(),
  fromSurah: z.number().int().min(1).max(114).nullable().optional(),
  fromAyah: z.number().int().min(1).max(286).nullable().optional(),
  toSurah: z.number().int().min(1).max(114).nullable().optional(),
  toAyah: z.number().int().min(1).max(286).nullable().optional(),
}).strict();
export const readingPlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  kind: z.enum(['surah', 'juz', 'range', 'khatam', 'listening', 'reflection']),
  params: readingPlanParamsSchema.default({}),
  startDay: isoDate,
  endDay: isoDate,
  dailyTarget: z.number().int().min(1).max(6236).nullable().optional(),
}).refine((v) => v.endDay >= v.startDay, 'End day must follow start day');
export const readingPlanUpdateSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  params: readingPlanParamsSchema.optional(),
  startDay: isoDate.optional(),
  endDay: isoDate.optional(),
  dailyTarget: z.number().int().min(1).max(6236).nullable().optional(),
  status: z.enum(['active', 'paused', 'completed', 'archived']).optional(),
}).refine((v) => !v.startDay || !v.endDay || v.endDay >= v.startDay, 'End day must follow start day');


// ---- Phase 6.1 schemas ----------------------------------------------------------------------------------------
export const journalEntrySchema = z.object({
  context: z.enum(['ramadan_journey', 'last_ten', 'general']).default('ramadan_journey'),
  refKey: z.string().trim().max(80).nullable().optional(),
  title: z.string().trim().max(160).nullable().optional(),
  body: z.string().trim().min(1).max(8000),
});
export const journalEntryUpdateSchema = journalEntrySchema.partial();

export const duaLetterSchema = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().max(4000).optional().default(''),
  letterKind: z.enum(['personal', 'sourced_dua', 'mixed']).default('personal'),
  stationeryKey: z.string().trim().min(1).max(60).default('minimal-ivory'),
  duaContentId: z.string().trim().max(80).nullable().optional(),
  voiceMediaId: id.nullable().optional(),
}).refine((v) => v.body.trim().length > 0 || Boolean(v.duaContentId) || Boolean(v.voiceMediaId), 'Write a message, choose a sourced dua or record a voice note');
export const duaLetterUpdateSchema = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().max(4000).optional(),
  letterKind: z.enum(['personal', 'sourced_dua', 'mixed']).optional(),
  stationeryKey: z.string().trim().min(1).max(60).optional(),
  duaContentId: z.string().trim().max(80).nullable().optional(),
  voiceMediaId: id.nullable().optional(),
});
export const duaLetterScheduleSchema = z.object({ scheduledFor: z.number().int().positive() });

export const duaGardenMarkerSchema = z.object({
  title: z.string().trim().min(1).max(120),
  category: z.enum(['family', 'marriage', 'health', 'career', 'education', 'children', 'home', 'travel', 'aspirations']),
  note: z.string().trim().max(1200).nullable().optional(),
  flowerKey: z.string().trim().min(1).max(40).optional(),
  visibility: z.enum(['private', 'shared']).default('private'),
});
export const duaGardenMarkerUpdateSchema = duaGardenMarkerSchema.partial().extend({ archived: z.boolean().optional() });

export const spiritualJourneyEntrySchema = z.object({
  title: z.string().trim().min(1).max(140),
  body: z.string().trim().max(4000).nullable().optional(),
  category: z.enum(['first_ramadan', 'quran_session', 'reflection', 'learning', 'hajj_umrah', 'eid', 'family_milestone', 'charity', 'gratitude', 'other']).default('gratitude'),
  entryDate: isoDate,
  visibility: z.enum(['private', 'shared']).default('private'),
  photoMediaId: id.nullable().optional(),
});
export const spiritualJourneyEntryUpdateSchema = spiritualJourneyEntrySchema.partial();

export const discoveryProgressSchema = z.object({ saved: z.boolean().optional(), completed: z.boolean().optional() });
export const readingSessionCreateSchema = z.object({
  surah: z.number().int().min(1).max(114),
  ayahFrom: z.number().int().min(1).max(286).default(1),
  ayahTo: z.number().int().min(1).max(286).nullable().optional(),
  title: z.string().trim().max(120).nullable().optional(),
});
export const readingSessionActionSchema = z.object({
  action: z.enum(['accept', 'decline', 'pause', 'resume', 'complete', 'cancel']),
  baseVersion: z.number().int().min(0).optional(),
});
export const readingSessionPositionSchema = z.object({
  ayah: z.number().int().min(1).max(286),
  sharePosition: z.boolean().default(false),
});
export const audioProgressSchema = z.object({
  surah: z.number().int().min(1).max(114),
  reciterId: z.number().int().positive().nullable().optional(),
  positionMs: z.number().int().min(0).max(86_400_000),
});
export const userRecipeSchema = z.object({
  title: z.string().trim().min(1).max(120),
  meal: z.enum(['suhoor', 'iftar', 'both']).default('both'),
  collection: z.string().trim().max(40).default('family'),
  summary: z.string().trim().max(400).default(''),
  ingredients: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  steps: z.array(z.string().trim().min(1).max(300)).max(40).default([]),
  allergens: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  foodSafety: z.string().trim().max(600).default(''),
});
export const seasonalItemPreferenceSchema = z.object({ itemKey: z.string().trim().min(1).max(80), enabled: z.boolean() });

export const deenJourneyDayAdminSchema = z.object({
  ramadanDay: z.number().int().min(1).max(30),
  title: z.string().trim().min(1).max(140),
  theme: z.string().trim().min(1).max(80),
  environmentKey: z.string().trim().min(1).max(60),
  quranSurah: z.number().int().min(1).max(114),
  quranFrom: z.number().int().min(1).max(286),
  quranTo: z.number().int().min(1).max(286),
  duaContentId: z.string().trim().max(80).nullable().optional(),
  reflectionTitle: z.string().trim().min(1).max(160),
  reflectionBody: z.string().trim().min(1).max(4000),
  activityTitle: z.string().trim().min(1).max(160),
  activityBody: z.string().trim().min(1).max(1200),
  journalPrompt: z.string().trim().min(1).max(400),
  reviewStatus: z.enum(['draft', 'editorial_approved', 'scholarly_approved', 'correction_required']).optional(),
  contentStatus: z.enum(['draft', 'published', 'archived']).optional(),
});
export const deenDiscoveryAdminSchema = z.object({
  id: z.string().trim().min(2).max(80).regex(/^[a-z0-9][a-z0-9-_]*$/),
  category: z.enum(['quran', 'seerah', 'history', 'civilization', 'manners', 'marriage_family', 'ramadan', 'hajj_umrah', 'arabic']),
  kind: z.enum(['card', 'timeline', 'vocabulary', 'knowledge_check']).default('card'),
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(400),
  body: z.string().trim().min(1).max(8000),
  payload: z.record(z.string(), z.unknown()).default({}),
  artKey: z.string().trim().min(1).max(60).default('arch'),
  sourceNote: z.string().trim().min(1).max(600),
  reviewStatus: z.enum(['draft', 'editorial_approved', 'scholarly_approved', 'correction_required']).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
});
export const deenContentStatusAdminSchema = z.object({
  reviewStatus: z.enum(['draft', 'editorial_approved', 'scholarly_approved', 'correction_required']).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  note: z.string().trim().max(800).default(''),
});

/* ------------------------------------------------------------------------------------------------------------
 * Phase 7 — Our Memories validation schemas. Shared by API and mobile.
 * ---------------------------------------------------------------------------------------------------------- */

export const memoryVisibilitySchema = z.enum(['private', 'shared']);
export const memoryStatusSchema = z.enum(['draft', 'active', 'archived']);
export const memoryCategoryKey = z.string().trim().min(1).max(40).regex(/^[a-z0-9_]+$/);
export const memoryMediaRole = z.enum(['gallery', 'voice', 'video', 'cover']);

export const memoryLocationSchema = z.object({
  label: z.string().trim().max(160).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  country: z.string().trim().max(100).nullable().optional(),
  precision: z.enum(['none', 'approximate', 'city', 'country']).default('none'),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
});

export const memoryMediaRefSchema = z.object({
  mediaId: id,
  role: memoryMediaRole.optional(),
  caption: z.string().trim().max(300).nullable().optional(),
  altText: z.string().trim().max(300).nullable().optional(),
  position: z.number().int().min(0).max(1000).optional(),
});

export const memoryCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(8000).nullable().optional(),
  personalNotes: z.string().trim().max(8000).nullable().optional(),
  happenedOn: isoDate,
  happenedAt: z.number().int().min(0).nullable().optional(),
  timezone: z.string().max(64).optional(),
  category: memoryCategoryKey.default('everyday'),
  tags: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  visibility: memoryVisibilitySchema.default('private'),
  status: z.enum(['draft', 'active']).default('active'),
  coverMediaId: id.nullable().optional(),
  milestoneId: id.nullable().optional(),
  media: z.array(memoryMediaRefSchema).max(40).default([]),
  location: memoryLocationSchema.nullable().optional(),
  albumIds: z.array(id).max(20).default([]),
  scrapbookIds: z.array(id).max(20).default([]),
  isFirst: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
  baseVersion: z.number().int().min(0).optional(),
});

export const memoryUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(8000).nullable().optional(),
  personalNotes: z.string().trim().max(8000).nullable().optional(),
  happenedOn: isoDate.optional(),
  happenedAt: z.number().int().min(0).nullable().optional(),
  timezone: z.string().max(64).optional(),
  category: memoryCategoryKey.optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
  visibility: memoryVisibilitySchema.optional(),
  status: z.enum(['draft', 'active', 'archived']).optional(),
  coverMediaId: id.nullable().optional(),
  milestoneId: id.nullable().optional(),
  media: z.array(memoryMediaRefSchema).max(40).optional(),
  location: memoryLocationSchema.nullable().optional(),
  albumIds: z.array(id).max(20).optional(),
  scrapbookIds: z.array(id).max(20).optional(),
  isFirst: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
  baseVersion: z.number().int().min(0).optional(),
});

export const memoryListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: memoryCategoryKey.optional(),
  albumId: id.optional(),
  tag: z.string().trim().max(30).optional(),
  favorite: z.enum(['1', '0']).optional(),
  kind: z.enum(['photo', 'video', 'voice']).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  milestoneId: id.optional(),
  scrapbookId: id.optional(),
  travelId: id.optional(),
  status: z.enum(['draft', 'active', 'archived']).optional(),
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
});

export const memoryPreferencesSchema = z.object({
  resurfacingEnabled: z.boolean().optional(),
  onThisDayEnabled: z.boolean().optional(),
  anniversariesEnabled: z.boolean().optional(),
  capsuleRemindersEnabled: z.boolean().optional(),
  exportNotificationsEnabled: z.boolean().optional(),
  includePrivateInOwnRecap: z.boolean().optional(),
});

export const albumCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000).nullable().optional(),
  templateKey: z.string().trim().max(50).nullable().optional(),
  category: z.string().trim().max(40).nullable().optional(),
  visibility: memoryVisibilitySchema.default('shared'),
  coverMediaId: id.nullable().optional(),
});
export const albumUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  category: z.string().trim().max(40).nullable().optional(),
  visibility: memoryVisibilitySchema.optional(),
  status: z.enum(['active', 'archived']).optional(),
  coverMediaId: id.nullable().optional(),
  baseVersion: z.number().int().min(0).optional(),
});
export const albumMediaAddSchema = z.object({
  mediaId: id.optional(),
  mediaIds: z.array(id).max(60).optional(),
  memoryId: id.nullable().optional(),
  caption: z.string().trim().max(300).nullable().optional(),
});
export const albumCoverSchema = z.object({
  mediaId: id.nullable().optional(),
  cropX: z.number().min(-1).max(1).optional(),
  cropY: z.number().min(-1).max(1).optional(),
  cropScale: z.number().min(1).max(4).optional(),
  frameStyle: z.string().trim().max(40).optional(),
  backgroundKey: z.string().trim().max(60).optional(),
});

export const scrapbookCoverSchema = z.object({
  title: z.string().trim().max(140).optional(),
  subtitle: z.string().trim().max(200).nullable().optional(),
  coupleNames: z.string().trim().max(120).nullable().optional(),
  coverMediaId: id.nullable().optional(),
  dateRange: z.string().trim().max(80).nullable().optional(),
  styleKey: z.string().trim().max(60).optional(),
  backgroundKey: z.string().trim().max(60).optional(),
  patternKey: z.string().trim().max(60).nullable().optional(),
  illustrationKey: z.string().trim().max(60).nullable().optional(),
  typography: z.enum(['serif', 'sans']).optional(),
  palette: z.array(z.string().trim().max(16)).max(8).optional(),
});
export const scrapbookCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  subtitle: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  visibility: memoryVisibilitySchema.default('shared'),
  paletteKey: z.string().trim().max(40).default('wedding_elegance'),
  templateKey: z.string().trim().max(80).nullable().optional(),
  styleKey: z.string().trim().max(60).default('linen'),
  cover: scrapbookCoverSchema.optional(),
  firstTemplateKey: z.string().trim().max(80).optional(),
});
export const scrapbookUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  subtitle: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  visibility: memoryVisibilitySchema.optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  paletteKey: z.string().trim().max(40).optional(),
  styleKey: z.string().trim().max(60).optional(),
  cover: scrapbookCoverSchema.optional(),
  baseVersion: z.number().int().min(0).optional(),
});
export const scrapbookPageCreateSchema = z.object({
  templateKey: z.string().trim().max(80).optional(),
  pageSize: z.enum(['portrait', 'square', 'landscape']).optional(),
  afterPageId: id.optional(),
});
export const scrapbookPageSaveSchema = z.object({
  document: z.unknown(),
  baseVersion: z.number().int().min(0),
  editSessionId: id.optional(),
  note: z.string().trim().max(200).optional(),
});
export const scrapbookPageReorderSchema = z.object({ pageIds: z.array(id).min(1).max(200) });
export const scrapbookEditSessionSchema = z.object({ baseVersion: z.number().int().min(0).optional() });
export const scrapbookCommentSchema = z.object({ pageId: id.nullable().optional(), body: z.string().trim().min(1).max(1200) });
export const scrapbookPageVersionRestoreSchema = z.object({ baseVersion: z.number().int().min(0).optional() });

export const milestoneCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(4000).nullable().optional(),
  category: z.enum(['first_meeting', 'engagement', 'nikah', 'wedding', 'first_home', 'first_trip', 'first_ramadan', 'first_eid', 'graduation', 'career', 'hajj', 'umrah', 'family', 'anniversary', 'custom']).default('custom'),
  customCategory: z.string().trim().max(60).nullable().optional(),
  happenedOn: isoDate,
  location: memoryLocationSchema.nullable().optional(),
  coverMediaId: id.nullable().optional(),
  mediaIds: z.array(id).max(20).optional(),
  illustrationKey: z.string().trim().max(60).nullable().optional(),
  isFirst: z.boolean().default(false),
  isVisible: z.boolean().default(true),
  isFavorite: z.boolean().optional(),
  relatedScrapbookId: id.nullable().optional(),
});
export const milestoneUpdateSchema = milestoneCreateSchema.partial();
export const milestoneReorderSchema = z.object({ ids: z.array(id).min(1).max(200) });

export const travelCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  destination: z.string().trim().min(1).max(120),
  country: z.string().trim().max(100).nullable().optional(),
  coverMediaId: id.nullable().optional(),
  startDate: isoDate.nullable().optional(),
  endDate: isoDate.nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
});
export const travelUpdateSchema = travelCreateSchema.partial().extend({ status: z.enum(['active', 'archived']).optional() });
export const travelMemorySchema = z.object({ memoryId: id, dayDate: isoDate.nullable().optional() });

export const capsuleCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(2000).nullable().optional(),
  capsuleStyleKey: z.string().trim().max(60).default('capsule-minimal-ivory'),
  openOn: isoDate,
  timezone: z.string().max(64).default('UTC'),
  items: z.array(z.object({
    kind: z.enum(['letter', 'photo', 'video', 'voice', 'aspiration', 'goal', 'reflection', 'scrapbook_page', 'memory']),
    title: z.string().trim().max(140).nullable().optional(),
    body: z.string().trim().max(8000).nullable().optional(),
    mediaId: id.nullable().optional(),
    memoryId: id.nullable().optional(),
    scrapbookPageId: id.nullable().optional(),
    futureLetterId: id.nullable().optional(),
  })).max(60).optional(),
});
export const capsuleUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  capsuleStyleKey: z.string().trim().max(60).optional(),
  openOn: isoDate.optional(),
  timezone: z.string().max(64).optional(),
});
export const capsuleItemSchema = z.object({
  kind: z.enum(['letter', 'photo', 'video', 'voice', 'aspiration', 'goal', 'reflection', 'scrapbook_page', 'memory']),
  title: z.string().trim().max(140).nullable().optional(),
  body: z.string().trim().max(8000).nullable().optional(),
  mediaId: id.nullable().optional(),
  memoryId: id.nullable().optional(),
  scrapbookPageId: id.nullable().optional(),
  futureLetterId: id.nullable().optional(),
});

export const anniversarySettingsSchema = z.object({
  enabled: z.boolean().optional(),
  remindersEnabled: z.boolean().optional(),
  celebrationTypes: z.array(z.string().trim().max(30)).max(10).optional(),
  themeKey: z.string().trim().max(60).optional(),
});
export const anniversaryDateSchema = z.object({
  kind: z.enum(['wedding', 'nikah', 'custom']).default('custom'),
  title: z.string().trim().min(1).max(100),
  date: isoDate,
  calendar: z.enum(['gregorian', 'hijri']).default('gregorian'),
  yearly: z.boolean().default(true),
  enabled: z.boolean().default(true),
});
export const anniversaryDateUpdateSchema = anniversaryDateSchema.partial();
export const anniversaryPresentationSchema = z.object({
  title: z.string().trim().min(1).max(140),
  subtitle: z.string().trim().max(200).nullable().optional(),
  anniversaryId: id.nullable().optional(),
  eventDate: isoDate.nullable().optional(),
  themeKey: z.string().trim().max(60).optional(),
  coverMediaId: id.nullable().optional(),
  items: z.array(z.object({
    kind: z.enum(['memory', 'milestone', 'message', 'voice', 'photo']),
    refId: id.nullable().optional(),
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().max(4000).nullable().optional(),
    mediaId: id.nullable().optional(),
    memoryId: id.nullable().optional(),
    caption: z.string().trim().max(300).nullable().optional(),
    date: isoDate.nullable().optional(),
  })).max(80),
  status: z.enum(['draft', 'ready', 'presented']).optional(),
});

export const filmCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  templateKey: z.string().trim().min(1).max(60).default('film-story'),
  themeKey: z.string().trim().max(60).optional(),
  aspectRatio: z.enum(['16:9', '9:16', '1:1', '4:5']).default('16:9'),
  transitionStyle: z.enum(['fade', 'slide', 'zoom', 'dissolve']).optional(),
  audioMediaId: id.nullable().optional(),
  items: z.array(z.object({
    kind: z.enum(['photo', 'video', 'title', 'text', 'date', 'voice']),
    mediaId: id.nullable().optional(),
    memoryId: id.nullable().optional(),
    title: z.string().trim().max(140).nullable().optional(),
    body: z.string().trim().max(1000).nullable().optional(),
    caption: z.string().trim().max(300).nullable().optional(),
    date: isoDate.nullable().optional(),
    durationMs: z.number().int().min(1000).max(15000).nullable().optional(),
  })).max(120).optional(),
});
export const filmUpdateSchema = filmCreateSchema.partial().omit({ items: true }).extend({ status: z.enum(['draft', 'ready']).optional() });
export const filmItemSchema = z.object({
  kind: z.enum(['photo', 'video', 'title', 'text', 'date', 'voice']),
  mediaId: id.nullable().optional(),
  memoryId: id.nullable().optional(),
  title: z.string().trim().max(140).nullable().optional(),
  body: z.string().trim().max(1000).nullable().optional(),
  caption: z.string().trim().max(300).nullable().optional(),
  date: isoDate.nullable().optional(),
  durationMs: z.number().int().min(1000).max(15000).nullable().optional(),
});
export const filmReorderSchema = z.object({ itemIds: z.array(id).min(1).max(120) });
export const filmExportSchema = z.object({ format: z.enum(['mp4', 'json']).default('json') });

export const recapSaveSchema = z.object({
  year: z.number().int().min(1900).max(2200),
  title: z.string().trim().min(1).max(140),
  note: z.string().trim().max(2000).nullable().optional(),
  message: z.string().trim().max(4000).nullable().optional(),
  hopes: z.string().trim().max(4000).nullable().optional(),
  items: z.array(z.object({
    type: z.enum(['memory', 'milestone', 'travel', 'scrapbook', 'album', 'letter', 'activity']),
    refId: id,
    title: z.string().trim().min(1).max(200),
    subtitle: z.string().trim().max(200).nullable().optional(),
    date: isoDate.nullable().optional(),
    mediaId: id.nullable().optional(),
    caption: z.string().trim().max(300).nullable().optional(),
  })).max(60),
});
export const recapPublishSchema = z.object({ status: z.enum(['draft', 'published']).default('published') });

export const keepsakeCreateSchema = z.object({
  kind: z.enum(['photo_collage', 'anniversary_card', 'wedding_card', 'memory_postcard', 'travel_postcard', 'dua_card', 'scrapbook_page', 'milestone_card', 'timeline_poster', 'annual_highlights']),
  title: z.string().trim().min(1).max(140),
  templateKey: z.string().trim().max(80).nullable().optional(),
  format: z.enum(['png', 'jpeg', 'pdf']).default('pdf'),
  config: z.record(z.string(), z.unknown()).default({}),
});
export const exportCompleteSchema = z.object({
  mediaId: id.optional(),
  resultPayload: z.record(z.string(), z.unknown()).optional(),
  format: z.enum(['png', 'jpeg', 'pdf', 'json', 'mp4']).optional(),
});

export const mediaUploadSessionSchema = z.object({
  mime: z.string().trim().min(3).max(100),
  bytes: z.number().int().min(1).max(300 * 1024 * 1024),
  kind: z.enum(['image', 'video', 'audio', 'export']).optional(),
  originalName: z.string().trim().max(200).optional(),
  declaredWidth: z.number().int().min(0).max(100_000).optional(),
  declaredHeight: z.number().int().min(0).max(100_000).optional(),
  declaredDurationMs: z.number().int().min(0).max(3_600_000).optional(),
  takenAt: z.number().int().min(0).nullable().optional(),
  metadataRemoved: z.boolean().optional(),
});
export const mediaFinalizeSchema = z.object({
  width: z.number().int().min(0).max(100_000).nullable().optional(),
  height: z.number().int().min(0).max(100_000).nullable().optional(),
  durationMs: z.number().int().min(0).max(3_600_000).nullable().optional(),
  takenAt: z.number().int().min(0).nullable().optional(),
  metadataRemoved: z.boolean().optional(),
  checksum: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  originalName: z.string().trim().max(200).optional(),
});
export const variantKindSchema = z.enum(['thumbnail', 'gallery', 'fullscreen', 'preview']);

export const memoryFrameSchema = z.object({
  frameKey: z.string().trim().min(1).max(80).default('frame-champagne'),
  styleKey: z.string().trim().max(60).default('champagne'),
  placement: z.enum(['wall', 'desk', 'shelf', 'chest', 'postcard_board', 'digital_frame']).default('wall'),
  roomKey: z.string().trim().max(40).default('living'),
  x: z.number().min(0).max(1).default(0.5),
  y: z.number().min(0).max(1).default(0.5),
  scale: z.number().min(0.3).max(3).default(1),
  rotation: z.number().min(-30).max(30).default(0),
  memoryId: id.nullable().optional(),
  mediaId: id.nullable().optional(),
  slideshowEnabled: z.boolean().default(false),
  slideshowIntervalSeconds: z.number().int().min(3).max(120).default(8),
  cropX: z.number().min(-1).max(1).default(0),
  cropY: z.number().min(-1).max(1).default(0),
  cropScale: z.number().min(1).max(4).default(1),
  caption: z.string().trim().max(160).nullable().optional(),
});
export const memoryFrameUpdateSchema = memoryFrameSchema.partial();

export const gardenPlantSchema = z.object({
  plantKey: z.string().trim().min(1).max(60).default('rose'),
  name: z.string().trim().min(1).max(100),
  note: z.string().trim().max(1000).nullable().optional(),
  plantedOn: isoDate.optional(),
  memoryId: id.nullable().optional(),
  markerKey: z.string().trim().max(60).nullable().optional(),
  flowerKey: z.string().trim().max(40).default('rose'),
  position: z.number().int().min(0).max(999).optional(),
});
export const gardenPlantUpdateSchema = gardenPlantSchema.partial();

export const weddingBookUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  subtitle: z.string().trim().max(200).nullable().optional(),
  coverStyleKey: z.string().trim().max(60).optional(),
  coverMediaId: id.nullable().optional(),
  date: isoDate.nullable().optional(),
  sections: z.array(z.object({
    key: z.string().trim().min(1).max(60),
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().max(8000).nullable().optional(),
    enabled: z.boolean().default(true),
    memoryIds: z.array(id).max(80).default([]),
    mediaIds: z.array(id).max(80).default([]),
    milestoneIds: z.array(id).max(80).default([]),
  })).max(30).optional(),
});

export const memoryAdminTemplateSchema = z.object({
  key: z.string().trim().min(2).max(80).regex(/^[a-z0-9][a-z0-9-_]*$/),
  collection: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(600).default(''),
  pageSize: z.enum(['portrait', 'square', 'landscape']).default('portrait'),
  layout: z.record(z.string(), z.unknown()),
  palette: z.array(z.string().trim().max(16)).max(10).default([]),
  decorations: z.array(z.string().trim().max(80)).max(20).default([]),
  premium: z.boolean().default(false),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  provenance: z.string().trim().min(1).max(300),
  license: z.string().trim().min(1).max(120),
});
export const memoryAdminCoverSchema = z.object({
  key: z.string().trim().min(2).max(80).regex(/^[a-z0-9][a-z0-9-_]*$/),
  name: z.string().trim().min(1).max(120),
  style: z.string().trim().min(1).max(40),
  description: z.string().trim().max(600).default(''),
  palette: z.array(z.string().trim().max(16)).max(10).default([]),
  patternKey: z.string().trim().max(60).default('linen'),
  textureKey: z.string().trim().max(60).default('texture-paper'),
  illustrationKey: z.string().trim().max(60).default('linen'),
  premium: z.boolean().default(false),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  provenance: z.string().trim().min(1).max(300),
  license: z.string().trim().min(1).max(120),
});
export const memoryAdminAssetSchema = z.object({
  kind: z.string().trim().min(1).max(40),
  key: z.string().trim().min(2).max(100).regex(/^[a-z0-9][a-z0-9-_]*$/),
  name: z.string().trim().min(1).max(120),
  collection: z.string().trim().max(40).default('general'),
  description: z.string().trim().max(600).default(''),
  data: z.record(z.string(), z.unknown()).default({}),
  premium: z.boolean().default(false),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  provenance: z.string().trim().min(1).max(300),
  license: z.string().trim().min(1).max(120),
});
export const memoryAdminStatusSchema = z.object({
  status: z.enum(['draft', 'published', 'archived']),
  note: z.string().trim().max(500).default(''),
});
export const memoryAdminSettingsSchema = z.object({
  freeBytes: z.number().int().min(50 * 1024 * 1024).max(500 * 1024 ** 3).optional(),
  plusBytes: z.number().int().min(100 * 1024 * 1024).max(2000 * 1024 ** 3).optional(),
  readOnlyGraceDays: z.number().int().min(0).max(365).optional(),
  exportConfig: z.record(z.string(), z.unknown()).optional(),
  seasonalCollections: z.array(z.string().trim().max(60)).max(30).optional(),
  templateVersionNote: z.string().trim().max(300).optional(),
});

/* ------------------------------------------------------------------------------------------------------------
 * Phase 7.1 — Creative Studio, Cinematic Memory Films and Interactive Keepsakes.
 * ---------------------------------------------------------------------------------------------------------- */
export const creativeVisibilitySchema = z.enum(['private', 'shared']);
export const creativeKindSchema = z.enum(['scrapbook', 'collage', 'card', 'invitation', 'poster', 'film', 'memory_book', 'wedding_book', 'travel_journal', 'printable', 'social', 'gift', 'timeline_poster']);
export const creativeStatusSchema = z.enum(['draft', 'active', 'completed', 'archived', 'deleted']);
export const creativeTemplateCategorySchema = z.enum(['scrapbook_page', 'scrapbook_cover', 'collage', 'wedding', 'anniversary', 'love_card', 'ramadan', 'eid', 'travel', 'invitation', 'film', 'annual_recap', 'gift']);
export const creativeTemplateStatusSchema = z.enum(['draft', 'published', 'archived']);
export const creativeTemplateSlug = z.string().trim().min(2).max(100).regex(/^[a-z0-9][a-z0-9._-]*$/);
export const creativePaginationSchema = z.object({
  cursor: z.coerce.number().int().min(0).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});

export const creativeFolderCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default('#C4A16D'),
  visibility: creativeVisibilitySchema.default('private'),
});
export const creativeFolderUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  visibility: creativeVisibilitySchema.optional(),
  position: z.number().int().min(0).max(10_000).optional(),
});

export const creativeProjectListQuerySchema = creativePaginationSchema.extend({
  q: z.string().trim().max(120).optional(),
  kind: creativeKindSchema.optional(),
  status: z.enum(['draft', 'active', 'completed', 'archived', 'all']).optional(),
  visibility: creativeVisibilitySchema.optional(),
  folderId: id.optional(),
  favorite: z.enum(['1', '0']).optional(),
  sort: z.enum(['recent', 'created', 'title', 'favorites']).default('recent'),
});

export const creativeProjectCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  kind: creativeKindSchema,
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  visibility: creativeVisibilitySchema.default('private'),
  templateKey: z.string().trim().max(100).nullable().optional(),
  templateVersion: z.number().int().min(1).max(1000).nullable().optional(),
  sourceType: z.enum(['blank', 'template', 'photos', 'memory', 'album', 'milestone', 'scrapbook', 'project']).nullable().optional(),
  sourceId: id.nullable().optional(),
  folderId: id.nullable().optional(),
  coverMediaId: id.nullable().optional(),
  mediaIds: z.array(id).max(60).optional(),
  text: z.object({ title: z.string().trim().max(160).optional(), subtitle: z.string().trim().max(300).optional(), message: z.string().trim().max(2000).optional(), date: z.string().trim().max(80).optional(), names: z.string().trim().max(160).optional() }).optional(),
  width: z.number().int().min(64).max(20000).optional(),
  height: z.number().int().min(64).max(20000).optional(),
  document: z.unknown().optional(),
  clientId: z.string().trim().min(4).max(80).regex(/^[a-zA-Z0-9._:-]+$/).optional(),
});
export const creativeProjectUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  status: z.enum(['draft', 'active', 'completed', 'archived']).optional(),
  visibility: creativeVisibilitySchema.optional(),
  isFavorite: z.boolean().optional(),
  folderId: id.nullable().optional(),
  coverMediaId: id.nullable().optional(),
  baseVersion: z.number().int().min(0).optional(),
});
export const creativeProjectDeleteSchema = z.object({ confirm: z.literal('DELETE'), permanent: z.boolean().optional() });
export const creativeDocumentSaveSchema = z.object({
  document: z.unknown(),
  baseVersion: z.number().int().min(0),
  kind: creativeKindSchema.optional(),
  title: z.string().trim().min(1).max(160).optional(),
  note: z.string().trim().max(300).optional(),
  snapshotKind: z.enum(['autosave', 'manual']).default('autosave'),
});
export const creativePageCreateSchema = z.object({
  name: z.string().trim().max(80).optional(),
  page: z.unknown().optional(),
  afterPageId: id.optional(),
  templateKey: z.string().trim().max(100).optional(),
});
export const creativePageSaveSchema = z.object({
  page: z.unknown(),
  baseVersion: z.number().int().min(0),
  editSessionId: id.optional(),
  note: z.string().trim().max(300).optional(),
});
export const creativeEditSessionSchema = z.object({ baseVersion: z.number().int().min(0).optional() });
export const creativeVersionRestoreSchema = z.object({ baseVersion: z.number().int().min(0).optional(), note: z.string().trim().max(300).optional() });
export const creativeCommentCreateSchema = z.object({ pageId: id.nullable().optional(), body: z.string().trim().min(1).max(1200) });
export const creativeVersionListQuerySchema = z.object({ scope: z.enum(['document', 'page', 'all']).default('all'), pageId: id.optional(), limit: z.coerce.number().int().min(1).max(100).default(40) });

export const creativeTemplateListQuerySchema = creativePaginationSchema.extend({
  q: z.string().trim().max(120).optional(),
  category: creativeTemplateCategorySchema.optional(),
  collection: z.string().trim().max(80).optional(),
  tag: z.string().trim().max(40).optional(),
  favorite: z.enum(['1']).optional(),
  premium: z.enum(['1']).optional(),
  sort: z.enum(['featured', 'recent', 'title']).default('featured'),
});
export const creativeTemplateStatusUpdateSchema = z.object({ status: creativeTemplateStatusSchema, note: z.string().trim().max(500).default('') });
export const creativeTemplateRollbackSchema = z.object({ version: z.number().int().min(1) });
const creativeDimensionSchema = z.object({ label: z.string().trim().min(1).max(80), width: z.number().positive().max(20000), height: z.number().positive().max(20000), aspect: z.string().trim().min(1).max(20) });
export const creativeTemplatePayloadSchema = z.object({
  key: creativeTemplateSlug,
  category: creativeTemplateCategorySchema,
  collection: z.string().trim().min(1).max(80).default('general'),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(''),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  supportedDimensions: z.array(creativeDimensionSchema).min(1).max(8),
  supportedMediaTypes: z.array(z.enum(['photo', 'video', 'voice', 'audio', 'text', 'interactive'])).min(1).max(8),
  editablePlaceholders: z.array(z.string().trim().max(80)).max(30).default([]),
  requiredAssets: z.array(z.string().trim().max(120)).max(30).default([]),
  optionalAssets: z.array(z.string().trim().max(120)).max(30).default([]),
  typography: z.object({ presets: z.array(z.string().trim().max(80)).max(20).default([]), fonts: z.array(z.string().trim().max(60)).max(20).default([]) }),
  colorPalette: z.array(z.string().trim().max(16)).max(16).default([]),
  layoutConstraints: z.record(z.string(), z.unknown()).default({}),
  animation: z.object({ presets: z.array(z.string().trim().max(80)).max(20).default([]), defaultKey: z.string().trim().max(80).default('soft-fade'), reducedMotion: z.enum(['static', 'fade']).default('static') }),
  preview: z.object({ kind: z.literal('procedural').default('procedural'), motifKey: z.string().trim().min(1).max(80), backgroundKey: z.string().trim().min(1).max(80), palette: z.array(z.string().trim().max(16)).max(16).default([]), sampleText: z.string().trim().max(160).default('') }),
  licensing: z.object({ provenance: z.string().trim().min(1).max(300), license: z.string().trim().min(1).max(160), commercialUse: z.boolean().default(true), entitlement: z.enum(['free', 'plus_future']).default('free') }),
  publicationStatus: creativeTemplateStatusSchema.default('draft'),
  entitlement: z.enum(['free', 'plus_future']).default('free'),
  engine: z.record(z.string(), z.unknown()).refine((v) => typeof v.kind === 'string' && v.kind.length > 0, 'Template engine descriptor requires a kind'),
  position: z.number().int().min(0).max(100000).optional(),
  document: z.unknown().optional(),
});
export const creativeAdminListQuerySchema = creativePaginationSchema.extend({ q: z.string().trim().max(120).optional(), category: creativeTemplateCategorySchema.optional(), status: creativeTemplateStatusSchema.optional() });

export const creativeAssetListQuerySchema = creativePaginationSchema.extend({
  q: z.string().trim().max(120).optional(),
  kind: z.string().trim().max(50).optional(),
  collection: z.string().trim().max(80).optional(),
  favorite: z.enum(['1']).optional(),
});

export const creativeExportCreateSchema = z.object({
  kind: z.enum(['collage', 'card', 'invitation', 'scrapbook_page', 'scrapbook_book', 'print_project', 'film', 'gift', 'manifest']),
  projectId: id.nullable().optional(),
  printProjectId: id.nullable().optional(),
  format: z.enum(['png', 'jpeg', 'pdf', 'json', 'mp4']),
  resolution: z.enum(['720p', '1080p', '4k', 'print']).optional(),
  pages: z.array(z.number().int().min(0).max(199)).max(100).optional(),
  aspect: z.string().trim().max(20).optional(),
  dpi: z.number().int().min(72).max(600).optional(),
  quality: z.number().min(0.3).max(1).optional(),
  includeBleed: z.boolean().optional(),
  title: z.string().trim().max(160).optional(),
  pageMediaIds: z.array(id).max(100).optional(),
  options: z.record(z.string(), z.unknown()).default({}),
});
export const creativeExportListQuerySchema = z.object({
  projectId: id.optional(),
  printProjectId: id.optional(),
  status: z.enum(['queued', 'processing', 'completed', 'failed', 'cancelled']).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
});
export const creativeExportFinalizeSchema = z.object({
  mediaId: id.optional(),
  resultPayload: z.record(z.string(), z.unknown()).optional(),
  bytes: z.number().int().min(0).optional(),
  width: z.number().int().min(0).max(100000).optional(),
  height: z.number().int().min(0).max(100000).optional(),
  pageCount: z.number().int().min(1).max(100).optional(),
});

const printProjectFields = {
  title: z.string().trim().min(1).max(160),
  creativeProjectId: id.nullable().optional(),
  pageSizeKey: z.string().trim().min(1).max(40).default('a4'),
  widthMm: z.number().min(50).max(600).optional(),
  heightMm: z.number().min(50).max(900).optional(),
  orientation: z.enum(['portrait', 'landscape']).default('portrait'),
  marginMm: z.number().min(0).max(50).optional(),
  bleedMm: z.number().min(0).max(10).optional(),
  safeAreaMm: z.number().min(0).max(40).optional(),
  dpi: z.number().int().min(72).max(600).optional(),
  paperType: z.enum(['matte', 'gloss', 'linen', 'cotton']).optional(),
  pageCount: z.number().int().min(1).max(100).default(1),
  visibility: creativeVisibilitySchema.default('private'),
};
export const printProjectCreateSchema = z.object(printProjectFields);
// Update fields intentionally avoid defaults so partial patches never overwrite omitted values.
export const printProjectUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  creativeProjectId: id.nullable().optional(),
  pageSizeKey: z.string().trim().min(1).max(40).optional(),
  widthMm: z.number().min(50).max(600).optional(),
  heightMm: z.number().min(50).max(900).optional(),
  orientation: z.enum(['portrait', 'landscape']).optional(),
  marginMm: z.number().min(0).max(50).optional(),
  bleedMm: z.number().min(0).max(10).optional(),
  safeAreaMm: z.number().min(0).max(40).optional(),
  dpi: z.number().int().min(72).max(600).optional(),
  paperType: z.enum(['matte', 'gloss', 'linen', 'cotton']).optional(),
  pageCount: z.number().int().min(1).max(100).optional(),
  visibility: creativeVisibilitySchema.optional(),
  status: z.enum(['draft', 'ready', 'archived']).optional(),
});

export const filmProjectCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).nullable().optional(),
  templateKey: z.string().trim().min(1).max(80),
  aspectRatio: z.enum(['16:9', '9:16', '1:1', '4:5', '4:3', '3:2']).optional(),
  resolution: z.enum(['720p', '1080p', '4k']).optional(),
  fps: z.number().int().min(24).max(60).optional(),
  visibility: creativeVisibilitySchema.default('private'),
  creativeProjectId: id.nullable().optional(),
  clientId: z.string().trim().min(4).max(80).regex(/^[a-zA-Z0-9._:-]+$/).optional(),
  timeline: z.unknown().optional(),
});
export const filmProjectUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  visibility: creativeVisibilitySchema.optional(),
  status: z.enum(['draft', 'ready', 'archived']).optional(),
  aspectRatio: z.enum(['16:9', '9:16', '1:1', '4:5', '4:3', '3:2']).optional(),
  resolution: z.enum(['720p', '1080p', '4k']).optional(),
  fps: z.number().int().min(24).max(60).optional(),
  baseVersion: z.number().int().min(0).optional(),
});
export const filmProjectListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(), status: z.enum(['draft', 'ready', 'exporting', 'exported', 'archived']).optional(),
  templateKey: z.string().trim().max(80).optional(), cursor: z.coerce.number().int().min(0).optional(), limit: z.coerce.number().int().min(1).max(60).default(24),
});
export const filmTimelineSaveSchema = z.object({ timeline: z.unknown(), baseVersion: z.number().int().min(0), note: z.string().trim().max(300).optional() });
export const filmScenePatchSchema = z.object({
  baseVersion: z.number().int().min(0),
  patch: z.object({
    title: z.string().trim().min(1).max(160).optional(),
    durationMs: z.number().int().min(600).max(60000).optional(),
    text: z.record(z.string(), z.string().max(4000).nullable()).optional(),
    camera: z.record(z.string(), z.unknown()).nullable().optional(),
    transitionIn: z.record(z.string(), z.unknown()).nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    chapter: z.string().trim().max(24).nullable().optional(),
    media: z.array(z.unknown()).max(12).optional(),
    layoutKey: z.string().trim().max(80).nullable().optional(),
    overlays: z.array(z.unknown()).max(6).optional(),
  }),
});
export const filmSceneReorderSchema = z.object({ sceneIds: z.array(id).min(1).max(80), baseVersion: z.number().int().min(0) });
export const filmExportCreateSchema = z.object({
  format: z.enum(['mp4', 'json']).default('mp4'),
  resolution: z.enum(['720p', '1080p', '4k']).default('1080p'),
  fps: z.number().int().min(24).max(60).optional(),
  includeAudio: z.boolean().default(true),
  deviceTier: z.enum(['low', 'mid', 'high']).default('mid'),
  platform: z.enum(['ios', 'android', 'web']).default('ios'),
  nativeModuleAvailable: z.boolean().default(true),
  freeStorageBytes: z.number().int().min(0).optional(),
  filename: z.string().trim().max(120).optional(),
});
export const filmRenderJobUpdateSchema = z.object({
  action: z.enum(['start', 'progress', 'phase', 'cancel', 'fail', 'retry', 'recover', 'complete']),
  progress: z.number().min(0).max(100).optional(),
  phase: z.enum(['preparing', 'rendering', 'encoding', 'uploading', 'recovering']).optional(),
  error: z.string().trim().max(300).optional(),
  mediaId: id.optional(),
  bytes: z.number().int().min(0).optional(),
});
export const filmAudioAssetCreateSchema = z.object({
  kind: z.enum(['narration', 'imported', 'licensed', 'original_video', 'quran_recitation']),
  mediaId: id.nullable().optional(),
  memoryId: id.nullable().optional(),
  label: z.string().trim().min(1).max(160),
  durationMs: z.number().int().min(0).max(3_600_000).nullable().optional(),
  license: z.string().trim().max(200).nullable().optional(),
  licenseNotes: z.string().trim().max(500).nullable().optional(),
  isMusic: z.boolean().optional(),
  consentNote: z.string().trim().max(300).nullable().optional(),
});
export const cinemaPlaybackSchema = z.object({
  action: z.enum(['join', 'ready', 'play', 'pause', 'seek', 'heartbeat', 'disconnect', 'reconnect', 'end']),
  positionMs: z.number().int().min(0).max(7_200_000).optional(),
  playing: z.boolean().optional(),
  playbackRate: z.number().min(0.25).max(4).optional(),
});
export const cinemaReactionSchema = z.object({ kind: z.enum(['heart', 'smile', 'tear', 'surprise']), atMs: z.number().int().min(0).max(7_200_000) });
export const cinemaSaveMemorySchema = z.object({ memoryId: id });

export const creativeGiftItemSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  kind: z.enum(['photo', 'letter', 'voice', 'memory', 'dua_letter', 'postcard']),
  mediaId: id.nullable().optional(),
  voiceMediaId: id.nullable().optional(),
  memoryId: id.nullable().optional(),
  title: z.string().trim().max(160).nullable().optional(),
  note: z.string().trim().max(2000).nullable().optional(),
});
export const creativeGiftCreateSchema = z.object({
  archetypeKey: z.string().trim().min(1).max(60),
  templateKey: z.string().trim().max(100).nullable().optional(),
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().max(2000).nullable().optional(),
  recipientId: id.nullable().optional(),
  items: z.array(creativeGiftItemSchema).min(1).max(30),
  deliverAt: z.number().int().min(0).nullable().optional(),
  timezone: z.string().trim().max(64).default('UTC'),
  clientId: z.string().trim().min(4).max(80).regex(/^[a-zA-Z0-9._:-]+$/).optional(),
});
export const creativeGiftUpdateSchema = z.object({
  archetypeKey: z.string().trim().min(1).max(60).optional(),
  templateKey: z.string().trim().max(100).nullable().optional(),
  title: z.string().trim().min(1).max(160).optional(),
  message: z.string().trim().max(2000).nullable().optional(),
  items: z.array(creativeGiftItemSchema).min(1).max(30).optional(),
  deliverAt: z.number().int().min(0).nullable().optional(),
  timezone: z.string().trim().max(64).optional(),
  baseVersion: z.number().int().min(0).optional(),
});
export const creativeGiftSendSchema = z.object({
  deliverAt: z.number().int().min(0).nullable().optional(),
  timezone: z.string().trim().max(64).optional(),
});
export const creativeGiftListQuerySchema = z.object({
  box: z.enum(['all', 'received', 'sent']).default('all'),
  status: z.enum(['draft', 'scheduled', 'sent', 'opened', 'cancelled']).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
});
export const creativePageReorderSchema = z.object({ pageIds: z.array(id).min(1).max(200) });

export * from './life';
export * from './academy';
