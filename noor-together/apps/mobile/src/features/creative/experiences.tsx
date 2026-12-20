/** Creative experiences: interactive Memory Room, synchronized Virtual Cinema and the private Memory Globe. */
import {
  buildMemoryGlobeData, buildMemoryRoomDisplay, defaultMemoryRoomConfig, globeGraticule, MEMORY_ROOM_OBJECTS, projectGlobePoint,
  type MemoryRoomConfig, type MemoryRoomObjectDef, type MemoryGlobeData, type GlobePoint,
} from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import type { FilmProjectDetailDto, FilmProjectSummaryDto, FilmViewingSessionDto, MemoryDto, MilestoneDto } from '@noor-together/types';
import { Button, Chip, ErrorState, Icon, IconButton, Loading, Row, Segmented, Sheet, Stack, Surface, Text, useToast } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import { readSecureDraft, saveSecureDraft } from '../../lib/local-drafts';
import { MemoryImage, MemoryVoicePlayer, dayLabel } from '../memories/shared';
import { ScenePreview } from './film';
import { Notice, PrivacyNote, StudioHero, StudioSection, useStudioColors } from './shared';

/* ---------------------------------------------------------------------------------------------------------------- Memory Room */

const ROOM_THEMES: Record<MemoryRoomConfig['theme'], { label: string; wall: string; floor: string }> = {
  ivory_museum: { label: 'Ivory Museum', wall: '#FAF3EA', floor: '#D9B4A0' },
  midnight_gallery: { label: 'Midnight Gallery', wall: '#25232B', floor: '#3B3540' },
  botanical_conservatory: { label: 'Botanical Conservatory', wall: '#EAF0E5', floor: '#B7C4AE' },
  warm_library: { label: 'Warm Library', wall: '#F0E2CF', floor: '#8C6A4F' },
};

const OBJECT_ICON: Record<string, string> = {
  frames: 'images-outline', films: 'film-outline', scrapbooks: 'book-outline', voice_memories: 'mic-outline', timeline: 'git-commit-outline',
  postcards: 'albums-outline', keepsakes: 'gift-outline', memories: 'heart-outline', garden: 'flower-outline',
};

export function MemoryRoomScreen() {
  const c = useStudioColors();
  const toast = useToast();
  const me = useMe().data;
  const storageKey = me ? `noor.creative.memory-room.${me.user.id}` : null;
  const [config, setConfig] = useState<MemoryRoomConfig | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const framesQuery = useQuery({ queryKey: ['memories', 'frames', 'room'], queryFn: () => api.memories.frames().list() });
  const scrapbooksQuery = useQuery({ queryKey: ['memories', 'scrapbooks', 'room'], queryFn: () => api.memories.scrapbooks().list() });
  const filmsQuery = useQuery({ queryKey: ['creative', 'films', 'room'], queryFn: () => api.creative.films.list({ limit: 30 }) });
  const voiceQuery = useQuery({ queryKey: ['memories', 'voice', 'room'], queryFn: () => api.memories.voiceMemories() });
  const postcardsQuery = useQuery({ queryKey: ['connect', 'postcards', 'room'], queryFn: () => api.letters.postcards('all') });
  const milestonesQuery = useQuery({ queryKey: ['memories', 'milestones', 'room'], queryFn: () => api.memories.milestones({}) });

  useEffect(() => {
    if (!storageKey || hydrated) return;
    let cancelled = false;
    void (async () => {
      try {
        const saved = await readSecureDraft<MemoryRoomConfig>(storageKey);
        if (!cancelled && saved && Array.isArray(saved.objects) && saved.objects.length) setConfig(saved);
        else if (!cancelled) setConfig(defaultMemoryRoomConfig());
      } catch { if (!cancelled) setConfig(defaultMemoryRoomConfig()); }
      if (!cancelled) setHydrated(true);
    })();
    return () => { cancelled = true; };
  }, [storageKey, hydrated]);

  useEffect(() => {
    if (!hydrated || !storageKey || !config) return;
    const timer = setTimeout(() => { void saveSecureDraft(storageKey, config); }, 500);
    return () => clearTimeout(timer);
  }, [config, hydrated, storageKey]);

  const display = useMemo(() => {
    const frames = (framesQuery.data?.items ?? []).map((f) => ({ id: f.id, memoryId: f.memoryId, mediaId: f.mediaId, caption: f.caption, visibility: 'shared' }));
    const scrapbooks = (scrapbooksQuery.data?.items ?? []).filter((b) => b.visibility === 'shared' && b.status !== 'archived').map((b) => ({ id: b.id, title: b.title, visibility: b.visibility, status: b.status }));
    const films = (filmsQuery.data?.items ?? []).filter((f) => f.visibility === 'shared' && f.status !== 'archived').map((f) => ({ id: f.id, title: f.title, status: f.status, visibility: f.visibility }));
    const voiceMemories = (voiceQuery.data?.items ?? []).filter((m) => m.visibility === 'shared').flatMap((m) => {
      const audio = m.media.find((x) => x.kind === 'audio');
      return audio ? [{ id: m.id, title: m.title, mediaId: audio.id, shared: true }] : [];
    });
    const postcards = (postcardsQuery.data?.items ?? []).filter((p) => p.status !== 'deleted').map((p) => ({ id: p.id, title: p.title ?? 'Postcard', mediaId: p.mediaId, shared: p.status === 'sent' || p.status === 'opened' }));
    const timeline = (milestonesQuery.data?.items ?? []).filter((m) => m.isVisible).map((m) => ({ id: m.id, title: m.title, happenedOn: m.happenedOn, shared: true }));
    return buildMemoryRoomDisplay({ config, frames, scrapbooks, films, voiceMemories, postcards, keepsakes: [], timeline });
  }, [config, framesQuery.data, scrapbooksQuery.data, filmsQuery.data, voiceQuery.data, postcardsQuery.data, milestonesQuery.data]);

  const selected = display.objects.find((o) => o.key === selectedKey) ?? null;
  const themeDef = ROOM_THEMES[display.config.theme] ?? ROOM_THEMES.ivory_museum;

  const applyTheme = (theme: MemoryRoomConfig['theme']) => {
    const t = ROOM_THEMES[theme];
    setConfig((prev) => ({ ...(prev ?? defaultMemoryRoomConfig()), theme, wallColor: t.wall, floorColor: t.floor }));
  };

  const toggleVisible = (key: string) => {
    setConfig((prev) => {
      const base = prev ?? defaultMemoryRoomConfig();
      return { ...base, objects: base.objects.map((o) => o.key === key ? { ...o, visible: !o.visible } : o) };
    });
  };

  const resetRoom = () => {
    setConfig(defaultMemoryRoomConfig());
    setSelectedKey(null);
    toast({ message: 'Room arrangement reset to the museum layout.', tone: 'success' });
  };

  if (!hydrated) return <Loading layout="cards" />;

  const contentFor = selected?.content ?? [];
  const contentSource = selected?.contentSource ?? 'memories';

  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow="INTERACTIVE MEMORY ROOM" title="A small private museum of your life together." body="A warm miniature room where only memories, scrapbooks, films, voice notes and milestones you have already shared appear. Choose a room theme, open an object and revisit the keepsakes inside — private content never enters the room.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" variant="outline" icon="refresh-outline" label="Reset layout" onPress={resetRoom} />
          <Button size="sm" variant="outline" icon="film-outline" label="Virtual Cinema" onPress={() => router.push('/memories/virtual-cinema')} />
        </Row>
      </StudioHero>
      <PrivacyNote>The Memory Room is drawn and arranged on this device, and its theme choices stay on this device. Only shared memories, shared scrapbooks, shared films and shared voice notes are requested from the server; private items are never shown here.</PrivacyNote>

      <StudioSection title="Room theme" subtitle="The room is original procedural artwork — no imported 3D models or external artwork.">
        <Row wrap gap={space.xs}>
          {(Object.keys(ROOM_THEMES) as Array<MemoryRoomConfig['theme']>).map((theme) => (
            <Chip key={theme} label={ROOM_THEMES[theme].label} selected={display.config.theme === theme} onPress={() => applyTheme(theme)} />
          ))}
        </Row>
        <Surface tone="surface" padded={false} style={[styles.room, { borderColor: c.line, backgroundColor: display.config.wallColor || themeDef.wall }]}>
          <View style={[styles.roomWall, { backgroundColor: display.config.wallColor || themeDef.wall }]}>
            <View style={[styles.roomMolding, { backgroundColor: `${themeDef.floor}88` }]} />
            <Text variant="caption" color={display.config.theme === 'midnight_gallery' ? '#EADFD2' : '#6B5B50'} style={{ position: 'absolute', top: 8, left: 10 }}>Shared keepsakes only · {display.objects.filter((o) => o.count > 0 && o.placement.visible).length} objects holding items</Text>
            {display.objects.filter((o) => o.placement.visible).map((object) => {
              const active = selectedKey === object.key;
              const dark = display.config.theme === 'midnight_gallery';
              return (
                <Pressable key={object.key} accessibilityRole="button" accessibilityLabel={`${object.label}, ${object.count} shared item${object.count === 1 ? '' : 's'}`} onPress={() => setSelectedKey(active ? null : object.key)}
                  style={[styles.roomObject, {
                    left: `${Math.round(Math.max(0.02, Math.min(0.86, object.placement.x)) * 100)}%`, top: `${Math.round(Math.max(0.12, Math.min(0.78, object.placement.y)) * 100)}%`,
                    borderColor: active ? c.gold : dark ? '#5D5668' : c.line, backgroundColor: active ? (dark ? '#3B3744' : '#F1E4D2') : (dark ? '#2D2A35' : '#FFFDF8'),
                    transform: [{ scale: Math.max(0.82, Math.min(1.2, object.placement.scale || 1)) }],
                  }]}
                >
                  <Icon name={OBJECT_ICON[object.contentSource] ?? 'sparkles-outline'} size={20} color={c.gold} />
                  <Text variant="caption" color={dark ? '#F3E9DD' : '#392330'} numberOfLines={1} style={{ fontSize: 9, textAlign: 'center' }}>{object.label.split(' ').slice(0, 2).join(' ')}</Text>
                  <View style={[styles.countBadge, { backgroundColor: object.count > 0 ? c.gold : dark ? '#3B3744' : c.line }]}><Text variant="caption" color="#FFF" style={{ fontSize: 9 }}>{object.count}</Text></View>
                </Pressable>
              );
            })}
          </View>
          <View style={[styles.roomFloor, { backgroundColor: display.config.floorColor || themeDef.floor }]}>
            <View style={[styles.roomRug, { backgroundColor: `${themeDef.wall}99`, borderColor: `${c.gold}88` }]} />
          </View>
        </Surface>
        <Text variant="caption" color={c.muted}>Tap any object to open its shared contents. Objects with 0 hold nothing shared yet.</Text>
      </StudioSection>

      {selected ? (
        <StudioSection title={`${selected.label} · ${selected.count} shared item${selected.count === 1 ? '' : 's'}`} subtitle={selected.description}>
          <Surface tone="surface" style={[styles.detailPanel, { backgroundColor: c.panel, borderColor: c.line }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="caption" color={c.gold}>INTERACTION · {selected.interaction.replaceAll('_', ' ')}</Text>
              <Row gap={4}>
                <Button size="sm" variant="outline" label={selected.placement.visible ? 'Hide object' : 'Show object'} onPress={() => toggleVisible(selected.key)} />
                <IconButton icon="close-outline" label="Close object details" size={32} onPress={() => setSelectedKey(null)} />
              </Row>
            </Row>
            {contentFor.length === 0 ? (
              <Notice tone="info">Nothing shared is inside this object yet. Share a relevant memory, scrapbook, film or voice note and it will appear here — private items never do.</Notice>
            ) : contentSource === 'frames' ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
                {(contentFor as Array<{ id: string; mediaId: string | null; caption: string | null; memoryId: string | null }>).map((frame) => (
                  <Pressable key={frame.id} accessibilityRole="button" accessibilityLabel={frame.caption ?? 'Shared framed photograph'} onPress={() => frame.memoryId ? router.push({ pathname: '/memories/memory', params: { id: frame.memoryId } }) : undefined} style={[styles.frameCard, { borderColor: c.line, backgroundColor: c.panelAlt }]}>
                    <View style={styles.frameArt}>{frame.mediaId ? <MemoryImage mediaId={frame.mediaId} variant="gallery" style={StyleSheet.absoluteFill as never} label={frame.caption ?? 'Shared photograph'} /> : <Icon name="image-outline" size={22} color={c.gold} />}</View>
                    <Text variant="caption" color={c.ink} numberOfLines={1} style={{ padding: 5 }}>{frame.caption ?? 'Shared photograph'}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : contentSource === 'scrapbooks' ? (
              <Stack gap={space.xs}>{(contentFor as Array<{ id: string; title: string }>).map((book) => <Button key={book.id} size="sm" variant="outline" icon="book-outline" label={`Read ${book.title}`} onPress={() => router.push({ pathname: '/memories/scrapbook', params: { id: book.id } })} />)}</Stack>
            ) : contentSource === 'films' ? (
              <Stack gap={space.xs}>{(contentFor as Array<{ id: string; title: string; status: string }>).map((film) => (
                <Row key={film.id} gap={space.xs} wrap>
                  <Text variant="small" color={c.ink} style={{ flex: 1 }}>{film.title} · {film.status}</Text>
                  <Button size="sm" variant="outline" label="Open in Film Studio" onPress={() => router.push({ pathname: '/memories/film-studio', params: { id: film.id } })} />
                  <Button size="sm" variant="outline" label="Watch Together" onPress={() => router.push({ pathname: '/memories/virtual-cinema', params: { filmId: film.id } })} />
                </Row>
              ))}</Stack>
            ) : contentSource === 'voice_memories' ? (
              <Stack gap={space.xs}>{(contentFor as Array<{ id: string; title: string; mediaId: string }>).map((voice) => <MemoryVoicePlayer key={voice.id} mediaId={voice.mediaId} label={voice.title} />)}</Stack>
            ) : contentSource === 'postcards' ? (
              <Stack gap={space.xs}>{(contentFor as Array<{ id: string; title: string; mediaId: string | null }>).map((postcard) => (
                <View key={postcard.id} style={[styles.listRow, { borderColor: c.line, backgroundColor: c.panelAlt }]}>
                  {postcard.mediaId ? <View style={styles.postcardArt}><MemoryImage mediaId={postcard.mediaId} variant="thumbnail" style={StyleSheet.absoluteFill as never} label={postcard.title} /></View> : <Icon name="albums-outline" size={20} color={c.gold} />}
                  <Text variant="small" color={c.ink} style={{ flex: 1 }} numberOfLines={2}>{postcard.title}</Text>
                </View>
              ))}</Stack>
            ) : contentSource === 'timeline' ? (
              <Stack gap={space.xs}>{(contentFor as Array<{ id: string; title: string; happenedOn: string }>).map((item) => <Text key={item.id} variant="small" color={c.ink}>· {item.happenedOn} — {item.title}</Text>)}</Stack>
            ) : (
              <Notice tone="info">No shared items of this kind are displayed yet.</Notice>
            )}
            <Text variant="caption" color={c.muted}>Accessibility: {selected.accessibilityLabel}. Arrangement changes are stored on this device only.</Text>
          </Surface>
        </StudioSection>
      ) : null}

      <StudioSection title="Shared items by object" subtitle="A simple list for screen readers and quick navigation.">
        <Stack gap={space.xs}>
          {MEMORY_ROOM_OBJECTS.map((def) => {
            const state = display.objects.find((o) => o.key === def.key);
            return (
              <Pressable key={def.key} accessibilityRole="button" accessibilityLabel={`${def.accessibilityLabel}: ${state?.count ?? 0} shared`} onPress={() => setSelectedKey(def.key)} style={[styles.objectRow, { borderColor: c.line, backgroundColor: c.panel }]}>
                <Icon name={OBJECT_ICON[def.contentSource] ?? 'sparkles-outline'} size={18} color={c.gold} />
                <Stack gap={1} style={{ flex: 1 }}>
                  <Text variant="caption" weight="semibold" color={c.ink}>{def.label}</Text>
                  <Text variant="caption" color={c.muted} numberOfLines={1}>{def.description}</Text>
                </Stack>
                <Text variant="caption" color={c.gold}>{state?.count ?? 0}</Text>
              </Pressable>
            );
          })}
        </Stack>
        <Text variant="caption" color={c.muted}>{display.notice}</Text>
      </StudioSection>
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------------- Virtual Cinema */

function sessionPosition(session: FilmViewingSessionDto, nowMs: number, durationMs: number): number {
  const base = session.positionMs + (session.playing ? Math.max(0, nowMs - session.serverTime) * (session.playbackRate || 1) : 0);
  return Math.max(0, Math.min(durationMs, base));
}

export function VirtualCinemaScreen() {
  const params = useLocalSearchParams<{ filmId?: string; session?: string }>();
  const c = useStudioColors();
  const toast = useToast();
  const me = useMe().data;
  const queryClient = useQueryClient();
  const [selectedFilmId, setSelectedFilmId] = useState<string | null>(typeof params.filmId === 'string' ? params.filmId : null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(typeof params.session === 'string' ? params.session : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const [saveMemoryOpen, setSaveMemoryOpen] = useState(false);
  const [memoryPick, setMemoryPick] = useState<string | null>(null);
  const [previewWidth, setPreviewWidth] = useState(300);
  const previewWidthRef = useRef(300); previewWidthRef.current = previewWidth;
  const cinemaTrackWidthRef = useRef(1);

  const filmsQuery = useQuery({ queryKey: ['creative', 'films', 'cinema-list'], queryFn: () => api.creative.films.list({ limit: 40 }) });
  const sessionsQuery = useQuery({ queryKey: ['creative', 'films', 'cinema-sessions', selectedFilmId], queryFn: () => api.creative.films.cinemaSessions(selectedFilmId!), enabled: Boolean(selectedFilmId), refetchInterval: 5000 });
  const sessionQuery = useQuery({ queryKey: ['creative', 'cinema', activeSessionId], queryFn: () => api.creative.cinema.get(activeSessionId!), enabled: Boolean(activeSessionId), refetchInterval: 1500 });
  const filmDetailQuery = useQuery({ queryKey: ['creative', 'films', 'cinema-film', sessionQuery.data?.filmId], queryFn: () => api.creative.films.get(sessionQuery.data!.filmId), enabled: Boolean(sessionQuery.data?.filmId) });
  const memoriesQuery = useQuery({ queryKey: ['memories', 'list', 'cinema-save'], queryFn: () => api.memories.list({ limit: 30 }), enabled: saveMemoryOpen });

  useEffect(() => { if (!selectedFilmId && filmsQuery.data?.items.length) setSelectedFilmId(filmsQuery.data.items[0]!.id); }, [filmsQuery.data, selectedFilmId]);
  useEffect(() => {
    if (!activeSessionId) return;
    const timer = setInterval(() => setTick(Date.now()), 250);
    return () => clearInterval(timer);
  }, [activeSessionId]);

  const session = sessionQuery.data ?? null;
  const film = filmDetailQuery.data ?? null;
  const filmSummary: FilmProjectSummaryDto | null = (filmsQuery.data?.items ?? []).find((f) => f.id === selectedFilmId) ?? null;
  const durationMs = film?.timeline.durationMs ?? session?.filmDurationMs ?? 0;
  const positionMs = session ? sessionPosition(session, tick, durationMs) : 0;
  const meIsHost = Boolean(session && me?.user.id === session.hostUserId);
  const joined = Boolean(session && me?.user.id && session.participantIds.includes(me.user.id));

  const playback = async (action: Parameters<typeof api.creative.cinema.playback>[1]['action'], extra: Partial<{ positionMs: number; playing: boolean; playbackRate: number }> = {}, key = action) => {
    if (!activeSessionId) return;
    setBusy(key);
    try {
      const updated = await api.creative.cinema.playback(activeSessionId, { action, ...extra });
      queryClient.setQueryData(['creative', 'cinema', activeSessionId], updated);
      setTick(Date.now());
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const startSession = async (filmId: string) => {
    setBusy('create');
    try {
      const created = await api.creative.films.createCinemaSession(filmId);
      setActiveSessionId(created.id); setSelectedFilmId(filmId);
      queryClient.setQueryData(['creative', 'cinema', created.id], created);
      toast({ message: 'Cinema session created. Your spouse can join from their device on the same shared film.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const react = async (kind: FilmViewingSessionDto['reactions'][number]['kind']) => {
    if (!activeSessionId) return;
    try {
      const updated = await api.creative.cinema.react(activeSessionId, { kind, atMs: Math.round(positionMs) });
      queryClient.setQueryData(['creative', 'cinema', activeSessionId], updated);
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  const saveExperienceMemory = async () => {
    if (!activeSessionId || !memoryPick) return;
    setBusy('save-memory');
    try {
      const updated = await api.creative.cinema.saveMemory(activeSessionId, memoryPick);
      queryClient.setQueryData(['creative', 'cinema', activeSessionId], updated);
      setSaveMemoryOpen(false); setMemoryPick(null);
      toast({ message: 'Cinema night linked to your chosen memory.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const seekTo = (nextMs: number) => {
    if (!session) return;
    const clamped = Math.max(0, Math.min(durationMs, Math.round(nextMs)));
    void playback('seek', { positionMs: clamped }, 'seek').then(() => { setTick(Date.now()); });
  };

  const leaveSession = () => { setActiveSessionId(null); setSaveMemoryOpen(false); setMemoryPick(null); };

  if (activeSessionId && session && film) {
    const reactions = session.reactions;
    const hostLabel = meIsHost ? 'Hosted by you' : 'Hosted by your spouse';
    return (
      <Stack gap={space.lg}>
        <Surface tone="surface" style={[styles.cinemaBar, { backgroundColor: '#1B1820', borderColor: '#3B3540' }]}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color="#D9B4A0">VIRTUAL CINEMA · {session.status.toUpperCase()}</Text>
              <Text variant="editorial" color="#FAF3EA" style={{ fontSize: 25, lineHeight: 30 }}>{session.filmTitle}</Text>
              <Text variant="caption" color="#C8BBAE">{hostLabel} · {session.participantIds.length} joined · position {Math.floor(positionMs / 1000)}s / {Math.floor(durationMs / 1000)}s · {session.playing ? 'playing' : 'paused'}</Text>
            </Stack>
            <IconButton icon="close-outline" label="Leave cinema session" size={38} color="#FAF3EA" onPress={leaveSession} />
          </Row>
          <Row wrap gap={4}>
            {!joined ? <Button size="sm" icon="enter-outline" label="Join session" loading={busy === 'join'} onPress={() => void playback('join')} /> : <Chip label="Joined" selected onPress={() => undefined} />}
            <Button size="sm" variant="secondary" icon="hand-left-outline" label="I'm ready" loading={busy === 'ready'} onPress={() => void playback('ready')} />
            {!session.playing ? <Button size="sm" icon="play" label="Play" loading={busy === 'play'} onPress={() => void playback('play', { positionMs: Math.round(positionMs) })} /> : <Button size="sm" variant="secondary" icon="pause" label="Pause" loading={busy === 'pause'} onPress={() => void playback('pause', { positionMs: Math.round(positionMs) })} />}
            <Button size="sm" variant="outline" icon="play-back-outline" label="−10s" onPress={() => seekTo(positionMs - 10_000)} />
            <Button size="sm" variant="outline" icon="play-forward-outline" label="+10s" onPress={() => seekTo(positionMs + 10_000)} />
            <Button size="sm" variant="outline" icon="flag-outline" label="Save cinema night" onPress={() => setSaveMemoryOpen(true)} />
            <Button size="sm" variant="outline" icon="stop-circle-outline" label="End session" loading={busy === 'end'} onPress={() => void playback('end')} />
          </Row>
        </Surface>

        <Surface tone="surface" style={[styles.cinemaStage, { backgroundColor: '#111017', borderColor: '#3B3540' }]}>
          <View onLayout={(event) => { const next = Math.max(240, Math.round(event.nativeEvent.layout.width - 16)); if (Math.abs(next - previewWidthRef.current) > 2) setPreviewWidth(next); }} style={{ alignItems: 'center' }}>
            <ScenePreview timeline={film.timeline} timeMs={positionMs} width={previewWidth} />
          </View>
          <Pressable accessibilityRole="adjustable" accessibilityLabel="Cinema position bar" onLayout={(event) => { cinemaTrackWidthRef.current = Math.max(1, event.nativeEvent.layout.width); }} onPress={(event) => { const fraction = Math.max(0, Math.min(1, event.nativeEvent.locationX / cinemaTrackWidthRef.current)); seekTo(fraction * durationMs); }}
            style={[styles.cinemaTrack, { backgroundColor: '#3A3442' }]}>
            <View style={[styles.cinemaFill, { width: `${durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0}%`, backgroundColor: '#C4A16D' }]} />
          </Pressable>
          <Row wrap gap={space.xs} style={{ justifyContent: 'space-between' }}>
            <Text variant="caption" color="#C8BBAE">The visual preview runs from the same timeline on both devices; no video bytes are sent through realtime.</Text>
            <Button size="sm" variant="outline" icon="refresh-outline" label="Resync" onPress={() => { void sessionQuery.refetch().then(() => setTick(Date.now())); }} />
          </Row>
        </Surface>

        <StudioSection title="Gentle reactions" subtitle="Voluntary gestures only — never read receipts, never required.">
          <Row wrap gap={space.xs}>
            {([['heart', 'heart-outline', 'Heart'], ['smile', 'happy-outline', 'Smile'], ['tear', 'water-outline', 'Tear'], ['surprise', 'sparkles-outline', 'Surprise']] as const).map(([kind, icon, label]) => (
              <Button key={kind} size="sm" variant="outline" icon={icon} label={label} onPress={() => void react(kind)} />
            ))}
          </Row>
          {reactions.length ? (
            <Text variant="caption" color={c.muted}>{reactions.slice(-8).map((r) => `${r.userId === me?.user.id ? 'You' : 'Spouse'} ${r.kind} at ${Math.floor(r.atMs / 1000)}s`).join(' · ')}</Text>
          ) : <Text variant="caption" color={c.muted}>No reactions yet. Enjoy the film quietly if you prefer.</Text>}
        </StudioSection>

        <Notice tone="info">If a device loses connection, rejoin the same session from the list. Playback drift is corrected whenever the session state refreshes. Only films shared with your spouse can be joined by them.</Notice>

        <Sheet visible={saveMemoryOpen} title="Save this cinema night" subtitle="Link the session to a memory you wrote. No new memory is invented for you." onClose={() => setSaveMemoryOpen(false)} footer={<Button label="Link memory" loading={busy === 'save-memory'} disabled={!memoryPick} onPress={() => void saveExperienceMemory()} />}>
          <Stack gap={space.sm}>
            {memoriesQuery.isLoading ? <Loading layout="list" /> : (memoriesQuery.data?.items.length ?? 0) === 0 ? <Notice tone="warning">Write a memory first in Our Memories, then return to link it.</Notice> : (
              <Stack gap={space.xs}>
                {(memoriesQuery.data?.items ?? []).map((memory) => {
                  const active = memoryPick === memory.id;
                  return (
                    <Pressable key={memory.id} accessibilityRole="radio" accessibilityState={{ selected: active }} accessibilityLabel={`Choose memory ${memory.title}`} onPress={() => setMemoryPick(memory.id)} style={[styles.listRow, { borderColor: active ? c.gold : c.line, backgroundColor: active ? c.panelAlt : c.panel }]}>
                      <Icon name={active ? 'radio-button-on' : 'radio-button-off'} size={19} color={active ? c.gold : c.muted} />
                      <Stack gap={1} style={{ flex: 1 }}><Text variant="caption" weight="semibold" color={c.ink}>{memory.title}</Text><Text variant="caption" color={c.muted}>{memory.happenedOn} · {memory.visibility === 'shared' ? 'Shared' : 'Private'}</Text></Stack>
                    </Pressable>
                  );
                })}
              </Stack>
            )}
          </Stack>
        </Sheet>
      </Stack>
    );
  }

  if (activeSessionId && sessionQuery.isLoading) return <Loading layout="cards" />;
  if (activeSessionId && sessionQuery.isError) return <ErrorState message={errorText(sessionQuery.error)} onRetry={() => void sessionQuery.refetch()} />;

  const films = filmsQuery.data?.items ?? [];
  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow="VIRTUAL CINEMA" title="Watch your films together, wherever you are." body="Choose a shared memory film, start a cinema session and keep playback, pauses and seeks in step across two devices. The storyboard preview runs on each device from the same timeline; only tiny playback metadata is synchronized.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" variant="outline" icon="film-outline" label="Film Studio" onPress={() => router.push('/memories/film-studio')} />
          <Button size="sm" variant="outline" icon="home-outline" label="Memory Room" onPress={() => router.push('/memories/memory-room')} />
        </Row>
      </StudioHero>
      <PrivacyNote>Private films can start a session for you alone, but your spouse can never join or discover a private film session. End sessions explicitly; ending or unlinking cancels playback. Reactions are never read receipts and no one is notified that you stopped watching.</PrivacyNote>

      <StudioSection title="Choose a film" subtitle="Only films you can access are listed. Share a film first to watch it together.">
        {filmsQuery.isLoading ? <Loading layout="cards" /> : filmsQuery.isError ? <ErrorState message={errorText(filmsQuery.error)} onRetry={() => void filmsQuery.refetch()} /> : films.length === 0 ? (
          <Notice tone="warning">No film projects yet. Create one in the Film Studio, then return here to watch it together.</Notice>
        ) : (
          <Stack gap={space.xs}>
            {films.map((item) => {
              const active = item.id === selectedFilmId;
              return (
                <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Select film ${item.title}`} onPress={() => { setSelectedFilmId(item.id); setActiveSessionId(null); }} style={[styles.filmSelect, { borderColor: active ? c.gold : c.line, backgroundColor: active ? c.panelAlt : c.panel }]}>
                  <Icon name="film-outline" size={21} color={c.gold} />
                  <Stack gap={1} style={{ flex: 1 }}>
                    <Text variant="caption" weight="semibold" color={c.ink}>{item.title}</Text>
                    <Text variant="caption" color={c.muted}>{item.templateKey} · {item.sceneCount} scenes · {Math.floor(item.durationMs / 1000)}s · {item.visibility === 'shared' ? 'Shared' : 'Private (you only)'} · {item.status}</Text>
                  </Stack>
                  {active ? <Icon name="checkmark-circle" size={18} color={c.gold} /> : null}
                </Pressable>
              );
            })}
          </Stack>
        )}
      </StudioSection>

      {selectedFilmId ? (
        <StudioSection title="Sessions for this film" subtitle={filmSummary?.visibility === 'shared' ? 'Start a new session or rejoin one below.' : 'This film is private; a session can only be opened by you until you share the film in Film Studio.'}>
          <Row wrap gap={space.xs}>
            <Button size="sm" icon="videocam-outline" label="Start cinema session" loading={busy === 'create'} onPress={() => void startSession(selectedFilmId)} />
            <Button size="sm" variant="outline" icon="refresh-outline" label="Refresh sessions" onPress={() => void sessionsQuery.refetch()} />
            <Button size="sm" variant="outline" label="Open Film Studio" onPress={() => router.push({ pathname: '/memories/film-studio', params: { id: selectedFilmId } })} />
          </Row>
          {sessionsQuery.isLoading ? <Loading layout="list" /> : (sessionsQuery.data?.items.length ?? 0) === 0 ? <Notice tone="info">No sessions yet for this film. Start one and invite your spouse to tap Join on their device.</Notice> : (
            <Stack gap={space.xs}>
              {(sessionsQuery.data?.items ?? []).map((item) => (
                <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Join ${item.status} session`} onPress={() => { setActiveSessionId(item.id); setTick(Date.now()); }} style={[styles.listRow, { borderColor: c.line, backgroundColor: c.panel }]}>
                  <Icon name="videocam-outline" size={19} color={c.gold} />
                  <Stack gap={1} style={{ flex: 1 }}>
                    <Text variant="caption" weight="semibold" color={c.ink}>{item.hostUserId === me?.user.id ? 'Your session' : 'Session hosted by your spouse'} · {item.status}</Text>
                    <Text variant="caption" color={c.muted}>{new Date(item.updatedAt).toLocaleString()} · {item.participantIds.length} joined · {item.reactions.length} reactions</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={16} color={c.muted} />
                </Pressable>
              ))}
            </Stack>
          )}
        </StudioSection>
      ) : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------------- Memory Globe */

export function MemoryGlobeScreen() {
  const c = useStudioColors();
  const toast = useToast();
  const [rotation, setRotation] = useState(-20);
  const [autoRotate, setAutoRotate] = useState(true);
  const [year, setYear] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mapQuery = useQuery({ queryKey: ['memories', 'map', 'globe'], queryFn: () => api.memories.map() });

  useEffect(() => {
    if (!autoRotate) return;
    const timer = setInterval(() => setRotation((r) => (r + 2) % 360), 90);
    return () => clearInterval(timer);
  }, [autoRotate]);

  const globe: MemoryGlobeData = useMemo(() => {
    const map = mapQuery.data;
    if (!map) return buildMemoryGlobeData({ memories: [] });
    const memories = map.pins
      .filter((pin) => pin.placeLabel || pin.city || pin.country || (typeof pin.latitude === 'number' && typeof pin.longitude === 'number'))
      .map((pin) => ({
        id: pin.memoryId, label: pin.placeLabel ?? [pin.city, pin.country].filter(Boolean).join(', ') ?? 'A place',
        city: pin.city, country: pin.country,
        precision: pin.precision === 'approximate' ? 'approximate' as const : pin.precision === 'city' ? 'city' as const : 'country' as const,
        latitude: pin.latitude, longitude: pin.longitude, date: pin.happenedOn, memoryId: pin.memoryId, mediaId: pin.coverMediaId,
      }));
    const trips = map.travel.map((trip) => ({ id: trip.id, title: trip.title, destination: trip.destination, startDate: trip.startDate, endDate: trip.endDate }));
    return buildMemoryGlobeData({ memories, trips, year });
  }, [mapQuery.data, year]);

  const selectedPoint: GlobePoint | null = globe.points.find((p) => p.id === selectedId) ?? null;
  const width = 320; const height = 320;
  const graticule = useMemo(() => globeGraticule(width, height, rotation, 15), [rotation]);
  const projected = useMemo(() => globe.points.map((point) => ({ point, ...projectGlobePoint(point, rotation, width, height, 15) })), [globe.points, rotation]);

  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow="MEMORY GLOBE" title="The places that hold your story." body="A lightweight 2.5D wireframe globe built only from the approximate city or country labels and voluntary coordinates you added to memories and trips. Rotate it by dragging the buttons, pick a year and tap a glowing point to revisit a place.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" variant="outline" icon="map-outline" label="Memory Map" onPress={() => router.push('/memories/map')} />
          <Button size="sm" variant="outline" icon="airplane-outline" label="Travel journals" onPress={() => router.push('/memories/travel')} />
        </Row>
      </StudioHero>
      <PrivacyNote>The Memory Globe never uses precise GPS metadata, continuous location tracking or third-party map tiles. Places without approximate coordinates are positioned at the country level as an estimated placeholder and marked approximate. No travel route is invented unless you listed it.</PrivacyNote>

      {mapQuery.isLoading ? <Loading layout="cards" /> : mapQuery.isError ? <ErrorState message={errorText(mapQuery.error)} onRetry={() => void mapQuery.refetch()} /> : (
        <>
          <StudioSection title="Filter by year" subtitle="Only memories from the chosen year are plotted.">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 2 }}>
              <Chip label="All years" selected={year === null} onPress={() => setYear(null)} />
              {globe.availableYears.map((y) => <Chip key={y} label={String(y)} selected={year === y} onPress={() => setYear(y)} />)}
            </ScrollView>
          </StudioSection>

          <Surface tone="surface" style={[styles.globeShell, { backgroundColor: '#1D2433', borderColor: c.line }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" color="#D9B4A0">PRIVATE MEMORY GLOBE</Text>
              <Button size="sm" variant="outline" label={autoRotate ? 'Pause rotation' : 'Auto-rotate'} onPress={() => setAutoRotate((v) => !v)} />
            </Row>
            <View style={{ alignItems: 'center' }}>
              <Svg width={width} height={height}>
                <Circle cx={width / 2} cy={height / 2} r={Math.min(width, height) * 0.42} fill="#24314A" stroke="#C4A16D" strokeWidth={1.4} />
                {graticule.map((line, index) => {
                  const visible = line.filter((p) => p.visible);
                  if (visible.length < 2) return null;
                  const d = visible.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
                  return <Path key={index} d={d} stroke="#7084A8" strokeOpacity={0.32} strokeWidth={0.8} fill="none" />;
                })}
                {projected.filter((p) => p.visible).map(({ point, x, y, depth }) => (
                  <Circle key={point.id} cx={x} cy={y} r={selectedId === point.id ? 7 : 4.5 + Math.min(3, point.memoryCount * 0.6)} fill={selectedId === point.id ? '#FAF3EA' : '#D9B4A0'} stroke="#1D2433" strokeWidth={1.5} opacity={0.55 + Math.max(0, depth) * 0.45} onPress={() => setSelectedId(point.id)} />
                ))}
              </Svg>
            </View>
            <Row wrap gap={space.xs} style={{ justifyContent: 'center' }}>
              <IconButton icon="chevron-back-outline" label="Rotate globe left" size={38} color="#FAF3EA" onPress={() => { setAutoRotate(false); setRotation((r) => r - 20); }} />
              <Button size="sm" variant="outline" label="Rotate right" icon="chevron-forward-outline" onPress={() => { setAutoRotate(false); setRotation((r) => r + 20); }} />
              <Button size="sm" variant="outline" icon="compass-outline" label="Reset view" onPress={() => { setRotation(-20); setAutoRotate(true); setSelectedId(null); }} />
            </Row>
            <Text variant="caption" color="#B9AF9F" center>Drag isn't needed — tap the rotate buttons or let the globe turn gently. {globe.points.length} approximate place{globe.points.length === 1 ? '' : 's'} · {globe.trips.length} trip{globe.trips.length === 1 ? '' : 's'} · rotation {Math.round(((rotation % 360) + 360) % 360)}°</Text>
          </Surface>

          {selectedPoint ? (
            <StudioSection title={selectedPoint.label} subtitle={`${[selectedPoint.city, selectedPoint.country].filter(Boolean).join(', ') || 'Approximate place'} · ${selectedPoint.approximate ? 'Approximate position' : 'Approximate coordinates you entered'} · ${selectedPoint.memoryCount} memor${selectedPoint.memoryCount === 1 ? 'y' : 'ies'}`}>
              <Surface tone="surface" style={[styles.pointCard, { backgroundColor: c.panel, borderColor: c.line }]}>
                {selectedPoint.mediaIds[0] ? <View style={styles.pointArt}><MemoryImage mediaId={selectedPoint.mediaIds[0]} variant="gallery" style={StyleSheet.absoluteFill as never} label={selectedPoint.label} /></View> : <View style={[styles.pointArt, { alignItems: 'center', justifyContent: 'center', backgroundColor: c.panelAlt }]}><Icon name="location-outline" size={30} color={c.gold} /></View>}
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="caption" color={c.gold}>{selectedPoint.dates.slice(0, 4).join(' · ') || 'Dates not recorded'}</Text>
                  <Text variant="caption" color={c.ink}>Precision: {selectedPoint.precision === 'approximate' ? 'approximate coordinates' : selectedPoint.precision + '-level label'}. Used only for this 2.5D projection.</Text>
                  {selectedPoint.memoryIds.slice(0, 3).map((memoryId, index) => <Button key={memoryId} size="sm" variant="outline" label={`Open memory ${index + 1}`} onPress={() => router.push({ pathname: '/memories/memory', params: { id: memoryId } })} />)}
                  <Button size="sm" variant="outline" icon="close-outline" label="Close place" onPress={() => setSelectedId(null)} />
                </Stack>
              </Surface>
            </StudioSection>
          ) : null}

          <StudioSection title="Places in your story" subtitle="The same points as a readable, screen-reader friendly list.">
            {globe.points.length === 0 ? <Notice tone="info">No places yet. Add an approximate city or country to a memory in the memory editor, then return here.</Notice> : (
              <Stack gap={space.xs}>
                {globe.points.map((point) => (
                  <Pressable key={point.id} accessibilityRole="button" accessibilityLabel={`Show ${point.label}, ${point.memoryCount} memories`} onPress={() => { setSelectedId(point.id); setAutoRotate(false); }} style={[styles.listRow, { borderColor: selectedId === point.id ? c.gold : c.line, backgroundColor: c.panel }]}>
                    <Icon name="location-outline" size={18} color={c.gold} />
                    <Stack gap={1} style={{ flex: 1 }}>
                      <Text variant="caption" weight="semibold" color={c.ink}>{point.label}</Text>
                      <Text variant="caption" color={c.muted}>{[point.city, point.country].filter(Boolean).join(', ') || 'Approximate place'} · {point.memoryCount} memor{point.memoryCount === 1 ? 'y' : 'ies'}{point.approximate ? ' · approximate' : ''}</Text>
                    </Stack>
                  </Pressable>
                ))}
              </Stack>
            )}
            <Text variant="caption" color={c.muted}>{globe.notice}</Text>
          </StudioSection>

          {globe.trips.length > 0 ? (
            <StudioSection title="Trips on the globe" subtitle="Only routes you explicitly recorded are connected; places are approximated.">
              <Stack gap={space.xs}>
                {globe.trips.map((trip) => (
                  <View key={trip.id} style={[styles.listRow, { borderColor: c.line, backgroundColor: c.panel }]}>
                    <Icon name="airplane-outline" size={18} color={c.gold} />
                    <Stack gap={1} style={{ flex: 1 }}>
                      <Text variant="caption" weight="semibold" color={c.ink}>{trip.title} · {trip.destination}</Text>
                      <Text variant="caption" color={c.muted}>{trip.points.length} place{trip.points.length === 1 ? '' : 's'} · {trip.connections.length ? `${trip.connections.length} linked leg${trip.connections.length === 1 ? '' : 's'}` : 'no route line (destination not matched to a place)'}</Text>
                    </Stack>
                    <Button size="sm" variant="outline" label="Open journal" onPress={() => router.push({ pathname: '/memories/travel-detail', params: { id: trip.id } })} />
                  </View>
                ))}
              </Stack>
            </StudioSection>
          ) : null}
        </>
      )}
    </Stack>
  );
}

const styles = StyleSheet.create({
  room: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  roomWall: { height: 292, position: 'relative', overflow: 'hidden' },
  roomMolding: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, opacity: 0.6 },
  roomFloor: { height: 74, alignItems: 'center', justifyContent: 'center' },
  roomRug: { width: '62%', height: 46, borderRadius: 24, borderWidth: 1.5, opacity: 0.92 },
  roomObject: { position: 'absolute', width: 74, minHeight: 64, borderWidth: 1.5, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', padding: 5, gap: 2 },
  countBadge: { position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  detailPanel: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  frameCard: { width: 126, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  frameArt: { width: 126, height: 104, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#E7DACB' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space.sm },
  objectRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.sm },
  postcardArt: { width: 48, height: 40, borderRadius: 6, overflow: 'hidden' },
  cinemaBar: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  cinemaStage: { gap: space.sm, padding: space.sm, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  cinemaTrack: { height: 10, borderRadius: 5, overflow: 'hidden' },
  cinemaFill: { height: 10, borderRadius: 5 },
  filmSelect: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1.5, borderRadius: radius.lg, padding: space.sm },
  globeShell: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  pointCard: { flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  pointArt: { width: 104, height: 124, borderRadius: radius.md, overflow: 'hidden' },
});
