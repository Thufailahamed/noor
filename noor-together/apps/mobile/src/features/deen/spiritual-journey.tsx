/** Our Spiritual Journey: a voluntary private/shared memory timeline. Never auto-filled from worship records. */
import { useEffect, useState } from 'react';
import { Share, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, DateField, Dialog, ErrorState, Loading, Row, Segmented, Select, Stack, Text, TextField, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import type { SpiritualJourneyEntryDto } from '@noor-together/types';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { pickPhoto, PrivateImage } from '../connect/ui';
import { DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, useDeenColors } from './shared';

const CATEGORY_LABELS: Record<string, string> = {
  first_ramadan: 'First Ramadan together', quran_session: 'Shared Quran session', reflection: 'Shared reflection', learning: 'Learning together',
  hajj_umrah: 'Hajj & Umrah preparation', eid: 'Eid memory', family_milestone: 'Family milestone', charity: 'Shared charity plan', gratitude: 'Gratitude', other: 'Other',
};

export function SpiritualJourneyScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const list = useQuery({ queryKey: ['deen', 'spiritual-journey'], queryFn: api.deen.spiritualJourney.list });
  const remove = useAction(async (id: string) => api.deen.spiritualJourney.remove(id), { invalidate: [['deen', 'spiritual-journey']], onDone: () => toast({ message: 'Entry deleted.', tone: 'success' }) });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'shared' | 'private'>('all');
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  const items = list.data.items.filter((e) => filter === 'all' ? true : filter === 'shared' ? e.visibility === 'shared' : e.visibility === 'private');
  const exportJourney = async () => {
    try {
      const data = await api.deen.spiritualJourney.exportData('text');
      await Share.share({ message: data.content || `Our Spiritual Journey (${data.count ?? 0} entries)` });
    } catch { toast({ message: 'Could not prepare the export right now.', tone: 'error' }); }
  };
  const renderEntry = (e: SpiritualJourneyEntryDto) => (
    <DeenCard key={e.id}>
      <Stack gap={space.sm}>
        {e.photoMediaId ? <PrivateImage mediaId={e.photoMediaId} style={styles.photo} label="Journey memory photo" /> : null}
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="label" color={c.emerald}>{CATEGORY_LABELS[e.category]?.toUpperCase() ?? e.category.toUpperCase()} · {e.entryDate}</Text>
            <Text variant="cardTitle" color={c.text}>{e.title}</Text>
          </Stack>
          <DeenPill label={e.visibility === 'shared' ? (e.mine ? 'Shared with spouse' : 'From your spouse') : 'Private'} tone={e.visibility === 'shared' ? 'gold' : 'soft'} />
        </Row>
        {e.body ? <Text color={c.text} style={{ lineHeight: 23 }}>{e.body}</Text> : null}
        {e.mine ? (
          <Row wrap gap={space.xs}>
            <Button size="sm" variant="secondary" icon="create-outline" label="Edit" onPress={() => router.push({ pathname: '/deen/spiritual-journey-entry', params: { id: e.id } })} />
            <Button size="sm" variant="outline" icon="trash-outline" label="Delete" onPress={() => setConfirmId(e.id)} />
          </Row>
        ) : null}
      </Stack>
    </DeenCard>
  );
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="dashboard" eyebrow="A VOLUNTARY SHARED TIMELINE" title="Our Spiritual Journey" body="Keep meaningful moments you choose to remember — a first Ramadan, an Eid, a learning evening, a family milestone." />
      <DeenNotice icon="lock-closed-outline">Nothing is added automatically from prayer, fasting, Quran or Dhikr records. Private entries stay private until you share them. This timeline is never a measure of faith or religious achievement — it is simply a place for memories.</DeenNotice>
      <Row wrap gap={space.xs}>
        <Button label="Add a memory" icon="add-circle-outline" onPress={() => router.push('/deen/spiritual-journey-entry')} />
        <Button variant="secondary" label="Export our journey" icon="download-outline" onPress={() => void exportJourney()} />
        <Button variant="secondary" label="Dua Garden" icon="flower-outline" onPress={() => router.push('/deen/dua-garden')} />
      </Row>
      <Row wrap gap={space.xs}>
        {(['all', 'shared', 'private'] as const).map((f) => <Chip key={f} label={f === 'all' ? 'All' : f === 'shared' ? 'Shared entries' : 'My private entries'} selected={filter === f} onPress={() => setFilter(f)} />)}
      </Row>
      {items.length === 0 ? <Text variant="small" muted>No memories here yet. Add one whenever something feels worth keeping.</Text> : items.map(renderEntry)}
      <DeenNotice tone="gold">Export includes your own entries and entries your spouse explicitly shared, with photo references for your private records. Phase 7 scrapbooks will be able to read this export without changing these privacy rules.</DeenNotice>
      <Dialog visible={Boolean(confirmId)} title="Delete this memory?" body="It will be removed from your timeline. This cannot be undone." confirmLabel="Delete memory" destructive loading={remove.isPending} onConfirm={() => { if (confirmId) remove.mutate(confirmId); setConfirmId(null); }} onClose={() => setConfirmId(null)} />
    </Stack>
  );
}

export function SpiritualJourneyEntryScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id;
  const toast = useToast();
  const me = useMe();
  const list = useQuery({ queryKey: ['deen', 'spiritual-journey'], queryFn: api.deen.spiritualJourney.list });
  const existing = list.data?.items.find((e) => e.id === id && e.mine);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<SpiritualJourneyEntryDto['category']>('gratitude');
  const [entryDate, setEntryDate] = useState<string | null>(new Date().toISOString().slice(0, 10));
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [photoMediaId, setPhotoMediaId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (existing && !loaded) {
      setLoaded(true);
      setTitle(existing.title); setBody(existing.body ?? ''); setCategory(existing.category); setEntryDate(existing.entryDate); setVisibility(existing.visibility); setPhotoMediaId(existing.photoMediaId);
    }
  }, [existing, loaded]);
  const paired = Boolean(me.data?.couple?.partner);
  const save = useAction(async () => {
    const payload = { title: title.trim(), body: body.trim() || null, category, entryDate: entryDate ?? new Date().toISOString().slice(0, 10), visibility, photoMediaId };
    if (id) return api.deen.spiritualJourney.update(id, payload);
    return api.deen.spiritualJourney.create(payload);
  }, { invalidate: [['deen', 'spiritual-journey']], onDone: () => { toast({ message: visibility === 'shared' ? 'Memory saved and shared with your spouse.' : 'Memory saved privately.', tone: 'success' }); router.back(); } });
  const addPhoto = async () => {
    if (!paired) { toast({ message: 'Pair with your spouse before adding photos.', tone: 'info' }); return; }
    setUploading(true);
    try { const picked = await pickPhoto(); if (picked) setPhotoMediaId(picked.mediaId); } catch { toast({ message: 'Could not add that photo right now.', tone: 'error' }); }
    setUploading(false);
  };
  if (id && list.isLoading) return <Loading layout="cards" />;
  if (id && list.isError) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  if (id && list.data && !existing) return <ErrorState message="This memory was not found in your timeline." onRetry={() => router.back()} />;
  return (
    <Stack gap={space.md}>
      <DeenHero variant="dashboard" eyebrow={id ? 'EDIT MEMORY' : 'NEW MEMORY'} title="A moment to remember" body="A small note, a photograph, a date — kept privately or shared on purpose." />
      <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Our first iftar together" maxLength={140} />
      <Select label="Category" value={category} onChange={(v) => setCategory(v as SpiritualJourneyEntryDto['category'])} options={Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))} />
      <DateField label="Date" value={entryDate} onChange={setEntryDate} />
      <TextField label="Notes (optional)" value={body} onChangeText={setBody} placeholder="What do you want to remember about this moment?" multiline maxLength={4000} />
      <Segmented value={visibility} onChange={setVisibility} label="Who can see this?" options={[{ value: 'private', label: 'Only me', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share with spouse', icon: 'people-outline' }]} />
      {visibility === 'shared' && !paired ? <DeenNotice tone="gold">Pair with your spouse before sharing a memory. You can save it privately now and share it later.</DeenNotice> : null}
      <DeenSection title="Optional photograph" subtitle="Stored privately in your couple media space. Never public.">
        {photoMediaId ? (
          <Stack gap={space.xs}>
            <PrivateImage mediaId={photoMediaId} style={styles.photo} label="Selected memory photo" />
            <Row gap={space.xs}><Button size="sm" variant="secondary" icon="image-outline" label="Change photo" loading={uploading} onPress={() => void addPhoto()} /><Button size="sm" variant="outline" label="Remove photo" onPress={() => setPhotoMediaId(null)} /></Row>
          </Stack>
        ) : <Button size="sm" variant="secondary" icon="image-outline" label="Add a photo" loading={uploading} disabled={!paired} onPress={() => void addPhoto()} />}
      </DeenSection>
      <DeenNotice>Memory entries are never created automatically from private worship records. Writing one is voluntary and carries no religious score.</DeenNotice>
      <Button label={id ? 'Save changes' : visibility === 'shared' ? 'Save & share memory' : 'Save privately'} icon="save-outline" loading={save.isPending} disabled={!title.trim() || !entryDate || (visibility === 'shared' && !paired)} onPress={() => save.mutate(undefined as never)} />
      <Text variant="caption" muted center>Photo references are included in export so Phase 7 scrapbooks can use them later.</Text>
    </Stack>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 190, borderRadius: radius.lg },
});
