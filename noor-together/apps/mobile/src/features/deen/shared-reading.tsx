/** Shared Quran reading: independent pace, voluntary position sharing, no progress comparison. */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Chip, ErrorState, Loading, Row, Select, Stack, Text, TextField, Toggle, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenArabic, DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, useDeenColors } from './shared';

export function SharedReadingScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const active = useQuery({ queryKey: ['deen', 'reading-sessions', 'active'], queryFn: api.deen.readingSessions.active, refetchInterval: 5000 });
  const surahs = useQuery({ queryKey: ['deen', 'quran', 'surahs'], queryFn: () => api.deen.quran.surahs() });
  const editions = useQuery({ queryKey: ['deen', 'quran', 'translations'], queryFn: api.deen.quran.translations });
  const [surah, setSurah] = useState(67);
  const [fromAyah, setFromAyah] = useState('1');
  const [toAyah, setToAyah] = useState('');
  const [title, setTitle] = useState('');
  const [translation, setTranslation] = useState<string | undefined>(undefined);
  const [sharePosition, setSharePosition] = useState(false);
  const [selectedAyah, setSelectedAyah] = useState<number | null>(null);
  const session = active.data?.session ?? null;
  const paired = me.data?.couple?.status === 'paired';
  const passage = useQuery({
    queryKey: ['deen', 'reading-sessions', 'passage', session?.surah, session?.ayahFrom, session?.ayahTo, translation],
    queryFn: () => api.deen.quran.surah(session!.surah, { from: session!.ayahFrom, to: session!.ayahTo ?? undefined, translation }),
    enabled: Boolean(session && ['active', 'paused', 'invited'].includes(session.status)),
  });
  useEffect(() => {
    if (session?.myPosition) { setSelectedAyah(session.myPosition.ayah); setSharePosition(session.myPosition.sharePosition); }
    else if (session) { setSelectedAyah(session.ayahFrom); setSharePosition(false); }
  }, [session?.id]);
  const create = useAction(async () => api.deen.readingSessions.create({
    surah, ayahFrom: Math.max(1, Number(fromAyah) || 1), ayahTo: toAyah.trim() ? Math.max(1, Number(toAyah) || 1) : null, title: title.trim() || null,
  }), { invalidate: [['deen', 'reading-sessions']], onDone: () => toast({ message: 'Reading invitation sent to your spouse.', tone: 'success' }) });
  const act = useAction(async (action: 'accept' | 'decline' | 'pause' | 'resume' | 'complete' | 'cancel') => api.deen.readingSessions.action(session!.id, { action, baseVersion: session!.version }), {
    invalidate: [['deen', 'reading-sessions']],
    onDone: (next) => { qc.setQueryData(['deen', 'reading-sessions', 'active'], { session: next }); },
  });
  const savePosition = useAction(async ({ ayah, share }: { ayah: number; share: boolean }) => api.deen.readingSessions.position(session!.id, { ayah, sharePosition: share }), {
    invalidate: [['deen', 'reading-sessions']],
  });
  const markPlace = (ayah: number, share = sharePosition) => {
    setSelectedAyah(ayah);
    if (session && ['active', 'paused'].includes(session.status)) savePosition.mutate({ ayah, share });
  };
  if (active.isLoading || surahs.isLoading) return <Loading layout="cards" />;
  if (active.isError && !session) return <ErrorState message={errorText(active.error)} onRetry={() => void active.refetch()} />;
  const names = Object.fromEntries((surahs.data?.items ?? []).map((s) => [s.number, s.nameSimple]));
  const currentEdition = translation ?? editions.data?.items.find((e) => e.key === 'english_saheeh')?.key ?? editions.data?.items[0]?.key;

  if (!session) {
    const chosen = surahs.data?.items.find((s) => s.number === surah);
    return (
      <Stack gap={space.md}>
        <DeenHero variant="quran" eyebrow="READ SIDE BY SIDE, AT YOUR OWN PACE" title="Shared Quran reading" body="Choose a passage, read independently and optionally share your place with your spouse." />
        {!paired ? <DeenNotice icon="people-outline">Pair with your spouse before starting a shared reading session.</DeenNotice> : null}
        <Select label="Surah" value={String(surah)} onChange={(v) => { setSurah(Number(v)); setFromAyah('1'); setToAyah(''); }} options={(surahs.data?.items ?? []).map((s) => ({ value: String(s.number), label: `${s.number}. ${s.nameSimple}`, description: `${s.nameTranslated} · ${s.ayahCount} ayahs` }))} />
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TextField label="From ayah" value={fromAyah} onChangeText={setFromAyah} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><TextField label="To ayah (optional)" value={toAyah} onChangeText={setToAyah} placeholder={`${chosen?.ayahCount ?? ''}`} keyboardType="number-pad" /></View>
        </Row>
        <TextField label="Session note (optional)" value={title} onChangeText={setTitle} placeholder="Read Surah Al-Mulk this evening" maxLength={120} />
        <Button label="Invite my spouse to read" icon="book-outline" loading={create.isPending} disabled={!paired} onPress={() => create.mutate(undefined as never)} />
        <DeenNotice>Both of you read at your own speed. Your reading history, bookmarks, notes and position stay private unless you explicitly switch on “Share my place”. There is no shared completion counter and no pressure to keep pace.</DeenNotice>
        <DeenNotice tone="gold">Already listening together? Shared listening sessions live in Quran listening.</DeenNotice>
        <Button variant="secondary" label="Open Quran reader" icon="book-outline" onPress={() => router.push('/deen/quran')} />
      </Stack>
    );
  }

  const closed = ['completed', 'declined', 'cancelled'].includes(session.status);
  if (closed) {
    return (
      <Stack gap={space.md}>
        <DeenHero variant="quran" eyebrow="SESSION ENDED" title="Shared reading" body="This shared reading session has finished." />
        <DeenCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">{session.title || `Surah ${names[session.surah] ?? session.surah}`}</Text>
            <Text variant="small" muted>{session.status === 'completed' ? 'Completed together.' : session.status === 'declined' ? 'The invitation was declined.' : 'The session was cancelled.'}</Text>
            <Row wrap gap={space.xs}>
              <Button size="sm" label="Start a new session" icon="add-circle-outline" onPress={() => { void active.refetch(); }} />
              <Button size="sm" variant="secondary" label="Open Quran reader" icon="book-outline" onPress={() => router.push('/deen/quran')} />
            </Row>
          </Stack>
        </DeenCard>
      </Stack>
    );
  }

  return (
    <Stack gap={space.md}>
      <DeenCard>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={c.emerald}>SHARED READING</Text>
              <Text variant="headline">{session.surah}. {names[session.surah] ?? `Surah ${session.surah}`}</Text>
              <Text variant="small" muted>{session.title || (session.ayahTo ? `Ayahs ${session.ayahFrom}–${session.ayahTo}` : `From ayah ${session.ayahFrom} to the end`)}</Text>
            </Stack>
            <DeenPill label={session.status} tone={session.status === 'active' ? 'emerald' : session.status === 'paused' ? 'gold' : 'soft'} />
          </Row>
          {active.isError ? <DeenNotice tone="gold" icon="wifi-outline">Connection interrupted — trying to reconnect. Your session and place are saved.</DeenNotice> : null}
          {session.status === 'invited' ? (
            session.isInviter ? (
              <Stack gap={space.sm}>
                <Text muted>Waiting for your spouse to accept. They can decline without any pressure.</Text>
                <Button variant="outline" label="Cancel invitation" loading={act.isPending} onPress={() => act.mutate('cancel')} />
              </Stack>
            ) : (
              <Stack gap={space.sm}>
                <Text muted>Your spouse invited you to read together. Both of you read at your own pace and share your place only if you choose.</Text>
                <Row gap={space.sm}>
                  <Button style={{ flex: 1 }} label="Accept" icon="checkmark" loading={act.isPending} onPress={() => act.mutate('accept')} />
                  <Button style={{ flex: 1 }} variant="outline" label="Decline" loading={act.isPending} onPress={() => act.mutate('decline')} />
                </Row>
              </Stack>
            )
          ) : (
            <Stack gap={space.sm}>
              <Row wrap gap={space.xs}>
                {session.status === 'active' ? <Button size="sm" variant="secondary" icon="pause-outline" label="Pause session" loading={act.isPending} onPress={() => act.mutate('pause')} /> : <Button size="sm" variant="secondary" icon="play-outline" label="Resume session" loading={act.isPending} onPress={() => act.mutate('resume')} />}
                <Button size="sm" variant="secondary" icon="checkmark-done-outline" label="End together" loading={act.isPending} onPress={() => act.mutate('complete')} />
                <Button size="sm" variant="outline" label="Cancel" onPress={() => act.mutate('cancel')} />
              </Row>
              {session.partnerPosition ? (
                <DeenNotice icon="eye-outline">Your spouse chose to share their place: around ayah {session.partnerPosition.ayah} (updated {new Date(session.partnerPosition.updatedAt).toLocaleTimeString()}). Their pace is not your progress — read where you are.</DeenNotice>
              ) : <DeenNotice icon="lock-closed-outline">Your spouse’s reading place is private right now. They will appear here only if they choose to share it.</DeenNotice>}
              <Toggle label="Share my place with my spouse" hint="Off by default. Turning it off hides your position immediately. Your reading history stays private." value={sharePosition} onChange={(v) => { setSharePosition(v); if (selectedAyah) markPlace(selectedAyah, v); }} />
              <Text variant="caption" muted>Your place: ayah {selectedAyah ?? session.myPosition?.ayah ?? session.ayahFrom} · {sharePosition ? 'shared' : 'private'}. {session.status === 'paused' ? 'Session is paused; you can still read.' : ''}</Text>
            </Stack>
          )}
        </Stack>
      </DeenCard>

      {['active', 'paused'].includes(session.status) ? (
        <>
          <Row wrap gap={space.xs}>
            <Chip label={translation === 'none' ? 'No translation' : 'Translation on'} selected={translation !== 'none'} onPress={() => setTranslation(translation === 'none' ? undefined : 'none')} />
            {(editions.data?.items ?? []).map((e) => <Chip key={e.key} label={e.title.replace('English Translation - ', '')} selected={currentEdition === e.key} onPress={() => setTranslation(e.key)} />)}
          </Row>
          <DeenSection title="Read at your own pace" subtitle="Tap an ayah to save your place. Sharing your place is optional.">
            {passage.isLoading ? <Loading layout="list" /> : passage.isError ? <ErrorState message={errorText(passage.error)} onRetry={() => void passage.refetch()} /> : (passage.data?.ayahs ?? []).map((a) => {
              const mine = selectedAyah === a.ayah;
              const partner = session.partnerPosition?.ayah === a.ayah;
              const t = a.translations[0];
              return (
                <Pressable key={a.ayah} accessibilityRole="button" accessibilityLabel={`Ayah ${a.surah}:${a.ayah}${mine ? ', your place' : ''}${partner ? ', spouse’s shared place' : ''}`} onPress={() => markPlace(a.ayah)}
                  style={[styles.ayah, { backgroundColor: mine ? c.soft : c.card, borderColor: mine ? c.emerald : partner ? c.gold : c.border }]}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="caption" weight="bold" color={c.emerald}>{a.surah}:{a.ayah}</Text>
                    <Row gap={4}>
                      {partner ? <DeenPill label="Spouse’s place" tone="gold" /> : null}
                      {mine ? <DeenPill label="Your place" tone="emerald" /> : null}
                    </Row>
                  </Row>
                  <DeenArabic size={24}>{a.textUthmani}</DeenArabic>
                  {t ? <Text variant="small" muted style={{ lineHeight: 22 }}>{t.text}</Text> : null}
                  {mine ? (
                    <Row wrap gap={space.xs} style={{ marginTop: 4 }}>
                      <Button size="sm" variant="secondary" icon="bookmark-outline" label="Bookmark" onPress={() => api.deen.quran.addBookmark({ surah: a.surah, ayah: a.ayah, label: 'Shared reading' }).then(() => toast({ message: 'Bookmarked privately.', tone: 'success' })).catch(() => undefined)} />
                      <Button size="sm" variant="secondary" icon="create-outline" label="Private reflection" onPress={() => router.push({ pathname: '/deen/reflect', params: { surah: String(a.surah), ayah: String(a.ayah) } })} />
                    </Row>
                  ) : null}
                </Pressable>
              );
            })}
          </DeenSection>
          <DeenNotice>Reading sessions never share your personal history automatically, never treat one spouse’s reading as the other’s completion, and ending a session stops shared updates. Reflections and bookmarks stay private unless separately shared.</DeenNotice>
        </>
      ) : null}
    </Stack>
  );
}

const styles = StyleSheet.create({
  ayah: { borderRadius: radius.lg, borderWidth: 1, padding: space.md, gap: space.xs },
});
