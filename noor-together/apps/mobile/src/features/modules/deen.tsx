/** Our Deen screen registry. Keys mirror src/features/manifest.ts `deen`. */
import { OurDeenDashboard, ReadingRoomScreen } from '../deen/dashboard';
import {
  AudioLibraryScreen,
} from '../deen/learning';
import {
  AudioScreen, ListenScreen, QuranGoalScreen, QuranGoalsScreen, QuranHomeScreen, QuranSearchScreen, ReflectScreen, ReflectionScreen, ReflectionsScreen, SurahScreen,
} from '../deen/quran';
import { DhikrScreen, DuaComposeScreen, DuaDetailScreen, DuaJournalScreen, DuasCatalogScreen, SpouseDuasScreen } from '../deen/duas';
import { PrayerJournalScreen, PrayerSettingsScreen, QiblaScreen, SalahScreen } from '../deen/salah';
import { EidScreen, FastingScreen, LastTenScreen, MealsScreen, RamadanCalendarScreen, RamadanScreen } from '../deen/ramadan';
import { RamadanJourneyDayScreen, RamadanJourneyScreen } from '../deen/ramadan-journey';
import { RamadanHomeScreen } from '../deen/ramadan-home';
import { ImmersionScreen } from '../deen/immersion';
import { DuaLetterComposeScreen, DuaLetterOpenScreen, DuaLettersScreen } from '../deen/dua-letters';
import { DuaGardenScreen } from '../deen/dua-garden';
import { DiscoveryCardScreen, DiscoveryScreen } from '../deen/discovery';
import { SpiritualJourneyEntryScreen, SpiritualJourneyScreen } from '../deen/spiritual-journey';
import { SharedReadingScreen } from '../deen/shared-reading';
import { RamadanSessionsScreen } from '../deen/ramadan-sessions';
import { ReflectionCardsScreen } from '../deen/reflection-cards';
import { RamadanKitchenScreen } from '../deen/kitchen';
import { PilgrimageTravelScreen } from '../deen/pilgrimage-travel';
import {
  ActivitiesScreen, CharityScreen, DeenCalendarScreen, LearningScreen, LessonScreen, PilgrimageScreen, SavingsScreen, ZakatScreen,
} from '../deen/learning';
import { DeenNotificationsScreen, DeenSettingsScreen, OfflineScreen, RemindersScreen, SharingScreen } from '../deen/settings';

export const deen = {
  overview: OurDeenDashboard,
  'reading-room': ReadingRoomScreen,
  quran: QuranHomeScreen,
  surah: SurahScreen,
  search: QuranSearchScreen,
  goals: QuranGoalsScreen,
  goal: QuranGoalScreen,
  listen: ListenScreen,
  reflections: ReflectionsScreen,
  reflection: ReflectionScreen,
  reflect: ReflectScreen,
  audio: AudioLibraryScreen,
  recitations: AudioScreen,
  salah: SalahScreen,
  'prayer-journal': PrayerJournalScreen,
  'prayer-settings': PrayerSettingsScreen,
  qibla: QiblaScreen,
  duas: DuasCatalogScreen,
  dua: DuaDetailScreen,
  spouse: SpouseDuasScreen,
  'dua-journal': DuaJournalScreen,
  'dua-compose': DuaComposeScreen,
  dhikr: DhikrScreen,
  ramadan: RamadanScreen,
  'ramadan-journey': RamadanJourneyScreen,
  'ramadan-journey-day': RamadanJourneyDayScreen,
  'ramadan-home': RamadanHomeScreen,
  'ramadan-sessions': RamadanSessionsScreen,
  immersion: ImmersionScreen,
  'dua-letters': DuaLettersScreen,
  'dua-letter': DuaLetterComposeScreen,
  'dua-letter-open': DuaLetterOpenScreen,
  'dua-garden': DuaGardenScreen,
  discovery: DiscoveryScreen,
  'discovery-card': DiscoveryCardScreen,
  'spiritual-journey': SpiritualJourneyScreen,
  'spiritual-journey-entry': SpiritualJourneyEntryScreen,
  'shared-reading': SharedReadingScreen,
  'reflection-cards': ReflectionCardsScreen,
  kitchen: RamadanKitchenScreen,
  'pilgrimage-travel': PilgrimageTravelScreen,
  'ramadan-calendar': RamadanCalendarScreen,
  fasting: FastingScreen,
  meals: MealsScreen,
  'last-ten': LastTenScreen,
  eid: EidScreen,
  calendar: DeenCalendarScreen,
  learning: LearningScreen,
  lesson: LessonScreen,
  activities: ActivitiesScreen,
  pilgrimage: PilgrimageScreen,
  savings: SavingsScreen,
  charity: CharityScreen,
  zakat: ZakatScreen,
  sharing: SharingScreen,
  reminders: RemindersScreen,
  notifications: DeenNotificationsScreen,
  settings: DeenSettingsScreen,
  offline: OfflineScreen,
};
