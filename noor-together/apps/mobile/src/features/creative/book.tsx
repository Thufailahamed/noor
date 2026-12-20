/** Interactive Memory Book reader: animated page reading plan, reduced-motion static mode, interactive keepsakes and accessible reveals. */
import { buildBookReadingPlan, createMemoryBookDocument, type CreativeElement } from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import type { CreativeProjectSummaryDto } from '@noor-together/types';
import { Button, Chip, ErrorState, Icon, IconButton, Loading, Row, Segmented, Sheet, Stack, Surface, Text, TextField, Toggle, useTheme, useToast } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { MemoryImage, MemoryVideoPlayer, MemoryVoicePlayer } from '../memories/shared';
import { CreativePageView } from './renderer';
import { Notice, PrivacyNote, StudioHero, StudioSection, useStudioColors } from './shared';

type InteractiveEl = Extract<CreativeElement, { type: 'interactive' }>;

export function MemoryBookScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const c = useStudioColors();
  const toast = useToast();
  const theme = useTheme();
  const [bookId, setBookId] = useState<string | null>(typeof params.id === 'string' ? params.id : null);
  const [currentPageId, setCurrentPageId] = useState<string | null>(null);
  const [staticMode, setStaticMode] = useState(false);
  const [reveal, setReveal] = useState<{ element: InteractiveEl; layerId: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('Our Memory Book');
  const [newVisibility, setNewVisibility] = useState<'private' | 'shared'>('shared');
  const [creating, setCreating] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const translate = useRef(new Animated.Value(0)).current;

  const listQuery = useQuery({ queryKey: ['creative', 'projects', 'books'], queryFn: () => api.creative.projects.list({ limit: 40, sort: 'recent' }) });
  const bookQuery = useQuery({ queryKey: ['creative', 'project', 'book', bookId], queryFn: () => api.creative.projects.get(bookId!), enabled: Boolean(bookId) });

  const document = bookQuery.data?.document ?? null;

  useEffect(() => {
    if (!document) return;
    if (!currentPageId || !document.pages.some((p) => p.id === currentPageId)) {
      setCurrentPageId(document.pages[0]?.id ?? null);
    }
  }, [document, currentPageId]);

  const plan = useMemo(() => {
    if (!document) return null;
    return buildBookReadingPlan(document, { currentPageId, reduceMotion: theme.reduceMotion, staticMode });
  }, [document, currentPageId, theme.reduceMotion, staticMode]);

  const currentIndex = document && currentPageId ? document.pages.findIndex((p) => p.id === currentPageId) : 0;
  const page = document && currentIndex >= 0 ? document.pages[currentIndex] : null;
  const pagePlan = plan?.pages.find((p) => p.pageId === currentPageId) ?? null;
  const animated = Boolean(plan && plan.mode === 'animated');

  const animateTurn = (direction: 1 | -1, nextPageId: string) => {
    setReveal(null);
    if (!animated) { setCurrentPageId(nextPageId); return; }
    fade.setValue(0);
    translate.setValue(direction * 24);
    setCurrentPageId(nextPageId);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.timing(translate, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();
  };

  const turn = (direction: 1 | -1) => {
    if (!document || !currentPageId) return;
    const nextIndex = Math.max(0, Math.min(document.pages.length - 1, currentIndex + direction));
    const nextPage = document.pages[nextIndex];
    if (nextPage && nextPage.id !== currentPageId) animateTurn(direction, nextPage.id);
  };

  const handleInteractive = (element: InteractiveEl, layerId: string) => {
    if (element.interactiveType === 'sealed_capsule') {
      if (element.refs.capsuleId) {
        toast({ message: 'Opening the Time Capsule screen. Its sealed contents are only revealed by the server after its date.', tone: 'info' });
        router.push({ pathname: '/memories/capsule', params: { id: element.refs.capsuleId } });
      } else {
        toast({ message: 'This sealed capsule reference is unavailable. No contents are shown.', tone: 'info' });
      }
      return;
    }
    setReveal({ element, layerId });
  };

  const createBook = async () => {
    if (!newTitle.trim()) { toast({ message: 'Name your book.', tone: 'error' }); return; }
    setCreating(true);
    try {
      const doc = createMemoryBookDocument({ title: newTitle.trim() });
      const created = await api.creative.projects.create({ title: newTitle.trim(), kind: 'memory_book', visibility: newVisibility, sourceType: 'blank', document: doc });
      await listQuery.refetch();
      setCreateOpen(false);
      setBookId(created.id);
      toast({ message: 'Memory book created. Open the editor to add photographs, letters and interactive keepsakes.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setCreating(false);
  };

  if (!bookId) {
    const books = (listQuery.data?.items ?? []).filter((p) => p.pageCount > 0 && ['memory_book', 'scrapbook', 'wedding_book', 'travel_journal', 'printable', 'gift'].includes(p.kind));
    return (
      <Stack gap={space.lg}>
        <StudioHero eyebrow="INTERACTIVE MEMORY BOOKS" title="A book that opens gently, page by page." body="Read animated scrapbooks and memory books with paper transitions, reduced-motion support, labelled interactive envelopes, voice notes and hidden notes. Sealed capsules stay sealed until their server-authorized opening date.">
          <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
            <Button size="sm" icon="add-outline" label="New Memory Book" onPress={() => setCreateOpen(true)} />
            <Button size="sm" variant="outline" icon="color-palette-outline" label="Creative Studio" onPress={() => router.push('/memories/creative')} />
          </Row>
        </StudioHero>
        <PrivacyNote>Books obey private/shared visibility. A private book is only yours; shared books can be read by your spouse. Interactive objects never embed sealed contents in book metadata.</PrivacyNote>
        <StudioSection title="Your books" subtitle="Open any creative project with pages to read it interactively.">
          {listQuery.isLoading ? <Loading layout="cards" /> : listQuery.isError ? <ErrorState message={errorText(listQuery.error)} onRetry={() => void listQuery.refetch()} /> : books.length === 0 ? (
            <Notice tone="info">No readable books yet. Create a Memory Book here or design a scrapbook in Creative Studio.</Notice>
          ) : (
            <Stack gap={space.xs}>
              {books.map((book) => <BookRow key={book.id} book={book} onPress={() => { setBookId(book.id); setCurrentPageId(null); setReveal(null); }} />)}
            </Stack>
          )}
        </StudioSection>
        <Sheet visible={createOpen} title="New Memory Book" subtitle="Starts with a cover and one story page, ready to edit." onClose={() => setCreateOpen(false)} footer={<Button label="Create book" loading={creating} onPress={() => void createBook()} />}>
          <Stack gap={space.md}>
            <TextField label="Book title" value={newTitle} onChangeText={setNewTitle} maxLength={120} placeholder="Our Memory Book" />
            <Stack gap={space.xs}>
              <Text variant="small" weight="semibold" color={c.ink}>Who can read it?</Text>
              <Segmented value={newVisibility} onChange={(v) => setNewVisibility(v as 'private' | 'shared')} label="Book visibility" options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: 'Share with spouse' }]} />
            </Stack>
            <Notice tone="info">After creating, the book opens here. Use “Edit pages” to add photographs, text, stickers and interactive keepsakes in the full Creative Studio editor.</Notice>
          </Stack>
        </Sheet>
      </Stack>
    );
  }

  if (bookQuery.isLoading) return <Loading layout="cards" />;
  if (bookQuery.isError || !bookQuery.data) return <ErrorState message={bookQuery.isError ? errorText(bookQuery.error) : 'This book is unavailable.'} onRetry={() => void bookQuery.refetch()} />;
  if (!document || !page || !plan || !pagePlan) return <ErrorState message="This book has no readable pages yet." onRetry={() => void bookQuery.refetch()} />;

  const project = bookQuery.data;

  return (
    <Stack gap={space.lg}>
      <Surface tone="surface" style={[styles.topBar, { backgroundColor: c.panel, borderColor: c.line }]}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="label" color={c.gold}>MEMORY BOOK · {project.visibility === 'shared' ? 'SHARED' : 'PRIVATE'}</Text>
            <Text variant="editorial" color={c.ink} style={{ fontSize: 25, lineHeight: 30 }}>{project.title}</Text>
            <Text variant="caption" color={c.muted}>{project.kind.replaceAll('_', ' ')} · page {currentIndex + 1} of {document.pages.length} · {plan.mode === 'static' ? 'static reading' : 'animated reading'}</Text>
          </Stack>
          <Row gap={4}>
            {project.canEdit ? <IconButton icon="create-outline" label="Edit book pages" size={36} onPress={() => router.push({ pathname: '/memories/creative-editor', params: { id: project.id } })} /> : null}
            <IconButton icon="albums-outline" label="Back to book list" size={36} onPress={() => { setBookId(null); setCurrentPageId(null); setReveal(null); }} />
          </Row>
        </Row>
        <Row wrap gap={space.xs}>
          <Button size="sm" variant="outline" icon="share-outline" label="Export PDF / images" onPress={() => router.push({ pathname: '/memories/print-studio', params: { creative: project.id } })} />
          <Button size="sm" variant="outline" icon="film-outline" label="Turn into a film" onPress={() => router.push({ pathname: '/memories/film-studio', params: {} })} />
        </Row>
      </Surface>

      <Row wrap gap={space.sm}>
        <View style={{ minWidth: 170, flex: 1 }}>
          <Stack gap={4}>
            <Text variant="caption" color={c.muted}>Reading mode</Text>
            <Segmented value={staticMode ? 'static' : 'animated'} onChange={(v) => setStaticMode(v === 'static')} label="Reading mode" options={[{ value: 'animated', label: 'Animated' }, { value: 'static', label: 'Static' }]} />
          </Stack>
        </View>
        <View style={{ minWidth: 170, flex: 1 }}>
          <Toggle label="Reduce motion" hint={theme.reduceMotion ? 'System reduce-motion is on.' : 'Pages turn instantly.'} value={theme.reduceMotion || staticMode} onChange={(v) => setStaticMode(v)} />
        </View>
      </Row>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 2 }}>
        {document.pages.map((p, index) => {
          const active = p.id === currentPageId;
          const hasInteractive = (plan.pages[index]?.interactiveObjects.length ?? 0) > 0;
          return (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Page ${index + 1}: ${p.name}${p.bookmarked ? ', bookmarked' : ''}${hasInteractive ? ', interactive' : ''}`} onPress={() => { if (p.id !== currentPageId) animateTurn(index > currentIndex ? 1 : -1, p.id); }}
              style={[styles.pageChip, { borderColor: active ? c.gold : c.line, backgroundColor: active ? c.panelAlt : c.panel }]}>
              <Text variant="caption" weight="semibold" color={active ? c.gold : c.ink} numberOfLines={1}>{index + 1}. {p.name}{p.bookmarked ? ' ★' : ''}</Text>
              <Text variant="caption" color={c.muted}>{hasInteractive ? 'interactive page' : 'page'}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Surface tone="surface" style={[styles.stage, { backgroundColor: c.panelAlt, borderColor: c.line }]}>
        <Animated.View style={{ opacity: fade, transform: [{ translateX: translate }], alignItems: 'center', gap: space.xs }}>
          <CreativePageView document={document} page={page} width={Math.min(360, 300)} interactive onInteractivePress={(press) => handleInteractive(press.element, press.layerId)} />
          <Text variant="caption" color={c.muted} center style={{ maxWidth: 340 }}>{pagePlan.transition.label} · {pagePlan.transitionDurationMs > 0 ? `${pagePlan.transitionDurationMs} ms transition` : 'instant static presentation'} · {pagePlan.animations.length} layer animation{pagePlan.animations.length === 1 ? '' : 's'}</Text>
        </Animated.View>
        <Row style={{ justifyContent: 'space-between', marginTop: space.sm }}>
          <Button size="sm" variant="outline" icon="chevron-back-outline" label="Previous page" disabled={currentIndex <= 0} onPress={() => turn(-1)} />
          <Row gap={4}>
            <IconButton icon="chevron-back-outline" label="Previous page" size={36} disabled={currentIndex <= 0} onPress={() => turn(-1)} />
            <IconButton icon="chevron-forward-outline" label="Next page" size={36} disabled={currentIndex >= document.pages.length - 1} onPress={() => turn(1)} />
          </Row>
          <Button size="sm" icon="chevron-forward-outline" label="Next page" disabled={currentIndex >= document.pages.length - 1} onPress={() => turn(1)} />
        </Row>
      </Surface>

      {pagePlan.interactiveObjects.length > 0 ? (
        <StudioSection title="On this page" subtitle="Tap interactive objects on the page, or use these labelled buttons.">
          <Row wrap gap={space.xs}>
            {pagePlan.interactiveObjects.map((obj) => {
              const layer = page.layers.find((l) => l.id === obj.layerId);
              const element = layer?.element?.type === 'interactive' ? layer.element : null;
              return (
                <Button key={obj.layerId} size="sm" variant="outline" icon={obj.type === 'envelope' ? 'mail-outline' : obj.type === 'sealed_capsule' ? 'lock-closed-outline' : obj.type === 'voice_note' ? 'mic-outline' : obj.type === 'film_frame' ? 'film-outline' : obj.type === 'postcard' ? 'albums-outline' : 'flower-outline'}
                  label={obj.title} onPress={() => { if (element) handleInteractive(element, obj.layerId); }} />
              );
            })}
          </Row>
          <Text variant="caption" color={c.muted}>{plan.accessibilitySummary}</Text>
        </StudioSection>
      ) : null}

      <PrivacyNote>Static reading shows every element immediately with readable labels. Page animations are gentle and never required to understand content; reduced-motion settings are respected.</PrivacyNote>

      <Sheet visible={Boolean(reveal)} title={reveal?.element.title ?? 'Interactive keepsake'} onClose={() => setReveal(null)}>
        {reveal ? (
          <Stack gap={space.md}>
            <Text variant="label" color={c.gold}>{reveal.element.interactiveType.replaceAll('_', ' ').toUpperCase()}</Text>
            {reveal.element.revealText ? <Surface tone="surface" style={{ borderColor: c.line }}><Text variant="editorial" color={c.ink} style={{ fontSize: 21, lineHeight: 28 }}>{reveal.element.revealText}</Text></Surface> : (
              <Notice tone="info">Nothing is hidden inside this object yet. Its label and accessibility description remain readable in static mode.</Notice>
            )}
            {reveal.element.interactiveType === 'voice_note' && reveal.element.refs.voiceMediaId ? (
              <MemoryVoicePlayer mediaId={reveal.element.refs.voiceMediaId} label={reveal.element.title} />
            ) : null}
            {reveal.element.interactiveType === 'film_frame' && reveal.element.refs.mediaId ? (
              <MemoryVideoPlayer mediaId={reveal.element.refs.mediaId} label={reveal.element.title} />
            ) : null}
            {reveal.element.interactiveType === 'expandable_photo' && reveal.element.refs.mediaId ? (
              <View style={styles.revealPhoto}><MemoryImage mediaId={reveal.element.refs.mediaId} variant="gallery" style={styles.revealPhotoFill} label={reveal.element.title} /></View>
            ) : null}
            {reveal.element.interactiveType === 'memory_ticket' && reveal.element.refs.memoryId ? (
              <Button icon="bookmark-outline" label="Open this memory" onPress={() => { const id = reveal.element.refs.memoryId!; setReveal(null); router.push({ pathname: '/memories/memory', params: { id } }); }} />
            ) : null}
            {reveal.element.interactiveType === 'sealed_capsule' ? <Notice tone="warning">Sealed contents are never included here and are only available from the Time Capsule screen after the server confirms the opening date.</Notice> : null}
            <Text variant="caption" color={c.muted}>Accessibility label: {reveal.element.accessibilityLabel}</Text>
            <Button variant="outline" label="Close" onPress={() => setReveal(null)} />
          </Stack>
        ) : null}
      </Sheet>
    </Stack>
  );
}

function BookRow({ book, onPress }: { book: CreativeProjectSummaryDto; onPress: () => void }) {
  const c = useStudioColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Read ${book.title}`} onPress={onPress} style={[styles.bookRow, { borderColor: c.line, backgroundColor: c.panel }]}>
      <View style={[styles.bookIcon, { backgroundColor: c.panelAlt }]}><Icon name="book-outline" size={21} color={c.gold} /></View>
      <Stack gap={1} style={{ flex: 1 }}>
        <Text variant="caption" weight="semibold" color={c.ink}>{book.title}</Text>
        <Text variant="caption" color={c.muted}>{book.kind.replaceAll('_', ' ')} · {book.pageCount} page{book.pageCount === 1 ? '' : 's'} · {book.visibility === 'shared' ? 'Shared' : 'Private'}{book.mine ? '' : ' · by spouse'}</Text>
      </Stack>
      <Icon name="chevron-forward" size={18} color={c.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  pageChip: { borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: space.sm, paddingVertical: 6, minWidth: 112 },
  stage: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, alignItems: 'stretch' },
  revealPhoto: { width: '100%', aspectRatio: 4 / 5, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#E9DFD3' },
  revealPhotoFill: { width: '100%', height: '100%' },
  bookRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.sm },
  bookIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
