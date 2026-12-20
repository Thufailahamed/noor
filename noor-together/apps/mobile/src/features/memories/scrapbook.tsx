/** Scrapbook bookshelf, cover designer and premium reading experience. */
import { memoriesCollections, radius, space } from '@noor-together/design-tokens';
import type { ScrapbookCoverDto, ScrapbookDetailDto, ScrapbookPageDto, ScrapbookSummaryDto } from '@noor-together/types';
import {
  Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, MemoryMotif, MemoryPattern, Row, Segmented, Sheet, Stack, Surface, Text, TextField,
  useToast, useTheme,
} from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import { dayLabel, downloadAndShareMedia, MemoriesHero, MemoryImage, MemoryVoicePlayer, MemoryVideoPlayer, pickAndUploadImage, PrivacyNote, useInvalidateMemories, useMemorialColors, useMemoryQuery } from './shared';
import { ScrapbookPageView } from './page-view';

export function BookCoverArt({ cover, title, subtitle, paletteKey, width, height, coverMediaId }: {
  cover?: Partial<ScrapbookCoverDto>; title: string; subtitle?: string | null; paletteKey?: string; width: number; height: number; coverMediaId?: string | null;
}) {
  const palette = memoriesCollections[(paletteKey ?? 'wedding_elegance') as keyof typeof memoriesCollections] ?? memoriesCollections.wedding_elegance;
  const custom = cover?.palette && cover.palette.length >= 3 ? cover.palette : null;
  const bg = custom?.[0] ?? palette.paper;
  const ink = custom?.[1] ?? palette.ink;
  const accent = custom?.[2] ?? palette.accent;
  const photo = coverMediaId ?? cover?.coverMediaId ?? null;
  return (
    <View style={[styles.bookCover, { width, height, backgroundColor: bg }]}>
      {photo ? <MemoryImage mediaId={photo} variant="gallery" style={StyleSheet.absoluteFill as never} label={`${title} cover`} /> : null}
      <MemoryPattern patternKey={cover?.patternKey ?? cover?.styleKey ?? 'linen'} palette={[bg, accent, ink]} width={width} height={height} opacity={photo ? 0.12 : 0.45} />
      <View style={[styles.spineShade, { backgroundColor: ink }]} />
      <MemoryMotif motif={cover?.illustrationKey ?? 'botanical-sprig'} width={Math.min(74, width * 0.34)} height={Math.min(74, width * 0.34)} palette={[bg, accent, ink, ink]} opacity={0.9} />
      <View style={styles.coverText}>
        <Text style={[styles.coverTitle, { color: ink, fontFamily: cover?.typography === 'sans' ? undefined : undefined, fontSize: Math.max(16, Math.min(28, width * 0.16)) }]} numberOfLines={3}>{cover?.title || title}</Text>
        <View style={[styles.coverRule, { backgroundColor: accent }]} />
        {(cover?.subtitle ?? subtitle) ? <Text variant="small" color={ink} center numberOfLines={2} style={{ opacity: 0.85 }}>{cover?.subtitle ?? subtitle}</Text> : null}
        {cover?.coupleNames ? <Text variant="caption" color={accent} center>{cover.coupleNames}</Text> : null}
        {cover?.dateRange ? <Text variant="caption" color={ink} center style={{ opacity: 0.65 }}>{cover.dateRange}</Text> : null}
      </View>
      <View style={[styles.coverCorner, { borderColor: accent }]} />
    </View>
  );
}

export function ScrapbooksScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const books = useMemoryQuery(['scrapbooks', 'list'], () => api.memories.scrapbooks().list());
  const covers = useMemoryQuery(['scrapbookCovers'], api.memories.scrapbookCovers);
  const me = useMe();
  const partner = me.data?.couple?.partner ?? null;
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [paletteKey, setPaletteKey] = useState('wedding_elegance');
  const [styleKey, setStyleKey] = useState('linen');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('shared');
  const [busy, setBusy] = useState(false);
  const paletteOptions = Object.entries(memoriesCollections).map(([key, v]) => ({ key, name: v.name }));
  const coverStyles = Array.from(new Set((covers.data?.items ?? []).map((x) => x.style)));

  const create = async () => {
    if (!title.trim()) { toast({ message: 'Give your scrapbook a title.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const book = await api.memories.scrapbooks().create({ title: title.trim(), subtitle: subtitle.trim() || null, paletteKey, styleKey, visibility, cover: { title: title.trim(), subtitle: subtitle.trim() || null, styleKey, palette: Object.values(memoriesCollections[paletteKey as keyof typeof memoriesCollections] ?? memoriesCollections.wedding_elegance) } });
      await invalidate();
      setCreateOpen(false); setTitle(''); setSubtitle('');
      toast({ message: 'Scrapbook created with a blank first page.', tone: 'success' });
      router.push({ pathname: '/memories/scrapbook', params: { id: book.id } });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };

  if (books.isLoading) return <Loading layout="grid" />;
  if (books.isError || !books.data) return <ErrorState message={errorText(books.error)} onRetry={() => void books.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="OUR SCRAPBOOKS" title="A bookshelf of us." body="Design covers, arrange photographs and write by hand — each page stays editable and is saved as you work.">
        <Row gap={space.xs} wrap style={{ marginTop: space.sm }}>
          <Button size="sm" icon="add-circle-outline" label="New scrapbook" onPress={() => setCreateOpen(true)} />
          <Button size="sm" variant="outline" icon="grid-outline" label="Browse 100 templates" onPress={() => router.push('/memories/scrapbook-templates')} />
        </Row>
      </MemoriesHero>
      {books.data.items.length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}>
          <MemoryMotif motif="book" width={72} height={72} palette={[c.paperAlt, c.rose, c.gold, c.ink]} />
          <Text variant="editorial" color={c.ink}>Your bookshelf is empty</Text>
          <Text variant="small" color={c.inkMuted} center>Create your first book, choose a cover, and add pages from the original template collections.</Text>
          <Button size="sm" label="Create a scrapbook" onPress={() => setCreateOpen(true)} />
        </Surface>
      ) : (
        <View style={styles.shelfWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelfRow}>
            {books.data.items.map((book) => (
              <Pressable key={book.id} accessibilityRole="button" accessibilityLabel={`Open scrapbook ${book.title}, ${book.pageCount} pages`} onPress={() => router.push({ pathname: '/memories/scrapbook', params: { id: book.id } })}
                style={styles.shelfBook}>
                <BookCoverArt cover={book.cover} title={book.title} subtitle={book.subtitle} paletteKey={book.paletteKey} width={148} height={204} coverMediaId={book.coverMediaId} />
                <Text variant="caption" color={c.inkMuted} numberOfLines={1} style={{ marginTop: 6 }}>{book.pageCount} page{book.pageCount === 1 ? '' : 's'}{book.visibility === 'private' ? ' · Private' : book.mine ? ' · Shared' : ' · From spouse'}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={[styles.shelfBoard, { backgroundColor: c.line }]} />
          <View style={styles.shelfSecond}>
            {books.data.items.slice(0, 3).map((book) => (
              <Pressable key={`row-${book.id}`} accessibilityRole="button" accessibilityLabel={`Scrapbook ${book.title}`} onPress={() => router.push({ pathname: '/memories/scrapbook', params: { id: book.id } })} style={[styles.bookSpine, { backgroundColor: (memoriesCollections[book.paletteKey as keyof typeof memoriesCollections] ?? memoriesCollections.wedding_elegance).paper, borderColor: c.line }]}>
                <Text variant="caption" color={c.ink} numberOfLines={1}>{book.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <Sheet visible={createOpen} title="New scrapbook" subtitle="You can change the cover and pages at any time." onClose={() => setCreateOpen(false)} footer={<Button label="Create scrapbook" loading={busy} onPress={() => void create()} />}>
        <Stack gap={space.md}>
          <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Our First Year" maxLength={140} />
          <TextField label="Subtitle (optional)" value={subtitle} onChangeText={setSubtitle} placeholder="2025 — 2026" maxLength={200} />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Collection palette</Text>
            <Row wrap gap={space.xs}>{paletteOptions.map((p) => <Chip key={p.key} label={p.name} selected={paletteKey === p.key} onPress={() => setPaletteKey(p.key)} />)}</Row>
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Cover style</Text>
            <Row wrap gap={space.xs}>{coverStyles.map((s) => <Chip key={s} label={s.replace('-', ' ')} selected={styleKey === s} onPress={() => setStyleKey(s)} />)}</Row>
          </Stack>
          <Segmented value={visibility} onChange={setVisibility} label="Who can see this scrapbook?" options={[{ value: 'private', label: 'Only me', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share with spouse', icon: 'people-outline' }]} />
          <Text variant="small" color={c.inkMuted}>{visibility === 'shared' ? (partner ? 'Both of you can edit pages together. Conflict-safe versioning protects your work.' : 'Pair first to collaborate.') : 'Private scrapbooks are visible only to you.'}</Text>
        </Stack>
      </Sheet>
      <PrivacyNote icon="book-outline">Pages are stored as editable structured documents, never flattened into one image. Page versions keep your edits recoverable and prevent silent overwrites.</PrivacyNote>
    </Stack>
  );
}

export function ScrapbookViewScreen() {
  const { id, page } = useLocalSearchParams<{ id?: string; page?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const { reduceMotion } = useTheme();
  const width = Math.min(Dimensions.get('window').width - 36, 520);
  const book = useMemoryQuery(['scrapbook', id ?? ''], () => api.memories.scrapbooks().get(id!), { enabled: Boolean(id) });
  const [index, setIndex] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [mediaElement, setMediaElement] = useState<ScrapbookPageDto['document']['elements'][number] | null>(null);
  const [zoom, setZoom] = useState(false);
  const initialized = useRef(false);
  const listRef = useRef<FlatList<ScrapbookPageDto>>(null);

  useEffect(() => {
    if (!book.data || initialized.current) return;
    initialized.current = true;
    const start = page ? book.data.pages.findIndex((p) => p.id === page) : 0;
    setIndex(Math.max(0, start));
  }, [book.data, page]);

  if (!id) return <ErrorState message="No scrapbook selected." onRetry={() => router.replace('/memories/scrapbooks')} />;
  if (book.isLoading) return <Loading layout="cards" />;
  if (book.isError || !book.data) return <ErrorState message={errorText(book.error)} onRetry={() => void book.refetch()} />;
  const b: ScrapbookDetailDto = book.data;
  const current = b.pages[Math.min(index, Math.max(0, b.pages.length - 1))];
  const bookmarked = current ? b.bookmarks.includes(current.id) : false;

  const go = (next: number) => {
    if (!b.pages.length) return;
    const clamped = Math.max(0, Math.min(b.pages.length - 1, next));
    setIndex(clamped);
    listRef.current?.scrollToOffset({ offset: (width + 12) * clamped, animated: !reduceMotion });
  };
  const toggleBookmark = async () => {
    if (!current || !book.data) return;
    try {
      if (bookmarked) await api.memories.scrapbooks().unbookmark(b.id, current.id);
      else await api.memories.scrapbooks().bookmark(b.id, current.id);
      await book.refetch();
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const exportBook = async (format: 'pdf' | 'json') => {
    setExporting(true);
    try {
      const job = await api.memories.scrapbooks().export(b.id, { format });
      if (job.resultMediaId) {
        const mime = format === 'pdf' ? 'application/pdf' : 'application/json';
        void downloadAndShareMedia(job.resultMediaId, mime, `${b.title}.${format}`).catch(() => toast({ message: 'Export saved. Find it in Exports.', tone: 'success' }));
        toast({ message: 'Scrapbook exported.', tone: 'success' });
      }
      router.push('/memories/exports');
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setExporting(false);
  };
  const addComment = async () => {
    if (!comment.trim()) return;
    try { await api.memories.scrapbooks().addComment(b.id, { pageId: current?.id ?? null, body: comment.trim() }); setComment(''); await book.refetch(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const deleteBook = async () => {
    try { await api.memories.scrapbooks().remove(b.id); await invalidate(); setDeleteOpen(false); toast({ message: 'Scrapbook deleted. Original media is kept.', tone: 'success' }); router.replace('/memories/scrapbooks'); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };

  return (
    <Stack gap={space.md}>
      <Row gap={space.sm} align="flex-start">
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" color={c.gold}>{b.visibility === 'shared' ? 'SHARED SCRAPBOOK' : 'PRIVATE SCRAPBOOK'} · {b.pages.length} PAGE{b.pages.length === 1 ? '' : 'S'}</Text>
          <Text variant="display" color={c.ink} style={{ fontSize: 30, lineHeight: 35 }}>{b.title}</Text>
          {b.subtitle ? <Text variant="small" color={c.inkMuted}>{b.subtitle}</Text> : null}
        </View>
        {b.canEdit ? <Button size="sm" icon="create-outline" label="Edit" onPress={() => router.push({ pathname: '/memories/scrapbook-editor', params: { id: b.id, page: current?.id ?? '' } })} /> : null}
      </Row>
      <Row gap={space.xs} wrap>
        {b.mine ? <Button size="sm" variant="outline" icon="color-palette-outline" label="Cover designer" onPress={() => router.push({ pathname: '/memories/cover-designer', params: { id: b.id } })} /> : null}
        <Button size="sm" variant="outline" icon="list-outline" label="Contents" onPress={() => setTocOpen(true)} />
        <Button size="sm" variant="outline" icon="bookmarks-outline" label={bookmarked ? 'Bookmarked' : 'Bookmark'} onPress={() => void toggleBookmark()} />
        <Button size="sm" variant="outline" icon="chatbubble-outline" label={`Comments (${b.comments.length})`} onPress={() => setCommentsOpen(true)} />
        <Button size="sm" variant="outline" icon="download-outline" label={exporting ? 'Exporting…' : 'Export text PDF'} loading={exporting} onPress={() => void exportBook('pdf')} />
        <Button size="sm" variant="outline" icon="code-outline" label="Export JSON" onPress={() => void exportBook('json')} />
        {b.canDelete ? <Button size="sm" variant="danger" icon="trash-outline" label="Delete" onPress={() => setDeleteOpen(true)} /> : null}
      </Row>

      {b.pages.length === 0 || !current ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}>
          <Icon name="book-outline" size={32} color={c.gold} />
          <Text variant="editorial" color={c.ink}>No pages yet</Text>
          <Text variant="small" color={c.inkMuted} center>Open the editor and add a page from the template collections.</Text>
          {b.canEdit ? <Button size="sm" label="Open editor" onPress={() => router.push({ pathname: '/memories/scrapbook-editor', params: { id: b.id } })} /> : null}
        </Surface>
      ) : (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <IconButton icon="chevron-back" label="Previous page" variant="tonal" size={42} disabled={index <= 0} onPress={() => go(index - 1)} />
            <Text variant="small" color={c.inkMuted}>Page {index + 1} of {b.pages.length}{current.lockedBy && current.lockedBy !== b.lastEditedBy ? ' · Being edited' : ''}</Text>
            <IconButton icon="chevron-forward" label="Next page" variant="tonal" size={42} disabled={index >= b.pages.length - 1} onPress={() => go(index + 1)} />
          </Row>
          <FlatList
            ref={listRef}
            data={b.pages}
            keyExtractor={(p) => p.id}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.max(0, index)}
            getItemLayout={(_, i) => ({ length: width + 12, offset: (width + 12) * i, index: i })}
            onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / (width + 12)))}
            renderItem={({ item }) => (
              <View style={{ width: width + 12, alignItems: 'center' }}>
                {zoom ? (
                  <ScrollView maximumZoomScale={2.5} minimumZoomScale={1} centerContent showsVerticalScrollIndicator={false} contentContainerStyle={{ width, justifyContent: 'center' }}>
                    <ScrapbookPageView document={item.document} width={width} paper={b.cover.palette[0]} onElementPress={(el) => { if (el.voiceMediaId || el.mediaKind === 'video') setMediaElement(el); else if (el.memoryId) router.push({ pathname: '/memories/memory', params: { id: el.memoryId } }); }} />
                  </ScrollView>
                ) : (
                  <ScrapbookPageView document={item.document} width={width} paper={b.cover.palette[0]} onElementPress={(el) => { if (el.voiceMediaId || el.mediaKind === 'video') setMediaElement(el); else if (el.memoryId) router.push({ pathname: '/memories/memory', params: { id: el.memoryId } }); }} />
                )}
              </View>
            )}
          />
          <Row style={{ justifyContent: 'center', gap: space.xs }}>
            <Button size="sm" variant="outline" icon="search-outline" label={zoom ? 'Fit page' : 'Zoom page'} onPress={() => setZoom((z) => !z)} />
            {current.lockedBy ? <Text variant="caption" color={c.gold}>{current.lockedBy !== b.ownerId ? 'Your spouse is editing this page' : 'You are editing this page'}</Text> : null}
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingVertical: 4 }}>
            {b.pages.map((p, i) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Go to page ${i + 1}${b.bookmarks.includes(p.id) ? ', bookmarked' : ''}`} onPress={() => go(i)}
                style={[styles.thumbWrap, { borderColor: i === index ? c.rose : c.line, backgroundColor: c.paper }]}>
                {p.previewMediaId ? <MemoryImage mediaId={p.previewMediaId} variant="thumbnail" style={styles.thumbImage} label={`Page ${i + 1} preview`} /> : <ScrapbookPageView document={p.document} width={58} paper={b.cover.palette[0]} />}
                <Text variant="caption" color={i === index ? c.rose : c.inkMuted} center>{i + 1}{b.bookmarks.includes(p.id) ? ' ★' : ''}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}

      <Sheet visible={tocOpen} title="Table of contents" subtitle="Choose a page to read." onClose={() => setTocOpen(false)}>
        <Stack gap={space.xs}>
          {b.pages.map((p, i) => {
            const text = p.document.elements.filter((e) => e.type === 'text' && e.text).map((e) => e.text).join(' · ');
            return (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Page ${i + 1}: ${text || 'Visual page'}`} onPress={() => { go(i); setTocOpen(false); }} style={[styles.tocRow, { borderColor: c.line }]}>
                <Text variant="label" color={c.gold}>PAGE {i + 1}</Text>
                <Text variant="small" color={c.ink} numberOfLines={2}>{text || 'A visual page'}</Text>
                {b.bookmarks.includes(p.id) ? <Text variant="caption" color={c.rose}>Bookmarked</Text> : null}
              </Pressable>
            );
          })}
        </Stack>
      </Sheet>
      <Sheet visible={commentsOpen} title="Comments" subtitle="A quiet place to talk about these pages." onClose={() => setCommentsOpen(false)}
        footer={<Row gap={space.xs}><View style={{ flex: 1 }}><TextField label="Add a comment" value={comment} onChangeText={setComment} placeholder="I love this page…" maxLength={1200} /></View><Button size="sm" label="Post" onPress={() => void addComment()} /></Row>}>
        <Stack gap={space.sm}>
          {b.comments.length === 0 ? <Text variant="small" color={c.inkMuted}>No comments yet.</Text> : b.comments.map((cm) => (
            <Surface key={cm.id} tone="surface" style={{ gap: 4 }}>
              <Text variant="caption" color={c.gold}>{cm.mine ? 'YOU' : 'YOUR SPOUSE'} · {dayLabel(new Date(cm.createdAt).toISOString().slice(0, 10))}</Text>
              <Text color={c.ink}>{cm.body}</Text>
              {cm.mine ? <Button size="sm" variant="tertiary" label="Delete" onPress={async () => { try { await api.memories.scrapbooks().deleteComment(b.id, cm.id); await book.refetch(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} /> : null}
            </Surface>
          ))}
        </Stack>
      </Sheet>
      <Sheet visible={Boolean(mediaElement)} title={mediaElement?.mediaKind === 'video' ? 'Video memory' : 'Voice memory'} onClose={() => setMediaElement(null)}>
        {mediaElement?.mediaId && mediaElement.mediaKind === 'video' ? <MemoryVideoPlayer mediaId={mediaElement.mediaId} style={{ width: '100%', height: 260 }} /> : null}
        {mediaElement?.voiceMediaId ? <MemoryVoicePlayer mediaId={mediaElement.voiceMediaId} label={mediaElement.caption ?? 'Embedded voice memory'} /> : null}
        {mediaElement?.memoryId ? <Button variant="secondary" label="Open linked memory" onPress={() => { const mid = mediaElement.memoryId!; setMediaElement(null); router.push({ pathname: '/memories/memory', params: { id: mid } }); }} /> : null}
      </Sheet>
      <Dialog visible={deleteOpen} title="Delete this scrapbook?" body="All pages and comments will be removed. Original photographs and recordings stay safe." confirmLabel="Delete scrapbook" destructive onConfirm={() => void deleteBook()} onClose={() => setDeleteOpen(false)} />
      {reduceMotion ? <Text variant="caption" color={c.inkMuted} center>Reduced motion is on: page transitions are static and pages change with the buttons.</Text> : null}
    </Stack>
  );
}

export function CoverDesignerScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const book = useMemoryQuery(['scrapbook', id ?? ''], () => api.memories.scrapbooks().get(id!), { enabled: Boolean(id) });
  const covers = useMemoryQuery(['scrapbookCovers'], api.memories.scrapbookCovers);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [coupleNames, setCoupleNames] = useState('');
  const [dateRange, setDateRange] = useState('');
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [styleKey, setStyleKey] = useState('linen');
  const [backgroundKey, setBackgroundKey] = useState('paper-default');
  const [patternKey, setPatternKey] = useState('linen');
  const [illustrationKey, setIllustrationKey] = useState('botanical-sprig');
  const [typography, setTypography] = useState<'serif' | 'sans'>('serif');
  const [paletteKey, setPaletteKey] = useState('wedding_elegance');
  const [palette, setPalette] = useState<string[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const width = Math.min(Dimensions.get('window').width - 64, 260);

  useEffect(() => {
    if (!book.data || loaded) return;
    setLoaded(true);
    const b = book.data;
    setTitle(b.cover.title || b.title);
    setSubtitle(b.cover.subtitle ?? b.subtitle ?? '');
    setCoupleNames(b.cover.coupleNames ?? '');
    setDateRange(b.cover.dateRange ?? '');
    setCoverMediaId(b.coverMediaId);
    setStyleKey(b.cover.styleKey || b.styleKey);
    setBackgroundKey(b.cover.backgroundKey || 'paper-default');
    setPatternKey(b.cover.patternKey ?? b.cover.styleKey ?? 'linen');
    setIllustrationKey(b.cover.illustrationKey ?? 'botanical-sprig');
    setTypography(b.cover.typography);
    setPaletteKey(b.paletteKey);
    setPalette(b.cover.palette.length >= 3 ? b.cover.palette : null);
  }, [book.data, loaded]);

  if (!id) return <ErrorState message="No scrapbook selected." onRetry={() => router.replace('/memories/scrapbooks')} />;
  if (book.isLoading) return <Loading layout="cards" />;
  if (book.isError || !book.data) return <ErrorState message={errorText(book.error)} onRetry={() => void book.refetch()} />;
  if (!book.data.mine) return <ErrorState message="Only the owner can design this cover." onRetry={() => router.back()} />;
  const collection = memoriesCollections[paletteKey as keyof typeof memoriesCollections] ?? memoriesCollections.wedding_elegance;
  const chosenPalette = palette ?? [collection.paper, collection.ink, collection.accent];
  const coverPreview: Partial<ScrapbookCoverDto> = { title, subtitle: subtitle || null, coupleNames: coupleNames || null, dateRange: dateRange || null, styleKey, backgroundKey, patternKey, illustrationKey, typography, palette: chosenPalette };

  const uploadCover = async () => {
    setBusy(true);
    try { const uploaded = await pickAndUploadImage(); if (uploaded) setCoverMediaId(uploaded.id); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const save = async () => {
    setBusy(true);
    try {
      await api.memories.scrapbooks().update(book.data!.id, { title: title.trim() || book.data!.title, subtitle: subtitle.trim() || null, paletteKey, styleKey, cover: { ...coverPreview, coverMediaId, backgroundKey, palette: chosenPalette } });
      await invalidate(); await book.refetch();
      toast({ message: 'Cover saved.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="COVER DESIGNER" title="Design the cover." body="Choose paper, pattern, typography and a photograph. Your cover is saved with the book and shown on the bookshelf." />
      <View style={{ alignItems: 'center' }}>
        <BookCoverArt cover={coverPreview} title={title || book.data.title} subtitle={subtitle || null} paletteKey={paletteKey} width={width} height={Math.round(width * 1.38)} coverMediaId={coverMediaId} />
      </View>
      <Row gap={space.xs} wrap style={{ justifyContent: 'center' }}>
        <Button size="sm" variant="secondary" icon="image-outline" label={busy ? 'Uploading…' : coverMediaId ? 'Change cover photo' : 'Add cover photo'} loading={busy} onPress={() => void uploadCover()} />
        {coverMediaId ? <Button size="sm" variant="outline" icon="close-circle-outline" label="Remove photo" onPress={() => setCoverMediaId(null)} /> : null}
      </Row>
      <TextField label="Cover title" value={title} onChangeText={setTitle} maxLength={140} />
      <TextField label="Subtitle" value={subtitle} onChangeText={setSubtitle} placeholder="2025 — 2026" maxLength={200} />
      <Row gap={space.sm}>
        <View style={{ flex: 1 }}><TextField label="Couple names" value={coupleNames} onChangeText={setCoupleNames} placeholder="Aisha & Bilal" maxLength={120} /></View>
        <View style={{ flex: 1 }}><TextField label="Date range" value={dateRange} onChangeText={setDateRange} placeholder="2025 — 2026" maxLength={80} /></View>
      </Row>
      <Stack gap={space.xs}>
        <Text variant="small" weight="semibold" color={c.ink}>Palette</Text>
        <Row wrap gap={space.xs}>{Object.entries(memoriesCollections).map(([key, v]) => <Chip key={key} label={v.name} selected={paletteKey === key && !palette} onPress={() => { setPaletteKey(key); setPalette(null); }} />)}</Row>
        <Row wrap gap={space.xs}>{[0, 1, 2, 3].map((i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Palette ${i + 1}`} onPress={() => setPalette(i === 0 ? [collection.paper, collection.ink, collection.accent] : i === 1 ? [collection.paper, collection.ink, collection.secondary] : i === 2 ? [collection.secondary, collection.ink, collection.accent] : [collection.ink, collection.paper, collection.accent])} style={[styles.swatch, { borderColor: palette ? c.rose : c.line }]}><View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: i === 0 ? collection.paper : i === 1 ? collection.accent : i === 2 ? collection.secondary : collection.ink }} /></Pressable>)}</Row>
      </Stack>
      <Stack gap={space.xs}>
        <Text variant="small" weight="semibold" color={c.ink}>Cover style</Text>
        <Row wrap gap={space.xs}>{['linen', 'leather', 'botanical', 'wedding', 'minimal', 'vintage', 'islamic-geometric', 'travel', 'anniversary'].map((style) => <Chip key={style} label={style.replace('-', ' ')} selected={styleKey === style} onPress={() => { setStyleKey(style); setPatternKey(style === 'islamic-geometric' ? 'geometric' : style === 'botanical' ? 'botanical' : style === 'travel' ? 'map' : style); }} />)}</Row>
        <Text variant="caption" color={c.inkMuted}>{(covers.data?.items ?? []).filter((x) => x.style === styleKey).map((x) => x.name).join(' · ')}</Text>
      </Stack>
      <Stack gap={space.xs}>
        <Text variant="small" weight="semibold" color={c.ink}>Paper & pattern</Text>
        <Row wrap gap={space.xs}>{['paper-default', 'paper-ivory', 'paper-linen', 'paper-parchment', 'paper-blush', 'paper-sage', 'paper-midnight', 'paper-kraft', 'paper-vintage-paper'].map((key) => <Chip key={key} label={key.replace('paper-', '')} selected={backgroundKey === key} onPress={() => setBackgroundKey(key)} />)}</Row>
        <Row wrap gap={space.xs}>{['linen', 'geometric', 'botanical', 'map', 'lace', 'dots', 'grid', 'floral'].map((p) => <Chip key={p} label={p} selected={patternKey === p} onPress={() => setPatternKey(p)} />)}</Row>
      </Stack>
      <Stack gap={space.xs}>
        <Text variant="small" weight="semibold" color={c.ink}>Original illustration</Text>
        <Row wrap gap={space.xs}>{['botanical-sprig', 'rose', 'anniversary-rings', 'geometric-star', 'wedding-arch', 'lantern', 'travel-compass', 'crescent'].map((m) => <Chip key={m} label={m.replace('-', ' ')} selected={illustrationKey === m} onPress={() => setIllustrationKey(m)} />)}</Row>
      </Stack>
      <Stack gap={space.xs}>
        <Text variant="small" weight="semibold" color={c.ink}>Typography</Text>
        <Segmented value={typography} onChange={setTypography} options={[{ value: 'serif', label: 'Editorial serif' }, { value: 'sans', label: 'Clean sans' }]} />
      </Stack>
      <Button label="Save cover" icon="checkmark-circle-outline" loading={busy} onPress={() => void save()} />
      <PrivacyNote>Covers never contain calligraphy generated by AI or third-party illustrations. Every pattern is drawn originally inside NOOR.</PrivacyNote>
    </Stack>
  );
}

const styles = StyleSheet.create({
  bookCover: { borderRadius: radius.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', shadowColor: '#2A1C14', shadowOpacity: 0.24, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  spineShade: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 10, opacity: 0.2 },
  coverText: { alignItems: 'center', gap: 6, paddingHorizontal: 16, marginTop: 10, zIndex: 2 },
  coverTitle: { fontFamily: 'CormorantGaramond_600SemiBold', textAlign: 'center', letterSpacing: -0.2 },
  coverRule: { width: 34, height: 1.5, borderRadius: 1 },
  coverCorner: { position: 'absolute', inset: 8, borderWidth: 0.8, borderRadius: 4, opacity: 0.45 },
  shelfWrap: { gap: 0 },
  shelfRow: { gap: space.lg, paddingHorizontal: space.xs, paddingBottom: 4, alignItems: 'flex-end' },
  shelfBook: { alignItems: 'center' },
  shelfBoard: { height: 7, borderRadius: 3, marginTop: 4, width: '100%' },
  shelfSecond: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  bookSpine: { flex: 1, borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 10, paddingVertical: 14, minHeight: 50, justifyContent: 'center' },
  thumbWrap: { borderRadius: radius.sm, borderWidth: 2, padding: 4, alignItems: 'center', gap: 2 },
  thumbImage: { width: 58, height: 77, borderRadius: 3 },
  tocRow: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.md, padding: space.sm, gap: 3 },
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
