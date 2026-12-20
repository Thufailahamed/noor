/** Duas library, Dua for My Spouse, shared Dua journal and the Dhikr / Tasbih experience. */
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import Svg, { Circle } from 'react-native-svg';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Button, Chip, Dialog, EmptyState, ErrorState, Icon, IconButton, Loading, Pill, Row, SearchField, Segmented, Select, Stack, Text, TextField, Toggle, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import type { DhikrCatalogItemDto, DhikrSessionDto } from '@noor-together/types';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { VoicePlayer } from '../connect/voice-player';
import { DeenArabic, DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, useDeenColors } from './shared';

const JOURNAL_CATEGORIES = ['marriage', 'family', 'health', 'children', 'education', 'career', 'rizq', 'home', 'travel', 'hajj_umrah', 'growth', 'gratitude', 'other'];
const CARD_STYLES = [
  { value: 'warm-cream-floral', label: 'Warm cream & florals' },
  { value: 'emerald-lanterns', label: 'Emerald lanterns' },
  { value: 'moonlight-garden', label: 'Moonlight garden' },
  { value: 'blossom-stationery', label: 'Blossom pink stationery' },
  { value: 'minimal-geometric', label: 'Minimal geometric' },
];

// ---- Sourced Dua catalogue -------------------------------------------------------------------------------------
export function DuasCatalogScreen() {
  const c = useDeenColors();
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const catalog = useQuery({ queryKey: ['deen', 'duas', 'catalog', category, term], queryFn: () => api.deen.duas.catalog({ category: category ?? undefined, search: term || undefined, limit: 120 }) });
  const daily = useQuery({ queryKey: ['deen', 'duas', 'daily'], queryFn: api.deen.duas.daily });
  const favorite = useAction(async ({ id, on }: { id: string; on: boolean }) => (on ? api.deen.duas.favorite(id) : api.deen.duas.unfavorite(id)), { invalidate: [['deen', 'duas', 'catalog'], ['deen', 'duas', 'daily'], ['deen', 'dashboard']] });
  if (catalog.isLoading) return <Loading layout="list" />;
  if (catalog.isError || !catalog.data) return <ErrorState message={errorText(catalog.error)} onRetry={() => void catalog.refetch()} />;
  return (
    <Stack gap={space.md}>
      <DeenHero variant="duas" eyebrow="SOURCED SUPPLICATIONS" title="Dua library" body="Supplications with their citations. Quranic duas open from the verified Quran text." />
      {daily.data?.dua ? (
        <DeenCard onPress={() => router.push({ pathname: '/deen/dua', params: { id: daily.data!.dua!.id } })} label="Open dua of the day">
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" color={c.gold}>DUA OF THE DAY</Text>
              <Pill label="Source-verified · review pending" tone="surface" />
            </Row>
            {daily.data.dua.arabic ? <DeenArabic size={26}>{daily.data.dua.arabic}</DeenArabic> : <Text variant="small" muted>Quranic supplication — open to read the verified ayahs.</Text>}
            {daily.data.dua.meaning ? <Text variant="small" muted>{daily.data.dua.meaning}</Text> : null}
            <Text variant="caption" color={c.muted}>{daily.data.dua.source}</Text>
          </Stack>
        </DeenCard>
      ) : null}
      <Row gap={space.xs} wrap>
        <Button size="sm" variant="secondary" icon="heart-outline" label="For my spouse" onPress={() => router.push('/deen/spouse')} />
        <Button size="sm" variant="secondary" icon="book-outline" label="Our dua journal" onPress={() => router.push('/deen/dua-journal')} />
        <Button size="sm" variant="secondary" icon="star-outline" label="Saved duas" onPress={() => router.push('/deen/dua-journal')} />
      </Row>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search duas, meaning or source…" />
      <Row gap={space.xs}>
        <Button size="sm" label="Search" icon="search-outline" onPress={() => setTerm(search.trim())} />
        {category ? <Chip label={`Filter: ${category.replace('_', ' ')}`} selected onPress={() => setCategory(null)} /> : null}
      </Row>
      <Select label="Category" value={category} onChange={(v) => setCategory(v)} options={catalog.data.categories.map((x) => ({ value: x.key, label: x.title, description: x.description }))} />
      <Text variant="caption" muted>{catalog.data.total} duas · Arabic Quranic duas are never re-typed; they open from the verified Quran text.</Text>
      {catalog.data.items.map((d) => (
        <DeenCard key={d.id} onPress={() => router.push({ pathname: '/deen/dua', params: { id: d.id } })} label={`Open ${d.title?.en ?? d.id}`}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="cardTitle">{d.title?.en ?? d.id}</Text>
                <Text variant="caption" color={c.muted}>{d.kind === 'quranic' ? 'Quranic supplication (reference)' : 'Transmitted supplication'} · {d.source}</Text>
              </Stack>
              <IconButton icon={d.favorite ? 'star' : 'star-outline'} size={36} label={d.favorite ? 'Remove from saved duas' : 'Save dua'} onPress={() => favorite.mutate({ id: d.id, on: !d.favorite })} />
            </Row>
            {d.arabic ? <DeenArabic size={22}>{d.arabic}</DeenArabic> : null}
            {d.meaning ? <Text variant="small" muted numberOfLines={2}>{d.meaning}</Text> : null}
          </Stack>
        </DeenCard>
      ))}
      <DeenNotice>{catalog.data.notice}</DeenNotice>
    </Stack>
  );
}

export function DuaDetailScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? '';
  const detail = useQuery({ queryKey: ['deen', 'duas', 'catalogItem', id], queryFn: () => api.deen.duas.catalogItem(id), enabled: Boolean(id) });
  const favorite = useAction(async (on: boolean) => (on ? api.deen.duas.favorite(id) : api.deen.duas.unfavorite(id)), { invalidate: [['deen', 'duas']] });
  if (detail.isLoading) return <Loading layout="cards" />;
  if (detail.isError || !detail.data) return <ErrorState message={errorText(detail.error)} onRetry={() => void detail.refetch()} />;
  const { dua, quranAyahs, source } = detail.data;
  return (
    <Stack gap={space.md}>
      <DeenCard>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <DeenPill label={dua.kind === 'quranic' ? 'Quranic supplication' : 'Transmitted supplication'} tone={dua.kind === 'quranic' ? 'gold' : 'soft'} />
            <IconButton icon={dua.favorite ? 'star' : 'star-outline'} size={36} label={dua.favorite ? 'Remove from saved duas' : 'Save dua'} onPress={() => favorite.mutate(!dua.favorite)} />
          </Row>
          <Text variant="headline">{dua.title?.en ?? dua.id}</Text>
          {dua.arabic ? <DeenArabic size={30}>{dua.arabic}</DeenArabic> : null}
          {dua.transliteration ? <Text variant="small" color={c.emerald}>{dua.transliteration}</Text> : null}
          {dua.meaning ? <Text color={c.text} style={{ lineHeight: 24 }}>{dua.meaning}</Text> : null}
          {dua.virtue ? <Text variant="small" muted>{dua.virtue.en}</Text> : null}
          <Text variant="caption" color={c.muted}>Source: {dua.source}</Text>
          {dua.kind === 'transmitted' && dua.count > 1 ? <Text variant="caption" color={c.muted}>Cited count: {dua.count} (shown with its source).</Text> : null}
        </Stack>
      </DeenCard>
      {dua.kind === 'quranic' ? (
        <DeenSection title="Verified Quran text" subtitle="Read directly from the verified Tanzil text with licensed translation.">
          {quranAyahs.map((a) => (
            <DeenCard key={`${a.surah}:${a.ayah}`}>
              <Stack gap={space.xs}>
                <Text variant="label" color={c.emerald}>{a.surah}:{a.ayah}</Text>
                <DeenArabic size={26}>{a.arabic}</DeenArabic>
                {a.translation ? <Text variant="small" muted>{a.translation}</Text> : null}
                {a.translationTitle ? <Text variant="caption" muted>{a.translationTitle} · QuranEnc.com</Text> : null}
              </Stack>
            </DeenCard>
          ))}
          {quranAyahs.length ? <Button variant="secondary" label="Open in Quran reader" icon="book-outline" onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(quranAyahs[0]!.surah), ayah: String(quranAyahs[0]!.ayah) } })} /> : null}
        </DeenSection>
      ) : null}
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon="create-outline" label="Write a personal dua like this" onPress={() => router.push({ pathname: '/deen/dua-compose', params: { kind: 'spouse' } })} />
        <Button size="sm" variant="secondary" icon="heart-outline" label="Dua for my spouse" onPress={() => router.push('/deen/spouse')} />
      </Row>
      <DeenNotice>{dua.review.note} Scholarly authenticity review is a separate gate and is not claimed here.</DeenNotice>
      {source ? <DeenNotice tone="gold" icon="library-outline">Source record: {source.title} · {source.license} · verification {source.verificationStatus}.</DeenNotice> : null}
      <Text variant="caption" muted center>Tap “Use in my journal” below to save a personal reflection with your own words.</Text>
      <Button variant="outline" label="Write my own dua" icon="create-outline" onPress={() => { toast({ message: 'Write in your own words — it will be labelled as a personal supplication.', tone: 'info' }); router.push({ pathname: '/deen/dua-compose', params: { kind: 'personal' } }); }} />
    </Stack>
  );
}

// ---- Dua for My Spouse -----------------------------------------------------------------------------------------
export function SpouseDuasScreen() {
  const c = useDeenColors();
  const me = useMe();
  const sourced = useQuery({ queryKey: ['deen', 'duas', 'catalog', 'spouse'], queryFn: () => api.deen.duas.catalog({ spouse: true, limit: 60 }) });
  const shared = useQuery({ queryKey: ['deen', 'duas', 'shared'], queryFn: api.deen.duas.shared });
  const daily = useQuery({ queryKey: ['deen', 'duas', 'daily'], queryFn: api.deen.duas.daily });
  if (sourced.isLoading) return <Loading layout="cards" />;
  if (sourced.isError || !sourced.data) return <ErrorState message={errorText(sourced.error)} onRetry={() => void sourced.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="duas" eyebrow="A SIGNATURE NOOR EXPERIENCE" title="Dua for my spouse" body="Sourced supplications, your own words, a quiet card and a private voice supplication." />
      <Row wrap gap={space.xs}>
        <Button size="sm" label="Write a dua for my spouse" icon="create-outline" onPress={() => router.push({ pathname: '/deen/dua-compose', params: { kind: 'spouse', forSpouse: '1' } })} />
        <Button size="sm" variant="secondary" label="Our dua journal" icon="book-outline" onPress={() => router.push('/deen/dua-journal')} />
      </Row>
      {daily.data?.dua ? (
        <DeenCard onPress={() => router.push({ pathname: '/deen/dua', params: { id: daily.data!.dua!.id } })} label="Open dua of the day">
          <Stack gap={space.xs}>
            <Text variant="label" color={c.gold}>A DUA TO SHARE TODAY</Text>
            {daily.data.dua.arabic ? <DeenArabic size={24}>{daily.data.dua.arabic}</DeenArabic> : <Text variant="small" muted>Open this Quranic dua in the reader.</Text>}
            {daily.data.dua.meaning ? <Text variant="small" muted>{daily.data.dua.meaning}</Text> : null}
            <Text variant="caption" muted>{daily.data.dua.source}</Text>
          </Stack>
        </DeenCard>
      ) : null}
      {shared.data?.items?.length ? (
        <DeenSection title="Shared with you" subtitle="Duas your spouse explicitly shared. Private entries never appear here.">
          {shared.data.items.map((d) => (
            <DeenCard key={d.id} onPress={() => router.push({ pathname: '/deen/dua-compose', params: { id: d.id } })} label={`Open shared dua ${d.title ?? ''}`}>
              <Stack gap={4}>
                <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle">{d.title || 'A dua for us'}</Text><DeenPill label="Shared" tone="gold" /></Row>
                <Text color={c.text}>{d.body}</Text>
                {d.reflection ? <Text variant="caption" muted>{d.reflection}</Text> : null}
              </Stack>
            </DeenCard>
          ))}
        </DeenSection>
      ) : null}
      {!me.data?.couple?.partner ? <DeenNotice icon="people-outline">Your spouse has not joined yet. You can still write private duas; sharing becomes available once you are paired.</DeenNotice> : null}
      <DeenSection title="Sourced duas for marriage & family" subtitle="Quranic references and transmitted supplications with their citations.">
        {sourced.data.items.map((d) => (
          <DeenCard key={d.id} onPress={() => router.push({ pathname: '/deen/dua', params: { id: d.id } })} label={`Open ${d.title?.en ?? d.id}`}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="cardTitle" style={{ flex: 1 }}>{d.title?.en ?? 'Supplication'}</Text>
                <DeenPill label={d.kind === 'quranic' ? 'Quranic' : 'Transmitted'} tone={d.kind === 'quranic' ? 'gold' : 'soft'} />
              </Row>
              {d.arabic ? <DeenArabic size={22}>{d.arabic}</DeenArabic> : null}
              {d.meaning ? <Text variant="small" muted numberOfLines={2}>{d.meaning}</Text> : null}
              <Text variant="caption" muted>{d.source}</Text>
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenNotice>Personal supplications are never presented as Quran or Hadith. We never claim a dua guarantees a particular outcome, and no rewards or points are given for making dua.</DeenNotice>
    </Stack>
  );
}

// ---- Shared Dua journal ----------------------------------------------------------------------------------------
export function DuaJournalScreen() {
  const c = useDeenColors();
  const [filter, setFilter] = useState<'all' | 'mine' | 'spouse' | 'shared' | 'favorites' | 'archived'>('all');
  const list = useQuery({ queryKey: ['deen', 'duas', 'list', filter], queryFn: () => api.deen.duas.list({ filter }) });
  const exportToast = useToast();
  const exportMutation = useAction(async (format: 'json' | 'text') => api.deen.duas.exportData(format), {
    onDone: async (res) => {
      try {
        const text = res.content ?? JSON.stringify(res.items ?? [], null, 2);
        const path = `${FileSystem.cacheDirectory ?? ''}noor-dua-journal.${res.format === 'text' ? 'txt' : 'json'}`;
        await FileSystem.writeAsStringAsync(path, text);
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path);
        else exportToast({ message: 'Export saved to a file on this device, but sharing is unavailable here.', tone: 'info' });
      } catch {
        exportToast({ message: 'Your dua journal could not be exported. Please try again.', tone: 'error' });
      }
    },
  });
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <Stack gap={space.md}>
      <DeenHero variant="duas" eyebrow="PRIVATE BY DEFAULT" title="Our dua journal" body="Write personal supplications, choose to share selected ones, and keep a quiet record of your own words." />
      <Row wrap gap={space.xs}>
        <Button size="sm" label="New dua" icon="create-outline" onPress={() => router.push({ pathname: '/deen/dua-compose', params: { kind: 'personal' } })} />
        <Button size="sm" variant="secondary" label="Write for my spouse" icon="heart-outline" onPress={() => router.push({ pathname: '/deen/dua-compose', params: { kind: 'spouse', forSpouse: '1' } })} />
        <Button size="sm" variant="secondary" label="Sourced dua library" icon="book-outline" onPress={() => router.push('/deen/duas')} />
      </Row>
      <Segmented value={filter === 'archived' ? 'archived' : filter} onChange={(v) => setFilter(v)} label="Journal filter" options={[{ value: 'all', label: 'All' }, { value: 'mine', label: 'Mine' }, { value: 'spouse', label: 'For spouse' }, { value: 'shared', label: 'Shared' }, { value: 'favorites', label: 'Saved' }, { value: 'archived', label: 'Archived' }]} />
      {list.data.items.length === 0 ? <EmptyState art="deen" title="No duas here yet" body="Personal duas are private by default. Only entries you explicitly share can be seen by your spouse." actionLabel="Write a dua" onAction={() => router.push('/deen/dua-compose')} /> : list.data.items.map((d) => (
        <DeenCard key={d.id} onPress={() => router.push({ pathname: '/deen/dua-compose', params: { id: d.id } })} label={`Open ${d.title || 'dua'}`}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" color={c.emerald}>{d.kind === 'spouse' || d.forSpouse ? 'FOR MY SPOUSE' : 'PERSONAL DUA'} · {d.category.toUpperCase()}</Text>
              <DeenPill label={d.visibility === 'shared' ? 'Shared' : 'Private'} tone={d.visibility === 'shared' ? 'gold' : 'soft'} />
            </Row>
            {d.title ? <Text variant="cardTitle">{d.title}</Text> : null}
            <Text color={c.text} numberOfLines={3}>{d.body}</Text>
            {d.reflection ? <Text variant="small" muted numberOfLines={2}>{d.reflection}</Text> : null}
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="caption" muted>{d.mine ? 'Yours' : d.authorDisplayName ?? 'Your spouse'} · {new Date(d.updatedAt).toLocaleDateString()}</Text>
              {d.favorite ? <Icon name="star" size={15} color={c.gold} /> : null}
            </Row>
            {d.cardKey ? <Text variant="caption" color={c.gold}>Card style: {d.cardKey.replaceAll('-', ' ')}</Text> : null}
            {d.voiceMediaId ? <VoicePlayer mediaId={d.voiceMediaId} compact label="Voice supplication" /> : null}
          </Stack>
        </DeenCard>
      ))}
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" label="Export JSON" icon="download-outline" onPress={() => exportMutation.mutate('json')} />
        <Button size="sm" variant="secondary" label="Export text" icon="document-text-outline" onPress={() => exportMutation.mutate('text')} />
      </Row>
      <DeenNotice>Entries are private unless you choose “Share with my spouse.” You can make any shared entry private again, which immediately hides it and its comments.</DeenNotice>
    </Stack>
  );
}

export function DuaComposeScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const params = useLocalSearchParams<{ id?: string; kind?: string; forSpouse?: string }>();
  const id = params.id;
  const existing = useQuery({ queryKey: ['deen', 'duas', 'item', id], queryFn: () => api.deen.duas.get(id!), enabled: Boolean(id) });
  const [kind, setKind] = useState<'personal' | 'spouse'>(params.kind === 'spouse' ? 'spouse' : 'personal');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('marriage');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [forSpouse, setForSpouse] = useState(params.forSpouse === '1' || params.kind === 'spouse');
  const [reflection, setReflection] = useState('');
  const [cardKey, setCardKey] = useState<string | null>(null);
  const [favorite, setFavorite] = useState(false);
  const [voiceMediaId, setVoiceMediaId] = useState<string | null>(null);
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const loaded = useRef(false);
  useEffect(() => {
    if (!existing.data || loaded.current) return;
    const d = existing.data;
    loaded.current = true;
    setKind(d.kind); setTitle(d.title ?? ''); setBody(d.body); setCategory(d.category); setVisibility(d.visibility);
    setForSpouse(d.forSpouse); setReflection(d.reflection ?? ''); setCardKey(d.cardKey); setFavorite(d.favorite); setVoiceMediaId(d.voiceMediaId);
  }, [existing.data]);
  const create = useAction(async () => api.deen.duas.create({ kind, title: title.trim() || null, body: body.trim(), category, forSpouse, visibility, reflection: reflection.trim() || null, cardKey, voiceMediaId, favorite }), {
    invalidate: [['deen', 'duas'], ['deen', 'dashboard']], onDone: () => { toast({ message: visibility === 'shared' ? 'Dua saved and shared with your spouse.' : 'Dua saved privately.', tone: 'success' }); router.back(); },
  });
  const update = useAction(async () => {
    await api.deen.duas.update(id!, { kind, title: title.trim() || null, body: body.trim(), category, forSpouse, reflection: reflection.trim() || null, cardKey, favorite, voiceMediaId });
    if (visibility !== existing.data?.visibility) await api.deen.duas.share(id!, { visibility, sendNotification: visibility === 'shared' });
  }, { invalidate: [['deen', 'duas'], ['deen', 'dashboard']], onDone: () => { toast({ message: 'Dua updated.', tone: 'success' }); router.back(); } });
  const remove = useAction(async () => api.deen.duas.remove(id!), { invalidate: [['deen', 'duas'], ['deen', 'dashboard']], onDone: () => router.back() });
  const toggleRecord = async () => {
    try {
      if (!recording) {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) { toast({ message: 'Microphone permission is needed to record a voice supplication.', tone: 'error' }); return; }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRecording(true);
      } else {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
        setRecording(false);
        const uri = recorder.uri;
        if (uri) {
          setUploading(true);
          const data = await (await fetch(uri)).arrayBuffer();
          const uploaded = await api.uploadMedia(data, 'audio/mp4');
          setVoiceMediaId(uploaded.id); setVoiceUri(uri);
          setUploading(false);
          toast({ message: 'Voice supplication recorded privately.', tone: 'success' });
        }
      }
    } catch {
      setRecording(false); setUploading(false);
      toast({ message: 'Could not record audio right now.', tone: 'error' });
    }
  };
  if (id && existing.isLoading) return <Loading layout="cards" />;
  if (id && existing.isError) return <ErrorState message={errorText(existing.error)} onRetry={() => void existing.refetch()} />;
  const sharedNow = id ? existing.data?.visibility === 'shared' : false;
  return (
    <Stack gap={space.md}>
      <DeenNotice tone="gold" icon="create-outline">Your own words only. Personal duas are never labelled Quran or Hadith, and no reward or guaranteed outcome is attached.</DeenNotice>
      <Segmented value={kind} onChange={(v) => { setKind(v); if (v === 'spouse') setForSpouse(true); }} label="Dua kind" options={[{ value: 'personal', label: 'Personal dua', icon: 'heart-outline' }, { value: 'spouse', label: 'For my spouse', icon: 'people-outline' }]} />
      <TextField label="Title (optional)" value={title} onChangeText={setTitle} placeholder="For patience and gentleness" maxLength={120} />
      <TextField label="Your dua" value={body} onChangeText={setBody} placeholder="Write your supplication in your own words…" multiline maxLength={4000} />
      <Select label="Category" value={category} onChange={setCategory} options={JOURNAL_CATEGORIES.map((x) => ({ value: x, label: x.replace('_', ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()) }))} />
      <Toggle label="This dua is for my spouse" value={forSpouse} onChange={setForSpouse} />
      <TextField label="Gratitude or reflection (optional)" value={reflection} onChangeText={setReflection} placeholder="In your own words — not a claim about acceptance." multiline maxLength={2000} />
      <Select label="Dua card style" value={cardKey} onChange={setCardKey} options={CARD_STYLES} />
      {cardKey ? (
        <View style={[styles.duaCardPreview, { backgroundColor: cardKey === 'blossom-stationery' ? '#FFF6FA' : c.ivory, borderColor: c.gold }]}>
          <Svg width={40} height={40} viewBox="0 0 40 40"><Circle cx={20} cy={20} r={18} fill={cardKey === 'emerald-lanterns' ? c.emerald : cardKey === 'blossom-stationery' ? '#E8B4C1' : c.gold} opacity={0.25} /><Circle cx={20} cy={16} r={10} fill="none" stroke={c.gold} strokeWidth={1.5} /><Circle cx={20} cy={20} r={14} fill="none" stroke={c.gold} strokeWidth={0.8} /></Svg>
          <Stack gap={4} style={{ flex: 1 }}>
            <Text variant="label" color={c.gold}>PERSONAL SUPPLICATION</Text>
            <Text style={{ fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 20, color: c.deep }}>{title || 'A dua from my heart'}</Text>
            <Text variant="small" color={c.muted}>A personal supplication, not Quran or Hadith.</Text>
          </Stack>
        </View>
      ) : null}
      <Toggle label="Save to favourites" value={favorite} onChange={setFavorite} />
      <DeenSection title="Voice supplication (optional)" subtitle="Recorded to private couple media and never public.">
        <Row gap={space.sm} wrap>
          <Button size="sm" variant={recording ? 'danger' : 'secondary'} icon={recording ? 'stop-circle-outline' : 'mic-outline'} label={recording ? 'Stop & save recording' : 'Record'} loading={uploading} onPress={() => void toggleRecord()} />
          {voiceMediaId && !recording ? <VoicePlayer mediaId={voiceMediaId} compact label="Your voice supplication" /> : null}
          {voiceUri && !voiceMediaId ? <Text variant="caption" muted>Uploading…</Text> : null}
        </Row>
      </DeenSection>
      <DeenSection title="Visibility">
        <Segmented value={visibility} onChange={setVisibility} label="Who can read this" options={[{ value: 'private', label: 'Only me', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share with spouse', icon: 'people-outline' }]} />
        <DeenNotice icon="eye-outline">You are choosing what your spouse can see: {visibility === 'shared' ? 'the dua text, title, category, reflection, card style and voice recording (if any).' : 'nothing — this entry stays completely private.'}</DeenNotice>
        {sharedNow && visibility === 'private' ? <DeenNotice tone="gold">Saving will make this shared dua private again and hide it from your spouse immediately.</DeenNotice> : null}
      </DeenSection>
      <Button label={id ? 'Save changes' : visibility === 'shared' ? 'Save & share with spouse' : 'Save privately'} icon="save-outline" loading={create.isPending || update.isPending} disabled={!body.trim()} onPress={() => (id ? update.mutate(undefined as never) : create.mutate(undefined as never))} />
      {id ? <Button variant="danger" label="Delete this dua" icon="trash-outline" onPress={() => setConfirmDelete(true)} /> : null}
      <Dialog visible={confirmDelete} title="Delete this dua?" body="It will be removed from your journal and hidden from your spouse." confirmLabel="Delete" destructive onConfirm={() => { remove.mutate(undefined as never); setConfirmDelete(false); }} onClose={() => setConfirmDelete(false)} />
    </Stack>
  );
}

// ---- Dhikr & Tasbih ---------------------------------------------------------------------------------------------
const STYLE_LABELS: Record<string, string> = { wood: 'Natural wooden beads', emerald: 'Emerald stone', pearl: 'Pearl', midnight: 'Midnight blue', blossom: 'Blossom', rose_quartz: 'Rose quartz-inspired', amber: 'Amber', minimal: 'Minimal digital' };
const STYLE_COLORS: Record<string, string> = { wood: '#A97448', emerald: '#327A62', pearl: '#F3EEE4', midnight: '#243A63', blossom: '#D45D8C', rose_quartz: '#E7B6C7', amber: '#C8832F', minimal: '#7A8A82' };

function TasbihCircle({ count, target, color }: { count: number; target: number; color: string }) {
  const c = useDeenColors();
  const progress = target > 0 ? Math.min(1, count / target) : 0;
  const beads = 33;
  const activeBeads = Math.round(progress * beads);
  return (
    <View style={styles.tasbihWrap}>
      <Svg width={244} height={244} viewBox="0 0 244 244">
        {Array.from({ length: beads }, (_, i) => {
          const angle = (i / beads) * Math.PI * 2 - Math.PI / 2;
          const x = 122 + Math.cos(angle) * 102;
          const y = 122 + Math.sin(angle) * 102;
          return <Circle key={i} cx={x} cy={y} r={i < activeBeads ? 7 : 5.2} fill={i < activeBeads ? color : c.border} opacity={i < activeBeads ? 1 : 0.85} />;
        })}
        <Circle cx={122} cy={122} r={76} fill={c.card} stroke={c.border} strokeWidth={1.5} />
      </Svg>
      <View style={styles.tasbihCenter} pointerEvents="none">
        <Text variant="display" color={c.emerald} style={{ fontSize: 48, lineHeight: 54 }}>{count}</Text>
        <Text variant="caption" muted>of {target}</Text>
      </View>
    </View>
  );
}

export function DhikrScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const catalog = useQuery({ queryKey: ['deen', 'dhikr', 'catalog'], queryFn: () => api.deen.dhikr.catalog() });
  const prefs = useQuery({ queryKey: ['deen', 'preferences'], queryFn: api.deen.preferences });
  const sessions = useQuery({ queryKey: ['deen', 'dhikr', 'sessions'], queryFn: api.deen.dhikr.sessions });
  const [adhkarPeriod, setAdhkarPeriod] = useState<'morning' | 'evening'>('morning');
  const [arabicSize, setArabicSize] = useState(28);
  const daily = useQuery({ queryKey: ['deen', 'dhikr', 'daily', adhkarPeriod], queryFn: () => api.deen.dhikr.daily(adhkarPeriod) });
  const [selected, setSelected] = useState<DhikrCatalogItemDto | null>(null);
  const [target, setTarget] = useState(33);
  const [customTarget, setCustomTarget] = useState('33');
  const [count, setCount] = useState(0);
  const [style, setStyle] = useState<DhikrSessionDto['style']>('wood');
  const [haptics, setHaptics] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const inited = useRef(false);
  useEffect(() => {
    if (inited.current) return;
    if (prefs.data) { setStyle(prefs.data.preferences.tasbihStyle); setHaptics(prefs.data.preferences.tasbihHaptics); }
    if (catalog.data?.items.length && !selected) {
      inited.current = true;
      const first = catalog.data.items[0]!;
      setSelected(first); setTarget(first.prescribedCount ?? 33); setCustomTarget(String(first.prescribedCount ?? 33));
    }
  }, [prefs.data, catalog.data, selected]);
  const saveSession = useAction(async () => api.deen.dhikr.createSession({ dhikrId: selected?.id ?? null, label: selected ? (selected.transliteration ?? selected.meaning ?? 'Dhikr') : 'Personal dhikr', target, origin: selected?.countIsSourced && target === selected.prescribedCount ? 'sourced' : 'personal', style, count }), {
    invalidate: [['deen', 'dhikr', 'sessions']], onDone: () => toast({ message: 'Dhikr session saved privately.', tone: 'success' }),
  });
  const removeSession = useAction(async (id: string) => api.deen.dhikr.deleteSession(id), { invalidate: [['deen', 'dhikr', 'sessions']] });
  const tap = () => {
    const next = count + 1;
    setCount(next);
    if (haptics) {
      if (next >= target) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      else void Haptics.selectionAsync().catch(() => undefined);
    }
  };
  const choose = (d: DhikrCatalogItemDto) => {
    setSelected(d); setCount(0);
    const t = d.prescribedCount ?? 33;
    setTarget(t); setCustomTarget(String(t));
  };
  if (catalog.isLoading) return <Loading layout="cards" />;
  if (catalog.isError || !catalog.data) return <ErrorState message={errorText(catalog.error)} onRetry={() => void catalog.refetch()} />;
  const personalTargetActive = !(selected?.countIsSourced && target === selected?.prescribedCount);
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="dhikr" eyebrow="REMEMBRANCE" title="Dhikr & Tasbih" body="A calm, private counter with no leaderboards and no virtual currency." />
      <DeenCard>
        <Stack gap={space.md} style={{ alignItems: 'center' }}>
          {selected ? (
            <Stack gap={space.xs} style={{ alignItems: 'center' }}>
              <Text variant="label" color={c.emerald}>{selected.kind === 'quranic' ? 'QURANIC DHIKR REFERENCE' : 'SOURCED DHIKR'}</Text>
              {selected.arabic ? <DeenArabic size={arabicSize} color={c.text}>{selected.arabic}</DeenArabic> : <Text variant="small" muted>Open the Quran reader for this reference.</Text>}
              <Row gap={space.xs}>
                <IconButton icon="text-outline" size={34} label="Decrease Arabic text size" onPress={() => setArabicSize((n) => Math.max(20, n - 2))} />
                <IconButton icon="text-outline" size={34} variant="filled" label="Increase Arabic text size" onPress={() => setArabicSize((n) => Math.min(42, n + 2))} />
              </Row>
              {selected.transliteration ? <Text weight="semibold" color={c.emerald}>{selected.transliteration}</Text> : null}
              {selected.meaning ? <Text variant="small" muted center>{selected.meaning}</Text> : null}
              <Text variant="caption" muted center>{selected.source}</Text>
            </Stack>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={`Count dhikr. ${count} of ${target}`} accessibilityHint="Increments the private counter" onPress={tap}
            style={({ pressed }) => ({ opacity: pressed ? 0.86 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <TasbihCircle count={count} target={target} color={STYLE_COLORS[style] ?? c.emerald} />
          </Pressable>
          <Row gap={space.sm} wrap style={{ justifyContent: 'center' }}>
            <Button variant="secondary" size="sm" label="Save session" icon="save-outline" loading={saveSession.isPending} onPress={() => saveSession.mutate(undefined as never)} />
            <Button variant="outline" size="sm" label="Reset" icon="refresh-outline" onPress={() => setConfirmReset(true)} />
          </Row>
          <Text variant="caption" muted center>{selected?.countIsSourced ? `Sourced count: ${selected.prescribedCount}. ` : ''}{personalTargetActive ? 'Personal target selected — this is your own count, not a sourced prescription.' : 'Using the count attributed to the cited source.'}</Text>
        </Stack>
      </DeenCard>
      <DeenSection title="Count target">
        <Row wrap gap={space.xs}>
          {[33, 100, 1000].map((n) => <Chip key={n} label={`${n}`} selected={target === n} onPress={() => { setTarget(n); setCount(0); setCustomTarget(String(n)); }} />)}
          {selected?.prescribedCount && ![33, 100, 1000].includes(selected.prescribedCount) ? <Chip label={`Sourced ${selected.prescribedCount}`} selected={target === selected.prescribedCount} onPress={() => { setTarget(selected.prescribedCount!); setCount(0); setCustomTarget(String(selected.prescribedCount)); }} /> : null}
        </Row>
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TextField label="Custom personal target" value={customTarget} onChangeText={setCustomTarget} keyboardType="number-pad" /></View>
          <Button size="md" variant="secondary" label="Set" onPress={() => { const n = Math.max(1, Math.min(100_000, Math.round(Number(customTarget) || 1))); setTarget(n); setCount(0); }} />
        </Row>
      </DeenSection>
      <DeenSection title="Tasbih style">
        <Row wrap gap={space.xs}>
          {catalog.data.styles.map((s) => <Chip key={s} label={STYLE_LABELS[s] ?? s} selected={style === s} onPress={() => setStyle(s as DhikrSessionDto['style'])} />)}
        </Row>
        <Toggle label="Haptic feedback" value={haptics} onChange={setHaptics} hint="Optional gentle vibration on each count. Respects your device’s haptics/reduced feedback preferences." />
        <Text variant="caption" muted>Counting is fully usable offline and remains on this device until you choose to save a session. No leaderboards, rankings or public sharing exist.</Text>
        <DeenNotice>Your counts are private. No coins, XP, religious merit points or competitive comparisons are ever awarded for Dhikr.</DeenNotice>
      </DeenSection>
      <DeenSection title={adhkarPeriod === 'morning' ? 'Morning adhkar' : 'Evening adhkar'} subtitle="A deterministic daily selection from published adhkar." action={<Row gap={4}><Chip label="Morning" selected={adhkarPeriod === 'morning'} onPress={() => setAdhkarPeriod('morning')} /><Chip label="Evening" selected={adhkarPeriod === 'evening'} onPress={() => setAdhkarPeriod('evening')} /></Row>}>
        {(daily.data?.items ?? []).map((d) => (
          <DeenCard key={d.id} onPress={() => choose(d)} label={`Select ${d.transliteration ?? d.id}`}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle" style={{ flex: 1 }}>{d.transliteration ?? d.source}</Text>{d.prescribedCount ? <Pill label={`${d.prescribedCount}×`} tone="surface" /> : null}</Row>
              {d.arabic ? <DeenArabic size={22}>{d.arabic}</DeenArabic> : null}
              {d.meaning ? <Text variant="small" muted numberOfLines={2}>{d.meaning}</Text> : null}
              <Text variant="caption" muted>{d.source}</Text>
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenSection title="Sourced adhkar library" subtitle="Select an item to begin counting.">
        {catalog.data.items.slice(0, 30).map((d) => (
          <DeenCard key={d.id} onPress={() => choose(d)} label={`Select ${d.transliteration ?? d.id}`}>
            <Row gap={space.sm}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text weight="semibold" numberOfLines={1}>{d.transliteration ?? 'Dhikr'}</Text>
                <Text variant="caption" muted numberOfLines={1}>{d.meaning ?? d.source}</Text>
              </Stack>
              {d.prescribedCount ? <Pill label={`${d.prescribedCount}×`} tone="surface" /> : null}
              <Icon name="chevron-forward" size={16} color={c.muted} />
            </Row>
          </DeenCard>
        ))}
        <DeenNotice>{catalog.data.notice}</DeenNotice>
      </DeenSection>
      {sessions.data?.items?.length ? (
        <DeenSection title="Recent private sessions">
          {sessions.data.items.slice(0, 5).map((s) => (
            <DeenCard key={s.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text weight="semibold" numberOfLines={1}>{s.label}</Text>
                  <Text variant="caption" muted>{s.count} / {s.target} · {s.origin === 'sourced' ? 'Sourced count' : 'Personal target'} · {STYLE_LABELS[s.style] ?? s.style}</Text>
                </Stack>
                <IconButton icon="trash-outline" size={36} label="Delete session" onPress={() => removeSession.mutate(s.id)} />
              </Row>
            </DeenCard>
          ))}
        </DeenSection>
      ) : null}
      <Dialog visible={confirmReset} title="Reset the counter?" body="Your current count will return to zero. Saved sessions are not affected." confirmLabel="Reset counter" destructive onConfirm={() => { setCount(0); setConfirmReset(false); }} onClose={() => setConfirmReset(false)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  duaCardPreview: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, borderWidth: 1, padding: space.md },
  tasbihWrap: { width: 244, height: 244, alignItems: 'center', justifyContent: 'center' },
  tasbihCenter: { position: 'absolute', alignItems: 'center' },
});
