import { radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import type { ConnectionEvent, ConnectionSettings } from '@noor-together/types';
import {
  Button, CategoryCover, Chip, Dialog, EmptyState, ErrorState, Icon, Loading, Pill, Row, SearchField, Section, Select, Stack,
  Surface, Text, TimeField, Toggle, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { contentSensitivityOptions, usePeople, when } from './ui';

const kindMeta: Record<string, { icon: string; category: string; label: string }> = {
  question_revealed: { icon: 'heart-circle-outline', category: 'love', label: 'Question revealed' },
  question_skipped: { icon: 'refresh-outline', category: 'everyday', label: 'Question skipped' },
  question_conversation: { icon: 'chatbubbles-outline', category: 'communication', label: 'Conversation continued' },
  mood_shared: { icon: 'rose-outline', category: 'emotional', label: 'Shared a mood' },
  mood_response: { icon: 'heart-outline', category: 'emotional', label: 'Mood response' },
  reflection_shared: { icon: 'create-outline', category: 'deep', label: 'Shared a reflection' },
  love_note_sent: { icon: 'mail-outline', category: 'love', label: 'Sent a letter' },
  letter_opened: { icon: 'mail-open-outline', category: 'love', label: 'Opened a letter' },
  interaction_sent: { icon: 'gift-outline', category: 'love', label: 'Sent a gesture' },
  interaction_reacted: { icon: 'happy-outline', category: 'love', label: 'Responded to a gesture' },
  appreciation_sent: { icon: 'flower-outline', category: 'gratitude', label: 'Shared appreciation' },
  future_letter_scheduled: { icon: 'hourglass-outline', category: 'future', label: 'Scheduled a future letter' },
  future_letter_delivered: { icon: 'mail-unread-outline', category: 'future', label: 'Future letter arrived' },
  future_letter_opened: { icon: 'mail-open-outline', category: 'future', label: 'Opened a future letter' },
  journey_started: { icon: 'footsteps-outline', category: 'growth', label: 'Started a journey' },
  journey_activity_completed: { icon: 'checkmark-circle-outline', category: 'growth', label: 'Completed a journey activity' },
  journey_activity_skipped: { icon: 'play-skip-forward-outline', category: 'growth', label: 'Skipped a journey activity' },
  journey_completed: { icon: 'trophy-outline', category: 'marriage', label: 'Completed a journey' },
  ritual_completed: { icon: 'leaf-outline', category: 'everyday', label: 'Completed a ritual' },
  preference_shared: { icon: 'people-outline', category: 'marriage', label: 'Shared a preference' },
  memory_saved: { icon: 'bookmark-outline', category: 'memories', label: 'Saved a memory' },
  postcard_sent: { icon: 'image-outline', category: 'fun', label: 'Sent a postcard' }, postcard_opened: { icon: 'mail-open-outline', category: 'future', label: 'Opened a postcard' },
  voice_letter_sent: { icon: 'mic-outline', category: 'love', label: 'Sent a voice letter' }, drawing_sent: { icon: 'brush-outline', category: 'love', label: 'Sent a drawing' },
  open_when_sent: { icon: 'mail-unread-outline', category: 'future', label: 'Wrote an Open When letter' }, open_when_opened: { icon: 'mail-open-outline', category: 'future', label: 'Opened an Open When letter' },
  date_idea_suggested: { icon: 'calendar-outline', category: 'fun', label: 'Suggested a date idea' }, date_idea_completed: { icon: 'checkmark-circle-outline', category: 'fun', label: 'Completed a date idea' },
  recap_saved: { icon: 'bookmark-outline', category: 'memories', label: 'Saved a monthly recap' },
};

function sourceTypeFor(kind: string): 'question' | 'love_note' | 'appreciation' | 'journey' | 'interaction' | null {
  if (kind.startsWith('question_revealed') || kind === 'question_conversation') return 'question';
  if (kind === 'love_note_sent' || kind === 'letter_opened') return 'love_note';
  if (kind === 'appreciation_sent') return 'appreciation';
  if (kind.startsWith('journey_')) return 'journey';
  if (kind.startsWith('interaction_')) return 'interaction';
  return null;
}

const filters: { value: string; label: string }[] = [
  { value: '', label: 'All' }, { value: 'question', label: 'Questions' }, { value: 'love_note', label: 'Letters' },
  { value: 'letter', label: 'Opened' }, { value: 'interaction', label: 'Gestures' }, { value: 'appreciation', label: 'Appreciation' },
  { value: 'mood', label: 'Moods' }, { value: 'journey', label: 'Journeys' }, { value: 'ritual', label: 'Rituals' }, { value: 'future_letter', label: 'Future letters' },
];

export function TimelineScreen() {
  const me = useMe().data;
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const { colors } = useTheme();
  const toast = useToast();
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const timeline = useQuery({ queryKey: ['timeline', filter, search, savedOnly], queryFn: () => api.connection.timeline({ kind: filter || undefined, search: search.trim() || undefined, saved: savedOnly ? '1' : undefined, limit: 40 }) });
  const memories = useQuery({ queryKey: ['memories'], queryFn: api.connection.memories });
  const [saving, setSaving] = useState<ConnectionEvent | null>(null);
  const [memoryTitle, setMemoryTitle] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);
  const save = useAction(async () => {
    if (!saving || !saving.refId) return;
    const sourceType = sourceTypeFor(saving.kind);
    if (!sourceType) return;
    await api.connection.saveMemory({ sourceType, sourceId: saving.refId, title: memoryTitle.trim() || saving.title || 'A shared moment' });
  }, {
    invalidate: [['timeline'], ['memories']],
    onDone: () => { setSaving(null); setMemoryTitle(''); toast({ message: t('connection.memorySaved'), tone: 'success' }); },
  });
  const remove = useAction((id: string) => api.connection.deleteMemory(id), { invalidate: [['memories'], ['timeline']], onDone: () => { setRemoving(null); toast({ message: t('connection.memoryRemoved'), tone: 'success' }); } });
  const items = timeline.data?.items ?? [];
  const grouped: { day: string; items: ConnectionEvent[] }[] = [];
  for (const item of items) {
    const day = formatDate(item.createdAt, { weekday: 'long', day: 'numeric', month: 'long' });
    const last = grouped[grouped.length - 1];
    if (last?.day === day) last.items.push(item); else grouped.push({ day, items: [item] });
  }
  return (
    <Stack gap={space.lg}>
      <SearchField value={search} onChangeText={setSearch} placeholder={t('connection.timelineSearch')} />
      <Row wrap gap={space.xs}>
        {filters.map((f) => <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />)}
        <Chip label={t('connection.timelineFavorites')} icon="bookmark-outline" selected={savedOnly} onPress={() => setSavedOnly(!savedOnly)} />
      </Row>
      {(timeline.data?.monthlyHighlights.length ?? 0) > 0 ? (
        <Section title={t('connection.timelineHighlights')}>
          <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
            {timeline.data!.monthlyHighlights.map((m) => (
              <Surface key={m.month} style={{ width: '31%', gap: 2 }} tone="surface">
                <Text variant="label" muted>{m.month}</Text>
                <Text variant="headline">{m.total}</Text>
                <Text variant="caption" muted numberOfLines={1}>{Object.entries(m.kinds).sort((a, b) => b[1] - a[1])[0]?.[0].replaceAll('_', ' ')}</Text>
              </Surface>
            ))}
          </Row>
        </Section>
      ) : null}
      {timeline.isLoading ? <Loading layout="list" /> : timeline.isError ? <ErrorState message={errorText(timeline.error)} onRetry={() => void timeline.refetch()} /> : !items.length ? (
        <EmptyState art="memories" title={t('connection.timelineEmpty')} body={search ? t('screens.connect.saved.emptyBody') : t('screens.connect.history.emptyBody')} actionLabel={t('screens.connect.question.title')} onAction={() => router.push('/connect/question')} />
      ) : (
        <Stack gap={space.lg}>
          {grouped.map((g) => (
            <Stack key={g.day} gap={space.sm}>
              <Text variant="label" muted>{g.day}</Text>
              {g.items.map((e) => {
                const meta = kindMeta[e.kind] ?? { icon: 'sparkles-outline', category: 'everyday', label: e.kind.replaceAll('_', ' ') };
                const canSave = Boolean(e.refId) && Boolean(sourceTypeFor(e.kind));
                return (
                  <Surface key={e.id} style={{ gap: space.xs }}>
                    <Row gap={space.sm} align="flex-start">
                      <CategoryCover category={meta.category} width={56} height={56} />
                      <Stack gap={2} style={{ flex: 1 }}>
                        <Text weight="semibold">{e.title ?? meta.label}</Text>
                        {e.detail ? <Text variant="small" muted>{e.detail}</Text> : null}
                        <Row gap={space.xs} wrap>
                          {e.actorId ? <Text variant="caption" muted>{e.actorId === me?.user.id ? myName : partnerName} · </Text> : null}
                          <Text variant="caption" muted>{when(e.createdAt, { hour: '2-digit', minute: '2-digit' })}</Text>
                          {e.saved ? <Pill tone="rewardSoft" icon="bookmark" label={t('connection.memoriesTitle')} /> : null}
                        </Row>
                      </Stack>
                      {canSave && !e.saved ? <Icon name="bookmark-outline" size={19} color={colors.textMuted} /> : null}
                    </Row>
                    {canSave && !e.saved ? (
                      <Button size="sm" variant="tertiary" icon="bookmark-outline" label={t('connection.memorySaved')} onPress={() => { setSaving(e); setMemoryTitle(e.title ?? meta.label); }} />
                    ) : null}
                  </Surface>
                );
              })}
            </Stack>
          ))}
        </Stack>
      )}
      <Section title={t('connection.memoriesTitle')}>
        {memories.isLoading ? <Loading layout="list" /> : !(memories.data?.items.length ?? 0) ? <Text variant="small" muted>{t('screens.connect.timeline.emptyBody')}</Text> : (
          <Stack gap={space.xs}>
            {memories.data!.items.map((m) => (
              <Surface key={m.id} style={{ gap: 4 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text weight="semibold" style={{ flex: 1 }}>{m.title}</Text>
                  <Button size="sm" variant="tertiary" icon="trash-outline" label={t('common.delete')} onPress={() => setRemoving(m.id)} />
                </Row>
                {m.note ? <Text variant="small" muted>{m.note}</Text> : null}
                <Text variant="caption" muted>{when(m.createdAt)}</Text>
              </Surface>
            ))}
          </Stack>
        )}
      </Section>
      <Row gap={space.xs}>
        <Button size="sm" variant="secondary" icon="notifications-outline" label={t('connection.notificationSettings')} onPress={() => router.push('/connect/notification-settings')} style={{ flex: 1 }} />
        <Button size="sm" variant="secondary" icon="lock-closed-outline" label={t('connection.privacyTitle')} onPress={() => router.push('/connect/privacy')} style={{ flex: 1 }} />
      </Row>
      <Dialog visible={Boolean(saving)} title={t('connection.memorySaved')} confirmLabel={t('connection.memorySaved')} loading={save.isPending} onConfirm={() => save.mutate(undefined)} onClose={() => setSaving(null)}>
        <Text variant="small" muted>{t('connection.memoryTitle')}</Text>
        <Surface style={{ padding: space.sm }}><Text>{memoryTitle}</Text></Surface>
      </Dialog>
      <Dialog visible={Boolean(removing)} title={t('connection.memoryRemoved')} confirmLabel={t('common.delete')} destructive loading={remove.isPending} onConfirm={() => removing && remove.mutate(removing)} onClose={() => setRemoving(null)} />
    </Stack>
  );
}

const notificationCats = ['partner_answer', 'answers_ready', 'love_note', 'interaction', 'appreciation', 'mood', 'future_letter', 'message', 'connection', 'together', 'postcard', 'voice_letter', 'open_when', 'date_idea', 'studio', 'daily_question', 'ritual', 'journey'];

function useConnectionSettings() {
  return useQuery({ queryKey: ['connectionSettings'], queryFn: api.connection.settings });
}

export function NotificationSettingsScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const q = useConnectionSettings();
  const [local, setLocal] = useState<ConnectionSettings | null>(null);
  useEffect(() => { if (q.data) setLocal(q.data); }, [q.data]);
  const update = useAction((patch: Record<string, unknown>) => api.connection.updateSettings(patch), {
    invalidate: [['connectionSettings']], onDone: () => feedback.light(),
  });
  if (q.isLoading || !local) return q.isError ? <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} /> : <Loading layout="cards" />;
  return (
    <Stack gap={space.lg}>
      <Row gap={space.sm} align="flex-start" style={[styles.note, { backgroundColor: colors.primarySoft }]}>
        <Icon name="notifications-outline" size={19} color={colors.primaryText} />
        <Text variant="small" muted style={{ flex: 1 }}>{t('connection.notificationHint')} {t('connection.noPressure')}</Text>
      </Row>
      <Section title={t('connection.notificationSettings')}>
        <Stack gap={space.xs}>
          {notificationCats.map((cat) => (
            <Surface key={cat} style={{ paddingVertical: space.xs }}>
              <Toggle label={t(`notificationCategories.${cat}`)} value={Boolean(local.notifications[cat])} disabled={update.isPending}
                onChange={(enabled) => { setLocal({ ...local, notifications: { ...local.notifications, [cat]: enabled } }); update.mutate({ category: cat, enabled }); }} />
            </Surface>
          ))}
        </Stack>
      </Section>
      <Section title={t('connection.quietHours')}>
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TimeField label={t('connection.quietStart')} value={local.quietStart} onChange={(v) => setLocal({ ...local, quietStart: v })} /></View>
          <View style={{ flex: 1 }}><TimeField label={t('connection.quietEnd')} value={local.quietEnd} onChange={(v) => setLocal({ ...local, quietEnd: v })} /></View>
        </Row>
        <Button size="sm" variant="secondary" label={t('connection.saveSettings')} loading={update.isPending} onPress={() => update.mutate({ quietStart: local.quietStart, quietEnd: local.quietEnd })} />
      </Section>
      <Section title={t('connection.privacyTitle')}>
        <Surface style={{ gap: space.xs }}>
          <Toggle label={t('connection.lockPrivacy')} hint={t('connection.lockPrivacyHint')} value={local.notifyPrivacy} onChange={(v) => { setLocal({ ...local, notifyPrivacy: v }); update.mutate({ notifyPrivacy: v }); }} />
          <Toggle label={t('connection.readReceipts')} hint={t('connection.readReceiptsHint')} value={local.readReceipts} onChange={(v) => { setLocal({ ...local, readReceipts: v }); update.mutate({ readReceipts: v }); }} />
        </Surface>
      </Section>
      <Text variant="caption" muted center>{t('connection.sharedNote', { name: partnerName })}</Text>
      <Button variant="secondary" icon="lock-closed-outline" label={t('connection.privacyTitle')} onPress={() => router.push('/connect/privacy')} />
    </Stack>
  );
}

const timeZones = ['UTC', 'Africa/Cairo', 'Africa/Lagos', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Colombo', 'Asia/Dubai', 'Asia/Jakarta', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Kuala_Lumpur', 'Asia/Riyadh', 'Australia/Sydney', 'Europe/Istanbul', 'Europe/London', 'Europe/Paris'];

export function PrivacySettingsScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['connectionPrivacy'], queryFn: api.connection.privacy });
  const [local, setLocal] = useState<ConnectionSettings | null>(null);
  useEffect(() => { if (q.data?.settings) setLocal(q.data.settings); }, [q.data]);
  const save = useAction((patch: Record<string, unknown>) => api.connection.updateSettings(patch), {
    invalidate: [['connectionPrivacy'], ['connectionSettings']],
    onDone: () => { feedback.success(); toast({ message: t('connection.settingsSaved'), tone: 'success' }); },
  });
  if (q.isLoading || !local) return q.isError ? <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} /> : <Loading layout="cards" />;
  const policy = (q.data?.policy ?? {}) as Record<string, unknown>;
  const policyLines: [string, string][] = [
    [t('connection.privateByDefault'), String(policy.privateByDefault ? t('connection.privateByDefaultList') : '')],
    [t('connection.sharedAuthorized'), String(policy.sharedAuthorized ? t('connection.sharedAuthorizedList') : '')],
    ['Encryption', String(policy.endToEndEncryption === false ? t('connection.noE2ee') : policy.endToEndEncryption ?? t('connection.noE2ee'))],
    [t('connection.privacyTitle'), String(policy.adminAccessToPrivateContent === false ? t('connection.adminNoPrivate') : '')],
    ['AI', String(policy.aiProcessingOfPrivateContent === false ? t('connection.aiNoPrivate') : '')],
    [t('connection.unlinkTitle'), String(policy.unlinkBehavior ?? t('connection.unlinkBehavior'))],
  ];
  const zones = local.coupleTimeZone && !timeZones.includes(local.coupleTimeZone) ? [local.coupleTimeZone, ...timeZones] : timeZones;
  return (
    <Stack gap={space.lg}>
      <Text variant="small" muted>{t('connection.privacyIntro')}</Text>
      <Section title={t('connection.shareWith')}>
        <Surface style={{ gap: space.xs }}>
          <Toggle label={t('connection.lockPrivacy')} hint={t('connection.lockPrivacyHint')} value={local.notifyPrivacy} onChange={(v) => setLocal({ ...local, notifyPrivacy: v })} />
          <Toggle label={t('connection.readReceipts')} hint={t('connection.readReceiptsHint')} value={local.readReceipts} onChange={(v) => setLocal({ ...local, readReceipts: v })} />
          <Toggle label={t('connection.sharedNote', { name: partnerName })} value={local.shareMood} onChange={(v) => setLocal({ ...local, shareMood: v })} />
        </Surface>
      </Section>
      <Select label={t('connection.sensitivity')} value={local.contentSensitivity} options={contentSensitivityOptions} onChange={(v) => setLocal({ ...local, contentSensitivity: v })} />
      <Select label={t('connection.timezoneTitle')} value={local.coupleTimeZone ?? local.userTimeZone ?? 'UTC'} options={zones.map((z) => ({ value: z, label: z.replace(/_/g, ' ') }))} onChange={(v) => setLocal({ ...local, coupleTimeZone: v })} />
      <Text variant="caption" muted>{t('connection.timezoneHint')}</Text>
      <Button label={t('connection.saveSettings')} loading={save.isPending} onPress={() => save.mutate({ notifyPrivacy: local.notifyPrivacy, readReceipts: local.readReceipts, shareMood: local.shareMood, contentSensitivity: local.contentSensitivity, coupleTimeZone: local.coupleTimeZone })} />
      <Section title={t('connection.privacyTitle')}>
        <Stack gap={space.sm}>
          {policyLines.filter(([, body]) => body.trim()).map(([title, body]) => (
            <Surface key={title} style={{ gap: 4 }}>
              <Row gap={space.xs}><Icon name="shield-checkmark-outline" size={16} color={colors.primaryText} /><Text variant="small" weight="semibold">{title}</Text></Row>
              <Text variant="small" muted>{body}</Text>
            </Surface>
          ))}
          <Surface tone="dangerSoft" style={{ gap: 4 }}>
            <Row gap={space.xs}><Icon name="life-buoy-outline" size={16} color={colors.danger} /><Text variant="small" weight="semibold" color={colors.danger}>{t('connection.safetyNote')}</Text></Row>
          </Surface>
        </Stack>
      </Section>
      <Row gap={space.xs}>
        <Button size="sm" variant="secondary" icon="notifications-outline" label={t('connection.notificationSettings')} onPress={() => router.push('/connect/notification-settings')} style={{ flex: 1 }} />
        <Button size="sm" variant="secondary" icon="download-outline" label={t('screens.settings.data.title')} onPress={() => router.push('/settings/data')} style={{ flex: 1 }} />
      </Row>
      <Button variant="outline" icon="people-outline" label={t('screens.settings.relationship.title')} onPress={() => router.push('/settings/relationship')} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  note: { borderRadius: radius.xl, padding: space.md, flexDirection: 'row', alignItems: 'flex-start' },
});
