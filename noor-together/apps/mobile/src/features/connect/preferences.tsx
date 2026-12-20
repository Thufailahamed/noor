import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import type { PreferenceCategory, PreferenceProfile, PreferenceQuestion, UserRelationshipPreference } from '@noor-together/types';
import {
  Button, CategoryCover, Chip, Dialog, EmptyState, ErrorState, Icon, IconButton, Loading, Pill, Row, Section, Select, Stack, Surface,
  Text, TextField, Toggle, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { PersonLabel, usePeople } from './ui';

function PreferenceForm({ profile, editing, onDone }: { profile: PreferenceProfile; editing?: UserRelationshipPreference | null; onDone: () => void }) {
  const { colors } = useTheme();
  const toast = useToast();
  const [categoryKey, setCategoryKey] = useState(editing?.categoryKey ?? profile.categories[0]?.key ?? 'words');
  const [preferenceKey, setPreferenceKey] = useState<string | null>(editing?.preferenceKey ?? null);
  const [title, setTitle] = useState(editing?.title ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [importance, setImportance] = useState(editing?.importance ?? 3);
  const [shared, setShared] = useState(editing?.shared ?? false);
  const defs = profile.definitions.filter((d) => d.categoryKey === categoryKey);
  const partnerName = usePeople(useMe().data).partnerName;
  const save = useAction(async () => {
    const payload = { categoryKey, preferenceKey, title: title.trim() || undefined, description: description.trim() || null, importance, shared };
    if (editing) await api.preferences.update(editing.id, { ...payload, title: title.trim() || editing.title });
    else await api.preferences.add(payload);
  }, {
    invalidate: [['preferences'], ['sharedPreferences'], ['preferenceSuggestions'], ['timeline']],
    onDone: () => { toast({ message: t('connection.preferenceSaved'), tone: 'success' }); onDone(); },
  });
  const chosenDef = defs.find((d) => d.key === preferenceKey);
  return (
    <Stack gap={space.sm}>
      <Row wrap gap={space.xs}>
        {profile.categories.map((c) => (
          <Chip key={c.key} label={c.title} selected={categoryKey === c.key} onPress={() => { setCategoryKey(c.key); setPreferenceKey(null); if (!editing) { setTitle(''); setDescription(''); } }} />
        ))}
      </Row>
      <Row wrap gap={space.xs}>
        {defs.map((d) => (
          <Chip key={d.key} label={d.title} selected={preferenceKey === d.key} onPress={() => {
            const next = preferenceKey === d.key ? null : d.key;
            setPreferenceKey(next);
            if (next) { setTitle(d.title); setDescription(d.description || ''); }
          }} />
        ))}
      </Row>
      <TextField label={t('connection.preferenceOwnWords')} placeholder={t('connection.preferenceOwnPlaceholder')} value={title} onChangeText={setTitle} maxLength={120} />
      <TextField label={t('connection.addPreference')} placeholder={t('connection.preferenceOwnPlaceholder')} value={description} onChangeText={setDescription} multiline maxLength={600} />
      <Stack gap={space.xs}>
        <Text variant="small" weight="semibold">{t('connection.preferenceImportance')}</Text>
        <Row gap={space.xs}>
          {[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={'•'.repeat(n)} selected={importance === n} onPress={() => setImportance(n)} />)}
        </Row>
      </Stack>
      <Toggle label={t('connection.sharePreference', { name: partnerName })} value={shared} onChange={setShared} />
      <Button label={t('connection.savePreference')} icon="checkmark-outline" loading={save.isPending} disabled={!title.trim()} onPress={() => save.mutate(undefined)} />
      <Button variant="tertiary" label={t('common.cancel')} onPress={onDone} />
    </Stack>
  );
}

export function PreferencesHomeScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors } = useTheme();
  const toast = useToast();
  const profile = useQuery({ queryKey: ['preferences'], queryFn: api.preferences.profile });
  const suggestions = useQuery({ queryKey: ['preferenceSuggestions'], queryFn: api.preferences.suggestions });
  const [editing, setEditing] = useState<UserRelationshipPreference | null | 'new'>(null);
  const [removing, setRemoving] = useState<UserRelationshipPreference | null>(null);
  const remove = useAction((id: string) => api.preferences.remove(id), {
    invalidate: [['preferences'], ['sharedPreferences'], ['preferenceSuggestions'], ['timeline']], onDone: () => { setRemoving(null); toast({ message: t('connection.settingsSaved'), tone: 'success' }); },
  });
  if (profile.isLoading) return <Loading layout="cards" />;
  if (profile.isError || !profile.data) return <ErrorState message={errorText(profile.error)} onRetry={() => void profile.refetch()} />;
  const p = profile.data;
  const catName = (key: string) => p.categories.find((c) => c.key === key)?.title ?? key;
  return (
    <Stack gap={space.lg}>
      <Row gap={space.sm} align="flex-start" style={[styles.note, { backgroundColor: colors.feature.connect }]}>
        <Icon name="heart-circle-outline" size={20} color={colors.primaryText} />
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="small" weight="semibold">{t('connection.preferencesTitle')}</Text>
          <Text variant="small" muted>{t('connection.preferencesIntro')}</Text>
          <Text variant="caption" muted>{t('connection.noScoreNote')}</Text>
        </Stack>
      </Row>
      <Row gap={space.sm}>
        <Button size="md" variant="secondary" icon="compass-outline" label={t('connection.preferenceDiscovery')} onPress={() => router.push('/connect/preference-discovery')} style={{ flex: 1 }} />
        <Button size="md" variant="secondary" icon="people-outline" label={t('connection.sharedPreferences', { name: partnerName })} onPress={() => router.push('/connect/shared-preferences')} style={{ flex: 1 }} />
      </Row>
      {editing ? (
        <Surface style={{ gap: space.sm }}>
          <Text variant="heading">{editing === 'new' ? t('connection.addPreference') : t('connection.preferencesTitle')}</Text>
          <PreferenceForm profile={p} editing={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />
        </Surface>
      ) : (
        <Button icon="add-outline" label={t('connection.addPreference')} onPress={() => setEditing('new')} />
      )}
      <Section title={t('connection.myPreferences')}>
        {!p.preferences.length ? <EmptyState art="discover" title={t('screens.connect.relationship-preferences.emptyTitle')} body={t('connection.preferencesIntro')} compact /> : (
          <Stack gap={space.sm}>
            {p.preferences.map((pref) => (
              <Surface key={pref.id} style={{ gap: space.xs }}>
                <Row gap={space.sm} align="flex-start">
                  <CategoryCover category={pref.categoryKey === 'words' ? 'love' : pref.categoryKey === 'time' ? 'everyday' : pref.categoryKey === 'gifts' ? 'gratitude' : pref.categoryKey === 'support' ? 'marriage' : pref.categoryKey === 'affection' ? 'newlywed' : pref.categoryKey === 'activities' ? 'fun' : pref.categoryKey === 'reassurance' ? 'emotional' : 'growth'} width={62} height={62} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text weight="semibold">{pref.title}</Text>
                    <Text variant="caption" muted>{catName(pref.categoryKey)} · {t('connection.preferenceImportance')} {'•'.repeat(pref.importance)}</Text>
                    {pref.description ? <Text variant="small">{pref.description}</Text> : null}
                    <Row gap={space.xs} wrap>
                      <Pill tone={pref.shared ? 'accentSoft' : 'surfaceMuted'} icon={pref.shared ? 'people-outline' : 'lock-closed-outline'} label={pref.shared ? t('connection.shared') : t('connection.private')} />
                    </Row>
                  </Stack>
                  <Row gap={0}>
                    <IconButton icon="create-outline" size={34} label={t('connection.editLetter')} onPress={() => setEditing(pref)} />
                    <IconButton icon="trash-outline" size={34} label={t('common.delete')} onPress={() => setRemoving(pref)} />
                  </Row>
                </Row>
              </Surface>
            ))}
          </Stack>
        )}
      </Section>
      {(suggestions.data?.items.length ?? 0) > 0 ? (
        <Section title={t('connection.suggestions')}>
          <Stack gap={space.xs}>
            {suggestions.data!.items.map((s) => (
              <Surface key={s.categoryKey} style={{ gap: 4 }}>
                <Text variant="small" weight="semibold">{s.title}</Text>
                {s.suggestions.map((idea) => (
                  <Row key={idea} gap={space.xs} align="flex-start"><Icon name="sparkles-outline" size={14} color={colors.primaryText} /><Text variant="small" style={{ flex: 1 }}>{idea}</Text></Row>
                ))}
              </Surface>
            ))}
          </Stack>
        </Section>
      ) : null}
      <Dialog visible={Boolean(removing)} title={t('common.delete')} confirmLabel={t('common.delete')} destructive loading={remove.isPending} onConfirm={() => removing && remove.mutate(removing.id)} onClose={() => setRemoving(null)} />
    </Stack>
  );
}

export function PreferenceDiscoveryScreen() {
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const profile = useQuery({ queryKey: ['preferences'], queryFn: api.preferences.profile });
  const [category, setCategory] = useState<string | null>(null);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const respond = useAction(({ key, response }: { key: string; response: string }) => api.preferences.respond(key, response), {
    invalidate: [['preferences']], onDone: () => { feedback.light(); toast({ message: t('connection.settingsSaved'), tone: 'success' }); },
  });
  if (profile.isLoading) return <Loading layout="cards" />;
  if (profile.isError || !profile.data) return <ErrorState message={errorText(profile.error)} onRetry={() => void profile.refetch()} />;
  const p = profile.data;
  const activeCat = category ?? p.categories[0]?.key ?? 'words';
  const questions = p.questions.filter((q) => q.categoryKey === activeCat);
  const answerOf = (key: string) => p.responses.find((r) => r.questionKey === key)?.response;
  return (
    <Stack gap={space.lg}>
      <Text variant="small" muted>{t('connection.preferencesIntro')}</Text>
      <Row wrap gap={space.xs}>
        {p.categories.map((c: PreferenceCategory) => <Chip key={c.key} label={c.title} selected={activeCat === c.key} onPress={() => setCategory(c.key)} />)}
      </Row>
      {questions.map((q: PreferenceQuestion) => {
        const answer = answerOf(q.key);
        return (
          <Surface key={q.key} style={{ gap: space.sm }}>
            <Text variant="cardTitle">{q.text}</Text>
            <Row wrap gap={space.xs}>
              {q.options.map((opt) => <Chip key={opt} label={opt} selected={answer === opt} onPress={() => respond.mutate({ key: q.key, response: opt })} />)}
            </Row>
            <Row gap={space.xs} align="flex-end">
              <View style={{ flex: 1 }}>
                <TextField label={t('connection.preferenceOwnWords')} placeholder={t('connection.preferenceOwnPlaceholder')} value={custom[q.key] ?? ''} onChangeText={(v) => setCustom((prev) => ({ ...prev, [q.key]: v }))} maxLength={500} />
              </View>
              <Button size="sm" variant="secondary" label={t('common.save')} disabled={!(custom[q.key] ?? '').trim() || respond.isPending} onPress={() => respond.mutate({ key: q.key, response: (custom[q.key] ?? '').trim() })} style={{ marginBottom: 4 }} />
            </Row>
            {answer ? <Text variant="caption" muted>{t('connection.selected')}: {answer}</Text> : null}
          </Surface>
        );
      })}
      <Button variant="secondary" label={t('connection.preferencesTitle')} onPress={() => router.push('/connect/relationship-preferences')} />
    </Stack>
  );
}

export function SharedPreferencesScreen() {
  const me = useMe().data;
  const { partnerName, partnerRole } = usePeople(me);
  const { colors } = useTheme();
  const profile = useQuery({ queryKey: ['preferences'], queryFn: api.preferences.profile });
  const suggestions = useQuery({ queryKey: ['preferenceSuggestions'], queryFn: api.preferences.suggestions });
  if (profile.isLoading) return <Loading layout="cards" />;
  if (profile.isError || !profile.data) return <ErrorState message={errorText(profile.error)} onRetry={() => void profile.refetch()} />;
  const p = profile.data;
  const catName = (key: string) => p.categories.find((c) => c.key === key)?.title ?? key;
  return (
    <Stack gap={space.lg}>
      <Row gap={space.sm}>
        <PersonLabel name={partnerName} role={partnerRole} size={36} caption={t('connection.sharedPreferences', { name: partnerName })} />
      </Row>
      {!p.shared.length ? <EmptyState art="pairing" title={t('connection.noSharedPrefs')} body={t('connection.preferencesIntro')} /> : (
        <Stack gap={space.sm}>
          {p.shared.map((pref) => (
            <Surface key={pref.id} style={{ gap: space.xs }}>
              <Stack gap={2}>
                <Text weight="semibold">{pref.title}</Text>
                <Text variant="caption" muted>{catName(pref.categoryKey)}</Text>
                {pref.description ? <Text variant="small">{pref.description}</Text> : null}
              </Stack>
              <Row gap={4}><Icon name="heart-outline" size={14} color={colors.primaryText} /><Text variant="caption" muted>{t('connection.preferenceImportance')} {'•'.repeat(pref.importance)}</Text></Row>
            </Surface>
          ))}
        </Stack>
      )}
      {(suggestions.data?.items.length ?? 0) > 0 ? (
        <Section title={t('connection.suggestions')}>
          <Stack gap={space.xs}>
            {suggestions.data!.items.map((s) => (
              <Surface key={s.categoryKey} style={{ gap: 4 }}>
                <Text variant="small" weight="semibold">{s.title}</Text>
                {s.suggestions.map((idea) => (
                  <Row key={idea} gap={space.xs} align="flex-start"><Icon name="sparkles-outline" size={14} color={colors.primaryText} /><Text variant="small" style={{ flex: 1 }}>{idea}</Text></Row>
                ))}
              </Surface>
            ))}
          </Stack>
        </Section>
      ) : null}
      <Text variant="caption" muted center>{t('connection.noScoreNote')}</Text>
    </Stack>
  );
}

const styles = StyleSheet.create({
  note: { borderRadius: radius.xl, padding: space.md, flexDirection: 'row', alignItems: 'flex-start' },
});
