import { radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import type { JourneyActivity, JourneyDefinition, JourneyDetails } from '@noor-together/types';
import {
  Button, CategoryCover, Dialog, EmptyState, ErrorState, Icon, Illustration, JourneyCover, Loading, Pill, PressableScale, ProgressBar,
  ProgressRing, Row, Section, Stack, Surface, Text, TextField, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { PersonLabel, usePeople, when } from './ui';

const useW = () => Math.min(useWindowDimensions().width - space.gutter * 2, 600);

export function JourneyCatalogScreen() {
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ['journeys'], queryFn: api.journeys.list });
  const w = useW();
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const items = q.data?.items ?? [];
  return (
    <Stack gap={space.lg}>
      <Row gap={space.sm} align="flex-start" style={[styles.disclaimer, { backgroundColor: colors.feature.learn }]}>
        <Icon name="information-circle-outline" size={18} color={colors.primaryText} />
        <Text variant="small" muted style={{ flex: 1 }}>{t('connection.journeysDisclaimer')}</Text>
      </Row>
      {items.map((j: JourneyDefinition, i) => {
        const e = j.enrollment;
        return (
          <PressableScale key={j.key} accessibilityRole="button" accessibilityLabel={`${j.title}, ${j.durationDays} days`} onPress={() => router.push(`/connect/journey?key=${j.key}`)}>
            <Surface style={{ gap: space.sm }} padded={false}>
              <JourneyCover coverKey={j.coverKey} width={w} height={132} />
              <Stack gap={space.xs} style={{ padding: space.md, paddingTop: space.xs }}>
                <Row gap={space.xs} wrap style={{ justifyContent: 'space-between' }}>
                  <Text variant="headline" style={{ flexShrink: 1 }}>{j.title}</Text>
                  <Pill tone="surfaceMuted" icon="calendar-outline" label={`${j.durationDays} days`} />
                </Row>
                <Text variant="small" muted>{j.description}</Text>
                {e ? (
                  <Stack gap={4}>
                    <ProgressBar value={e.status === 'completed' ? 1 : Math.min(1, (e.currentDay - 1) / j.durationDays)} label={j.title} />
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Text variant="caption" muted>{j.title} · {t('connection.journeyDay', { current: Math.min(e.currentDay, j.durationDays), total: j.durationDays })}</Text>
                      <Pill tone={e.status === 'completed' ? 'successSoft' : e.status === 'paused' ? 'rewardSoft' : 'accentSoft'} label={e.status === 'completed' ? t('connection.journeyComplete') : e.status === 'paused' ? t('connection.pauseJourney') : t('connection.continueJourney')} />
                    </Row>
                  </Stack>
                ) : (
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="caption" muted>{j.category}</Text>
                    <Row gap={4}><Text variant="small" weight="semibold" color={colors.primaryText}>{t('connection.startJourney')}</Text><Icon name="arrow-forward" size={15} color={colors.primaryText} /></Row>
                  </Row>
                )}
              </Stack>
            </Surface>
          </PressableScale>
        );
      })}
      {!items.length ? <EmptyState art="discover" title={t('screens.connect.journeys.emptyTitle')} /> : null}
    </Stack>
  );
}

function useJourney(key: string | undefined) {
  return useQuery({ queryKey: ['journey', key], queryFn: () => api.journeys.get(key ?? ''), enabled: Boolean(key) });
}

export function JourneyDetailsScreen() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const me = useMe().data;
  const { myName, myRole } = usePeople(me);
  const { colors } = useTheme();
  const toast = useToast();
  const q = useJourney(key);
  const width = useW();
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [starting, setStarting] = useState(false);
  const start = async () => {
    if (!key || starting) return;
    setStarting(true);
    try { const next = await api.journeys.start(key); queryClientSet(next, key); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setStarting(false); }
  };
  const update = useAction(({ id, action }: { id: string; action: 'pause' | 'resume' | 'restart' | 'abandon' }) => api.journeys.update(id, action), {
    invalidate: [['journey', key], ['journeys'], ['overview']], onDone: () => { setConfirmAbandon(false); toast({ message: t('connection.settingsSaved'), tone: 'success' }); },
  });
  if (q.isLoading) return <Loading layout="hero" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: JourneyDetails = q.data;
  const e = d.enrollment;
  const current = d.activities.find((a) => a.dayNumber === e?.currentDay) ?? d.activities[0];
  const active = e?.status === 'active';
  return (
    <Stack gap={space.lg}>
      <View style={{ borderRadius: radius.xl, overflow: 'hidden' }}>
        <JourneyCover coverKey={d.journey.coverKey} width={width} height={150} />
      </View>
      <Stack gap={space.xs}>
        <Text variant="display" style={{ fontSize: 32, lineHeight: 38 }}>{d.journey.title}</Text>
        <Text variant="small" muted>{d.journey.description}</Text>
        <Row gap={space.xs} wrap>
          <Pill tone="surfaceMuted" icon="calendar-outline" label={`${d.journey.durationDays} days`} />
          <Pill tone="surfaceMuted" label={d.journey.category} />
          {e ? <Pill tone={e.status === 'completed' ? 'successSoft' : 'accentSoft'} label={e.status === 'completed' ? t('connection.journeyComplete') : e.status === 'paused' ? t('connection.pauseJourney') : t('connection.continueJourney')} /> : null}
        </Row>
        <Text variant="caption" muted>{d.journey.professionalReview ?? t('connection.journeysDisclaimer')}</Text>
      </Stack>
      {!e ? <Button label={t('connection.startJourney')} icon="footsteps-outline" loading={starting} onPress={() => void start()} /> : null}
      {e && e.status !== 'completed' ? (
        <Surface style={{ gap: space.sm }}>
          <Row gap={space.md}>
            <ProgressRing value={Math.min(1, (e.currentDay - 1) / d.journey.durationDays)} size={62} stroke={7} label={d.journey.title}>
              <Text variant="caption" weight="bold">{Math.min(e.currentDay, d.journey.durationDays)}/{d.journey.durationDays}</Text>
            </ProgressRing>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="cardTitle">{t('connection.journeyDay', { current: Math.min(e.currentDay, d.journey.durationDays), total: d.journey.durationDays })}</Text>
              <Text variant="small" muted>{current?.title}: {current?.activity}</Text>
            </Stack>
          </Row>
          <Row gap={space.xs}>
            <Button label={active ? t('connection.continueJourney') : t('connection.resumeJourney')} icon="play-outline" loading={update.isPending && active} onPress={() => active ? router.push(`/connect/journey-activity?key=${d.journey.key}&id=${current?.id ?? ''}`) : update.mutate({ id: e.id, action: 'resume' })} style={{ flex: 1 }} />
            <Button variant="secondary" label={active ? t('connection.pauseJourney') : t('connection.journeyProgress')} loading={update.isPending} onPress={() => active ? update.mutate({ id: e.id, action: 'pause' }) : router.push(`/connect/journey-progress?key=${d.journey.key}`)} style={{ flex: 1 }} />
          </Row>
          <Row gap={space.xs}>
            <Button size="sm" variant="tertiary" label={t('connection.journeyProgress')} onPress={() => router.push(`/connect/journey-progress?key=${d.journey.key}`)} />
            <Button size="sm" variant="tertiary" label={t('connection.abandonJourney')} onPress={() => setConfirmAbandon(true)} />
          </Row>
        </Surface>
      ) : null}
      {e?.status === 'completed' ? (
        <Surface tone="accentSoft" style={{ gap: space.sm, alignItems: 'center' }}>
          <Illustration name="celebrate" width={140} height={104} />
          <Text variant="headline" center>{t('connection.journeyComplete')}</Text>
          <Text variant="small" muted center>{t('connection.journeyCompleteBody')}</Text>
          {d.keepsake ? (
            <Row gap={space.xs} style={{ alignItems: 'center' }}>
              <Icon name="ribbon-outline" size={18} color={colors.primaryText} />
              <Text variant="small" weight="semibold">{t('connection.journeyKeepsake')}: {d.keepsake.title}</Text>
            </Row>
          ) : null}
          <Button variant="secondary" size="sm" label={t('connection.journeysTitle')} onPress={() => router.push('/connect/journeys')} />
        </Surface>
      ) : null}
      <Section title={t('connection.ritualSteps')}>
        <Stack gap={space.xs}>
          {d.activities.map((a: JourneyActivity) => {
            const done = (a.completedBy?.length ?? 0) > 0;
            const unlocked = !e || e.status === 'completed' || a.dayNumber <= (e?.currentDay ?? 1);
            return (
              <PressableScale key={a.id} accessibilityRole="button" accessibilityLabel={`${a.title}, ${done ? t('connection.activityDone') : unlocked ? '' : t('common.locked')}`} disabled={!unlocked}
                onPress={() => router.push(`/connect/journey-activity?key=${d.journey.key}&id=${a.id}`)}>
                <Row gap={space.sm} style={[styles.dayRow, { backgroundColor: colors.surface, borderColor: colors.border, opacity: unlocked ? 1 : 0.55 }]}>
                  <View style={[styles.dayNum, { backgroundColor: done ? colors.successSoft : colors.surfaceMuted }]}>
                    <Text variant="caption" weight="bold" color={done ? colors.success : colors.textMuted}>{a.dayNumber}</Text>
                  </View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="small" weight="semibold">{a.title} · {a.activity}</Text>
                    {done ? <Text variant="caption" color={colors.success}>{t('connection.activityDone')} · {(a.completedBy ?? []).map((id) => id === me?.user.id ? myName : t('common.spouse')).join(', ')}</Text> : <Text variant="caption" muted>{unlocked ? t('connection.yourMoment') : t('common.locked')}</Text>}
                    {(a.reflections ?? []).map((r) => <Text key={r.id} variant="caption" muted numberOfLines={2}>“{r.body}”</Text>)}
                  </Stack>
                  {done ? <Icon name="checkmark-circle" size={18} color={colors.success} /> : unlocked ? <Icon name="chevron-forward" size={17} color={colors.textMuted} /> : <Icon name="lock-closed-outline" size={16} color={colors.textMuted} />}
                </Row>
              </PressableScale>
            );
          })}
        </Stack>
      </Section>
      <Dialog visible={confirmAbandon} title={t('connection.abandonJourney')} body={t('connection.journeysDisclaimer')} confirmLabel={t('connection.abandonJourney')} destructive loading={update.isPending} onConfirm={() => e && update.mutate({ id: e.id, action: 'abandon' })} onClose={() => setConfirmAbandon(false)} />
    </Stack>
  );
}

function queryClientSet(next: JourneyDetails, key: string) {
  // Local cache is updated after a successful start so the screen opens immediately.
  void next;
  router.replace(`/connect/journey-progress?key=${key}`);
}

export function JourneyActivityScreen() {
  const { key, id } = useLocalSearchParams<{ key?: string; id?: string }>();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const q = useJourney(key);
  const width = useW();
  const [reflection, setReflection] = useState('');
  const [privateReflection, setPrivateReflection] = useState('');
  const complete = useAction(({ enrollmentId, activityId, skipped }: { enrollmentId: string; activityId: string; skipped?: boolean }) =>
    api.journeys.complete(enrollmentId, { activityId, reflection: reflection.trim() || null, privateReflection: privateReflection.trim() || null, skipped }), {
    invalidate: [['journey', key], ['journeys'], ['journeyProgress', key], ['overview'], ['timeline'], ['rewards']],
    onDone: (next) => {
      feedback.success();
      if (next.enrollment?.status === 'completed') router.replace(`/connect/journey-progress?key=${key}`);
      else { toast({ message: t('connection.activityDone'), tone: 'success' }); router.replace(`/connect/journey?key=${key}`); }
    },
  });
  const resume = useAction((enrollmentId: string) => api.journeys.update(enrollmentId, 'resume'), {
    invalidate: [['journey', key], ['journeys']],
  });
  if (q.isLoading) return <Loading layout="hero" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const e = d.enrollment;
  if (!e) return <EmptyState art="discover" title={t('screens.connect.journey.emptyTitle')} actionLabel={t('connection.startJourney')} onAction={() => router.push(`/connect/journey?key=${key}`)} />;
  const activity = d.activities.find((a) => a.id === id) ?? d.activities.find((a) => a.dayNumber === e.currentDay) ?? d.activities[0];
  if (!activity) return <EmptyState art="discover" title={t('screens.connect.journey.emptyTitle')} />;
  const done = (activity.completedBy?.length ?? 0) > 0;
  return (
    <Stack gap={space.lg}>
      <View style={{ borderRadius: radius.xl, overflow: 'hidden' }}><JourneyCover coverKey={d.journey.coverKey} width={width} height={118} /></View>
      <Stack gap={space.xs}>
        <Row gap={space.xs} wrap>
          <Pill tone="accentSoft" label={d.journey.title} />
          <Pill tone="surfaceMuted" label={`${activity.title} · ${t('connection.journeyDay', { current: activity.dayNumber, total: d.journey.durationDays })}`} />
        </Row>
        <Text variant="display" style={{ fontSize: 30, lineHeight: 36 }}>{activity.title}</Text>
      </Stack>
      <Surface style={{ gap: space.xs }}>
        <Text variant="label" muted>{t('connection.journeyActivity')}</Text>
        <Text style={{ fontSize: 17, lineHeight: 26 }}>{activity.activity}</Text>
      </Surface>
      {activity.question ? (
        <Surface tone="accentSoft" style={{ gap: space.xs }}>
          <Text variant="label" color={colors.primaryText}>{t('connection.journeyQuestion')}</Text>
          <Text variant="headline" style={{ fontSize: 20, lineHeight: 27 }}>{activity.question}</Text>
        </Surface>
      ) : null}
      {e.status === 'paused' ? (
        <Surface style={{ gap: space.xs }}>
          <Text variant="small" muted>{t('errors.journey_not_active')}</Text>
          <Button label={t('connection.resumeJourney')} icon="play-outline" loading={resume.isPending} onPress={() => resume.mutate(e.id)} />
        </Surface>
      ) : done ? (
        <Surface tone="successSoft" style={{ gap: space.xs }}>
          <Text weight="semibold" color={colors.success}>{t('connection.activityDone')}</Text>
          {activity.reflections?.map((r) => <Text key={r.id} variant="small">“{r.body}”</Text>)}
          {activity.privateReflection ? <Text variant="caption" muted>{t('connection.journeyPrivateReflection')}: {activity.privateReflection}</Text> : null}
          <Button variant="secondary" size="sm" label={t('connection.journeyProgress')} onPress={() => router.push(`/connect/journey-progress?key=${key}`)} />
        </Surface>
      ) : e.status === 'active' ? (
        <>
          {activity.reflectionPrompt ? (
            <TextField label={t('connection.journeyReflection')} placeholder={t('connection.journeyReflectionPlaceholder')} hint={activity.reflectionPrompt} value={reflection} onChangeText={setReflection} multiline maxLength={2000} style={{ minHeight: 96 }} />
          ) : null}
          <TextField label={t('connection.journeyPrivateReflection')} placeholder={t('connection.journeyPrivateReflectionPlaceholder')} hint={t('connection.journeyPrivateNote')} value={privateReflection} onChangeText={setPrivateReflection} multiline maxLength={2000} style={{ minHeight: 86 }} />
          <Button label={t('connection.completeActivity')} icon="checkmark-outline" loading={complete.isPending} onPress={() => complete.mutate({ enrollmentId: e.id, activityId: activity.id })} />
          <Button variant="tertiary" label={t('connection.skipActivity')} loading={complete.isPending} onPress={() => complete.mutate({ enrollmentId: e.id, activityId: activity.id, skipped: true })} />
          <Text variant="caption" muted center>{t('connection.journeysDisclaimer')}</Text>
        </>
      ) : null}
      <Button variant="secondary" size="sm" label={t('connection.journeyProgress')} onPress={() => router.push(`/connect/journey-progress?key=${key}`)} />
    </Stack>
  );
}

export function JourneyProgressScreen() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const q = useJourney(key);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const update = useAction(({ id, action }: { id: string; action: 'pause' | 'resume' | 'restart' | 'abandon' }) => api.journeys.update(id, action), {
    invalidate: [['journey', key], ['journeys'], ['overview']],
    onDone: (next) => { setConfirmRestart(false); if (next.enrollment) { feedback.light(); router.replace(`/connect/journey?key=${key}`); } },
  });
  if (q.isLoading) return <Loading layout="hero" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const e = d.enrollment;
  if (!e) return <EmptyState art="discover" title={t('screens.connect.journey.emptyTitle')} actionLabel={t('connection.startJourney')} onAction={() => router.push(`/connect/journey?key=${key}`)} />;
  const progress = d.completedCount / Math.max(1, d.activities.length);
  const reflections = d.activities.flatMap((a) => (a.reflections ?? []).map((r) => ({ ...r, activity: a.title })));
  const currentActivity = d.activities.find((a) => a.dayNumber === e.currentDay) ?? d.activities.find((a) => (a.completedBy?.length ?? 0) === 0) ?? d.activities[0];
  return (
    <Stack gap={space.lg}>
      <Surface style={{ alignItems: 'center', gap: space.sm }}>
        <ProgressRing value={progress} size={112} stroke={10} label={d.journey.title}>
          <Stack gap={0} style={{ alignItems: 'center' }}>
            <Text variant="title">{Math.round(progress * 100)}%</Text>
          </Stack>
        </ProgressRing>
        <Text variant="headline" center>{d.journey.title}</Text>
        <Text variant="small" muted center>{d.completedCount} of {d.activities.length} days · {e.status === 'completed' ? t('connection.journeyComplete') : e.status === 'paused' ? t('connection.pauseJourney') : t('connection.journeyDay', { current: Math.min(e.currentDay, d.journey.durationDays), total: d.journey.durationDays })}</Text>
        {e.status === 'completed' ? <Pill tone="successSoft" icon="trophy-outline" label={t('connection.journeyComplete')} /> : null}
        {d.keepsake ? (
          <Surface tone="accentSoft" style={{ gap: 3, alignItems: 'center', width: '100%' }}>
            <Icon name="ribbon-outline" size={20} color={colors.primaryText} />
            <Text variant="small" weight="semibold">{t('connection.journeyKeepsake')}</Text>
            <Text variant="caption" muted center>{d.keepsake.title} · {d.keepsake.note}</Text>
          </Surface>
        ) : null}
      </Surface>
      <Stack gap={space.xs}>
        {d.activities.map((a) => (
          <Row key={a.id} gap={space.sm} style={[styles.dayRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.dayNum, { backgroundColor: (a.completedBy?.length ?? 0) > 0 ? colors.successSoft : colors.surfaceMuted }]}>
              <Text variant="caption" weight="bold" color={(a.completedBy?.length ?? 0) > 0 ? colors.success : colors.textMuted}>{a.dayNumber}</Text>
            </View>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="small" weight="semibold">{a.title} · {a.activity}</Text>
              {(a.reflections ?? []).map((r) => <Text key={r.id} variant="caption" muted>“{r.body}” — {r.userId === me?.user.id ? t('common.you') : partnerName}</Text>)}
              {(a.reflections ?? []).length ? <Text variant="caption" muted>{when((a.reflections ?? [])[0]!.createdAt)}</Text> : null}
            </Stack>
            {(a.completedBy?.length ?? 0) > 0 ? <Icon name="checkmark-circle" size={18} color={colors.success} /> : null}
          </Row>
        ))}
      </Stack>
      {reflections.length ? (
        <Section title={t('connection.reflectionsTitle')}>
          <Stack gap={space.xs}>
            {reflections.map((r) => (
              <Surface key={r.id} style={{ gap: 4 }}>
                <PersonLabel name={r.userId === me?.user.id ? t('common.you') : partnerName} size={22} caption={r.activity} />
                <Text>{r.body}</Text>
              </Surface>
            ))}
          </Stack>
        </Section>
      ) : null}
      {e.status === 'active' && currentActivity ? (
        <Button label={t('connection.continueJourney')} icon="play-outline" onPress={() => router.push(`/connect/journey-activity?key=${key}&id=${currentActivity.id}`)} />
      ) : null}
      <Row gap={space.xs}>
        {e.status === 'active' ? <Button variant="secondary" label={t('connection.pauseJourney')} loading={update.isPending} onPress={() => update.mutate({ id: e.id, action: 'pause' })} style={{ flex: 1 }} /> : null}
        {e.status === 'paused' ? <Button label={t('connection.resumeJourney')} loading={update.isPending} onPress={() => update.mutate({ id: e.id, action: 'resume' })} style={{ flex: 1 }} /> : null}
        <Button variant="outline" label={t('connection.restartJourney')} onPress={() => setConfirmRestart(true)} style={{ flex: 1 }} />
      </Row>
      <Button variant="secondary" label={t('connection.journeysTitle')} onPress={() => router.push('/connect/journeys')} />
      <Dialog visible={confirmRestart} title={t('connection.restartJourney')} body={t('connection.journeysDisclaimer')} confirmLabel={t('connection.restartJourney')} loading={update.isPending} onConfirm={() => update.mutate({ id: e.id, action: 'restart' })} onClose={() => setConfirmRestart(false)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  disclaimer: { borderRadius: radius.xl, padding: space.md, flexDirection: 'row', alignItems: 'flex-start' },
  dayRow: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.sm, alignItems: 'center', flexDirection: 'row' },
  dayNum: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
