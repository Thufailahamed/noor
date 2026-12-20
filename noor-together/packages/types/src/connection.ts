/** Shared types for the Phase 4 daily connection modules. */

export type Sensitivity = 'general' | 'reflective' | 'sensitive' | 'religious';
export type ConnectionMode = 'quick' | 'meaningful' | 'deep' | 'playful' | 'long_distance' | 'faith';
export type ActivityType =
  | 'open_question' | 'multiple_choice' | 'playful_preference' | 'shared_reflection' | 'memory_prompt'
  | 'appreciation_prompt' | 'creative_challenge' | 'photo_prompt' | 'voice_reflection'
  | 'future_planning' | 'acts_of_kindness' | 'conversation_starter';
export type InteractionType = 'text' | 'choice' | 'photo' | 'drawing' | 'voice' | 'check';
export type RelationshipStage = 'newlywed' | 'established' | 'parents' | 'expecting' | 'long_distance';
export type QuestionPublicationStatus = 'draft' | 'in_review' | 'published' | 'retired';
export type QuestionReviewStatus = 'pending' | 'approved' | 'changes_requested' | 'rejected';

export interface QuestionCategory {
  key: string;
  name: string;
  description: string;
  icon: string;
  illustration: string;
  accent: string;
  position: number;
  count?: number;
}

export interface QuestionMetadata {
  subcategory?: string;
  emotionalDepth?: number;
  estimatedSeconds?: number;
  stages?: RelationshipStage[];
  sensitivity?: Sensitivity;
  illustration?: string | null;
  followUp?: string | null;
  premium?: boolean;
  version?: number;
  reviewStatus?: QuestionReviewStatus;
  activityType?: ActivityType;
  interactionType?: InteractionType;
  choiceOptions?: string[] | null;
  modes?: ConnectionMode[];
  completionRules?: { mode: string; requireText?: boolean } | null;
  curated?: boolean;
}

export interface LibraryQuestion extends QuestionMetadata {
  id: string;
  text: string;
  category: string;
  status: QuestionPublicationStatus;
  saved?: boolean;
  favorite?: boolean;
  answered?: boolean;
  followUp?: string | null;
}

export interface QuestionPack {
  key: string;
  title: string;
  description: string;
  coverKey: string | null;
  categoryKey: string | null;
  premium: boolean;
  questionCount: number;
  completedCount?: number;
  questions?: LibraryQuestion[];
}

export interface QuestionDiscovery {
  categories: QuestionCategory[];
  packs: QuestionPack[];
  recommended: LibraryQuestion[];
  recentlyAdded: LibraryQuestion[];
  popular: LibraryQuestion[];
  saved: LibraryQuestion[];
  answered: LibraryQuestion[];
  totalPublished: number;
}

export interface QuestionHistoryItem {
  id: string;
  date: string;
  question: { id: string; category: string; text: string; subcategory?: string };
  mine: { body: string; answeredAt: number } | null;
  partner: { answered: boolean; body: string | null };
  revealed: boolean;
  status: 'active' | 'skipped' | 'replaced';
  reaction?: string | null;
  partnerReaction?: string | null;
  followUp?: { id: string; authorId: string; body: string; createdAt: number }[];
}

export interface RecommendationSettings {
  interests: string[];
  stage: RelationshipStage | null;
  sensitivityPreference: Sensitivity;
  avoidCategories: string[];
  pacing: 'gentle' | 'balanced' | 'curious';
  dailyMode?: ConnectionMode;
  revealStyle?: RevealStyle;
  preferredDuration?: 'short' | 'medium' | 'long' | null;
  activityMix?: ActivityType[];
  updatedAt?: number;
}
export type RevealStyle = 'envelopes' | 'pages' | 'scrapbook' | 'cards' | 'bloom' | 'memory';

export interface MoodDefinition {
  key: string;
  name: string;
  illustration: string;
  hue: string;
  position: number;
}

export interface MoodSupportOption {
  key: string;
  label: string;
  description: string;
}

export interface MoodReaction {
  id: string;
  userId: string;
  reaction: string;
  message: string | null;
  createdAt: number;
}

export interface MoodEntry {
  id: string;
  userId: string;
  mood: string;
  note: string | null;
  intensity: number | null;
  supportPreference: string | null;
  whatHappened?: string | null;
  supportNote?: string | null;
  visibility: 'private' | 'shared';
  createdAt: number;
  reactions?: MoodReaction[];
}

export interface EmotionalReflection {
  id: string;
  userId: string;
  moodEntryId: string | null;
  body: string;
  visibility: 'private' | 'shared';
  createdAt: number;
  updatedAt?: number;
}

export interface MoodHistory {
  items: MoodEntry[];
  reflections: EmotionalReflection[];
  counts: { key: string; count: number }[];
  weeklySummary: { shared: number; private: number; topMood: string | null };
}

export interface Stationery {
  key: string;
  name: string;
  collection: string;
  background: string;
  accent: string;
  ink: string;
  fontKey: string;
  envelopeKey: string;
  illustrationKey: string | null;
  animation: string;
  premium: boolean;
  position: number;
  textureKey?: string | null;
  borderKey?: string | null;
  floralKey?: string | null;
  stickerKey?: string | null;
  paperColor?: string | null;
  envelopeStyle?: string | null;
  favorite?: boolean;
}

export interface LoveNoteReaction {
  userId: string;
  reaction: string;
  createdAt: number;
}

export interface LoveNote {
  id: string;
  authorId: string;
  signature?: string | null;
  customizations?: Record<string, string | null> | null;
  drawingId?: string | null;
  title: string | null;
  body: string;
  kind: 'note' | 'appreciation' | 'hug' | 'thinking_of_you' | 'secret';
  stationeryKey: string | null;
  mediaId: string | null;
  status: 'draft' | 'sent' | 'delivered' | 'deleted';
  readAt: number | null;
  deliveredAt: number | null;
  openedAt: number | null;
  replyToId: string | null;
  createdAt: number;
  updatedAt: number;
  reactions?: LoveNoteReaction[];
}

export interface FutureLetter {
  id: string;
  authorId: string;
  title: string | null;
  body: string;
  stationeryKey: string | null;
  mediaId: string | null;
  status: 'draft' | 'scheduled' | 'delivered' | 'cancelled';
  deliverOn: string | null;
  deliverAt: number;
  timezone: string;
  deliveredAt: number | null;
  openedAt: number | null;
  cancelledAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface EmotionalInteractionDefinition {
  key: string;
  name: string;
  description: string;
  illustrationKey: string;
  accent: string;
  animation: string;
  category: string;
  homeObject: string | null;
  position: number;
}

export interface EmotionalInteraction {
  id: string;
  senderId: string;
  recipientId: string | null;
  interactionKey: string;
  message: string | null;
  deliveryState: 'sent' | 'seen' | 'reacted';
  seenAt: number | null;
  reaction: string | null;
  reactedAt: number | null;
  homeVisible: boolean;
  createdAt: number;
}

export interface AppreciationPrompt {
  key: string;
  category: string;
  text: string;
}

export interface Appreciation {
  id: string;
  authorId: string;
  recipientId: string | null;
  promptKey: string | null;
  body: string;
  cardKey: string;
  createdAt: number;
  savedByRecipientAt: number | null;
  pinnedAt?: number | null;
}

export interface JourneyDefinition {
  key: string;
  title: string;
  description: string;
  coverKey: string;
  durationDays: number;
  category: string;
  premium: boolean;
  professionalReview: string | null;
  enrollment?: CoupleJourney | null;
}

export interface JourneyActivity {
  id: string;
  dayNumber: number;
  title: string;
  activity: string;
  question: string | null;
  reflectionPrompt: string | null;
  optional: boolean;
  completedBy?: string[];
  reflections?: JourneyReflection[];
  privateReflection?: string | null;
}

export interface JourneyReflection {
  id: string;
  userId: string;
  body: string;
  createdAt: number;
}

export interface CoupleJourney {
  id: string;
  journeyKey: string;
  status: 'active' | 'paused' | 'completed' | 'abandoned';
  currentDay: number;
  startedAt: number;
  pausedAt: number | null;
  completedAt: number | null;
}

export interface JourneyDetails {
  journey: JourneyDefinition;
  activities: JourneyActivity[];
  enrollment: CoupleJourney | null;
  completedCount: number;
  keepsake?: JourneyKeepsake | null;
}
export interface JourneyKeepsake {
  id: string;
  journeyKey: string;
  enrollmentId: string;
  title: string;
  coverKey: string | null;
  note: string | null;
  completedAt: number;
}

export interface RitualStep {
  key: string;
  label: string;
  placeholder: string;
}

export interface RitualDefinition {
  key: string;
  title: string;
  description: string;
  period: 'morning' | 'evening' | 'weekly';
  steps: RitualStep[];
  icon: string | null;
  enabled?: boolean;
  reminderMinute?: number | null;
  custom?: boolean;
  scheduleNote?: string | null;
}

export interface RitualCompletion {
  id: string;
  ritualKey: string;
  userId: string;
  localDate: string;
  responses: Record<string, string>;
  completedAt: number;
}

export interface PreferenceCategory {
  key: string;
  title: string;
  description: string;
}

export interface PreferenceDefinition {
  key: string;
  categoryKey: string;
  title: string;
  description: string;
  prompt: string | null;
}

export interface PreferenceQuestion {
  key: string;
  categoryKey: string;
  text: string;
  options: string[];
}

export interface UserRelationshipPreference {
  id: string;
  categoryKey: string;
  preferenceKey: string | null;
  title: string;
  description: string | null;
  importance: number;
  shared: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PreferenceProfile {
  categories: PreferenceCategory[];
  definitions: PreferenceDefinition[];
  questions: PreferenceQuestion[];
  responses: { questionKey: string; response: string }[];
  preferences: UserRelationshipPreference[];
  shared: UserRelationshipPreference[];
}

export interface MessageAttachment {
  id: string;
  mediaId: string;
  kind: 'photo' | 'voice';
  mime: string;
  bytes: number;
  durationMs: number | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  clientId: string | null;
  kind: 'text' | 'photo' | 'voice' | 'love_note' | 'interaction' | 'gift';
  subtype?: string | null;
  referenceId?: string | null;
  body: string | null;
  replyToId: string | null;
  createdAt: number;
  editedAt?: number | null;
  deliveredAt: number | null;
  readAt: number | null;
  deletedAt: number | null;
  attachments: MessageAttachment[];
  reactions: { userId: string; reaction: string }[];
}

export interface MessagePage {
  items: ChatMessage[];
  nextCursor: string | null;
  readReceiptsEnabled: boolean;
}

export interface ConnectionEvent {
  id: string;
  kind: string;
  actorId: string | null;
  refId: string | null;
  title: string | null;
  detail: string | null;
  createdAt: number;
  saved?: boolean;
}

export interface ConnectionMemory {
  id: string;
  sourceType: string;
  sourceId: string;
  title: string;
  note: string | null;
  createdAt: number;
}

export interface ConnectionSettings {
  notifications: Record<string, boolean>;
  quietStart: number | null;
  quietEnd: number | null;
  notifyPrivacy: boolean;
  readReceipts: boolean;
  shareMood: boolean;
  contentSensitivity: Sensitivity;
  coupleTimeZone: string | null;
  userTimeZone?: string;
  partnerReadReceipts?: boolean;
}

export interface HomeObjectAction {
  id: string;
  objectKey: string;
  actionKey: string;
  label: string;
  description: string;
  route: string;
  illustrationKey: string | null;
  position: number;
}

export interface ConnectionOverview {
  daily: import('./api').DailyQuestion | null;
  partnerMood: MoodEntry | null;
  myMoodToday: MoodEntry | null;
  recentNotes: LoveNote[];
  recentInteractions: EmotionalInteraction[];
  activeJourney: (CoupleJourney & { title?: string; coverKey?: string; durationDays?: number }) | null;
  /** Locked metadata only: recipient never sees a future letter's title or body before delivery. */
  upcomingLetters: { id: string; deliverOn: string | null; deliverAt: number; stationeryKey: string | null }[];
  suggestion: { kind: string; title: string; body: string; route: string } | null;
  recentEvents: ConnectionEvent[];
  settings?: RecommendationSettings | null;
  unreadNotes?: number;
  inboxUnread?: number;
  longDistance?: { enabled: boolean; reunionDays: number | null } | null;
  togetherActive?: boolean;
}


/* Phase 4.1 additions -------------------------------------------------------------------------------------- */

export interface FollowUpPrompt { key: string; category: string; text: string }
export interface Drawing {
  id: string; authorId: string; title: string | null; strokes: DrawingStroke[]; background: string; width: number; height: number;
  status: 'draft' | 'sent' | 'deleted'; createdAt: number; updatedAt: number;
}
export interface DrawingStroke { color: string; width: number; points: { x: number; y: number }[]; erase?: boolean }
export interface VoiceLetter {
  id: string; authorId: string; title: string | null; mediaId: string | null; coverKey: string; durationMs: number;
  waveform: number[]; status: 'draft' | 'sent' | 'deleted'; createdAt: number; sentAt: number | null; openedAt: number | null; savedAt: number | null;
}
export interface PostcardTemplate {
  key: string; name: string; collection: string; description: string; background: string; accent: string; ink: string;
  artworkKey: string; stampKey: string; position: number;
}
export interface Postcard {
  id: string; senderId: string; recipientId: string | null; templateKey: string; title: string | null; message: string;
  mediaId: string | null; drawingId: string | null; stampKey: string | null; locationLabel: string | null; dateLabel: string | null;
  status: 'sent' | 'opened' | 'deleted'; openedAt: number | null; savedAt: number | null; createdAt: number; updatedAt: number;
}
export interface OpenWhenTemplate { key: string; condition: string; title: string; description: string; iconKey: string | null }
export interface OpenWhenLetter {
  id: string; authorId: string; conditionKey: string | null; customCondition: string | null; title: string | null; body?: string;
  stationeryKey: string | null; mediaId?: string | null; voiceLetterId?: string | null; drawingId?: string | null;
  availableFrom: string | null; status: 'draft' | 'sent' | 'opened' | 'deleted'; openedAt: number | null; createdAt: number; updatedAt: number;
  locked?: boolean; isMine?: boolean;
}
export interface LongDistanceState {
  enabled: boolean; reunionDate: string | null;
  myTimeZone: string; partnerTimeZone: string | null; myLocalTime: string | null; partnerLocalTime: string | null;
  myAvailability: { share: boolean; slots: string[] }; partnerAvailability: { share: boolean; slots: string[] } | null;
  reunionDays: number | null; updatedAt?: number;
}
export interface TogetherStep { key: string; title: string; prompt: string; placeholder?: string }
export interface TogetherSession {
  id: string; kind: string; title: string; status: 'invited' | 'active' | 'completed' | 'declined' | 'cancelled';
  steps: TogetherStep[]; currentStep: number; startedBy: string; partnerId: string; version: number;
  startedAt: number; acceptedAt: number | null; completedAt: number | null; endedAt: number | null;
}
export interface TogetherSessionDetails extends TogetherSession {
  isInviter: boolean; isMyTurn?: boolean;
  responses?: { step: number; userId: string; response: string; createdAt: number }[];
}
export interface DateIdea {
  id: string; category: string; title: string; description: string; durationMinutes: number; costCategory: 'free' | 'low' | 'moderate';
  preparation: string; setting: 'indoor' | 'outdoor' | 'either'; longDistance: boolean; illustrationKey: string | null;
}
export interface CoupleDateIdea {
  id: string; ideaId: string; status: 'saved' | 'suggested' | 'accepted' | 'declined' | 'planned' | 'completed';
  suggestedBy: string | null; note: string | null; plannedFor: string | null; updatedAt: number;
}
export interface DateIdeasResponse {
  categories: { key: string; title: string }[];
  ideas: DateIdea[];
  mine: CoupleDateIdea[];
}
export interface InboxItem {
  id: string; type: 'love_note' | 'future_letter' | 'interaction' | 'appreciation' | 'postcard' | 'voice_letter' | 'open_when' | 'drawing' | 'gift';
  sourceId: string; title: string; preview: string | null; actorId: string | null; actorName?: string | null;
  createdAt: number; opened: boolean; saved: boolean; archived: boolean; route: string; meta?: Record<string, string | number | boolean | null>;
}
export interface RecapCandidate {
  id: string; type: string; title: string; subtitle: string | null; createdAt: number; sourceId: string | null;
  sensitive?: boolean;
}
export interface ConnectionRecap {
  id: string; month: string; title: string; note: string | null; items: { type: string; id: string; title: string; subtitle?: string | null }[];
  createdAt: number; updatedAt: number;
}
