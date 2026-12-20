import { ChatScreen, GalleryScreen } from '../connect/messages';
import { CheckinScreen, MoodHistoryScreen, MoodSelectScreen, PartnerMoodScreen, ReflectionsScreen } from '../connect/moods';
import {
  AppreciationComposerScreen, AppreciationHistoryScreen, FutureLetterComposerScreen, HugScreen, LetterCollectionScreen, LetterPreviewScreen,
  NoteComposerScreen, ReceivedLetterScreen, ScheduledLettersScreen, SendLoveScreen, StationeryScreen, TimeCapsulesScreen,
} from '../connect/letters';
import { NotificationSettingsScreen, PrivacySettingsScreen, TimelineScreen } from '../connect/history';
import { JourneyActivityScreen, JourneyCatalogScreen, JourneyDetailsScreen, JourneyProgressScreen } from '../connect/journeys';
import { PreferenceDiscoveryScreen, PreferencesHomeScreen, SharedPreferencesScreen } from '../connect/preferences';
import {
  ExtraQuestionScreen, QuestionAnswerScreen, QuestionCategoryScreen, QuestionConversationScreen, QuestionFlow, QuestionHistoryScreen,
  QuestionLibraryScreen, QuestionPackScreen, QuestionRevealScreen, QuestionWaitingScreen, SavedQuestionsScreen,
} from '../connect/questions';
import { RitualSettingsScreen, RitualsScreen } from '../connect/rituals';
import { DateIdeasScreen, InboxScreen, LongDistanceScreen, PersonalizeScreen, RecapScreen, RitualEditorScreen, TogetherTimeScreen } from '../connect/activity-screens';
import { DrawingScreen, OpenWhenComposeScreen, OpenWhenScreen, PostcardCollectionScreen, PostcardScreen, PostcardStudioScreen, VoiceLetterScreen, VoiceLetterStudioScreen } from '../connect/studio-screens';

/** Every live Connect screen. Keys mirror src/features/manifest.ts `connect`. */
export const connect = {
  question: () => <QuestionFlow />,
  answer: QuestionAnswerScreen,
  waiting: QuestionWaitingScreen,
  reveal: QuestionRevealScreen,
  conversation: QuestionConversationScreen,
  extra: ExtraQuestionScreen,
  history: QuestionHistoryScreen,
  saved: SavedQuestionsScreen,
  categories: QuestionLibraryScreen,
  library: QuestionLibraryScreen,
  discover: QuestionLibraryScreen,
  category: QuestionCategoryScreen,
  pack: QuestionPackScreen,
  checkin: CheckinScreen,
  'mood-select': MoodSelectScreen,
  'partner-mood': PartnerMoodScreen,
  'mood-history': MoodHistoryScreen,
  reflections: ReflectionsScreen,
  'send-love': SendLoveScreen,
  hug: HugScreen,
  'note-composer': NoteComposerScreen,
  stationery: StationeryScreen,
  'letter-preview': LetterPreviewScreen,
  'received-letter': ReceivedLetterScreen,
  letters: LetterCollectionScreen,
  notes: LetterCollectionScreen,
  appreciation: AppreciationComposerScreen,
  appreciations: AppreciationHistoryScreen,
  'future-letter': FutureLetterComposerScreen,
  'scheduled-letters': ScheduledLettersScreen,
  'time-capsules': TimeCapsulesScreen,
  secret: TimeCapsulesScreen,
  gestures: SendLoveScreen,
  rituals: RitualsScreen,
  'ritual-settings': RitualSettingsScreen,
  journeys: JourneyCatalogScreen,
  journey: JourneyDetailsScreen,
  'journey-activity': JourneyActivityScreen,
  'journey-progress': JourneyProgressScreen,
  exercises: JourneyCatalogScreen,
  'relationship-preferences': PreferencesHomeScreen,
  'preference-discovery': PreferenceDiscoveryScreen,
  'shared-preferences': SharedPreferencesScreen,
  chat: ChatScreen,
  gallery: GalleryScreen,
  timeline: TimelineScreen,
  'notification-settings': NotificationSettingsScreen,
  privacy: PrivacySettingsScreen,
  personalize: PersonalizeScreen,
  drawing: DrawingScreen,
  'voice-letter': VoiceLetterScreen,
  'voice-letter-studio': VoiceLetterStudioScreen,
  postcard: PostcardScreen,
  'postcard-studio': PostcardStudioScreen,
  postcards: PostcardCollectionScreen,
  'open-when': OpenWhenScreen,
  'open-when-compose': OpenWhenComposeScreen,
  'long-distance': LongDistanceScreen,
  together: TogetherTimeScreen,
  'date-ideas': DateIdeasScreen,
  inbox: InboxScreen,
  recap: RecapScreen,
  'ritual-editor': RitualEditorScreen,
};
