/** Shared Our Memories mobile primitives: authorized media, image optimization, voice capture, editorial cards. */
import { memoriesPalette, motion, radius, space, type as typeTokens } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import type { MediaAssetDto, MemoryDto, MemoryVisibility } from '@noor-together/types';
import { Button, Chip, Icon, IconButton, Pill, PressableScale, Row, Segmented, Stack, Surface, Text, useTheme, useToast, MemoriesSprig } from '@noor-together/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { API_BASE, api, errorText, tokenStore } from '../../lib/api';
import { useMe } from '../../lib/hooks';

export const M = memoriesPalette;

export function useMemorialColors() {
  const { scheme, colors } = useTheme();
  const light = scheme === 'light';
  return {
    scheme, theme: colors, light,
    bg: light ? M.warmIvory : '#1B1715',
    paper: light ? '#FFFBF4' : '#26201D',
    paperAlt: light ? '#F3E8DA' : '#2E2521',
    ink: light ? M.espresso : '#F4E9DB',
    inkMuted: light ? '#7A6258' : '#CBB8A8',
    line: light ? '#E4D3BF' : '#41332C',
    rose: light ? M.dustyRose : '#DDA19C',
    gold: light ? '#9B7A44' : M.antiqueGold,
    champagne: M.champagne,
    navy: M.midnightNavy,
  };
}

/** Editorial heading block with original botanical sprig and generous whitespace. */
export function MemoriesHero({ eyebrow, title, body, children, centered = false }: { eyebrow?: string; title: string; body?: string; children?: ReactNode; centered?: boolean }) {
  const c = useMemorialColors();
  return (
    <View style={[styles.hero, { backgroundColor: c.paperAlt, borderColor: c.line }]}>
      <MemoriesSprig width={64} height={32} />
      {eyebrow ? <Text variant="label" color={c.gold}>{eyebrow.toUpperCase()}</Text> : null}
      <Text variant="display" color={c.ink} style={[styles.heroTitle, centered && { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text color={c.inkMuted} style={[styles.heroBody, centered && { textAlign: 'center' }]}>{body}</Text> : null}
      {children}
    </View>
  );
}

/** Loads an authorized private image source with an optional optimized variant. */
export function useMemoryImageSource(mediaId: string | null | undefined, variant?: 'thumbnail' | 'gallery' | 'fullscreen' | 'preview') {
  const [source, setSource] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    if (!mediaId || !API_BASE) { setSource(null); return; }
    void tokenStore.get().then((tokens) => {
      if (!active || !tokens) return;
      setSource({ uri: `${API_BASE}/api/v1/memories/media/${encodeURIComponent(mediaId)}${variant ? `?variant=${variant}` : ''}`, headers: { authorization: `Bearer ${tokens.accessToken}` } });
    });
    return () => { active = false; };
  }, [mediaId, variant]);
  return { source, failed, setFailed };
}

/** Authorized, lazy private media with graceful missing-media and failure states. */
export function MemoryImage({ mediaId, variant = 'gallery', style, label, video, rounded = false, resizeMode = 'cover' }: {
  mediaId: string | null | undefined; variant?: 'thumbnail' | 'gallery' | 'fullscreen' | 'preview'; style?: StyleProp<ImageStyle>; label?: string; video?: boolean; rounded?: boolean; resizeMode?: 'cover' | 'contain';
}) {
  const { colors } = useTheme();
  const { source, failed, setFailed } = useMemoryImageSource(mediaId, variant);
  const [loading, setLoading] = useState(true);
  useEffect(() => { setLoading(true); }, [mediaId, variant]);
  if (!mediaId || failed) {
    return (
      <View accessibilityLabel={failed ? 'This media could not be loaded' : 'No image yet'} style={[styles.imageFallback, rounded && { borderRadius: radius.lg }, style as StyleProp<ViewStyle>, { backgroundColor: colors.surfaceMuted }]}>
        <Icon name={failed ? 'image-outline' : 'images-outline'} size={24} color={colors.textMuted} />
      </View>
    );
  }
  if (!source) return <View style={[styles.imageFallback, rounded && { borderRadius: radius.lg }, style as StyleProp<ViewStyle>, { backgroundColor: colors.surfaceMuted }]}><ActivityIndicator color={colors.primary} /></View>;
  return (
    <View style={[styles.imageWrap, rounded && { borderRadius: radius.lg, overflow: 'hidden' }, style as StyleProp<ViewStyle>]}>
      <Image source={source} style={StyleSheet.absoluteFill as StyleProp<ImageStyle>} resizeMode={resizeMode} accessibilityLabel={label ?? 'Private memory image'} onLoadEnd={() => setLoading(false)} onError={() => { setLoading(false); setFailed(true); }} />
      {loading ? <View style={[StyleSheet.absoluteFill, styles.imageLoading, { backgroundColor: colors.surfaceMuted }]}><ActivityIndicator color={colors.primary} /></View> : null}
      {video ? <View style={styles.videoBadge}><Icon name="play" size={20} color="#FFF" /><Text variant="caption" weight="semibold" color="#FFF">Video</Text></View> : null}
    </View>
  );
}

/** Downloads an authorized private/export asset to the device and opens the share sheet. */
export async function downloadAndShareMedia(mediaId: string, mime: string, fileName?: string): Promise<boolean> {
  if (!API_BASE) return false;
  const tokens = await tokenStore.get();
  if (!tokens) return false;
  const ext = mime.includes('pdf') ? 'pdf' : mime.includes('png') ? 'png' : mime.includes('jpeg') ? 'jpg' : mime.includes('mp4') ? 'mp4' : mime.includes('json') ? 'json' : mime.includes('audio') ? 'm4a' : 'bin';
  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!dir) return false;
  const target = `${dir}noor-memory-${mediaId}.${ext}`;
  await FileSystem.downloadAsync(`${API_BASE}/api/v1/memories/media/${encodeURIComponent(mediaId)}`, target, { headers: { authorization: `Bearer ${tokens.accessToken}` } });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(target, { mimeType: mime, dialogTitle: fileName ?? 'NOOR Together keepsake' });
  return true;
}

/** Picks a photograph, generates optimized derivatives locally, uploads privately and returns the media asset. */
export async function pickAndUploadImage(): Promise<MediaAssetDto | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.95, allowsMultipleSelection: false });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;
  // Local optimization: main image max 2560px JPEG (preserves aspect, strips extra metadata by re-encoding).
  const main = await manipulateAsync(asset.uri, asset.width > 2560 ? [{ resize: { width: 2560 } }] : [], { compress: 0.86, format: SaveFormat.JPEG });
  const mainData = await (await fetch(main.uri)).arrayBuffer();
  const uploaded = await api.memories.media.upload(mainData, 'image/jpeg', { kind: 'image', originalName: asset.fileName ?? 'memory.jpg', width: main.width, height: main.height, metadataRemoved: true });
  // Thumbnail and gallery variants keep the gallery light.
  try {
    const thumb = await manipulateAsync(main.uri, [{ resize: { width: Math.min(420, main.width) } }], { compress: 0.72, format: SaveFormat.JPEG });
    const thumbData = await (await fetch(thumb.uri)).arrayBuffer();
    await api.memories.media.uploadVariant(uploaded.media.id, 'thumbnail', thumbData, 'image/jpeg');
    const gallery = await manipulateAsync(main.uri, [{ resize: { width: Math.min(1280, main.width) } }], { compress: 0.78, format: SaveFormat.JPEG });
    const galleryData = await (await fetch(gallery.uri)).arrayBuffer();
    await api.memories.media.uploadVariant(uploaded.media.id, 'gallery', galleryData, 'image/jpeg');
  } catch { /* variants are an optimization; the original remains usable */ }
  return uploaded.media;
}

export async function pickAndUploadVideo(): Promise<MediaAssetDto | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 0.8, videoMaxDuration: 600 });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;
  const data = await (await fetch(asset.uri)).arrayBuffer();
  const mime = asset.mimeType && ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'].includes(asset.mimeType) ? asset.mimeType : 'video/mp4';
  // Video is uploaded as chosen (no transcoding on device), so embedded metadata is NOT stripped.
  const uploaded = await api.memories.media.upload(data, mime, { kind: 'video', originalName: asset.fileName ?? 'memory.mp4', width: asset.width, height: asset.height, durationMs: asset.duration ? Math.round(asset.duration) : null, metadataRemoved: false });
  return uploaded.media;
}

export async function uploadAudioUri(uri: string, durationMs: number): Promise<MediaAssetDto | null> {
  const data = await (await fetch(uri)).arrayBuffer();
  const uploaded = await api.memories.media.upload(data, 'audio/mp4', { kind: 'audio', originalName: 'voice-memory.m4a', durationMs, metadataRemoved: false });
  return uploaded.media;
}

/** Recording is explicit: microphone permission is requested only when the user presses Record. */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [local, setLocal] = useState<{ uri: string; durationMs: number } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);
  const start = async (): Promise<string | null> => {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) return 'Microphone permission is needed to record a voice memory.';
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true); setPaused(false); setSeconds(0); setLocal(null);
    timer.current = setInterval(() => setSeconds((s) => (s >= 1800 ? s : s + 1)), 1000);
    return null;
  };
  const pause = () => { if (!recording) return; if (paused) { recorder.record(); setPaused(false); } else { recorder.pause(); setPaused(true); } };
  const stop = async (): Promise<{ uri: string; durationMs: number } | null> => {
    clearInterval(timer.current);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      setRecording(false); setPaused(false);
      const uri = recorder.uri;
      if (!uri) return null;
      const durationMs = Math.max(1000, seconds * 1000);
      const value = { uri, durationMs };
      setLocal(value);
      return value;
    } catch { setRecording(false); setPaused(false); return null; }
  };
  return { recording, paused, seconds, local, start, pause, stop, setLocal };
}

export const dayLabel = (iso: string) => formatDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
export const shortDay = (iso: string) => formatDate(iso, { day: 'numeric', month: 'short' });
export const categoryLabel = (key: string) => key.replaceAll('_', ' ').replace(/\b\w/g, (m) => m.toUpperCase());

export function VisibilityBadge({ visibility, mine = true }: { visibility: MemoryVisibility; mine?: boolean }) {
  const c = useMemorialColors();
  return (
    <View style={[styles.badge, { backgroundColor: visibility === 'shared' ? (c.light ? '#F7E7E4' : '#3B2A28') : c.paper, borderColor: c.line }]}>
      <Icon name={visibility === 'shared' ? 'people-outline' : 'lock-closed-outline'} size={12} color={visibility === 'shared' ? c.rose : c.inkMuted} />
      <Text variant="caption" weight="semibold" color={visibility === 'shared' ? c.rose : c.inkMuted}>{visibility === 'shared' ? (mine ? 'Shared with spouse' : 'Shared with you') : 'Only you'}</Text>
    </View>
  );
}

export function VisibilityControl({ value, onChange, partnerExists }: { value: MemoryVisibility; onChange: (v: MemoryVisibility) => void; partnerExists: boolean }) {
  const c = useMemorialColors();
  return (
    <Stack gap={space.xs}>
      <Segmented value={value} onChange={onChange} label="Who can see this memory?" options={[
        { value: 'private', label: 'Only me', icon: 'lock-closed-outline' },
        { value: 'shared', label: 'Share with spouse', icon: 'people-outline' },
      ]} />
      <Text variant="small" color={c.inkMuted}>
        {value === 'private' ? 'Private memories stay hidden from your spouse until you choose to share them.' : partnerExists ? 'Your spouse can view this memory and its attached media. Only you can edit or delete it.' : 'Pair with your spouse to share this memory. It stays private until then.'}
      </Text>
    </Stack>
  );
}

export function MemoryCard({ memory, onPress, compact, showVisibility = true }: { memory: MemoryDto; onPress?: () => void; compact?: boolean; showVisibility?: boolean }) {
  const c = useMemorialColors();
  const cover = memory.coverMediaId ?? memory.media.find((m) => m.kind === 'image')?.id ?? null;
  const coverMedia = memory.media.find((m) => m.id === cover);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${memory.title}, ${dayLabel(memory.happenedOn)}`} onPress={onPress} style={styles.cardOuter}
      contentStyle={[styles.memoryCard, { backgroundColor: c.paper, borderColor: c.line }, compact && { width: 190 }]}>
      <View style={[styles.cardMedia, { backgroundColor: c.paperAlt }]}>
        {cover ? <MemoryImage mediaId={cover} variant="thumbnail" style={{ width: '100%', height: '100%' }} video={coverMedia?.kind === 'video'} label={memory.title} /> : (
          <View style={styles.noPhoto}><Icon name="albums-outline" size={26} color={c.gold} /><Text variant="caption" color={c.inkMuted}>A written memory</Text></View>
        )}
        {memory.isFavorite ? <View style={styles.favBadge}><Icon name="heart" size={14} color="#FFF" /></View> : null}
      </View>
      <Stack gap={4} style={{ padding: space.sm }}>
        <Text variant="caption" color={c.gold} style={{ letterSpacing: 0.8 }}>{dayLabel(memory.happenedOn).toUpperCase()} · {categoryLabel(memory.category).toUpperCase()}</Text>
        <Text variant="editorial" color={c.ink} numberOfLines={2} style={{ fontSize: 20, lineHeight: 25 }}>{memory.title}</Text>
        {memory.description && !compact ? <Text variant="small" color={c.inkMuted} numberOfLines={2}>{memory.description}</Text> : null}
        <Row gap={6} wrap>
          {memory.media.some((m) => m.kind === 'image') ? <Pill tone="surfaceMuted" icon="images-outline" label={`${memory.media.filter((m) => m.kind === 'image').length} photo${memory.media.filter((m) => m.kind === 'image').length === 1 ? '' : 's'}`} /> : null}
          {memory.media.some((m) => m.kind === 'video') ? <Pill tone="surfaceMuted" icon="videocam-outline" label="Video" /> : null}
          {memory.media.some((m) => m.kind === 'audio') ? <Pill tone="surfaceMuted" icon="mic-outline" label="Voice" /> : null}
          {showVisibility ? <VisibilityBadge visibility={memory.visibility} mine={memory.mine} /> : null}
        </Row>
      </Stack>
    </PressableScale>
  );
}

export function MemoriesSection({ title, subtitle, action, onAction, children }: { title: string; subtitle?: string; action?: string; onAction?: () => void; children: ReactNode }) {
  const c = useMemorialColors();
  return (
    <Stack gap={space.sm}>
      <Row align="flex-end" style={{ justifyContent: 'space-between' }}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="editorial" color={c.ink}>{title}</Text>
          {subtitle ? <Text variant="small" color={c.inkMuted}>{subtitle}</Text> : null}
        </Stack>
        {action && onAction ? <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} hitSlop={12}><Text variant="small" weight="semibold" color={c.gold}>{action}</Text></Pressable> : null}
      </Row>
      {children}
    </Stack>
  );
}

export function PrivacyNote({ children, icon = 'lock-closed-outline' }: { children: ReactNode; icon?: string }) {
  const c = useMemorialColors();
  return (
    <Row gap={space.xs} align="flex-start" style={[styles.note, { backgroundColor: c.paperAlt, borderColor: c.line }]}>
      <Icon name={icon} size={16} color={c.gold} />
      <Text variant="caption" color={c.inkMuted} style={{ flex: 1, lineHeight: 18 }}>{children}</Text>
    </Row>
  );
}

export function InlineError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Surface tone="dangerSoft" style={{ gap: space.sm }}>
      <Text color="#8A2B22">{message}</Text>
      {onRetry ? <Button size="sm" variant="outline" label="Try again" onPress={onRetry} /> : null}
    </Surface>
  );
}

export function ActionChips<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; icon?: string }[]; onChange: (v: T) => void }) {
  return <Row wrap gap={space.xs}>{options.map((o) => <Chip key={o.value} label={o.label} icon={o.icon} selected={value === o.value} onPress={() => onChange(o.value)} />)}</Row>;
}

/** Small hook wrapping useQuery with a consistent loading/error contract for memory data. */
export function useMemoryQuery<T>(key: (string | number | boolean | null | undefined)[], fn: () => Promise<T>, options?: { enabled?: boolean }) {
  return useQuery({ queryKey: ['memories', ...key], queryFn: fn, enabled: options?.enabled ?? true });
}

export function useInvalidateMemories() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['memories'] });
}

export function useMePair() {
  const me = useMe();
  return { me: me.data, partner: me.data?.couple?.partner ?? null, coupleId: me.data?.couple?.id ?? null };
}

export const formatClock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

/** Authorized voice playback from the Our Memories media endpoint. */
export function MemoryVoicePlayer({ mediaId, label, compact }: { mediaId: string; label?: string; compact?: boolean }) {
  const c = useMemorialColors();
  const [source, setSource] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  useEffect(() => {
    let active = true;
    if (!API_BASE) return;
    void tokenStore.get().then((tokens) => {
      if (!active || !tokens) return;
      setSource({ uri: `${API_BASE}/api/v1/memories/media/${encodeURIComponent(mediaId)}`, headers: { authorization: `Bearer ${tokens.accessToken}` } });
    });
    return () => { active = false; };
  }, [mediaId]);
  if (!source) return <Row gap={space.xs}><ActivityIndicator color={c.rose} /><Text variant="caption" color={c.inkMuted}>Loading voice memory…</Text></Row>;
  return <VoicePlayerInner source={source} label={label} compact={compact} />;
}

function VoicePlayerInner({ source, label, compact }: { source: { uri: string; headers: Record<string, string> }; label?: string; compact?: boolean }) {
  const c = useMemorialColors();
  const player = useAudioPlayer(source, { updateInterval: 150 });
  const status = useAudioPlayerStatus(player);
  const duration = status.duration > 0 ? status.duration : 1;
  const progress = Math.min(1, Math.max(0, status.currentTime / duration));
  const bars = useMemo(() => Array.from({ length: compact ? 20 : 32 }, (_, i) => 18 + Math.round(Math.abs(Math.sin(i * 0.78 + 0.4)) * 78)), [compact]);
  const toggle = () => { if (status.playing) player.pause(); else { if (status.currentTime >= duration - 0.05) void player.seekTo(0); player.play(); } };
  return (
    <View accessibilityLabel={label ?? 'Voice memory player'} style={[styles.voicePlayer, compact && { padding: space.xs }, { backgroundColor: c.paper, borderColor: c.line }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause voice memory' : 'Play voice memory'} onPress={toggle}
        style={[styles.voicePlay, { backgroundColor: c.rose }]}>
        <Icon name={status.playing ? 'pause' : 'play'} size={compact ? 18 : 22} color="#FFF" />
      </Pressable>
      <Stack gap={4} style={{ flex: 1 }}>
        <View style={[styles.waveRow, compact && { height: 24 }]} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
          {bars.map((v, i) => <View key={i} style={[styles.waveBar, { height: Math.max(4, (compact ? 22 : 32) * (v / 100)), backgroundColor: i / bars.length <= progress ? c.rose : c.line }]} />)}
        </View>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="caption" color={c.inkMuted}>{formatClock(status.currentTime * 1000)} / {formatClock((status.duration || 0) * 1000)}</Text>
          <Text variant="caption" color={c.gold}>Voice memory</Text>
        </Row>
      </Stack>
    </View>
  );
}

/** Authorized native video playback. Interrupted playback simply stays paused and can be resumed. */
export function MemoryVideoPlayer({ mediaId, style, label }: { mediaId: string; style?: StyleProp<ViewStyle>; label?: string }) {
  const c = useMemorialColors();
  const [source, setSource] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  useEffect(() => {
    let active = true;
    if (!API_BASE) return;
    void tokenStore.get().then((tokens) => {
      if (!active || !tokens) return;
      setSource({ uri: `${API_BASE}/api/v1/memories/media/${encodeURIComponent(mediaId)}`, headers: { authorization: `Bearer ${tokens.accessToken}` } });
    });
    return () => { active = false; };
  }, [mediaId]);
  if (!source) return <View style={[styles.videoFallback, style, { backgroundColor: c.paperAlt }]}><ActivityIndicator color={c.rose} /><Text variant="caption" color={c.inkMuted}>{API_BASE ? 'Loading video…' : 'No server configured'}</Text></View>;
  return <VideoPlayerInner source={source} style={style} label={label} />;
}

function VideoPlayerInner({ source, style, label }: { source: { uri: string; headers: Record<string, string> }; style?: StyleProp<ViewStyle>; label?: string }) {
  const player = useVideoPlayer(source, (p) => { p.loop = false; });
  return (
    <View style={[styles.videoWrap, style]} accessible accessibilityLabel={label ?? 'Private video memory'}>
      <VideoView player={player} style={StyleSheet.absoluteFill as StyleProp<ViewStyle>} nativeControls contentFit="contain" />
    </View>
  );
}

export function openMemory(id: string) { router.push({ pathname: '/memories/memory', params: { id } }); }
export function openAlbum(id: string) { router.push({ pathname: '/memories/album', params: { id } }); }
export function openScrapbook(id: string, page?: string) { router.push({ pathname: '/memories/scrapbook', params: page ? { id, page } : { id } }); }
export function openCapsule(id: string) { router.push({ pathname: '/memories/capsule', params: { id } }); }

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: space.xl, gap: space.xs, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden' },
  heroTitle: { marginTop: 2 },
  heroBody: { lineHeight: 23, marginTop: 4 },
  imageWrap: { overflow: 'hidden', backgroundColor: '#E9DFD2' },
  imageFallback: { alignItems: 'center', justifyContent: 'center', minHeight: 90 },
  imageLoading: { alignItems: 'center', justifyContent: 'center' },
  videoBadge: { position: 'absolute', bottom: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(24,20,18,0.72)', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
  cardOuter: { flexGrow: 1, flexBasis: '46%' },
  memoryCard: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2, minHeight: 220 },
  cardMedia: { height: 150, width: '100%' },
  noPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  favBadge: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(183,125,121,0.92)', alignItems: 'center', justifyContent: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  note: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.md, padding: space.sm, gap: space.xs },
  voicePlayer: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.lg, padding: space.sm },
  voicePlay: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  waveRow: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 32 },
  waveBar: { flex: 1, borderRadius: 2, minWidth: 2 },
  videoWrap: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#17120F', minHeight: 200 },
  videoFallback: { borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 160 },
});
