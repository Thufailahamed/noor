/** Quran reader, search, goals, reflection journal, synchronized listening and audio playback. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Chip, DateField, Dialog, EmptyState, ErrorState, Icon, IconButton, Loading, Pill, ProgressBar, Row, SearchField, Segmented, Select, Stack, Text, TextField, Toggle, useTheme, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenArabic, DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, useDeenColors } from './shared';
import { ImmersionBackdrop } from './v2-art';

const SURAH_NAMES = (items: { number: number; nameSimple: string }[]) => Object.fromEntries(items.map((s) => [s.number, s.nameSimple]));
const hhmm = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// ---- Quran home & search ---------------------------------------------------------------------------------------
export function QuranHomeScreen() {
  const c = useDeenColors();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [translation, setTranslation] = useState<string | undefined>(undefined);
  const surahs = useQuery({ queryKey: ['deen', 'quran', 'surahs'], queryFn: () => api.deen.quran.surahs() });
  const position = useQuery({ queryKey: ['deen', 'quran', 'position'], queryFn: api.deen.quran.position });
  const editions = useQuery({ queryKey: ['deen', 'quran', 'translations'], queryFn: api.deen.quran.translations });
  const results = useQuery({ queryKey: ['deen', 'quran', 'search', term, translation], queryFn: () => api.deen.quran.search(term, translation), enabled: term.length >= 2 });
  const activeEdition = editions.data?.items.find((e) => e.key === translation) ?? editions.data?.items.find((e) => e.key === 'english_saheeh') ?? editions.data?.items[0];
  if (surahs.isLoading) return <Loading layout="list" />;
  if (surahs.isError || !surahs.data) return <ErrorState message={errorText(surahs.error)} onRetry={() => void surahs.refetch()} />;
  const pos = position.data?.position;
  const posName = pos ? surahs.data.items.find((s) => s.number === pos.surah)?.nameSimple : null;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="quran" eyebrow="VERIFIED TANZIL TEXT" title="Read with presence" body={surahs.data.source.attribution + ' · ' + surahs.data.source.version} />
      {pos ? (
        <DeenCard onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(pos.surah), ayah: String(pos.ayah) } })} label={`Continue from ${posName ?? pos.surah} ayah ${pos.ayah}`}>
          <Row gap={space.sm}>
            <View style={[styles.iconBox, { backgroundColor: c.soft }]}><Icon name="book-outline" size={22} color={c.emerald} /></View>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={c.emerald}>CONTINUE READING</Text>
              <Text variant="cardTitle">{posName ?? `Surah ${pos.surah}`} · {pos.surah}:{pos.ayah}</Text>
              <Text variant="caption" muted>Your reading position stays private.</Text>
            </Stack>
            <Icon name="arrow-forward-circle" size={28} color={c.emerald} />
          </Row>
        </DeenCard>
      ) : null}
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="primary" label="Quran Immersion" icon="sparkles-outline" onPress={() => router.push('/deen/immersion')} />
        <Button size="sm" variant="secondary" label="Listen together" icon="headset-outline" onPress={() => router.push('/deen/listen')} />
        <Button size="sm" variant="secondary" label="Read together" icon="book-outline" onPress={() => router.push('/deen/shared-reading')} />
        <Button size="sm" variant="secondary" label="Reflection cards" icon="images-outline" onPress={() => router.push('/deen/reflection-cards')} />
        <Button size="sm" variant="secondary" label="Shared goals" icon="flag-outline" onPress={() => router.push('/deen/goals')} />
        <Button size="sm" variant="secondary" label="Reflections" icon="create-outline" onPress={() => router.push('/deen/reflections')} />
        <Button size="sm" variant="secondary" label="Audio library" icon="musical-notes-outline" onPress={() => router.push('/deen/audio')} />
      </Row>
      <DeenSection title="Search the Quran" subtitle="Search Arabic or a translation, or jump with 2:255, page 42 or juz 3.">
        <SearchField value={search} onChangeText={setSearch} placeholder="Search text or 2:255…" />
        <Row wrap gap={space.xs}>
          <Button size="sm" variant="primary" label="Search" icon="search-outline" onPress={() => setTerm(search.trim())} disabled={search.trim().length < 2} />
          {editions.data?.items.slice(0, 3).map((e) => (
            <Chip key={e.key} label={e.languageName} selected={(translation ?? activeEdition?.key) === e.key} onPress={() => setTranslation(e.key)} />
          ))}
        </Row>
        {term.length >= 2 ? (
          results.isLoading ? <ActivityIndicator color={c.emerald} /> : results.data ? (
            <Stack gap={space.xs}>
              {results.data.jump ? <DeenNotice>Jump to {results.data.jump.kind} {results.data.jump.number} — use the Juz and page tabs below.</DeenNotice> : null}
              {results.data.hits.length === 0 && !results.data.jump ? <Text variant="small" muted>No matching ayahs were found in this translation.</Text> : null}
              {results.data.hits.map((hit) => (
                <DeenCard key={`${hit.surah}:${hit.ayah}`} onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(hit.surah), ayah: String(hit.ayah), translation: translation ?? '' } })} label={`Open ${hit.surahName} ayah ${hit.ayah}`}>
                  <Stack gap={space.xs}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Text variant="label" color={c.emerald}>{hit.surahName} · {hit.surah}:{hit.ayah}</Text>
                      <Icon name="chevron-forward" size={16} color={c.muted} />
                    </Row>
                    <DeenArabic size={24}>{hit.arabic}</DeenArabic>
                    {hit.translation ? <Text variant="small" color={c.muted} numberOfLines={3}>{hit.translation}</Text> : null}
                  </Stack>
                </DeenCard>
              ))}
            </Stack>
          ) : <Text variant="small" color={c.muted}>{errorText(results.error)}</Text>
        ) : null}
      </DeenSection>
      <DeenSection title="114 Surahs" subtitle="Arabic Uthmani text with licensed translations.">
        {surahs.data.items.map((s) => (
          <Pressable key={s.number} accessibilityRole="button" accessibilityLabel={`Surah ${s.number}, ${s.nameSimple}, ${s.nameTranslated}, ${s.ayahCount} ayahs`}
            onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(s.number) } })}
            style={({ pressed }) => [styles.surahRow, { borderColor: c.border, backgroundColor: pressed ? c.soft : c.card }]}>
            <View style={[styles.surahNumber, { backgroundColor: c.soft, borderColor: c.border }]}>
              <Text variant="caption" weight="bold" color={c.emerald}>{s.number}</Text>
            </View>
            <Stack gap={1} style={{ flex: 1 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text weight="semibold" color={c.text}>{s.number}. {s.nameSimple}</Text>
                <Text style={{ fontFamily: 'NotoNaskhArabic_400Regular', fontSize: 18, color: c.emerald }} accessibilityLanguage="ar">{s.nameArabic}</Text>
              </Row>
              <Text variant="caption" color={c.muted} numberOfLines={1}>{s.nameTranslated} · {s.ayahCount} ayahs · {s.revelationPlace}</Text>
            </Stack>
          </Pressable>
        ))}
      </DeenSection>
      <DeenNotice>{'Quran text: Tanzil Project (CC BY 3.0) · tanzil.net. Translations are displayed verbatim from QuranEnc.com with their version. Never generated or edited by AI.'}</DeenNotice>
    </Stack>
  );
}

export function QuranSearchScreen() {
  return <QuranHomeScreen />;
}

// ---- Surah reader ----------------------------------------------------------------------------------------------
export function SurahScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const params = useLocalSearchParams<{ number?: string; ayah?: string; translation?: string }>();
  const surahNumber = Math.min(114, Math.max(1, Number(params.number ?? 1)));
  const targetAyah = params.ayah ? Math.max(1, Number(params.ayah)) : null;
  const [translation, setTranslation] = useState<string | undefined>(params.translation || undefined);
  const [fontSize, setFontSize] = useState(26);
  const [showTranslation, setShowTranslation] = useState(true);
  const [from, setFrom] = useState(Math.max(1, (targetAyah ?? 1) - 2));
  const [to, setTo] = useState(Math.max(1, (targetAyah ?? 1) - 2) + 19);
  useEffect(() => { setFrom(Math.max(1, (targetAyah ?? 1) - 2)); setTo(Math.max(1, (targetAyah ?? 1) - 2) + 19); }, [surahNumber, targetAyah]);
  const surahQuery = useQuery({
    queryKey: ['deen', 'quran', 'surah', surahNumber, from, to, translation ?? 'default'],
    queryFn: () => api.deen.quran.surah(surahNumber, { from, to, translation }),
  });
  const bookmarks = useQuery({ queryKey: ['deen', 'quran', 'bookmarks'], queryFn: api.deen.quran.bookmarks });
  const editions = useQuery({ queryKey: ['deen', 'quran', 'translations'], queryFn: api.deen.quran.translations });
  const addBookmark = useAction(async (ayah: number) => api.deen.quran.addBookmark({ surah: surahNumber, ayah }), { invalidate: [['deen', 'quran', 'bookmarks']], onDone: () => toast({ message: 'Bookmarked privately.', tone: 'success' }) });
  const removeBookmark = useAction(async (id: string) => api.deen.quran.removeBookmark(id), { invalidate: [['deen', 'quran', 'bookmarks']] });
  const logRead = useAction(async (ayah: number) => api.deen.quran.read({ surah: surahNumber, ayahFrom: ayah, ayahTo: ayah, mode: 'reading' }), { invalidate: [['deen', 'quran', 'position'], ['deen', 'quran', 'history']], onDone: () => toast({ message: 'Reading saved privately.', tone: 'success' }) });
  const data = surahQuery.data;
  const bookmarkByAyah = useMemo(() => new Map((bookmarks.data?.items ?? []).filter((b) => b.surah === surahNumber).map((b) => [b.ayah, b.id])), [bookmarks.data, surahNumber]);
  if (surahQuery.isLoading) return <Loading layout="list" />;
  if (surahQuery.isError || !data) return <ErrorState message={errorText(surahQuery.error)} onRetry={() => void surahQuery.refetch()} />;
  return (
    <Stack gap={space.md}>
      <DeenCard>
        <Stack gap={space.xs}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={c.emerald}>SURAH {data.surah.number}</Text>
              <Text variant="headline">{data.surah.nameSimple}</Text>
              <Text variant="small" muted>{data.surah.nameTranslated} · {data.surah.ayahCount} ayahs · {data.surah.revelationPlace}</Text>
            </Stack>
            <Text style={{ fontFamily: 'NotoNaskhArabic_400Regular', fontSize: 28, color: c.emerald }} accessibilityLanguage="ar">{data.surah.nameArabic}</Text>
          </Row>
          <Row gap={space.xs} wrap>
            <Button size="sm" variant="primary" label="Immersion" icon="sparkles-outline" onPress={() => router.push({ pathname: '/deen/immersion', params: { surah: String(surahNumber) } })} />
            <Button size="sm" variant="secondary" label="Listen" icon="headset-outline" onPress={() => router.push({ pathname: '/deen/listen', params: { surah: String(surahNumber) } })} />
            <Button size="sm" variant="secondary" label="Read together" icon="book-outline" onPress={() => router.push('/deen/shared-reading')} />
            <Button size="sm" variant="secondary" label="Audio" icon="musical-notes-outline" onPress={() => router.push({ pathname: '/deen/audio', params: { surah: String(surahNumber) } })} />
            <IconButton icon="text-outline" label="Decrease Arabic text size" size={36} onPress={() => setFontSize((s) => Math.max(20, s - 2))} />
            <IconButton icon="text-outline" label="Increase Arabic text size" size={36} variant="filled" onPress={() => setFontSize((s) => Math.min(40, s + 2))} />
          </Row>
          <Toggle label="Show translation" value={showTranslation} onChange={setShowTranslation} />
          {editions.data?.items.length ? (
            <Row wrap gap={space.xs}>
              {editions.data.items.map((e) => (
                <Chip key={e.key} label={e.title.replace('English Translation - ', '')} selected={translation === e.key || (!translation && e.key === 'english_saheeh')} onPress={() => setTranslation(e.key)} />
              ))}
              <Chip label="No translation" selected={translation === 'none'} onPress={() => setTranslation('none')} />
            </Row>
          ) : null}
          <Text variant="caption" muted>{data.source.attribution} · {data.source.version}</Text>
        </Stack>
      </DeenCard>
      {from > 1 ? <Button size="sm" variant="tertiary" label="Load earlier ayahs" icon="chevron-up-outline" onPress={() => { const next = Math.max(1, from - 20); setFrom(next); setTo(Math.max(to, next + 19)); }} /> : null}
      {data.ayahs.map((ayah) => {
        const bookmarkId = bookmarkByAyah.get(ayah.ayah);
        const isTarget = targetAyah === ayah.ayah;
        return (
          <View key={ayah.ayah} style={[styles.ayahCard, { backgroundColor: c.card, borderColor: isTarget ? c.gold : c.border, borderWidth: isTarget ? 1.5 : StyleSheet.hairlineWidth }]}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Row gap={space.xs}>
                <View style={[styles.ayahBadge, { backgroundColor: c.soft, borderColor: c.border }]}>
                  <Text variant="caption" weight="bold" color={c.emerald}>{ayah.surah}:{ayah.ayah}</Text>
                </View>
                <Pill label={`Juz ${ayah.juz} · p.${ayah.page}`} tone="surface" />
                {ayah.sajda ? <Pill label="Sajda" tone="rewardSoft" /> : null}
              </Row>
              <Row gap={4}>
                <IconButton icon={bookmarkId ? 'bookmark' : 'bookmark-outline'} size={36} label={bookmarkId ? 'Remove bookmark' : 'Bookmark ayah'} onPress={() => (bookmarkId ? removeBookmark.mutate(bookmarkId) : addBookmark.mutate(ayah.ayah))} />
                <IconButton icon="create-outline" size={36} label={`Reflect on ayah ${ayah.ayah}`} onPress={() => router.push({ pathname: '/deen/reflect', params: { surah: String(ayah.surah), ayah: String(ayah.ayah) } })} />
                <IconButton icon="checkmark-circle-outline" size={36} label={`Mark ayah ${ayah.ayah} as read`} onPress={() => logRead.mutate(ayah.ayah)} />
              </Row>
            </Row>
            {ayah.ayah === 1 && ayah.basmalah ? <DeenArabic size={fontSize}>{ayah.basmalah}</DeenArabic> : null}
            <DeenArabic size={fontSize}>{ayah.textUthmani}</DeenArabic>
            {showTranslation && ayah.translations.length > 0 ? ayah.translations.map((t) => (
              <Stack key={t.key} gap={4} style={{ marginTop: space.xs }}>
                <Text variant="small" color={c.text} style={{ lineHeight: 23 }}>{t.text}</Text>
                <Text variant="caption" color={c.muted}>{t.title} · v{t.version} · QuranEnc.com</Text>
                {t.footnotes ? <Text variant="caption" color={c.muted}>{t.footnotes.replaceAll('\n', ' ')}</Text> : null}
              </Stack>
            )) : null}
          </View>
        );
      })}
      {to < data.total ? (
        <Button label={`Load next ayahs (${Math.min(data.total, to + 1)}–${Math.min(data.total, to + 20)})`} variant="secondary" icon="chevron-down-outline" onPress={() => setTo((t) => Math.min(data.total, t + 20))} />
      ) : <Text variant="caption" muted center>End of Surah {data.surah.nameSimple}.</Text>}
    </Stack>
  );
}

// ---- Shared Quran goals ----------------------------------------------------------------------------------------
export function QuranGoalsScreen() {
  const c = useDeenColors();
  const me = useMe();
  const goals = useQuery({ queryKey: ['deen', 'quran', 'goals'], queryFn: api.deen.quran.goals });
  if (goals.isLoading) return <Loading layout="cards" />;
  if (goals.isError || !goals.data) return <ErrorState message={errorText(goals.error)} onRetry={() => void goals.refetch()} />;
  const paired = me.data?.couple?.status === 'paired';
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="quran" eyebrow="VOLUNTARY & SHARED" title="Quran goals for two" body="Invite your spouse, accept or decline, pause and return gently. Never ranked or scored." />
      {!paired ? <DeenNotice icon="people-outline">Your spouse needs to join your couple space before you can share a Quran goal.</DeenNotice> : null}
      <Button label="Set a shared goal" icon="add-circle-outline" onPress={() => router.push('/deen/goal')} disabled={!paired} />
      {goals.data.items.length === 0 ? (
        <EmptyState art="deen" title="No shared goal yet" body="Choose a surah, a juz, listening or a study plan together. Nothing here measures religious worth." />
      ) : goals.data.items.map((g) => (
        <DeenCard key={g.id} onPress={() => router.push({ pathname: '/deen/goal', params: { id: g.id } })} label={`Open shared goal ${g.title}`}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="cardTitle" style={{ flex: 1 }}>{g.title}</Text>
              <DeenPill label={g.status} tone={g.status === 'active' ? 'emerald' : g.status === 'completed' ? 'gold' : 'soft'} />
            </Row>
            {g.description ? <Text variant="small" muted>{g.description}</Text> : null}
            <ProgressBar value={g.progress.percent / 100} label={`${g.title} progress`} color={c.emerald} />
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="caption" muted>{g.progress.total} / {g.target} {g.unit}</Text>
              {g.canRespond ? <Pill label="Awaiting your response" tone="rewardSoft" /> : <Text variant="caption" color={c.emerald}>{g.progress.percent}%</Text>}
            </Row>
          </Stack>
        </DeenCard>
      ))}
      <DeenNotice>Shared goal progress combines what each spouse chooses to record. It is never described as an individual khatm, never earns virtual coins and is never used to compare you.</DeenNotice>
    </Stack>
  );
}

export function QuranGoalScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id;
  const me = useMe();
  const goal = useQuery({ queryKey: ['deen', 'quran', 'goal', id], queryFn: () => api.deen.quran.goal(id!), enabled: Boolean(id) });
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<'reading' | 'listening'>('reading');
  const [mode, setMode] = useState('surah');
  const [surah, setSurah] = useState('67');
  const [juz, setJuz] = useState('30');
  const [fromSurah, setFromSurah] = useState('1');
  const [fromAyah, setFromAyah] = useState('1');
  const [toSurah, setToSurah] = useState('1');
  const [toAyah, setToAyah] = useState('7');
  const [target, setTarget] = useState('30');
  const [unit, setUnit] = useState<'ayah' | 'page' | 'juz' | 'minute'>('ayah');
  const [endDay, setEndDay] = useState<string | null>(null);
  const [reminder, setReminder] = useState(false);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [confirmDone, setConfirmDone] = useState(false);
  const create = useAction(async () => api.deen.quran.createGoal({
    title: title.trim(), description: description.trim() || null, kind, target: Math.max(1, Number(target) || 1), unit,
    plan: { mode, ...(mode === 'surah' ? { surah: Number(surah) } : null), ...(mode === 'juz' ? { juz: Number(juz) } : null), ...(mode === 'range' || mode === 'discuss' || mode === 'study' ? { fromSurah: Number(fromSurah), fromAyah: Number(fromAyah), toSurah: Number(toSurah), toAyah: Number(toAyah) } : null) },
    endDay: endDay ?? null, reminderEnabled: reminder,
  }), { invalidate: [['deen', 'quran', 'goals']], onDone: (g) => { toast({ message: 'Goal invitation sent.', tone: 'success' }); router.replace({ pathname: '/deen/goal', params: { id: g.id } }); } });
  const act = useAction(async (b: Record<string, unknown>) => api.deen.quran.goalAction(id!, b as never), { invalidate: [['deen', 'quran', 'goals'], ['deen', 'quran', 'goal', id], ['deen', 'dashboard']] });
  const progress = useAction(async () => api.deen.quran.goalProgress(id!, { amount: Math.max(0.01, Number(amount) || 0), note: note.trim() || null }), { invalidate: [['deen', 'quran', 'goals'], ['deen', 'quran', 'goal', id], ['deen', 'dashboard']], onDone: () => { setAmount(''); setNote(''); toast({ message: 'Progress saved.', tone: 'success' }); } });

  if (!id) {
    const paired = me.data?.couple?.status === 'paired';
    return (
      <Stack gap={space.md}>
        <DeenHero variant="quran" eyebrow="NEW SHARED GOAL" title="Choose something gentle" body="Your spouse will receive an invitation they can accept or decline." />
        {!paired ? <DeenNotice icon="people-outline">Your spouse needs to join your couple space first.</DeenNotice> : null}
        <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Read Surah Al-Mulk together" maxLength={120} />
        <TextField label="Description (optional)" value={description} onChangeText={setDescription} placeholder="A few evenings each week, at our own pace." multiline maxLength={600} />
        <Segmented value={kind} onChange={setKind} label="Goal kind" options={[{ value: 'reading', label: 'Reading', icon: 'book-outline' }, { value: 'listening', label: 'Listening', icon: 'headset-outline' }]} />
        <Select label="Plan" value={mode} onChange={setMode} options={[
          { value: 'surah', label: 'A selected surah' }, { value: 'juz', label: 'A juz (1–30)' }, { value: 'khatam', label: 'Whole Quran (shared reading, not an individual khatm)' },
          { value: 'range', label: 'A range of ayahs' }, { value: 'study', label: 'Study a passage’s meaning' }, { value: 'discuss', label: 'Read and discuss a passage' }, { value: 'surah_listen', label: 'Listen to a surah' },
        ]} />
        {mode === 'surah' || mode === 'surah_listen' ? <TextField label="Surah number (1–114)" value={surah} onChangeText={setSurah} keyboardType="number-pad" /> : null}
        {mode === 'juz' ? <TextField label="Juz number (1–30)" value={juz} onChangeText={setJuz} keyboardType="number-pad" /> : null}
        {['range', 'study', 'discuss'].includes(mode) ? (
          <>
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="From surah" value={fromSurah} onChangeText={setFromSurah} keyboardType="number-pad" /></View><View style={{ flex: 1 }}><TextField label="From ayah" value={fromAyah} onChangeText={setFromAyah} keyboardType="number-pad" /></View></Row>
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="To surah" value={toSurah} onChangeText={setToSurah} keyboardType="number-pad" /></View><View style={{ flex: 1 }}><TextField label="To ayah" value={toAyah} onChangeText={setToAyah} keyboardType="number-pad" /></View></Row>
          </>
        ) : null}
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TextField label="Target amount" value={target} onChangeText={setTarget} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Select label="Unit" value={unit} onChange={(v) => setUnit(v)} options={[{ value: 'ayah', label: 'Ayahs' }, { value: 'page', label: 'Pages' }, { value: 'juz', label: 'Juz' }, { value: 'minute', label: 'Minutes' }]} /></View>
        </Row>
        <DateField label="Target end date (optional)" value={endDay} onChange={setEndDay} />
        <Toggle label="Optional reminder" hint="Gentle reminder only if notifications are enabled." value={reminder} onChange={setReminder} />
        <Button label="Send invitation to my spouse" icon="paper-plane-outline" loading={create.isPending} disabled={!paired || title.trim().length < 2} onPress={() => create.mutate(undefined as never)} />
        <DeenNotice>No coins, XP, khatm pressure or religious performance score is attached to Quran goals.</DeenNotice>
      </Stack>
    );
  }
  if (goal.isLoading) return <Loading layout="cards" />;
  if (goal.isError || !goal.data) return <ErrorState message={errorText(goal.error)} onRetry={() => void goal.refetch()} />;
  const g = goal.data;
  const names = Object.fromEntries(Object.keys(g.progress.byUser).map((uid) => [uid, uid === me.data?.user.id ? 'You' : 'Your spouse']));
  return (
    <Stack gap={space.md}>
      <DeenCard>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={c.emerald}>{g.kind.toUpperCase()} GOAL</Text>
              <Text variant="headline">{g.title}</Text>
            </Stack>
            <DeenPill label={g.status} tone={g.status === 'active' ? 'emerald' : g.status === 'completed' ? 'gold' : 'soft'} />
          </Row>
          {g.description ? <Text color={c.muted}>{g.description}</Text> : null}
          <ProgressBar value={g.progress.percent / 100} label="Shared goal progress" color={c.emerald} />
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="small" muted>{g.progress.total} / {g.progress.target} {g.unit}</Text>
            <Text variant="label" color={c.emerald}>{g.progress.percent}%</Text>
          </Row>
          {Object.entries(g.progress.byUser).map(([uid, n]) => <Text key={uid} variant="caption" muted>{names[uid] ?? 'Participant'}: {n} {g.unit} recorded in this goal</Text>)}
          <Text variant="caption" color={c.muted}>{g.completionLabel}</Text>
          {g.endDay ? <Text variant="caption" muted>Target end date: {g.endDay}</Text> : null}
        </Stack>
      </DeenCard>
      {g.canRespond ? (
        <Row gap={space.sm}>
          <Button style={{ flex: 1 }} label="Accept" icon="checkmark-circle-outline" loading={act.isPending} onPress={() => act.mutate({ action: 'accept' })} />
          <Button style={{ flex: 1 }} variant="outline" label="Decline" onPress={() => act.mutate({ action: 'decline' })} />
        </Row>
      ) : null}
      {g.status === 'invited' && g.isInviter ? <DeenNotice icon="hourglass-outline">Waiting for your spouse to accept. They can decline without any pressure.</DeenNotice> : null}
      {['active', 'paused'].includes(g.status) ? (
        <>
          <DeenSection title="Record your progress" subtitle="Only what you add here is shared inside this goal. Your reading history stays private.">
            <Row gap={space.sm}>
              <View style={{ flex: 1 }}><TextField label={`Amount (${g.unit})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" /></View>
            </Row>
            <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="Read after Maghrib" maxLength={300} />
            <Button label="Save progress" icon="add-circle-outline" loading={progress.isPending} disabled={!(Number(amount) > 0)} onPress={() => progress.mutate(undefined as never)} />
          </DeenSection>
          <Row wrap gap={space.xs}>
            {g.status === 'active' ? <Button size="sm" variant="secondary" label="Pause" icon="pause-outline" onPress={() => act.mutate({ action: 'pause' })} /> : <Button size="sm" variant="secondary" label="Resume" icon="play-outline" onPress={() => act.mutate({ action: 'resume' })} />}
            <Button size="sm" variant="secondary" label="Mark complete" icon="checkmark-done-outline" onPress={() => setConfirmDone(true)} />
            <Button size="sm" variant="outline" label="Cancel goal" onPress={() => act.mutate({ action: 'cancel' })} />
          </Row>
        </>
      ) : null}
      <Dialog visible={confirmDone} title="Complete this goal?" body="You can still revisit this page. Completing a goal is a personal marker, not a measure of worship." confirmLabel="Mark complete" onConfirm={() => { act.mutate({ action: 'complete' }); setConfirmDone(false); }} onClose={() => setConfirmDone(false)} />
      <DeenNotice>Goals are voluntary planning aids. Pausing, adjusting or ending one is always allowed and is never treated as failure.</DeenNotice>
    </Stack>
  );
}

// ---- Reflections -----------------------------------------------------------------------------------------------
export function ReflectionsScreen() {
  const c = useDeenColors();
  const list = useQuery({ queryKey: ['deen', 'quran', 'reflections'], queryFn: () => api.deen.quran.reflections() });
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <Stack gap={space.md}>
      <DeenHero variant="duas" eyebrow="PRIVATE BY DEFAULT" title="Reflection journal" body="Read a verified ayah and its translation, then write in your own words. Nothing is shared unless you choose." />
      <Button label="Write a reflection" icon="create-outline" onPress={() => router.push('/deen/reflect')} />
      {list.data.items.length === 0 ? <EmptyState art="deen" title="No reflections yet" body="Personal reflections are kept private. Only the ones you explicitly share appear for your spouse." /> : list.data.items.map((r) => (
        <DeenCard key={r.id} onPress={() => router.push({ pathname: '/deen/reflection', params: { id: r.id } })} label={`Open reflection on ${r.surah}:${r.ayah}`}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" color={c.emerald}>SURAH {r.surah}:{r.ayah}</Text>
              <DeenPill label={r.visibility === 'shared' ? (r.authorId === r.authorId ? 'Shared with spouse' : 'Shared') : 'Private'} tone={r.visibility === 'shared' ? 'gold' : 'soft'} />
            </Row>
            <Text numberOfLines={3} color={c.text}>{r.body}</Text>
            {r.tags.length ? <Row wrap gap={4}>{r.tags.map((t) => <Pill key={t} label={`#${t}`} tone="surface" />)}</Row> : null}
            <Text variant="caption" muted>{r.authorDisplayName ? `${r.authorDisplayName} · ` : ''}{new Date(r.updatedAt).toLocaleDateString()}</Text>
          </Stack>
        </DeenCard>
      ))}
    </Stack>
  );
}

export function ReflectionScreen() {
  const c = useDeenColors();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? '';
  const me = useMe();
  const qc = useQueryClient();
  const reflection = useQuery({ queryKey: ['deen', 'quran', 'reflection', id], queryFn: () => api.deen.quran.reflection(id), enabled: Boolean(id) });
  const ayah = useQuery({ queryKey: ['deen', 'quran', 'ayah', reflection.data?.surah, reflection.data?.ayah], queryFn: () => api.deen.quran.ayah(reflection.data!.surah, reflection.data!.ayah), enabled: Boolean(reflection.data) });
  const [comment, setComment] = useState('');
  const update = useAction(async (b: { visibility?: 'private' | 'shared'; body?: string }) => api.deen.quran.updateReflection(id, b), { invalidate: [['deen', 'quran', 'reflection', id], ['deen', 'quran', 'reflections']], onDone: () => qc.invalidateQueries({ queryKey: ['deen'] }) });
  const remove = useAction(async () => api.deen.quran.deleteReflection(id), { invalidate: [['deen', 'quran', 'reflections']], onDone: () => router.back() });
  const addComment = useAction(async () => api.deen.quran.commentOnReflection(id, comment.trim()), { invalidate: [['deen', 'quran', 'reflection', id]], onDone: () => setComment('') });
  if (reflection.isLoading) return <Loading layout="cards" />;
  if (reflection.isError || !reflection.data) return <ErrorState message={errorText(reflection.error)} onRetry={() => void reflection.refetch()} />;
  const r = reflection.data;
  const mine = r.authorId === me.data?.user.id;
  return (
    <Stack gap={space.md}>
      {ayah.data ? (
        <DeenCard>
          <Stack gap={space.xs}>
            <Text variant="label" color={c.emerald}>SURAH {r.surah}:{r.ayah}</Text>
            <DeenArabic size={26}>{ayah.data.ayah.textUthmani}</DeenArabic>
            {ayah.data.ayah.translations[0] ? <Text variant="small" muted>{ayah.data.ayah.translations[0].text}</Text> : null}
            <Text variant="caption" muted>{ayah.data.ayah.translations[0]?.title ?? ''} · QuranEnc.com</Text>
          </Stack>
        </DeenCard>
      ) : null}
      <DeenCard>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <DeenPill label={r.visibility === 'shared' ? 'Shared with spouse' : 'Private'} tone={r.visibility === 'shared' ? 'gold' : 'soft'} />
            {mine ? <Text variant="caption" muted>Yours</Text> : <Text variant="caption" muted>{r.authorDisplayName ?? 'Your spouse'}</Text>}
          </Row>
          <Text variant="headline" color={c.text} style={{ lineHeight: 28 }}>{r.body}</Text>
          {r.tags.length ? <Row wrap gap={4}>{r.tags.map((t) => <Pill key={t} label={`#${t}`} tone="surface" />)}</Row> : null}
          {r.tafsirSource ? <Text variant="caption" muted>Tafsir note reference: {r.tafsirSource}</Text> : null}
          <DeenNotice>This is a personal reflection, not Quranic interpretation, tafsir or a religious ruling. Quranic Arabic and translation are shown separately above.</DeenNotice>
          {mine ? (
            <Row wrap gap={space.xs}>
              <Button size="sm" variant={r.visibility === 'shared' ? 'outline' : 'secondary'} label={r.visibility === 'shared' ? 'Make private again' : 'Share with my spouse'} icon={r.visibility === 'shared' ? 'lock-closed-outline' : 'share-outline'} loading={update.isPending} onPress={() => update.mutate({ visibility: r.visibility === 'shared' ? 'private' : 'shared' })} />
              <Button size="sm" variant="danger" label="Delete" icon="trash-outline" onPress={() => remove.mutate(undefined as never)} />
            </Row>
          ) : null}
        </Stack>
      </DeenCard>
      {r.visibility === 'shared' ? (
        <DeenSection title="Discuss together" subtitle="A gentle conversation about a shared reflection.">
          {(r.comments ?? []).map((cm) => (
            <DeenCard key={cm.id}>
              <Stack gap={2}>
                <Text variant="small" weight="semibold">{cm.authorId === me.data?.user.id ? 'You' : 'Your spouse'}</Text>
                <Text>{cm.body}</Text>
              </Stack>
            </DeenCard>
          ))}
          <TextField label="Add a comment" value={comment} onChangeText={setComment} placeholder="What stood out to you?" multiline maxLength={1500} />
          <Button label="Send comment" icon="chatbubble-outline" loading={addComment.isPending} disabled={!comment.trim()} onPress={() => addComment.mutate(undefined as never)} />
        </DeenSection>
      ) : null}
    </Stack>
  );
}

export function ReflectScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const params = useLocalSearchParams<{ surah?: string; ayah?: string }>();
  const [surah, setSurah] = useState(params.surah ?? '1');
  const [ayah, setAyah] = useState(params.ayah ?? '1');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [tafsirSource, setTafsirSource] = useState('');
  const sNum = Number(surah), aNum = Number(ayah);
  const valid = Number.isInteger(sNum) && sNum >= 1 && sNum <= 114 && Number.isInteger(aNum) && aNum >= 1 && aNum <= 286;
  const ayahQuery = useQuery({ queryKey: ['deen', 'quran', 'ayah', sNum, aNum], queryFn: () => api.deen.quran.ayah(sNum, aNum), enabled: valid });
  const create = useAction(async () => api.deen.quran.createReflection({ surah: sNum, ayah: aNum, body: body.trim(), tags: tags.split(',').map((t) => t.trim()).filter(Boolean), tafsirSource: tafsirSource.trim() || null, visibility }), {
    invalidate: [['deen', 'quran', 'reflections']], onDone: () => { toast({ message: visibility === 'shared' ? 'Reflection shared with your spouse.' : 'Reflection saved privately.', tone: 'success' }); router.back(); },
  });
  return (
    <Stack gap={space.md}>
      <DeenHero variant="duas" eyebrow="YOUR OWN WORDS" title="Write a reflection" body="Quranic Arabic and translation stay distinct from your personal thoughts." />
      <Row gap={space.sm}>
        <View style={{ flex: 1 }}><TextField label="Surah" value={surah} onChangeText={setSurah} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><TextField label="Ayah" value={ayah} onChangeText={setAyah} keyboardType="number-pad" /></View>
      </Row>
      {valid && ayahQuery.data ? (
        <DeenCard>
          <Stack gap={space.xs}>
            <Text variant="label" color={c.emerald}>VERIFIED AYAH</Text>
            <DeenArabic size={24}>{ayahQuery.data.ayah.textUthmani}</DeenArabic>
            {ayahQuery.data.ayah.translations[0] ? <Text variant="small" muted>{ayahQuery.data.ayah.translations[0].text}</Text> : null}
          </Stack>
        </DeenCard>
      ) : valid && ayahQuery.isError ? <DeenNotice tone="gold" icon="alert-circle-outline">{errorText(ayahQuery.error)}</DeenNotice> : null}
      <TextField label="Your reflection" value={body} onChangeText={setBody} placeholder="What did this verse bring to mind today?" multiline maxLength={6000} />
      <TextField label="Tags (optional, comma separated)" value={tags} onChangeText={setTags} placeholder="patience, gratitude" />
      <TextField label="Tafsir reference (optional)" value={tafsirSource} onChangeText={setTafsirSource} placeholder="Only if you are reading a licensed tafsir" />
      <Segmented value={visibility} onChange={setVisibility} label="Visibility" options={[{ value: 'private', label: 'Private', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share with spouse', icon: 'people-outline' }]} />
      <DeenNotice>Private by default. Sharing can be turned off again at any time, which hides comments too. Personal reflections are never treated as tafsir or a religious ruling.</DeenNotice>
      <Button label={visibility === 'shared' ? 'Save and share' : 'Save privately'} icon="save-outline" loading={create.isPending} disabled={!valid || !body.trim()} onPress={() => create.mutate(undefined as never)} />
    </Stack>
  );
}

// ---- Quran audio -----------------------------------------------------------------------------------------------
export function AudioScreen() {
  const c = useDeenColors();
  const params = useLocalSearchParams<{ surah?: string }>();
  const surahs = useQuery({ queryKey: ['deen', 'quran', 'surahs'], queryFn: () => api.deen.quran.surahs() });
  const reciters = useQuery({ queryKey: ['deen', 'quran', 'reciters'], queryFn: () => api.deen.quran.reciters() });
  const progressList = useQuery({ queryKey: ['deen', 'quran', 'audio-progress'], queryFn: api.deen.quran.audioProgress });
  const [surah, setSurah] = useState(Math.min(114, Math.max(1, Number(params.surah ?? 1) || 1)));
  const [reciter, setReciter] = useState<number | undefined>(undefined);
  const [repeat, setRepeat] = useState<'off' | 'surah'>('off');
  const [queue, setQueue] = useState<number[]>([]);
  const [sleepAt, setSleepAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [pendingSeekMs, setPendingSeekMs] = useState<number | null>(null);
  useEffect(() => {
    if (reciters.data && reciter === undefined) {
      const preferred = reciters.data.items.find((r) => r.available) ?? reciters.data.items[0];
      if (preferred) setReciter(preferred.id);
    }
  }, [reciters.data, reciter]);
  const audio = useQuery({ queryKey: ['deen', 'quran', 'audio', surah, reciter], queryFn: () => api.deen.quran.audio(surah, reciter), enabled: surahs.isSuccess });
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const loadedUrl = useRef<string | null>(null);
  const lastSaved = useRef(0);
  useEffect(() => { void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => undefined); }, []);
  useEffect(() => {
    const url = audio.data?.available ? audio.data.url : null;
    if (url && loadedUrl.current !== url) {
      player.replace({ uri: url });
      loadedUrl.current = url;
      lastSaved.current = 0;
    }
  }, [audio.data?.url, audio.data?.available, player]);
  useEffect(() => {
    if (pendingSeekMs !== null && status.isLoaded) {
      void player.seekTo(pendingSeekMs / 1000).then(() => player.play()).finally(() => setPendingSeekMs(null));
    }
  }, [pendingSeekMs, status.isLoaded, player]);
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!sleepAt) return;
    if (Date.now() >= sleepAt) { player.pause(); setSleepAt(null); }
  }, [tick, sleepAt, player]);
  useEffect(() => {
    if (!status.didJustFinish) return;
    if (repeat === 'surah' && audio.data?.available) { void player.seekTo(0).then(() => player.play()).catch(() => undefined); return; }
    const idx = queue.indexOf(surah);
    const next = idx >= 0 ? queue[idx + 1] : undefined;
    if (next) { setSurah(next); loadedUrl.current = null; } else { loadedUrl.current = null; }
  }, [status.didJustFinish, repeat, queue, surah, audio.data?.available, player]);
  useEffect(() => {
    if (!status.playing || !audio.data?.available) return;
    if (Date.now() - lastSaved.current < 10_000) return;
    lastSaved.current = Date.now();
    void api.deen.quran.saveAudioProgress({ surah, reciterId: reciter ?? null, positionMs: Math.floor(status.currentTime * 1000) }).catch(() => undefined);
  }, [tick, status.playing, status.currentTime, surah, reciter, audio.data?.available]);
  const names = SURAH_NAMES(surahs.data?.items ?? []);
  const edition = reciters.data?.items.find((r) => r.id === reciter);
  const saved = progressList.data?.items.find((p) => p.surah === surah);
  const inQueue = queue.includes(surah);
  const isLoadingAudio = audio.isLoading || (Boolean(audio.data?.available) && !status.isLoaded);
  return (
    <Stack gap={space.md}>
      <DeenHero variant="quran" eyebrow="DIRECT FROM THE LICENSED SOURCE" title="Quran listening" body="Calm playback with background audio, sleep timer, queue, continue listening and full recitation controls." />
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="primary" icon="sparkles-outline" label="Open Quran Immersion" onPress={() => router.push({ pathname: '/deen/immersion', params: { surah: String(surah) } })} />
        <Button size="sm" variant="secondary" icon="headset-outline" label="Listen together" onPress={() => router.push({ pathname: '/deen/listen', params: { surah: String(surah) } })} />
        <Button size="sm" variant="secondary" icon="download-outline" label="Offline & downloads" onPress={() => router.push('/deen/offline')} />
      </Row>
      <Select label="Surah" value={String(surah)} onChange={(v) => setSurah(Number(v))} options={(surahs.data?.items ?? []).map((s) => ({ value: String(s.number), label: `${s.number}. ${s.nameSimple}`, description: `${s.nameTranslated} · ${s.ayahCount} ayahs` }))} />
      {reciters.data?.items.length ? (
        <Select label="Reciter" value={reciter ? String(reciter) : null} onChange={(v) => setReciter(Number(v))} options={reciters.data.items.map((r) => ({ value: String(r.id), label: r.name, description: `${r.style ?? ''}${r.available ? '' : ' · metadata only — live audio not configured'}` }))} />
      ) : null}
      {!reciters.isLoading && !reciters.data?.available ? <DeenNotice tone="gold" icon="cloud-offline-outline">{reciters.data?.notice ?? 'Recitation streaming is not configured on this server yet.'}</DeenNotice> : null}
      {audio.data && !audio.data.available ? <DeenNotice tone="gold" icon="cloud-offline-outline">{audio.data.notice ?? 'Recitation audio is not available right now.'}</DeenNotice> : null}
      <DeenCard>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="cardTitle" style={{ flex: 1 }}>{surah}. {names[surah] ?? `Surah ${surah}`}</Text>
            {saved && saved.positionMs > 5000 ? <Chip label={`Resume ${hhmm(saved.positionMs / 1000)}`} selected onPress={() => { setPendingSeekMs(saved.positionMs); if (status.isLoaded) void player.seekTo(saved.positionMs / 1000).then(() => player.play()).finally(() => setPendingSeekMs(null)); }} /> : null}
          </Row>
          <Text variant="small" muted>{edition ? `${edition.name}${edition.style ? ` · ${edition.style}` : ''} · ${edition.license}` : 'Choose a reciter to begin.'}</Text>
          <ProgressBar value={status.duration > 0 ? status.currentTime / status.duration : 0} label="Recitation progress" color={c.emerald} />
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="caption" muted>{hhmm(status.currentTime)}</Text>
            <Text variant="caption" muted>{isLoadingAudio && audio.data?.available ? 'Buffering…' : status.duration ? hhmm(status.duration) : '—'}</Text>
          </Row>
          <Row gap={space.sm} style={{ justifyContent: 'center' }}>
            <IconButton icon="play-back" size={44} label="Back 10 seconds" disabled={!audio.data?.available} onPress={() => void player.seekTo(Math.max(0, status.currentTime - 10))} />
            <Button label={status.playing ? 'Pause' : 'Play'} icon={status.playing ? 'pause' : 'play'} disabled={!audio.data?.available || !audio.data.url} onPress={() => { if (status.playing) player.pause(); else player.play(); }} />
            <IconButton icon="play-forward" size={44} label="Forward 10 seconds" disabled={!audio.data?.available} onPress={() => void player.seekTo(Math.min(status.duration || 99999, status.currentTime + 10))} />
          </Row>
          <Row gap={space.xs} wrap>
            <Chip label={repeat === 'off' ? 'Repeat off' : 'Repeat surah'} selected={repeat !== 'off'} onPress={() => setRepeat((r) => (r === 'off' ? 'surah' : 'off'))} />
            <Chip label={inQueue ? 'In queue' : 'Add to queue'} selected={inQueue} onPress={() => setQueue((q) => (q.includes(surah) ? q.filter((x) => x !== surah) : [...q, surah]))} />
            <Chip label="15 min sleep" selected={sleepAt !== null && sleepAt - Date.now() <= 16 * 60_000} onPress={() => setSleepAt(Date.now() + 15 * 60_000)} />
            <Chip label="30 min sleep" selected={sleepAt !== null && sleepAt - Date.now() > 16 * 60_000 && sleepAt - Date.now() <= 31 * 60_000} onPress={() => setSleepAt(Date.now() + 30 * 60_000)} />
            <Chip label="45 min sleep" selected={sleepAt !== null && sleepAt - Date.now() > 31 * 60_000 && sleepAt - Date.now() <= 46 * 60_000} onPress={() => setSleepAt(Date.now() + 45 * 60_000)} />
            {sleepAt ? <Chip label={`Cancel timer (${hhmm(Math.max(0, Math.ceil((sleepAt - Date.now()) / 1000)))})`} selected onPress={() => setSleepAt(null)} /> : null}
          </Row>
          {audio.data?.attribution ? <Text variant="caption" muted>{audio.data.attribution}</Text> : null}
        </Stack>
      </DeenCard>
      {queue.length ? (
        <DeenSection title="Queue" subtitle="Plays in order when the current surah ends.">
          {queue.map((n, i) => (
            <DeenCard key={`${n}-${i}`}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{n === surah ? '▶ ' : `${i + 1}. `}{names[n] ?? `Surah ${n}`}</Text><Text variant="caption" muted>Surah {n}</Text></Stack>
                <Row gap={4}>
                  <Button size="sm" variant="secondary" label="Play" onPress={() => setSurah(n)} />
                  <IconButton icon="close-outline" size={34} label={`Remove Surah ${n} from queue`} onPress={() => setQueue((q) => q.filter((x) => x !== n))} />
                </Row>
              </Row>
            </DeenCard>
          ))}
        </DeenSection>
      ) : null}
      <DeenNotice>Audio only starts after you press Play. Background playback, lock-screen controls, Bluetooth routing and interruption handling use the system audio session. Audio streams directly from the licensed source and is never proxied through the app backend. Downloads are enabled only where the provider licence permits; this build does not cache unlicensed recitations — check Offline &amp; downloads for verified content packs. No background music is ever mixed with Quran recitation.</DeenNotice>
    </Stack>
  );
}

// ---- Synchronized listening ------------------------------------------------------------------------------------
export function ListenScreen() {
  const c = useDeenColors();
  const theme = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ surah?: string }>();
  const me = useMe();
  const active = useQuery({ queryKey: ['deen', 'listening', 'active'], queryFn: api.deen.listening.active, refetchInterval: 2500 });
  const surahs = useQuery({ queryKey: ['deen', 'quran', 'surahs'], queryFn: () => api.deen.quran.surahs() });
  const reciters = useQuery({ queryKey: ['deen', 'quran', 'reciters'], queryFn: () => api.deen.quran.reciters() });
  const envs = useQuery({ queryKey: ['deen', 'immersion', 'environments'], queryFn: api.deen.immersion.environments });
  const [surah, setSurah] = useState(Number(params.surah ?? 67));
  const [fromAyah, setFromAyah] = useState('1');
  const [reciterId, setReciterId] = useState<number | undefined>(undefined);
  const [environmentKey, setEnvironmentKey] = useState('moonlit-courtyard');
  const [showTranslation, setShowTranslation] = useState(true);
  const [fontSize, setFontSize] = useState(26);
  const [volume, setVolume] = useState(1);
  const session = active.data?.session ?? null;
  const sessionEnv = envs.data?.items.find((e) => e.key === (session?.environmentKey ?? environmentKey)) ?? envs.data?.items.find((e) => e.key === 'moonlit-courtyard');
  const passage = useQuery({
    queryKey: ['deen', 'listening', 'passage', session?.surah, session?.currentAyah, showTranslation],
    queryFn: () => api.deen.quran.surah(session!.surah, { from: Math.max(1, session!.currentAyah - 1), to: session!.currentAyah + 2, translation: showTranslation ? undefined : 'none' }),
    enabled: Boolean(session && ['active', 'paused'].includes(session.status)),
  });
  const audio = useQuery({ queryKey: ['deen', 'quran', 'audio', session?.surah, session?.reciterId], queryFn: () => api.deen.quran.audio(session!.surah, session!.reciterId ?? undefined), enabled: Boolean(session && ['active', 'paused'].includes(session.status)) });
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const loadedUrl = useRef<string | null>(null);
  const applying = useRef(false);
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }); }, []);
  useEffect(() => {
    const url = audio.data?.available ? audio.data.url : null;
    if (url && loadedUrl.current !== url) { applying.current = true; player.replace({ uri: url }); loadedUrl.current = url; setTimeout(() => { applying.current = false; }, 600); }
  }, [audio.data?.url, audio.data?.available, player]);
  // Drift correction: server is authoritative for play state and position; devices extrapolate locally.
  useEffect(() => {
    if (!session || !audio.data?.available || !status.isLoaded || applying.current) return;
    if (status.playing !== session.playing) {
      applying.current = true;
      if (session.playing) player.play(); else player.pause();
      setTimeout(() => { applying.current = false; }, 400);
    }
    const timingStart = session.currentAyah > 1 && session.positionMs === 0 ? (audio.data.timings?.[session.currentAyah - 1]?.[0] ?? 0) : 0;
    const expectedMs = session.positionMs + timingStart + (session.playing ? Math.max(0, Date.now() - session.positionUpdatedAt) : 0);
    const actualMs = status.currentTime * 1000;
    if (Math.abs(actualMs - expectedMs) > 1800) {
      applying.current = true;
      void player.seekTo(Math.max(0, expectedMs / 1000)).finally(() => setTimeout(() => { applying.current = false; }, 400));
    }
  }, [session?.version, session?.playing, session?.currentAyah, session?.updatedAt, status.isLoaded, status.playing, tick]);

  const create = useAction(async () => api.deen.listening.create({ surah, fromAyah: Math.max(1, Number(fromAyah) || 1), reciterId: reciterId ?? null, environmentKey }), {
    invalidate: [['deen', 'listening', 'active']], onDone: () => toast({ message: 'Listening invitation sent to your spouse.', tone: 'success' }),
  });
  useEffect(() => { (player as unknown as { volume?: number }).volume = volume; }, [volume, player]);
  const act = useAction(async (b: Parameters<typeof api.deen.listening.action>[1]) => api.deen.listening.action(session!.id, b), {
    onDone: (next) => { qc.setQueryData(['deen', 'listening', 'active'], { session: next }); void qc.invalidateQueries({ queryKey: ['deen', 'listening', 'active'] }); },
  });
  const send = (action: Parameters<typeof api.deen.listening.action>[1]['action'], extra: Record<string, unknown> = {}) => {
    const positionMs = Math.max(0, Math.floor(status.currentTime * 1000));
    act.mutate({ action, baseVersion: session!.version, ...(action === 'pause' && audio.data?.available ? { positionMs } : null), ...extra } as never);
  };
  if (active.isLoading || surahs.isLoading) return <Loading layout="cards" />;
  if (active.isError && !session) return <ErrorState message={errorText(active.error)} onRetry={() => void active.refetch()} />;
  const names = SURAH_NAMES(surahs.data?.items ?? []);
  if (!session) {
    const paired = me.data?.couple?.status === 'paired';
    return (
      <Stack gap={space.md}>
        <DeenHero variant="quran" eyebrow="SYNCHRONIZED FOR TWO" title="Listen together" body="Invite your spouse to a surah. Playback only starts when someone presses Play." />
        {!paired ? <DeenNotice icon="people-outline">Your spouse needs to join your couple space before you can listen together.</DeenNotice> : null}
        <Select label="Surah" value={String(surah)} onChange={(v) => setSurah(Number(v))} options={(surahs.data?.items ?? []).map((s) => ({ value: String(s.number), label: `${s.number}. ${s.nameSimple}`, description: `${s.ayahCount} ayahs · ${s.revelationPlace}` }))} />
        <TextField label="Starting ayah" value={fromAyah} onChangeText={setFromAyah} keyboardType="number-pad" />
        {reciters.data?.items.length ? <Select label="Reciter (optional)" value={reciterId ? String(reciterId) : null} onChange={(v) => setReciterId(Number(v))} options={reciters.data.items.map((r) => ({ value: String(r.id), label: r.name }))} /> : null}
        <Select label="Shared environment" value={environmentKey} onChange={setEnvironmentKey} options={(envs.data?.items ?? []).map((e) => ({ value: e.key, label: e.name, description: e.description }))} />
        {!reciters.isLoading && !reciters.data?.available ? <DeenNotice tone="gold" icon="cloud-offline-outline">Recitation streaming is not configured on this server yet, so synchronized playback controls will wait for audio to become available. You can still create an invitation.</DeenNotice> : null}
        <Button label="Invite my spouse to listen" icon="headset-outline" loading={create.isPending} disabled={!paired} onPress={() => create.mutate(undefined as never)} />
        <DeenNotice>Two devices stream audio directly from the licensed source; only playback state (surah, ayah, play/pause, timing) is synchronised. Each of you controls your own device volume, translation and font size. Microphones are never used or recorded.</DeenNotice>
        <DeenNotice>Only playback state (surah, ayah, play/pause, position) is shared during a session. Personal listening history is never broadcast, and audio is streamed directly from the licensed source.</DeenNotice>
      </Stack>
    );
  }
  const invited = session.status === 'invited';
  const closed = session.status === 'completed' || session.status === 'declined' || session.status === 'cancelled';
  const isLoadingAudio = audio.isLoading || (Boolean(audio.data?.available) && !status.isLoaded);
  const ayahTimings = audio.data?.timings ?? null;
  let activeAyah = session.currentAyah;
  if (ayahTimings) {
    const ms = status.currentTime * 1000;
    for (let i = ayahTimings.length - 1; i >= 0; i--) if (ms >= ayahTimings[i]![0]) { activeAyah = i + 1; break; }
  }
  return (
    <Stack gap={space.md}>
      <DeenCard>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={c.emerald}>LISTENING TOGETHER</Text>
              <Text variant="headline">{session.surah}. {names[session.surah] ?? `Surah ${session.surah}`}</Text>
              <Text variant="small" muted>{session.reciterName ?? 'Reciter selected by the Quran Foundation catalogue'} · Ayah {activeAyah}</Text>
            </Stack>
            <DeenPill label={session.status} tone={session.status === 'active' ? 'emerald' : session.status === 'paused' ? 'gold' : 'soft'} />
          </Row>
          {active.isError ? <DeenNotice tone="gold" icon="wifi-outline">Connection interrupted — trying to reconnect. Your session is saved.</DeenNotice> : null}
          {!closed ? (
            <Stack gap={space.xs}>
              <Row wrap gap={space.xs}>
                <Chip label={`Environment: ${sessionEnv?.name ?? 'Moonlit Courtyard'}`} selected onPress={() => undefined} />
                {(envs.data?.items ?? []).slice(0, 6).map((e) => (
                  <Chip key={e.key} label={e.name} selected={(session.environmentKey ?? environmentKey) === e.key} onPress={() => send('environment', { environmentKey: e.key })} />
                ))}
              </Row>
              <View style={{ height: 140, borderRadius: radius.lg, overflow: 'hidden' }}>
                <ImmersionBackdrop ambient={sessionEnv?.ambient ?? 'moon'} artKey={sessionEnv?.artKey} staticMode reducedMotion={theme.reduceMotion} style={{ height: 140 }} />
              </View>
            </Stack>
          ) : null}
          {closed ? (
            <Stack gap={space.sm}>
              <Text color={c.muted}>{session.status === 'completed' ? 'This listening session has ended.' : session.status === 'declined' ? 'The invitation was declined.' : 'This session was cancelled.'}</Text>
              <Button label="Start a new listening session" onPress={() => router.replace('/deen/listen')} />
            </Stack>
          ) : invited ? (
            <Stack gap={space.sm}>
              {session.isInviter ? <Text muted>Waiting for your spouse to accept. Nothing starts automatically.</Text> : (
                <Row gap={space.sm}>
                  <Button style={{ flex: 1 }} label="Accept" icon="checkmark" loading={act.isPending} onPress={() => send('accept')} />
                  <Button style={{ flex: 1 }} variant="outline" label="Decline" onPress={() => send('decline')} />
                </Row>
              )}
              {session.isInviter ? <Button variant="outline" label="Cancel invitation" onPress={() => send('cancel')} /> : null}
            </Stack>
          ) : (
            <Stack gap={space.sm}>
              {!audio.data?.available ? <DeenNotice tone="gold" icon="cloud-offline-outline">{audio.data?.notice ?? 'Audio is not configured on this server yet. Session state still syncs; connect licensed recitation to hear it.'}</DeenNotice> : null}
              <ProgressBar value={status.duration > 0 ? status.currentTime / status.duration : 0} label="Session playback" color={c.emerald} />
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="caption" muted>{hhmm(status.currentTime)}</Text>
                <Text variant="caption" muted>Ayah {activeAyah} of {surahs.data?.items.find((s) => s.number === session.surah)?.ayahCount ?? '—'}</Text>
              </Row>
              <Row gap={space.sm} style={{ justifyContent: 'center' }}>
                <Button size="md" variant="secondary" label={session.playing ? 'Pause' : 'Play'} icon={session.playing ? 'pause' : 'play'} disabled={!audio.data?.available} loading={act.isPending} onPress={() => sendingPlayPause(session, send, audio.data?.available)} />
                <Button size="md" variant="secondary" label="Previous ayah" icon="play-skip-back" disabled={!audio.data?.available} onPress={() => { const prev = Math.max(1, activeAyah - 1); send('seek', { ayah: prev, positionMs: audio.data?.timings?.[prev - 1]?.[0] ?? 0 }); }} />
                <Button size="md" variant="secondary" label="Next ayah" icon="play-skip-forward" disabled={!audio.data?.available} onPress={() => { const next = activeAyah + 1; send('seek', { ayah: next, positionMs: audio.data?.timings?.[next - 1]?.[0] ?? 0 }); }} />
              </Row>
              <Row gap={space.sm}>
                <Button style={{ flex: 1 }} variant="outline" label="Leave (keep session paused)" onPress={() => { player.pause(); send('leave'); }} />
                <Button style={{ flex: 1 }} variant="danger" label="End session" onPress={() => { player.pause(); send('complete'); }} />
              </Row>
              {passage.data ? (
                <View style={{ gap: 6 }}>
                  {passage.data.ayahs.map((a) => {
                    const isCurrent = a.ayah === activeAyah;
                    const t = a.translations[0];
                    return (
                      <View key={a.ayah} style={[{ borderRadius: radius.md, padding: space.sm, gap: 4, borderWidth: 1, borderColor: isCurrent ? c.gold : c.border, backgroundColor: isCurrent ? c.goldSoft : c.card, opacity: isCurrent ? 1 : 0.65 }]}>
                        <Text variant="caption" weight="bold" color={c.emerald}>{a.surah}:{a.ayah}{isCurrent ? ' · now' : ''}</Text>
                        <DeenArabic size={fontSize}>{a.textUthmani}</DeenArabic>
                        {showTranslation && t ? <Text variant="small" muted style={{ lineHeight: 21 }}>{t.text}</Text> : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
              <Row wrap gap={space.xs} style={{ alignItems: 'center' }}>
                <Toggle label="Translation" value={showTranslation} onChange={setShowTranslation} />
                <IconButton icon="text-outline" size={36} label="Decrease Arabic size" onPress={() => setFontSize((n) => Math.max(20, n - 2))} />
                <IconButton icon="text-outline" size={36} variant="filled" label="Increase Arabic size" onPress={() => setFontSize((n) => Math.min(40, n + 2))} />
              </Row>
              <Row gap={space.xs} style={{ alignItems: 'center' }}>
                <Text variant="caption" muted>My volume: {Math.round(volume * 100)}%</Text>
                <Button size="sm" variant="secondary" label="−" onPress={() => setVolume((v) => Math.max(0, Math.round((v - 0.2) * 10) / 10))} />
                <Button size="sm" variant="secondary" label="+" onPress={() => setVolume((v) => Math.min(1, Math.round((v + 0.2) * 10) / 10))} />
                {isLoadingAudio ? <Text variant="caption" color={c.gold}>Buffering audio…</Text> : null}
              </Row>
              <DeenNotice>Each device streams audio directly and controls its own volume, translation and font size. If one device falls behind, it silently catches up to the shared position after buffering. Pause when either of you needs a moment; leaving pauses the session so you can reconnect. Your personal listening history and reflections are never shared automatically.</DeenNotice>
            </Stack>
          )}
        </Stack>
      </DeenCard>
    </Stack>
  );
}

function sendingPlayPause(session: { playing: boolean; version: number; id: string }, send: (action: Parameters<typeof api.deen.listening.action>[1]['action'], extra?: Record<string, unknown>) => void, available: boolean | undefined) {
  if (!available) return;
  if (session.playing) send('pause');
  else send('play');
}


const styles = StyleSheet.create({
  iconBox: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  surahRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm, minHeight: 62 },
  surahNumber: { width: 38, height: 38, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  ayahCard: { borderRadius: radius.xl, padding: space.md, gap: space.sm },
  ayahBadge: { borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8, paddingVertical: 3 },
});
