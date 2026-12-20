import { elevation, radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import {
  Appear, AppreciationArt, Avatar, Button, CategoryCover, CoupleAvatars, EmptyState, ErrorState, GentleFloat, Grid, Icon, IconButton,
  InteractionArt, JourneyCover, KenBurns, ListGroup, ListRow, Loading, MoodArt, Pill, PostcardArt, PressableScale, ProgressBar, Row, Screen,
  Section, SparkleField, Stack, StationeryArt, Text, VoiceCoverArt, scenes, useTheme,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { api, errorText } from '../../src/lib/api';
import { useMe, useOffline } from '../../src/lib/hooks';
import { useSession } from '../../src/lib/state';

const quickMoods = ['happy', 'peaceful', 'grateful', 'tired', 'missing', 'stressed'] as const;
const greetingKey = (hour: number) => (hour < 5 || hour >= 17 ? 'connection.greetingEvening' : hour < 12 ? 'connection.greetingMorning' : 'connection.greetingAfternoon');
const suggestionCategory: Record<string, string> = { question: 'love', waiting: 'emotional', reveal: 'love', journey: 'growth', letter: 'love' };
const modeKey: Record<string, string> = { quick: 'connection.modeQuick', meaningful: 'connection.modeMeaningful', deep: 'connection.modeDeep', playful: 'connection.modePlayful', long_distance: 'connection.modeLongDistance', faith: 'connection.modeFaith' };
const activityKey = (a?: string) => ({
  multiple_choice: 'Quick choice', playful_preference: 'This or that', shared_reflection: 'Shared reflection', memory_prompt: 'Memory prompt',
  appreciation_prompt: 'Appreciation prompt', creative_challenge: 'Creative challenge', photo_prompt: 'Photo prompt', voice_reflection: 'Voice reflection',
  future_planning: 'Future planning', acts_of_kindness: 'Act of kindness', conversation_starter: 'Conversation starter',
}[a ?? ''] ?? '');

function anniversaryInfo(weddingDate: string | null): { days: number; today: boolean } | null {
  if (!weddingDate) return null;
  const now = new Date();
  const md = weddingDate.slice(5);
  const candidate = `${now.getFullYear()}-${md}`;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  let target = candidate;
  if (candidate < today) target = `${now.getFullYear() + 1}-${md}`;
  const days = Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return { days, today: days === 0 };
}

function inboxArt(item: { type: string; meta?: Record<string, string | number | boolean | null> }, size = 88) {
  switch (item.type) {
    case 'postcard': return <PostcardArt templateKey={String(item.meta?.templateKey ?? 'thinking-sun')} width={size + 16} height={size} />;
    case 'voice_letter': return <VoiceCoverArt coverKey={String(item.meta?.coverKey ?? 'voice-cover-1')} size={size} />;
    case 'interaction': return <InteractionArt interactionKey={String(item.meta?.interactionKey ?? 'heart')} size={size} />;
    case 'appreciation': return <AppreciationArt width={size + 16} height={size} />;
    case 'love_note': case 'open_when': return <StationeryArt stationeryKey="classic-romance" variant="envelope" width={size + 16} height={size} />;
    default: return <CategoryCover category="memories" width={size + 16} height={size} />;
  }
}

export default function Connect() {
  const { width, fontScale } = useWindowDimensions();
  const me = useMe();
  const presence = useSession((s) => s.presence);
  const offline = useOffline();
  const { colors, tap } = useTheme();
  const paired = me.data?.couple?.status === 'paired';
  const overview = useQuery({ queryKey: ['overview'], queryFn: api.connection.overview, enabled: Boolean(me.data?.couple) });
  const inbox = useQuery({ queryKey: ['inbox', 'connect'], queryFn: () => api.inbox.list({ limit: 6 }), enabled: Boolean(me.data?.couple) });
  const packs = useQuery({ queryKey: ['packs'], queryFn: api.questions.packs, enabled: Boolean(me.data?.couple), staleTime: 5 * 60_000 });
  useEffect(() => {
    if (me.data?.user.id) void api.request('POST', '/users/me/events', { name: 'connection_feature_opened' }).catch(() => undefined);
  }, [me.data?.user.id]);
  if (!me.data) return <Screen offline={offline}>{me.isError ? <ErrorState message={errorText(me.error)} onRetry={() => void me.refetch()} /> : <Loading layout="cards" />}</Screen>;
  const { couple, profile, preferences } = me.data;
  const myName = profile.displayName ?? '';
  const firstName = myName.split(' ')[0] ?? '';
  const partner = couple?.partner?.displayName ?? t('common.spouse');
  const o = overview.data;
  const q = o?.daily ?? null;
  const unreadItems = (inbox.data?.items ?? []).filter((i) => !i.opened && !i.archived);
  const anniversary = anniversaryInfo(couple?.weddingDate ?? null);
  const questionRoute = !q ? '/connect/library' : q.revealed ? '/connect/reveal' : q.mine ? '/connect/question' : '/connect/answer';
  const questionCta = !q ? t('screens.connect.library.title') : q.revealed ? t('connect.seeBoth') : q.mine ? t('connect.viewYours') : t('connect.write');

  return (
    <Screen contentStyle={{ gap: space.md, paddingTop: space.sm }} offline={offline} onRefresh={() => { void overview.refetch(); void inbox.refetch(); }}>
      {/* Personalized greeting */}
      <Appear><Row align="center" gap={space.sm}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Row gap={6}>
            <Icon name={greetingKey(new Date().getHours()).endsWith('Evening') ? 'moon' : 'sunny'} size={15} color={colors.primaryText} />
            <Text variant="small" weight="semibold" style={{ flexShrink: 1 }} color={colors.primaryText}>{t(greetingKey(new Date().getHours()))}{firstName ? `, ${firstName}` : ''}</Text>
          </Row>
          <Text variant="display" numberOfLines={1} adjustsFontSizeToFit>{t('tabs.connect')}</Text>
        </Stack>
        {couple ? <IconButton icon="options-outline" variant="filled" label={t('connection.personalizeAction')} onPress={() => router.push('/connect/personalize')} /> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={`${partner}, ${t(presence ? 'home.partnerHere' : 'home.partnerAway', { name: partner })}`} onPress={() => { tap(); router.navigate('/profile'); }} style={{ alignItems: 'center', gap: 5, maxWidth: '34%' }}>
          <CoupleAvatars me={myName || '?'} myRole={preferences.role} partner={partner} partnerRole={couple?.partner?.role} linked={paired} size={44} />
          {paired ? (
            <Row gap={5}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: presence ? colors.success : colors.textSubtle }} />
              <Text variant="caption" weight="semibold" muted numberOfLines={1} style={{ flexShrink: 1 }}>{t(presence ? 'home.partnerHere' : 'home.partnerAway', { name: partner })}</Text>
            </Row>
          ) : null}
        </Pressable>
      </Row></Appear>

      {anniversary && anniversary.days <= 30 ? <Row><Pill tone="accentSoft" icon="gift-outline" label={anniversary.today ? t('home.anniversaryToday') : t('home.anniversaryIn', { count: anniversary.days })} /></Row> : null}

      {!couple ? (
        <EmptyState art="pairing" title={t('connect.needSpouse')} body={t('connect.needSpouseBody')} actionLabel={t('onboarding.relationship.title')} onAction={() => router.push('/onboarding/relationship')} />
      ) : overview.isLoading ? (
        <Loading layout="hero" />
      ) : overview.isError ? (
        <ErrorState message={errorText(overview.error)} onRetry={() => void overview.refetch()} />
      ) : (
        <>
          {/* 1. Today's connection */}
          <Stack gap={space.sm}>
            {q ? (
              <PressableScale accessibilityRole="button" accessibilityLabel={`${t('connection.featuredToday')}: ${q.question.text}. ${questionCta}`} onPress={() => { tap(); router.push(questionRoute); }} scaleTo={0.98} style={[elevation.low, { backgroundColor: colors.surface, shadowColor: colors.shadow, borderRadius: radius.xl }]}>
                <View style={[styles.hero, { backgroundColor: colors.surface }]}>
                  <View style={[styles.heroBanner, { backgroundColor: colors.feature.connect }]}>
                    <KenBurns>
                      <Image source={scenes.together} accessible={false} resizeMode="cover" style={styles.heroBannerImage} />
                    </KenBurns>
                    <SparkleField count={7} />
                    <Row gap={6} style={[styles.badge, { backgroundColor: colors.surface }]}>
                      <Icon name="heart" size={14} color={colors.primaryText} />
                      <Text variant="label" color={colors.primaryText} style={{ flexShrink: 1 }}>{t('connection.featuredToday')}</Text>
                    </Row>
                  </View>
                  <Stack gap={space.sm} style={{ padding: space[5], paddingTop: space.md }}>
                    <Row gap={space.xs} wrap>
                      <Text variant="caption" weight="semibold" color={colors.primaryText}>
                        {[t(`categories.${q.question.category}`), q.mode && t(modeKey[q.mode] ?? 'connection.modeMeaningful'), q.question.activityType && q.question.activityType !== 'open_question' && activityKey(q.question.activityType)].filter(Boolean).join('  ·  ')}
                      </Text>
                    </Row>
                    <Text variant="display" style={styles.heroQuestion} accessibilityRole="header">{q.question.text}</Text>
                    <Stack gap={space.xs}>
                      <AnswerRow name={myName || '?'} role={preferences.role} done={Boolean(q.mine)} you />
                      {paired ? <AnswerRow name={partner} role={couple?.partner?.role} done={q.partner.answered} /> : null}
                    </Stack>
                    <Stack gap={space.xs}>
                      {q.revealed ? <Row gap={4}><Icon name="heart" size={14} color={colors.primaryText} /><Text variant="caption" weight="semibold" color={colors.primaryText}>{t('connection.revealEyebrow')}</Text></Row> : null}
                      <Row gap={space.xs} style={[styles.answerButton, { backgroundColor: colors.action }]}>
                        <Text weight="semibold" color={colors.textOnPrimary} style={{ flexShrink: 1 }}>{questionCta}</Text>
                        <Icon name="arrow-forward" size={18} color={colors.textOnPrimary} />
                      </Row>
                    </Stack>
                  </Stack>
                </View>
              </PressableScale>
            ) : (
              <EmptyState art="discover" title={t('screens.connect.question.emptyTitle')} body={t('screens.connect.question.emptyBody')} actionLabel={t('screens.connect.library.title')} onAction={() => router.push('/connect/library')} compact />
            )}
          </Stack>

          <Section title={t('connection.howFeeling')} action={t('connect.moodHistory')} onAction={() => router.push('/connect/mood-history')}>
            <View style={[styles.moods, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Grid columns={width / fontScale >= 470 ? 6 : 3} gap={space.xs}>
                {quickMoods.map((m) => {
                  const selected = o?.myMoodToday?.mood === m;
                  return (
                    <PressableScale key={m} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={t(`moods.${m}`)} onPress={() => { tap(); router.push(`/connect/checkin?mood=${m}`); }} style={{ flex: 1 }} contentStyle={[styles.quickMood, selected && { backgroundColor: colors.primarySoft }]}>
                      <MoodArt mood={m} size={46} />
                      <Text variant="caption" weight="semibold" color={selected ? colors.primaryText : colors.textMuted} style={{ textAlign: 'center' }}>{t(`moods.${m}`)}</Text>
                    </PressableScale>
                  );
                })}
              </Grid>
            </View>
            {o?.myMoodToday ? (
              <Row gap={space.sm} style={[styles.softRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <MoodArt mood={o.myMoodToday.mood} size={38} />
                <Text variant="small" style={{ flex: 1 }}>{t('common.you')} · {t(`moods.${o.myMoodToday.mood}`)}</Text>
                <Button size="sm" variant="tertiary" label={t('connection.checkIn')} onPress={() => router.push('/connect/checkin')} />
              </Row>
            ) : null}
          </Section>

          {/* 2. From your spouse */}
          <Stack gap={space.sm}>
            <Section title={t('connection.fromYourSpouse')} action={o?.inboxUnread ? t('connection.inboxUnreadCount', { count: o.inboxUnread }) : t('connection.personalizeInbox')} onAction={() => router.push('/connect/inbox')}>
              {o?.partnerMood ? (
                <PressableScale accessibilityRole="button" accessibilityLabel={t('connection.partnerMoodTitle', { name: partner })} onPress={() => router.push('/connect/partner-mood')}>
                  <Row gap={space.sm} style={[styles.partnerMood, { backgroundColor: colors.accentSoft, borderColor: colors.border }]}>
                    <GentleFloat amplitude={2.5} duration={2200}><MoodArt mood={o.partnerMood.mood} size={52} /></GentleFloat>
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text variant="small" weight="semibold">{t('connection.partnerMoodTitle', { name: partner })}</Text>
                      <Text variant="cardTitle">{t(`moods.${o.partnerMood.mood}`)}</Text>
                      {o.partnerMood.whatHappened || o.partnerMood.note ? <Text variant="caption" muted numberOfLines={2}>{o.partnerMood.whatHappened || o.partnerMood.note}</Text> : null}
                      <Text variant="caption" muted>{formatDate(o.partnerMood.createdAt, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
                    </Stack>
                    <Icon name="chevron-forward" size={18} color={colors.textMuted} />
                  </Row>
                </PressableScale>
              ) : paired ? (
                <Row gap={space.sm} style={[styles.softRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Icon name="rose-outline" size={20} color={colors.primaryText} />
                  <Text variant="small" muted style={{ flex: 1 }}>{t('connection.partnerMoodEmpty')}</Text>
                  <Button size="sm" variant="tertiary" label={t('connection.respondHug')} onPress={() => router.push('/connect/hug')} />
                </Row>
              ) : null}
              {unreadItems.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                  {unreadItems.slice(0, 5).map((item) => (
                    <PressableScale key={item.id} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => router.push(item.route as never)}>
                      <Stack gap={space.xs} style={[styles.spouseCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        {inboxArt(item)}
                        <Text variant="small" weight="semibold" numberOfLines={1}>{item.title}</Text>
                        <Text variant="caption" muted numberOfLines={1}>{t('connection.tapToOpen')}</Text>
                      </Stack>
                    </PressableScale>
                  ))}
                </ScrollView>
              ) : o?.recentNotes.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                  {o.recentNotes.slice(0, 3).map((n) => (
                    <PressableScale key={n.id} accessibilityRole="button" accessibilityLabel={n.title ?? n.body.slice(0, 40)} onPress={() => router.push(`/connect/received-letter?note=${n.id}`)}>
                      <Stack gap={space.xs} style={[styles.spouseCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        <StationeryArt stationeryKey={n.stationeryKey} variant="envelope" width={136} height={104} />
                        <Text variant="small" weight="semibold" numberOfLines={1}>{n.title || t('connection.newLetter')}</Text>
                        <Text variant="caption" muted numberOfLines={1}>{n.authorId === me.data.user.id ? t('connection.fromYou') : t('connection.fromPartner', { name: partner })}</Text>
                      </Stack>
                    </PressableScale>
                  ))}
                </ScrollView>
              ) : (
                <Row gap={space.sm} style={[styles.softRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <StationeryArt stationeryKey="soft-blossom" variant="envelope" width={70} height={72} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="small" weight="semibold">{t('connection.noLettersYet')}</Text>
                    <Text variant="caption" muted>{t('connection.noLettersBody')}</Text>
                  </Stack>
                  <Button size="sm" variant="secondary" label={t('connection.writeLetter')} onPress={() => router.push('/connect/note-composer')} />
                </Row>
              )}
              {o?.upcomingLetters.length ? (
                <Row gap={space.sm} style={[styles.softRow, { backgroundColor: colors.feature.future, borderColor: colors.border }]}>
                  <StationeryArt stationeryKey={o.upcomingLetters[0]!.stationeryKey ?? 'moonlit-evening'} variant="envelope" width={76} height={76} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="small" weight="semibold">{t('connection.upcomingLetters')}</Text>
                    <Text variant="caption" muted>{t('connection.upcomingLocked', { date: o.upcomingLetters[0]!.deliverOn ? formatDate(o.upcomingLetters[0]!.deliverOn) : formatDate(o.upcomingLetters[0]!.deliverAt) })}</Text>
                  </Stack>
                  <Icon name="lock-closed-outline" size={17} color={colors.textMuted} />
                </Row>
              ) : null}
            </Section>
          </Stack>

          {/* 3. A little moment together */}
          <Stack gap={space.sm}>
            <Text variant="heading">{t('connection.littleMomentTitle')}</Text>
            <Appear index={1}>
              <PressableScale accessibilityRole="button" accessibilityLabel={t('connection.togetherTitle')} onPress={() => { tap(); router.push('/connect/together'); }} contentStyle={[styles.loveFeature, { backgroundColor: o?.togetherActive ? colors.accentSoft : colors.feature.connect }]}>
                <Row gap={space.sm} align="center">
                  <View>
                    <GentleFloat>
                      <Image source={scenes.mail} accessible={false} resizeMode="cover" style={styles.loveImage} />
                    </GentleFloat>
                    <SparkleField count={4} />
                  </View>
                  <Stack gap={4} style={{ flex: 1 }}>
                    <Row gap={space.xs} wrap>
                      <Text variant="headline">{t('connection.togetherTitle')}</Text>
                      {o?.togetherActive ? <Pill tone="surface" icon="heart-circle-outline" label={t('connection.togetherActive')} /> : null}
                    </Row>
                    <Text variant="small" muted>{t('connection.togetherSubtitle')}</Text>
                  </Stack>
                </Row>
              </PressableScale>
            </Appear>
            {o?.suggestion ? (
              <PressableScale accessibilityRole="button" accessibilityLabel={o.suggestion.title} onPress={() => router.push(o.suggestion!.route as never)} scaleTo={0.98} style={[elevation.low, { backgroundColor: colors.surface, shadowColor: colors.shadow, borderRadius: radius.xl }]}>
                <Row gap={0} style={[styles.suggestion, { backgroundColor: colors.feature.learn }]}>
                  <CategoryCover category={suggestionCategory[o.suggestion.kind] ?? 'emotional'} width={92} height={118} rounded={false} />
                  <Stack gap={3} style={{ flex: 1, padding: space.sm }}>
                    <Text variant="label" color={colors.primaryText}>{t('connection.suggestedForYou')}</Text>
                    <Text variant="cardTitle">{o.suggestion.title}</Text>
                    <Text variant="small" muted numberOfLines={2}>{o.suggestion.body}</Text>
                  </Stack>
                  <View style={{ paddingEnd: space.sm }}><Icon name="arrow-forward" size={17} color={colors.primaryText} /></View>
                </Row>
              </PressableScale>
            ) : null}
            <Row gap={space.sm} align="stretch">
              <MomentCard title={t('connection.appreciationTitle')} image={require('../../assets/connect-bouquet.jpg')} onPress={() => router.push('/connect/appreciation')} />
              <MomentCard title={t('connection.writeLetter')} image={require('../../assets/connect-letter.jpg')} onPress={() => router.push('/connect/note-composer')} />
            </Row>
            <Grid gap={space.xs}>
              <Shortcut icon="heart-outline" label={t('connection.hugTitle')} onPress={() => router.push('/connect/hug')} />
              <Shortcut icon="color-palette-outline" label={t('connection.openStudio')} onPress={() => router.push('/connect/stationery')} />
              <Shortcut icon="brush-outline" label={t('connection.handwriting')} onPress={() => router.push('/connect/drawing')} />
              <Shortcut icon="chatbubble-ellipses-outline" label={t('connection.chatTitle')} onPress={() => router.push('/connect/chat')} />
            </Grid>
          </Stack>

          {/* 4. Discover something new */}
          <Stack gap={space.sm}>
            <Section title={t('connection.discoverSomethingNew')} action={t('screens.connect.library.title')} onAction={() => router.push('/connect/library')}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {(packs.data?.items ?? []).slice(0, 8).map((p) => (
                  <PressableScale key={p.key} accessibilityRole="button" accessibilityLabel={p.title} onPress={() => router.push(`/connect/pack?key=${p.key}`)} style={{ width: 148 }}>
                    <Stack gap={space.xs}>
                      <CategoryCover category={p.coverKey?.replace('cat-', '') ?? p.categoryKey ?? 'love'} width={148} height={96} />
                      <View style={{ minHeight: 40 }}><Text variant="small" weight="semibold" numberOfLines={2}>{p.title}</Text></View>
                      <Text variant="caption" muted>{t('connection.questionsCount', { count: p.questionCount })}</Text>
                    </Stack>
                  </PressableScale>
                ))}
              </ScrollView>
              <Row gap={space.sm}>
                <PressableScale accessibilityRole="button" accessibilityLabel={t('connection.dateIdeasTitle')} onPress={() => router.push('/connect/date-ideas')} style={{ flex: 1 }}>
                  <Row gap={space.xs} style={[styles.softRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <CategoryCover category="fun" width={52} height={52} />
                    <Stack gap={1} style={{ flex: 1 }}><Text variant="small" weight="semibold">{t('connection.dateIdeasTitle')}</Text><Text variant="caption" muted>{t('connection.dateIdeasSubtitle')}</Text></Stack>
                  </Row>
                </PressableScale>
              </Row>
            </Section>
          </Stack>

          {/* 5. Your shared journey */}
          <Stack gap={space.sm}>
            <Text variant="heading">{t('connection.yourSharedJourney')}</Text>
            {o?.activeJourney ? (
              <PressableScale accessibilityRole="button" accessibilityLabel={o.activeJourney.title ?? t('connection.activeJourney')} onPress={() => router.push(`/connect/journey?key=${o.activeJourney!.journeyKey}`)} scaleTo={0.98} style={[elevation.low, { backgroundColor: colors.surface, shadowColor: colors.shadow, borderRadius: radius.xl }]}>
                <Stack gap={space.sm} style={[styles.journeyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Row gap={space.sm}>
                    <CategoryCover category="growth" width={68} height={68} />
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text variant="label" color={colors.primaryText}>{t('connection.activeJourney')}</Text>
                      <Text variant="cardTitle">{o.activeJourney.title}</Text>
                      <Text variant="caption" muted>{t('connection.journeyDay', { current: o.activeJourney.currentDay, total: o.activeJourney.durationDays ?? 7 })}</Text>
                    </Stack>
                    <Icon name="chevron-forward" size={18} color={colors.textMuted} />
                  </Row>
                  <ProgressBar value={Math.min(1, (o.activeJourney.currentDay - 1) / Math.max(1, o.activeJourney.durationDays ?? 7))} label={o.activeJourney.title} />
                </Stack>
              </PressableScale>
            ) : (
              <Row gap={space.sm} style={[styles.softRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <CategoryCover category="growth" width={56} height={56} />
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="small" weight="semibold">{t('connection.noActiveJourney')}</Text>
                  <Text variant="caption" muted>{t('connection.journeysDisclaimer')}</Text>
                </Stack>
                <Button size="sm" variant="secondary" label={t('connection.exploreJourneys')} onPress={() => router.push('/connect/journeys')} />
              </Row>
            )}
            {o?.longDistance?.enabled ? (
              <PressableScale accessibilityRole="button" accessibilityLabel={t('connection.longDistanceTitle')} onPress={() => router.push('/connect/long-distance')} scaleTo={0.98} style={[elevation.low, { backgroundColor: colors.surface, shadowColor: colors.shadow, borderRadius: radius.xl }]}>
                <Row gap={space.sm} style={[styles.softRow, { backgroundColor: colors.feature.future, borderColor: colors.border }]}>
                  <CategoryCover category="distance" width={62} height={62} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="small" weight="semibold">{t('connection.longDistanceTagline')}</Text>
                    {o.longDistance.reunionDays !== null ? <Text variant="caption" muted>{t('connection.longDistanceCountdown')}: {o.longDistance.reunionDays}</Text> : null}
                  </Stack>
                  <Icon name="chevron-forward" size={17} color={colors.textMuted} />
                </Row>
              </PressableScale>
            ) : null}
            <Grid gap={space.xs}>
              <Shortcut icon="leaf-outline" label={t('connection.ritualsTitle')} onPress={() => router.push('/connect/rituals')} />
              <Shortcut icon="sparkles-outline" label={t('connection.recapTitle')} onPress={() => router.push('/connect/recap')} />
              <Shortcut icon="calendar-outline" label={t('connection.appreciationWall')} onPress={() => router.push('/connect/appreciations')} />
              <Shortcut icon="airplane-outline" label={t('connection.longDistanceTitle')} onPress={() => router.push('/connect/long-distance')} />
            </Grid>
          </Stack>

          {o?.recentEvents.length ? (
            <Section title={t('connection.recentInteractions')} action={t('connection.timelineTitle')} onAction={() => router.push('/connect/timeline')}>
              <Stack gap={space.xs}>
                {o.recentEvents.slice(0, 3).map((e) => (
                  <Row key={e.id} gap={space.sm} style={[styles.softRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={[styles.eventIcon, { backgroundColor: colors.primarySoft }]}><Icon name="sparkles-outline" size={15} color={colors.primaryText} /></View>
                    <Stack gap={1} style={{ flex: 1 }}>
                      <Text variant="small" weight="medium">{e.title ?? e.kind.replaceAll('_', ' ')}</Text>
                      {e.detail ? <Text variant="caption" muted numberOfLines={1}>{e.detail}</Text> : null}
                    </Stack>
                    <Text variant="caption" muted>{formatDate(e.createdAt, { day: 'numeric', month: 'short' })}</Text>
                  </Row>
                ))}
              </Stack>
            </Section>
          ) : null}

          <View style={styles.closingBanner}>
            <Image source={scenes.memories} accessible={false} resizeMode="cover" style={styles.heroBannerImage} />
            <SparkleField count={5} />
          </View>

          <ListGroup title={t('connect.more')}>
            <ListRow icon="mail-unread-outline" title={t('connection.personalizeInbox')} subtitle={t('screens.connect.inbox.intro')} onPress={() => router.push('/connect/inbox')} />
            <ListRow icon="people-outline" tone="accentSoft" title={t('connection.preferencesTitle')} subtitle={t('screens.connect.relationship-preferences.intro')} onPress={() => router.push('/connect/relationship-preferences')} />
            <ListRow icon="images-outline" tone="accentSoft" title={t('screens.connect.gallery.title')} subtitle={t('screens.connect.gallery.intro')} onPress={() => router.push('/connect/gallery')} />
            <ListRow icon="notifications-outline" tone="surfaceMuted" title={t('screens.connect.notification-settings.title')} subtitle={t('screens.connect.notification-settings.intro')} onPress={() => router.push('/connect/notification-settings')} />
            <ListRow icon="lock-closed-outline" tone="surfaceMuted" title={t('screens.connect.privacy.title')} subtitle={t('screens.connect.privacy.intro')} onPress={() => router.push('/connect/privacy')} />
          </ListGroup>
        </>
      )}
    </Screen>
  );
}

/** Whether one person has answered the daily question. Same row as Home, with its own wording for "you". */
function MomentCard({ title, image, onPress }: { title: string; image: number; onPress: () => void }) {
  const { colors, tap } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={title} onPress={() => { tap(); onPress(); }}
      style={[elevation.low, { flex: 1, shadowColor: colors.shadow, borderRadius: radius.lg }]}
      contentStyle={[styles.tile, { backgroundColor: colors.surface }]}>
      <View style={styles.tileArt}>
        <KenBurns duration={8500}><Image source={image} accessible={false} style={styles.heroBannerImage} /></KenBurns>
      </View>
      <Row gap={space.xs} style={{ padding: space.sm, flexGrow: 1 }}>
        <Text variant="small" weight="semibold" style={{ flex: 1 }}>{title}</Text>
        <Icon name="arrow-forward" size={16} color={colors.primaryText} />
      </Row>
    </PressableScale>
  );
}

function Shortcut({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { colors, tap } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }}
      style={{ flex: 1 }} contentStyle={[styles.shortcut, { backgroundColor: colors.primarySoft }]}>
      <Icon name={icon} size={19} color={colors.primaryText} />
      <Text variant="small" weight="semibold" color={colors.primaryText} style={{ flex: 1 }}>{label}</Text>
    </PressableScale>
  );
}

function AnswerRow({ name, done, role, you }: { name: string; done: boolean; role?: 'husband' | 'wife' | null; you?: boolean }) {
  const { colors } = useTheme();
  return (
    <Row gap={6}>
      <Avatar name={name} size={24} role={role} ring={false} />
      <Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={done ? colors.success : colors.textSubtle} />
      <Text variant="caption" weight="semibold" muted style={{ flex: 1 }}>{you ? t(done ? 'home.youAnswered' : 'home.youNotYet') : t(done ? 'home.answeredBy' : 'home.notYet', { name })}</Text>
    </Row>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, overflow: 'hidden' },
  heroBanner: { width: '100%', aspectRatio: 2.15, overflow: 'hidden' },
  heroBannerImage: { width: '100%', height: '100%' },
  closingBanner: { height: 140, borderRadius: radius.xl, overflow: 'hidden' },
  loveImage: { width: 104, height: 104, borderRadius: radius.lg },
  heroQuestion: { fontSize: 26, lineHeight: 32 },
  badge: { position: 'absolute', top: space.sm, start: space.sm, maxWidth: '92%', paddingHorizontal: space.sm, paddingVertical: 7, borderRadius: 24 },
  answerButton: { justifyContent: 'center', minHeight: 48, padding: space.sm, borderRadius: 26 },
  moods: { padding: space.xs, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  quickMood: { flexGrow: 1, alignItems: 'center', gap: 4, paddingVertical: space.xs, borderRadius: radius.lg },
  softRow: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.sm, alignItems: 'center', flexDirection: 'row', gap: space.sm },
  partnerMood: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.sm, alignItems: 'center', flexDirection: 'row', gap: space.sm },
  spouseCard: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.xs, gap: 4, width: 152 },
  loveFeature: { borderRadius: radius.xl, padding: space.sm, paddingRight: space.md },
  tile: { flexGrow: 1, borderRadius: radius.lg, overflow: 'hidden' },
  shortcut: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', minHeight: 52, padding: space.sm, gap: space.xs, borderRadius: radius.md },
  suggestion: { borderRadius: radius.xl, overflow: 'hidden', flexDirection: 'row', alignItems: 'center' },
  journeyCard: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.sm, gap: space.xs },
  eventIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tileArt: { aspectRatio: 1.4, width: '100%', overflow: 'hidden' },
});
