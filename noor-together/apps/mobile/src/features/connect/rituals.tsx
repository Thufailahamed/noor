import { radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import type { RitualCompletion, RitualDefinition } from '@noor-together/types';
import {
  Avatar, Button, CategoryCover, EmptyState, ErrorState, Icon, Loading, Pill, Row, Section, Stack, Surface, Text, TextField, TimeField,
  Toggle, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { PersonLabel, usePeople, when } from './ui';

const periodCategory: Record<string, string> = { morning: 'everyday', evening: 'emotional', weekly: 'marriage' };
const periodEmojiLabel: Record<string, string> = { morning: 'Morning', evening: 'Evening', weekly: 'Weekly' };

export function RitualsScreen() {
  const me = useMe().data;
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const rituals = useQuery({ queryKey: ['rituals'], queryFn: api.rituals.list });
  const history = useQuery({ queryKey: ['ritualHistory'], queryFn: () => api.rituals.history(30) });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [responses, setResponses] = useState<Record<string, Record<string, string>>>({});
  const complete = useAction(({ key, body }: { key: string; body: Record<string, string> }) => api.rituals.complete(key, body), {
    invalidate: [['rituals'], ['ritualHistory'], ['rewards']],
    onDone: () => { feedback.success(); toast({ message: t('connection.ritualDone'), tone: 'success' }); },
  });
  useEffect(() => {
    const first = rituals.data?.items.find((r) => !rituals.data?.today.completions.some((c) => c.ritualKey === r.key && c.userId === me?.user.id));
    if (first && openKey === null) setOpenKey(first.key);
  }, [rituals.data, me?.user.id, openKey]);
  if (rituals.isLoading) return <Loading layout="cards" />;
  if (rituals.isError) return <ErrorState message={errorText(rituals.error)} onRetry={() => void rituals.refetch()} />;
  const items = rituals.data?.items ?? [];
  const today = rituals.data?.today;
  const myCompletion = (key: string): RitualCompletion | undefined => today?.completions.find((c) => c.ritualKey === key && c.userId === me?.user.id);
  const partnerCompletion = (key: string): RitualCompletion | undefined => today?.completions.find((c) => c.ritualKey === key && c.userId !== me?.user.id);
  const historyItems = (history.data?.items ?? []).slice(0, 12);
  return (
    <Stack gap={space.lg}>
      <Row gap={space.sm} align="flex-start" style={[styles.note, { backgroundColor: colors.feature.connect }]}>
        <Icon name="leaf-outline" size={20} color={colors.primaryText} />
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="small" weight="semibold">{t('connection.ritualsTitle')}</Text>
          <Text variant="small" muted>{t('connection.noPressure')}</Text>
        </Stack>
        <Button size="sm" variant="secondary" icon="settings-outline" label={t('common.save')} onPress={() => router.push('/connect/ritual-settings')} />
      </Row>
      <Row gap={space.xs}>
        <Button size="sm" variant="secondary" icon="add-outline" label={t('connection.addCustomRitual')} onPress={() => router.push('/connect/ritual-editor')} />
        <Button size="sm" variant="tertiary" icon="settings-outline" label={t('connection.ritualSettings')} onPress={() => router.push('/connect/ritual-settings')} />
      </Row>
      {!items.length ? <EmptyState art="calendar" title={t('screens.connect.rituals.emptyTitle')} body={t('connection.noPressure')} /> : null}
      {items.map((r: RitualDefinition) => {
        const mine = myCompletion(r.key);
        const theirs = partnerCompletion(r.key);
        const open = openKey === r.key;
        const draft = responses[r.key] ?? {};
        return (
          <Surface key={r.key} style={{ gap: space.sm }} padded={false}>
            <Stack gap={space.xs} style={{ padding: space.md }}>
              <Row gap={space.sm} align="flex-start">
                <CategoryCover category={periodCategory[r.period] ?? 'everyday'} width={72} height={72} />
                <Stack gap={3} style={{ flex: 1 }}>
                  <Row gap={space.xs} wrap>
                    <Text variant="cardTitle">{r.title}</Text>
                    <Pill tone="surfaceMuted" label={periodEmojiLabel[r.period] ?? r.period} />
                    {r.enabled ? <Pill tone="accentSoft" icon="notifications-outline" label={t('connection.ritualReminder')} /> : null}
                    {r.custom ? <Pill tone="rewardSoft" icon="heart-outline" label={t('connection.ritualsCustom')} /> : null}
                  </Row>
                  <Text variant="small" muted>{r.description}</Text>
                  <Row gap={space.sm}>
                    <Row gap={4}><Avatar name={myName} size={20} role={myRole} ring={false} /><Icon name={mine ? 'checkmark-circle' : 'ellipse-outline'} size={15} color={mine ? colors.success : colors.textSubtle} /><Text variant="caption" muted>{t('common.you')}</Text></Row>
                    <Row gap={4}><Avatar name={partnerName} size={20} role={partnerRole} ring={false} /><Icon name={theirs ? 'checkmark-circle' : 'ellipse-outline'} size={15} color={theirs ? colors.success : colors.textSubtle} /><Text variant="caption" muted>{partnerName}</Text></Row>
                  </Row>
                </Stack>
              </Row>
              <Row gap={space.xs}>
                <Button size="sm" variant={open ? 'tertiary' : 'secondary'} icon={open ? 'chevron-up' : 'chevron-down'} label={open ? t('common.close') : mine ? t('connection.ritualDone') : t('connection.ritualSteps')} onPress={() => setOpenKey(open ? null : r.key)} />
                {r.custom ? <Button size="sm" variant="tertiary" icon="create-outline" label={t('connection.editRitual')} onPress={() => router.push(`/connect/ritual-editor?key=${r.key}`)} /> : null}
              </Row>
            </Stack>
            {open ? (
              <Stack gap={space.sm} style={[styles.body, { borderTopColor: colors.border }]}>
                {mine ? (
                  <Stack gap={space.xs}>
                    {r.steps.map((s) => mine.responses[s.key] ? (
                      <Stack key={s.key} gap={2}>
                        <Text variant="caption" weight="semibold" muted>{s.label}</Text>
                        <Text>{mine.responses[s.key]}</Text>
                      </Stack>
                    ) : null)}
                    <Text variant="caption" muted>{t('connection.ritualDone')} · {when(mine.completedAt, { hour: '2-digit', minute: '2-digit' })}</Text>
                  </Stack>
                ) : (
                  <>
                    {r.steps.map((s) => (
                      <TextField key={s.key} label={s.label} placeholder={s.placeholder} value={draft[s.key] ?? ''} onChangeText={(v) => setResponses((prev) => ({ ...prev, [r.key]: { ...(prev[r.key] ?? {}), [s.key]: v } }))} multiline maxLength={1000} />
                    ))}
                    <Button label={t('connection.completeRitual')} icon="checkmark-outline" loading={complete.isPending} disabled={!Object.values(draft).some((v) => v.trim())} onPress={() => complete.mutate({ key: r.key, body: Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)) })} />
                  </>
                )}
                {theirs && !mine ? <Text variant="caption" muted>{t('connection.ritualDone')} · {partnerName}</Text> : null}
              </Stack>
            ) : null}
          </Surface>
        );
      })}
      {historyItems.length ? (
        <Section title={t('connection.ritualsHistory')}>
          <Stack gap={space.xs}>
            {historyItems.map((h) => (
              <Surface key={h.id} style={{ gap: 4 }}>
                <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
                  <PersonLabel name={h.userId === me?.user.id ? myName : partnerName} role={h.userId === me?.user.id ? myRole : partnerRole} size={22} />
                  <Text variant="caption" muted>{formatDate(h.localDate, { weekday: 'short', day: 'numeric', month: 'short' })}</Text>
                </Row>
                <Text variant="small" muted>{Object.values(h.responses).filter(Boolean).slice(0, 2).join(' · ')}</Text>
              </Surface>
            ))}
          </Stack>
        </Section>
      ) : null}
    </Stack>
  );
}

export function RitualSettingsScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const rituals = useQuery({ queryKey: ['rituals'], queryFn: api.rituals.list });
  const [draft, setDraft] = useState<Record<string, { enabled: boolean; reminderMinute: number | null }>>({});
  useEffect(() => {
    if (!rituals.data) return;
    setDraft(Object.fromEntries(rituals.data.items.map((r) => [r.key, { enabled: Boolean(r.enabled), reminderMinute: r.reminderMinute ?? null }])));
  }, [rituals.data]);
  const save = useAction(({ key, body }: { key: string; body: { enabled: boolean; reminderMinute: number | null } }) => api.rituals.settings(key, body), {
    invalidate: [['rituals']], onDone: () => toast({ message: t('connection.settingsSaved'), tone: 'success' }),
  });
  if (rituals.isLoading) return <Loading layout="cards" />;
  if (rituals.isError) return <ErrorState message={errorText(rituals.error)} onRetry={() => void rituals.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <Text variant="small" muted>{t('connection.noPressure')}</Text>
      {(rituals.data?.items ?? []).map((r) => {
        const value = draft[r.key] ?? { enabled: false, reminderMinute: null };
        return (
          <Surface key={r.key} style={{ gap: space.sm }}>
            <Row gap={space.sm}>
              <Icon name={r.icon ?? 'leaf-outline'} size={22} color={colors.primaryText} />
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="cardTitle">{r.title}</Text>
                <Text variant="small" muted>{r.description}</Text>
              </Stack>
            </Row>
            <Toggle label={t('connection.ritualEnable')} value={value.enabled} onChange={(enabled) => setDraft((d) => ({ ...d, [r.key]: { ...value, enabled } }))} />
            <TimeField label={t('connection.ritualReminderTime')} value={value.reminderMinute} onChange={(minute) => setDraft((d) => ({ ...d, [r.key]: { ...value, reminderMinute: minute } }))} />
            <Button size="sm" variant="secondary" label={t('connection.saveRitualSettings')} loading={save.isPending} disabled={value.enabled && value.reminderMinute === null} onPress={() => save.mutate({ key: r.key, body: value })} />
          </Surface>
        );
      })}
      <Button variant="secondary" label={t('connection.ritualsTitle')} onPress={() => router.push('/connect/rituals')} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  note: { borderRadius: radius.xl, padding: space.md, flexDirection: 'row', alignItems: 'center' },
  body: { paddingHorizontal: space.md, paddingBottom: space.md, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth * 2, gap: space.sm },
});
