import {AlbumPage,JournalPage} from '../../scene/WorldBook'
/** Widgets, learning, AI, rewards, notifications and store. */
import {
  AcademyCatalogScreen, AcademyCertificatesScreen, AcademyCourseScreen, AcademyDailyScreen, AcademyDashboardScreen,
  AcademyJournalScreen, AcademyLessonScreen, AcademyLibraryScreen, AcademyMyLearningScreen, AcademyPathsScreen,
  AcademyPathScreen, AcademyPreferencesScreen, AcademyProgramScreen, AcademyProgramsScreen, AcademySafetyScreen,
  AcademySavedScreen, AcademyScenarioScreen, AcademyScenariosScreen, AcademySearchScreen, AcademySharedScreen,
  AcademyWorksheetsScreen,
} from '../academy/screens';
import { AcademyOnboardingScreen } from '../academy/onboarding';
import { WorkshopScreen, WorkshopsScreen } from '../academy/workshop-screens';
import { LabsScreen, SimulationPlayerScreen, SkillScreen, SkillsScreen, StoriesScreen, SimulationsScreen, StoryPlayerScreen } from '../academy/immersive-screens';
import { formatDate, formatMoney, t } from '@noor-together/localization';
import { categories } from './settings';
import { space } from '@noor-together/design-tokens';
import { Panorama, Button, ComingSoon, ErrorState, Grid, Illustration, IllustrationFrame, ItemCard, ListGroup, ListRow, Loading, Pill, ProgressBar, RewardChip, Row, Stack, SubscriptionCard, Surface, Text, TextField, Toggle, useToast, useTheme, Icon } from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { enablePush } from '../../lib/push';
import { safeRoute } from '../../lib/routes';
import { DraftForm, Empty, Links } from '../blocks';

const E = (id: string, icon: string) => function PlannedScreen() {
  return <Empty id={id} icon={icon} />;
};

export const learn = {
  dashboard: AcademyDashboardScreen,
  paths: AcademyPathsScreen,
  path: AcademyPathScreen,
  catalog: AcademyCatalogScreen,
  course: AcademyCourseScreen,
  lesson: AcademyLessonScreen,
  scenarios: AcademyScenariosScreen,
  scenario: AcademyScenarioScreen,
  programs: AcademyProgramsScreen,
  program: AcademyProgramScreen,
  daily: AcademyDailyScreen,
  library: AcademyLibraryScreen,
  search: AcademySearchScreen,
  journal: AcademyJournalScreen,
  worksheets: AcademyWorksheetsScreen,
  shared: AcademySharedScreen,
  'my-learning': AcademyMyLearningScreen,
  certificates: AcademyCertificatesScreen,
  preferences: AcademyPreferencesScreen,
  progress: AcademyMyLearningScreen,
  saved: AcademySavedScreen,
  'safety-resources': AcademySafetyScreen,
  stories: StoriesScreen,
  story: StoryPlayerScreen,
  simulations: SimulationsScreen,
  simulation: SimulationPlayerScreen,
  skills: SkillsScreen,
  skill: SkillScreen,
  labs: LabsScreen,
  onboarding: AcademyOnboardingScreen,
  workshops: WorkshopsScreen,
  workshop: WorkshopScreen,
};

const Never = () => <Surface tone="primarySoft"><Text>{t('ai.never')}</Text></Surface>;
function Consent() {
  const [granted, setGranted] = useState(false);
  const save = useAction((v: boolean) => api.consent('ai', v));
  return <><Never /><Toggle label={t('ai.consentToggle')} value={granted} onChange={(v) => { setGranted(v); save.mutate(v); }} /></>;
}
export const ai = {
  intro: () => <><Never /><Text muted>{t('ai.ideas')}</Text><Links module="ai" items={[['chat', 'chatbubble-ellipses-outline'], ['actions', 'bulb-outline'], ['history', 'time-outline'], ['privacy', 'shield-outline'], ['consent', 'checkmark-circle-outline'], ['usage', 'speedometer-outline']]} /></>,
  chat: () => <><Empty id="ai.chat" icon="chatbubble-ellipses-outline" /><TextField label={t('fields.message')} editable={false} /><Button label={t('connect.send')} disabled /></>,
  actions: () => <><ListRow icon="bulb-outline" title={t('ai.ideas')} /><ComingSoon /></>,
  history: E('ai.history', 'time-outline'),
  privacy: () => <Never />,
  consent: Consent,
  usage: () => <><ProgressBar value={0} label={t('screens.ai.usage.title')} /><Empty id="ai.usage" icon="speedometer-outline" /></>,
};

function useRewards() {
  return useQuery({ queryKey: ['rewards'], queryFn: api.rewards });
}
function Balance({ history }: { history?: boolean }) {
  const rewards = useRewards();
  if (rewards.isLoading) return <Loading />;
  if (!rewards.data) return <ErrorState message={errorText(rewards.error)} onRetry={() => void rewards.refetch()} />;
  const { coins, xp, transactions } = rewards.data;
  return (
    <Stack>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <RewardChip icon="ellipse-outline" amount={coins} label={t('rewards.coins')} />
        <RewardChip icon="sparkles-outline" amount={xp} label={t('rewards.xp')} />
      </View>
      <Text variant="small" muted>{t('rewards.note')}</Text>
      {history ? (transactions.length ? transactions.map((x) => <ListRow key={x.id} icon="add-circle-outline" tone="rewardSoft" title={x.reason==='daily_question_revealed'?t('rewards.daily_question_revealed'):x.reason} subtitle={`${x.amount>0?'+':''}${x.amount} ${x.currency} · ${formatDate(x.createdAt)}`} />) : <Empty id="rewards.history" icon="receipt-outline" />) : null}
    </Stack>
  );
}
export const rewards = {
  dashboard: () => <><Balance /><Links module="rewards" items={[['achievements', 'ribbon-outline'], ['inventory', 'cube-outline'], ['history', 'receipt-outline'], ['currency', 'ellipse-outline'], ['collections', 'albums-outline']]} /></>,
  achievements: JournalPage,
  inventory: AlbumPage,
  history: () => <Balance history />,
  currency: () => <Balance />,
  collections: AlbumPage,
};

function Center() {
  const list = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  const read = useAction(api.notifications.read, { invalidate: [['notifications']] });
  const readAll = useAction(api.notifications.readAll, { invalidate: [['notifications']] });
  if (list.isLoading) return <Loading />;
  if (!list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <Stack>
      <Links module="notifications" items={[['preferences', 'options-outline'], ['quiet', 'moon-outline'], ['devices', 'phone-portrait-outline'], ['activity', 'pulse-outline']]} />
      {list.data.items.length ? <Button label={t('notify.readAll')} variant="tertiary" onPress={() => readAll.mutate(undefined)} /> : <Empty id="notifications.center" icon="notifications-outline" />}
      {list.data.items.map((n) => (
        <ListRow key={n.id} icon={n.readAt ? 'mail-open-outline' : 'mail-unread-outline'} tone={n.readAt ? 'primarySoft' : 'accentSoft'}
          title={t(`notificationCategories.${n.category}`)} subtitle={formatDate(n.createdAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
          onPress={() => { read.mutate(n.id); const route = safeRoute(n.route); if (route) router.push(route); }} />
      ))}
    </Stack>
  );
}
function Devices() {
  const toast = useToast();
  const register = useAction(enablePush, { onDone: (r) => toast({ message: t(r === 'registered' ? 'notify.registered' : r === 'denied' ? 'onboarding.notifications.denied' : 'notify.failed') }) });
  return <Button label={t('notify.register')} loading={register.isPending} onPress={() => register.mutate(undefined)} />;
}
export const notifications = {
  center: Center,
  activity: E('notifications.activity', 'pulse-outline'),
  preferences: categories.Preferences,
  quiet: categories.Quiet,
  devices: Devices,
};

/**
 * Honest paywall: real prices from the server, billing period on every plan, nothing preselected, no timers or
 * invented discounts, and a purchase button that says plainly that store billing is not switched on yet.
 */
function Plans({ compare }: { compare?: boolean }) {
  const plans = useQuery({ queryKey: ['plans'], queryFn: api.plans });
  const [chosen, setChosen] = useState<string | null>(null);
  const { colors } = useTheme();
  if (plans.isLoading) return <Loading layout="cards" />;
  if (!plans.data) return <ErrorState message={errorText(plans.error)} onRetry={() => void plans.refetch()} />;
  return (
    <Stack gap={space.md}>
      {!compare ? <Panorama name="premium" /> : null}
      {!compare ? <Text variant="display" color={colors.premium} center>{t('store.headline')}</Text> : null}
      <Stack gap={space.xs}>
        {t('store.plusList').split(', ').map((line) => (
          <Row key={line} gap={space.xs} align="flex-start"><Icon name="checkmark-circle" size={18} color={colors.success} /><Text variant="small" style={{ flex: 1 }}>{line}</Text></Row>
        ))}
      </Stack>
      {compare ? <SubscriptionCard title={t('common.free')} price={formatMoney(0)} detail={t('store.freeList')} /> : null}
      <Stack gap={space.sm} accessibilityRole="radiogroup">
        {plans.data.items.map((p) => (
          <SubscriptionCard key={p.id} title={t('profile.plus')} price={t(`store.${p.period}`, { price: formatMoney(p.priceUsd) })}
            detail={t(`store.billing.${p.period}`)} selected={chosen === p.id} onPress={() => setChosen(p.id)} />
        ))}
      </Stack>
      <Button label={t('store.notEnabled')} disabled accessibilityHint={t('store.notEnabledBody')} />
      <Text variant="caption" muted center>{t('store.notEnabledBody')}</Text>
      <ListGroup>
        <ListRow icon="refresh-outline" title={t('screens.store.restore.title')} onPress={() => router.push('/store/restore')} />
        <ListRow icon="card-outline" title={t('screens.store.manage.title')} onPress={() => router.push('/store/manage')} />
        <ListRow icon="document-text-outline" title={t('store.terms')} subtitle={t('store.both')} />
      </ListGroup>
    </Stack>
  );
}
function Manage() {
  const me = useMe().data;
  const active = !!me?.entitlements.length;
  return (
    <Stack>
      <Surface tone={active ? 'successSoft' : 'surface'} style={{ gap: space.xs }}>
        <Text variant="heading">{t(active ? 'store.active' : 'store.inactive')}</Text>
        <Text variant="small" muted>{t('store.manageNote')}</Text>
      </Surface>
      <Text variant="small" muted>{t('store.both')}</Text>
    </Stack>
  );
}
export const store = {
  premium: () => <Plans />,
  paywall: () => <Plans />,
  compare: () => <Plans compare />,
  shop: () => <><Grid>{[<ItemCard key="f" icon="bed-outline" title={t('screens.home.catalog.title')} locked />, <ItemCard key="m" icon="book-outline" title={t('screens.memories.recap.title')} locked />]}</Grid><Empty id="store.shop" icon="bag-outline" /><Links module="store" items={[['compare', 'git-compare-outline'], ['purchases', 'receipt-outline']]} /></>,
  product: E('store.product', 'pricetag-outline'),
  purchases: E('store.purchases', 'receipt-outline'),
  manage: Manage,
  restore: () => <><Empty id="store.restore" icon="refresh-outline" /><Button label={t('screens.store.restore.title')} disabled accessibilityHint={t('store.notEnabledBody')} /></>,
};
