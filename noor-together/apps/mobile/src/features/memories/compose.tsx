/** Memory creation, editing and detail. Supports drafts, media, voice, location, tags, albums, milestones and visibility. */
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import type { MemoryDto, MemoryDraftInput, MemoryVisibility } from '@noor-together/types';
import {
  Button, Chip, DateField, Dialog, ErrorState, Icon, IconButton, Loading, Pill, Row, Select, Sheet, Stack, Surface, Text, TextField, TimeField, Toggle,
  useToast,
} from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { deleteSecureDraft, readSecureDraft, saveSecureDraft } from '../../lib/local-drafts';
import { useMe } from '../../lib/hooks';
import {
  categoryLabel, dayLabel, downloadAndShareMedia, MemoryCard, MemoryImage, MemoryVideoPlayer, MemoryVoicePlayer, MemoriesHero, M, pickAndUploadImage, pickAndUploadVideo,
  PrivacyNote, uploadAudioUri, useInvalidateMemories, useMePair, useMemorialColors, useMemoryQuery, useVoiceRecorder, VisibilityBadge,
  VisibilityControl, formatClock,
} from './shared';

const deviceTimezone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

interface MediaDraft { mediaId: string; kind: 'image' | 'video' | 'audio'; caption: string }

export function MemoryComposeScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const me = useMe();
  const { partner, coupleId } = useMePair();
  const invalidate = useInvalidateMemories();
  const categories = useMemoryQuery(['categories'], api.memories.categories);
  const albums = useMemoryQuery(['albums', 'list'], () => api.memories.albums().list());
  const scrapbooks = useMemoryQuery(['scrapbooks', 'list'], () => api.memories.scrapbooks().list());
  const milestones = useMemoryQuery(['milestones'], () => api.memories.milestones());
  const existingQuery = useMemoryQuery(['memory', id ?? ''], () => api.memories.get(id!), { enabled: Boolean(id) });

  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');
  const [happenedOn, setHappenedOn] = useState<string | null>(todayLocal());
  const [includeTime, setIncludeTime] = useState(false);
  const [timeMinutes, setTimeMinutes] = useState<number>(12 * 60);
  const [category, setCategory] = useState('everyday');
  const [tags, setTags] = useState('');
  const [visibility, setVisibility] = useState<MemoryVisibility>('private');
  const [media, setMedia] = useState<MediaDraft[]>([]);
  const [albumIds, setAlbumIds] = useState<string[]>([]);
  const [scrapbookIds, setScrapbookIds] = useState<string[]>([]);
  const [milestoneId, setMilestoneId] = useState<string | null>(null);
  const [locLabel, setLocLabel] = useState('');
  const [locCity, setLocCity] = useState('');
  const [locCountry, setLocCountry] = useState('');
  const [locPrecision, setLocPrecision] = useState<'none' | 'city' | 'country'>('none');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState<'photo' | 'video' | 'voice' | 'save' | null>(null);
  const recorder = useVoiceRecorder();
  const draftKey = me.data ? `noor.memory.draft.${me.data.user.id}.${coupleId ?? 'solo'}` : null;
  const existing = existingQuery.data;
  const editing = Boolean(id);

  // Load existing memory for editing.
  useEffect(() => {
    if (!existing || loaded) return;
    setLoaded(true);
    setTitle(existing.title);
    setDescription(existing.description ?? '');
    setPersonalNotes(existing.personalNotes ?? '');
    setHappenedOn(existing.happenedOn);
    if (existing.happenedAt) {
      const dt = new Date(existing.happenedAt);
      setIncludeTime(true);
      setTimeMinutes(dt.getHours() * 60 + dt.getMinutes());
    }
    setCategory(existing.category);
    setTags(existing.tags.join(', '));
    setVisibility(existing.visibility);
    setMedia(existing.media.map((m) => ({ mediaId: m.id, kind: m.kind, caption: m.caption ?? '' })));
    setAlbumIds(existing.albumIds);
    setScrapbookIds(existing.scrapbookIds);
    setMilestoneId(existing.milestoneId);
    if (existing.location) {
      setLocLabel(existing.location.label ?? '');
      setLocCity(existing.location.city ?? '');
      setLocCountry(existing.location.country ?? '');
      setLocPrecision(existing.location.precision === 'approximate' ? 'city' : existing.location.precision);
    }
  }, [existing, loaded]);

  // Restore a local draft when creating.
  useEffect(() => {
    if (editing || !draftKey) return;
    let active = true;
    void readSecureDraft<Partial<{ title: string; description: string; personalNotes: string; happenedOn: string; category: string; tags: string; visibility: MemoryVisibility; media: MediaDraft[]; albumIds: string[]; scrapbookIds: string[]; milestoneId: string | null; locLabel: string; locCity: string; locCountry: string; locPrecision: 'none' | 'city' | 'country' }>>(draftKey).then((d) => {
      if (!active || !d) return;
      try {
        if (d.title) setTitle(d.title);
        if (d.description) setDescription(d.description);
        if (d.personalNotes) setPersonalNotes(d.personalNotes);
        if (d.happenedOn) setHappenedOn(d.happenedOn);
        if (d.category) setCategory(d.category);
        if (d.tags) setTags(d.tags);
        if (d.visibility) setVisibility(d.visibility);
        if (d.media) setMedia(d.media);
        if (d.albumIds) setAlbumIds(d.albumIds);
        if (d.scrapbookIds) setScrapbookIds(d.scrapbookIds);
        if (d.milestoneId) setMilestoneId(d.milestoneId);
        if (d.locLabel) setLocLabel(d.locLabel);
        if (d.locCity) setLocCity(d.locCity);
        if (d.locCountry) setLocCountry(d.locCountry);
        if (d.locPrecision) setLocPrecision(d.locPrecision);
      } catch { /* ignore corrupt local draft */ }
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, editing]);

  // Autosave local draft for create (text + uploaded media references only, never binary media).
  const draftTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (editing || !draftKey || (!title && !description && !media.length)) return;
    clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      void saveSecureDraft(draftKey, { title, description, personalNotes, happenedOn, category, tags, visibility, media, albumIds, scrapbookIds, milestoneId, locLabel, locCity, locCountry, locPrecision });
    }, 700);
    return () => clearTimeout(draftTimer.current);
  }, [editing, draftKey, title, description, personalNotes, happenedOn, category, tags, visibility, media, albumIds, scrapbookIds, milestoneId, locLabel, locCity, locCountry, locPrecision]);

  const categoryOptions = (categories.data?.items ?? []).map((x) => ({ value: x.key, label: x.name, description: x.description }));
  const milestoneOptions = [{ value: '', label: 'No milestone' }, ...(milestones.data?.items ?? []).map((x) => ({ value: x.id, label: `${x.title} · ${x.happenedOn}` }))];

  const addImage = async () => {
    setBusy('photo');
    try {
      const uploaded = await pickAndUploadImage();
      if (uploaded) setMedia((prev) => [...prev, { mediaId: uploaded.id, kind: 'image', caption: '' }]);
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };
  const addVideo = async () => {
    setBusy('video');
    try {
      const uploaded = await pickAndUploadVideo();
      if (uploaded) setMedia((prev) => [...prev, { mediaId: uploaded.id, kind: 'video', caption: '' }]);
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };
  const attachVoice = async () => {
    if (!recorder.local) return;
    setBusy('voice');
    try {
      const uploaded = await uploadAudioUri(recorder.local.uri, recorder.local.durationMs);
      if (uploaded) { setMedia((prev) => [...prev, { mediaId: uploaded.id, kind: 'audio', caption: '' }]); recorder.setLocal(null); toast({ message: 'Voice memory attached.', tone: 'success' }); }
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const buildPayload = (status: 'draft' | 'active'): MemoryDraftInput => {
    const cleanTags = tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 20);
    const date = happenedOn ?? todayLocal();
    let happenedAt: number | null = null;
    if (includeTime) {
      const [h, m] = [Math.floor(timeMinutes / 60), timeMinutes % 60];
      const d = new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
      if (!Number.isNaN(d.getTime())) happenedAt = d.getTime();
    }
    const hasLoc = locPrecision !== 'none' && (locLabel.trim() || locCity.trim() || locCountry.trim());
    return {
      title: title.trim(), description: description.trim() || null, personalNotes: personalNotes.trim() || null, happenedOn: date,
      happenedAt, timezone: deviceTimezone(), category, tags: cleanTags, visibility, status,
      coverMediaId: media.find((m) => m.kind === 'image')?.mediaId ?? media[0]?.mediaId ?? null,
      milestoneId: milestoneId || null,
      media: media.map((m, i) => ({ mediaId: m.mediaId, role: m.kind === 'audio' ? 'voice' : m.kind === 'video' ? 'video' : 'gallery', caption: m.caption.trim() || null, altText: m.caption.trim() || null, position: i })),
      location: hasLoc ? { label: locLabel.trim() || null, city: locCity.trim() || null, country: locCountry.trim() || null, precision: locPrecision } : null,
      albumIds, scrapbookIds,
    };
  };

  const save = async (status: 'draft' | 'active') => {
    if (!title.trim()) { toast({ message: 'Give this memory a title first.', tone: 'error' }); return; }
    if (!happenedOn) { toast({ message: 'Choose the date this happened.', tone: 'error' }); return; }
    setBusy('save');
    try {
      const payload = buildPayload(status);
      const saved = editing && existing
        ? await api.memories.update(existing.id, { ...payload, baseVersion: existing.version })
        : await api.memories.create(payload);
      if (!editing && draftKey) await deleteSecureDraft(draftKey);
      await invalidate();
      toast({ message: status === 'draft' ? 'Draft saved privately.' : saved.visibility === 'shared' ? 'Memory saved and shared with your spouse.' : 'Memory saved privately.', tone: 'success' });
      if (editing) router.back();
      else router.replace({ pathname: '/memories/memory', params: { id: saved.id } });
    } catch (error) {
      if (!editing && draftKey) await saveSecureDraft(draftKey, { title, description, personalNotes, happenedOn, category, tags, visibility, media, albumIds, scrapbookIds, milestoneId, locLabel, locCity, locCountry, locPrecision });
      toast({ message: editing ? errorText(error) : `${errorText(error)} Your draft is kept on this device.`, tone: 'error' });
    }
    setBusy(null);
  };

  const removeMemory = async () => {
    if (!existing) return;
    setBusy('save');
    try {
      await api.memories.remove(existing.id);
      await invalidate();
      setDeleteOpen(false);
      toast({ message: 'Memory deleted. Its original media is kept.', tone: 'success' });
      router.replace('/memories/overview');
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); setDeleteOpen(false); }
    setBusy(null);
  };

  if (editing && existingQuery.isLoading) return <Loading layout="cards" />;
  if (editing && existingQuery.isError) return <ErrorState message={errorText(existingQuery.error)} onRetry={() => void existingQuery.refetch()} />;
  if (editing && existing && !existing.mine) return <ErrorState message="Only the author can edit this memory." onRetry={() => router.back()} />;

  const preview: MemoryDto | null = existing && editing ? { ...existing, title: title || existing.title, description: description || null, happenedOn: happenedOn ?? existing.happenedOn, category, visibility, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) } : null;

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow={editing ? 'EDIT MEMORY' : 'NEW MEMORY'} title={editing ? 'Refine this moment' : 'A moment to keep'} body="Write it down while it is close. You can keep it private, or share it with your spouse — only you can change that later." />
      <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Our first iftar together" maxLength={160} />
      <TextField label="What happened?" value={description} onChangeText={setDescription} placeholder="Tell the story in your own words…" multiline maxLength={8000} />
      <TextField label="Personal notes (private to you)" value={personalNotes} onChangeText={setPersonalNotes} placeholder="A thought you want to keep just for yourself." multiline maxLength={8000} hint="Personal notes are hidden from your spouse even when the memory is shared." />
      <DateField label="When did this happen?" value={happenedOn} onChange={setHappenedOn} />
      <Toggle label="Add a time" value={includeTime} onChange={setIncludeTime} />
      {includeTime ? <TimeField label="Time" value={timeMinutes} onChange={setTimeMinutes} /> : null}
      <Select label="Category" value={category} options={categoryOptions.length ? categoryOptions : [{ value: 'everyday', label: 'Everyday moments' }]} onChange={setCategory} />
      <TextField label="Tags" value={tags} onChangeText={setTags} placeholder="nikah, family, ramadan" hint="Separate tags with commas." maxLength={240} />
      <VisibilityControl value={visibility} onChange={setVisibility} partnerExists={Boolean(partner)} />
      {!partner && visibility === 'shared' ? <PrivacyNote>You are not paired yet, so this memory will stay private until you share it again after pairing.</PrivacyNote> : null}

      <Stack gap={space.sm}>
        <Text variant="cardTitle" color={c.ink}>Photographs & videos</Text>
        {media.length === 0 ? <Text variant="small" color={c.inkMuted}>Add a photo, a short video or a voice memory. Everything is stored privately.</Text> : null}
        {media.map((item, idx) => (
          <Surface key={`${item.mediaId}-${idx}`} tone="surface" style={[styles.mediaRow, { borderColor: c.line }]}>
            <Row gap={space.sm} align="flex-start">
              {item.kind === 'audio' ? <View style={[styles.audioThumb, { backgroundColor: c.paperAlt }]}><Icon name="mic-outline" size={22} color={c.rose} /></View> : <MemoryImage mediaId={item.mediaId} variant="thumbnail" style={styles.thumb} rounded label={`Attached ${item.kind}`} video={item.kind === 'video'} />}
              <Stack gap={6} style={{ flex: 1 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="small" weight="semibold" color={c.ink}>{item.kind === 'image' ? 'Photograph' : item.kind === 'video' ? 'Video' : 'Voice memory'}</Text>
                  <IconButton icon="trash-outline" label="Remove attachment" size={36} onPress={() => setMedia((prev) => prev.filter((_, i) => i !== idx))} />
                </Row>
                <TextField label="Caption or description" value={item.caption} onChangeText={(v) => setMedia((prev) => prev.map((m, i) => i === idx ? { ...m, caption: v } : m))} placeholder="A line about this photo (also helps screen readers)" maxLength={300} />
              </Stack>
            </Row>
          </Surface>
        ))}
        <Row gap={space.xs} wrap>
          <Button size="sm" variant="secondary" icon="image-outline" label={busy === 'photo' ? 'Adding…' : 'Add photo'} loading={busy === 'photo'} disabled={Boolean(busy)} onPress={() => void addImage()} />
          <Button size="sm" variant="secondary" icon="videocam-outline" label={busy === 'video' ? 'Adding…' : 'Add video'} loading={busy === 'video'} disabled={Boolean(busy)} onPress={() => void addVideo()} />
        </Row>
      </Stack>

      <Stack gap={space.sm}>
        <Text variant="cardTitle" color={c.ink}>Voice memory</Text>
        <PrivacyNote icon="mic-outline">Only record your own voice, or people who have given consent. NOOR never transcribes your recordings with external AI services and never records in the background.</PrivacyNote>
        {recorder.recording ? (
          <Surface tone="primarySoft" style={{ gap: space.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="cardTitle" color={c.ink}>{recorder.paused ? 'Paused' : 'Recording'} · {formatClock(recorder.seconds * 1000)}</Text>
              <Icon name="radio-button-on" size={18} color={c.rose} />
            </Row>
            <Row gap={space.xs}>
              <Button size="sm" variant="outline" icon={recorder.paused ? 'play-outline' : 'pause-outline'} label={recorder.paused ? 'Resume' : 'Pause'} onPress={recorder.pause} />
              <Button size="sm" variant="primary" icon="stop-outline" label="Stop" onPress={() => void recorder.stop()} />
            </Row>
          </Surface>
        ) : recorder.local ? (
          <Surface tone="surface" style={{ gap: space.sm }}>
            <Text variant="small" color={c.inkMuted}>Recorded {formatClock(recorder.local.durationMs)}. Attach it to this memory, or record again.</Text>
            <Row gap={space.xs} wrap>
              <Button size="sm" icon="attach-outline" label={busy === 'voice' ? 'Uploading…' : 'Attach recording'} loading={busy === 'voice'} disabled={Boolean(busy)} onPress={() => void attachVoice()} />
              <Button size="sm" variant="outline" label="Discard" onPress={() => recorder.setLocal(null)} />
            </Row>
          </Surface>
        ) : (
          <Button variant="secondary" icon="mic-outline" label="Record a voice memory" disabled={Boolean(busy)} onPress={async () => { const err = await recorder.start(); if (err) toast({ message: err, tone: 'error' }); }} />
        )}
      </Stack>

      <Stack gap={space.sm}>
        <Text variant="cardTitle" color={c.ink}>Place (optional)</Text>
        <Select label="Location precision" value={locPrecision} options={[{ value: 'none', label: 'No location' }, { value: 'city', label: 'City' }, { value: 'country', label: 'Country only' }]} onChange={(v) => setLocPrecision(v as 'none' | 'city' | 'country')} />
        {locPrecision !== 'none' ? (
          <>
            <TextField label="Place label" value={locLabel} onChangeText={setLocLabel} placeholder="Family courtyard" maxLength={160} />
            <Row gap={space.sm}>
              <View style={{ flex: 1 }}><TextField label="City" value={locCity} onChangeText={setLocCity} placeholder="Colombo" maxLength={100} /></View>
              <View style={{ flex: 1 }}><TextField label="Country" value={locCountry} onChangeText={setLocCountry} placeholder="Sri Lanka" maxLength={100} /></View>
            </Row>
            <PrivacyNote icon="location-outline">Only the place labels you type are saved. NOOR never reads precise GPS metadata from your photographs or tracks your location.</PrivacyNote>
          </>
        ) : null}
      </Stack>

      <Stack gap={space.sm}>
        <Text variant="cardTitle" color={c.ink}>Organize</Text>
        {milestoneOptions.length > 1 ? <Select label="Link to a milestone" value={milestoneId ?? ''} options={milestoneOptions} onChange={(v) => setMilestoneId(v || null)} /> : null}
        {(albums.data?.items ?? []).length > 0 ? (
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Albums</Text>
            <Row wrap gap={space.xs}>
              {(albums.data?.items ?? []).map((a) => <Chip key={a.id} label={a.name} selected={albumIds.includes(a.id)} onPress={() => setAlbumIds((prev) => prev.includes(a.id) ? prev.filter((x) => x !== a.id) : [...prev, a.id])} />)}
            </Row>
          </Stack>
        ) : null}
        {(scrapbooks.data?.items ?? []).length > 0 ? (
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Scrapbooks</Text>
            <Row wrap gap={space.xs}>
              {(scrapbooks.data?.items ?? []).map((b) => <Chip key={b.id} label={b.title} selected={scrapbookIds.includes(b.id)} onPress={() => setScrapbookIds((prev) => prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id])} />)}
            </Row>
          </Stack>
        ) : null}
      </Stack>

      <Row gap={space.sm} wrap>
        <Button variant="outline" icon="eye-outline" label="Preview" onPress={() => setPreviewOpen(true)} />
        {!editing || (editing && existing?.visibility !== 'private') ? <Button variant="secondary" icon="people-outline" label={visibility === 'shared' ? 'Save & share' : 'Save privately'} loading={busy === 'save'} onPress={() => void save('active')} style={{ flex: 1 }} /> : null}
        <Button variant="tertiary" icon="document-text-outline" label="Save draft" loading={busy === 'save'} onPress={() => void save('draft')} />
      </Row>
      {editing && existing?.mine ? (
        <Row gap={space.xs} wrap>
          {existing.visibility === 'shared' ? <Button size="sm" variant="outline" icon="lock-closed-outline" label="Revoke sharing" onPress={async () => { try { await api.memories.revokeSharing(existing.id); await invalidate(); setVisibility('private'); toast({ message: 'Sharing revoked. This memory is private again.', tone: 'success' }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} /> : null}
          <Button size="sm" variant="danger" icon="trash-outline" label="Delete memory" onPress={() => setDeleteOpen(true)} />
        </Row>
      ) : null}

      <Sheet visible={previewOpen} title="Preview" subtitle="This is how the memory will be kept." onClose={() => setPreviewOpen(false)}>
        <Stack gap={space.md}>
          {preview ? <MemoryCard memory={{ ...preview, media: media.map((m, i) => ({ id: m.mediaId, role: m.kind === 'audio' ? 'voice' : m.kind === 'video' ? 'video' : 'gallery', kind: m.kind, mime: '', bytes: 0, width: null, height: null, durationMs: null, takenAt: null, caption: m.caption || null, altText: m.caption || null, position: i, favorite: false, createdAt: Date.now() })), coverMediaId: media.find((m) => m.kind === 'image')?.mediaId ?? media[0]?.mediaId ?? null }} /> : (
            <Surface tone="surface" style={{ gap: space.sm }}>
              <Text variant="editorial" color={c.ink}>{title || 'Untitled memory'}</Text>
              <Text variant="caption" color={c.gold}>{happenedOn ? dayLabel(happenedOn).toUpperCase() : ''} · {categoryLabel(category).toUpperCase()}</Text>
              {description ? <Text color={c.inkMuted}>{description}</Text> : null}
              <VisibilityBadge visibility={visibility} />
            </Surface>
          )}
          <Text variant="small" color={c.inkMuted}>{media.length} attachment{media.length === 1 ? '' : 's'}{locPrecision !== 'none' ? ` · ${[locCity, locCountry].filter(Boolean).join(', ')}` : ''}</Text>
        </Stack>
      </Sheet>
      <Dialog visible={deleteOpen} title="Delete this memory?" body="It will be removed from your shared memories. Original photos and recordings are kept in your media library and can be restored from Recently Deleted." confirmLabel="Delete memory" destructive loading={busy === 'save'} onConfirm={() => void removeMemory()} onClose={() => setDeleteOpen(false)} />
    </Stack>
  );
}

export function MemoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const query = useMemoryQuery(['memory', id ?? ''], () => api.memories.get(id!), { enabled: Boolean(id) });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [removeMediaId, setRemoveMediaId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toggleFavorite = async () => {
    const m = query.data;
    if (!m) return;
    try {
      if (m.isFavorite) await api.memories.unfavorite(m.id); else await api.memories.favorite(m.id);
      await invalidate();
      await query.refetch();
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  if (!id) return <ErrorState message="No memory was selected." onRetry={() => router.replace('/memories/overview')} />;
  if (query.isLoading) return <Loading layout="cards" />;
  if (query.isError || !query.data) return <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />;
  const m = query.data;
  const images = m.media.filter((x) => x.kind === 'image');
  const videos = m.media.filter((x) => x.kind === 'video');
  const voices = m.media.filter((x) => x.kind === 'audio');
  const deleteMemory = async () => {
    setBusy(true);
    try { await api.memories.remove(m.id); await invalidate(); setDeleteOpen(false); toast({ message: 'Memory deleted.', tone: 'success' }); router.replace('/memories/overview'); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const deleteMedia = async () => {
    if (!removeMediaId) return;
    setBusy(true);
    try { await api.memories.media.remove(removeMediaId); await invalidate(); await query.refetch(); setRemoveMediaId(null); toast({ message: 'Media moved to Recently Deleted. You can restore it from Storage.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  return (
    <Stack gap={space.lg}>
      <Stack gap={space.xs}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="label" color={c.gold}>{dayLabel(m.happenedOn).toUpperCase()} · {categoryLabel(m.category).toUpperCase()}</Text>
          <VisibilityBadge visibility={m.visibility} mine={m.mine} />
        </Row>
        <Text variant="display" color={c.ink}>{m.title}</Text>
        {m.happenedAt ? <Text variant="small" color={c.inkMuted}>{formatDate(m.happenedAt, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'long', year: 'numeric' })}</Text> : null}
        {m.description ? <Text color={c.ink} style={{ lineHeight: 25, marginTop: space.xs }}>{m.description}</Text> : null}
      </Stack>

      {m.coverMediaId && images.length > 1 ? <MemoryImage mediaId={m.coverMediaId} variant="gallery" style={styles.detailCover} rounded label={m.title} /> : null}

      {images.map((img) => (
        <Stack key={img.id} gap={space.xs}>
          <MemoryImage mediaId={img.id} variant="fullscreen" style={styles.detailImage} rounded label={img.altText ?? img.caption ?? m.title} />
          <Row style={{ justifyContent: 'space-between' }}>
            {img.caption ? <Text variant="small" color={c.inkMuted} style={{ flex: 1 }}>{img.caption}</Text> : <View />}
            <Row gap={2}>
              <IconButton icon={img.favorite ? 'heart' : 'heart-outline'} label={img.favorite ? 'Remove favorite' : 'Favorite photo'} size={38} onPress={async () => { try { if (img.favorite) await api.memories.media.unfavorite(img.id); else await api.memories.media.favorite(img.id); await query.refetch(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} />
              <IconButton icon="download-outline" label="Download or share photo" size={38} onPress={async () => { const ok = await downloadAndShareMedia(img.id, img.mime, `${m.title}.jpg`).catch(() => false); if (!ok) toast({ message: 'Could not prepare this download right now.', tone: 'error' }); }} />
              {m.mine ? <IconButton icon="trash-outline" label="Move photo to Recently Deleted" size={38} onPress={() => setRemoveMediaId(img.id)} /> : null}
            </Row>
          </Row>
        </Stack>
      ))}
      {videos.map((vid) => (
        <Stack key={vid.id} gap={space.xs}>
          <MemoryVideoPlayer mediaId={vid.id} style={styles.detailVideo} label={vid.caption ?? m.title} />
          <Text variant="small" color={c.inkMuted}>{vid.caption ?? 'Video memory'}</Text>
        </Stack>
      ))}
      {voices.map((v) => <MemoryVoicePlayer key={v.id} mediaId={v.id} label={v.caption ?? m.title} />)}

      {m.personalNotes ? (
        <Surface tone="surface" style={[styles.notes, { borderColor: c.line }]}>
          <Text variant="label" color={c.gold}>PERSONAL NOTE · ONLY YOU</Text>
          <Text color={c.ink} style={{ lineHeight: 23 }}>{m.personalNotes}</Text>
        </Surface>
      ) : null}

      {m.tags.length > 0 ? <Row wrap gap={space.xs}>{m.tags.map((t) => <Pill key={t} tone="surfaceMuted" icon="pricetag-outline" label={t} />)}</Row> : null}
      {m.location ? <PrivacyNote icon="location-outline">{[m.location.label, m.location.city, m.location.country].filter(Boolean).join(' · ') || 'A kept place'} — approximate label you entered. No precise GPS is stored or published.</PrivacyNote> : null}
      {m.albumIds.length > 0 ? <Text variant="small" color={c.inkMuted}>In {m.albumIds.length} album{m.albumIds.length === 1 ? '' : 's'}</Text> : null}

      <Row gap={space.xs} wrap>
        <Button size="sm" variant="secondary" icon={m.isFavorite ? 'heart' : 'heart-outline'} label={m.isFavorite ? 'Favorited' : 'Favorite'} onPress={() => void toggleFavorite()} />
        {m.mine ? <Button size="sm" variant="outline" icon="create-outline" label="Edit" onPress={() => router.push({ pathname: '/memories/create', params: { id: m.id } })} /> : null}
        {m.mine && m.visibility === 'shared' ? <Button size="sm" variant="outline" icon="lock-closed-outline" label="Revoke sharing" onPress={async () => { try { await api.memories.revokeSharing(m.id); await invalidate(); await query.refetch(); toast({ message: 'Sharing revoked. Your spouse can no longer see this memory.', tone: 'success' }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} /> : null}
        {m.mine ? <Button size="sm" variant="danger" icon="trash-outline" label="Delete" onPress={() => setDeleteOpen(true)} /> : null}
        <Button size="sm" variant="outline" icon="eye-off-outline" label="Hide from On This Day" onPress={async () => { try { await api.memories.hideFromOnThisDay(m.id); toast({ message: 'This memory will not resurface for you in On This Day.', tone: 'success' }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} />
      </Row>
      <Dialog visible={deleteOpen} title="Delete this memory?" body="It will disappear from both of your memories. Original media files stay in your library." confirmLabel="Delete memory" destructive loading={busy} onConfirm={() => void deleteMemory()} onClose={() => setDeleteOpen(false)} />
      <Dialog visible={Boolean(removeMediaId)} title="Move this media to Recently Deleted?" body="It will be hidden from memories, albums and fitted frames. You can restore it during the recovery period. Other references to the same file are updated safely; only you can permanently delete your original." confirmLabel="Move to Recently Deleted" destructive loading={busy} onConfirm={() => void deleteMedia()} onClose={() => setRemoveMediaId(null)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  mediaRow: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.lg },
  thumb: { width: 78, height: 78, borderRadius: radius.md },
  audioThumb: { width: 78, height: 78, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  detailCover: { width: '100%', height: 230 },
  detailImage: { width: '100%', height: 320 },
  detailVideo: { width: '100%', height: 240 },
  notes: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.lg, gap: space.xs },
});
