/** Memory Film Studio: 25 original templates, automatic composition, storyboard/timeline preview, editing, JSON manifests and honest native MP4 export. */
import {
  FILM_TEMPLATES, composeFilm, filmTemplate, planFilmExport, reorderScenes, scrubTimeline, updateScene, type AutoMediaItem, type FilmAspectRatio,
  type FilmScene, type FilmTemplateDef, type FilmTimeline, type FilmTransitionKey,
} from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import type { FilmProjectDetailDto, FilmProjectSummaryDto, FilmRenderJobDto, MemoryDto } from '@noor-together/types';
import { Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, Row, Segmented, Sheet, Stack, Surface, Text, TextField, useToast } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import { downloadAndShareMedia, MemoryImage } from '../memories/shared';
import { deviceExportProfile, isNoorStudioAvailable } from './noor-studio';
import { Notice, PrivacyNote, StudioHero, StudioSection, useStudioColors } from './shared';

const DURATION_CHOICES: Array<{ key: 'short' | 'standard' | 'extended'; label: string; ms: number }> = [
  { key: 'short', label: '30 seconds', ms: 30_000 }, { key: 'standard', label: '60 seconds', ms: 60_000 }, { key: 'extended', label: '2 minutes', ms: 120_000 },
];
const RESOLUTIONS: Array<{ value: '720p' | '1080p'; label: string }> = [{ value: '720p', label: '720p' }, { value: '1080p', label: '1080p' }];

function fmtTime(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function sceneTitle(scene: FilmScene): string {
  return scene.title || scene.text.headline || scene.text.caption || scene.type.replaceAll('_', ' ');
}

function transitionLabel(key: FilmTransitionKey | string | null | undefined): string {
  return (key ?? 'none').replaceAll('_', ' ');
}

function memoryToItems(memory: MemoryDto): AutoMediaItem[] {
  const items: AutoMediaItem[] = [];
  const caption = memory.description?.slice(0, 300) ?? null;
  const location = [memory.location?.city, memory.location?.country].filter(Boolean).join(', ') || memory.location?.label || null;
  const photos = memory.media.filter((m) => m.kind === 'image').slice(0, 3);
  photos.forEach((photo, index) => items.push({
    id: `${memory.id}:photo:${index}`, kind: 'photo', mediaId: photo.id, memoryId: memory.id, title: memory.title,
    caption: photo.caption ?? caption, date: memory.happenedOn, favorite: memory.isFavorite, location, extraMediaIds: photos.filter((p) => p.id !== photo.id).slice(0, 2).map((p) => p.id),
  }));
  const voice = memory.media.find((m) => m.kind === 'audio');
  if (voice) items.push({
    id: `${memory.id}:voice`, kind: 'voice', mediaId: voice.id, voiceMediaId: voice.id, memoryId: memory.id, title: memory.title,
    caption, date: memory.happenedOn, durationMs: voice.durationMs, favorite: memory.isFavorite,
  });
  const video = memory.media.find((m) => m.kind === 'video');
  if (video) items.push({
    id: `${memory.id}:video`, kind: 'video', mediaId: video.id, memoryId: memory.id, title: memory.title,
    caption, date: memory.happenedOn, durationMs: video.durationMs, favorite: memory.isFavorite,
  });
  if (!items.length) items.push({
    id: `${memory.id}:quote`, kind: 'quote', memoryId: memory.id, title: memory.title, body: caption ?? memory.title, date: memory.happenedOn, favorite: memory.isFavorite,
  });
  return items;
}

export function ScenePreview({ timeline, timeMs, width }: { timeline: FilmTimeline; timeMs: number; width: number }) {
  const scrub = useMemo(() => scrubTimeline(timeline, timeMs), [timeline, timeMs]);
  const scene = scrub.scene;
  const height = Math.round(width * (timeline.height / Math.max(1, timeline.width)));
  if (!scene) {
    return (
      <View style={[styles.preview, { width, height, backgroundColor: '#1E1C22' }]}>
        <Icon name="film-outline" size={32} color="#C4A16D" />
        <Text variant="small" color="#EADFD2" center>No scenes yet. Compose a film from memories or add scenes to begin.</Text>
      </View>
    );
  }
  const photo = scrub.visibleMedia.find((m) => m.media.kind === 'photo' || m.media.kind === 'video' || m.media.kind === 'audio') ?? null;
  const cam = photo?.camera ?? scrub.camera;
  const textColor = timeline.theme.textColor;
  return (
    <View style={[styles.preview, { width, height, backgroundColor: scene.background.color }]} accessibilityLabel={`Film preview: ${sceneTitle(scene)}`}>
      {photo?.media.mediaId ? (
        <View style={[StyleSheet.absoluteFill, { transform: [{ scale: cam?.scale ?? 1 }, { translateX: (cam?.translateX ?? 0) * width }, { translateY: (cam?.translateY ?? 0) * height }] }]}>
          <MemoryImage mediaId={photo.media.mediaId} variant="gallery" style={StyleSheet.absoluteFill as never} label={sceneTitle(scene)} />
        </View>
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.previewEmptyArt]}>
          <View style={[styles.previewMotif, { borderColor: `${scene.background.accent}88` }]}>
            <Icon name={scene.type === 'quote_card' ? 'chatbubble-ellipses-outline' : scene.type === 'travel_postcard' ? 'airplane-outline' : scene.type === 'handwritten_letter' ? 'mail-open-outline' : scene.type === 'voice_message' ? 'mic-outline' : 'sparkles-outline'} size={Math.max(26, width * 0.1)} color={scene.background.accent} />
          </View>
        </View>
      )}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: photo ? 'rgba(20,16,14,0.26)' : 'transparent', padding: Math.max(10, width * 0.05), justifyContent: 'space-between' }]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={[styles.previewBadge, { backgroundColor: 'rgba(20,16,14,0.42)' }]}><Text variant="caption" color="#FFF" numberOfLines={1}>{scene.type.replaceAll('_', ' ')}{scene.chapter ? ` · ${scene.chapter.replaceAll('_', ' ')}` : ''}</Text></View>
          <View style={[styles.previewBadge, { backgroundColor: 'rgba(20,16,14,0.42)' }]}><Text variant="caption" color="#FFF">{fmtTime(scrub.timeMs)} / {fmtTime(timeline.durationMs)}</Text></View>
        </Row>
        <View style={{ alignItems: scene.text.align === 'left' ? 'flex-start' : scene.text.align === 'right' ? 'flex-end' : 'center', gap: 4 }}>
          {scene.text.headline ? <Text variant="editorial" color={photo ? '#FFF9F0' : textColor} center={scene.text.align === 'center'} style={{ fontSize: Math.max(15, width * 0.055), lineHeight: Math.max(19, width * 0.066), textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 }} numberOfLines={2}>{scene.text.headline}</Text> : null}
          {scene.text.subheadline ? <Text variant="small" color={photo ? '#F3E6D7' : textColor} numberOfLines={2}>{scene.text.subheadline}</Text> : null}
          {scene.text.caption ? <Text variant="small" color={photo ? '#F3E6D7' : textColor} center={scene.text.align === 'center'} style={{ fontSize: Math.max(10, width * 0.032), lineHeight: Math.max(14, width * 0.045) }} numberOfLines={3}>{scene.text.caption}</Text> : null}
          {scene.text.body ? <Text variant="small" color={photo ? '#F3E6D7' : textColor} center={scene.text.align === 'center'} style={{ fontSize: Math.max(10, width * 0.03) }} numberOfLines={3}>{scene.text.body}</Text> : null}
          {scene.text.date ? <Text variant="caption" color={photo ? '#EFE2D0' : scene.background.accent}>{scene.text.date}</Text> : null}
        </View>
      </View>
      {scene.overlays.slice(0, 2).map((overlay, index) => (
        <View key={`${overlay.assetKey}:${index}`} pointerEvents="none" style={[styles.overlayChip, { borderColor: `${scene.background.accent}77` }]}>
          <Icon name={overlay.kind === 'light' ? 'sunny-outline' : overlay.kind === 'grain' ? 'sparkles-outline' : 'flower-outline'} size={10} color={scene.background.accent} />
        </View>
      ))}
    </View>
  );
}

function FilmCard({ film, onPress, onCompose }: { film: FilmProjectSummaryDto; onPress: () => void; onCompose: () => void }) {
  const c = useStudioColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open film ${film.title}`} onPress={onPress} style={[styles.filmCard, { backgroundColor: c.panel, borderColor: c.line }]}>
      <View style={[styles.filmThumb, { backgroundColor: c.panelAlt }]}>
        <Icon name="film-outline" size={30} color={c.gold} />
        <View style={styles.filmDur}><Text variant="caption" color="#FFF">{fmtTime(film.durationMs)}</Text></View>
      </View>
      <Stack gap={2} style={{ padding: space.xs, flex: 1 }}>
        <Text variant="caption" weight="semibold" color={c.ink} numberOfLines={1}>{film.title}</Text>
        <Text variant="caption" color={c.muted} numberOfLines={1}>{film.templateKey.replaceAll('_', ' ')} · {film.sceneCount} scene{film.sceneCount === 1 ? '' : 's'}</Text>
        <Text variant="caption" color={film.latestRenderJob?.status === 'failed' ? '#B4493F' : c.gold}>
          {film.latestRenderJob ? `Render ${film.latestRenderJob.status}` : film.status}{film.visibility === 'shared' ? ' · shared' : ''}
        </Text>
        <Button size="sm" variant="outline" label="Edit timeline" onPress={onPress} />
      </Stack>
    </Pressable>
  );
}

export function FilmStudioScreen() {
  const params = useLocalSearchParams<{ id?: string; template?: string }>();
  const c = useStudioColors();
  const toast = useToast();
  const me = useMe().data;
  const [activeId, setActiveId] = useState<string | null>(typeof params.id === 'string' ? params.id : null);
  const [film, setFilm] = useState<FilmProjectDetailDto | null>(null);
  const [category, setCategory] = useState<string>('all');
  const [templateKey, setTemplateKey] = useState<string>(typeof params.template === 'string' && FILM_TEMPLATES.some((t) => t.key === params.template) ? params.template : FILM_TEMPLATES[0]!.key);
  const [sheet, setSheet] = useState<'compose' | 'templates' | 'export' | null>(null);
  const [composeFor, setComposeFor] = useState<'new' | 'existing'>('new');
  const [composeTitle, setComposeTitle] = useState('');
  const [closingMessage, setClosingMessage] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [selectedMemoryIds, setSelectedMemoryIds] = useState<string[]>([]);
  const [durationKey, setDurationKey] = useState<'short' | 'standard' | 'extended'>('standard');
  const [resolution, setResolution] = useState<'720p' | '1080p'>('1080p');
  const [busy, setBusy] = useState<string | null>(null);
  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const [trackWidth, setTrackWidth] = useState(1);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [jobs, setJobs] = useState<FilmRenderJobDto[]>([]);
  const [previewWidth, setPreviewWidth] = useState(330);
  const nativeAvailable = isNoorStudioAvailable();
  const previewWidthRef = useRef(330); previewWidthRef.current = previewWidth;

  const listQuery = useQuery({ queryKey: ['creative', 'films', 'list'], queryFn: () => api.creative.films.list({ limit: 40 }) });
  const filmQuery = useQuery({ queryKey: ['creative', 'films', 'detail', activeId], queryFn: () => api.creative.films.get(activeId!), enabled: Boolean(activeId) });
  const memoriesQuery = useQuery({ queryKey: ['memories', 'list', 'film-compose'], queryFn: () => api.memories.list({ limit: 60 }), enabled: sheet === 'compose' });

  const selectedTemplate = useMemo<FilmTemplateDef>(() => filmTemplate(templateKey), [templateKey]);

  useEffect(() => {
    if (filmQuery.data && filmQuery.data.id === activeId) {
      setFilm(filmQuery.data);
      setTimeMs(0); setPlaying(false); setSelectedSceneId(filmQuery.data.timeline.scenes[0]?.id ?? null);
      setJobs(filmQuery.data.renderJobs ?? []);
    }
  }, [filmQuery.data, activeId]);

  useEffect(() => {
    if (!playing || !film) return;
    const timer = setInterval(() => {
      setTimeMs((current) => {
        const next = current + 100;
        if (next >= film.timeline.durationMs) { setPlaying(false); return film.timeline.durationMs; }
        return next;
      });
    }, 100);
    return () => clearInterval(timer);
  }, [playing, film]);

  const refreshList = useCallback(async () => { await listQuery.refetch(); }, [listQuery]);

  const openFilm = async (id: string) => {
    setActiveId(id); setFilm(null); setTimeMs(0); setPlaying(false); setSelectedSceneId(null); setJobs([]);
    try {
      const detail = await api.creative.films.get(id);
      setFilm(detail); setJobs(detail.renderJobs ?? []);
      setTimeMs(0); setSelectedSceneId(detail.timeline.scenes[0]?.id ?? null);
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); setActiveId(null); }
  };

  const createBlankFilm = async () => {
    if (!me?.couple) { toast({ message: 'Pair with your spouse first.', tone: 'error' }); return; }
    setBusy('create');
    try {
      const created = await api.creative.films.create({
        title: `${selectedTemplate.title} film`, templateKey: selectedTemplate.key, aspectRatio: selectedTemplate.aspect as FilmAspectRatio,
        resolution, visibility, description: selectedTemplate.description,
      });
      await refreshList();
      setActiveId(created.id); setFilm(created); setJobs([]); setTimeMs(0); setSelectedSceneId(null); setSheet(null);
      toast({ message: 'Film project created. Compose scenes from your memories.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const openCompose = (forExisting: boolean) => {
    setComposeFor(forExisting ? 'existing' : 'new');
    setComposeTitle(forExisting && film ? film.title : `${selectedTemplate.title} film`);
    setSelectedMemoryIds(film && forExisting ? film.sourceMemoryIds : []);
    if (film && forExisting) {
      const mapped = film.timeline.templateKey && FILM_TEMPLATES.some((t) => t.key === film.timeline.templateKey) ? film.timeline.templateKey : templateKey;
      setTemplateKey(mapped);
    }
    setClosingMessage(film?.description ?? '');
    setVisibility(film?.visibility ?? 'private');
    setDurationKey('standard');
    setSheet('compose');
  };

  const composeAndSave = async () => {
    if (!composeTitle.trim()) { toast({ message: 'Name your memory film.', tone: 'error' }); return; }
    const memories = (memoriesQuery.data?.items ?? []).filter((m) => selectedMemoryIds.includes(m.id));
    if (!memories.length) { toast({ message: 'Select at least one memory you want included.', tone: 'error' }); return; }
    setBusy('compose');
    try {
      const tpl = filmTemplate(templateKey);
      const media = memories.flatMap(memoryToItems).slice(0, 120);
      const chosenDuration = DURATION_CHOICES.find((d) => d.key === durationKey)!.ms;
      const composed = composeFilm({
        title: composeTitle.trim(), subtitle: me?.couple?.partner ? 'A film of moments we chose to keep' : null, coupleNames: 'NOOR Together',
        date: new Date().toISOString().slice(0, 10), templateKey: tpl.key, aspectRatio: tpl.aspect as FilmAspectRatio,
        targetDurationMs: composeFor === 'existing' && film?.timeline ? Math.min(chosenDuration, film.timeline.durationMs > 0 ? Math.max(chosenDuration, film.timeline.durationMs) : chosenDuration) : chosenDuration,
        media, closingMessage: closingMessage.trim() || null,
        notices: ['Only memories you explicitly selected are included. No music or narration is added automatically.', 'No religious text, Arabic calligraphy or merit claims are added; any greeting stays your own words.'],
      });
      if (!composed.timeline.scenes.length) throw new Error('The selected memories could not produce a scene. Add a photograph or voice memory and try again.');
      if (composeFor === 'existing' && film) {
        const saved = await api.creative.films.saveTimeline(film.id, { timeline: composed.timeline, baseVersion: film.version, note: 'Composed from selected memories' });
        setFilm(saved); setTimeMs(0); setPlaying(false); setSelectedSceneId(saved.timeline.scenes[0]?.id ?? null);
        toast({ message: `Film updated with ${saved.timeline.scenes.length} scenes.`, tone: 'success' });
      } else {
        const created = await api.creative.films.create({
          title: composeTitle.trim(), templateKey: tpl.key, aspectRatio: tpl.aspect as FilmAspectRatio, resolution, visibility,
          description: closingMessage.trim() || tpl.description, timeline: composed.timeline,
        });
        await refreshList();
        setActiveId(created.id); setFilm(created); setJobs([]); setTimeMs(0); setPlaying(false); setSelectedSceneId(created.timeline.scenes[0]?.id ?? null);
        toast({ message: `Film composed with ${created.timeline.scenes.length} scenes.`, tone: 'success' });
      }
      if (composed.warnings.length) toast({ message: composed.warnings[0]!, tone: 'info' });
      setSheet(null);
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const saveTimeline = async (nextTimeline: FilmTimeline, note: string) => {
    if (!film) return;
    setBusy('save');
    try {
      const saved = await api.creative.films.saveTimeline(film.id, { timeline: nextTimeline, baseVersion: film.version, note });
      setFilm(saved);
      if (!nextTimeline.scenes.some((s) => s.id === selectedSceneId)) setSelectedSceneId(saved.timeline.scenes[0]?.id ?? null);
      toast({ message: 'Timeline saved.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const editSelectedScene = (patch: Partial<{ title: string; caption: string; durationMs: number }>) => {
    if (!film) return;
    const timeline = film.timeline;
    const scene = timeline.scenes.find((s) => s.id === selectedSceneId) ?? timeline.scenes[0];
    if (!scene) return;
    const patched: Parameters<typeof updateScene>[2] = {};
    if (patch.title !== undefined) patched.title = patch.title.trim() || scene.title;
    if (patch.caption !== undefined) patched.text = { ...scene.text, caption: patch.caption.trim() || null };
    if (patch.durationMs !== undefined) patched.durationMs = patch.durationMs;
    if (!Object.keys(patched).length) return;
    const next = updateScene(timeline, scene.id, patched);
    setFilm({ ...film, timeline: next });
    setSelectedSceneId(scene.id);
  };

  const moveScene = (sceneId: string, dir: -1 | 1) => {
    if (!film) return;
    const ids = film.timeline.scenes.map((s) => s.id);
    const index = ids.indexOf(sceneId);
    const target = index + dir;
    if (index < 0 || target < 0 || target >= ids.length) return;
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved!);
    const next = reorderScenes(film.timeline, ids);
    setFilm({ ...film, timeline: next });
    void saveTimeline(next, 'Scene reordered');
  };

  const deleteFilm = async () => {
    if (!film) return;
    try {
      await api.creative.films.remove(film.id);
      setDeleteOpen(false); setFilm(null); setActiveId(null); setJobs([]);
      await refreshList();
      toast({ message: 'Film project deleted. Memory photographs stay private in your library.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  const exportJson = async () => {
    if (!film) return;
    setBusy('export-json');
    try {
      const profile = deviceExportProfile();
      const job = await api.creative.films.createExport(film.id, {
        format: 'json', resolution: '1080p', fps: film.fps, includeAudio: true, deviceTier: profile.tier, platform: profile.platform, nativeModuleAvailable: profile.nativeModuleAvailable, filename: `${film.title}.json`,
      });
      setJobs((prev) => [job, ...prev]);
      if (job.resultMediaId) await downloadAndShareMedia(job.resultMediaId, 'application/json', `${film.title}.json`);
      toast({ message: 'Timeline JSON manifest exported. It is structured metadata, not a playable film.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const exportMp4 = async () => {
    if (!film) return;
    if (!nativeAvailable) {
      toast({ message: 'MP4 rendering needs the NoorStudio native module in an iOS/Android development build. This build exports JSON manifests only.', tone: 'info' });
      return;
    }
    setBusy('export-mp4');
    try {
      const profile = deviceExportProfile();
      const job = await api.creative.films.createExport(film.id, {
        format: 'mp4', resolution, fps: film.fps, includeAudio: true, deviceTier: profile.tier, platform: profile.platform, nativeModuleAvailable: true, filename: `${film.title}.mp4`,
      });
      setJobs((prev) => [job, ...prev]);
      toast({ message: 'MP4 render job started. Device rendering is queued.', tone: 'info' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const cancelJob = async (jobId: string) => {
    if (!film) return;
    try {
      const updated = await api.creative.films.updateExportJob(film.id, jobId, { action: 'cancel' });
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
      toast({ message: 'Render job cancelled.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  const refreshJobs = async () => {
    if (!film) return;
    try { const res = await api.creative.films.exports(film.id); setJobs(res.items); } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  const categories = useMemo(() => ['all', ...new Set(FILM_TEMPLATES.map((t) => t.category))], []);
  const shownTemplates = useMemo(() => FILM_TEMPLATES.filter((t) => category === 'all' || t.category === category), [category]);
  const localPlan = useMemo(() => {
    if (!film) return null;
    const profile = deviceExportProfile();
    return planFilmExport(film.timeline, { format: 'mp4', resolution, fps: film.fps, includeAudio: true }, { ...profile, nativeModuleAvailable: false });
  }, [film, resolution]);

  const scene = film?.timeline.scenes.find((s) => s.id === selectedSceneId) ?? null;
  const scrub = film ? scrubTimeline(film.timeline, timeMs) : null;
  const progress = film && film.timeline.durationMs > 0 ? Math.min(1, timeMs / film.timeline.durationMs) : 0;

  if (!activeId || !film) {
    return (
      <Stack gap={space.lg}>
        <StudioHero eyebrow="MEMORY FILM STUDIO" title="Your memories, told as a film." body="Choose an original cinematic template, pick the memories you want, and let NOOR Together compose a scene-by-scene storyboard. Preview, edit and export a timeline manifest — playable MP4 rendering is available only in development builds that include the NoorStudio native module.">
          <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
            <Button size="sm" icon="sparkles-outline" label="Compose from memories" onPress={() => openCompose(false)} />
            <Button size="sm" variant="outline" icon="bookmark-outline" label="Browse 25 templates" onPress={() => setSheet('templates')} />
            <Button size="sm" variant="outline" icon="videocam-outline" label="Virtual Cinema" onPress={() => router.push('/memories/virtual-cinema')} />
          </Row>
        </StudioHero>
        <PrivacyNote>Films are private by default. Nothing is posted publicly, no music is added automatically, no religious merit is implied, and missing native modules never pretend to render video.</PrivacyNote>
        {sheet === 'templates' ? (
          <StudioSection title="Choose a template" subtitle="Every template is original NOOR procedural artwork with recorded provenance.">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
              {categories.map((cat) => <Chip key={cat} label={cat === 'all' ? 'All' : cat.replaceAll('_', ' ')} selected={category === cat} onPress={() => setCategory(cat)} />)}
            </ScrollView>
            <Stack gap={space.xs}>
              {shownTemplates.map((tpl) => (
                <Pressable key={tpl.key} accessibilityRole="button" accessibilityLabel={`Choose film template ${tpl.title}`} onPress={() => { setTemplateKey(tpl.key); setSheet(null); }}
                  style={[styles.templateRow, { borderColor: templateKey === tpl.key ? c.gold : c.line, backgroundColor: c.panel }]}>
                  <View style={[styles.templateIcon, { backgroundColor: templateKey === tpl.key ? c.gold : c.panelAlt }]}>
                    <Icon name="film-outline" size={19} color={templateKey === tpl.key ? '#FFF' : c.gold} />
                  </View>
                  <Stack gap={1} style={{ flex: 1 }}>
                    <Text variant="caption" weight="semibold" color={c.ink}>{tpl.title}{tpl.premium ? ' · Plus preview' : ''}</Text>
                    <Text variant="caption" color={c.muted}>{tpl.description}</Text>
                    <Text variant="caption" color={c.gold}>{tpl.aspect} · {tpl.chapters.length} chapters · {tpl.category.replaceAll('_', ' ')}</Text>
                  </Stack>
                </Pressable>
              ))}
            </Stack>
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" label="Use selected template" onPress={() => { setSheet(null); void createBlankFilm(); }} loading={busy === 'create'} />
              <Button size="sm" label="Compose with selected template" onPress={() => { setSheet(null); openCompose(false); }} />
            </Row>
          </StudioSection>
        ) : (
          <>
            <StudioSection title="Your film projects" subtitle="Continue editing a film or start from the selected template.">
              <Surface tone="surface" style={[styles.selectedTemplate, { backgroundColor: c.panel, borderColor: c.line }]}>
                <Icon name="film-outline" size={24} color={c.gold} />
                <Stack gap={1} style={{ flex: 1 }}>
                  <Text variant="cardTitle" color={c.ink}>Selected template · {selectedTemplate.title}</Text>
                  <Text variant="caption" color={c.muted}>{selectedTemplate.description}</Text>
                </Stack>
                <Button size="sm" variant="outline" label="Change" onPress={() => setSheet('templates')} />
              </Surface>
              <Row wrap gap={space.xs}>
                <Button size="sm" icon="sparkles-outline" label="Compose from memories" onPress={() => openCompose(false)} />
                <Button size="sm" variant="secondary" icon="add-outline" label="Create blank film" loading={busy === 'create'} onPress={() => void createBlankFilm()} />
              </Row>
              {listQuery.isLoading ? <Loading layout="cards" /> : listQuery.isError ? <ErrorState message={errorText(listQuery.error)} onRetry={() => void listQuery.refetch()} /> : (listQuery.data?.items.length ?? 0) === 0 ? (
                <Notice tone="info">No films yet. Compose one from selected memories to see a scene-by-scene storyboard.</Notice>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4 }}>
                  {(listQuery.data?.items ?? []).map((item) => <FilmCard key={item.id} film={item} onPress={() => void openFilm(item.id)} onCompose={() => { setActiveId(item.id); openCompose(true); }} />)}
                </ScrollView>
              )}
            </StudioSection>
            <SectionNote />
          </>
        )}
        <ComposeSheet
          visible={sheet === 'compose'} onClose={() => setSheet(null)} composeFor={composeFor} title={composeTitle} setTitle={setComposeTitle}
          templateKey={templateKey} setTemplateKey={setTemplateKey} templates={FILM_TEMPLATES} memories={memoriesQuery.data?.items ?? []} loadingMemories={memoriesQuery.isLoading}
          selected={selectedMemoryIds} toggle={(id) => setSelectedMemoryIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])}
          closingMessage={closingMessage} setClosingMessage={setClosingMessage} visibility={visibility} setVisibility={setVisibility}
          durationKey={durationKey} setDurationKey={setDurationKey} busy={busy === 'compose'} onCompose={() => void composeAndSave()}
        />
      </Stack>
    );
  }

  const aspectRatio = film.timeline.width / Math.max(1, film.timeline.height);
  return (
    <Stack gap={space.lg}>
      <Surface tone="surface" style={[styles.topBar, { backgroundColor: c.panel, borderColor: c.line }]}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="label" color={c.gold}>MEMORY FILM STUDIO · v{film.version}</Text>
            <Text variant="editorial" color={c.ink} style={{ fontSize: 26, lineHeight: 31 }}>{film.title}</Text>
            <Text variant="caption" color={c.muted}>{film.templateKey} · {film.aspectRatio} · {film.resolution} · {film.fps} fps · {film.timeline.scenes.length} scene{film.timeline.scenes.length === 1 ? '' : 's'} · {fmtTime(film.timeline.durationMs)} · {film.visibility === 'shared' ? 'Shared' : 'Private'}</Text>
          </Stack>
          <Row gap={4}>
            <IconButton icon="arrow-back-outline" label="Back to film list" size={36} onPress={() => { setActiveId(null); setFilm(null); setJobs([]); setPlaying(false); setSelectedSceneId(null); setSheet(null); }} />
            {film.canDelete ? <IconButton icon="trash-outline" label="Delete film" size={36} onPress={() => setDeleteOpen(true)} /> : null}
          </Row>
        </Row>
        <Row wrap gap={4}>
          <Button size="sm" icon="sparkles-outline" label="Compose / re-compose" onPress={() => openCompose(true)} />
          <Button size="sm" variant="secondary" icon="save-outline" label="Save timeline" loading={busy === 'save'} onPress={() => void saveTimeline(film.timeline, 'Timeline edited')} />
          <Button size="sm" variant="outline" icon="share-outline" label="Export" onPress={() => setSheet('export')} />
          <Button size="sm" variant="outline" icon="videocam-outline" label="Virtual Cinema" onPress={() => router.push('/memories/virtual-cinema')} />
        </Row>
      </Surface>

      <StudioSection title="Storyboard preview" subtitle={`Scrub anywhere — preview uses the same timeline milliseconds as export (${scrub?.sceneIndex !== undefined && scrub.sceneIndex >= 0 ? `scene ${scrub.sceneIndex + 1} of ${film.timeline.scenes.length}` : 'no scenes'}).`}>
        <Surface tone="surface" style={[styles.previewShell, { backgroundColor: c.canvasBg, borderColor: c.line }]}>
          <View onLayout={(event) => { const next = Math.max(240, Math.round(Math.min(event.nativeEvent.layout.width - 16, 520))); if (Math.abs(next - previewWidthRef.current) > 2) setPreviewWidth(next); }} style={{ alignItems: 'center' }}>
            <ScenePreview timeline={film.timeline} timeMs={timeMs} width={previewWidth} />
          </View>
          <Pressable accessibilityRole="adjustable" accessibilityLabel="Timeline scrubber" onLayout={(e) => setTrackWidth(Math.max(1, e.nativeEvent.layout.width))}
            onPress={(e) => { const fraction = Math.max(0, Math.min(1, e.nativeEvent.locationX / trackWidth)); setPlaying(false); setTimeMs(Math.round(fraction * film.timeline.durationMs)); }}
            style={[styles.scrubTrack, { backgroundColor: c.line }]}>
            <View style={[styles.scrubFill, { width: `${progress * 100}%`, backgroundColor: c.gold }]} />
            <View style={[styles.scrubKnob, { left: `${progress * 100}%`, backgroundColor: c.gold }]} />
          </Pressable>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={4}>
              <IconButton icon="play-skip-back-outline" label="Previous scene" size={36} onPress={() => { setPlaying(false); const idx = scrub?.sceneIndex ?? 0; const prev = film.timeline.scenes[Math.max(0, idx - 1)]; if (prev) setTimeMs(prev.startMs); }} />
              <IconButton icon="play-back-outline" label="Back one second" size={36} onPress={() => { setPlaying(false); setTimeMs((t) => Math.max(0, t - 1000)); }} />
              <IconButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause preview' : 'Play preview'} size={42} variant="primary" onPress={() => { if (!film.timeline.scenes.length) return; if (!playing && timeMs >= film.timeline.durationMs) setTimeMs(0); setPlaying((v) => !v); }} />
              <IconButton icon="play-forward-outline" label="Forward one second" size={36} onPress={() => { setPlaying(false); setTimeMs((t) => Math.min(film.timeline.durationMs, t + 1000)); }} />
              <IconButton icon="play-skip-forward-outline" label="Next scene" size={36} onPress={() => { setPlaying(false); const idx = scrub?.sceneIndex ?? 0; const next = film.timeline.scenes[Math.min(film.timeline.scenes.length - 1, idx + 1)]; if (next) setTimeMs(next.startMs); }} />
            </Row>
            <Text variant="caption" color={c.muted}>{fmtTime(timeMs)} / {fmtTime(film.timeline.durationMs)}</Text>
          </Row>
          {scrub?.scene ? (
            <Row wrap gap={6}>
              <Text variant="caption" color={c.ink}>{sceneTitle(scrub.scene)}</Text>
              <Text variant="caption" color={c.muted}>· {transitionLabel(scrub.scene.transitionIn?.key)} · camera {(scrub.scene.camera?.movement ?? 'static').replaceAll('_', ' ')}</Text>
              {scrub.scene.overlays.length ? <Text variant="caption" color={c.gold}>· {scrub.scene.overlays.length} decorative overlay{scrub.scene.overlays.length === 1 ? '' : 's'}</Text> : null}
            </Row>
          ) : null}
        </Surface>
      </StudioSection>

      <StudioSection title="Timeline scenes" subtitle="Select a scene to edit its words and duration. Reordering saves a new version immediately.">
        {film.timeline.scenes.length === 0 ? (
          <Notice tone="warning">This film has no scenes yet. Tap “Compose / re-compose” and choose memories.</Notice>
        ) : (
          <Stack gap={space.xs}>
            {film.timeline.scenes.map((item, index) => {
              const active = item.id === selectedSceneId;
              return (
                <View key={item.id} style={[styles.sceneRow, { borderColor: active ? c.gold : c.line, backgroundColor: active ? c.panelAlt : c.panel }]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Preview scene ${index + 1}: ${sceneTitle(item)}`} onPress={() => { setSelectedSceneId(item.id); setPlaying(false); setTimeMs(item.startMs + 50); }} style={{ flex: 1 }}>
                    <Text variant="caption" weight="semibold" color={c.ink} numberOfLines={1}>{index + 1}. {sceneTitle(item)}</Text>
                    <Text variant="caption" color={c.muted} numberOfLines={1}>{item.type.replaceAll('_', ' ')} · {fmtTime(item.durationMs)} · {item.chapter?.replaceAll('_', ' ') ?? 'no chapter'} · {transitionLabel(item.transitionIn?.key)}</Text>
                  </Pressable>
                  <IconButton icon="chevron-up-outline" label={`Move scene ${index + 1} earlier`} size={30} disabled={index === 0} onPress={() => moveScene(item.id, -1)} />
                  <IconButton icon="chevron-down-outline" label={`Move scene ${index + 1} later`} size={30} disabled={index === film.timeline.scenes.length - 1} onPress={() => moveScene(item.id, 1)} />
                </View>
              );
            })}
          </Stack>
        )}
      </StudioSection>

      {scene ? (
        <StudioSection title="Scene inspector" subtitle={`${scene.type.replaceAll('_', ' ')} · chapter ${scene.chapter?.replaceAll('_', ' ') ?? 'none'} · camera ${scene.camera?.movement?.replaceAll('_', ' ') ?? 'static'}`}>
          <Surface tone="surface" style={[styles.inspector, { backgroundColor: c.panel, borderColor: c.line }]}>
            <TextField label="Scene title" value={scene.title} onChangeText={(title) => editSelectedScene({ title })} maxLength={160} />
            <TextField label="Scene caption / personal note" value={scene.text.caption ?? ''} onChangeText={(caption) => editSelectedScene({ caption })} multiline maxLength={2000} placeholder="A few words shown on this scene…" />
            <Row wrap gap={4}>
              <Button size="sm" variant="outline" label="− 0.5 s" onPress={() => editSelectedScene({ durationMs: Math.max(600, scene.durationMs - 500) })} />
              <Button size="sm" variant="outline" label="+ 0.5 s" onPress={() => editSelectedScene({ durationMs: Math.min(60_000, scene.durationMs + 500) })} />
              <Text variant="caption" color={c.muted} style={{ alignSelf: 'center' }}>Duration {fmtTime(scene.durationMs)}</Text>
              {scene.text.rtl ? <Text variant="caption" color={c.gold} style={{ alignSelf: 'center' }}>RTL aware</Text> : null}
            </Row>
            <Text variant="caption" color={c.muted}>Edit text stays exactly what you typed; NOOR Together never generates scripture, calligraphy or religious merit. Preview updates live — tap “Save timeline” to store the changes.</Text>
          </Surface>
        </StudioSection>
      ) : null}

      <StudioSection title="Export & render jobs" subtitle="JSON is a timeline manifest. MP4 is rendered on-device by the optional NoorStudio native module.">
        <Notice tone={nativeAvailable ? 'info' : 'warning'}>
          {nativeAvailable
            ? 'NoorStudio native renderer detected. MP4 jobs render on this device and upload to your private media library.'
            : 'Playable MP4 export is not available in this build: the NoorStudio native renderer is not bundled. JSON manifests work now. Preview and server timing share the same timeline milliseconds.'}
        </Notice>
        {!nativeAvailable && localPlan ? (
          <Surface tone="surface" style={[styles.planBox, { backgroundColor: c.panelAlt, borderColor: c.line }]}>
            <Text variant="small" weight="semibold" color={c.ink}>What an MP4 export would need</Text>
            <Text variant="caption" color={c.muted}>Target {localPlan.config.width} × {localPlan.config.height} at {localPlan.config.fps} fps · H.264 video + AAC audio · estimated ~{Math.round(localPlan.config.estimatedBytes / 1024 / 1024 * 10) / 10} MB · {localPlan.audioPlan.silent ? 'silent (no audio tracks selected)' : `${localPlan.audioPlan.tracks.length} audio track(s)`} · {localPlan.config.audioCodec ? 'audio only where you selected it' : 'no audio'}.</Text>
            <Text variant="caption" color={c.gold}>Required native module: {localPlan.requiredNativeModule ?? 'NoorStudio'} · {localPlan.reason ?? 'not installed'}</Text>
            {localPlan.warnings.slice(0, 2).map((warning, index) => <Text key={index} variant="caption" color={c.muted}>· {warning}</Text>)}
          </Surface>
        ) : null}
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold" color={c.ink}>Resolution</Text>
          <Row wrap gap={space.xs}>{RESOLUTIONS.map((r) => <Chip key={r.value} label={r.label} selected={resolution === r.value} onPress={() => setResolution(r.value)} />)}</Row>
        </Stack>
        <Row wrap gap={space.xs}>
          <Button size="sm" icon="document-text-outline" label="Export timeline JSON" loading={busy === 'export-json'} onPress={() => void exportJson()} />
          <Button size="sm" variant="secondary" icon="videocam-outline" label={nativeAvailable ? `Render MP4 (${resolution})` : 'MP4 needs NoorStudio dev build'} loading={busy === 'export-mp4'} disabled={!nativeAvailable || film.timeline.scenes.length === 0} onPress={() => void exportMp4()} />
          <Button size="sm" variant="outline" icon="refresh-outline" label="Refresh jobs" onPress={() => void refreshJobs()} />
        </Row>
        {jobs.length ? (
          <Stack gap={space.xs}>
            {jobs.map((job) => (
              <View key={job.id} style={[styles.jobRow, { borderColor: c.line, backgroundColor: c.panel }]}>
                <Icon name={job.format === 'json' ? 'document-text-outline' : 'videocam-outline'} size={18} color={c.gold} />
                <Stack gap={1} style={{ flex: 1 }}>
                  <Text variant="caption" weight="semibold" color={c.ink}>{job.format.toUpperCase()} · {job.resolution} · {job.status} ({Math.round(job.progress)}%)</Text>
                  <Text variant="caption" color={job.status === 'failed' ? '#B4493F' : c.muted} numberOfLines={2}>{job.error ?? job.stage ?? (job.format === 'json' ? 'Timeline manifest export' : 'Device render pipeline')}{job.resultBytes ? ` · ${Math.max(1, Math.round(job.resultBytes / 1024))} KB` : ''}</Text>
                </Stack>
                {job.resultMediaId && job.format === 'json' ? <Button size="sm" variant="outline" label="Download" onPress={() => void downloadAndShareMedia(job.resultMediaId!, 'application/json', `${film.title}.json`).catch(() => toast({ message: 'That manifest file is no longer available.', tone: 'error' }))} /> : null}
                {['queued', 'preparing', 'rendering', 'encoding', 'uploading'].includes(job.status) ? <Button size="sm" variant="outline" label="Cancel" onPress={() => void cancelJob(job.id)} /> : null}
              </View>
            ))}
          </Stack>
        ) : <Text variant="caption" color={c.muted}>No export jobs for this film yet.</Text>}
      </StudioSection>

      <PrivacyNote>No music is added automatically. Narration, licensed tracks and Quran recitation are always explicit selections; when recitation is selected the audio plan keeps it free of background music. Nothing here is rendered to MP4 unless a compatible native module is present.</PrivacyNote>

      <Sheet visible={sheet === 'export'} title="Export this film" subtitle="Choose a private JSON manifest now, or render MP4 when a development build includes NoorStudio." onClose={() => setSheet(null)}>
        <Stack gap={space.md}>
          <Notice>JSON files contain timeline metadata and scene references — not photographs or audio bytes — and are private files you choose to share. Already shared files cannot be recalled.</Notice>
          <Button icon="document-text-outline" label="Export timeline JSON manifest" loading={busy === 'export-json'} onPress={() => void exportJson()} />
          <Button icon="videocam-outline" variant="secondary" label={nativeAvailable ? `Start MP4 render (${resolution})` : 'MP4 requires a NoorStudio development build'} loading={busy === 'export-mp4'} disabled={!nativeAvailable || film.timeline.scenes.length === 0} onPress={() => void exportMp4()} />
          <Text variant="caption" color={c.muted}>{nativeAvailable ? 'MP4 render runs on your device; progress and cancellation are stored with the render job.' : 'This build was not compiled with the NoorStudio native renderer, so no MP4 is promised or faked. Every timeline edit still previews faithfully and exports as JSON.'}</Text>
        </Stack>
      </Sheet>

      <ComposeSheet
        visible={sheet === 'compose'} onClose={() => setSheet(null)} composeFor="existing" title={composeTitle} setTitle={setComposeTitle}
        templateKey={templateKey} setTemplateKey={setTemplateKey} templates={FILM_TEMPLATES} memories={memoriesQuery.data?.items ?? []} loadingMemories={memoriesQuery.isLoading}
        selected={selectedMemoryIds} toggle={(id) => setSelectedMemoryIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])}
        closingMessage={closingMessage} setClosingMessage={setClosingMessage} visibility={visibility} setVisibility={setVisibility}
        durationKey={durationKey} setDurationKey={setDurationKey} busy={busy === 'compose'} onCompose={() => void composeAndSave()}
      />

      <Dialog visible={deleteOpen} title="Delete this film project?" body="The film timeline is removed. Memory photographs, videos and voice notes stay in your private library." confirmLabel="Delete film" destructive onConfirm={() => void deleteFilm()} onClose={() => setDeleteOpen(false)} />
    </Stack>
  );
}

function SectionNote() {
  const c = useStudioColors();
  return (
    <Surface tone="surface" style={[styles.noMusic, { backgroundColor: c.panelAlt, borderColor: c.line }]}>
      <Icon name="volume-mute-outline" size={18} color={c.gold} />
      <Text variant="caption" color={c.muted} style={{ flex: 1 }}>Silent films are complete and valid. Music is never added automatically, and no music is placed under Quran recitation. Exports are private files you share yourself.</Text>
    </Surface>
  );
}

function ComposeSheet({ visible, onClose, composeFor, title, setTitle, templateKey, setTemplateKey, templates, memories, loadingMemories, selected, toggle, closingMessage, setClosingMessage, visibility, setVisibility, durationKey, setDurationKey, busy, onCompose }: {
  visible: boolean; onClose: () => void; composeFor: 'new' | 'existing'; title: string; setTitle: (v: string) => void;
  templateKey: string; setTemplateKey: (v: string) => void; templates: FilmTemplateDef[]; memories: MemoryDto[]; loadingMemories: boolean;
  selected: string[]; toggle: (id: string) => void; closingMessage: string; setClosingMessage: (v: string) => void;
  visibility: 'private' | 'shared'; setVisibility: (v: 'private' | 'shared') => void;
  durationKey: 'short' | 'standard' | 'extended'; setDurationKey: (v: 'short' | 'standard' | 'extended') => void;
  busy: boolean; onCompose: () => void;
}) {
  const c = useStudioColors();
  const tpl = filmTemplate(templateKey);
  const photos = memories.filter((m) => m.media.some((x) => x.kind === 'image' || x.kind === 'video' || x.kind === 'audio'));
  return (
    <Sheet visible={visible} title={composeFor === 'new' ? 'Compose a memory film' : 'Re-compose this film'} subtitle="Only the memories you select are used. Nothing is generated about your relationship." onClose={onClose} footer={<Button label={composeFor === 'new' ? 'Compose & save film' : 'Re-compose timeline'} loading={busy} onPress={onCompose} />}>
      <Stack gap={space.sm}>
        <TextField label="Film title" value={title} onChangeText={setTitle} maxLength={160} placeholder="Our year in moments" />
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold" color={c.ink}>Template</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {templates.map((t) => <Chip key={t.key} label={t.title} selected={templateKey === t.key} onPress={() => setTemplateKey(t.key)} />)}
          </ScrollView>
          <Text variant="caption" color={c.muted}>{tpl.title} · {tpl.description} · aspect {tpl.aspect}</Text>
        </Stack>
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold" color={c.ink}>Pacing target</Text>
          <Row wrap gap={space.xs}>{DURATION_CHOICES.map((d) => <Chip key={d.key} label={d.label} selected={durationKey === d.key} onPress={() => setDurationKey(d.key)} />)}</Row>
        </Stack>
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold" color={c.ink}>Select memories ({selected.length} selected)</Text>
          {loadingMemories ? <Loading layout="list" /> : photos.length === 0 ? (
            <Notice tone="warning">No memories with photographs, videos or voice notes yet. Add a memory first in Our Memories.</Notice>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
              {photos.map((memory) => {
                const active = selected.includes(memory.id);
                const cover = memory.coverMediaId ?? memory.media.find((m) => m.kind === 'image')?.id ?? null;
                return (
                  <Pressable key={memory.id} accessibilityRole="checkbox" accessibilityState={{ checked: active }} accessibilityLabel={`${active ? 'Selected' : 'Select'} memory ${memory.title}`} onPress={() => toggle(memory.id)}
                    style={[styles.memoryPick, { borderColor: active ? c.gold : c.line, backgroundColor: c.panel }]}>
                    <View style={styles.memoryPickArt}>
                      {cover ? <MemoryImage mediaId={cover} variant="thumbnail" style={StyleSheet.absoluteFill as never} label={memory.title} /> : <View style={styles.memoryPickEmpty}><Icon name="mic-outline" size={22} color={c.gold} /></View>}
                      {active ? <View style={[styles.pickOrder, { backgroundColor: c.gold }]}><Text variant="caption" weight="bold" color="#FFF">{selected.indexOf(memory.id) + 1}</Text></View> : null}
                    </View>
                    <Text variant="caption" color={c.ink} numberOfLines={2} style={{ padding: 5 }}>{memory.title}</Text>
                    <Text variant="caption" color={c.muted} style={{ paddingHorizontal: 5, paddingBottom: 5 }}>{memory.happenedOn}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </Stack>
        <TextField label="Closing message (optional)" value={closingMessage} onChangeText={setClosingMessage} multiline maxLength={1200} placeholder="A few words you wrote yourself…" />
        {composeFor === 'new' ? (
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Who can see this film?</Text>
            <Segmented value={visibility} onChange={(v) => setVisibility(v as 'private' | 'shared')} label="Film visibility" options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: 'Share with spouse' }]} />
          </Stack>
        ) : null}
        <Notice tone="info">Automatic composition is deterministic: the same selected memories and template always produce the same scene order, timing and transitions. Captions come only from titles, notes and dates you already wrote.</Notice>
      </Stack>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  selectedTemplate: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  templateRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.lg, borderWidth: 1.5 },
  templateIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  filmCard: { width: 168, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  filmThumb: { height: 92, alignItems: 'center', justifyContent: 'center' },
  filmDur: { position: 'absolute', right: 6, bottom: 6, backgroundColor: 'rgba(20,18,24,0.65)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  topBar: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  previewShell: { gap: space.sm, padding: space.sm, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  preview: { borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  previewEmptyArt: { alignItems: 'center', justifyContent: 'center' },
  previewMotif: { width: 92, height: 92, borderRadius: 46, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  previewBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  overlayChip: { position: 'absolute', top: 8, left: 8, width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.35)' },
  scrubTrack: { height: 8, borderRadius: 4, marginTop: 4, position: 'relative' },
  scrubFill: { height: 8, borderRadius: 4 },
  scrubKnob: { position: 'absolute', top: -5, width: 18, height: 18, borderRadius: 9, marginLeft: -9 },
  sceneRow: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: radius.md, padding: space.xs },
  inspector: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  planBox: { gap: 4, padding: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  jobRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space.xs },
  memoryPick: { width: 108, borderRadius: radius.md, borderWidth: 1.5, overflow: 'hidden' },
  memoryPickArt: { height: 92, overflow: 'hidden' },
  memoryPickEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pickOrder: { position: 'absolute', top: 5, right: 5, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  noMusic: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs, padding: space.sm, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
});
