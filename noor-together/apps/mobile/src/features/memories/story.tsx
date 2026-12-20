/** Our Story timeline, Our Firsts and the customizable Wedding & Nikah Book. */
import { memoriesCollections, radius, space } from '@noor-together/design-tokens';
import type { MilestoneDto, TimelineEntryDto, WeddingBookSectionDto } from '@noor-together/types';
import {
  Button, Chip, DateField, Dialog, ErrorState, Icon, IconButton, Loading, MemoryMotif, Row, Segmented, Sheet, Stack, Surface, Text, TextField, Toggle,
  useToast,
} from '@noor-together/ui';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { dayLabel, downloadAndShareMedia, MemoriesHero, MemoryImage, M, pickAndUploadImage, PrivacyNote, useInvalidateMemories, useMemorialColors, useMemoryQuery } from './shared';
import { BookCoverArt } from './scrapbook';

const MILESTONE_CATEGORIES: Array<{ value: string; label: string }> = [
  { value: 'first_meeting', label: 'First meeting' }, { value: 'engagement', label: 'Engagement' }, { value: 'nikah', label: 'Nikah' },
  { value: 'wedding', label: 'Wedding' }, { value: 'first_home', label: 'First home' }, { value: 'first_trip', label: 'First trip' },
  { value: 'first_ramadan', label: 'First Ramadan together' }, { value: 'first_eid', label: 'First Eid together' }, { value: 'graduation', label: 'Graduation' },
  { value: 'career', label: 'Career milestone' }, { value: 'hajj', label: 'Hajj' }, { value: 'umrah', label: 'Umrah' }, { value: 'family', label: 'Family milestone' },
  { value: 'anniversary', label: 'Anniversary' }, { value: 'custom', label: 'Custom milestone' },
];
const ILLUSTRATIONS = ['lantern', 'rose', 'arch', 'anniversary-rings', 'crescent', 'botanical-sprig', 'travel-compass', 'geometric-star'];

interface MilestoneDraft { id?: string; title: string; category: string; customCategory: string; happenedOn: string | null; description: string; isFirst: boolean; isVisible: boolean; illustrationKey: string; mediaIds: string[]; }

function emptyMilestone(): MilestoneDraft {
  return { title: '', category: 'custom', customCategory: '', happenedOn: null, description: '', isFirst: false, isVisible: true, illustrationKey: 'lantern', mediaIds: [] };
}

export function StoryScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const timeline = useMemoryQuery(['timeline'], () => api.memories.timeline());
  const [year, setYear] = useState<number | 'all'>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState<MilestoneDraft>(emptyMilestone());
  const [busy, setBusy] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [reorder, setReorder] = useState(false);
  const [uploading, setUploading] = useState(false);

  if (timeline.isLoading) return <Loading layout="cards" />;
  if (timeline.isError || !timeline.data) return <ErrorState message={errorText(timeline.error)} onRetry={() => void timeline.refetch()} />;
  const data = timeline.data;
  const items = data.items.filter((e) => year === 'all' || e.happenedOn.startsWith(String(year)));

  const openNew = () => { setDraft(emptyMilestone()); setSheetOpen(true); };
  const openEdit = (m: MilestoneDto) => {
    setDraft({ id: m.id, title: m.title, category: m.category, customCategory: m.customCategory ?? '', happenedOn: m.happenedOn, description: m.description ?? '', isFirst: m.isFirst, isVisible: m.isVisible, illustrationKey: m.illustrationKey ?? 'lantern', mediaIds: m.media.map((x) => x.id) });
    setSheetOpen(true);
  };
  const addPhoto = async () => {
    setUploading(true);
    try { const up = await pickAndUploadImage(); if (up) setDraft((d) => ({ ...d, mediaIds: [...d.mediaIds, up.id] })); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setUploading(false);
  };
  const save = async () => {
    if (!draft.title.trim()) { toast({ message: 'Give this milestone a title.', tone: 'error' }); return; }
    if (!draft.happenedOn) { toast({ message: 'Choose the date this happened.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const payload = { title: draft.title.trim(), category: draft.category, customCategory: draft.category === 'custom' ? draft.customCategory.trim() || null : null, happenedOn: draft.happenedOn, description: draft.description.trim() || null, isFirst: draft.isFirst, isVisible: draft.isVisible, illustrationKey: draft.illustrationKey, mediaIds: draft.mediaIds, coverMediaId: draft.mediaIds[0] ?? null };
      if (draft.id) await api.memories.updateMilestone(draft.id, payload);
      else await api.memories.createMilestone(payload);
      await invalidate();
      setSheetOpen(false);
      toast({ message: draft.id ? 'Milestone updated.' : 'Milestone added to Our Story.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const hide = async (m: MilestoneDto) => {
    try { await api.memories.updateMilestone(m.id, { isVisible: !m.isVisible }); await invalidate(); toast({ message: m.isVisible ? 'Hidden from the timeline.' : 'Shown on the timeline.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const remove = async () => {
    if (!deleteId) return;
    try { await api.memories.deleteMilestone(deleteId); await invalidate(); setDeleteId(null); toast({ message: 'Milestone deleted. Memories are kept.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const moveMilestone = async (m: MilestoneDto, direction: -1 | 1) => {
    const ids = data.milestones.map((x) => x.id);
    const index = ids.indexOf(m.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    try { await api.memories.reorderMilestones(ids); await invalidate(); } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };

  let lastYear = '';
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="OUR STORY" title="The story we are writing." body="Every couple writes a different story. Add only the milestones that belong to yours — nothing is assumed or filled in for you.">
        <Row gap={space.xs} wrap style={{ marginTop: space.sm }}>
          <Button size="sm" icon="add-circle-outline" label="Add a milestone" onPress={openNew} />
          <Button size="sm" variant="outline" icon="heart-outline" label="Our Firsts" onPress={() => router.push('/memories/firsts')} />
          <Button size="sm" variant="outline" icon="book-outline" label="Wedding book" onPress={() => router.push('/memories/wedding-book')} />
          <Button size="sm" variant="outline" icon="swap-vertical-outline" label={reorder ? 'Done reordering' : 'Reorder'} onPress={() => setReorder((r) => !r)} />
        </Row>
      </MemoriesHero>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingVertical: 4 }}>
        <Chip label="All years" selected={year === 'all'} onPress={() => setYear('all')} />
        {data.years.map((y) => <Chip key={y.year} label={`${y.year} (${y.count})`} selected={year === y.year} onPress={() => setYear(y.year)} />)}
      </ScrollView>
      {items.length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}>
          <MemoryMotif motif="lantern" width={70} height={70} palette={[c.paperAlt, c.rose, c.gold, c.ink]} />
          <Text variant="editorial" color={c.ink}>Your story begins wherever you choose</Text>
          <Text variant="small" color={c.inkMuted} center>Add a first meeting, an engagement, a Nikah, a first home — or any small moment that mattered.</Text>
          <Button size="sm" label="Add the first milestone" onPress={openNew} />
        </Surface>
      ) : (
        <Stack gap={space.lg}>
          {items.map((entry) => {
            const entryYear = entry.happenedOn.slice(0, 4);
            const showYear = entryYear !== lastYear;
            lastYear = entryYear;
            const milestone = data.milestones.find((m) => m.id === entry.refId);
            return (
              <Stack key={entry.id} gap={space.sm}>
                {showYear ? <Row gap={space.sm} align="center"><Text variant="editorial" color={c.gold} style={{ fontSize: 30 }}>{entryYear}</Text><View style={[styles.yearRule, { backgroundColor: c.line }]} /></Row> : null}
                <Pressable accessibilityRole="button" accessibilityLabel={entry.title} onPress={() => entry.memory ? router.push({ pathname: '/memories/memory', params: { id: entry.memory.id } }) : entry.kind === 'milestone' && milestone ? openEdit(milestone) : openNew()}
                  style={styles.timelineRow}>
                  <View style={styles.rail}>
                    <View style={[styles.dot, { backgroundColor: entry.isFirst ? c.rose : c.gold }]} />
                    <View style={[styles.line, { backgroundColor: c.line }]} />
                  </View>
                  <Surface tone="surface" style={[styles.storyCard, { borderColor: c.line }]} padded={false}>
                    {entry.coverMediaId ? <MemoryImage mediaId={entry.coverMediaId} variant="gallery" style={styles.storyImage} label={entry.title} /> : null}
                    <Stack gap={6} style={{ padding: space.md }}>
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Text variant="label" color={c.gold}>{dayLabel(entry.happenedOn).toUpperCase()} · {entry.category.replaceAll('_', ' ').toUpperCase()}</Text>
                        {entry.isFirst ? <View style={[styles.firstPill, { backgroundColor: c.rose }]}><Text variant="caption" weight="semibold" color="#FFF">A first</Text></View> : null}
                      </Row>
                      <Row gap={space.sm} align="flex-start">
                        {!entry.coverMediaId ? <MemoryMotif motif={entry.illustrationKey ?? 'lantern'} width={54} height={54} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /> : null}
                        <Stack gap={4} style={{ flex: 1 }}>
                          <Text variant="editorial" color={c.ink} style={{ fontSize: 24, lineHeight: 29 }}>{entry.title}</Text>
                          {entry.description ? <Text color={c.inkMuted} style={{ lineHeight: 22 }} numberOfLines={4}>{entry.description}</Text> : null}
                        </Stack>
                      </Row>
                      {entry.kind === 'milestone' && milestone ? (
                        <Row wrap gap={4} style={{ marginTop: space.xs }}>
                          {entry.visibility === 'shared' ? <Button size="sm" variant="outline" icon="create-outline" label="Edit" onPress={() => openEdit(milestone)} /> : null}
                          <Button size="sm" variant="outline" icon={milestone.isVisible ? 'eye-off-outline' : 'eye-outline'} label={milestone.isVisible ? 'Hide' : 'Show'} onPress={() => void hide(milestone)} />
                          {reorder ? <><IconButton icon="arrow-up-outline" label="Move earlier" size={34} onPress={() => void moveMilestone(milestone, -1)} /><IconButton icon="arrow-down-outline" label="Move later" size={34} onPress={() => void moveMilestone(milestone, 1)} /></> : null}
                          <Button size="sm" variant="outline" icon="trash-outline" label="Delete" onPress={() => setDeleteId(milestone.id)} />
                        </Row>
                      ) : null}
                    </Stack>
                  </Surface>
                </Pressable>
              </Stack>
            );
          })}
        </Stack>
      )}
      <PrivacyNote>Milestones are shared with your spouse. Hidden milestones stay in your data but leave the timeline; you can show them again whenever you wish.</PrivacyNote>

      <Sheet visible={sheetOpen} title={draft.id ? 'Edit milestone' : 'Add a milestone'} subtitle="Only add what is true for your story." onClose={() => setSheetOpen(false)}
        footer={<Button label={draft.id ? 'Save milestone' : 'Add to Our Story'} loading={busy} onPress={() => void save()} />}>
        <Stack gap={space.md}>
          <TextField label="Title" value={draft.title} onChangeText={(title) => setDraft((d) => ({ ...d, title }))} placeholder="Our Nikah" maxLength={140} />
          <TextField label="Why it matters (optional)" value={draft.description} onChangeText={(description) => setDraft((d) => ({ ...d, description }))} multiline maxLength={4000} />
          <DateField label="Date" value={draft.happenedOn} onChange={(happenedOn) => setDraft((d) => ({ ...d, happenedOn }))} />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Category</Text>
            <Row wrap gap={space.xs}>{MILESTONE_CATEGORIES.map((cat) => <Chip key={cat.value} label={cat.label} selected={draft.category === cat.value} onPress={() => setDraft((d) => ({ ...d, category: cat.value }))} />)}</Row>
          </Stack>
          {draft.category === 'custom' ? <TextField label="Custom category" value={draft.customCategory} onChangeText={(customCategory) => setDraft((d) => ({ ...d, customCategory }))} placeholder="The day we adopted our cat" maxLength={60} /> : null}
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Illustration</Text>
            <Row wrap gap={space.xs}>{ILLUSTRATIONS.map((key) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Illustration ${key}`} onPress={() => setDraft((d) => ({ ...d, illustrationKey: key }))} style={[styles.motifChoice, { borderColor: draft.illustrationKey === key ? c.rose : c.line, backgroundColor: c.paper }]}><MemoryMotif motif={key} width={44} height={44} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /></Pressable>)}</Row>
          </Stack>
          <Toggle label="Mark as one of Our Firsts" hint="Creates an illustrated card in Our Firsts." value={draft.isFirst} onChange={(isFirst) => setDraft((d) => ({ ...d, isFirst }))} />
          <Toggle label="Show on Our Story timeline" value={draft.isVisible} onChange={(isVisible) => setDraft((d) => ({ ...d, isVisible }))} />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Photographs</Text>
            <Row wrap gap={space.xs}>
              {draft.mediaIds.map((id) => <View key={id} style={{ width: 72, height: 72 }}><MemoryImage mediaId={id} variant="thumbnail" style={{ width: 72, height: 72 }} rounded label="Milestone photo" /><IconButton icon="close-circle" label="Remove photo" size={26} onPress={() => setDraft((d) => ({ ...d, mediaIds: d.mediaIds.filter((x) => x !== id) }))} /></View>)}
            </Row>
            <Button size="sm" variant="secondary" icon="image-outline" label={uploading ? 'Adding…' : 'Add photo'} loading={uploading} onPress={() => void addPhoto()} />
          </Stack>
        </Stack>
      </Sheet>
      <Dialog visible={Boolean(deleteId)} title="Delete this milestone?" body="It will be removed from Our Story and Our Firsts. Linked memories are kept." confirmLabel="Delete milestone" destructive onConfirm={() => void remove()} onClose={() => setDeleteId(null)} />
    </Stack>
  );
}

export function FirstsScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const firsts = useMemoryQuery(['firsts'], () => api.memories.firsts());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [illustration, setIllustration] = useState('lantern');
  const [busy, setBusy] = useState(false);
  const ideas = ['First conversation', 'First photograph together', 'First gift', 'First meal together', 'First journey', 'First home', 'First Ramadan together', 'First Eid together', 'First Umrah together'];

  const save = async () => {
    if (!title.trim()) { toast({ message: 'Give this first a name.', tone: 'error' }); return; }
    if (!date) { toast({ message: 'Choose the date.', tone: 'error' }); return; }
    setBusy(true);
    try {
      await api.memories.createFirst({ title: title.trim(), category: 'custom', customCategory: 'Our Firsts', happenedOn: date, description: description.trim() || null, isFirst: true, isVisible: true, illustrationKey: illustration });
      await invalidate(); setSheetOpen(false); setTitle(''); setDescription(''); setDate(null);
      toast({ message: 'Added to Our Firsts.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };

  if (firsts.isLoading) return <Loading layout="grid" />;
  if (firsts.isError || !firsts.data) return <ErrorState message={errorText(firsts.error)} onRetry={() => void firsts.refetch()} />;
  const items = firsts.data.milestones;
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="OUR FIRSTS" title="The firsts we chose to keep." body="A collection of beginnings. NOOR never guesses these from your messages or photographs — you decide what counts as a first.">
        <Button size="sm" icon="add-circle-outline" label="Add a first" onPress={() => setSheetOpen(true)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
      </MemoriesHero>
      {items.length === 0 ? (
        <Surface tone="surface" style={{ gap: space.sm, padding: space.xl, alignItems: 'center' }}>
          <MemoryMotif motif="first" width={70} height={70} palette={[c.paperAlt, c.rose, c.gold, c.ink]} />
          <Text variant="editorial" color={c.ink}>Which first do you want to remember?</Text>
          <Row wrap gap={space.xs} style={{ justifyContent: 'center' }}>
            {ideas.slice(0, 6).map((idea) => <Chip key={idea} label={idea} selected={title === idea} onPress={() => { setTitle(idea); setSheetOpen(true); }} />)}
          </Row>
        </Surface>
      ) : (
        <View style={styles.firstGrid}>
          {items.map((f) => (
            <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`${f.title}, ${dayLabel(f.happenedOn)}`} onPress={() => router.push('/memories/story')} style={[styles.firstCard, { backgroundColor: c.paper, borderColor: c.line }]}>
              {f.coverMediaId ? <MemoryImage mediaId={f.coverMediaId} variant="thumbnail" style={styles.firstImage} label={f.title} /> : <View style={[styles.firstArt, { backgroundColor: c.paperAlt }]}><MemoryMotif motif={f.illustrationKey ?? 'lantern'} width={70} height={70} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /></View>}
              <Stack gap={4} style={{ padding: space.sm }}>
                <Text variant="caption" color={c.gold}>{dayLabel(f.happenedOn).toUpperCase()}</Text>
                <Text variant="editorial" color={c.ink} style={{ fontSize: 21, lineHeight: 25 }} numberOfLines={2}>{f.title}</Text>
                {f.description ? <Text variant="small" color={c.inkMuted} numberOfLines={3}>{f.description}</Text> : null}
              </Stack>
            </Pressable>
          ))}
        </View>
      )}
      <Sheet visible={sheetOpen} title="Add a first" subtitle="Name the beginning and choose when it happened." onClose={() => setSheetOpen(false)} footer={<Button label="Add to Our Firsts" loading={busy} onPress={() => void save()} />}>
        <Stack gap={space.md}>
          <TextField label="Title" value={title} onChangeText={setTitle} placeholder="First meal together" maxLength={140} />
          <DateField label="When?" value={date} onChange={setDate} />
          <TextField label="A few words (optional)" value={description} onChangeText={setDescription} multiline maxLength={4000} />
          <Stack gap={space.xs}><Text variant="small" weight="semibold" color={c.ink}>Illustration</Text><Row wrap gap={space.xs}>{ILLUSTRATIONS.map((key) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Illustration ${key}`} onPress={() => setIllustration(key)} style={[styles.motifChoice, { borderColor: illustration === key ? c.rose : c.line, backgroundColor: c.paper }]}><MemoryMotif motif={key} width={44} height={44} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /></Pressable>)}</Row></Stack>
          <Text variant="caption" color={c.inkMuted}>You can later attach photographs or edit this first from Our Story.</Text>
        </Stack>
      </Sheet>
    </Stack>
  );
}

export function WeddingBookScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const book = useMemoryQuery(['weddingBook'], api.memories.weddingBook);
  const memories = useMemoryQuery(['list', 'wedding'], () => api.memories.list({ limit: 60 }));
  const [sections, setSections] = useState<WeddingBookSectionDto[]>([]);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [sectionTitle, setSectionTitle] = useState('');
  const [sectionMemoryIds, setSectionMemoryIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!book.data || loaded) return;
    setLoaded(true);
    setSections(book.data.sections);
    setTitle(book.data.title); setSubtitle(book.data.subtitle ?? ''); setDate(book.data.date); setCoverMediaId(book.data.coverMediaId);
  }, [book.data, loaded]);

  if (book.isLoading) return <Loading layout="cards" />;
  if (book.isError || !book.data) return <ErrorState message={errorText(book.error)} onRetry={() => void book.refetch()} />;
  const sharedMemories = (memories.data?.items ?? []).filter((m) => m.visibility === 'shared' && m.status === 'active');
  const editing = sections.find((s) => s.key === editKey) ?? null;

  const openSection = (s: WeddingBookSectionDto) => { setEditKey(s.key); setBody(s.body ?? ''); setSectionTitle(s.title); setSectionMemoryIds(s.memoryIds); };
  const applySection = () => {
    setSections((prev) => prev.map((s) => s.key === editKey ? { ...s, title: sectionTitle.trim() || s.title, body: body.trim() || null, memoryIds: sectionMemoryIds } : s));
    setEditKey(null);
  };
  const saveBook = async () => {
    setBusy(true);
    try {
      await api.memories.updateWeddingBook({ title: title.trim() || book.data!.title, subtitle: subtitle.trim() || null, date, coverMediaId, sections: sections.map((s, i) => ({ key: s.key, title: s.title, body: s.body, enabled: s.enabled, memoryIds: s.memoryIds, mediaIds: s.mediaIds, milestoneIds: s.milestoneIds })) });
      await invalidate(); await book.refetch();
      toast({ message: 'Wedding book saved.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const exportBook = async () => {
    setBusy(true);
    try {
      await saveBook();
      const job = await api.memories.exportWeddingBook();
      if (job.resultMediaId) {
        const ok = await downloadAndShareMedia(job.resultMediaId, 'application/pdf', `${title || 'wedding-book'}.pdf`).catch(() => false);
        toast({ message: ok ? 'Wedding book ready to share or save.' : 'Wedding book exported. Find it in Exports.', tone: 'success' });
      } else toast({ message: 'Wedding book export started.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  const uploadCover = async () => {
    setUploading(true);
    try { const up = await pickAndUploadImage(); if (up) setCoverMediaId(up.id); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setUploading(false);
  };
  const addCustomSection = () => {
    const key = `custom-${Date.now()}`;
    setSections((prev) => [...prev, { key, title: 'A new chapter', body: null, enabled: true, memoryIds: [], mediaIds: [], milestoneIds: [], position: prev.length }]);
    toast({ message: 'Custom section added. Tap it to write.', tone: 'success' });
  };

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="WEDDING & NIKAH BOOK" title="Our wedding, kept like a book." body="A dedicated home for your Nikah, wedding day, families, gifts, letters and duas. Customize every section to reflect your own traditions — nothing is assumed." />
      <View style={{ alignItems: 'center' }}>
        <BookCoverArt cover={{ title: title || 'Our Wedding Book', subtitle: subtitle || null, styleKey: 'wedding', typography: 'serif' }} title={title || 'Our Wedding Book'} subtitle={subtitle || null} paletteKey="wedding_elegance" width={190} height={262} coverMediaId={coverMediaId} />
      </View>
      <Row gap={space.xs} wrap style={{ justifyContent: 'center' }}>
        <Button size="sm" variant="secondary" icon="image-outline" label={uploading ? 'Uploading…' : coverMediaId ? 'Change cover photo' : 'Add cover photo'} loading={uploading} onPress={() => void uploadCover()} />
        {coverMediaId ? <Button size="sm" variant="outline" label="Remove photo" onPress={() => setCoverMediaId(null)} /> : null}
      </Row>
      <TextField label="Book title" value={title} onChangeText={setTitle} maxLength={140} />
      <TextField label="Subtitle" value={subtitle} onChangeText={setSubtitle} placeholder="A keepsake of our Nikah and wedding" maxLength={200} />
      <DateField label="Wedding date" value={date} onChange={setDate} />
      <Stack gap={space.sm}>
        <Text variant="cardTitle" color={c.ink}>Sections</Text>
        {sections.map((s) => (
          <Surface key={s.key} tone="surface" style={[styles.sectionCard, { borderColor: c.line }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="cardTitle" color={c.ink}>{s.title}</Text>
                <Text variant="caption" color={c.inkMuted}>{s.enabled ? 'Included' : 'Hidden'} · {s.memoryIds.length} selected memor{s.memoryIds.length === 1 ? 'y' : 'ies'}{s.body ? ' · has writing' : ''}</Text>
              </Stack>
              <Row gap={2}>
                <IconButton icon={s.enabled ? 'eye-outline' : 'eye-off-outline'} label={s.enabled ? `Hide ${s.title}` : `Show ${s.title}`} size={36} onPress={() => setSections((prev) => prev.map((x) => x.key === s.key ? { ...x, enabled: !x.enabled } : x))} />
                <Button size="sm" variant="outline" label="Edit" onPress={() => openSection(s)} />
              </Row>
            </Row>
          </Surface>
        ))}
        <Row gap={space.xs} wrap><Button size="sm" variant="outline" icon="add-circle-outline" label="Add custom section" onPress={addCustomSection} /></Row>
      </Stack>
      <Row gap={space.xs} wrap>
        <Button icon="checkmark-circle-outline" label="Save wedding book" loading={busy} onPress={() => void saveBook()} style={{ flex: 1 }} />
        <Button variant="secondary" icon="download-outline" label="Export PDF" loading={busy} onPress={() => void exportBook()} />
      </Row>
      <PrivacyNote>Only explicitly shared memories can be placed in the wedding book. Private memories, personal notes and worship records are never added automatically.</PrivacyNote>
      <Sheet visible={Boolean(editing)} title={editing?.title ?? 'Section'} subtitle="Write your own words and select shared memories." onClose={() => setEditKey(null)} footer={<Button label="Apply" onPress={applySection} />}>
        <Stack gap={space.md}>
          <TextField label="Section title" value={sectionTitle} onChangeText={setSectionTitle} maxLength={120} />
          <TextField label="Notes, duas or memories" value={body} onChangeText={setBody} multiline maxLength={8000} placeholder="Write something for this chapter…" />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Shared memories</Text>
            <Row wrap gap={space.xs}>
              {sharedMemories.map((m) => <Chip key={m.id} label={`${m.title} · ${m.happenedOn.slice(0, 4)}`} selected={sectionMemoryIds.includes(m.id)} onPress={() => setSectionMemoryIds((prev) => prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id])} />)}
            </Row>
            {sharedMemories.length === 0 ? <Text variant="small" color={c.inkMuted}>No shared memories yet. Share a memory to include it here.</Text> : null}
          </Stack>
        </Stack>
      </Sheet>
    </Stack>
  );
}

const styles = StyleSheet.create({
  yearRule: { height: 1, flex: 1 },
  timelineRow: { flexDirection: 'row', gap: space.sm },
  rail: { width: 18, alignItems: 'center' },
  dot: { width: 11, height: 11, borderRadius: 6, marginTop: 18 },
  line: { width: 1.5, flex: 1, marginTop: 6 },
  storyCard: { flex: 1, borderRadius: radius.xl, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  storyImage: { width: '100%', height: 190 },
  firstPill: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  motifChoice: { width: 54, height: 54, borderRadius: radius.md, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  firstGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  firstCard: { width: '48%', borderRadius: radius.xl, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  firstImage: { width: '100%', height: 124 },
  firstArt: { height: 124, alignItems: 'center', justifyContent: 'center' },
  sectionCard: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.lg },
});
