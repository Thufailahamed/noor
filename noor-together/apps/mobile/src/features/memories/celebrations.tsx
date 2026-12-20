/** Time capsules, anniversaries, memory films, annual recap, keepsakes, exports, virtual-home frames and memory garden. */
import { radius, space } from '@noor-together/design-tokens';
import type { AnniversaryPresentationItemDto, MemoryDto, MemoryFilmItemDto, MemoryMediaDto, TimeCapsuleDto, TimeCapsuleItemDto } from '@noor-together/types';
import {
  Appear, Button, CapsuleArt, Chip, DateField, Dialog, ErrorState, Icon, IconButton, Loading, MemoryMotif, MemoryPattern, Row, Segmented, Select, Sheet,
  Stack, Surface, Text, TextField, Toggle, useToast, useTheme,
} from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import {
  dayLabel, downloadAndShareMedia, formatClock, MemoriesHero, MemoryCard, MemoryImage, MemoryVideoPlayer, MemoryVoicePlayer, pickAndUploadImage,
  pickAndUploadVideo, PrivacyNote, shortDay, uploadAudioUri, useInvalidateMemories, useMePair, useMemorialColors, useMemoryQuery, useVoiceRecorder,
  VisibilityControl,
} from './shared';

const deviceTimezone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ------------------------------------------------------------------------------------------------------------ Time capsules */

const CAPSULE_STYLE_KEYS = ['capsule-vintage-wooden-box', 'capsule-golden-envelope', 'capsule-botanical-keepsake-box', 'capsule-midnight-celestial', 'capsule-wedding-memory-chest', 'capsule-anniversary-gift-box', 'capsule-minimal-ivory', 'capsule-ramadan-lantern-box', 'capsule-eid-gift-chest', 'capsule-travel-suitcase'];
const CAPSULE_STYLE_NAMES: Record<string, string> = {
  'capsule-vintage-wooden-box': 'Vintage wooden memory box', 'capsule-golden-envelope': 'Elegant golden envelope', 'capsule-botanical-keepsake-box': 'Botanical keepsake box',
  'capsule-midnight-celestial': 'Midnight celestial capsule', 'capsule-wedding-memory-chest': 'Wedding memory chest', 'capsule-anniversary-gift-box': 'Anniversary gift box',
  'capsule-minimal-ivory': 'Minimal ivory capsule', 'capsule-ramadan-lantern-box': 'Ramadan lantern box', 'capsule-eid-gift-chest': 'Eid gift chest', 'capsule-travel-suitcase': 'Travel suitcase capsule',
};

export function CapsulesScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const list = useMemoryQuery(['capsules'], () => api.memories.capsules().list());
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [styleKey, setStyleKey] = useState('capsule-minimal-ivory');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!title.trim()) { toast({ message: 'Give your capsule a title.', tone: 'error' }); return; }
    if (!openOn) { toast({ message: 'Choose an opening date.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const capsule = await api.memories.capsules().create({ title: title.trim(), description: description.trim() || null, capsuleStyleKey: styleKey, openOn, timezone: deviceTimezone() });
      await invalidate(); setOpen(false); setTitle(''); setDescription(''); setOpenOn(null);
      toast({ message: 'Draft capsule created. Add letters and photos, then seal it.', tone: 'success' });
      router.push({ pathname: '/memories/capsule', params: { id: capsule.id } });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  const today = todayIso();
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="FUTURE TIME CAPSULES" title="Words for a day that is coming." body="Seal letters, photographs, voice notes and hopes for an anniversary, a year from now, or ten years ahead. The opening date is enforced on the server.">
        <Button size="sm" icon="add-circle-outline" label="Create a time capsule" onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
      </MemoriesHero>
      <PrivacyNote icon="mail-open-outline">Both spouses can see a sealed capsule’s title, cover and opening date — never its contents. Contents unlock only on or after the opening date. Cancelling keeps the capsule closed permanently; unlinking cancels sealed capsules.</PrivacyNote>
      {list.data.items.length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}><CapsuleArt capsuleStyleKey="capsule-golden-envelope" width={230} height={160} /><Text variant="editorial" color={c.ink}>No capsules yet</Text><Text variant="small" color={c.inkMuted} center>Create one for your next anniversary or for yourselves in five years.</Text><Button size="sm" label="Create a time capsule" onPress={() => setOpen(true)} /></Surface>
      ) : (
        <View style={styles.capsuleGrid}>
          {list.data.items.map((cap) => (
            <Pressable key={cap.id} accessibilityRole="button" accessibilityLabel={`Open capsule ${cap.title}`} onPress={() => router.push({ pathname: '/memories/capsule', params: { id: cap.id } })}
              style={[styles.capsuleCard, { backgroundColor: c.paper, borderColor: c.line }]}>
              <CapsuleArt capsuleStyleKey={cap.capsuleStyleKey} width={148} height={118} />
              <Stack gap={3} style={{ padding: space.sm }}>
                <Text variant="caption" color={c.gold}>{cap.status === 'draft' ? 'DRAFT' : cap.status === 'opened' ? 'OPENED' : cap.status === 'cancelled' ? 'CANCELLED' : cap.openOn > today ? `SEALED · OPENS ${dayLabel(cap.openOn).toUpperCase()}` : 'READY TO OPEN'}</Text>
                <Text variant="editorial" color={c.ink} style={{ fontSize: 21, lineHeight: 25 }} numberOfLines={2}>{cap.title}</Text>
                <Text variant="caption" color={c.inkMuted}>{cap.itemCount} keepsake{cap.itemCount === 1 ? '' : 's'} · {dayLabel(cap.openOn)}</Text>
              </Stack>
            </Pressable>
          ))}
        </View>
      )}
      <Sheet visible={open} title="New time capsule" subtitle="Choose a design and an opening date. You can still edit everything before sealing." onClose={() => setOpen(false)} footer={<Button label="Create draft capsule" loading={busy} onPress={() => void create()} />}>
        <Stack gap={space.md}>
          <TextField label="Title" value={title} onChangeText={setTitle} placeholder="To us, on our fifth anniversary" maxLength={140} />
          <TextField label="Description (visible while sealed)" value={description} onChangeText={setDescription} multiline maxLength={2000} placeholder="A few words about what is inside…" />
          <DateField label="Opening date" value={openOn} onChange={setOpenOn} />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Capsule design</Text>
            <Row wrap gap={space.xs}>{CAPSULE_STYLE_KEYS.map((key) => <Chip key={key} label={CAPSULE_STYLE_NAMES[key] ?? key.replace('capsule-', '')} selected={styleKey === key} onPress={() => setStyleKey(key)} />)}</Row>
            <View style={{ alignItems: 'center', marginTop: space.xs }}><CapsuleArt capsuleStyleKey={styleKey} width={220} height={150} /></View>
          </Stack>
          <Text variant="caption" color={c.inkMuted}>Opening time is 09:00 in your device time zone ({deviceTimezone()}). No paid mechanics can open a capsule early.</Text>
        </Stack>
      </Sheet>
    </Stack>
  );
}

export function CapsuleDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const { partner } = useMePair();
  const { reduceMotion } = useTheme();
  const capsule = useMemoryQuery(['capsule', id ?? ''], () => api.memories.capsules().get(id!), { enabled: Boolean(id) });
  const memories = useMemoryQuery(['list', 'capsule-add'], () => api.memories.list({ limit: 60 }));
  const voices = useMemoryQuery(['voice-list'], () => api.memories.voiceMemories());
  const recorder = useVoiceRecorder();
  const [addOpen, setAddOpen] = useState(false);
  const [kind, setKind] = useState<TimeCapsuleItemDto['kind']>('letter');
  const [itemTitle, setItemTitle] = useState('');
  const [body, setBody] = useState('');
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [memoryId, setMemoryId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sealOpen, setSealOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editOpenOn, setEditOpenOn] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [uploading, setUploading] = useState(false);

  if (!id) return <ErrorState message="No capsule selected." onRetry={() => router.replace('/memories/capsules')} />;
  if (capsule.isLoading) return <Loading layout="cards" />;
  if (capsule.isError || !capsule.data) return <ErrorState message={errorText(capsule.error)} onRetry={() => void capsule.refetch()} />;
  const cap: TimeCapsuleDto = capsule.data;
  const due = cap.openOn <= todayIso() || cap.openAt <= Date.now();
  const locked = cap.status === 'sealed' && !due;

  const refresh = async () => { await invalidate(); await capsule.refetch(); };
  const addItem = async () => {
    if (kind === 'photo' || kind === 'video' || kind === 'voice') {
      if (!mediaId) { toast({ message: 'Attach a recording or upload something first.', tone: 'error' }); return; }
    } else if (kind === 'memory') {
      if (!memoryId) { toast({ message: 'Choose a memory.', tone: 'error' }); return; }
    } else if (!body.trim() && !itemTitle.trim()) { toast({ message: 'Write something for this capsule item.', tone: 'error' }); return; }
    setBusy('add');
    try {
      await api.memories.capsules().addItem(cap.id, { kind, title: itemTitle.trim() || null, body: body.trim() || null, mediaId, memoryId });
      await refresh(); setAddOpen(false); setItemTitle(''); setBody(''); setMediaId(null); setMemoryId(null);
      toast({ message: 'Added to your time capsule.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const uploadItemMedia = async (type: 'photo' | 'video') => {
    setUploading(true);
    try { const up = type === 'photo' ? await pickAndUploadImage() : await pickAndUploadVideo(); if (up) setMediaId(up.id); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setUploading(false);
  };
  const uploadItemVoice = async () => {
    setUploading(true);
    try {
      let local = recorder.local;
      if (recorder.recording) local = await recorder.stop();
      if (local) { const up = await uploadAudioUri(local.uri, local.durationMs); if (up) { setMediaId(up.id); recorder.setLocal(null); } }
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setUploading(false);
  };
  const removeItem = async (itemId: string) => {
    try { await api.memories.capsules().removeItem(cap.id, itemId); await refresh(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const saveEdit = async () => {
    setBusy('edit');
    try { await api.memories.capsules().update(cap.id, { title: editTitle.trim() || cap.title, description: editDescription.trim() || null, openOn: editOpenOn ?? cap.openOn, timezone: deviceTimezone() }); await refresh(); setEditOpen(false); toast({ message: 'Draft capsule updated.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const seal = async () => {
    setBusy('seal');
    try { await api.memories.capsules().seal(cap.id); await refresh(); setSealOpen(false); toast({ message: 'Capsule sealed. It will open on its chosen date.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const openCapsule = async () => {
    setBusy('open'); setOpening(true);
    try { await api.memories.capsules().open(cap.id); await refresh(); toast({ message: 'Your capsule is open.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
    setTimeout(() => setOpening(false), 800);
  };
  const cancel = async () => {
    setBusy('cancel');
    try { await api.memories.capsules().cancel(cap.id); await refresh(); setCancelOpen(false); toast({ message: 'Capsule cancelled.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const removeDraft = async () => {
    try { await api.memories.capsules().remove(cap.id); await invalidate(); setDeleteOpen(false); toast({ message: 'Draft capsule removed.', tone: 'success' }); router.replace('/memories/capsules'); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };

  const voiceOptions = (voices.data?.items ?? []).flatMap((m) => m.media.filter((x) => x.kind === 'audio').map((x) => ({ id: x.id, label: m.title })));
  const mediaOptions = (memories.data?.items ?? []).flatMap((m) => m.media.filter((x) => (kind === 'video' ? x.kind === 'video' : x.kind === 'image')).map((x) => ({ id: x.id, label: m.title, media: x })));

  return (
    <Stack gap={space.lg}>
      <View style={{ alignItems: 'center' }}><CapsuleArt capsuleStyleKey={cap.capsuleStyleKey} width={280} height={196} /></View>
      <Stack gap={space.xs}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="label" color={c.gold}>{cap.status === 'draft' ? 'DRAFT CAPSULE' : cap.status === 'sealed' ? (due ? 'READY TO OPEN' : 'SEALED CAPSULE') : cap.status === 'opened' ? 'OPENED' : 'CANCELLED'}</Text>
          {cap.openedAt ? <Text variant="caption" color={c.inkMuted}>Opened {dayLabel(new Date(cap.openedAt).toISOString().slice(0, 10))}</Text> : null}
        </Row>
        <Text variant="display" color={c.ink}>{cap.title}</Text>
        <Text variant="small" color={c.gold}>{cap.status === 'draft' ? `Planned to open ${dayLabel(cap.openOn)}` : cap.status === 'opened' ? `Opened on ${dayLabel(cap.openOn)}` : `Opens ${dayLabel(cap.openOn)} at 09:00 (${cap.timezone})`}</Text>
        {cap.description ? <Text color={c.inkMuted} style={{ lineHeight: 23 }}>{cap.description}</Text> : null}
      </Stack>

      {cap.status === 'draft' && cap.mine ? (
        <>
          <Row gap={space.xs} wrap>
            <Button size="sm" variant="secondary" icon="add-circle-outline" label="Add keepsake" onPress={() => setAddOpen(true)} />
            <Button size="sm" variant="outline" icon="create-outline" label="Edit capsule" onPress={() => { setEditTitle(cap.title); setEditDescription(cap.description ?? ''); setEditOpenOn(cap.openOn); setEditOpen(true); }} />
            <Button size="sm" variant="primary" icon="lock-closed-outline" label="Seal capsule" onPress={() => setSealOpen(true)} />
            <Button size="sm" variant="danger" icon="trash-outline" label="Delete draft" onPress={() => setDeleteOpen(true)} />
          </Row>
          <PrivacyNote>You can add letters, photos, videos, voice recordings, aspirations, goals, reflections and memories until you seal this capsule. Once sealed, it cannot be edited.</PrivacyNote>
          <Stack gap={space.sm}>
            {(cap.items ?? []).length === 0 ? <Surface tone="surface" style={{ alignItems: 'center', gap: space.xs, padding: space.lg }}><Icon name="mail-outline" size={26} color={c.gold} /><Text variant="small" color={c.inkMuted}>This capsule is empty. Add at least one keepsake before sealing.</Text></Surface> : (cap.items ?? []).map((item) => (
              <Surface key={item.id} tone="surface" style={{ borderColor: c.line, gap: space.xs }}>
                <Row style={{ justifyContent: 'space-between' }}><Text variant="label" color={c.gold}>{item.kind.toUpperCase()}</Text><IconButton icon="trash-outline" label="Remove capsule item" size={34} onPress={() => void removeItem(item.id)} /></Row>
                {item.title ? <Text variant="cardTitle" color={c.ink}>{item.title}</Text> : null}
                {item.body ? <Text color={c.ink} style={{ lineHeight: 23 }}>{item.body}</Text> : null}
                {item.asset?.kind === 'image' ? <MemoryImage mediaId={item.mediaId} variant="gallery" style={styles.capsuleItemImage} rounded label={item.title ?? 'Capsule photograph'} /> : null}
                {item.asset?.kind === 'audio' && item.mediaId ? <MemoryVoicePlayer mediaId={item.mediaId} label={item.title ?? 'Capsule voice'} /> : null}
                {item.asset?.kind === 'video' && item.mediaId ? <MemoryVideoPlayer mediaId={item.mediaId} style={styles.capsuleItemVideo} label={item.title ?? 'Capsule video'} /> : null}
                {item.memoryId ? <Button size="sm" variant="outline" label="Open linked memory" onPress={() => router.push({ pathname: '/memories/memory', params: { id: item.memoryId! } })} /> : null}
              </Surface>
            ))}
          </Stack>
        </>
      ) : cap.status === 'sealed' ? (
        locked ? (
          <Stack gap={space.sm}>
            <Surface tone="surface" style={[styles.sealedBox, { borderColor: c.line }]}>
              <Icon name="lock-closed-outline" size={30} color={c.gold} />
              <Text variant="editorial" color={c.ink} center>Sealed with care</Text>
              <Text variant="small" color={c.inkMuted} center>{cap.itemCount} keepsake{cap.itemCount === 1 ? '' : 's'} are waiting inside. Their contents are not sent to either phone until {dayLabel(cap.openOn)}.</Text>
              <Text variant="caption" color={c.gold} center>{Math.max(0, Math.ceil((Date.parse(`${cap.openOn}T00:00:00Z`) - Date.parse(`${todayIso()}T00:00:00Z`)) / 86_400_000))} day(s) to go</Text>
            </Surface>
            {cap.mine ? <Button size="sm" variant="outline" icon="close-circle-outline" label="Cancel sealed capsule" onPress={() => setCancelOpen(true)} /> : null}
          </Stack>
        ) : (
          <Stack gap={space.sm} style={{ alignItems: 'center' }}>
            <Appear><Surface tone="primarySoft" style={{ alignItems: 'center', gap: space.xs, padding: space.lg, width: '100%' }}><MemoryMotif motif="crescent" width={66} height={66} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /><Text variant="editorial" color={c.ink} center>The day has arrived</Text><Text variant="small" color={c.inkMuted} center>Open the capsule together when you are both ready.</Text><Button icon="mail-open-outline" label={busy === 'open' ? 'Opening…' : 'Open our time capsule'} loading={busy === 'open'} onPress={() => void openCapsule()} style={{ alignSelf: 'stretch' }} /></Surface></Appear>
          </Stack>
        )
      ) : cap.status === 'opened' ? (
        <Stack gap={space.md}>
          {!reduceMotion ? <Appear><Text variant="caption" color={c.gold} center>OPENED · {dayLabel(new Date(cap.openedAt ?? Date.now()).toISOString().slice(0, 10)).toUpperCase()}</Text></Appear> : null}
          {(cap.items ?? []).map((item, index) => (
            <Appear key={item.id} index={index}>
              <Surface tone="surface" style={{ borderColor: c.line, gap: space.xs, padding: space.md }}>
                <Text variant="label" color={c.gold}>{item.kind.toUpperCase()}</Text>
                {item.title ? <Text variant="editorial" color={c.ink} style={{ fontSize: 23, lineHeight: 28 }}>{item.title}</Text> : null}
                {item.body ? <Text color={c.ink} style={{ lineHeight: 25 }}>{item.body}</Text> : null}
                {item.asset?.kind === 'image' ? <MemoryImage mediaId={item.mediaId} variant="gallery" style={styles.capsuleItemImage} rounded label={item.title ?? 'Capsule photograph'} /> : null}
                {item.asset?.kind === 'audio' && item.mediaId ? <MemoryVoicePlayer mediaId={item.mediaId} label={item.title ?? 'Capsule voice'} /> : null}
                {item.asset?.kind === 'video' && item.mediaId ? <MemoryVideoPlayer mediaId={item.mediaId} style={styles.capsuleItemVideo} label={item.title ?? 'Capsule video'} /> : null}
                {item.memoryId ? <Button size="sm" variant="outline" label="Open linked memory" onPress={() => router.push({ pathname: '/memories/memory', params: { id: item.memoryId! } })} /> : null}
              </Surface>
            </Appear>
          ))}
          {opening ? <Text variant="caption" color={c.gold} center>Unsealing…</Text> : null}
          <PrivacyNote>A time capsule is a keepsake, not a legal will or time-locked encryption service. NOOR keeps these contents private on its servers until the opening date and notifies both spouses when it is ready.</PrivacyNote>
        </Stack>
      ) : (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.xs, padding: space.xl }}><Icon name="close-circle-outline" size={30} color={c.inkMuted} /><Text variant="cardTitle" color={c.ink}>This capsule was cancelled</Text><Text variant="small" color={c.inkMuted} center>Its contents were never opened and cannot be opened.</Text></Surface>
      )}

      <Sheet visible={addOpen} title="Add a keepsake" subtitle="Write, record, or attach something for your future selves." onClose={() => setAddOpen(false)} footer={<Button label="Add to capsule" loading={busy === 'add'} onPress={() => void addItem()} />}>
        <Stack gap={space.md}>
          <Row wrap gap={space.xs}>{([['letter', 'Letter'], ['aspiration', 'Aspiration'], ['goal', 'Shared goal'], ['reflection', 'Reflection'], ['photo', 'Photograph'], ['video', 'Video'], ['voice', 'Voice'], ['memory', 'Memory']] as const).map(([v, label]) => <Chip key={v} label={label} selected={kind === v} onPress={() => { setKind(v); setMediaId(null); setMemoryId(null); }} />)}</Row>
          {(kind === 'photo' || kind === 'video' || kind === 'voice' || kind === 'memory') ? <TextField label="Title (optional)" value={itemTitle} onChangeText={setItemTitle} maxLength={140} /> : null}
          {kind === 'letter' || kind === 'aspiration' || kind === 'goal' || kind === 'reflection' ? <TextField label="Your words" value={body} onChangeText={setBody} multiline maxLength={8000} placeholder="Write to your future selves…" /> : null}
          {kind === 'photo' ? (
            <Stack gap={space.xs}>
              <Row gap={space.xs} wrap><Button size="sm" variant="secondary" icon="image-outline" label={uploading ? 'Uploading…' : 'Upload photo'} loading={uploading} onPress={() => void uploadItemMedia('photo')} />{mediaId ? <Button size="sm" variant="outline" label="Remove" onPress={() => setMediaId(null)} /> : null}</Row>
              {mediaId ? <MemoryImage mediaId={mediaId} variant="gallery" style={styles.capsuleItemImage} rounded label="Selected photo" /> : null}
              <Text variant="caption" color={c.inkMuted}>Or choose a photo from your memories:</Text>
              <Row wrap gap={space.xs}>{mediaOptions.slice(0, 12).map((opt) => <Pressable key={opt.id} accessibilityRole="button" accessibilityLabel={opt.label} onPress={() => setMediaId(opt.id)} style={{ borderRadius: radius.sm, overflow: 'hidden', borderWidth: 2, borderColor: mediaId === opt.id ? c.rose : c.line }}><MemoryImage mediaId={opt.id} variant="thumbnail" style={{ width: 68, height: 68 }} label={opt.label} /></Pressable>)}</Row>
            </Stack>
          ) : null}
          {kind === 'video' ? (
            <Stack gap={space.xs}>
              <Row gap={space.xs} wrap><Button size="sm" variant="secondary" icon="videocam-outline" label={uploading ? 'Uploading…' : 'Upload video'} loading={uploading} onPress={() => void uploadItemMedia('video')} />{mediaId ? <Button size="sm" variant="outline" label="Remove" onPress={() => setMediaId(null)} /> : null}</Row>
              {mediaId ? <Text variant="caption" color={c.inkMuted}>Video attached.</Text> : null}
              <Text variant="caption" color={c.inkMuted}>Or choose a saved video:</Text>
              <Stack gap={space.xs}>{(memories.data?.items ?? []).flatMap((m) => m.media.filter((x) => x.kind === 'video').map((x) => ({ id: x.id, label: m.title }))).slice(0, 8).map((opt) => <Button key={opt.id} size="sm" variant={mediaId === opt.id ? 'primary' : 'outline'} label={opt.label} onPress={() => setMediaId(opt.id)} />)}</Stack>
            </Stack>
          ) : null}
          {kind === 'voice' ? (
            <Stack gap={space.xs}>
              <Text variant="caption" color={c.inkMuted}>Record your own voice with consent, or choose a saved voice memory. NOOR never transcribes audio with external AI.</Text>
              {recorder.recording ? <Row gap={space.xs}><Button size="sm" variant="outline" label={recorder.paused ? 'Resume' : 'Pause'} onPress={recorder.pause} /><Button size="sm" label="Stop & attach" loading={uploading} onPress={() => void uploadItemVoice()} /></Row> : recorder.local ? <Row gap={space.xs}><Button size="sm" label={uploading ? 'Uploading…' : 'Attach recording'} loading={uploading} onPress={() => void uploadItemVoice()} /><Button size="sm" variant="outline" label="Discard" onPress={() => recorder.setLocal(null)} /></Row> : <Button size="sm" variant="secondary" icon="mic-outline" label="Record voice note" onPress={async () => { const err = await recorder.start(); if (err) toast({ message: err, tone: 'error' }); }} />}
              {mediaId ? <Text variant="caption" color={c.gold}>Voice recording attached.</Text> : null}
              <Text variant="caption" color={c.inkMuted}>Or choose a saved voice memory:</Text>
              <Stack gap={space.xs}>{voiceOptions.slice(0, 10).map((opt) => <Button key={opt.id} size="sm" variant={mediaId === opt.id ? 'primary' : 'outline'} label={opt.label} onPress={() => setMediaId(opt.id)} />)}</Stack>
            </Stack>
          ) : null}
          {kind === 'memory' ? (
            <Stack gap={space.xs}>
              <Text variant="caption" color={c.inkMuted}>Choose a memory to reference (the memory itself is not copied or made public):</Text>
              {(memories.data?.items ?? []).slice(0, 30).map((m) => <Button key={m.id} size="sm" variant={memoryId === m.id ? 'primary' : 'outline'} label={`${m.title} · ${shortDay(m.happenedOn)}`} onPress={() => setMemoryId(m.id)} />)}
              {memoryId ? <TextField label="Note (optional)" value={body} onChangeText={setBody} multiline maxLength={2000} placeholder="Why does this memory belong in the capsule?" /> : null}
            </Stack>
          ) : null}
        </Stack>
      </Sheet>
      <Sheet visible={editOpen} title="Edit draft capsule" onClose={() => setEditOpen(false)} footer={<Button label="Save changes" loading={busy === 'edit'} onPress={() => void saveEdit()} />}>
        <Stack gap={space.md}>
          <TextField label="Title" value={editTitle} onChangeText={setEditTitle} maxLength={140} />
          <TextField label="Description" value={editDescription} onChangeText={setEditDescription} multiline maxLength={2000} />
          <DateField label="Opening date" value={editOpenOn} onChange={setEditOpenOn} />
        </Stack>
      </Sheet>
      <Dialog visible={sealOpen} title="Seal this time capsule?" body={`Once sealed, nobody — including you — can read or edit its ${cap.itemCount} keepsake${cap.itemCount === 1 ? '' : 's'} until ${dayLabel(cap.openOn)}. Both spouses can see the capsule cover and opening date.`} confirmLabel="Seal capsule" loading={busy === 'seal'} onConfirm={() => void seal()} onClose={() => setSealOpen(false)} />
      <Dialog visible={cancelOpen} title="Cancel this sealed capsule?" body="It will remain permanently closed. This cannot be undone." confirmLabel="Cancel capsule" destructive loading={busy === 'cancel'} onConfirm={() => void cancel()} onClose={() => setCancelOpen(false)} />
      <Dialog visible={deleteOpen} title="Delete this draft capsule?" body="The draft and its added keepsakes will be removed. Original media stays in your library." confirmLabel="Delete draft" destructive onConfirm={() => void removeDraft()} onClose={() => setDeleteOpen(false)} />
      {partner ? <Text variant="caption" color={c.inkMuted} center>Sealed contents are hidden from your spouse too, even when viewing this capsule.</Text> : null}
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Anniversaries */

export function AnniversaryScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const { partner } = useMePair();
  const overview = useMemoryQuery(['anniversary'], () => api.memories.anniversary());
  const [dateOpen, setDateOpen] = useState(false);
  const [dateKind, setDateKind] = useState<'wedding' | 'nikah' | 'custom'>('custom');
  const [dateTitle, setDateTitle] = useState('');
  const [dateValue, setDateValue] = useState<string | null>(null);
  const [presOpen, setPresOpen] = useState(false);
  const [presTitle, setPresTitle] = useState('');
  const [presSubtitle, setPresSubtitle] = useState('');
  const [presItems, setPresItems] = useState<AnniversaryPresentationItemDto[]>([]);
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  if (overview.isLoading) return <Loading layout="cards" />;
  if (overview.isError || !overview.data) return <ErrorState message={errorText(overview.error)} onRetry={() => void overview.refetch()} />;
  const o = overview.data;
  const next = o.upcoming;
  const updateSettings = async (patch: { enabled?: boolean; remindersEnabled?: boolean }) => {
    try { await api.memories.updateAnniversarySettings(patch); await invalidate(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const addDate = async () => {
    if (!dateTitle.trim() || !dateValue) { toast({ message: 'Add a title and a date.', tone: 'error' }); return; }
    setBusy('date');
    try { await api.memories.createAnniversaryDate({ kind: dateKind, title: dateTitle.trim(), date: dateValue, calendar: 'gregorian' }); await invalidate(); setDateOpen(false); setDateTitle(''); setDateValue(null); toast({ message: 'Anniversary date saved.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const removeDate = async (id: string) => {
    try { await api.memories.deleteAnniversaryDate(id); await invalidate(); toast({ message: 'Date removed.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const toggleDate = async (id: string, enabled: boolean) => {
    try { await api.memories.updateAnniversaryDate(id, { enabled }); await invalidate(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const openPresentation = () => {
    const existing = o.presentation;
    setPresTitle(existing?.title ?? (next ? `${next.years ? `${next.years} years` : 'Our anniversary'} of us` : 'Our anniversary'));
    setPresSubtitle(existing?.subtitle ?? '');
    setPresItems(existing?.items ?? []);
    setPresOpen(true);
  };
  const togglePresItem = (m: MemoryDto) => {
    setPresItems((prev) => prev.some((i) => i.memoryId === m.id) ? prev.filter((i) => i.memoryId !== m.id) : [...prev, { kind: 'memory', refId: m.id, memoryId: m.id, title: m.title, body: m.description, mediaId: m.coverMediaId ?? m.media.find((x) => x.kind === 'image')?.id ?? null, caption: m.description, date: m.happenedOn }]);
  };
  const addMessage = () => {
    if (!msgTitle.trim() || !msgBody.trim()) { toast({ message: 'Write a title and message.', tone: 'error' }); return; }
    setPresItems((prev) => [...prev, { kind: 'message', refId: null, memoryId: null, title: msgTitle.trim(), body: msgBody.trim(), mediaId: null, caption: null, date: null }]);
    setMsgTitle(''); setMsgBody('');
  };
  const savePresentation = async () => {
    setBusy('pres');
    try {
      await api.memories.saveAnniversaryPresentation({ title: presTitle.trim() || 'Our anniversary', subtitle: presSubtitle.trim() || null, anniversaryId: next?.id ?? null, eventDate: next?.nextOn ?? null, themeKey: o.settings.themeKey, items: presItems, status: 'ready' });
      await invalidate(); setPresOpen(false); toast({ message: 'Anniversary presentation saved.', tone: 'success' });
      router.push('/memories/anniversary-presentation');
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="ANNIVERSARY EXPERIENCE" title={next ? `${next.daysUntil === 0 ? 'Today' : `In ${next.daysUntil} day${next.daysUntil === 1 ? '' : 's'}`}, ${next.title.toLowerCase()}` : 'The dates you choose to celebrate'} body="Wedding, Nikah or your own custom dates. You choose whether to celebrate, display reminders, or turn this experience off entirely.">
        <Row gap={space.xs} wrap style={{ marginTop: space.sm }}>
          <Button size="sm" icon="add-circle-outline" label="Add a date" onPress={() => { setDateTitle(''); setDateValue(null); setDateKind('custom'); setDateOpen(true); }} />
          {next ? <Button size="sm" variant="secondary" icon="sparkles-outline" label={o.presentation ? 'Edit presentation' : 'Create presentation'} onPress={openPresentation} /> : null}
        </Row>
      </MemoriesHero>
      {!o.settings.enabled ? <PrivacyNote icon="heart-outline">Anniversary reminders are currently turned off for your space. You can enable them whenever you like — nothing is sent while off.</PrivacyNote> : null}
      {next ? (
        <Surface tone="surface" style={[styles.countdownCard, { borderColor: c.line }]}>
          <MemoryMotif motif="anniversary-rings" width={78} height={78} palette={[c.paperAlt, c.rose, c.gold, c.ink]} />
          <Stack gap={2} style={{ alignItems: 'center' }}>
            <Text variant="label" color={c.gold}>{next.daysUntil === 0 ? 'TODAY' : `COUNTDOWN · ${next.daysUntil} DAY${next.daysUntil === 1 ? '' : 'S'}`}</Text>
            <Text variant="display" color={c.ink} center style={{ fontSize: 32, lineHeight: 37 }}>{next.title}</Text>
            <Text variant="small" color={c.inkMuted}>{dayLabel(next.nextOn)}{next.years ? ` · ${next.years} year${next.years === 1 ? '' : 's'}` : ''}</Text>
          </Stack>
        </Surface>
      ) : null}
      <Surface tone="surface" style={{ borderColor: c.line, gap: space.xs }}>
        <Toggle label="Anniversary experiences" hint="Show countdowns and let you prepare keepsakes." value={o.settings.enabled} onChange={(v) => void updateSettings({ enabled: v })} />
        <Toggle label="Optional reminders" hint="Neutral reminders up to a week before, only if enabled in notifications." value={o.settings.remindersEnabled} onChange={(v) => void updateSettings({ remindersEnabled: v })} />
      </Surface>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Our dates</Text>
        {o.dates.map((d) => (
          <Surface key={d.id} tone="surface" style={{ borderColor: c.line }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="cardTitle" color={c.ink}>{d.title}</Text>
                <Text variant="caption" color={c.gold}>{d.kind.replaceAll('_', ' ').toUpperCase()} · {dayLabel(d.date)} · next in {d.daysUntil} day{d.daysUntil === 1 ? '' : 's'}</Text>
              </Stack>
              <Row gap={2}>
                <IconButton icon={d.enabled ? 'eye-outline' : 'eye-off-outline'} label={d.enabled ? `Disable ${d.title}` : `Enable ${d.title}`} size={36} onPress={() => void toggleDate(d.id, !d.enabled)} />
                {d.kind === 'custom' ? <IconButton icon="trash-outline" label={`Remove ${d.title}`} size={36} onPress={() => void removeDate(d.id)} /> : null}
              </Row>
            </Row>
          </Surface>
        ))}
      </Stack>
      {o.presentation ? (
        <Surface tone="surface" style={{ borderColor: c.line, gap: space.xs }}>
          <Text variant="label" color={c.gold}>SAVED PRESENTATION</Text>
          <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>{o.presentation.title}</Text>
          <Text variant="small" color={c.inkMuted}>{o.presentation.items.length} selected item{o.presentation.items.length === 1 ? '' : 's'}</Text>
          <Row gap={space.xs} wrap>
            <Button size="sm" icon="play-outline" label="Open presentation" onPress={() => router.push('/memories/anniversary-presentation')} />
            <Button size="sm" variant="outline" icon="create-outline" label="Edit selection" onPress={openPresentation} />
          </Row>
        </Surface>
      ) : null}
      <PrivacyNote>Only memories you explicitly shared and select appear in a presentation. Private journals, worship records, private messages and hidden memories are never included automatically.</PrivacyNote>

      <Sheet visible={dateOpen} title="Add an anniversary date" subtitle="Choose what you celebrate — nothing is assumed." onClose={() => setDateOpen(false)} footer={<Button label="Save date" loading={busy === 'date'} onPress={() => void addDate()} />}>
        <Stack gap={space.md}>
          <Row wrap gap={space.xs}>{([['wedding', 'Wedding'], ['nikah', 'Nikah'], ['custom', 'Custom']] as const).map(([v, label]) => <Chip key={v} label={label} selected={dateKind === v} onPress={() => setDateKind(v)} />)}</Row>
          <TextField label="Title" value={dateTitle} onChangeText={setDateTitle} placeholder="Our Nikah anniversary" maxLength={100} />
          <DateField label="Date" value={dateValue} onChange={setDateValue} />
          <Text variant="caption" color={c.inkMuted}>Dates are shown and counted in the Gregorian calendar. Hijri display is available in the calendar view as an optional estimated date.</Text>
        </Stack>
      </Sheet>
      <Sheet visible={presOpen} title="Anniversary presentation" subtitle="Select exactly what you want to share in the presentation." onClose={() => setPresOpen(false)} footer={<Button label="Save & open presentation" loading={busy === 'pres'} onPress={() => void savePresentation()} />}>
        <Stack gap={space.md}>
          <TextField label="Opening title" value={presTitle} onChangeText={setPresTitle} maxLength={140} />
          <TextField label="Subtitle (optional)" value={presSubtitle} onChangeText={setPresSubtitle} maxLength={200} />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Selected items ({presItems.length})</Text>
            {presItems.map((item, i) => <Surface key={`${item.kind}-${item.memoryId ?? i}`} tone="surfaceMuted" style={{ padding: space.xs }}><Row style={{ justifyContent: 'space-between' }}><Text variant="small" color={c.ink} numberOfLines={1} style={{ flex: 1 }}>{item.kind === 'message' ? 'Message: ' : ''}{item.title}</Text><IconButton icon="close-circle-outline" label="Remove item" size={30} onPress={() => setPresItems((prev) => prev.filter((_, idx) => idx !== i))} /></Row></Surface>)}
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Add shared memories</Text>
            <Row wrap gap={space.xs}>{o.eligibleMemories.map((m) => <Chip key={m.id} label={m.title} selected={presItems.some((i) => i.memoryId === m.id)} onPress={() => togglePresItem(m)} />)}</Row>
            {o.eligibleMemories.length === 0 ? <Text variant="small" color={c.inkMuted}>Share a memory first to include it here.</Text> : null}
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Add a personal message</Text>
            <TextField label="Message title" value={msgTitle} onChangeText={setMsgTitle} placeholder="To my spouse" maxLength={160} />
            <TextField label="Message" value={msgBody} onChangeText={setMsgBody} multiline maxLength={4000} placeholder="Write something from your heart…" />
            <Button size="sm" variant="secondary" icon="add-outline" label="Add message" onPress={addMessage} />
          </Stack>
        </Stack>
      </Sheet>
    </Stack>
  );
}

export function AnniversaryPresentationScreen() {
  const c = useMemorialColors();
  const { reduceMotion } = useTheme();
  const me = useMe();
  const { partner } = useMePair();
  const overview = useMemoryQuery(['anniversary'], () => api.memories.anniversary());
  const [index, setIndex] = useState(0);
  if (overview.isLoading) return <Loading layout="cards" />;
  if (overview.isError || !overview.data) return <ErrorState message={errorText(overview.error)} onRetry={() => void overview.refetch()} />;
  const pres = overview.data.presentation;
  if (!pres || pres.items.length === 0) {
    return <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}><Icon name="sparkles-outline" size={30} color={c.gold} /><Text variant="editorial" color={c.ink}>Nothing selected yet</Text><Text variant="small" color={c.inkMuted} center>Return to the anniversary screen to choose memories and messages for your presentation.</Text><Button size="sm" label="Go to anniversaries" onPress={() => router.replace('/memories/anniversary')} /></Surface>;
  }
  const item = pres.items[Math.min(index, pres.items.length - 1)]!;
  const memory = item.memoryId ? overview.data.eligibleMemories.find((m) => m.id === item.memoryId) : undefined;
  const total = pres.items.length;
  return (
    <View style={[styles.presentation, { backgroundColor: c.light ? '#241F1D' : '#15110F' }]}>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, flexGrow: 1, justifyContent: 'center' }}>
        {index === 0 ? (
          <Appear>
            <Stack gap={space.sm} style={{ alignItems: 'center' }}>
              <MemoryMotif motif="anniversary" width={84} height={84} palette={['#FAF3EA', '#D9B4A0', '#C4A16D', '#4C3B32']} />
              <Text variant="label" color="#D9B4A0">A PRESENTATION FROM OUR MEMORIES</Text>
              <Text variant="display" color="#FBF3EA" center>{pres.title}</Text>
              {pres.subtitle ? <Text color="#D9CEC1" center>{pres.subtitle}</Text> : null}
              <Text variant="small" color="#C4A16D" center>{(me.data?.profile.displayName ?? 'You')}{partner ? ` & ${partner.displayName}` : ''}{pres.eventDate ? ` · ${dayLabel(pres.eventDate)}` : ''}</Text>
              <Button label="Begin" icon="play-outline" variant="secondary" onPress={() => setIndex(1)} style={{ marginTop: space.md }} />
            </Stack>
          </Appear>
        ) : (() => {
          const contentIndex = index - 1;
          const contentItem = pres.items[Math.min(contentIndex, total - 1)]!;
          const contentMemory = contentItem.memoryId ? overview.data!.eligibleMemories.find((m) => m.id === contentItem.memoryId) : undefined;
          return (
            <Appear key={index}>
              <Stack gap={space.md} style={{ alignItems: 'center' }}>
                {(contentItem.mediaId || contentMemory?.coverMediaId) ? <MemoryImage mediaId={contentItem.mediaId ?? contentMemory?.coverMediaId} variant="gallery" style={styles.presentationImage} rounded label={contentItem.title} /> : contentItem.kind === 'memory' ? <MemoryMotif motif="rose" width={84} height={84} palette={['#FAF3EA', '#D9B4A0', '#C4A16D', '#4C3B32']} /> : null}
                <Text variant="label" color="#D9B4A0">{contentItem.kind === 'message' ? 'A MESSAGE FOR YOU' : (contentItem.date ? dayLabel(contentItem.date).toUpperCase() : 'A MEMORY')}</Text>
                <Text variant="display" color="#FBF3EA" center style={{ fontSize: 32, lineHeight: 38 }}>{contentItem.title}</Text>
                {contentItem.body ? <Text color="#E9DDD0" center style={{ lineHeight: 26 }}>{contentItem.body}</Text> : null}
                {contentMemory?.media.find((x) => x.kind === 'audio') ? <MemoryVoicePlayer mediaId={contentMemory.media.find((x) => x.kind === 'audio')!.id} label={contentMemory.title} /> : null}
              </Stack>
            </Appear>
          );
        })()}
        {index > 0 ? (
          <Stack gap={space.sm} style={{ marginTop: space.lg }}>
            <Row gap={space.sm}>
              <Button variant="outline" icon="chevron-back" label="Previous" onPress={() => setIndex((i) => Math.max(0, i - 1))} style={{ flex: 1 }} />
              {index < total ? <Button variant="secondary" icon="chevron-forward" label="Next" onPress={() => setIndex((i) => Math.min(total, i + 1))} style={{ flex: 1 }} /> : <Button variant="secondary" icon="heart-outline" label="Finish" onPress={() => setIndex(total + 1)} style={{ flex: 1 }} />}
            </Row>
            <Text variant="caption" color="#BFAE9D" center>{index === total ? 'Closing keepsake' : `Memory ${index} of ${total}`}</Text>
            {reduceMotion ? <Text variant="caption" color="#BFAE9D" center>Reduced motion is on: items change without animation.</Text> : null}
          </Stack>
        ) : null}
        {index > total ? (
          <Appear>
            <Stack gap={space.sm} style={{ alignItems: 'center' }}>
              <MemoryMotif motif="seal" width={72} height={72} palette={['#FAF3EA', '#D9B4A0', '#C4A16D', '#4C3B32']} />
              <Text variant="display" color="#FBF3EA" center>To many more chapters.</Text>
              <Text color="#D9CEC1" center>With love, {(me.data?.profile.displayName ?? 'You')}{partner ? ` and ${partner.displayName}` : ''}.</Text>
              <Button label="Close presentation" variant="secondary" onPress={() => router.back()} />
            </Stack>
          </Appear>
        ) : null}
      </ScrollView>
      {index >= 1 && index <= total ? <Row style={{ paddingHorizontal: space.md, justifyContent: 'space-between' }}><Button size="sm" variant="tertiary" icon="close" label="Close" onPress={() => router.back()} /><Text variant="caption" color="#BFAE9D">{index} / {total}</Text></Row> : null}
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Memory films */

export function FilmsScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const films = useMemoryQuery(['films'], () => api.memories.films());
  const templates = useMemoryQuery(['filmTemplates'], () => api.memories.filmTemplates());
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [templateKey, setTemplateKey] = useState('film-story');
  const [aspect, setAspect] = useState<'16:9' | '9:16' | '1:1' | '4:5'>('16:9');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!title.trim()) { toast({ message: 'Give your film a title.', tone: 'error' }); return; }
    setBusy(true);
    try { const film = await api.memories.createFilm({ title: title.trim(), templateKey, aspectRatio: aspect }); await invalidate(); setOpen(false); setTitle(''); toast({ message: 'Film draft created. Add photographs, titles and dates.', tone: 'success' }); router.push({ pathname: '/memories/film', params: { id: film.id } }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  if (films.isLoading) return <Loading layout="cards" />;
  if (films.isError || !films.data) return <ErrorState message={errorText(films.error)} onRetry={() => void films.refetch()} />;
  const templatesList = templates.data?.items ?? [];
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="MEMORY FILMS" title="Your memories, in gentle motion." body="Choose photographs, short clips, titles and dates. Films use deterministic original templates with pan-and-zoom, transitions and optional audio you provide — no generative video AI, no added music.">
        <Button size="sm" icon="add-circle-outline" label="Create a memory film" onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
      </MemoriesHero>
      {films.data.items.length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}><MemoryMotif motif="crescent" width={68} height={68} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /><Text variant="editorial" color={c.ink}>No memory films yet</Text><Text variant="small" color={c.inkMuted} center>Begin with “Our Story” or “Our Wedding” and add the moments you want to remember.</Text><Button size="sm" label="Create a film" onPress={() => setOpen(true)} /></Surface>
      ) : (
        <Stack gap={space.sm}>
          {films.data.items.map((film) => (
            <Surface key={film.id} tone="surface" style={{ borderColor: c.line }} onPress={() => router.push({ pathname: '/memories/film', params: { id: film.id } })} label={film.title}>
              <Row gap={space.sm}>
                <View style={[styles.filmPoster, { backgroundColor: c.paperAlt }]}><Icon name="film-outline" size={26} color={c.gold} /></View>
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="cardTitle" color={c.ink}>{film.title}</Text>
                  <Text variant="caption" color={c.gold}>{(templatesList.find((t) => t.key === film.templateKey)?.title ?? film.templateKey)} · {film.aspectRatio} · {formatClock(film.timeline?.totalDurationMs ?? film.durationMs)}</Text>
                  <Text variant="caption" color={c.inkMuted}>{film.items.length} item{film.items.length === 1 ? '' : 's'} · {film.status}</Text>
                </Stack>
                <Icon name="chevron-forward" size={18} color={c.inkMuted} />
              </Row>
            </Surface>
          ))}
        </Stack>
      )}
      <Sheet visible={open} title="New memory film" subtitle="You can add items and choose a visual theme next." onClose={() => setOpen(false)} footer={<Button label="Create film draft" loading={busy} onPress={() => void create()} />}>
        <Stack gap={space.md}>
          <TextField label="Film title" value={title} onChangeText={setTitle} placeholder="Our Year Together" maxLength={140} />
          <Stack gap={space.xs}><Text variant="small" weight="semibold" color={c.ink}>Template</Text><Row wrap gap={space.xs}>{templatesList.map((t) => <Chip key={t.key} label={t.title} selected={templateKey === t.key} onPress={() => { setTemplateKey(t.key); setAspect(t.aspect as typeof aspect); }} />)}</Row>{templatesList.find((t) => t.key === templateKey) ? <Text variant="caption" color={c.inkMuted}>{templatesList.find((t) => t.key === templateKey)?.description}</Text> : null}</Stack>
          <Stack gap={space.xs}><Text variant="small" weight="semibold" color={c.ink}>Aspect ratio</Text><Segmented value={aspect} onChange={setAspect} options={[{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }, { value: '1:1', label: '1:1' }, { value: '4:5', label: '4:5' }]} /></Stack>
          <Text variant="caption" color={c.inkMuted}>No music is added automatically. You may attach an audio file you own or have permission to use inside the film editor.</Text>
        </Stack>
      </Sheet>
    </Stack>
  );
}

export function FilmDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const film = useMemoryQuery(['film', id ?? ''], () => api.memories.getFilm(id!), { enabled: Boolean(id) });
  const media = useMemoryQuery(['list', 'film-add'], () => api.memories.list({ limit: 60 }));
  const voices = useMemoryQuery(['voice-list'], () => api.memories.voiceMemories());
  const [addOpen, setAddOpen] = useState(false);
  const [kind, setKind] = useState<MemoryFilmItemDto['kind']>('photo');
  const [itemTitle, setItemTitle] = useState('');
  const [itemBody, setItemBody] = useState('');
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [memoryId, setMemoryId] = useState<string | null>(null);
  const [duration, setDuration] = useState('4000');
  const [busy, setBusy] = useState<string | null>(null);
  const [playIndex, setPlayIndex] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);

  if (!id) return <ErrorState message="No film selected." onRetry={() => router.replace('/memories/films')} />;
  if (film.isLoading) return <Loading layout="cards" />;
  if (film.isError || !film.data) return <ErrorState message={errorText(film.error)} onRetry={() => void film.refetch()} />;
  const f = film.data;
  const refresh = async () => { await invalidate(); await film.refetch(); };

  const addItem = async () => {
    if (kind === 'photo' || kind === 'video' || kind === 'voice') { if (!mediaId) { toast({ message: 'Choose or upload a file first.', tone: 'error' }); return; } }
    if ((kind === 'title' || kind === 'text' || kind === 'date') && !itemTitle.trim() && !itemBody.trim()) { toast({ message: 'Write a title or caption first.', tone: 'error' }); return; }
    setBusy('add');
    try {
      await api.memories.addFilmItem(f.id, { kind, title: itemTitle.trim() || null, body: itemBody.trim() || null, mediaId, memoryId, caption: itemTitle.trim() || null, date: kind === 'date' ? todayIso() : null, durationMs: Number(duration) || null });
      await refresh(); setAddOpen(false); setItemTitle(''); setItemBody(''); setMediaId(null); setMemoryId(null);
      toast({ message: 'Added to the film.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const removeItem = async (itemId: string) => {
    try { await api.memories.deleteFilmItem(f.id, itemId); await refresh(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const moveItem = async (index: number, dir: -1 | 1) => {
    const target = index + dir; if (target < 0 || target >= f.items.length) return;
    const ids = f.items.map((i) => i.id); [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    try { await api.memories.reorderFilm(f.id, ids); await refresh(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const changeAspect = async (aspect: '16:9' | '9:16' | '1:1' | '4:5') => {
    try { await api.memories.updateFilm(f.id, { aspectRatio: aspect }); await refresh(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const changeTransition = async (transitionStyle: 'fade' | 'slide' | 'zoom' | 'dissolve') => {
    try { await api.memories.updateFilm(f.id, { transitionStyle }); await refresh(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const playPreview = () => {
    if (f.items.length === 0) { toast({ message: 'Add at least one item to preview.', tone: 'info' }); return; }
    clearInterval(timer.current);
    setPlayIndex(0);
    const total = Math.min(f.timeline?.totalDurationMs ?? f.durationMs, 60000);
    const step = Math.max(1200, Math.min(4500, total / Math.max(1, f.items.length)));
    let current = 0;
    timer.current = setInterval(() => {
      current += 1;
      if (current >= f.items.length) { clearInterval(timer.current); setPlayIndex(null); return; }
      setPlayIndex(current);
    }, step);
  };
  const exportFilm = async (format: 'json' | 'mp4') => {
    setBusy(format);
    try {
      const job = await api.memories.exportFilm(f.id, format);
      await refresh();
      if (format === 'json' && job.resultMediaId) { void downloadAndShareMedia(job.resultMediaId, 'application/json', `${f.title}.json`).catch(() => undefined); toast({ message: 'Film timeline exported as JSON.', tone: 'success' }); }
      else toast({ message: 'MP4 export job created. Native on-device rendering is prepared for Phase 7.1; the timeline manifest is ready.', tone: 'info' });
      router.push('/memories/exports');
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const mediaItems = (media.data?.items ?? []).flatMap((m) => m.media.filter((x) => (kind === 'video' ? x.kind === 'video' : x.kind === 'image')).map((x) => ({ media: x, title: m.title })));
  const voiceItems = (voices.data?.items ?? []).flatMap((m) => m.media.filter((x) => x.kind === 'audio').map((x) => ({ id: x.id, title: m.title })));
  const currentItem = playIndex !== null ? f.items[playIndex] : null;
  const activeMedia = currentItem?.mediaId ? mediaItems.find((x) => x.media.id === currentItem.mediaId)?.media ?? null : null;

  return (
    <Stack gap={space.lg}>
      <Stack gap={space.xs}>
        <Text variant="label" color={c.gold}>MEMORY FILM</Text>
        <Text variant="display" color={c.ink}>{f.title}</Text>
        <Text variant="small" color={c.inkMuted}>{f.items.length} item{f.items.length === 1 ? '' : 's'} · {f.aspectRatio} · {formatClock(f.timeline?.totalDurationMs ?? f.durationMs)} · {f.transitionStyle} transitions</Text>
      </Stack>
      <Surface tone="surface" style={[styles.filmStage, { borderColor: c.line, backgroundColor: c.light ? '#1D1816' : '#0F0C0B' }]}>
        {currentItem ? (
          <>
            {activeMedia && activeMedia.kind === 'image' ? <MemoryImage mediaId={activeMedia.id} variant="gallery" style={styles.filmStageImage} label={currentItem.title ?? 'Film preview'} /> : activeMedia && activeMedia.kind === 'video' ? <MemoryVideoPlayer mediaId={activeMedia.id} style={styles.filmStageImage} /> : null}
            <Stack gap={4} style={{ padding: space.md, alignItems: 'center' }}>
              {currentItem.kind === 'date' ? <Text color="#D9B4A0">{currentItem.date}</Text> : null}
              {currentItem.title ? <Text variant="display" color="#FBF3EA" center style={{ fontSize: 26, lineHeight: 31 }}>{currentItem.title}</Text> : null}
              {currentItem.body || currentItem.caption ? <Text color="#E6DACE" center>{currentItem.body ?? currentItem.caption}</Text> : null}
              <Text variant="caption" color="#BFAE9D">Item {(playIndex ?? 0) + 1} of {f.items.length} · {f.timeline?.items[playIndex ?? 0]?.panZoom?.replace('_', ' ') ?? 'static'}</Text>
            </Stack>
          </>
        ) : (
          <Stack gap={space.xs} style={{ alignItems: 'center', padding: space.xl }}>
            <MemoryMotif motif="crescent" width={56} height={56} palette={['#FAF3EA', '#D9B4A0', '#C4A16D', '#4C3B32']} />
            <Text variant="editorial" color="#FBF3EA" center>{f.items.length ? 'Ready to preview' : 'Add your first item'}</Text>
            <Text variant="caption" color="#BFAE9D" center>{f.items.length ? 'Preview steps through each photograph, title and clip in order using the template’s transitions.' : 'A film can begin with a title card, then photographs, dates and captions.'}</Text>
          </Stack>
        )}
      </Surface>
      <Row gap={space.xs} wrap>
        <Button size="sm" icon="play-outline" label={playIndex !== null ? 'Playing preview…' : 'Play preview'} onPress={playPreview} />
        <Button size="sm" variant="secondary" icon="add-circle-outline" label="Add item" onPress={() => setAddOpen(true)} />
        <Button size="sm" variant="outline" icon="download-outline" label={busy === 'json' ? 'Exporting…' : 'Export JSON'} loading={busy === 'json'} onPress={() => void exportFilm('json')} />
        <Button size="sm" variant="outline" icon="film-outline" label={busy === 'mp4' ? 'Preparing…' : 'Start MP4 export'} loading={busy === 'mp4'} onPress={() => void exportFilm('mp4')} />
        <Button size="sm" variant="danger" icon="trash-outline" label="Delete film" onPress={() => void (async () => { try { await api.memories.deleteFilm(f.id); await invalidate(); router.replace('/memories/films'); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } })()} />
      </Row>
      <Surface tone="surface" style={{ borderColor: c.line, gap: space.xs }}>
        <Text variant="small" weight="semibold" color={c.ink}>Aspect ratio</Text>
        <Segmented value={f.aspectRatio} onChange={(v) => void changeAspect(v)} options={[{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }, { value: '1:1', label: '1:1' }, { value: '4:5', label: '4:5' }]} />
        <Text variant="small" weight="semibold" color={c.ink}>Transition style</Text>
        <Row wrap gap={space.xs}>{(['fade', 'slide', 'zoom', 'dissolve'] as const).map((t) => <Chip key={t} label={t} selected={f.transitionStyle === t} onPress={() => void changeTransition(t)} />)}</Row>
      </Surface>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Timeline</Text>
        {f.items.length === 0 ? <Text variant="small" color={c.inkMuted}>No items yet. Add a title or a photograph to begin.</Text> : f.items.map((item, index) => {
          const timing = f.timeline?.items[index];
          return (
            <Surface key={item.id} tone="surface" style={{ borderColor: c.line }}>
              <Row gap={space.sm}>
                {item.mediaId ? <MemoryImage mediaId={item.mediaId} variant="thumbnail" style={styles.filmThumb} rounded label={item.title ?? 'Film item'} video={item.kind === 'video'} /> : <View style={[styles.filmThumb, { backgroundColor: c.paperAlt, alignItems: 'center', justifyContent: 'center' }]}><Icon name={item.kind === 'title' ? 'text-outline' : item.kind === 'date' ? 'calendar-outline' : item.kind === 'voice' ? 'mic-outline' : 'film-outline'} size={22} color={c.gold} /></View>}
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="caption" color={c.gold}>{index + 1}. {item.kind.toUpperCase()}{timing ? ` · ${formatClock(timing.startMs)}–${formatClock(timing.endMs)}` : ''}</Text>
                  <Text variant="small" weight="semibold" color={c.ink} numberOfLines={1}>{item.title || item.caption || (item.kind === 'photo' ? 'Photograph' : item.kind === 'video' ? 'Video clip' : item.kind === 'voice' ? 'Voice recording' : 'Film item')}</Text>
                  {item.body ? <Text variant="caption" color={c.inkMuted} numberOfLines={2}>{item.body}</Text> : null}
                  {timing ? <Text variant="caption" color={c.inkMuted}>{timing.panZoom.replace('_', ' ')} · {timing.transition}</Text> : null}
                </Stack>
                <Stack gap={2}>
                  <IconButton icon="arrow-up-outline" label="Move item earlier" size={32} disabled={index === 0} onPress={() => void moveItem(index, -1)} />
                  <IconButton icon="arrow-down-outline" label="Move item later" size={32} disabled={index === f.items.length - 1} onPress={() => void moveItem(index, 1)} />
                  <IconButton icon="trash-outline" label="Remove item" size={32} onPress={() => void removeItem(item.id)} />
                </Stack>
              </Row>
            </Surface>
          );
        })}
      </Stack>
      <PrivacyNote>Memory films are composed deterministically from your selected items. No music is added automatically, and no generative video AI is used. Exporting an MP4 requires a native on-device renderer; this phase creates and tracks the export job and timeline manifest, while JSON export and preview work now. Phase 7.1 adds advanced film rendering.</PrivacyNote>

      <Sheet visible={addOpen} title="Add to film" onClose={() => setAddOpen(false)} footer={<Button label="Add to timeline" loading={busy === 'add'} onPress={() => void addItem()} />}>
        <Stack gap={space.md}>
          <Row wrap gap={space.xs}>{([['photo', 'Photograph'], ['video', 'Video clip'], ['title', 'Title card'], ['text', 'Text / caption'], ['date', 'Date card'], ['voice', 'Voice']] as const).map(([v, label]) => <Chip key={v} label={label} selected={kind === v} onPress={() => { setKind(v); setMediaId(null); }} />)}</Row>
          <TextField label="Title / caption" value={itemTitle} onChangeText={setItemTitle} maxLength={140} placeholder={kind === 'title' ? 'Our first year' : 'A short caption'} />
          {(kind === 'text' || kind === 'title') ? <TextField label="Text" value={itemBody} onChangeText={setItemBody} multiline maxLength={1000} placeholder="Write a line for the film…" /> : null}
          {kind === 'photo' || kind === 'video' ? (
            <Stack gap={space.xs}>
              <Row gap={space.xs} wrap><Button size="sm" variant="secondary" icon={kind === 'video' ? 'videocam-outline' : 'image-outline'} label="Upload new" onPress={async () => { try { const up = kind === 'video' ? await pickAndUploadVideo() : await pickAndUploadImage(); if (up) setMediaId(up.id); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} /></Row>
              <View style={styles.pickerGrid}>{mediaItems.slice(0, 24).map(({ media: m, title: t }) => <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={t} onPress={() => setMediaId(m.id)} style={{ borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: mediaId === m.id ? c.rose : c.line }}><MemoryImage mediaId={m.id} variant="thumbnail" style={{ width: 78, height: 78 }} label={t} /></Pressable>)}</View>
            </Stack>
          ) : null}
          {kind === 'voice' ? <Stack gap={space.xs}>{voiceItems.map((v) => <Button key={v.id} size="sm" variant={mediaId === v.id ? 'primary' : 'outline'} label={v.title} onPress={() => setMediaId(v.id)} />)}</Stack> : null}
          <TextField label="Duration in milliseconds (1000–15000)" value={duration} onChangeText={setDuration} keyboardType="number-pad" maxLength={5} />
        </Stack>
      </Sheet>
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Annual recap */

export function MemoriesRecapScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const year = new Date().getFullYear();
  const candidates = useMemoryQuery(['recapCandidates', year], () => api.memories.recapCandidates(year));
  const saved = useMemoryQuery(['recap', year], () => api.memories.recap(year));
  const recaps = useMemoryQuery(['recaps'], () => api.memories.recaps());
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState(`${year} — Our Year`);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [hopes, setHopes] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loaded || saved.isLoading || candidates.isLoading) return;
    setLoaded(true);
    const existing = saved.data?.recap;
    if (existing) {
      setTitle(existing.title); setNote(existing.note ?? ''); setMessage(existing.message ?? ''); setHopes(existing.hopes ?? '');
      setSelectedKeys(new Set(existing.items.map((i) => `${i.type}:${i.refId}`)));
    }
  }, [saved.data, saved.isLoading, candidates.isLoading, loaded]);

  if (candidates.isLoading || saved.isLoading) return <Loading layout="cards" />;
  if (candidates.isError || !candidates.data) return <ErrorState message={errorText(candidates.error)} onRetry={() => void candidates.refetch()} />;
  const items = candidates.data.items;
  const selectedItems = items.filter((i) => selectedKeys.has(`${i.type}:${i.refId}`));
  const toggle = (key: string) => setSelectedKeys((prev) => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const save = async (publish = false) => {
    if (!selectedItems.length) { toast({ message: 'Choose at least one memory or milestone for your recap.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const recap = await api.memories.saveRecap({ year, title: title.trim() || `${year} — Our Year`, note: note.trim() || null, message: message.trim() || null, hopes: hopes.trim() || null, items: selectedItems.map((i) => ({ type: i.type, refId: i.refId, title: i.title, subtitle: i.subtitle, date: i.date, mediaId: i.mediaId, caption: null })) });
      if (publish) await api.memories.publishRecap(recap.id, 'published');
      await invalidate(); await Promise.all([saved.refetch(), recaps.refetch()]);
      toast({ message: publish ? 'Annual recap published for you both.' : 'Annual recap saved as a draft.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const remove = async (id: string) => { try { await api.memories.deleteRecap(id); await invalidate(); await Promise.all([saved.refetch(), recaps.refetch()]); toast({ message: 'Recap deleted.', tone: 'success' }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } };

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="ANNUAL RECAP" title={`${year}, gathered gently.`} body="A recap built only from what you choose. It never includes private journals, worship records, private messages, financial data or relationship scores — and the number of memories is never a measure of your marriage." />
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Choose this year’s moments</Text>
        {items.length === 0 ? <Text variant="small" color={c.inkMuted}>Nothing eligible yet for {year}. Share a memory, milestone, travel journal or scrapbook to see candidates here.</Text> : (
          <Stack gap={space.xs}>
            {items.map((item) => {
              const key = `${item.type}:${item.refId}`;
              const on = selectedKeys.has(key);
              return (
                <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${item.title}, ${item.type}`} onPress={() => toggle(key)} style={[styles.recapRow, { borderColor: on ? c.rose : c.line, backgroundColor: c.paper }]}>
                  <Icon name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? c.rose : c.inkMuted} />
                  <Stack gap={1} style={{ flex: 1 }}><Text variant="small" weight="semibold" color={c.ink}>{item.title}</Text><Text variant="caption" color={c.inkMuted}>{item.type} · {item.subtitle ?? ''}{item.date ? ` · ${shortDay(item.date)}` : ''}</Text></Stack>
                </Pressable>
              );
            })}
          </Stack>
        )}
      </Stack>
      <TextField label="Recap title" value={title} onChangeText={setTitle} maxLength={140} />
      <TextField label="A note about this year (optional)" value={note} onChangeText={setNote} multiline maxLength={2000} />
      <TextField label="A message to each other" value={message} onChangeText={setMessage} multiline maxLength={4000} placeholder="What do you want to remember about this year?" />
      <TextField label="Our hopes for next year" value={hopes} onChangeText={setHopes} multiline maxLength={4000} placeholder="A few gentle hopes…" />
      <Row gap={space.xs} wrap>
        <Button icon="document-text-outline" label="Save draft" loading={busy} onPress={() => void save(false)} />
        <Button variant="secondary" icon="sparkles-outline" label="Save & publish" loading={busy} onPress={() => void save(true)} style={{ flex: 1 }} />
      </Row>
      {recaps.data?.items.length ? (
        <Stack gap={space.sm}>
          <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Saved recaps</Text>
          {recaps.data.items.map((r) => (
            <Surface key={r.id} tone="surface" style={{ borderColor: c.line }}>
              <Row style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle" color={c.ink}>{r.title}</Text><Text variant="caption" color={c.inkMuted}>{r.status} · {r.items.length} items · {r.year}</Text></Stack><IconButton icon="trash-outline" label={`Delete recap ${r.title}`} size={34} onPress={() => void remove(r.id)} /></Row>
              {r.message ? <Text variant="small" color={c.ink} style={{ marginTop: space.xs, lineHeight: 22 }}>{r.message}</Text> : null}
              {r.hopes ? <Text variant="caption" color={c.inkMuted} style={{ marginTop: 4 }}>Hopes: {r.hopes}</Text> : null}
            </Surface>
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Keepsakes & exports */

const KEEPSAKE_KINDS = ['photo_collage', 'anniversary_card', 'wedding_card', 'memory_postcard', 'travel_postcard', 'dua_card', 'scrapbook_page', 'milestone_card', 'timeline_poster', 'annual_highlights'] as const;

export function KeepsakesScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const keepsakes = useMemoryQuery(['keepsakes'], () => api.memories.keepsakes());
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<typeof KEEPSAKE_KINDS[number]>('anniversary_card');
  const [title, setTitle] = useState('');
  const [lines, setLines] = useState('');
  const [format, setFormat] = useState<'pdf' | 'png' | 'jpeg'>('pdf');
  const [busy, setBusy] = useState<string | null>(null);
  const previewRef = useRef<React.ComponentRef<typeof View>>(null);
  const [renderJob, setRenderJob] = useState<string | null>(null);

  const create = async () => {
    if (!title.trim()) { toast({ message: 'Give your keepsake a title.', tone: 'error' }); return; }
    setBusy('create');
    try {
      const textLines = lines.split('\n').map((l) => l.trim()).filter(Boolean);
      const result = await api.memories.createKeepsake({ kind, title: title.trim(), format, config: { lines: textLines.length ? textLines : [title.trim()] } });
      await invalidate();
      if (result.job.status === 'completed' && result.job.resultMediaId) {
        const ok = await downloadAndShareMedia(result.job.resultMediaId, format === 'pdf' ? 'application/pdf' : format === 'png' ? 'image/png' : 'image/jpeg', `${title}.${format}`).catch(() => false);
        toast({ message: ok ? 'Keepsake exported and ready to share.' : 'Keepsake saved. Find it below and in Exports.', tone: 'success' });
        setOpen(false); setTitle(''); setLines('');
      } else if (format === 'png' || format === 'jpeg') {
        setRenderJob(result.job.id);
        toast({ message: 'Preview ready. Capture the card below to finish your image export.', tone: 'info' });
      } else {
        toast({ message: 'Keepsake export queued.', tone: 'info' });
      }
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const captureCard = async () => {
    if (!renderJob || !previewRef.current) return;
    setBusy('capture');
    try {
      const uri = await captureRef(previewRef as unknown as Parameters<typeof captureRef>[0], { format: format === 'png' ? 'png' : 'jpg', quality: 0.92 });
      const data = await (await fetch(uri)).arrayBuffer();
      const mime = format === 'png' ? 'image/png' : 'image/jpeg';
      const uploaded = await api.memories.media.upload(data, mime, { kind: 'export', originalName: `${title || 'keepsake'}.${format === 'png' ? 'png' : 'jpg'}` });
      const job = await api.memories.completeExport(renderJob, { mediaId: uploaded.media.id });
      await invalidate(); await keepsakes.refetch();
      if (job.resultMediaId) await downloadAndShareMedia(job.resultMediaId, mime, `${title || 'keepsake'}.${format === 'png' ? 'png' : 'jpg'}`).catch(() => undefined);
      setRenderJob(null); setOpen(false);
      toast({ message: 'Keepsake image exported.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };

  if (keepsakes.isLoading) return <Loading layout="cards" />;
  if (keepsakes.isError || !keepsakes.data) return <ErrorState message={errorText(keepsakes.error)} onRetry={() => void keepsakes.refetch()} />;
  const previewLines = lines.split('\n').map((l) => l.trim()).filter(Boolean);

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="DIGITAL KEEPSAKES" title="Little things worth printing." body="Turn your memories into anniversary cards, postcards, collages, milestone cards and timeline posters. Choose every word and image yourself.">
        <Button size="sm" icon="add-circle-outline" label="Create a keepsake" onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
      </MemoriesHero>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Your keepsakes</Text>
        {keepsakes.data.items.length === 0 ? <Text variant="small" color={c.inkMuted}>No keepsakes yet. Create an anniversary card or a postcard for someone you love.</Text> : keepsakes.data.items.map((k) => (
          <Surface key={k.id} tone="surface" style={{ borderColor: c.line }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Stack gap={2} style={{ flex: 1 }}><Text variant="caption" color={c.gold}>{k.kind.replaceAll('_', ' ').toUpperCase()}</Text><Text variant="cardTitle" color={c.ink}>{k.title}</Text><Text variant="caption" color={c.inkMuted}>{new Date(k.createdAt).toLocaleDateString()}{k.resultMediaId ? ' · ready' : ' · pending'}</Text></Stack>
              <Row gap={2}>
                {k.resultMediaId ? <IconButton icon="download-outline" label={`Download ${k.title}`} size={36} onPress={async () => { const ok = await downloadAndShareMedia(k.resultMediaId!, 'application/pdf', `${k.title}.pdf`).catch(() => false); if (!ok) toast({ message: 'Could not prepare this download right now.', tone: 'error' }); }} /> : null}
                <IconButton icon="trash-outline" label={`Delete keepsake ${k.title}`} size={36} onPress={async () => { try { await api.memories.deleteKeepsake(k.id); await invalidate(); await keepsakes.refetch(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} />
              </Row>
            </Row>
          </Surface>
        ))}
      </Stack>
      <Sheet visible={open} title="Create a keepsake" subtitle="PDF exports are ready immediately. PNG/JPEG cards are rendered on your device." onClose={() => { if (!renderJob) setOpen(false); }} footer={renderJob ? <Button label={busy === 'capture' ? 'Rendering…' : 'Capture card & finish export'} loading={busy === 'capture'} onPress={() => void captureCard()} /> : <Button label="Create keepsake" loading={busy === 'create'} onPress={() => void create()} />}>
        <Stack gap={space.md}>
          <Row wrap gap={space.xs}>{KEEPSAKE_KINDS.map((k) => <Chip key={k} label={k.replaceAll('_', ' ')} selected={kind === k} onPress={() => setKind(k)} />)}</Row>
          <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Five Years of Us" maxLength={140} />
          <TextField label="Lines of text (one per line)" value={lines} onChangeText={setLines} multiline maxLength={2000} placeholder={'Aisha & Bilal\nFive years of ordinary magic'} />
          <Stack gap={space.xs}><Text variant="small" weight="semibold" color={c.ink}>Format</Text><Segmented value={format} onChange={setFormat} options={[{ value: 'pdf', label: 'PDF' }, { value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }]} /></Stack>
          <Surface tone="surface" style={{ padding: space.sm, borderColor: c.line }}>
            <View ref={previewRef} collapsable={false} style={[styles.keepsakePreview, { backgroundColor: c.light ? '#FAF3EA' : '#2A2220' }]}>
              <MemoryMotif motif="anniversary" width={48} height={48} palette={['#FAF3EA', '#D9B4A0', '#C4A16D', '#4C3B32']} />
              <Text variant="display" color={c.light ? '#4C3B32' : '#FBF3EA'} center style={{ fontSize: 26, lineHeight: 31 }}>{title || 'Your keepsake'}</Text>
              {(previewLines.length ? previewLines : ['A line of text will appear here']).map((l, i) => <Text key={i} color={c.light ? '#7A6258' : '#D9CEC1'} center>{l}</Text>)}
              <Text variant="caption" color={c.light ? '#9B7A44' : '#C4A16D'} center>NOOR Together · Our Memories</Text>
            </View>
          </Surface>
          {renderJob ? <Text variant="caption" color={c.rose}>The card above is ready. Press “Capture card & finish export” to create a PNG/JPEG artifact and complete the job. Nothing is published publicly.</Text> : null}
        </Stack>
      </Sheet>
      <PrivacyNote>Keepsakes are private to your couple space until you explicitly choose to share or download them. Nothing is published publicly by default.</PrivacyNote>
    </Stack>
  );
}

export function MemoryExportsScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const exportsQuery = useMemoryQuery(['exports'], () => api.memories.exports());
  const [busy, setBusy] = useState<string | null>(null);
  if (exportsQuery.isLoading) return <Loading layout="list" />;
  if (exportsQuery.isError || !exportsQuery.data) return <ErrorState message={errorText(exportsQuery.error)} onRetry={() => void exportsQuery.refetch()} />;
  const mimeFor = (format: string) => format === 'pdf' ? 'application/pdf' : format === 'json' ? 'application/json' : format === 'png' ? 'image/png' : format === 'jpeg' ? 'image/jpeg' : 'video/mp4';
  const cancel = async (id: string) => { setBusy(id); try { await api.memories.cancelExport(id); await exportsQuery.refetch(); toast({ message: 'Export cancelled.', tone: 'success' }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } setBusy(null); };
  const retry = async (id: string) => { setBusy(id); try { await api.memories.retryExport(id); await exportsQuery.refetch(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } setBusy(null); };
  return (
    <Stack gap={space.md}>
      <MemoriesHero eyebrow="EXPORTS" title="Keepsakes in progress." body="Track every scrapbook, album, travel book, wedding book, film and keepsake export. Completed files can be downloaded privately." />
      {exportsQuery.data.items.length === 0 ? <Surface tone="surface" style={{ alignItems: 'center', gap: space.xs, padding: space.xl }}><Icon name="download-outline" size={28} color={c.gold} /><Text variant="small" color={c.inkMuted}>No exports yet. Export a scrapbook, album, travel journal or keepsake to see it here.</Text></Surface> : exportsQuery.data.items.map((job) => (
        <Surface key={job.id} tone="surface" style={{ borderColor: c.line, gap: space.xs }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={c.gold}>{job.kind.replaceAll('_', ' ').toUpperCase()} · {job.format.toUpperCase()}</Text>
              <Text variant="small" color={c.ink}>{job.status === 'completed' ? 'Completed' : job.status === 'processing' ? `Processing · ${job.progress}%` : job.status === 'cancelled' ? 'Cancelled' : job.status === 'failed' ? 'Failed' : 'Queued'}</Text>
              <Text variant="caption" color={c.inkMuted}>{new Date(job.createdAt).toLocaleString()}{job.error ? ` · ${job.error.replaceAll('_', ' ')}` : ''}</Text>
            </Stack>
            {job.resultMediaId ? <IconButton icon="download-outline" label="Download or share export" variant="tonal" size={40} onPress={async () => { const ok = await downloadAndShareMedia(job.resultMediaId!, mimeFor(job.format), `noor-export.${job.format}`).catch(() => false); if (!ok) toast({ message: 'Could not prepare this download right now.', tone: 'error' }); }} /> : null}
          </Row>
          {job.resultPayload?.requiresDeviceRender ? <Text variant="caption" color={c.rose}>This export needs a device-rendered artifact (for example a PNG keepsake or MP4 film). Preview/timeline data is ready in the result manifest.</Text> : null}
          {['queued', 'processing'].includes(job.status) ? <Row gap={space.xs}><Button size="sm" variant="outline" icon="refresh-outline" label="Retry" loading={busy === job.id} onPress={() => void retry(job.id)} /><Button size="sm" variant="outline" icon="close-circle-outline" label="Cancel" onPress={() => void cancel(job.id)} /></Row> : job.status === 'failed' ? <Row><Button size="sm" variant="outline" label="Retry export" loading={busy === job.id} onPress={() => void retry(job.id)} /></Row> : null}
        </Surface>
      ))}
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Virtual home frames */

const FRAME_KEYS = ['frame-champagne', 'frame-ivory', 'frame-gold-leaf', 'frame-film', 'frame-lace', 'frame-minimal', 'frame-vintage', 'frame-arch', 'frame-linen', 'frame-postcard'];

export function MemoryFramesScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const wall = useMemoryQuery(['wall'], () => api.memories.frames().wall());
  const memories = useMemoryQuery(['list', 'frames'], () => api.memories.list({ limit: 60 }));
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState('frame-champagne');
  const [placement, setPlacement] = useState<'wall' | 'desk' | 'shelf' | 'chest' | 'postcard_board' | 'digital_frame'>('wall');
  const [roomKey, setRoomKey] = useState('living');
  const [memoryId, setMemoryId] = useState<string | null>(null);
  const [slideshow, setSlideshow] = useState(false);
  const [interval, setIntervalSec] = useState(8);
  const [caption, setCaption] = useState('');
  const [x, setX] = useState(0.5); const [y, setY] = useState(0.4);
  const [busy, setBusy] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  if (wall.isLoading) return <Loading layout="cards" />;
  if (wall.isError || !wall.data) return <ErrorState message={errorText(wall.error)} onRetry={() => void wall.refetch()} />;
  const sharedMemories = (memories.data?.items ?? []).filter((m) => m.visibility === 'shared' && m.status === 'active');
  const frames = wall.data.frames;

  const startCreate = () => { setEditId(null); setFrameKey('frame-champagne'); setPlacement('wall'); setRoomKey('living'); setMemoryId(sharedMemories[0]?.id ?? null); setSlideshow(false); setIntervalSec(8); setCaption(''); setX(0.5); setY(0.4); setOpen(true); };
  const startEdit = (id: string) => {
    const f = frames.find((x) => x.id === id); if (!f) return;
    setEditId(f.id); setFrameKey(f.frameKey); setPlacement(f.placement); setRoomKey(f.roomKey); setMemoryId(f.memoryId); setSlideshow(f.slideshowEnabled); setIntervalSec(f.slideshowIntervalSeconds); setCaption(f.caption ?? ''); setX(f.x); setY(f.y); setOpen(true);
  };
  const save = async () => {
    if (!memoryId) { toast({ message: 'Choose an explicitly shared memory to display.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const payload = { frameKey, styleKey: frameKey.replace('frame-', ''), placement, roomKey, x, y, scale: 1, rotation: 0, memoryId, slideshowEnabled: slideshow, slideshowIntervalSeconds: interval, cropX: 0, cropY: 0, cropScale: 1, caption: caption.trim() || null };
      if (editId) await api.memories.frames().update(editId, payload);
      else await api.memories.frames().create(payload);
      await invalidate(); await wall.refetch(); setOpen(false);
      toast({ message: editId ? 'Frame updated.' : 'Memory placed in your virtual home.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const remove = async () => {
    if (!deleteId) return;
    try { await api.memories.frames().remove(deleteId); await invalidate(); await wall.refetch(); setDeleteId(null); toast({ message: 'Frame removed. The memory is kept.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const nudge = async (frame: { id: string; x: number; y: number }, dx: number, dy: number) => {
    try { await api.memories.frames().update(frame.id, { x: clamp01(frame.x + dx), y: clamp01(frame.y + dy) }); await invalidate(); await wall.refetch(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="VIRTUAL HOME · MEMORY WALL" title="A home that remembers." body="Place photo frames, wedding portraits, scrapbooks and postcards in your virtual home. Only memories you have explicitly shared can be displayed.">
        <Button size="sm" icon="add-circle-outline" label="Place a memory frame" onPress={startCreate} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
      </MemoriesHero>
      <PrivacyNote icon="home-outline">Private memories never appear on wall frames automatically. If you later revoke sharing, the frame is cleared immediately and the image is no longer accessible. Frames load optimized thumbnails through authorized requests.</PrivacyNote>
      <View style={[styles.wallStage, { backgroundColor: c.paperAlt, borderColor: c.line }]}>
        <MemoryPattern patternKey="linen" palette={[c.paperAlt, c.gold, c.rose]} width={340} height={220} opacity={0.35} />
        {frames.filter((f) => f.placement === 'wall' || f.placement === 'digital_frame').map((f) => (
          <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={f.memoryId ? 'Open memory on frame' : 'Empty frame'} onPress={() => f.memoryId ? router.push({ pathname: '/memories/memory', params: { id: f.memoryId } }) : startEdit(f.id)}
            style={[styles.stageFrame, { left: `${Math.round(f.x * 70 + 12)}%`, top: `${Math.round(f.y * 55 + 10)}%`, borderColor: frameColor(f.frameKey), borderWidth: frameWidth(f.frameKey) }]}>
            {f.mediaId ? <MemoryImage mediaId={f.mediaId} variant="thumbnail" style={styles.stageFrameImage} label={f.caption ?? 'Virtual home frame'} /> : <View style={[styles.stageFrameImage, { backgroundColor: c.paper, alignItems: 'center', justifyContent: 'center' }]}><Icon name="image-outline" size={18} color={c.gold} /></View>}
          </Pressable>
        ))}
        {frames.length === 0 ? <View style={styles.stageEmpty}><Icon name="home-outline" size={30} color={c.gold} /><Text variant="small" color={c.inkMuted}>Your walls are waiting for a shared photograph.</Text></View> : null}
      </View>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Displayed frames ({frames.length})</Text>
        {frames.map((f) => (
          <Surface key={f.id} tone="surface" style={{ borderColor: c.line }}>
            <Row gap={space.sm}>
              {f.mediaId ? <MemoryImage mediaId={f.mediaId} variant="thumbnail" style={styles.frameThumb} rounded label={f.caption ?? 'Frame image'} /> : <View style={[styles.frameThumb, { backgroundColor: c.paperAlt, alignItems: 'center', justifyContent: 'center' }]}><Icon name="image-outline" size={22} color={c.gold} /></View>}
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="cardTitle" color={c.ink}>{f.caption || 'Memory frame'}</Text>
                <Text variant="caption" color={c.inkMuted}>{f.placement.replace('_', ' ')} · {f.roomKey} · {f.slideshowEnabled ? `slideshow ${f.slideshowIntervalSeconds}s` : 'still'}</Text>
              </Stack>
            </Row>
            <Row gap={2} wrap style={{ marginTop: space.xs }}>
              <Button size="sm" variant="outline" icon="create-outline" label="Edit" onPress={() => startEdit(f.id)} />
              <IconButton icon="arrow-back-outline" label="Move frame left" size={34} onPress={() => void nudge(f, -0.05, 0)} />
              <IconButton icon="arrow-forward-outline" label="Move frame right" size={34} onPress={() => void nudge(f, 0.05, 0)} />
              <IconButton icon="arrow-up-outline" label="Move frame up" size={34} onPress={() => void nudge(f, 0, -0.05)} />
              <IconButton icon="arrow-down-outline" label="Move frame down" size={34} onPress={() => void nudge(f, 0, 0.05)} />
              {f.memoryId ? <Button size="sm" variant="outline" label="Open memory" onPress={() => router.push({ pathname: '/memories/memory', params: { id: f.memoryId! } })} /> : null}
              <Button size="sm" variant="outline" icon="trash-outline" label="Remove" onPress={() => setDeleteId(f.id)} />
            </Row>
          </Surface>
        ))}
        {frames.length === 0 ? <Text variant="small" color={c.inkMuted}>No frames placed yet. Choose an explicitly shared memory and a frame style to begin.</Text> : null}
      </Stack>
      <Sheet visible={open} title={editId ? 'Edit memory frame' : 'Place a memory frame'} subtitle="Only explicitly shared memories are available." onClose={() => setOpen(false)} footer={<Button label={editId ? 'Save frame' : 'Place in home'} loading={busy} onPress={() => void save()} />}>
        <Stack gap={space.md}>
          <Stack gap={space.xs}>{sharedMemories.map((m) => <Button key={m.id} size="sm" variant={memoryId === m.id ? 'primary' : 'outline'} label={`${m.title} · ${shortDay(m.happenedOn)}`} onPress={() => { setMemoryId(m.id); if (!caption) setCaption(m.title); }} />)}{sharedMemories.length === 0 ? <Text variant="small" color={c.inkMuted}>No shared memories yet. Share a memory first.</Text> : null}</Stack>
          <Stack gap={space.xs}><Text variant="small" weight="semibold" color={c.ink}>Frame style</Text><Row wrap gap={space.xs}>{FRAME_KEYS.map((k) => <Chip key={k} label={k.replace('frame-', '').replace('-', ' ')} selected={frameKey === k} onPress={() => setFrameKey(k)} />)}</Row></Stack>
          <Stack gap={space.xs}><Text variant="small" weight="semibold" color={c.ink}>Placement</Text><Row wrap gap={space.xs}>{(['wall', 'desk', 'shelf', 'chest', 'postcard_board', 'digital_frame'] as const).map((p) => <Chip key={p} label={p.replace('_', ' ')} selected={placement === p} onPress={() => setPlacement(p)} />)}</Row></Stack>
          <Select label="Room" value={roomKey} options={[{ value: 'living', label: 'Living room' }, { value: 'bedroom', label: 'Bedroom' }, { value: 'study', label: 'Study' }, { value: 'garden', label: 'Garden room' }]} onChange={setRoomKey} />
          <TextField label="Caption on the frame (optional)" value={caption} onChangeText={setCaption} maxLength={160} />
          <Toggle label="Slideshow display" hint="For future multiple-photo frames; only shared memories are used." value={slideshow} onChange={setSlideshow} />
          {slideshow ? <Row gap={space.xs} align="center"><Text variant="small" color={c.ink}>Every {interval}s</Text><Button size="sm" variant="outline" label="−" onPress={() => setIntervalSec((s) => Math.max(3, s - 1))} /><Button size="sm" variant="outline" label="+" onPress={() => setIntervalSec((s) => Math.min(120, s + 1))} /></Row> : null}
          <Row gap={space.xs} align="center"><Text variant="small" color={c.ink}>Position on wall {Math.round(x * 100)}%, {Math.round(y * 100)}%</Text><IconButton icon="arrow-back-outline" label="Move left" size={32} onPress={() => setX((v) => clamp01(v - 0.05))} /><IconButton icon="arrow-forward-outline" label="Move right" size={32} onPress={() => setX((v) => clamp01(v + 0.05))} /><IconButton icon="arrow-up-outline" label="Move up" size={32} onPress={() => setY((v) => clamp01(v - 0.05))} /><IconButton icon="arrow-down-outline" label="Move down" size={32} onPress={() => setY((v) => clamp01(v + 0.05))} /></Row>
        </Stack>
      </Sheet>
      <Dialog visible={Boolean(deleteId)} title="Remove this frame from the home?" body="The memory and its media stay safe. You can place a new frame anytime." confirmLabel="Remove frame" destructive onConfirm={() => void remove()} onClose={() => setDeleteId(null)} />
    </Stack>
  );
}

function clamp01(v: number) { return Math.min(0.9, Math.max(0.02, v)); }
function frameColor(key: string) { return key.includes('gold') ? '#C4A16D' : key.includes('film') ? '#2B2622' : key.includes('rose') || key.includes('arch') ? '#B77D79' : key.includes('ivory') || key.includes('lace') ? '#FFFFFF' : '#E9D8C7'; }
function frameWidth(key: string) { return key.includes('gold') || key.includes('film') ? 6 : 4; }

/* ------------------------------------------------------------------------------------------------------------ Memory garden */

const PLANTS: Array<{ key: string; name: string; motif: string }> = [
  { key: 'rose', name: 'Wedding rose', motif: 'rose' }, { key: 'jasmine', name: 'Anniversary jasmine', motif: 'jasmine' }, { key: 'olive', name: 'Olive tree', motif: 'olive' },
  { key: 'tulip', name: 'Tulip', motif: 'tulip' }, { key: 'lavender', name: 'Lavender', motif: 'lavender' }, { key: 'daisy', name: 'Daisy', motif: 'daisy' },
  { key: 'sunflower', name: 'Sunflower', motif: 'sunflower' }, { key: 'peony', name: 'Peony', motif: 'peony' }, { key: 'lantern-flower', name: 'Lantern garden flower', motif: 'lantern' },
];

export function MemoryGardenScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const garden = useMemoryQuery(['garden'], () => api.memories.garden().list());
  const memories = useMemoryQuery(['list', 'garden'], () => api.memories.list({ limit: 60 }));
  const [open, setOpen] = useState(false);
  const [plantKey, setPlantKey] = useState('rose');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [plantedOn, setPlantedOn] = useState<string | null>(todayIso());
  const [memoryId, setMemoryId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  if (garden.isLoading) return <Loading layout="grid" />;
  if (garden.isError || !garden.data) return <ErrorState message={errorText(garden.error)} onRetry={() => void garden.refetch()} />;
  const sharedMemories = (memories.data?.items ?? []).filter((m) => m.visibility === 'shared' && m.status === 'active');
  const create = async () => {
    if (!name.trim()) { toast({ message: 'Give this plant a name.', tone: 'error' }); return; }
    setBusy(true);
    try {
      await api.memories.garden().create({ plantKey, flowerKey: plantKey, name: name.trim(), note: note.trim() || null, plantedOn: plantedOn ?? todayIso(), memoryId });
      await invalidate(); await garden.refetch(); setOpen(false); setName(''); setNote(''); setMemoryId(null);
      toast({ message: 'Commemorative plant added to your memory garden.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const remove = async () => {
    if (!deleteId) return;
    try { await api.memories.garden().remove(deleteId); await invalidate(); await garden.refetch(); setDeleteId(null); toast({ message: 'Plant removed. The linked memory is kept.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="MEMORY GARDEN" title="A quiet garden of keepsakes." body="Plant a rose for your wedding, jasmine for an anniversary, or an olive tree for a first home. Each plant is a symbolic marker connected to a memory you deliberately choose.">
        <Button size="sm" icon="add-circle-outline" label="Plant a memory" onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
      </MemoriesHero>
      <PrivacyNote icon="flower-outline">{garden.data.notice} Private memories linked to plants are only shown to their author and are never exposed through shared garden objects.</PrivacyNote>
      <View style={[styles.gardenStage, { backgroundColor: c.paperAlt, borderColor: c.line }]}>
        {garden.data.items.length === 0 ? <View style={styles.gardenEmpty}><Icon name="flower-outline" size={30} color={c.gold} /><Text variant="small" color={c.inkMuted}>Your garden is quiet. Plant a keepsake for a day you want to remember.</Text></View> : (
          <Row wrap gap={space.sm} style={{ justifyContent: 'center', padding: space.sm }}>
            {garden.data.items.map((p, i) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}, planted ${dayLabel(p.plantedOn)}`} onPress={() => p.memoryId ? router.push({ pathname: '/memories/memory', params: { id: p.memoryId } }) : undefined} style={[styles.plantCard, { backgroundColor: c.paper, borderColor: c.line }]}>
                {p.coverMediaId ? <MemoryImage mediaId={p.coverMediaId} variant="thumbnail" style={styles.plantMemory} rounded label={p.name} /> : null}
                <MemoryMotif motif={PLANTS.find((x) => x.key === p.flowerKey)?.motif ?? p.plantKey} width={78} height={78} palette={[c.paperAlt, c.rose, c.gold, c.ink]} label={p.name} />
                <Text variant="small" weight="semibold" color={c.ink} center numberOfLines={2}>{p.name}</Text>
                <Text variant="caption" color={c.inkMuted} center>{shortDay(p.plantedOn)}</Text>
                {p.note ? <Text variant="caption" color={c.inkMuted} center numberOfLines={2}>{p.note}</Text> : null}
                {i === garden.data!.items.length - 1 ? <Button size="sm" variant="tertiary" label="Remove" onPress={() => setDeleteId(p.id)} /> : <Button size="sm" variant="tertiary" label="Remove" onPress={() => setDeleteId(p.id)} />}
              </Pressable>
            ))}
          </Row>
        )}
      </View>
      <Sheet visible={open} title="Plant a keepsake" subtitle="A symbolic marker — never a score or a measure of your relationship." onClose={() => setOpen(false)} footer={<Button label="Plant in memory garden" loading={busy} onPress={() => void create()} />}>
        <Stack gap={space.md}>
          <Stack gap={space.xs}><Text variant="small" weight="semibold" color={c.ink}>Plant</Text><Row wrap gap={space.xs}>{PLANTS.map((p) => <Chip key={p.key} label={p.name} selected={plantKey === p.key} onPress={() => setPlantKey(p.key)} />)}</Row></Stack>
          <TextField label="Plant name" value={name} onChangeText={setName} placeholder="Our wedding rose" maxLength={100} />
          <DateField label="Planted on" value={plantedOn} onChange={setPlantedOn} />
          <TextField label="A note (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="What does this plant keep for you?" />
          <Stack gap={space.xs}><Text variant="small" weight="semibold" color={c.ink}>Link an explicitly shared memory (optional)</Text>
            <Row wrap gap={space.xs}>{sharedMemories.map((m) => <Chip key={m.id} label={m.title} selected={memoryId === m.id} onPress={() => setMemoryId(memoryId === m.id ? null : m.id)} />)}</Row>
            {sharedMemories.length === 0 ? <Text variant="small" color={c.inkMuted}>No shared memories yet. You can still plant a symbolic keepsake with a note.</Text> : null}
          </Stack>
        </Stack>
      </Sheet>
      <Dialog visible={Boolean(deleteId)} title="Remove this plant?" body="The commemorative marker is removed. The linked memory stays in your memories." confirmLabel="Remove plant" destructive onConfirm={() => void remove()} onClose={() => setDeleteId(null)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  capsuleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  capsuleCard: { width: '48%', borderRadius: radius.xl, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center' },
  capsuleItemImage: { width: '100%', height: 200 },
  capsuleItemVideo: { width: '100%', height: 200 },
  sealedBox: { alignItems: 'center', gap: space.xs, padding: space.xl, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.xl },
  countdownCard: { alignItems: 'center', gap: space.sm, padding: space.xl, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.xl },
  presentation: { flex: 1, marginHorizontal: -space.gutter },
  presentationImage: { width: '100%', height: 300 },
  filmPoster: { width: 60, height: 60, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  filmStage: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden', minHeight: 250 },
  filmStageImage: { width: '100%', height: 220 },
  filmThumb: { width: 54, height: 54, borderRadius: radius.md },
  pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  recapRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.md, padding: space.sm },
  keepsakePreview: { borderRadius: radius.lg, padding: space.lg, alignItems: 'center', gap: 6, minHeight: 200, justifyContent: 'center' },
  wallStage: { height: 230, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden', position: 'relative' },
  stageFrame: { position: 'absolute', width: 86, height: 68, borderRadius: 4, overflow: 'hidden', backgroundColor: '#FFF' },
  stageFrameImage: { width: '100%', height: '100%' },
  stageEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs },
  frameThumb: { width: 58, height: 58, borderRadius: radius.md },
  gardenStage: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, minHeight: 170, justifyContent: 'center' },
  gardenEmpty: { alignItems: 'center', justifyContent: 'center', gap: space.xs, padding: space.xl },
  plantCard: { width: 140, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.xs, alignItems: 'center', gap: 4 },
  plantMemory: { width: 64, height: 64, borderRadius: radius.md },
});
