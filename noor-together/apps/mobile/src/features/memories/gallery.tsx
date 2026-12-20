/** Premium media gallery: editorial grid, selection, batch organization, favorites and full-screen viewer. */
import { radius, space } from '@noor-together/design-tokens';
import type { MemoryDto, MemoryMediaDto } from '@noor-together/types';
import {
  Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, Row, Sheet, Stack, Text, useToast,
} from '@noor-together/ui';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, FlatList, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorText } from '../../lib/api';
import {
  dayLabel, downloadAndShareMedia, MemoryImage, MemoryVideoPlayer, MemoryVoicePlayer, useInvalidateMemories, useMemorialColors, useMemoryQuery,
} from './shared';

type Filter = 'all' | 'photo' | 'video' | 'voice' | 'favorite';
interface GalleryItem { memory: MemoryDto; media: MemoryMediaDto }

export function GalleryScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const invalidate = useInvalidateMemories();
  const [filter, setFilter] = useState<Filter>('all');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [viewer, setViewer] = useState<number | null>(null);
  const [albumSheet, setAlbumSheet] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const width = Dimensions.get('window').width;

  const params = useMemo(() => {
    if (filter === 'favorite') return { favorite: '1' as const };
    if (filter === 'photo') return { kind: 'photo' as const };
    if (filter === 'video') return { kind: 'video' as const };
    if (filter === 'voice') return { kind: 'voice' as const };
    return {};
  }, [filter]);
  const list = useMemoryQuery(['gallery', filter], () => api.memories.list({ ...params, limit: 60 }));
  // Cursor pagination beyond the first page (server returns nextCursor; older items stay reachable).
  const [extraItems, setExtraItems] = useState<MemoryDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => { setExtraItems([]); setNextCursor(null); }, [filter]);
  useEffect(() => { setNextCursor(list.data?.nextCursor ?? null); }, [list.data]);
  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await api.memories.list({ ...params, limit: 60, cursor: nextCursor });
      setExtraItems((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...(next.items ?? []).filter((m) => !seen.has(m.id))];
      });
      setNextCursor(next.nextCursor ?? null);
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setLoadingMore(false);
  };
  const albums = useMemoryQuery(['albums', 'list'], () => api.memories.albums().list());

  const items: GalleryItem[] = useMemo(() => {
    const out: GalleryItem[] = [];
    for (const memory of [...(list.data?.items ?? []), ...extraItems]) {
      for (const media of memory.media) {
        if (filter === 'photo' && media.kind !== 'image') continue;
        if (filter === 'video' && media.kind !== 'video') continue;
        if (filter === 'voice' && media.kind !== 'audio') continue;
        if (filter === 'favorite' && !memory.isFavorite && !media.favorite) continue;
        out.push({ memory, media });
      }
    }
    return out;
  }, [list.data, extraItems, filter]);

  const toggleSelect = (mediaId: string) => setSelected((prev) => { const next = new Set(prev); if (next.has(mediaId)) next.delete(mediaId); else next.add(mediaId); return next; });
  const exitSelection = () => { setSelecting(false); setSelected(new Set()); };
  const openViewer = (index: number) => { if (selecting) toggleSelect(items[index]!.media.id); else setViewer(index); };

  const batchFavorite = async () => {
    setBusy(true);
    try {
      for (const item of items) if (selected.has(item.media.id) && !item.media.favorite) await api.memories.media.favorite(item.media.id);
      await invalidate();
      toast({ message: 'Added selected media to favorites.', tone: 'success' });
      exitSelection();
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const batchDownload = async () => {
    setBusy(true);
    try {
      const chosen = items.filter((i) => selected.has(i.media.id)).slice(0, 3);
      for (const item of chosen) await downloadAndShareMedia(item.media.id, item.media.mime, `${item.memory.title}`);
      toast({ message: chosen.length > 1 ? 'Prepared the first selected files for sharing.' : 'Prepared your file for sharing.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const batchDelete = async () => {
    setBusy(true);
    let removed = 0;
    try {
      for (const item of items) {
        if (!selected.has(item.media.id)) continue;
        if (item.memory.mine) { try { await api.memories.media.remove(item.media.id); removed++; } catch { /* other spouse's originals cannot be deleted */ } }
      }
      await invalidate();
      setDeleteOpen(false);
      exitSelection();
      toast({ message: removed ? `${removed} file${removed === 1 ? '' : 's'} moved to Recently Deleted. You can restore them from Storage.` : 'Only the spouse who uploaded a file can delete its original.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const addToAlbum = async (albumId: string) => {
    setBusy(true);
    try {
      await api.memories.albums().addMedia(albumId, { mediaIds: [...selected] });
      await invalidate();
      setAlbumSheet(false);
      exitSelection();
      toast({ message: 'Added to the shared album.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };

  if (list.isLoading && !list.data) return <Loading layout="grid" />;
  if (list.isError && !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  const active = viewer !== null ? items[viewer] : null;

  return (
    <Stack gap={space.md}>
      <Stack gap={space.xs}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 30, lineHeight: 36 }}>Every kept image</Text>
        <Text variant="small" color={c.inkMuted}>Tap a photograph to open it, or select several to organize them together.</Text>
      </Stack>
      <Row wrap gap={space.xs}>
        <Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label="Photos" icon="image-outline" selected={filter === 'photo'} onPress={() => setFilter('photo')} />
        <Chip label="Videos" icon="videocam-outline" selected={filter === 'video'} onPress={() => setFilter('video')} />
        <Chip label="Voice" icon="mic-outline" selected={filter === 'voice'} onPress={() => setFilter('voice')} />
        <Chip label="Favorites" icon="heart-outline" selected={filter === 'favorite'} onPress={() => setFilter('favorite')} />
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Button size="sm" variant="outline" icon="search-outline" label="Search memories" onPress={() => router.push('/memories/search')} />
        <Button size="sm" variant={selecting ? 'primary' : 'secondary'} icon={selecting ? 'close-outline' : 'checkmark-circle-outline'} label={selecting ? `Done${selected.size ? ` (${selected.size})` : ''}` : 'Select'} onPress={() => selecting ? exitSelection() : setSelecting(true)} />
      </Row>
      {selecting && selected.size > 0 ? (
        <Row wrap gap={space.xs}>
          <Button size="sm" variant="secondary" icon="albums-outline" label="Add to album" onPress={() => setAlbumSheet(true)} />
          <Button size="sm" variant="secondary" icon="heart-outline" label="Favorite" loading={busy} onPress={() => void batchFavorite()} />
          <Button size="sm" variant="secondary" icon="download-outline" label="Download" loading={busy} onPress={() => void batchDownload()} />
          <Button size="sm" variant="danger" icon="trash-outline" label="Delete mine" onPress={() => setDeleteOpen(true)} />
        </Row>
      ) : null}
      {selecting ? <Text variant="small" color={c.inkMuted}>Tap items to select them. Selecting changes who can delete: only the uploader can delete their own originals; removing from an album never deletes the file.</Text> : null}

      {items.length === 0 ? (
        <View style={[styles.empty, { borderColor: c.line, backgroundColor: c.paper }]}>
          <Icon name="images-outline" size={34} color={c.gold} />
          <Text variant="cardTitle" color={c.ink}>No media here yet</Text>
          <Text variant="small" color={c.inkMuted} center>Create a memory with a photograph, video or voice recording to begin your gallery.</Text>
          <Button size="sm" label="Add a memory" onPress={() => router.push('/memories/create')} />
        </View>
      ) : (
        <View style={styles.grid}>
          {items.map((item, index) => {
            const tall = index % 5 === 0 || index % 5 === 3;
            const isSelected = selected.has(item.media.id);
            return (
              <Pressable key={`${item.memory.id}-${item.media.id}`} accessibilityRole="button" accessibilityLabel={`${item.media.kind === 'image' ? 'Photograph' : item.media.kind === 'video' ? 'Video' : 'Voice memory'}: ${item.memory.title}${isSelected ? ', selected' : ''}`} accessibilityState={{ selected: isSelected }}
                onPress={() => openViewer(index)} style={[styles.tile, { height: tall ? 228 : 158, borderColor: isSelected ? c.gold : c.line }]}>
                {item.media.kind === 'audio' ? (
                  <View style={[styles.voiceTile, { backgroundColor: c.paperAlt }]}>
                    <Icon name="mic-outline" size={30} color={c.rose} />
                    <Text variant="caption" color={c.inkMuted} numberOfLines={1}>{item.memory.title}</Text>
                  </View>
                ) : (
                  <MemoryImage mediaId={item.media.id} variant="thumbnail" style={styles.tileImage} video={item.media.kind === 'video'} label={item.media.caption ?? item.memory.title} />
                )}
                {isSelected ? <View style={[styles.selectBadge, { backgroundColor: c.gold }]}><Icon name="checkmark" size={16} color="#FFF" /></View> : null}
                {item.media.favorite && !selecting ? <View style={styles.tileHeart}><Icon name="heart" size={13} color="#FFF" /></View> : null}
                {!selecting ? <View style={styles.tileCaption}><Text variant="caption" weight="semibold" color="#FFF" numberOfLines={1}>{item.memory.title}</Text></View> : null}
              </Pressable>
            );
          })}
        </View>
      )}
      {nextCursor && items.length > 0 ? (
        <Button variant="outline" icon="chevron-down-outline" label={loadingMore ? 'Loading more…' : 'Load more memories'} loading={loadingMore} onPress={() => void loadMore()} />
      ) : null}

      <Sheet visible={albumSheet} title="Add to album" subtitle="Both spouses can contribute to shared albums." onClose={() => setAlbumSheet(false)}>
        <Stack gap={space.sm}>
          {(albums.data?.items ?? []).map((a) => (
            <Button key={a.id} variant="outline" icon="albums-outline" label={`${a.name}${a.visibility === 'private' ? ' (private)' : ''}`} loading={busy} onPress={() => void addToAlbum(a.id)} />
          ))}
          {(albums.data?.items ?? []).length === 0 ? <><Text variant="small" color={c.inkMuted}>You have no albums yet. Create one first.</Text><Button label="Go to albums" onPress={() => { setAlbumSheet(false); router.push('/memories/albums'); }} /></> : null}
        </Stack>
      </Sheet>
      <Dialog visible={deleteOpen} title="Move selected media to Recently Deleted?" body="Only files you uploaded can be deleted. Removing media from an album never deletes the spouse’s original file. Recently Deleted items can be restored during the recovery period." confirmLabel="Move mine to Recently Deleted" destructive loading={busy} onConfirm={() => void batchDelete()} onClose={() => setDeleteOpen(false)} />

      <Modal visible={viewer !== null} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setViewer(null)}>
        <View style={[styles.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <Row style={styles.viewerTop}>
            <IconButton icon="close" label="Close viewer" variant="plain" color="#FFF" onPress={() => setViewer(null)} />
            <Text variant="small" color="#FFF" style={{ flex: 1 }} numberOfLines={1}>{active ? `${dayLabel(active.memory.happenedOn)} · ${active.memory.title}` : ''}</Text>
            {active ? <IconButton icon={active.media.favorite ? 'heart' : 'heart-outline'} label={active.media.favorite ? 'Remove favorite' : 'Favorite media'} variant="plain" color="#FFF" onPress={async () => { try { if (active.media.favorite) await api.memories.media.unfavorite(active.media.id); else await api.memories.media.favorite(active.media.id); await list.refetch(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} /> : null}
            {active ? <IconButton icon="download-outline" label="Download or share media" variant="plain" color="#FFF" onPress={async () => { const ok = await downloadAndShareMedia(active.media.id, active.media.mime, active.memory.title).catch(() => false); if (!ok) toast({ message: 'Could not prepare this download right now.', tone: 'error' }); }} /> : null}
          </Row>
          {items.length > 0 ? (
            <FlatList
              data={items}
              keyExtractor={(item) => `${item.memory.id}-${item.media.id}`}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={viewer ?? 0}
              getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
              onMomentumScrollEnd={(e) => setViewer(Math.round(e.nativeEvent.contentOffset.x / width))}
              renderItem={({ item }) => (
                <View style={{ width, flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm }}>
                  {item.media.kind === 'image' ? (
                    <ScrollView maximumZoomScale={3} minimumZoomScale={1} centerContent showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', width: width - 16 }}>
                      <MemoryImage mediaId={item.media.id} variant="fullscreen" resizeMode="contain" style={{ width: width - 16, height: '100%' }} label={item.media.altText ?? item.media.caption ?? item.memory.title} />
                    </ScrollView>
                  ) : item.media.kind === 'video' ? (
                    <MemoryVideoPlayer mediaId={item.media.id} style={{ width: '100%', height: 300 }} label={item.media.caption ?? item.memory.title} />
                  ) : (
                    <View style={{ width: '100%', padding: space.md }}><MemoryVoicePlayer mediaId={item.media.id} label={item.memory.title} /></View>
                  )}
                </View>
              )}
            />
          ) : null}
          {active ? (
            <View style={styles.viewerInfo}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="small" color="#FFF" style={{ flex: 1 }} numberOfLines={2}>{active.media.caption ?? active.media.altText ?? active.memory.title}</Text>
                <Button size="sm" variant="tertiary" label="Open memory" onPress={() => { setViewer(null); router.push({ pathname: '/memories/memory', params: { id: active.memory.id } }); }} />
              </Row>
              <Text variant="caption" color="#D8CFC4">{(viewer ?? 0) + 1} of {items.length}{active.media.width && active.media.height ? ` · ${active.media.width}×${active.media.height}` : ''}</Text>
            </View>
          ) : null}
        </View>
      </Modal>
    </Stack>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  tile: { width: '48.7%', borderRadius: radius.lg, overflow: 'hidden', borderWidth: 2, backgroundColor: '#EFE6DB' },
  tileImage: { width: '100%', height: '100%' },
  voiceTile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: space.sm },
  selectBadge: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tileHeart: { position: 'absolute', top: 8, left: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(183,125,121,0.9)', alignItems: 'center', justifyContent: 'center' },
  tileCaption: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingVertical: 7, backgroundColor: 'rgba(28,22,19,0.55)' },
  empty: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.xl, alignItems: 'center', gap: space.sm },
  viewer: { flex: 1, backgroundColor: '#120F0E' },
  viewerTop: { paddingHorizontal: space.xs, gap: 4 },
  viewerInfo: { paddingHorizontal: space.md, paddingTop: space.xs, gap: 4 },
});
