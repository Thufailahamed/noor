/** Shared photo/video/voice albums: creation from templates, contributions, covers, ordering and export. */
import { radius, space } from '@noor-together/design-tokens';
import type { AlbumDetailDto, AlbumDto, AlbumMediaItemDto } from '@noor-together/types';
import {
  Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, Row, Sheet, Stack, Surface, Text, TextField, Toggle, useToast,
} from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import {
  dayLabel, downloadAndShareMedia, MemoriesHero, MemoryImage, M, pickAndUploadImage, pickAndUploadVideo, PrivacyNote, useInvalidateMemories,
  useMePair, useMemorialColors, useMemoryQuery,
} from './shared';

export function MemoriesAlbumsScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const { partner } = useMePair();
  const albums = useMemoryQuery(['albums', 'list'], () => api.memories.albums().list());
  const templates = useMemoryQuery(['albumTemplates'], api.memories.albumTemplates);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<'private' | 'shared'>('shared');
  const [busy, setBusy] = useState(false);

  const pickTemplate = (key: string) => {
    setTemplateKey(key);
    const tpl = templates.data?.items.find((t) => t.key === key);
    if (tpl && !name.trim()) setName(tpl.name);
  };
  const create = async () => {
    if (!name.trim()) { toast({ message: 'Give your album a name.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const chosen = templates.data?.items.find((t) => t.key === templateKey);
      const album = await api.memories.albums().create({ name: name.trim(), description: description.trim() || null, templateKey, category: chosen?.category ?? null, visibility });
      await invalidate();
      setCreateOpen(false); setName(''); setDescription(''); setTemplateKey(null);
      toast({ message: visibility === 'shared' ? 'Shared album created.' : 'Private album created.', tone: 'success' });
      router.push({ pathname: '/memories/album', params: { id: album.id } });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };

  if (albums.isLoading) return <Loading layout="cards" />;
  if (albums.isError || !albums.data) return <ErrorState message={errorText(albums.error)} onRetry={() => void albums.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="SHARED ALBUMS" title="Collections of us." body="Weddings, Ramadan evenings, quiet Sundays and journeys — organized the way you remember them. Both of you can contribute.">
        <Button size="sm" icon="add-circle-outline" label="New album" onPress={() => setCreateOpen(true)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
      </MemoriesHero>
      <PrivacyNote>Shared albums can be contributed to by both spouses. Removing a photo from an album never deletes the original file; only the person who uploaded it can delete it.</PrivacyNote>
      {albums.data.items.length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}>
          <Icon name="albums-outline" size={32} color={c.gold} />
          <Text variant="editorial" color={c.ink}>No albums yet</Text>
          <Text variant="small" color={c.inkMuted} center>Start with “Our Wedding” or “Everyday Together”. You can rename and reorganize anything.</Text>
          <Button size="sm" label="Create an album" onPress={() => setCreateOpen(true)} />
        </Surface>
      ) : (
        <View style={styles.grid}>
          {albums.data.items.map((album) => (
            <Pressable key={album.id} accessibilityRole="button" accessibilityLabel={`Open album ${album.name}`} onPress={() => router.push({ pathname: '/memories/album', params: { id: album.id } })} style={[styles.albumCard, { backgroundColor: c.paper, borderColor: c.line }]}>
              <View style={styles.albumCover}>
                {album.coverMediaId ? <MemoryImage mediaId={album.coverMediaId} variant="thumbnail" style={StyleSheet.absoluteFill as never} label={album.name} /> : (
                  <View style={[styles.albumPlaceholder, { backgroundColor: c.paperAlt }]}><Icon name="images-outline" size={28} color={c.rose} /></View>
                )}
                {album.visibility === 'private' ? <View style={styles.lockBadge}><Icon name="lock-closed-outline" size={12} color="#FFF" /></View> : null}
              </View>
              <Stack gap={2} style={{ padding: space.sm }}>
                <Text variant="cardTitle" color={c.ink} numberOfLines={1}>{album.name}</Text>
                <Text variant="caption" color={c.inkMuted}>{album.mediaCount} item{album.mediaCount === 1 ? '' : 's'} · {album.mine ? 'Yours' : 'Spouse’s album'}{album.visibility === 'private' ? ' · Only you' : ' · Shared'}</Text>
              </Stack>
            </Pressable>
          ))}
        </View>
      )}
      <Sheet visible={createOpen} title="New album" subtitle="Choose a starting point. Everything can be changed later." onClose={() => setCreateOpen(false)}
        footer={<Button label="Create album" loading={busy} onPress={() => void create()} />}>
        <Stack gap={space.md}>
          <TextField label="Album name" value={name} onChangeText={setName} placeholder="Our Wedding" maxLength={100} />
          <TextField label="Description (optional)" value={description} onChangeText={setDescription} placeholder="What belongs in this collection?" multiline maxLength={1000} />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Suggested templates</Text>
            <Row wrap gap={space.xs}>
              {(templates.data?.items ?? []).map((t) => <Chip key={t.key} label={t.name} selected={templateKey === t.key} onPress={() => pickTemplate(t.key)} />)}
            </Row>
            {templateKey ? <Text variant="caption" color={c.inkMuted}>{templates.data?.items.find((t) => t.key === templateKey)?.description}</Text> : null}
          </Stack>
          <Toggle label="Share with spouse" hint={partner ? 'Both spouses can contribute to shared albums.' : 'You can share after pairing.'} value={visibility === 'shared'} onChange={(v) => setVisibility(v ? 'shared' : 'private')} />
        </Stack>
      </Sheet>
    </Stack>
  );
}

export function AlbumDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const album = useMemoryQuery(['album', id ?? ''], () => api.memories.albums().get(id!), { enabled: Boolean(id) });
  const [busy, setBusy] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [frameStyle, setFrameStyle] = useState('champagne');
  const [cropScale, setCropScale] = useState(1);
  const recent = useMemoryQuery(['list', 'album-add'], () => api.memories.list({ limit: 40, kind: 'photo' }));

  if (!id) return <ErrorState message="No album selected." onRetry={() => router.replace('/memories/albums')} />;
  if (album.isLoading) return <Loading layout="cards" />;
  if (album.isError || !album.data) return <ErrorState message={errorText(album.error)} onRetry={() => void album.refetch()} />;
  const a: AlbumDetailDto = album.data;

  const refresh = async () => { await invalidate(); await album.refetch(); };
  const addUploaded = async (kind: 'photo' | 'video') => {
    setBusy(kind);
    try {
      const uploaded = kind === 'photo' ? await pickAndUploadImage() : await pickAndUploadVideo();
      if (uploaded) {
        await api.memories.albums().addMedia(a.id, { mediaId: uploaded.id });
        await refresh();
        toast({ message: 'Added to the album.', tone: 'success' });
      }
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const addMemory = async (memoryId: string) => {
    setBusy(memoryId);
    try { await api.memories.albums().addMedia(a.id, { memoryId }); await refresh(); setAddOpen(false); toast({ message: 'Memory added to the album.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const removeItem = async (item: AlbumMediaItemDto) => {
    setBusy(item.id);
    try { await api.memories.albums().removeItem(a.id, item.id); await refresh(); toast({ message: 'Removed from album. The original media is kept.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const setCover = async (item: AlbumMediaItemDto) => {
    setBusy(`cover-${item.id}`);
    try {
      await api.memories.albums().cover(a.id, { mediaId: item.mediaId, cropScale, frameStyle });
      await refresh(); setCoverOpen(false); toast({ message: 'Cover updated.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const saveMeta = async (patch: { name?: string; description?: string | null; visibility?: 'private' | 'shared' }) => {
    setBusy('meta');
    try { await api.memories.albums().update(a.id, patch); await refresh(); setEditOpen(false); toast({ message: 'Album updated.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const reorder = async (index: number, direction: -1 | 1) => {
    const ids = a.items.map((i) => i.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setBusy('reorder');
    try { await api.memories.albums().reorder(a.id, ids); await refresh(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const exportAlbum = async () => {
    setBusy('export');
    try {
      const job = await api.memories.albums().export(a.id);
      if (job.resultMediaId) {
        const ok = await downloadAndShareMedia(job.resultMediaId, 'application/pdf', `${a.name}.pdf`).catch(() => false);
        toast({ message: ok ? 'Album PDF ready to share or save.' : 'Album exported. Find it in Exports.', tone: 'success' });
      } else toast({ message: 'Album export started.', tone: 'success' });
      router.push('/memories/exports');
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };

  return (
    <Stack gap={space.lg}>
      <Stack gap={space.xs}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="label" color={c.gold}>{a.category ? a.category.toUpperCase() : 'ALBUM'} · {dayLabel(new Date(a.updatedAt).toISOString().slice(0, 10)).toUpperCase()}</Text>
          <View style={[styles.pill, { backgroundColor: a.visibility === 'shared' ? c.paperAlt : c.paper, borderColor: c.line }]}>
            <Icon name={a.visibility === 'shared' ? 'people-outline' : 'lock-closed-outline'} size={12} color={a.visibility === 'shared' ? c.rose : c.inkMuted} />
            <Text variant="caption" color={a.visibility === 'shared' ? c.rose : c.inkMuted}>{a.visibility === 'shared' ? 'Shared album' : 'Only you'}</Text>
          </View>
        </Row>
        <Text variant="display" color={c.ink}>{a.name}</Text>
        {a.description ? <Text color={c.inkMuted} style={{ lineHeight: 23 }}>{a.description}</Text> : null}
        <Text variant="caption" color={c.inkMuted}>{a.items.length} item{a.items.length === 1 ? '' : 's'} · {a.members.length} member{a.members.length === 1 ? '' : 's'}</Text>
      </Stack>

      <Row gap={space.xs} wrap>
        <Button size="sm" variant="secondary" icon="image-outline" label={busy === 'photo' ? 'Adding…' : 'Add photo'} loading={busy === 'photo'} disabled={Boolean(busy)} onPress={() => void addUploaded('photo')} />
        <Button size="sm" variant="secondary" icon="videocam-outline" label={busy === 'video' ? 'Adding…' : 'Add video'} loading={busy === 'video'} disabled={Boolean(busy)} onPress={() => void addUploaded('video')} />
        <Button size="sm" variant="secondary" icon="albums-outline" label="Add from memories" onPress={() => setAddOpen(true)} />
        <Button size="sm" variant="outline" icon="create-outline" label="Edit" onPress={() => { setEditName(a.name); setEditDescription(a.description ?? ''); setEditOpen(true); }} />
        {a.coverMediaId ? <Button size="sm" variant="outline" icon="color-wand-outline" label="Cover style" onPress={() => { setFrameStyle(a.coverSettings.frameStyle === 'none' ? 'champagne' : a.coverSettings.frameStyle); setCropScale(a.coverSettings.cropScale); setCoverOpen(true); }} /> : null}
        <Button size="sm" variant="outline" icon="download-outline" label="Export" loading={busy === 'export'} onPress={() => void exportAlbum()} />
        {a.canDelete ? <Button size="sm" variant="outline" icon="archive-outline" label={a.status === 'archived' ? 'Restore album' : 'Archive'} onPress={() => void (async () => { try { await api.memories.albums().archive(a.id, a.status !== 'archived'); await refresh(); toast({ message: a.status === 'archived' ? 'Album restored.' : 'Album archived.', tone: 'success' }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } })()} /> : null}
        {a.canDelete ? <Button size="sm" variant="danger" icon="trash-outline" label="Delete album" onPress={() => setDeleteOpen(true)} /> : null}
      </Row>

      {a.items.length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}>
          <Icon name="image-outline" size={32} color={c.gold} />
          <Text variant="editorial" color={c.ink}>This album is waiting</Text>
          <Text variant="small" color={c.inkMuted} center>Add a photograph or choose one of your memories. Nothing is invented to fill the space.</Text>
          <Button size="sm" label="Add a photo" onPress={() => void addUploaded('photo')} />
        </Surface>
      ) : (
        <View style={styles.grid}>
          {a.items.map((item, index) => (
            <View key={item.id} style={[styles.itemCard, { backgroundColor: c.paper, borderColor: c.line }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`View ${item.caption ?? 'album item'}`} onPress={() => item.memoryId ? router.push({ pathname: '/memories/memory', params: { id: item.memoryId } }) : undefined}>
                {item.asset.kind === 'audio' ? (
                  <View style={[styles.itemMedia, styles.voiceTile, { backgroundColor: c.paperAlt }]}><Icon name="mic-outline" size={28} color={c.rose} /></View>
                ) : (
                  <MemoryImage mediaId={item.mediaId} variant="thumbnail" style={styles.itemMedia} video={item.asset.kind === 'video'} label={item.caption ?? 'Album image'} />
                )}
              </Pressable>
              <Stack gap={4} style={{ padding: space.xs }}>
                {item.caption ? <Text variant="caption" color={c.ink} numberOfLines={2}>{item.caption}</Text> : <Text variant="caption" color={c.inkMuted}>{item.asset.kind === 'video' ? 'Video' : item.asset.kind === 'audio' ? 'Voice memory' : 'Photograph'}</Text>}
                <Row gap={2} wrap>
                  <IconButton icon={item.favorite ? 'heart' : 'heart-outline'} label={item.favorite ? 'Unfavorite' : 'Favorite'} size={34} onPress={async () => { try { await api.memories.albums().updateItem(a.id, item.id, { favorite: !item.favorite }); await refresh(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} />
                  <IconButton icon="image-outline" label="Set as cover" size={34} onPress={() => { setFrameStyle('champagne'); setCropScale(1); setCoverOpen(true); }} />
                  {index > 0 ? <IconButton icon="arrow-back-outline" label="Move earlier" size={34} onPress={() => void reorder(index, -1)} /> : null}
                  {index < a.items.length - 1 ? <IconButton icon="arrow-forward-outline" label="Move later" size={34} onPress={() => void reorder(index, 1)} /> : null}
                  {a.canEdit ? <IconButton icon="remove-circle-outline" label="Remove from album" size={34} onPress={() => void removeItem(item)} /> : null}
                </Row>
              </Stack>
            </View>
          ))}
        </View>
      )}
      <PrivacyNote>Removing an item removes only its album reference. Original photographs, videos and voice files stay safe and owned by whoever uploaded them.</PrivacyNote>

      <Sheet visible={editOpen} title="Edit album" onClose={() => setEditOpen(false)} footer={<Button label="Save changes" loading={busy === 'meta'} onPress={() => void saveMeta({ name: editName.trim() || a.name, description: editDescription.trim() || null })} />}>
        <Stack gap={space.md}>
          <TextField label="Album name" value={editName} onChangeText={setEditName} maxLength={100} />
          <TextField label="Description" value={editDescription} onChangeText={setEditDescription} multiline maxLength={1000} />
          {a.mine ? <Toggle label="Share with spouse" value={a.visibility === 'shared'} onChange={(v) => void saveMeta({ visibility: v ? 'shared' : 'private' })} /> : null}
        </Stack>
      </Sheet>
      <Sheet visible={addOpen} title="Add from your memories" subtitle="Choose a memory to bring its media into this album." onClose={() => setAddOpen(false)}>
        <Stack gap={space.sm}>
          {(recent.data?.items ?? []).filter((m) => m.media.length > 0).map((m) => (
            <Button key={m.id} variant="outline" icon="add-circle-outline" label={`${m.title} · ${dayLabel(m.happenedOn)}`} loading={busy === m.id} onPress={() => void addMemory(m.id)} />
          ))}
          {(recent.data?.items ?? []).filter((m) => m.media.length > 0).length === 0 ? <Text variant="small" color={c.inkMuted}>Create a memory with media first, then return here.</Text> : null}
        </Stack>
      </Sheet>
      <Sheet visible={coverOpen} title="Album cover" subtitle="Choose a frame style and crop scale for your cover photo." onClose={() => setCoverOpen(false)}>
        <Stack gap={space.md}>
          <Text variant="small" weight="semibold" color={c.ink}>Frame style</Text>
          <Row wrap gap={space.xs}>{['none', 'champagne', 'ivory', 'gold-leaf', 'film', 'botanical'].map((f) => <Chip key={f} label={f.replace('-', ' ')} selected={frameStyle === f} onPress={() => setFrameStyle(f)} />)}</Row>
          <Row gap={space.xs} align="center">
            <Text variant="small" color={c.ink}>Crop zoom {cropScale.toFixed(1)}×</Text>
            <Button size="sm" variant="outline" label="−" onPress={() => setCropScale((s) => Math.max(1, Number((s - 0.2).toFixed(1))))} />
            <Button size="sm" variant="outline" label="+" onPress={() => setCropScale((s) => Math.min(4, Number((s + 0.2).toFixed(1))))} />
          </Row>
          <Text variant="small" color={c.inkMuted}>Select a photo below to set it as the cover with these settings.</Text>
          <Row wrap gap={space.xs}>
            {a.items.filter((i) => i.asset.kind === 'image').map((item) => (
              <Pressable key={item.id} accessibilityRole="button" accessibilityLabel="Set this photo as cover" onPress={() => void setCover(item)} style={{ borderRadius: radius.md, overflow: 'hidden', borderWidth: 2, borderColor: c.line }}>
                <MemoryImage mediaId={item.mediaId} variant="thumbnail" style={{ width: 84, height: 84 }} label="Cover choice" />
              </Pressable>
            ))}
          </Row>
        </Stack>
      </Sheet>
      <Dialog visible={deleteOpen} title="Delete this album?" body="The album and its ordering will be removed for both spouses. The original photographs and recordings are not deleted." confirmLabel="Delete album" destructive loading={busy === 'meta'} onConfirm={() => void (async () => { setBusy('meta'); try { await api.memories.albums().remove(a.id); await invalidate(); setDeleteOpen(false); toast({ message: 'Album deleted. Media kept.', tone: 'success' }); router.replace('/memories/albums'); } catch (e) { toast({ message: errorText(e), tone: 'error' }); setBusy(null); } })()} onClose={() => setDeleteOpen(false)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  albumCard: { width: '48.7%', borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  albumCover: { height: 128, width: '100%' },
  albumPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  lockBadge: { position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(46,37,33,0.75)', alignItems: 'center', justifyContent: 'center' },
  itemCard: { width: '48.7%', borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  itemMedia: { width: '100%', height: 150 },
  voiceTile: { alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 8, paddingVertical: 4 },
});
