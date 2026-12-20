/** Creative Studio editorial dashboard: continue editing, create from anything, templates, films and exports. */
import {
  buildMagicLayout, collageLayoutToDocument, createBlankLayer, createPhotoElement, createTextElement, fromScrapbookDocument, layoutToLayers, normalizeCreativeDocument,
  type CreativeDocument, type CreativeDocumentKind, type LayoutPhotoInput, type MagicStyle,
} from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import type { AlbumDto, CreativeTemplateDto, MemoryDto, ScrapbookSummaryDto } from '@noor-together/types';
import { Button, Chip, Dialog, Icon, Loading, Row, Segmented, Select, Sheet, Stack, Surface, Text, TextField, useToast } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import { downloadAndShareMedia } from '../memories/shared';
import { CREATIVE_KIND_LABEL, EmptyStudio, Notice, PrivacyNote, ProjectCard, StudioHero, StudioSection, TemplateCard, useStudioColors } from './shared';

const KIND_BY_CATEGORY: Record<string, CreativeDocumentKind> = {
  scrapbook_page: 'scrapbook', scrapbook_cover: 'scrapbook', collage: 'collage', wedding: 'poster', anniversary: 'poster', love_card: 'card',
  ramadan: 'card', eid: 'card', travel: 'travel_journal', invitation: 'invitation', annual_recap: 'poster', gift: 'gift',
};

const TEMPLATE_FILTERS: Array<{ key: string; label: string }> = [
  { key: '', label: 'Featured' }, { key: 'scrapbook_page', label: 'Scrapbook pages' }, { key: 'collage', label: 'Collages' }, { key: 'love_card', label: 'Animated cards' },
  { key: 'wedding', label: 'Wedding' }, { key: 'anniversary', label: 'Anniversary' }, { key: 'ramadan', label: 'Ramadan' }, { key: 'eid', label: 'Eid' },
  { key: 'travel', label: 'Travel' }, { key: 'invitation', label: 'Invitations' }, { key: 'film', label: 'Films' }, { key: 'gift', label: 'Gifts' },
];

const QUICK_ACTIONS: Array<{ key: string; label: string; icon: string; body: string; route?: string; action?: 'blank' | 'book' }> = [
  { key: 'collage', label: 'Photo Collage', icon: 'grid-outline', body: 'Choose photos and generate a beautiful layout.', route: '/memories/collage-studio' },
  { key: 'blank', label: 'Blank Canvas', icon: 'add-outline', body: 'Start with an empty professional canvas.', action: 'blank' },
  { key: 'book', label: 'Interactive Book', icon: 'book-outline', body: 'Animated pages, envelopes and hidden notes.', action: 'book' },
  { key: 'film', label: 'Memory Film', icon: 'film-outline', body: 'Cinematic films with timeline and MP4 export.', route: '/memories/film-studio' },
  { key: 'print', label: 'Print Studio', icon: 'print-outline', body: 'A4, Letter and photo books as printable PDF.', route: '/memories/print-studio' },
  { key: 'card', label: 'Animated Card', icon: 'heart-outline', body: 'Pressure-free love, gratitude and Eid cards.', route: '/memories/love-cards' },
  { key: 'invite', label: 'Invitation', icon: 'mail-outline', body: 'Nikah, wedding and gathering invitations.', route: '/memories/invitations' },
  { key: 'gift', label: 'Digital Gift', icon: 'gift-outline', body: 'A box of memories, bouquet or letter collection.', route: '/memories/digital-gifts' },
];

export function CreativeStudioDashboardScreen() {
  const c = useStudioColors();
  const toast = useToast();
  const me = useMe().data;
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(params.category ?? '');
  const [savedOnly, setSavedOnly] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [blankOpen, setBlankOpen] = useState(false);
  const [blankTitle, setBlankTitle] = useState('Untitled design');
  const [blankKind, setBlankKind] = useState<CreativeDocumentKind>('scrapbook');
  const [blankVisibility, setBlankVisibility] = useState<'private' | 'shared'>('private');
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sourceKind, setSourceKind] = useState<'memory' | 'album' | 'milestone' | 'scrapbook'>('memory');

  const templates = useQuery({ queryKey: ['creative', 'templates', category, savedOnly], queryFn: () => api.creative.templates.list({ category: category || undefined, favorite: savedOnly ? '1' : undefined, limit: 24, sort: 'featured' }) });
  const savedTemplates = useQuery({ queryKey: ['creative', 'templates', 'saved-count'], queryFn: () => api.creative.templates.list({ favorite: '1', limit: 8 }) });
  const projects = useQuery({ queryKey: ['creative', 'projects'], queryFn: () => api.creative.projects.list({ limit: 12, sort: 'recent' }) });
  const exportsQuery = useQuery({ queryKey: ['creative', 'exports', 'artifacts'], queryFn: () => api.creative.exports.artifacts({ limit: 8 }) });
  const memories = useQuery({ queryKey: ['memories', 'list', 'creative-source'], queryFn: () => api.memories.list({ limit: 30 }), enabled: sourceOpen && sourceKind === 'memory' });
  const albums = useQuery({ queryKey: ['memories', 'albums', 'creative-source'], queryFn: () => api.memories.albums().list(), enabled: sourceOpen && sourceKind === 'album' });
  const milestones = useQuery({ queryKey: ['memories', 'milestones', 'creative-source'], queryFn: () => api.memories.milestones({}), enabled: sourceOpen && sourceKind === 'milestone' });
  const scrapbooks = useQuery({ queryKey: ['memories', 'scrapbooks', 'creative-source'], queryFn: () => api.memories.scrapbooks().list(), enabled: sourceOpen && sourceKind === 'scrapbook' });

  const refresh = useCallback(async () => {
    await Promise.all([projects.refetch(), exportsQuery.refetch(), templates.refetch(), savedTemplates.refetch()]);
  }, [projects, exportsQuery, templates, savedTemplates]);

  const createBlank = async (kind = blankKind, title = blankTitle, visibility = blankVisibility) => {
    if (!title.trim()) { toast({ message: 'Give your project a title.', tone: 'error' }); return; }
    setBusy('blank');
    try {
      const project = await api.creative.projects.create({ title: title.trim(), kind, visibility, sourceType: 'blank' });
      setBlankOpen(false); setSourceOpen(false);
      await refresh();
      router.push({ pathname: '/memories/creative-editor', params: { id: project.id } });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const startInteractiveBook = async () => {
    setBusy('book');
    try {
      const cover = createPhotoElement(null, { transform: { x: 0.12, y: 0.1, width: 0.76, height: 0.5, rotation: 0 }, maskKey: 'arch', frameKey: 'frame-arch', caption: 'Cover photograph' });
      const title = createTextElement('Our Memory Book', { transform: { x: 0.12, y: 0.66, width: 0.76, height: 0.12, rotation: 0 }, style: { fontSize: 30, align: 'center', color: '#392330' } });
      const message = createTextElement('A book of moments chosen by us.', { transform: { x: 0.14, y: 0.79, width: 0.72, height: 0.1, rotation: 0 }, style: { fontSize: 15, align: 'center', color: '#7C6A60' } });
      const doc = normalizeCreativeDocument({
        schemaVersion: 2, kind: 'memory_book', title: 'Our Memory Book', canvas: { presetKey: 'scrapbook', width: 360, height: 480 },
        pages: [
          { id: 'cover', name: 'Cover', background: { type: 'paper', color: '#FAF3EA', paperKey: 'paper-champagne' }, transitionKey: 'paper-page-turn', interactive: true, layers: [createBlankLayer(cover, 'Cover photograph'), createBlankLayer(title, 'Book title'), createBlankLayer(message, 'Book note')] },
          { id: 'story', name: 'Our story', background: { type: 'paper', color: '#FFFDF8', paperKey: 'paper-cotton-rag' }, transitionKey: 'paper-page-turn', interactive: true, layers: [createBlankLayer(createTextElement('Write your first page…', { transform: { x: 0.12, y: 0.2, width: 0.76, height: 0.4, rotation: 0 }, style: { fontSize: 20, align: 'center', lineHeight: 1.5 } }), 'Story text')] },
        ],
      }).document;
      const project = await api.creative.projects.create({ title: 'Our Memory Book', kind: 'memory_book', visibility: blankVisibility, sourceType: 'blank', document: doc });
      await refresh();
      router.push({ pathname: '/memories/creative-editor', params: { id: project.id } });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const useTemplate = async (template: CreativeTemplateDto) => {
    if (template.category === 'film') { router.push({ pathname: '/memories/film-studio', params: { template: template.key } }); return; }
    setBusy(template.key);
    try {
      const kind = KIND_BY_CATEGORY[template.category] ?? 'scrapbook';
      const visibility = template.category === 'love_card' || template.category === 'gift' ? 'shared' : blankVisibility;
      const project = await api.creative.projects.create({ title: template.title, kind, visibility, templateKey: template.key, templateVersion: template.version, sourceType: 'template' });
      await refresh();
      if (template.category === 'gift' || template.category === 'love_card') router.push({ pathname: '/memories/creative-editor', params: { id: project.id } });
      else router.push({ pathname: '/memories/creative-editor', params: { id: project.id } });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const createFromMemory = async (memory: MemoryDto) => {
    setBusy('source');
    try {
      const media = memory.coverMediaId ?? memory.media.find((m) => m.kind === 'image')?.id ?? null;
      const date = memory.happenedOn;
      const doc = buildScrapbookFromBase(memory.title, media, memory.description ?? null, date);
      const project = await api.creative.projects.create({ title: `${memory.title} — scrapbook page`, kind: 'scrapbook', visibility: blankVisibility, sourceType: 'memory', sourceId: memory.id, document: doc });
      setSourceOpen(false); await refresh();
      router.push({ pathname: '/memories/creative-editor', params: { id: project.id } });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const createFromAlbum = async (album: AlbumDto) => {
    setBusy('source');
    try {
      const detail = await api.memories.albums().get(album.id);
      const media = detail.items.slice(0, 6).filter((item) => item.asset.kind === 'image');
      if (!media.length) { toast({ message: 'Add photographs to this album first.', tone: 'error' }); setBusy(null); return; }
      const photos: LayoutPhotoInput[] = media.map((item) => ({ id: item.mediaId, width: item.asset.width ?? 1200, height: item.asset.height ?? 1600, focalPoint: { x: 0.5, y: 0.5 } }));
      const layout = buildMagicLayout({ style: media.length >= 5 ? 'editorial' : 'gallery_grid', photos, count: media.length, aspect: '4:5', includeText: true, text: { title: album.name, date: new Date(album.createdAt).toISOString().slice(0, 10) } });
      const doc = createDocFromLayout(album.name, layout, media.map((m) => m.mediaId), 'collage');
      const project = await api.creative.projects.create({ title: `${album.name} — collage`, kind: 'collage', visibility: blankVisibility, sourceType: 'album', sourceId: album.id, document: doc });
      setSourceOpen(false); await refresh();
      router.push({ pathname: '/memories/creative-editor', params: { id: project.id } });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const createFromMilestone = async (milestone: { id: string; title: string; happenedOn: string; description?: string | null; category: string }) => {
    setBusy('source');
    try {
      const doc = normalizeCreativeDocument({
        schemaVersion: 2, kind: 'timeline_poster', title: milestone.title, canvas: { presetKey: 'portrait', width: 360, height: 450 },
        pages: [{ id: 'page', name: 'Milestone', background: { type: 'paper', color: '#FAF3EA', paperKey: 'paper-champagne' }, layers: [
          createBlankLayer(createTextElement(milestone.happenedOn, { transform: { x: 0.16, y: 0.16, width: 0.68, height: 0.06, rotation: 0 }, style: { fontSize: 12, align: 'center', color: '#A4803F', letterSpacing: 2.5, fontKey: 'jakarta' } }), 'Date'),
          createBlankLayer(createTextElement(milestone.title, { transform: { x: 0.1, y: 0.28, width: 0.8, height: 0.2, rotation: 0 }, style: { fontSize: 34, align: 'center', lineHeight: 1.12 } }), 'Milestone title'),
          createBlankLayer(createTextElement(milestone.description?.trim() || 'A moment we chose to remember.', { transform: { x: 0.16, y: 0.56, width: 0.68, height: 0.22, rotation: 0 }, style: { fontSize: 17, align: 'center', lineHeight: 1.55, color: '#624B43' } }), 'Milestone note'),
        ] }],
      }).document;
      const project = await api.creative.projects.create({ title: milestone.title, kind: 'timeline_poster', visibility: blankVisibility, sourceType: 'milestone', sourceId: milestone.id, document: doc });
      setSourceOpen(false); await refresh();
      router.push({ pathname: '/memories/creative-editor', params: { id: project.id } });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const createFromScrapbook = async (book: ScrapbookSummaryDto) => {
    setBusy('source');
    try {
      const detail = await api.memories.scrapbooks().get(book.id);
      const first = detail.pages[0];
      const legacy = fromScrapbookDocument(first?.document as never, { title: `${book.title} — remodel`, kind: 'scrapbook' });
      const project = await api.creative.projects.create({ title: `${book.title} — remodel`, kind: 'scrapbook', visibility: blankVisibility, sourceType: 'scrapbook', sourceId: book.id, document: legacy });
      setSourceOpen(false); await refresh();
      router.push({ pathname: '/memories/creative-editor', params: { id: project.id } });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const recentProjects = projects.data?.items ?? [];
  const savedCount = savedTemplates.data?.total ?? 0;

  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow={me?.couple ? 'CREATIVE STUDIO' : 'CREATIVE STUDIO'} title="Turn your memories into something you can hold." body="Scrapbooks, collages, cinematic films, animated cards, invitations, gifts and printable books — designed privately, rendered on your device.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" icon="add-circle-outline" label="Start blank" onPress={() => setBlankOpen(true)} />
          <Button size="sm" variant="secondary" icon="images-outline" label="Choose photographs" onPress={() => router.push('/memories/collage-studio')} />
          <Button size="sm" variant="outline" icon="film-outline" label="Create a memory film" onPress={() => router.push('/memories/film-studio')} />
        </Row>
      </StudioHero>

      <StudioSection title="Continue creating" subtitle="Your private and shared projects live here.">
        {recentProjects.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4 }}>
            {recentProjects.map((project) => (
              <ProjectCard key={project.id} project={project} onPress={() => router.push({ pathname: '/memories/creative-editor', params: { id: project.id } })} />
            ))}
          </ScrollView>
        ) : (
          <EmptyStudio icon="color-palette-outline" title="Your studio is ready" body="Begin from a blank canvas, choose photographs for an automatic collage, or open a luxurious template." action="Start blank" onAction={() => setBlankOpen(true)} />
        )}
        {recentProjects.length ? <Button size="sm" variant="outline" icon="albums-outline" label="All projects & folders" onPress={() => router.push({ pathname: '/memories/creative-editor', params: { library: '1' } })} /> : null}
      </StudioSection>

      <StudioSection title="Create a design" subtitle="Pick a starting point — the studio stays simple until you need advanced controls.">
        <View style={styles.quickGrid}>
          {QUICK_ACTIONS.map((action) => (
            <Pressable
              key={action.key} accessibilityRole="button" accessibilityLabel={`${action.label}: ${action.body}`}
              onPress={() => { if (action.route) router.push(action.route as never); else if (action.action === 'book') void startInteractiveBook(); else setBlankOpen(true); }}
              style={[styles.quickCard, { backgroundColor: c.panel, borderColor: c.line }]}
            >
              <View style={[styles.quickIcon, { backgroundColor: c.panelAlt }]}><Icon name={action.icon} size={21} color={c.gold} /></View>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="cardTitle" color={c.ink}>{action.label}</Text>
                <Text variant="caption" color={c.muted} numberOfLines={2}>{action.body}</Text>
              </Stack>
              <Icon name="chevron-forward" size={16} color={c.muted} />
            </Pressable>
          ))}
        </View>
        <Row wrap gap={space.xs}>
          <Chip label="Start from a memory" selected={false} onPress={() => { setSourceKind('memory'); setSourceOpen(true); }} />
          <Chip label="From an album" selected={false} onPress={() => { setSourceKind('album'); setSourceOpen(true); }} />
          <Chip label="From a milestone" selected={false} onPress={() => { setSourceKind('milestone'); setSourceOpen(true); }} />
          <Chip label="Remodel a scrapbook" selected={false} onPress={() => { setSourceKind('scrapbook'); setSourceOpen(true); }} />
        </Row>
      </StudioSection>

      <StudioSection title="Featured templates" subtitle="Original NOOR designs with recorded provenance and licence." action={savedCount ? `Saved (${savedCount})` : undefined} onAction={() => setSavedOnly((v) => !v)}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
          {TEMPLATE_FILTERS.map((filter) => <Chip key={filter.key || 'featured'} label={filter.label} selected={category === filter.key} onPress={() => { setCategory(filter.key); setSavedOnly(false); }} />)}
          <Chip label={savedOnly ? 'Saved only ✓' : 'Saved templates'} selected={savedOnly} onPress={() => setSavedOnly((v) => !v)} />
        </ScrollView>
        {templates.isLoading ? <Loading layout="cards" /> : templates.isError ? (
          <Notice tone="warning">Templates could not be loaded. Check your connection and try again.</Notice>
        ) : (templates.data?.items.length ?? 0) === 0 ? (
          <EmptyStudio icon="bookmark-outline" title={savedOnly ? 'No saved templates yet' : 'No templates in this filter'} body={savedOnly ? 'Tap the heart on any template to save it for later.' : 'Try another category to explore the library.'} />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4 }}>
            {(templates.data?.items ?? []).map((template) => (
              <TemplateCard key={template.key} template={template} onPress={() => void useTemplate(template)} />
            ))}
          </ScrollView>
        )}
        {busy && busy !== 'blank' && busy !== 'source' && busy !== 'book' ? <Text variant="caption" color={c.gold}>Preparing your project…</Text> : null}
      </StudioSection>

      <StudioSection title="Memory films & studios" subtitle="Cinematic storyboards assembled automatically from what you select.">
        <View style={styles.quickGrid}>
          {[
            ['/memories/film-studio', 'film-outline', 'Memory Film Studio', 'Anniversary, wedding, travel, Ramadan, Eid and annual recap films.'],
            ['/memories/print-studio', 'print-outline', 'Print Studio', 'A4, US Letter and square books as print-ready PDFs.'],
            ['/memories/memory-room', 'home-outline', 'Memory Room', 'A miniature private museum of the memories you share.'],
            ['/memories/virtual-cinema', 'videocam-outline', 'Virtual Cinema', 'Watch a saved film together in sync, from two devices.'],
            ['/memories/memory-globe', 'earth-outline', 'Memory Globe', 'A lightweight globe of places you explicitly selected.'],
            ['/memories/memory-book', 'book-outline', 'Read a Memory Book', 'Animated pages, envelopes, voice notes and hidden notes.'],
          ].map(([route, icon, title, body]) => (
            <Pressable key={route} accessibilityRole="button" accessibilityLabel={`${title}: ${body}`} onPress={() => router.push(route as never)} style={[styles.quickCard, { backgroundColor: c.panel, borderColor: c.line }]}>
              <View style={[styles.quickIcon, { backgroundColor: c.panelAlt }]}><Icon name={icon!} size={21} color={c.gold} /></View>
              <Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle" color={c.ink}>{title}</Text><Text variant="caption" color={c.muted} numberOfLines={2}>{body}</Text></Stack>
              <Icon name="chevron-forward" size={16} color={c.muted} />
            </Pressable>
          ))}
        </View>
        <Row wrap gap={space.xs}>
          {([['love-cards', 'Animated cards'], ['invitations', 'Invitations'], ['digital-gifts', 'Digital gifts']] as const).map(([key, label]) => (
            <Button key={key} size="sm" variant="outline" label={label} onPress={() => router.push(`/memories/${key}` as never)} />
          ))}
        </Row>
      </StudioSection>

      <StudioSection title="Recent exports" subtitle="Files you exported, ready to download or share.">
        {(exportsQuery.data?.items ?? []).length === 0 ? (
          <Notice tone="info">No exports yet. Export a collage, PDF book, film or JSON manifest and it will appear here.</Notice>
        ) : (
          <Stack gap={space.xs}>
            {(exportsQuery.data?.items ?? []).map((file) => (
              <Surface key={file.id} tone="surface" style={[styles.exportRow, { backgroundColor: c.panel, borderColor: c.line }]}>
                <Icon name={file.format === 'pdf' ? 'document-text-outline' : file.format === 'mp4' ? 'videocam-outline' : file.format === 'json' ? 'code-slash-outline' : 'image-outline'} size={20} color={c.gold} />
                <Stack gap={1} style={{ flex: 1 }}>
                  <Text variant="caption" weight="semibold" color={c.ink} numberOfLines={1}>{file.title}</Text>
                  <Text variant="caption" color={c.muted}>{file.format.toUpperCase()} · {file.pageCount} page{file.pageCount === 1 ? '' : 's'} · {Math.max(1, Math.round(file.bytes / 1024))} KB</Text>
                </Stack>
                {file.mediaId ? <Button size="sm" variant="outline" label="Download" onPress={() => void downloadAndShareMedia(file.mediaId!, file.mime ?? 'application/octet-stream', file.title).catch(() => toast({ message: 'That export is no longer available.', tone: 'error' }))} /> : null}
              </Surface>
            ))}
          </Stack>
        )}
      </StudioSection>

      <PrivacyNote>Creative Studio projects are private by default. Templates and assets are original NOOR work; photographs stay in your authorized private storage and ordinary editing never leaves your device.</PrivacyNote>

      <Sheet visible={blankOpen} title="Start a blank canvas" subtitle="You can change the size, layers and style once inside the editor." onClose={() => setBlankOpen(false)} footer={<Button label="Create project" loading={busy === 'blank'} onPress={() => void createBlank()} />}>
        <Stack gap={space.md}>
          <TextField label="Project title" value={blankTitle} onChangeText={setBlankTitle} maxLength={160} placeholder="Our next chapter" />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Design type</Text>
            <Row wrap gap={space.xs}>
              {(['scrapbook', 'collage', 'card', 'invitation', 'poster', 'memory_book', 'travel_journal', 'printable', 'gift'] as CreativeDocumentKind[]).map((kind) => (
                <Chip key={kind} label={CREATIVE_KIND_LABEL[kind] ?? kind} selected={blankKind === kind} onPress={() => setBlankKind(kind)} />
              ))}
            </Row>
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Who can see it?</Text>
            <Segmented value={blankVisibility} onChange={(v) => setBlankVisibility(v as 'private' | 'shared')} label="Project visibility" options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: 'Share with spouse' }]} />
          </Stack>
        </Stack>
      </Sheet>

      <Sheet visible={sourceOpen} title={`Start from ${sourceKind}`} subtitle="Only content you can already access is shown." onClose={() => setSourceOpen(false)}>
        <Stack gap={space.md}>
          <Segmented value={sourceKind} onChange={(v) => setSourceKind(v as typeof sourceKind)} label="Starting source" options={[{ value: 'memory', label: 'Memory' }, { value: 'album', label: 'Album' }, { value: 'milestone', label: 'Milestone' }, { value: 'scrapbook', label: 'Scrapbook' }]} />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Visibility</Text>
            <Segmented value={blankVisibility} onChange={(v) => setBlankVisibility(v as 'private' | 'shared')} label="Project visibility" options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: 'Share with spouse' }]} />
          </Stack>
          {sourceKind === 'memory' ? (memories.isLoading ? <Loading /> : (memories.data?.items ?? []).length === 0 ? <Text variant="small" color={c.muted}>Add a memory first.</Text> : (memories.data?.items ?? []).map((m) => (
            <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Start from memory ${m.title}`} disabled={busy !== null} onPress={() => void createFromMemory(m)} style={[styles.sourceRow, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Icon name="bookmark-outline" size={18} color={c.gold} /><Stack gap={1} style={{ flex: 1 }}><Text variant="caption" weight="semibold" color={c.ink}>{m.title}</Text><Text variant="caption" color={c.muted}>{m.happenedOn} · {m.media.length} media</Text></Stack><Icon name="chevron-forward" size={16} color={c.muted} />
            </Pressable>
          ))) : null}
          {sourceKind === 'album' ? (albums.isLoading ? <Loading /> : (albums.data?.items ?? []).length === 0 ? <Text variant="small" color={c.muted}>Create an album first.</Text> : (albums.data?.items ?? []).map((a) => (
            <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={`Start from album ${a.name}`} disabled={busy !== null} onPress={() => void createFromAlbum(a)} style={[styles.sourceRow, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Icon name="images-outline" size={18} color={c.gold} /><Stack gap={1} style={{ flex: 1 }}><Text variant="caption" weight="semibold" color={c.ink}>{a.name}</Text><Text variant="caption" color={c.muted}>{a.mediaCount} items</Text></Stack><Icon name="chevron-forward" size={16} color={c.muted} />
            </Pressable>
          ))) : null}
          {sourceKind === 'milestone' ? (milestones.isLoading ? <Loading /> : (milestones.data?.items ?? []).length === 0 ? <Text variant="small" color={c.muted}>Add a milestone in Our Story first.</Text> : (milestones.data?.items ?? []).map((m) => (
            <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Start from milestone ${m.title}`} disabled={busy !== null} onPress={() => void createFromMilestone(m)} style={[styles.sourceRow, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Icon name="git-commit-outline" size={18} color={c.gold} /><Stack gap={1} style={{ flex: 1 }}><Text variant="caption" weight="semibold" color={c.ink}>{m.title}</Text><Text variant="caption" color={c.muted}>{m.happenedOn}</Text></Stack><Icon name="chevron-forward" size={16} color={c.muted} />
            </Pressable>
          ))) : null}
          {sourceKind === 'scrapbook' ? (scrapbooks.isLoading ? <Loading /> : (scrapbooks.data?.items ?? []).length === 0 ? <Text variant="small" color={c.muted}>Create a scrapbook first.</Text> : (scrapbooks.data?.items ?? []).map((b) => (
            <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`Remodel scrapbook ${b.title}`} disabled={busy !== null} onPress={() => void createFromScrapbook(b)} style={[styles.sourceRow, { borderColor: c.line, backgroundColor: c.panel }]}>
              <Icon name="book-outline" size={18} color={c.gold} /><Stack gap={1} style={{ flex: 1 }}><Text variant="caption" weight="semibold" color={c.ink}>{b.title}</Text><Text variant="caption" color={c.muted}>{b.pageCount} pages</Text></Stack><Icon name="chevron-forward" size={16} color={c.muted} />
            </Pressable>
          ))) : null}
        </Stack>
      </Sheet>
    </Stack>
  );
}

function buildScrapbookFromBase(title: string, mediaId: string | null, body: string | null, date: string): CreativeDocument {
  const photo = createPhotoElement(mediaId, { transform: { x: 0.07, y: 0.07, width: 0.86, height: 0.58, rotation: 0 }, maskKey: 'arch', frameKey: 'frame-arch', caption: body?.slice(0, 90) ?? null });
  const heading = createTextElement(title, { transform: { x: 0.1, y: 0.7, width: 0.8, height: 0.12, rotation: 0 }, style: { fontSize: 28, align: 'center', color: '#392330', lineHeight: 1.15 } });
  const caption = createTextElement(body?.trim() || 'A memory we chose to keep.', { transform: { x: 0.14, y: 0.82, width: 0.72, height: 0.1, rotation: 0 }, style: { fontSize: 14, align: 'center', color: '#7C6A60', lineHeight: 1.4 } });
  return normalizeCreativeDocument({
    schemaVersion: 2, kind: 'scrapbook', title, canvas: { presetKey: 'scrapbook', width: 360, height: 480 },
    pages: [{ id: 'page-1', name: 'Memory', background: { type: 'paper', color: '#FAF3EA', paperKey: 'paper-champagne' }, layers: [
      createBlankLayer(photo, 'Memory photograph'), createBlankLayer(heading, 'Memory title'),
      createBlankLayer(caption, 'Memory words'),
      createBlankLayer(createTextElement(date, { transform: { x: 0.24, y: 0.63, width: 0.52, height: 0.045, rotation: 0 }, style: { fontSize: 11, align: 'center', color: '#A4803F', letterSpacing: 2, fontKey: 'jakarta' } }), 'Date'),
    ] }],
  }).document;
}

function createDocFromLayout(title: string, layout: ReturnType<typeof buildMagicLayout>, mediaIds: string[], kind: CreativeDocumentKind): CreativeDocument {
  return normalizeCreativeDocument({
    schemaVersion: 2, kind, title, canvas: { presetKey: 'portrait', width: 360, height: 450 },
    pages: [{ id: 'page-1', name: layout.title, background: { type: 'paper', color: '#FAF3EA', paperKey: layout.backgroundKey }, layers: layoutToLayers(layout, mediaIds, { title, date: new Date().toISOString().slice(0, 10) }) }],
  }).document;
}

const styles = StyleSheet.create({
  quickGrid: { gap: space.xs },
  quickCard: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.sm },
  quickIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  exportRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.sm },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space.sm },
});

