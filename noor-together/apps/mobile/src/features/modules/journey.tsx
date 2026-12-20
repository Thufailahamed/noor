/** Our Deen, Our Memories and Our Life. */
import { LifeDashboardScreen } from '../life/dashboard';
import { LifeCalendarIntegrationsScreen, LifeCalendarScreen } from '../life/calendar';
import { LifeHouseholdScreen, LifeInventoryScreen, LifeMaintenanceScreen, LifeRoutinesScreen, LifeTasksScreen } from '../life/tasks';
import { LifePantryScreen, LifeShoppingModeScreen, LifeShoppingScreen } from '../life/shopping';
import { LifeCookingScreen, LifeMealsScreen, LifeRecipesScreen } from '../life/meals';
import { LifeBudgetsScreen, LifeFinancesScreen, LifeObligationsScreen, LifeRecurringScreen, LifeReportsScreen, LifeSavingsScreen } from '../life/finances';
import { LifeDatesScreen, LifeDreamsScreen, LifeGoalsScreen, LifeRoadmapScreen } from '../life/future';
import { LifeTravelScreen, LifeTripScreen } from '../life/travel';
import {
  LifeAnnualPlanningScreen, LifeAutomationScreen, LifeAutopilotScreen, LifeCommandCenterScreen, LifeEveningReviewScreen, LifeFindTimeScreen,
  LifeInboxScreen, LifeMorningBriefingScreen, LifePlannerScreen, LifePlanTogetherScreen, LifeQuickCaptureScreen, LifeRecommendationsScreen,
  LifeRoomV2Screen, LifeSearchScreen, LifeTemplatesScreen, LifeWeeklyReviewScreen,
} from '../life/intelligent';
import {
  LifeCalculatorsScreen, LifeFinancialDashboardScreen, LifeForecastScreen, LifeFutureSimulatorScreen, LifeGroceryAssistantScreen,
  LifeLeftoversScreen, LifeMealRecommendationsScreen, LifeSavingsVisualScreen,
} from '../life/intelligent-finance';
import {
  LifeCelebrationDetailScreen, LifeCelebrationsScreen, LifeEmergencyScreen, LifeFamilyOrganizerScreen, LifeGiftsScreen, LifeMovingHomeScreen,
  LifeProjectDetailScreen, LifeProjectsScreen, LifeRenovationScreen,
} from '../life/intelligent-projects';
import { LifeDecisionsScreen, LifeDocumentsScreen, LifeFamilyScreen, LifePlanningRoomScreen, LifeRemindersScreen, LifeReviewScreen } from '../life/collab';
import { MemoriesDashboardScreen } from '../memories/dashboard';
import { MemoryComposeScreen, MemoryDetailScreen } from '../memories/compose';
import { GalleryScreen } from '../memories/gallery';
import { AlbumDetailScreen, MemoriesAlbumsScreen } from '../memories/albums';
import { CoverDesignerScreen, ScrapbookViewScreen, ScrapbooksScreen } from '../memories/scrapbook';
import { ScrapbookEditorScreen, ScrapbookTemplatesScreen } from '../memories/scrapbook-editor';
import { FirstsScreen, StoryScreen, WeddingBookScreen } from '../memories/story';
import { MemoryCalendarScreen, MemoryMapScreen, MemorySearchScreen, MemoryStorageScreen, MemoriesPrivacyScreen, OnThisDayScreen, TravelDetailScreen, TravelScreen, VoiceMemoriesScreen } from '../memories/experiences';
import { AnniversaryPresentationScreen, AnniversaryScreen, CapsuleDetailScreen, CapsulesScreen, FilmDetailScreen, FilmsScreen, KeepsakesScreen, MemoryExportsScreen, MemoryFramesScreen, MemoryGardenScreen, MemoriesRecapScreen } from '../memories/celebrations';
import { CreativeStudioDashboardScreen } from '../creative/dashboard';
import { CreativeEditorScreen } from '../creative/editor';
import { CollageStudioScreen } from '../creative/collage-studio';
import { PrintStudioScreen } from '../creative/print';
import { FilmStudioScreen } from '../creative/film';
import { MemoryBookScreen } from '../creative/book';
import { InvitationsScreen, LoveCardsScreen } from '../creative/cards';
import { DigitalGiftsScreen } from '../creative/gifts';
import { MemoryGlobeScreen, MemoryRoomScreen, VirtualCinemaScreen } from '../creative/experiences';
import { sample } from '@noor-together/content/fixtures';
import { formatDate, t } from '@noor-together/localization';
import { dateInZone, daysBetween, nextAnniversary } from '@noor-together/shared-utils';
import { radius, space } from '@noor-together/design-tokens';
import { Appear, Panorama, Button, Calendar, DateField, EmptyState, GeometricBand, Grid, ListRow, MemoryCard, GoalCard, Segmented, Stack, Surface, Text, useTheme } from '@noor-together/ui';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useState } from 'react';
import { useMe } from '../../lib/hooks';
import { DraftForm, Empty, Links, Sample } from '../blocks';

const E = (id: string, icon: string, fields?: string[]) => function PlannedScreen() {
  return <><Empty id={id} icon={icon} />{fields ? <DraftForm fields={fields} /> : null}</>;
};

/** Calm header: geometric pattern only, no generated Arabic or religious text. */
function DeenHeader() {
  const { colors } = useTheme();
  return (
    <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.feature.deen, paddingBottom: space.xxl, gap: space.xs }}>
      <View style={{ position: 'absolute', start: 0, end: 0, bottom: 0, opacity: 0.35 }} pointerEvents="none"><GeometricBand height={44} color={colors.success} /></View>
      <Panorama name="deen" rounded={false} />
      <Text style={{ paddingHorizontal: space.md, paddingTop: space.xs }}>{t('deen.headerBody')}</Text>
    </View>
  );
}

export const deen = {
  overview: () => <Stack><DeenHeader /><Links module="deen" items={[['quran', 'book-outline'], ['duas', 'sparkles-outline'], ['shared-dua', 'heart-outline'], ['lessons', 'school-outline'], ['ramadan', 'moon-outline'], ['eid', 'gift-outline'], ['activities', 'leaf-outline'], ['pilgrimage', 'airplane-outline']]} /></Stack>,
  quran: function Quran() {
    const [kind, setKind] = useState<'reading' | 'listening'>('reading');
    return (
      <>
        <Segmented value={kind} onChange={setKind} label={t('deen.quranMode')} options={[{ value: 'reading', label: t('deen.reading'), icon: 'book-outline' }, { value: 'listening', label: t('deen.listening'), icon: 'headset-outline' }]} />
        <Empty id="deen.quran" icon={kind === 'reading' ? 'book-outline' : 'headset-outline'} />
        <DraftForm fields={['title']} />
      </>
    );
  },
  duas: E('deen.duas', 'shield-checkmark-outline'),
  'shared-dua': E('deen.shared-dua', 'heart-outline', ['message']),
  lessons: () => <><Empty id="deen.lessons" icon="school-outline" /><Button label={t('screens.deen.lesson.title')} variant="secondary" onPress={() => router.push('/deen/lesson')} /></>,
  lesson: E('deen.lesson', 'document-text-outline'),
  ramadan: E('deen.ramadan', 'moon-outline', ['note']),
  eid: E('deen.eid', 'gift-outline', ['note']),
  activities: E('deen.activities', 'leaf-outline'),
  pilgrimage: E('deen.pilgrimage', 'airplane-outline', ['title', 'amount']),
};

export const memories = {
  overview: MemoriesDashboardScreen,
  create: MemoryComposeScreen,
  memory: MemoryDetailScreen,
  gallery: GalleryScreen,
  albums: MemoriesAlbumsScreen,
  album: AlbumDetailScreen,
  scrapbooks: ScrapbooksScreen,
  scrapbook: ScrapbookViewScreen,
  'scrapbook-editor': ScrapbookEditorScreen,
  'scrapbook-templates': ScrapbookTemplatesScreen,
  'cover-designer': CoverDesignerScreen,
  story: StoryScreen,
  timeline: StoryScreen,
  firsts: FirstsScreen,
  'wedding-book': WeddingBookScreen,
  calendar: MemoryCalendarScreen,
  dates: MemoryCalendarScreen,
  'on-this-day': OnThisDayScreen,
  map: MemoryMapScreen,
  travel: TravelScreen,
  'travel-detail': TravelDetailScreen,
  voice: VoiceMemoriesScreen,
  capsules: CapsulesScreen,
  capsule: CapsuleDetailScreen,
  letters: CapsulesScreen,
  anniversary: AnniversaryScreen,
  'anniversary-presentation': AnniversaryPresentationScreen,
  films: FilmsScreen,
  film: FilmDetailScreen,
  recap: MemoriesRecapScreen,
  keepsakes: KeepsakesScreen,
  exports: MemoryExportsScreen,
  storage: MemoryStorageScreen,
  search: MemorySearchScreen,
  frames: MemoryFramesScreen,
  garden: MemoryGardenScreen,
  privacy: MemoriesPrivacyScreen,
  creative: CreativeStudioDashboardScreen,
  'creative-editor': CreativeEditorScreen,
  'collage-studio': CollageStudioScreen,
  'memory-book': MemoryBookScreen,
  'print-studio': PrintStudioScreen,
  'film-studio': FilmStudioScreen,
  'love-cards': LoveCardsScreen,
  invitations: InvitationsScreen,
  'digital-gifts': DigitalGiftsScreen,
  'memory-room': MemoryRoomScreen,
  'virtual-cinema': VirtualCinemaScreen,
  'memory-globe': MemoryGlobeScreen,
};

function CalendarScreen() {
  const [day, setDay] = useState<string | null>(null);
  return (
    <Stack>
      <Surface><Calendar selected={day} onSelect={setDay} marked={__DEV__ ? sample.events.map((e) => e.date) : []} /></Surface>
      <Sample>{sample.events.map((e) => <ListRow key={e.date} icon="calendar-outline" title={e.title} subtitle={formatDate(e.date)} onPress={() => router.push('/future/event')} />)}</Sample>
      <Empty id="future.calendar" icon="calendar-outline" />
    </Stack>
  );
}

export const future = {
  overview: LifeDashboardScreen,
  goals: LifeGoalsScreen,
  'new-goal': LifeGoalsScreen,
  goal: LifeGoalsScreen,
  checklist: LifeGoalsScreen,
  calendar: LifeCalendarScreen,
  event: LifeCalendarScreen,
  'calendar-integrations': LifeCalendarIntegrationsScreen,
  tasks: LifeTasksScreen,
  household: LifeHouseholdScreen,
  routines: LifeRoutinesScreen,
  inventory: LifeInventoryScreen,
  maintenance: LifeMaintenanceScreen,
  shopping: LifeShoppingScreen,
  'shopping-mode': LifeShoppingModeScreen,
  pantry: LifePantryScreen,
  meals: LifeMealsScreen,
  recipes: LifeRecipesScreen,
  cooking: LifeCookingScreen,
  finances: LifeFinancesScreen,
  budgets: LifeBudgetsScreen,
  recurring: LifeRecurringScreen,
  savings: LifeSavingsScreen,
  'financial-reports': LifeReportsScreen,
  obligations: LifeObligationsScreen,
  dreams: LifeDreamsScreen,
  roadmap: LifeRoadmapScreen,
  dates: LifeDatesScreen,
  travel: LifeTravelScreen,
  trip: LifeTripScreen,
  documents: LifeDocumentsScreen,
  family: LifeFamilyScreen,
  decisions: LifeDecisionsScreen,
  review: LifeReviewScreen,
  reminders: LifeRemindersScreen,
  'planning-room': LifePlanningRoomScreen,
  planner: LifePlannerScreen,
  'find-time': LifeFindTimeScreen,
  'morning-briefing': LifeMorningBriefingScreen,
  'evening-review': LifeEveningReviewScreen,
  'quick-capture': LifeQuickCaptureScreen,
  automation: LifeAutomationScreen,
  autopilot: LifeAutopilotScreen,
  'grocery-assistant': LifeGroceryAssistantScreen,
  'meal-recommendations': LifeMealRecommendationsScreen,
  leftovers: LifeLeftoversScreen,
  'financial-dashboard': LifeFinancialDashboardScreen,
  forecast: LifeForecastScreen,
  'future-simulator': LifeFutureSimulatorScreen,
  calculators: LifeCalculatorsScreen,
  'savings-visual': LifeSavingsVisualScreen,
  projects: LifeProjectsScreen,
  project: LifeProjectDetailScreen,
  'moving-home': LifeMovingHomeScreen,
  renovation: LifeRenovationScreen,
  celebrations: LifeCelebrationsScreen,
  celebration: LifeCelebrationDetailScreen,
  gifts: LifeGiftsScreen,
  emergency: LifeEmergencyScreen,
  'family-organizer': LifeFamilyOrganizerScreen,
  templates: LifeTemplatesScreen,
  inbox: LifeInboxScreen,
  search: LifeSearchScreen,
  recommendations: LifeRecommendationsScreen,
  'weekly-review': LifeWeeklyReviewScreen,
  'annual-planning': LifeAnnualPlanningScreen,
  'plan-together': LifePlanTogetherScreen,
  'command-center': LifeCommandCenterScreen,
  'room-v2': LifeRoomV2Screen,
};
