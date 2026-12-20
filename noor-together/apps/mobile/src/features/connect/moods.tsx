import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import type { MoodDefinition, MoodEntry, MoodSupportOption } from '@noor-together/types';
import {
  Avatar, Button, Chip, Dialog, EmptyState, ErrorState, Icon, Illustration, Loading, MoodArt, Pill, PressableScale, Row, Section,
  Segmented, Stack, Surface, Text, TextField, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { PersonLabel, supportLabel, usePeople, when } from './ui';

const fallbackMoodRows: [string, string, string][] = [
  ['happy', 'Happy', '#F4C152'], ['peaceful', 'Peaceful', '#8CC5AE'], ['excited', 'Excited', '#F49A6C'], ['loved', 'Loved', '#EFA6C4'],
  ['grateful', 'Grateful', '#E8B66C'], ['hopeful', 'Hopeful', '#8FBFD9'], ['relaxed', 'Relaxed', '#9CCBB5'], ['tired', 'Tired', '#AEB8C8'],
  ['stressed', 'Stressed', '#E8A385'], ['worried', 'Worried', '#C8A3D6'], ['sad', 'Sad', '#8EA9D6'], ['lonely', 'Lonely', '#A6A3CF'],
  ['overwhelmed', 'Overwhelmed', '#D99A9A'], ['missing', 'Missing you', '#E3A4BF'], ['thoughtful', 'Thoughtful', '#9DB5F0'], ['space', 'Need some space', '#A9B8AE'],
  ['frustrated', 'Frustrated', '#E0937A'],
];
const fallbackMoods: MoodDefinition[] = fallbackMoodRows.map(([key, name, hue], position) => ({ key, name, hue, illustration: `mood-${key}`, position }));

const fallbackSupports: MoodSupportOption[] = [
  { key: 'conversation', label: 'I would love a conversation', description: '' }, { key: 'encouragement', label: 'I need some encouragement', description: '' },
  { key: 'practical_help', label: 'I would appreciate practical help', description: '' }, { key: 'be_heard', label: 'I just want to be heard', description: '' },
  { key: 'quiet_time', label: 'I need some quiet time', description: '' }, { key: 'virtual_hug', label: 'I would love a virtual hug', description: '' },
];

function useMoodDefinitions() {
  const q = useQuery({ queryKey: ['moodDefinitions'], queryFn: api.moods.definitions, staleTime: 5 * 60_000 });
  return { moods: q.data?.moods?.length ? q.data.moods : fallbackMoods, supports: q.data?.supports?.length ? q.data.supports : fallbackSupports };
}

export function MoodGrid({ value, onChange, moods }: { value: string | null; onChange: (key: string) => void; moods: MoodDefinition[] }) {
  const { colors, feedback } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={styles.grid}>
      {moods.filter((m) => m.key !== 'space' || true).map((m) => {
        const on = value === m.key;
        return (
          <PressableScale key={m.key} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={m.name} onPress={() => { feedback.select(); onChange(m.key); }} style={styles.moodOption}>
            <View style={[styles.moodRing, { borderColor: on ? colors.primary : 'transparent', backgroundColor: on ? colors.primarySoft : 'transparent' }]}>
              <MoodArt mood={m.key} size={54} />
            </View>
            <Text variant="caption" weight={on ? 'bold' : 'medium'} center color={on ? colors.text : colors.textMuted} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{m.name}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

export function MoodSelectScreen() {
  const { moods } = useMoodDefinitions();
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <Stack gap={space.lg}>
      <MoodGrid value={selected} onChange={setSelected} moods={moods} />
      <Button label={t('common.continue')} disabled={!selected} onPress={() => router.push(`/connect/checkin?mood=${selected}`)} />
      <Text variant="caption" muted center>{t('connection.noAlarming')}</Text>
    </Stack>
  );
}

export function CheckinScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const params = useLocalSearchParams<{ mood?: string }>();
  const { moods, supports } = useMoodDefinitions();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const [mood, setMood] = useState<string | null>(params.mood ?? null);
  const [intensity, setIntensity] = useState<number | null>(null);
  const [support, setSupport] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [whatHappened, setWhatHappened] = useState('');
  const [supportNote, setSupportNote] = useState('');
  const defaultShared = me?.preferences.shareMood ?? true;
  const [visibility, setVisibility] = useState<'private' | 'shared'>(defaultShared ? 'shared' : 'private');
  const [confirmPrivate, setConfirmPrivate] = useState(false);
  const selectedMood = moods.find((m) => m.key === mood);
  const save = useAction((payload: { mood: string; note: string | null; whatHappened: string | null; intensity: number | null; supportPreference: string | null; supportNote: string | null; visibility: 'private' | 'shared' }) => api.moods.create(payload), {
    invalidate: [['moods'], ['moodPartner'], ['moodHistory'], ['overview']],
    onDone: () => {
      feedback.success();
      toast({ message: t(visibility === 'shared' ? 'connection.moodShared' : 'connection.moodSavedPrivate', { name: partnerName }), tone: 'success' });
      setMood(null); setNote(''); setWhatHappened(''); setIntensity(null); setSupport(null); setSupportNote('');
    },
  });
  const build = (vis: 'private' | 'shared') => ({ mood: mood!, note: note.trim() || null, whatHappened: whatHappened.trim() || null, intensity, supportPreference: support, supportNote: support ? supportNote.trim() || null : null, visibility: vis });
  const submit = () => {
    if (!mood) return;
    if (visibility === 'shared' && !defaultShared) {
      setConfirmPrivate(true);
      return;
    }
    save.mutate(build(visibility));
  };
  return (
    <Stack gap={space.lg}>
      {selectedMood ? (
        <Row gap={space.sm} style={[styles.selectedMood, { backgroundColor: colors.surface }]}>
          <MoodArt mood={selectedMood.key} size={64} label={selectedMood.name} />
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="headline">{selectedMood.name}</Text>
            <Text variant="small" muted>{t('screens.connect.checkin.title')}</Text>
          </Stack>
        </Row>
      ) : null}
      <Section title={t('connection.chooseMood')}>
        <MoodGrid value={mood} onChange={setMood} moods={moods} />
      </Section>
      <Section title={t('connection.moodIntensity')}>
        <Row gap={space.xs} wrap>
          {[1, 2, 3, 4, 5].map((n) => (
            <Chip key={n} label={'•'.repeat(n)} selected={intensity === n} onPress={() => setIntensity(intensity === n ? null : n)} />
          ))}
        </Row>
      </Section>
      <Section title={t('connection.supportPreference')}>
        <Row wrap gap={space.xs}>
          {supports.map((s) => (
            <Chip key={s.key} label={s.label} selected={support === s.key} onPress={() => setSupport(support === s.key ? null : s.key)} />
          ))}
        </Row>
      </Section>
      <TextField label={t('connection.addMoodDetails')} placeholder={t('fields.note')} value={note} onChangeText={setNote} multiline maxLength={280} />
      <TextField label={t('connection.whatHappened')} placeholder={t('connection.whatHappenedPlaceholder')} value={whatHappened} onChangeText={setWhatHappened} multiline maxLength={500} />
      {support ? <TextField label={supportLabel(support)} placeholder={t('connection.supportNotePlaceholder')} value={supportNote} onChangeText={setSupportNote} multiline maxLength={300} /> : null}
      <Section title={t('connection.shareWith')}>
        <Segmented value={visibility} onChange={setVisibility} options={[{ value: 'private', label: t('connection.private') }, { value: 'shared', label: t('connection.shared', { name: partnerName }) }]} />
        <Row gap={space.xs} align="flex-start" style={{ paddingHorizontal: space.xs }}>
          <Icon name={visibility === 'private' ? 'eye-off-outline' : 'eye-outline'} size={15} color={colors.textMuted} />
          <Text variant="caption" muted style={{ flex: 1 }}>{visibility === 'private' ? t('connection.privateNote') : t('connection.sharedNote', { name: partnerName })}</Text>
        </Row>
      </Section>
      <Button label={t('connection.checkIn')} loading={save.isPending} disabled={!mood} onPress={submit} />
      <Dialog visible={confirmPrivate} title={t('connection.shareWith')} body={t('connection.privateNote')} confirmLabel={t('common.confirm')} onConfirm={() => { setConfirmPrivate(false); if (mood) save.mutate(build('shared')); }} onClose={() => setConfirmPrivate(false)} />
    </Stack>
  );
}

export function PartnerMoodScreen() {
  const me = useMe().data;
  const { partnerName, partnerRole } = usePeople(me);
  const { supports } = useMoodDefinitions();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const partner = useQuery({ queryKey: ['moodPartner'], queryFn: api.moods.partner });
  const [noteOpen, setNoteOpen] = useState(false);
  const send = useAction(async (payload: { key: string; message?: string }) => {
    const res = await api.interactions.send(payload.key, payload.message ?? null);
    if (partner.data?.mood) await api.moods.react(partner.data.mood.id, payload.key === 'hug-comfort' ? 'hug' : payload.key === 'proud-of-you' ? 'encourage' : 'seen', payload.message ?? null).catch(() => null);
    return res;
  }, {
    invalidate: [['moodPartner'], ['moods'], ['interactions'], ['overview'], ['homeActions']],
    onDone: () => { feedback.success(); toast({ message: t('connection.gestureSent'), tone: 'success' }); },
  });
  if (partner.isLoading) return <Loading layout="hero" />;
  if (partner.isError) return <ErrorState message={errorText(partner.error)} onRetry={() => void partner.refetch()} />;
  const m = partner.data?.mood;
  if (!m) {
    return (
      <Stack gap={space.lg}>
        <EmptyState art="waiting" title={t('connection.partnerMoodEmpty')} body={t('connection.privateNote')} actionLabel={t('screens.connect.send-love.title')} onAction={() => router.push('/connect/send-love')} />
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold">{t('connection.respondThoughtful')}</Text>
          <Row wrap gap={space.xs}>
            <Button size="sm" variant="secondary" label={t('connection.respondHug')} onPress={() => send.mutate({ key: 'hug-comfort' })} />
            <Button size="sm" variant="secondary" label={t('connection.respondThoughtful')} onPress={() => send.mutate({ key: 'thinking-of-you' })} />
            <Button size="sm" variant="secondary" label={t('connection.respondNote')} onPress={() => router.push('/connect/note-composer')} />
          </Row>
        </Stack>
      </Stack>
    );
  }
  const support = supports.find((s) => s.key === m.supportPreference);
  const actions: { label: string; icon: string; onPress: () => void }[] = [
    { label: t('connection.respondHug'), icon: 'heart-outline', onPress: () => send.mutate({ key: 'hug-comfort' }) },
    { label: t('connection.respondEncourage'), icon: 'sunny-outline', onPress: () => send.mutate({ key: 'proud-of-you' }) },
    { label: t('connection.respondNote'), icon: 'mail-outline', onPress: () => router.push('/connect/note-composer') },
    { label: t('connection.respondHelp'), icon: 'help-buoy-outline', onPress: () => send.mutate({ key: 'thinking-of-you', message: 'How can I help today?' }) },
    { label: t('connection.respondSpace'), icon: 'leaf-outline', onPress: () => send.mutate({ key: 'peaceful-day', message: 'Take your time. I am here when you need me.' }) },
    { label: t('connection.respondThoughtful'), icon: 'chatbubble-ellipses-outline', onPress: () => send.mutate({ key: 'heart' }) },
  ];
  return (
    <Stack gap={space.lg}>
      <View style={[styles.moodHero, { backgroundColor: colors.feature.connect }]}>
        <MoodArt mood={m.mood} size={136} label={m.mood} />
        <Stack gap={4} style={{ flex: 1 }}>
          <Text variant="label" color={colors.primaryText}>{t('connection.partnerMoodTitle', { name: partnerName })}</Text>
          <Text variant="display" style={{ fontSize: 34, lineHeight: 40 }}>{t(`moods.${m.mood}`)}</Text>
          <Text variant="caption" muted>{when(m.createdAt)}</Text>
          <PersonLabel name={partnerName} role={partnerRole} size={24} />
        </Stack>
      </View>
      {m.note ? (
        <Surface style={{ backgroundColor: colors.surface }}>
          <Text variant="small" muted>{t('connection.addMoodDetails')}</Text>
          <Text style={{ fontSize: 17, lineHeight: 25 }}>{m.note}</Text>
        </Surface>
      ) : null}
      {m.whatHappened ? (
        <Surface style={{ backgroundColor: colors.surface }}>
          <Text variant="small" muted>{t('connection.whatHappened')}</Text>
          <Text style={{ fontSize: 17, lineHeight: 25 }}>{m.whatHappened}</Text>
        </Surface>
      ) : null}
      {support ? (
        <Surface tone="accentSoft" style={{ gap: 4 }}>
          <Text variant="small" weight="semibold" color={colors.primaryText}>{t('connection.supportFor', { name: partnerName })}</Text>
          <Text>{support.label}</Text>
          {m.supportNote ? <Text variant="small" muted>“{m.supportNote}”</Text> : null}
        </Surface>
      ) : m.supportNote ? (
        <Surface tone="accentSoft" style={{ gap: 4 }}><Text variant="small" weight="semibold" color={colors.primaryText}>{t('connection.supportFor', { name: partnerName })}</Text><Text>{m.supportNote}</Text></Surface>
      ) : null}
      {(m.reactions?.length ?? 0) > 0 ? (
        <Row gap={space.xs} wrap>
          {m.reactions!.map((r) => <Pill key={r.id} tone="surfaceMuted" icon="heart-outline" label={r.message || r.reaction} />)}
        </Row>
      ) : null}
      <Section title={t('connection.gestureReaction')}>
        <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
          {actions.map((a) => (
            <PressableScale key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={a.onPress} style={{ width: '47.5%' }}>
              <Row gap={space.xs} style={[styles.action, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Icon name={a.icon} size={18} color={colors.primaryText} />
                <Text variant="small" weight="semibold" style={{ flex: 1 }} numberOfLines={2}>{a.label}</Text>
              </Row>
            </PressableScale>
          ))}
        </Row>
      </Section>
      <Text variant="caption" muted center>{t('connection.noAlarming')}</Text>
      <Button variant="tertiary" label={t('connection.moodJournal')} onPress={() => router.push('/connect/mood-history')} />
    </Stack>
  );
}

export function MoodHistoryScreen() {
  const { moods } = useMoodDefinitions();
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const history = useQuery({ queryKey: ['moodHistory'], queryFn: () => api.moods.history() });
  const [view, setView] = useState<'timeline' | 'calendar'>('timeline');
  const [filter, setFilter] = useState<string | null>(null);
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MoodEntry | null>(null);
  const now = new Date();
  const [monthOffset, setMonthOffset] = useState(0);
  const monthDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const update = useAction(({ id, visibility }: { id: string; visibility: 'private' | 'shared' }) => api.moods.updateVisibility(id, visibility), {
    invalidate: [['moodHistory'], ['moods'], ['moodPartner'], ['overview']], onDone: () => feedback.light(),
  });
  const remove = useAction((id: string) => api.moods.remove(id), {
    invalidate: [['moodHistory'], ['moods'], ['moodPartner'], ['overview']],
    onDone: () => { setPendingDelete(null); toast({ message: t('common.saved'), tone: 'success' }); },
  });
  const items = useMemo(() => {
    const list = history.data?.items ?? [];
    return list.filter((m) => (!filter || m.mood === filter) && (!dayFilter || (() => { const dt = new Date(m.createdAt); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` === dayFilter; })()));
  }, [history.data, filter, dayFilter]);
  if (history.isLoading) return <Loading layout="cards" />;
  if (history.isError) return <ErrorState message={errorText(history.error)} onRetry={() => void history.refetch()} />;
  const data = history.data!;
  const hue = (key: string) => moods.find((m) => m.key === key)?.hue ?? colors.primary;
  const entryByDay = new Map<string, MoodEntry[]>();
  const localDayKey = (ms: number) => {
    const dt = new Date(ms);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };
  for (const m of data.items) {
    const d = localDayKey(m.createdAt);
    entryByDay.set(d, [...(entryByDay.get(d) ?? []), m]);
  }
  const daysInMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
  const firstWeekday = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1).getDay();
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const usedMoods = [...new Set(data.items.map((m) => m.mood))];
  return (
    <Stack gap={space.lg}>
      <Surface tone="surface" style={{ gap: space.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Stack gap={2}>
            <Text variant="label" muted>{t('connection.weeklySummary')}</Text>
            <Text variant="headline">{t('connection.weeklySummaryLine', { shared: data.weeklySummary.shared, private: data.weeklySummary.private })}</Text>
          </Stack>
          {data.weeklySummary.topMood ? <MoodArt mood={data.weeklySummary.topMood} size={56} label={data.weeklySummary.topMood} /> : null}
        </Row>
        {data.weeklySummary.topMood ? <Text variant="small" muted>{t('connection.topMood')}: {t(`moods.${data.weeklySummary.topMood}`)}</Text> : null}
        <Text variant="caption" muted>{t('connection.noAlarming')}</Text>
      </Surface>
      <Segmented value={view} onChange={setView} options={[{ value: 'timeline', label: t('connection.timelineView') }, { value: 'calendar', label: t('connection.calendarView') }]} />
      {view === 'calendar' ? (
        <Surface style={{ gap: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Button size="sm" variant="tertiary" icon="chevron-back" label={t('common.previousMonth')} onPress={() => setMonthOffset((o) => o - 1)} />
            <Text weight="semibold">{monthDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
            <Button size="sm" variant="tertiary" icon="chevron-forward" label={t('common.nextMonth')} onPress={() => setMonthOffset((o) => o + 1)} />
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} variant="caption" muted center style={{ width: '13.5%' }}>{d}</Text>)}
          </Row>
          <Row wrap style={{ rowGap: space.xs }}>
            {cells.map((day, i) => {
              if (day === null) return <View key={`b${i}`} style={styles.calCell} />;
              const date = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const entries = entryByDay.get(date) ?? [];
              const selected = dayFilter === date;
              return (
                <PressableScale key={date} accessibilityRole="button" accessibilityLabel={`${date}, ${entries.length} check-ins`} onPress={() => setDayFilter(selected ? null : date)} style={styles.calCell}>
                  <View style={[styles.calDay, { backgroundColor: selected ? colors.primarySoft : colors.surfaceMuted, borderColor: selected ? colors.primary : 'transparent' }]}>
                    <Text variant="caption" weight={entries.length ? 'bold' : 'medium'} color={entries.length ? colors.text : colors.textMuted}>{day}</Text>
                    <Row gap={2} style={{ minHeight: 6 }}>
                      {entries.slice(0, 3).map((e, j) => <View key={j} style={[styles.calDot, { backgroundColor: hue(e.mood) }]} />)}
                    </Row>
                  </View>
                </PressableScale>
              );
            })}
          </Row>
          {dayFilter ? <Button size="sm" variant="tertiary" label={`${t('common.clear')} · ${dayFilter}`} onPress={() => setDayFilter(null)} /> : null}
        </Surface>
      ) : null}
      <Row wrap gap={space.xs}>
        {usedMoods.map((key) => <Chip key={key} label={t(`moods.${key}`)} selected={filter === key} onPress={() => setFilter(filter === key ? null : key)} />)}
      </Row>
      {!data.items.length ? <EmptyState art="together" title={t('screens.connect.checkin.emptyTitle')} body={t('screens.connect.checkin.emptyBody')} actionLabel={t('connection.checkIn')} onAction={() => router.push('/connect/checkin')} /> : null}
      {data.items.length && !items.length ? <EmptyState art="empty" title={t('screens.connect.mood-history.emptyTitle')} body={t('screens.connect.checkin.emptyBody')} compact /> : null}
      <Stack gap={space.sm}>
        {items.map((m) => (
          <Surface key={m.id ?? `${m.createdAt}-${m.mood}`} style={{ gap: space.xs }}>
            <Row gap={space.sm} align="flex-start">
              <MoodArt mood={m.mood} size={48} label={t(`moods.${m.mood}`)} />
              <Stack gap={4} style={{ flex: 1 }}>
                <Row gap={space.xs} wrap>
                  <Text weight="semibold">{t(`moods.${m.mood}`)}</Text>
                  <Pill tone={m.visibility === 'private' ? 'surfaceMuted' : 'accentSoft'} icon={m.visibility === 'private' ? 'eye-off-outline' : 'eye-outline'} label={m.visibility === 'private' ? t('connection.private') : t('connection.shared', { name: partnerName })} />
                  {m.intensity ? <Text variant="caption" muted>{String(m.intensity)}</Text> : null}
                </Row>
                {m.note ? <Text variant="small">{m.note}</Text> : null}
                {m.whatHappened ? <Text variant="small" muted>{m.whatHappened}</Text> : null}
                {m.supportPreference ? <Text variant="caption" muted>{supportLabel(m.supportPreference)}{m.supportNote ? ` · “${m.supportNote}”` : ''}</Text> : null}
                <Text variant="caption" muted>{when(m.createdAt)}</Text>
                {(m.reactions?.length ?? 0) > 0 ? <Text variant="caption" muted>{m.reactions!.length} responses from your spouse</Text> : null}
              </Stack>
            </Row>
            <Row gap={space.xs} wrap>
              <Button size="sm" variant="tertiary" icon={m.visibility === 'private' ? 'share-outline' : 'eye-off-outline'} label={t(m.visibility === 'private' ? 'connection.makeShared' : 'connection.makePrivate')} loading={update.isPending} onPress={() => update.mutate({ id: m.id!, visibility: m.visibility === 'private' ? 'shared' : 'private' })} />
              <Button size="sm" variant="tertiary" icon="trash-outline" label={t('connection.removeEntry')} onPress={() => setPendingDelete(m)} />
            </Row>
          </Surface>
        ))}
      </Stack>
      <Button variant="secondary" icon="create-outline" label={t('connection.reflectionsTitle')} onPress={() => router.push('/connect/reflections')} />
      <Dialog visible={Boolean(pendingDelete)} title={t('connection.removeEntry')} body={t('connection.changedMind')} confirmLabel={t('connection.removeEntry')} destructive loading={remove.isPending} onConfirm={() => pendingDelete?.id && remove.mutate(pendingDelete.id)} onClose={() => setPendingDelete(null)} />
    </Stack>
  );
}

export function ReflectionsScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const reflections = useQuery({ queryKey: ['reflections'], queryFn: api.moods.reflections });
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const create = useAction(() => api.moods.createReflection({ body: body.trim(), visibility }), {
    invalidate: [['reflections'], ['moodHistory'], ['timeline']], onDone: () => { setBody(''); feedback.success(); toast({ message: t('connection.moodSavedPrivate'), tone: 'success' }); },
  });
  const update = useAction(({ id, next }: { id: string; next: 'private' | 'shared' }) => api.moods.updateReflection(id, { visibility: next }), {
    invalidate: [['reflections'], ['timeline']], onDone: () => feedback.light(),
  });
  const remove = useAction((id: string) => api.moods.deleteReflection(id), { invalidate: [['reflections'], ['timeline']], onDone: () => setConfirmId(null) });
  if (reflections.isLoading) return <Loading layout="list" />;
  if (reflections.isError) return <ErrorState message={errorText(reflections.error)} onRetry={() => void reflections.refetch()} />;
  const mine = reflections.data?.items ?? [];
  const shared = reflections.data?.shared ?? [];
  return (
    <Stack gap={space.lg}>
      <Surface style={{ gap: space.sm }}>
        <Text variant="heading">{t('connection.writeReflection')}</Text>
        <TextField label={t('connection.reflectionsTitle')} placeholder={t('connection.reflectionPlaceholder')} value={body} onChangeText={setBody} multiline maxLength={4000} style={{ minHeight: 110 }} />
        <Segmented value={visibility} onChange={setVisibility} options={[{ value: 'private', label: t('connection.privateReflection') }, { value: 'shared', label: t('connection.sharedReflection') }]} />
        <Text variant="caption" muted>{visibility === 'private' ? t('connection.privateNote') : t('connection.sharedNote', { name: partnerName })}</Text>
        <Button label={t('common.save')} icon="create-outline" loading={create.isPending} disabled={!body.trim()} onPress={() => create.mutate(undefined)} />
      </Surface>
      <Section title={t('connection.reflectionsTitle')}>
        {!mine.length && !shared.length ? <EmptyState art="memories" title={t('screens.connect.reflections.emptyTitle')} body={t('screens.connect.reflections.emptyBody')} compact /> : null}
        <Stack gap={space.sm}>
          {mine.map((r) => (
            <Surface key={r.id} style={{ gap: space.xs }}>
              <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
                <Pill tone={r.visibility === 'private' ? 'surfaceMuted' : 'accentSoft'} icon={r.visibility === 'private' ? 'eye-off-outline' : 'eye-outline'} label={t(r.visibility === 'private' ? 'connection.privateReflection' : 'connection.sharedReflection')} />
                <Text variant="caption" muted>{when(r.createdAt)}</Text>
              </Row>
              <Text style={{ fontSize: 16, lineHeight: 24 }}>{r.body}</Text>
              <Row gap={space.xs} wrap>
                <Button size="sm" variant="tertiary" icon={r.visibility === 'private' ? 'share-outline' : 'eye-off-outline'} label={t(r.visibility === 'private' ? 'connection.makeShared' : 'connection.makePrivate')} onPress={() => update.mutate({ id: r.id, next: r.visibility === 'private' ? 'shared' : 'private' })} />
                <Button size="sm" variant="tertiary" icon="trash-outline" label={t('common.delete')} onPress={() => setConfirmId(r.id)} />
              </Row>
            </Surface>
          ))}
          {shared.map((r) => (
            <Surface key={r.id} tone="surfaceMuted" style={{ gap: space.xs }}>
              <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
                <Pill tone="accentSoft" icon="people-outline" label={r.userId === me?.user.id ? t('common.you') : t('common.spouse')} />
                <Text variant="caption" muted>{when(r.createdAt)}</Text>
              </Row>
              <Text>{r.body}</Text>
            </Surface>
          ))}
        </Stack>
      </Section>
      <Dialog visible={Boolean(confirmId)} title={t('common.delete')} confirmLabel={t('common.delete')} destructive loading={remove.isPending} onConfirm={() => confirmId && remove.mutate(confirmId)} onClose={() => setConfirmId(null)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, justifyContent: 'space-between' },
  moodOption: { width: '23%', alignItems: 'center', gap: 4, minHeight: 84 },
  moodRing: { padding: 3, borderRadius: radius.pill, borderWidth: 2 },
  selectedMood: { borderRadius: radius.xl, padding: space.md, alignItems: 'center', flexDirection: 'row' },
  moodHero: { borderRadius: radius.xl, padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md },
  action: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.sm, alignItems: 'center', gap: space.xs, minHeight: 72 },
  calCell: { width: '14.28%', alignItems: 'center', paddingVertical: 3 },
  calDay: { width: 40, height: 44, borderRadius: radius.sm, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 2 },
  calDot: { width: 5, height: 5, borderRadius: 3 },
});
