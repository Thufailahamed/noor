import { radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import type { Drawing, DrawingStroke, OpenWhenLetter, Postcard, PostcardTemplate, VoiceLetter } from '@noor-together/types';
import {
  AppreciationArt, Button, CategoryCover, Chip, DateField, Dialog, DrawingPreview, EmptyState, ErrorState, Icon, IconButton,
  Loading, Pill, PostcardArt, PressableScale, Row, Section, Segmented, Select, Stack, StationeryArt, Surface, Text, TextField,
  VoiceCoverArt, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { api, errorText, queryClient } from '../../lib/api';
import { useAction, useMe, useOffline } from '../../lib/hooks';
import { PersonLabel, PrivateImage, clearLocalDraft, loadLocalDraft, pickPhoto, saveLocalDraft, usePeople, when } from './ui';
import { VoicePlayer, formatDuration } from './voice-player';

const useW = () => Math.min(useWindowDimensions().width - space.gutter * 2, 600);

/* ---------------------------------------------------------------------------------------------------------- */
/* Drawing canvas                                                                                              */
/* ---------------------------------------------------------------------------------------------------------- */

const PEN_COLORS = ['#2E2A33', '#C45A86', '#405FE0', '#5E9C7E', '#D9945A', '#8A6EC2', '#B3261E', '#FFFFFF'];
const PAPER_BACKGROUNDS = ['cream', 'white', 'blush', 'mint', 'sky', 'night'];
const paperColor: Record<string, string> = { cream: '#FFF8EC', white: '#FFFFFF', blush: '#FFF0F5', mint: '#EEF8F1', sky: '#EEF5FC', night: '#1A2238' };

export function DrawingScreen() {
  const params = useLocalSearchParams<{ id?: string; daily?: string }>();
  const me = useMe().data;
  const offline = useOffline();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const w = useW();
  const existing = useQuery({ queryKey: ['drawing', params.id], queryFn: () => api.letters.drawing(params.id!), enabled: Boolean(params.id) });
  const [drawingId, setDrawingId] = useState<string | null>(params.id ?? null);
  const [title, setTitle] = useState('');
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [redo, setRedo] = useState<DrawingStroke[]>([]);
  const [background, setBackground] = useState('cream');
  const [color, setColor] = useState(PEN_COLORS[1]!);
  const [brush, setBrush] = useState(6);
  const [eraser, setEraser] = useState(false);
  const [current, setCurrent] = useState<DrawingStroke | null>(null);
  const [size, setSize] = useState({ width: 320, height: 420 });
  const [loadingDraft, setLoadingDraft] = useState(true);
  const [sending, setSending] = useState(false);
  const loadedRef = useRef(false);
  const toolRef = useRef({ color, brush, eraser, width: 320, height: 420 });
  toolRef.current = { color: color, brush, eraser, width: size.width, height: size.height };
  const currentRef = useRef<DrawingStroke | null>(null);
  const localKey = `noor-together.drawing-draft.${me?.user.id ?? 'anon'}.${params.daily ?? params.id ?? 'new'}`;

  useEffect(() => {
    if (loadedRef.current) return;
    if (params.id && existing.data) {
      loadedRef.current = true;
      setTitle(existing.data.title ?? ''); setStrokes(existing.data.strokes); setBackground(existing.data.background); setDrawingId(existing.data.id);
      setLoadingDraft(false);
      return;
    }
    if (!params.id) {
      void loadLocalDraft<{ title?: string; strokes?: DrawingStroke[]; background?: string; id?: string }>(localKey).then((local) => {
        if (loadedRef.current) return;
        loadedRef.current = true;
        if (local) { setTitle(local.title ?? ''); setStrokes(local.strokes ?? []); setBackground(local.background ?? 'cream'); if (local.id) setDrawingId(local.id); }
        setLoadingDraft(false);
      });
    }
  }, [params.id, existing.data, localKey]);
  useEffect(() => {
    if (!loadingDraft) void saveLocalDraft(localKey, { title, strokes, background, id: drawingId });
  }, [loadingDraft, title, strokes, background, drawingId, localKey]);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (evt) => {
      const { locationX, locationY } = evt.nativeEvent;
      const { color: c, brush: b, eraser: e, width, height } = toolRef.current;
      const stroke: DrawingStroke = { color: c, width: b * (e ? 2.2 : 1), points: [{ x: Math.min(1, Math.max(0, locationX / Math.max(1, width))), y: Math.min(1, Math.max(0, locationY / Math.max(1, height))) }], ...(e ? { erase: true } : {}) };
      currentRef.current = stroke;
      setCurrent(stroke);
    },
    onPanResponderMove: (evt) => {
      const s = currentRef.current;
      if (!s) return;
      const { locationX, locationY } = evt.nativeEvent;
      const point = { x: Math.min(1, Math.max(0, locationX / Math.max(1, toolRef.current.width))), y: Math.min(1, Math.max(0, locationY / Math.max(1, toolRef.current.height))) };
      const last = s.points[s.points.length - 1]!;
      if (Math.hypot(point.x - last.x, point.y - last.y) < 0.004) return;
      const next = { ...s, points: [...s.points, point] };
      currentRef.current = next;
      setCurrent(next);
    },
    onPanResponderRelease: () => {
      const s = currentRef.current;
      currentRef.current = null;
      setCurrent(null);
      if (s && s.points.length) { setStrokes((prev) => [...prev, s]); setRedo([]); feedback.select(); }
    },
    onPanResponderTerminate: () => { currentRef.current = null; setCurrent(null); },
  }), [feedback]);

  const save = async (): Promise<Drawing | null> => {
    const payload = { title: title.trim() || null, strokes, background, width: 320, height: 420 };
    try {
      let saved: Drawing;
      if (drawingId) saved = await api.letters.updateDrawing(drawingId, payload);
      else saved = await api.letters.createDrawing(payload);
      setDrawingId(saved.id);
      void queryClient.invalidateQueries({ queryKey: ['drawings'] });
      return saved;
    } catch (e) { toast({ message: offline ? t('connection.offlineSaved') : errorText(e), tone: 'error' }); return null; }
  };
  const saveDraft = async () => {
    const saved = await save();
    if (saved) { feedback.light(); toast({ message: t('connection.drawingSavedDraft'), tone: 'success' }); }
  };
  const useForActivity = async () => {
    const saved = await save();
    if (!saved || !params.daily) return;
    queryClient.setQueryData(['activityDrawing', params.daily], { id: saved.id, strokes: saved.strokes, background: saved.background });
    await clearLocalDraft(localKey);
    feedback.success();
    if (router.canGoBack()) router.back(); else router.replace('/connect/question');
  };
  const send = async () => {
    if (!strokes.length) { toast({ message: t('connection.drawingPlaceholder'), tone: 'info' }); return; }
    setSending(true);
    try {
      const saved = await save();
      if (!saved) return;
      await api.letters.sendDrawing(saved.id);
      await api.messages.send({ subtype: 'drawing', referenceId: saved.id, body: title.trim() || t('connection.drawingPlaceholder') }).catch(() => undefined);
      await clearLocalDraft(localKey);
      void queryClient.invalidateQueries({ queryKey: ['drawings'] });
      void queryClient.invalidateQueries({ queryKey: ['inbox'] });
      void queryClient.invalidateQueries({ queryKey: ['messages'] });
      feedback.success();
      toast({ message: t('connection.drawingSent'), tone: 'success' });
      router.replace('/connect/inbox');
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setSending(false); }
  };
  const clear = () => { setRedo((prev) => [...prev, ...strokes]); setStrokes([]); };
  const allStrokes = current ? [...strokes, current] : strokes;
  if (params.id && existing.isLoading) return <Loading layout="hero" />;
  if (params.id && existing.isError) return <ErrorState message={errorText(existing.error)} onRetry={() => void existing.refetch()} />;
  const viewOnly = Boolean(params.id && existing.data && existing.data.status === 'sent' && existing.data.authorId !== me?.user.id);
  if (viewOnly && existing.data) {
    const d = existing.data;
    return (
      <Stack gap={space.md}>
        <Text variant="headline">{d.title || t('connection.handwriting')}</Text>
        <View style={{ alignItems: 'center' }}><DrawingPreview strokes={d.strokes} background={d.background} width={Math.min(w, 340)} height={Math.round(Math.min(w, 340) * 1.25)} label={t('connection.drawingAdded')} /></View>
        <Text variant="caption" muted center>{when(d.createdAt)}</Text>
        <Button variant="secondary" icon="chatbubbles-outline" label={t('connection.chatTitle')} onPress={() => router.push('/connect/chat')} />
      </Stack>
    );
  }
  return (
    <Stack gap={space.md}>
      <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
        <Text variant="headline">{params.daily ? t('connection.createDrawingForAnswer') : t('connection.handwriting')}</Text>
        <Button size="sm" variant="tertiary" icon="color-palette-outline" label={background} onPress={() => setBackground(PAPER_BACKGROUNDS[(PAPER_BACKGROUNDS.indexOf(background) + 1) % PAPER_BACKGROUNDS.length]!)} />
      </Row>
      <TextField label={t('connection.drawingTitle')} value={title} onChangeText={setTitle} maxLength={80} placeholder={t('connection.drawingPlaceholder')} />
      <View style={[styles.board, { borderColor: colors.border, backgroundColor: paperColor[background] ?? '#FFF8EC' }]} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
        {...pan.panHandlers} accessible={false}>
        <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" pointerEvents="none">
          <Rect width={1} height={1} fill={paperColor[background] ?? '#FFF8EC'} />
          {allStrokes.map((s, idx) => {
            const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
            return <Path key={idx} d={d} stroke={s.erase ? paperColor[background] ?? '#FFF8EC' : s.color} strokeWidth={Math.max(0.003, s.width / 320)} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
          })}
        </Svg>
        {!allStrokes.length ? <View pointerEvents="none" style={styles.boardHint}><Icon name="brush-outline" size={28} color="#B9AEB5" /><Text variant="small" muted center>{t('connection.drawingPlaceholder')}</Text></View> : null}
      </View>
      <Surface style={{ gap: space.sm }}>
        <Text variant="small" weight="semibold">{t('connection.penTools')}</Text>
        <Row wrap gap={space.xs}>
          {PEN_COLORS.map((c) => (
            <PressableScale key={c} accessibilityRole="button" accessibilityLabel={`Ink ${c}`} onPress={() => { setColor(c); setEraser(false); feedback.select(); }} style={[styles.swatch, { backgroundColor: c, borderColor: color === c && !eraser ? colors.primary : colors.border }]} />
          ))}
          <Chip label={t('connection.eraser')} icon="backspace-outline" selected={eraser} onPress={() => { setEraser(!eraser); feedback.select(); }} />
        </Row>
        <Row gap={space.xs} align="center">
          <Text variant="caption" muted>{t('connection.brushSize')}</Text>
          {[3, 6, 10, 16].map((b) => <Chip key={b} label={`${b}px`} selected={brush === b} onPress={() => setBrush(b)} />)}
        </Row>
        <Row gap={space.xs} wrap>
          <Button size="sm" variant="secondary" icon="arrow-undo-outline" label={t('connection.undo')} disabled={!strokes.length} onPress={() => { const last = strokes[strokes.length - 1]; if (!last) return; setStrokes(strokes.slice(0, -1)); setRedo([last, ...redo]); }} />
          <Button size="sm" variant="secondary" icon="arrow-redo-outline" label={t('connection.redo')} disabled={!redo.length} onPress={() => { const first = redo[0]; if (!first) return; setStrokes([...strokes, first]); setRedo(redo.slice(1)); }} />
          <Button size="sm" variant="tertiary" icon="trash-outline" label={t('connection.clearCanvas')} disabled={!strokes.length} onPress={clear} />
        </Row>
        <Row gap={space.xs} wrap>
          {PAPER_BACKGROUNDS.map((b) => <Chip key={b} label={b} selected={background === b} onPress={() => setBackground(b)} />)}
        </Row>
      </Surface>
      {offline ? <Text variant="caption" muted center>{t('connection.offlineSaved')}</Text> : null}
      {params.daily ? (
        <Row gap={space.xs}>
          <Button label={t('connection.useForToday')} icon="checkmark-outline" loading={sending} disabled={!strokes.length} onPress={() => void useForActivity()} style={{ flex: 1 }} />
          <Button variant="secondary" label={t('connection.saveDraft')} onPress={() => void saveDraft()} style={{ flex: 1 }} />
        </Row>
      ) : (
        <Row gap={space.xs}>
          <Button variant="secondary" label={t('connection.saveDraft')} onPress={() => void saveDraft()} style={{ flex: 1 }} />
          <Button label={t('connection.sendDrawing')} icon="paper-plane-outline" loading={sending} disabled={!strokes.length} onPress={() => void send()} style={{ flex: 1 }} />
        </Row>
      )}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Voice letters                                                                                               */
/* ---------------------------------------------------------------------------------------------------------- */

const VOICE_COVERS = ['voice-cover-1', 'voice-cover-2', 'voice-cover-3', 'voice-cover-4', 'voice-cover-5', 'voice-cover-6'];

function LocalAudioPreview({ uri, durationMs }: { uri: string; durationMs: number }) {
  const { colors } = useTheme();
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, [uri]);
  if (!ready) return null;
  return <VoicePreviewPlayer uri={uri} durationMs={durationMs} colors={colors} />;
}
function VoicePreviewPlayer({ uri, durationMs }: { uri: string; durationMs: number; colors: unknown }) {
  const player = useAudioPlayer(uri, { updateInterval: 150 });
  return (
    <Row gap={space.sm}>
      <Button size="sm" variant="secondary" icon="play-outline" label={t('connection.previewRecording')} onPress={() => { player.play(); }} />
      <Text variant="caption" muted>{formatDuration(durationMs)}</Text>
    </Row>
  );
}

export function VoiceLetterStudioScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const offline = useOffline();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [local, setLocal] = useState<{ uri: string; durationMs: number; waveform: number[] } | null>(null);
  const [title, setTitle] = useState('');
  const [coverKey, setCoverKey] = useState(VOICE_COVERS[0]!);
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(params.id ?? null);
  const [uploadedMedia, setUploadedMedia] = useState<{ mediaId: string; durationMs: number; waveform: number[] } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const existing = useQuery({ queryKey: ['voiceLetter', params.id], queryFn: () => api.letters.voiceLetter(params.id!), enabled: Boolean(params.id) });
  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => {
    if (existing.data) { setTitle(existing.data.title ?? ''); setCoverKey(existing.data.coverKey); setSavedId(existing.data.id); }
  }, [existing.data]);
  const start = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) { toast({ message: t('connection.micPermission'), tone: 'error' }); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true); setPaused(false); setSeconds(0); setLocal(null); setUploadedMedia(null);
      timer.current = setInterval(() => setSeconds((s) => { if (s >= 299) { void stop(); return s; } return s + 1; }), 1000);
    } catch (e) { setRecording(false); toast({ message: errorText(e), tone: 'error' }); }
  };
  const pause = () => { if (!recording) return; if (paused) { recorder.record(); setPaused(false); } else { recorder.pause(); setPaused(true); } };
  const stop = async () => {
    clearInterval(timer.current);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      setRecording(false); setPaused(false);
      const uri = recorder.uri;
      if (!uri) return;
      const durationMs = Math.max(1000, seconds * 1000);
      // Generate a gentle deterministic waveform from the recording duration for visual playback.
      const wave = Array.from({ length: 32 }, (_, i) => 16 + Math.round((Math.sin(i * 0.8 + durationMs / 4000) * 0.5 + 0.5) * 78));
      setLocal({ uri, durationMs, waveform: wave });
      feedback.success();
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const upload = async (): Promise<{ mediaId: string; durationMs: number; waveform: number[] } | null> => {
    if (!local) return null;
    const data = await (await fetch(local.uri)).arrayBuffer();
    const uploaded = await api.uploadMedia(data, 'audio/mp4');
    return { mediaId: uploaded.id, durationMs: local.durationMs, waveform: local.waveform };
  };
  const persist = async (draft: boolean): Promise<VoiceLetter | null> => {
    setBusy(true);
    try {
      let uploaded = uploadedMedia;
      if (!uploaded && local) {
        uploaded = await upload();
        if (uploaded) setUploadedMedia(uploaded);
      }
      const payload = { title: title.trim() || null, coverKey, durationMs: uploaded?.durationMs ?? existing.data?.durationMs ?? 0, waveform: uploaded?.waveform ?? existing.data?.waveform ?? [], mediaId: uploaded?.mediaId ?? existing.data?.mediaId ?? null, draft };
      let letter: VoiceLetter;
      if (savedId) letter = await api.letters.updateVoiceLetter(savedId, payload);
      else letter = await api.letters.createVoiceLetter(payload);
      setSavedId(letter.id);
      if (!draft) {
        if (letter.status === 'draft') letter = await api.letters.sendVoiceLetter(letter.id);
        await api.messages.send({ subtype: 'voice_letter', referenceId: letter.id, body: letter.title || t('connection.voiceLetterBody') }).catch(() => undefined);
      }
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['voiceLetters'] }), queryClient.invalidateQueries({ queryKey: ['inbox'] }), queryClient.invalidateQueries({ queryKey: ['messages'] })]);
      return letter;
    } catch (e) { toast({ message: offline ? t('connection.offlineSaved') : errorText(e), tone: 'error' }); return null; } finally { setBusy(false); }
  };
  const send = async () => {
    const letter = await persist(false);
    if (letter) { feedback.success(); toast({ message: t('connection.voiceLetterSent'), tone: 'success' }); router.replace('/connect/inbox'); }
  };
  const saveDraft = async () => {
    const letter = await persist(true);
    if (letter) { feedback.light(); toast({ message: t('connection.savedDraft'), tone: 'success' }); }
  };
  const deleteRecording = () => { setLocal(null); setUploadedMedia(null); setSeconds(0); setRecording(false); setPaused(false); clearInterval(timer.current); };
  return (
    <Stack gap={space.lg}>
      <Row gap={space.sm} style={[styles.voiceHero, { backgroundColor: colors.feature.connect }]}>
        <VoiceCoverArt coverKey={coverKey} size={92} label={t('connection.voiceCover')} />
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="headline">{t('screens.connect.voice-letter-studio.title')}</Text>
          <Text variant="small" muted>{t('connection.voiceLetterBody')}</Text>
        </Stack>
      </Row>
      <TextField label={t('connection.voiceTitle')} value={title} onChangeText={setTitle} maxLength={120} placeholder={t('connection.voiceTitle')} />
      <Section title={t('connection.voiceCover')}>
        <Row wrap gap={space.sm}>
          {VOICE_COVERS.map((c) => (
            <PressableScale key={c} accessibilityRole="radio" accessibilityState={{ checked: coverKey === c }} accessibilityLabel={c} onPress={() => { setCoverKey(c); feedback.select(); }} style={[styles.coverOption, { borderColor: coverKey === c ? colors.primary : 'transparent' }]}>
              <VoiceCoverArt coverKey={c} size={66} />
            </PressableScale>
          ))}
        </Row>
      </Section>
      <Surface style={{ gap: space.sm, alignItems: 'center' }}>
        <VoiceCoverArt coverKey={coverKey} size={120} />
        <Text variant="numeric">{formatDuration(seconds * 1000)}</Text>
        <Text variant="caption" muted>{recording ? (paused ? t('connection.pause') : t('connection.recording')) : local ? t('connection.previewRecording') : t('connection.tapToRecord')}</Text>
        {!local && !recording ? <Button label={t('connection.recordVoice')} icon="mic-outline" onPress={() => void start()} /> : null}
        {recording ? (
          <Row gap={space.xs}>
            <Button variant="secondary" label={paused ? t('connection.play') : t('connection.pause')} onPress={pause} />
            <Button variant="danger" label={t('connection.stopRecording')} onPress={() => void stop()} />
          </Row>
        ) : null}
        {local ? (
          <Stack gap={space.xs} style={{ width: '100%' }}>
            <View style={styles.waveRow} accessibilityLabel={t('connection.waveformLabel')}>
              {local.waveform.map((v, i) => <View key={i} style={[styles.waveBar, { height: 8 + (v / 100) * 40, backgroundColor: colors.primary }]} />)}
            </View>
            <Row gap={space.xs} style={{ justifyContent: 'center' }}>
              <LocalAudioPreview uri={local.uri} durationMs={local.durationMs} />
              <Button size="sm" variant="tertiary" icon="trash-outline" label={t('connection.deleteRecording')} onPress={deleteRecording} />
              <Button size="sm" variant="secondary" icon="mic-outline" label={t('connection.recordAgain')} onPress={() => void start()} />
            </Row>
          </Stack>
        ) : null}
        {existing.data?.mediaId && !local ? <VoicePlayer mediaId={existing.data.mediaId} durationMs={existing.data.durationMs} waveform={existing.data.waveform} /> : null}
      </Surface>
      <Text variant="caption" muted center>{t('connection.voiceLetterNote')}</Text>
      {offline ? <Text variant="caption" muted center>{t('connection.offlineSaved')}</Text> : null}
      <Row gap={space.xs}>
        <Button variant="secondary" label={t('connection.saveDraft')} loading={busy} disabled={!local && !existing.data?.mediaId} onPress={() => void saveDraft()} style={{ flex: 1 }} />
        <Button label={t('connection.sendVoiceLetter')} icon="paper-plane-outline" loading={busy} disabled={!local && !existing.data?.mediaId} onPress={() => void send()} style={{ flex: 1 }} />
      </Row>
    </Stack>
  );
}

export function VoiceLetterScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const me = useMe().data;
  const { partnerName, partnerRole } = usePeople(me);
  const { feedback } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['voiceLetter', params.id], queryFn: () => api.letters.voiceLetter(params.id!), enabled: Boolean(params.id) });
  const openedRef = useRef(false);
  useEffect(() => {
    if (!q.data || openedRef.current || q.data.authorId === me?.user.id) return;
    openedRef.current = true;
    if (!q.data.openedAt) void api.letters.openVoiceLetter(q.data.id).then(() => queryClient.invalidateQueries({ queryKey: ['voiceLetter', q.data.id] })).catch(() => undefined);
  }, [q.data, me?.user.id]);
  const save = useAction((id: string) => api.letters.saveVoiceLetter(id), { invalidate: [['voiceLetter', params.id], ['inbox']], onDone: () => { feedback.light(); toast({ message: t('connection.savedVoiceLetter'), tone: 'success' }); } });
  if (q.isLoading) return <Loading layout="hero" />;
  if (q.isError || !q.data) return <EmptyState art="mail" title={t('screens.connect.voice-letter.emptyTitle')} body={t('screens.connect.voice-letter.emptyBody')} actionLabel={t('connection.voiceLetterStudio')} onAction={() => router.push('/connect/voice-letter-studio')} />;
  const v = q.data;
  const mine = v.authorId === me?.user.id;
  const opened = openedRef.current || Boolean(v.openedAt) || mine;
  if (!opened) {
    return (
      <Stack gap={space.lg} style={{ alignItems: 'center' }}>
        <VoiceCoverArt coverKey={v.coverKey} size={180} label={t('connection.voiceCover')} />
        <Text variant="headline" center>{v.title || t('connection.voiceLetterBody')}</Text>
        <Button label={t('connection.openEnvelope')} icon="mail-open-outline" onPress={() => { void api.letters.openVoiceLetter(v.id).then((next) => { queryClient.setQueryData(['voiceLetter', v.id], next); openedRef.current = true; feedback.success(); }); }} />
      </Stack>
    );
  }
  return (
    <Stack gap={space.lg}>
      <Row gap={space.md} style={{ alignItems: 'center' }}>
        <VoiceCoverArt coverKey={v.coverKey} size={120} label={t('connection.voiceCover')} />
        <Stack gap={4} style={{ flex: 1 }}>
          <Text variant="headline">{v.title || t('connection.voiceLetterBody')}</Text>
          <PersonLabel name={mine ? t('common.you') : partnerName} role={mine ? me?.preferences.role : partnerRole} size={26} caption={mine ? t('connection.fromYou') : t('connection.fromPartner', { name: partnerName })} />
          <Text variant="caption" muted>{when(v.sentAt ?? v.createdAt)}</Text>
        </Stack>
      </Row>
      <VoicePlayer mediaId={v.mediaId} durationMs={v.durationMs} waveform={v.waveform} label={t('connection.waveformLabel')} />
      {!mine ? (
        <Row gap={space.xs}>
          <Button variant="secondary" icon={v.savedAt ? 'bookmark' : 'bookmark-outline'} label={v.savedAt ? t('connection.savedVoiceLetter') : t('connection.saveVoiceLetter')} loading={save.isPending} disabled={Boolean(v.savedAt)} onPress={() => save.mutate(v.id)} style={{ flex: 1 }} />
          <Button variant="outline" icon="mic-outline" label={t('connection.voiceLetterStudio')} onPress={() => router.push('/connect/voice-letter-studio')} style={{ flex: 1 }} />
        </Row>
      ) : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Postcards                                                                                                   */
/* ---------------------------------------------------------------------------------------------------------- */

export function PostcardStudioScreen() {
  const params = useLocalSearchParams<{ template?: string }>();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const templates = useQuery({ queryKey: ['postcardTemplates'], queryFn: api.letters.postcardTemplates, staleTime: 5 * 60_000 });
  const [templateKey, setTemplateKey] = useState(params.template ?? 'thinking-sun');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState<{ id: string; uri: string } | null>(null);
  const [locationLabel, setLocationLabel] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const width = useW();
  const selected = templates.data?.items.find((x) => x.key === templateKey) ?? templates.data?.items[0];
  const send = async () => {
    if (!selected) return;
    if (!message.trim() && !photo) { toast({ message: t('connection.postcardMessagePlaceholder'), tone: 'info' }); return; }
    setBusy(true);
    try {
      const postcard = await api.letters.createPostcard({ templateKey: selected.key, title: title.trim() || null, message: message.trim(), mediaId: photo?.id ?? null, locationLabel: locationLabel.trim() || null, dateLabel: dateLabel.trim() || null });
      await api.messages.send({ subtype: 'postcard', referenceId: postcard.id, body: postcard.title || postcard.message.slice(0, 60) || t('connection.postcardSent') }).catch(() => undefined);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['postcards'] }), queryClient.invalidateQueries({ queryKey: ['inbox'] }), queryClient.invalidateQueries({ queryKey: ['messages'] })]);
      feedback.success(); toast({ message: t('connection.postcardSent'), tone: 'success' });
      router.replace(`/connect/postcard?id=${postcard.id}`);
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setBusy(false); }
  };
  const attach = async () => {
    try { setUploading(true); const picked = await pickPhoto(); if (picked) setPhoto({ id: picked.mediaId, uri: picked.uri }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setUploading(false); }
  };
  if (templates.isLoading) return <Loading layout="cards" />;
  if (templates.isError) return <ErrorState message={errorText(templates.error)} onRetry={() => void templates.refetch()} />;
  return (
    <Stack gap={space.md}>
      {selected ? <PostcardArt artworkKey={selected.artworkKey} templateKey={selected.key} background={selected.background} accent={selected.accent} ink={selected.ink} width={width} height={Math.round(width * 0.6)} label={selected.name} /> : null}
      <Section title={t('connection.postcardTemplate')}>
        <Row wrap gap={space.sm}>
          {(templates.data?.items ?? []).map((tpl: PostcardTemplate) => (
            <PressableScale key={tpl.key} accessibilityRole="radio" accessibilityState={{ checked: templateKey === tpl.key }} accessibilityLabel={tpl.name} onPress={() => { setTemplateKey(tpl.key); feedback.select(); }} style={{ width: '31%' }}>
              <Stack gap={3}>
                <View style={{ borderRadius: radius.md, overflow: 'hidden', borderWidth: templateKey === tpl.key ? 2 : 0, borderColor: colors.primary }}>
                  <PostcardArt artworkKey={tpl.artworkKey} templateKey={tpl.key} background={tpl.background} accent={tpl.accent} ink={tpl.ink} width={Math.max(74, (width - 32) / 3)} height={70} />
                </View>
                <Text variant="caption" muted numberOfLines={1}>{tpl.collection}</Text>
              </Stack>
            </PressableScale>
          ))}
        </Row>
      </Section>
      <TextField label={t('connection.letterTitle')} value={title} onChangeText={setTitle} maxLength={100} />
      <TextField label={t('connection.postcardMessage')} placeholder={t('connection.postcardMessagePlaceholder')} value={message} onChangeText={setMessage} multiline maxLength={1200} style={{ minHeight: 110 }} />
      <Row gap={space.xs} align="center">
        <Button size="sm" variant="secondary" icon="image-outline" label={photo ? t('connection.changePhoto') : t('connection.postcardPhoto')} loading={uploading} onPress={() => void attach()} />
        {photo ? <Button size="sm" variant="tertiary" label={t('connection.removePhoto')} onPress={() => setPhoto(null)} /> : null}
      </Row>
      {photo ? <PrivateImage mediaId={photo.id} style={{ width: '100%', height: 160, borderRadius: radius.lg }} label={t('connection.postcardPhoto')} /> : null}
      <TextField label={t('connection.postcardLocation')} hint={t('connection.postcardLocationHint')} value={locationLabel} onChangeText={setLocationLabel} maxLength={80} />
      <TextField label={t('connection.postcardDateLabel')} value={dateLabel} onChangeText={setDateLabel} maxLength={80} />
      <Button label={t('connection.sendPostcard')} icon="paper-plane-outline" loading={busy} onPress={() => void send()} />
    </Stack>
  );
}

function PostcardDrawing({ drawingId }: { drawingId: string }) {
  const q = useQuery({ queryKey: ['drawing', drawingId], queryFn: () => api.letters.drawing(drawingId) });
  const w = useW();
  if (!q.data) return <Row gap={space.xs}><Icon name="brush-outline" size={16} color="#8A8F9C" /><Text variant="caption" muted>{t('connection.loading')}</Text></Row>;
  return <DrawingPreview strokes={q.data.strokes} background={q.data.background} width={Math.min(w, 280)} height={280} label={t('connection.drawingAdded')} />;
}

export function PostcardScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const me = useMe().data;
  const { partnerName, partnerRole } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const width = useW();
  const q = useQuery({ queryKey: ['postcard', params.id], queryFn: () => api.letters.postcard(params.id!), enabled: Boolean(params.id) });
  const templates = useQuery({ queryKey: ['postcardTemplates'], queryFn: api.letters.postcardTemplates, staleTime: 5 * 60_000 });
  const openedRef = useRef(false);
  useEffect(() => {
    if (!q.data || openedRef.current || q.data.senderId === me?.user.id) return;
    openedRef.current = true;
    if (!q.data.openedAt) void api.letters.openPostcard(q.data.id).then((next) => queryClient.setQueryData(['postcard', q.data.id], next)).catch(() => undefined);
  }, [q.data, me?.user.id]);
  const save = useAction((id: string) => api.letters.savePostcard(id), { invalidate: [['postcard', params.id], ['inbox']], onDone: () => { feedback.light(); toast({ message: t('connection.postcardKept'), tone: 'success' }); } });
  if (!params.id) return <EmptyState art="mail" title={t('screens.connect.postcard.emptyTitle')} actionLabel={t('connection.postcardStudio')} onAction={() => router.push('/connect/postcard-studio')} />;
  if (q.isLoading) return <Loading layout="hero" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const p = q.data;
  const tpl = templates.data?.items.find((x) => x.key === p.templateKey);
  const mine = p.senderId === me?.user.id;
  return (
    <Stack gap={space.lg}>
      <View style={{ borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
        <PostcardArt artworkKey={tpl?.artworkKey} templateKey={p.templateKey} background={tpl?.background} accent={tpl?.accent} ink={tpl?.ink} width={width} height={Math.round(width * 0.6)} label={p.title ?? t('connection.postcardTemplate')} />
        <Stack gap={space.xs} style={{ padding: space.md, backgroundColor: colors.surface }}>
          {p.title ? <Text variant="headline">{p.title}</Text> : null}
          {p.message ? <Text style={{ fontSize: 17, lineHeight: 26 }}>{p.message}</Text> : null}
          {(p.locationLabel || p.dateLabel) ? <Row gap={space.xs} wrap>{p.locationLabel ? <Pill tone="surfaceMuted" icon="location-outline" label={p.locationLabel} /> : null}{p.dateLabel ? <Pill tone="surfaceMuted" icon="calendar-outline" label={p.dateLabel} /> : null}</Row> : null}
          {p.mediaId ? <PrivateImage mediaId={p.mediaId} style={{ width: '100%', height: 190, borderRadius: radius.lg }} label={t('connection.postcardPhoto')} /> : null}
          {p.drawingId ? <PostcardDrawing drawingId={p.drawingId} /> : null}
        </Stack>
      </View>
      <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
        <PersonLabel name={mine ? t('common.you') : partnerName} role={mine ? me?.preferences.role : partnerRole} size={28} caption={mine ? t('connection.fromYou') : t('connection.fromPartner', { name: partnerName })} />
        <Text variant="caption" muted>{when(p.createdAt)}</Text>
      </Row>
      {!mine ? (
        <Row gap={space.xs}>
          <Button variant="secondary" icon={p.savedAt ? 'bookmark' : 'bookmark-outline'} label={p.savedAt ? t('connection.postcardKept') : t('connection.postcardSave')} loading={save.isPending} disabled={Boolean(p.savedAt)} onPress={() => save.mutate(p.id)} style={{ flex: 1 }} />
          <Button variant="outline" icon="paper-plane-outline" label={t('connection.postcardStudio')} onPress={() => router.push('/connect/postcard-studio')} style={{ flex: 1 }} />
        </Row>
      ) : null}
      <Button variant="tertiary" label={t('connection.postcardCollection')} onPress={() => router.push('/connect/postcards')} />
    </Stack>
  );
}

export function PostcardCollectionScreen() {
  const [tab, setTab] = useState<'received' | 'sent'>('received');
  const q = useQuery({ queryKey: ['postcards', tab], queryFn: () => api.letters.postcards(tab) });
  const templates = useQuery({ queryKey: ['postcardTemplates'], queryFn: api.letters.postcardTemplates, staleTime: 5 * 60_000 });
  const width = useW();
  return (
    <Stack gap={space.md}>
      <Button icon="create-outline" label={t('connection.postcardStudio')} onPress={() => router.push('/connect/postcard-studio')} />
      <Segmented value={tab} onChange={setTab} options={[{ value: 'received', label: t('connection.receivedLetters') }, { value: 'sent', label: t('connection.sentLetters') }]} />
      {q.isLoading ? <Loading layout="cards" /> : q.isError ? <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} /> : !(q.data?.items.length) ? (
        <EmptyState art="mail" title={t('screens.connect.postcards.emptyTitle')} body={t('screens.connect.postcards.emptyBody')} actionLabel={t('connection.postcardStudio')} onAction={() => router.push('/connect/postcard-studio')} />
      ) : (
        <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
          {q.data!.items.map((p: Postcard) => {
            const tpl = templates.data?.items.find((x) => x.key === p.templateKey);
            return (
              <PressableScale key={p.id} accessibilityRole="button" accessibilityLabel={p.title ?? t('connection.postcardTemplate')} onPress={() => router.push(`/connect/postcard?id=${p.id}`)} style={{ width: '48%' }}>
                <Stack gap={space.xs}>
                  <PostcardArt artworkKey={tpl?.artworkKey} templateKey={p.templateKey} background={tpl?.background} accent={tpl?.accent} ink={tpl?.ink} width={width / 2 - 6} height={Math.round((width / 2 - 6) * 0.62)} />
                  <Text variant="small" weight="semibold" numberOfLines={1}>{p.title || p.message || t('connection.postcardTemplate')}</Text>
                  <Text variant="caption" muted>{formatDate(p.createdAt, { day: 'numeric', month: 'short' })}{p.savedAt ? ' · ' + t('connection.inboxSaved') : ''}</Text>
                </Stack>
              </PressableScale>
            );
          })}
        </Row>
      )}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Open When letters                                                                                           */
/* ---------------------------------------------------------------------------------------------------------- */

export function OpenWhenScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const me = useMe().data;
  const w = useW();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const templates = useQuery({ queryKey: ['openWhenTemplates'], queryFn: api.letters.openWhenTemplates, staleTime: 5 * 60_000 });
  const list = useQuery({ queryKey: ['openWhenLetters'], queryFn: api.letters.openWhenLetters });
  const [openedLetter, setOpenedLetter] = useState<OpenWhenLetter | null>(null);
  const detail = useQuery({ queryKey: ['openWhenLetter', params.id], queryFn: () => api.letters.openWhenLetter(params.id!), enabled: Boolean(params.id) && (Boolean(openedLetter) || Boolean(list.data?.items.find((i) => i.id === params.id && (i.isMine || i.status === 'opened')))), retry: false });
  const open = useAction(async () => {
    if (!params.id) return null;
    const res = await api.letters.openOpenWhen(params.id);
    setOpenedLetter(res);
    feedback.success();
    await queryClient.invalidateQueries({ queryKey: ['openWhenLetters'] });
    await queryClient.invalidateQueries({ queryKey: ['inbox'] });
    return res;
  });
  const remove = useAction((id: string) => api.letters.deleteOpenWhen(id), { invalidate: [['openWhenLetters'], ['inbox']], onDone: () => { toast({ message: t('common.saved'), tone: 'success' }); router.replace('/connect/open-when'); } });
  if (!params.id) {
    if (list.isLoading) return <Loading layout="cards" />;
    if (list.isError) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
    const items = list.data?.items ?? [];
    const received = items.filter((i) => !i.isMine);
    const mine = items.filter((i) => i.isMine);
    const conditionLabel = (item: OpenWhenLetter) => item.customCondition || templates.data?.items.find((x) => x.key === item.conditionKey)?.condition || t('screens.connect.open-when.title');
    return (
      <Stack gap={space.lg}>
        <Row gap={space.sm} style={[styles.voiceHero, { backgroundColor: colors.feature.future }]}>
          <CategoryCover category="future" width={92} height={92} />
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="headline">{t('connection.openWhenTitle')}</Text>
            <Text variant="small" muted>{t('connection.openWhenSealedHint')}</Text>
          </Stack>
        </Row>
        <Button icon="create-outline" label={t('connection.openWhenWrite')} onPress={() => router.push('/connect/open-when-compose')} />
        <Section title={t('connection.receivedLetters')}>
          {!received.length ? <Text variant="small" muted>{t('screens.connect.open-when.emptyBody')}</Text> : (
            <Stack gap={space.sm}>
              {received.map((item) => (
                <PressableScale key={item.id} accessibilityRole="button" accessibilityLabel={conditionLabel(item)} onPress={() => router.push(`/connect/open-when?id=${item.id}`)}>
                  <Surface style={{ gap: space.xs }}>
                    <Row gap={space.sm}>
                      <StationeryArt stationeryKey={item.stationeryKey} variant="envelope" width={86} height={84} />
                      <Stack gap={3} style={{ flex: 1 }}>
                        <Text weight="semibold">{conditionLabel(item)}</Text>
                        <Row gap={space.xs} wrap>
                          <Pill tone={item.status === 'opened' ? 'successSoft' : 'accentSoft'} icon={item.status === 'opened' ? 'mail-open-outline' : 'lock-closed-outline'} label={item.status === 'opened' ? t('connection.openWhenOpened') : item.availableFrom && item.locked ? t('connection.openWhenLocked', { date: formatDate(item.availableFrom) }) : t('connection.envelopeNote')} />
                        </Row>
                        <Text variant="caption" muted>{when(item.createdAt)}</Text>
                      </Stack>
                      <Icon name="chevron-forward" size={17} color={colors.textMuted} />
                    </Row>
                  </Surface>
                </PressableScale>
              ))}
            </Stack>
          )}
        </Section>
        <Section title={t('connection.openWhenMine')}>
          {!mine.length ? <Text variant="small" muted>{t('connection.noLettersYet')}</Text> : (
            <Stack gap={space.sm}>
              {mine.map((item) => (
                <PressableScale key={item.id} accessibilityRole="button" accessibilityLabel={conditionLabel(item)} onPress={() => router.push(`/connect/open-when?id=${item.id}`)}>
                  <Surface style={{ gap: space.xs }}>
                    <Row gap={space.sm}>
                      <StationeryArt stationeryKey={item.stationeryKey} variant="envelope" width={80} height={80} />
                      <Stack gap={2} style={{ flex: 1 }}>
                        <Text weight="semibold">{item.title || conditionLabel(item)}</Text>
                        <Text variant="caption" muted>{conditionLabel(item)} · {item.status === 'opened' ? t('connection.openWhenOpened') : item.status === 'draft' ? t('connection.draft') : t('connection.openWhenSealedHint')}</Text>
                      </Stack>
                      <Icon name="chevron-forward" size={17} color={colors.textMuted} />
                    </Row>
                  </Surface>
                </PressableScale>
              ))}
            </Stack>
          )}
        </Section>
      </Stack>
    );
  }
  const base = openedLetter ?? list.data?.items.find((i) => i.id === params.id) ?? null;
  const letter = detail.data ?? openedLetter ?? base;
  if (!letter) { if (list.isLoading) return <Loading layout="hero" />; return <EmptyState art="secure" title={t('screens.connect.open-when.emptyTitle')} actionLabel={t('connection.openWhenTitle')} onAction={() => router.replace('/connect/open-when')} />; }
  const conditionLabel = letter.customCondition || templates.data?.items.find((x) => x.key === letter.conditionKey)?.condition || t('screens.connect.open-when.title');
  const mine = Boolean(letter.isMine) || letter.authorId === me?.user.id;
  const isOpened = letter.status === 'opened' || Boolean(letter.body);
  const locked = Boolean(letter.locked) || (Boolean(letter.availableFrom) && !isOpened && !mine);
  if (!isOpened) {
    return (
      <Stack gap={space.lg} style={{ alignItems: 'stretch' }}>
        <View style={{ alignItems: 'center' }}><StationeryArt stationeryKey={letter.stationeryKey} variant="envelope" width={Math.min(w, 300)} height={220} label={conditionLabel} /></View>
        <Stack gap={space.xs} style={{ alignItems: 'center' }}>
          <Text variant="label" color={colors.primaryText}>{t('connection.openWhenTitle')}</Text>
          <Text variant="display" style={{ fontSize: 30, lineHeight: 36, textAlign: 'center' }}>{conditionLabel}</Text>
          <Text variant="small" muted center>{t('connection.openWhenSealedHint')}</Text>
        </Stack>
        {locked ? <Pill tone="surfaceMuted" icon="lock-closed-outline" label={t('connection.openWhenLocked', { date: formatDate(letter.availableFrom!) })} /> : null}
        <Button label={t('connection.openWhenOpen')} icon="mail-open-outline" disabled={locked} loading={open.isPending} onPress={() => void open.mutate(undefined)} />
        <Button variant="tertiary" label={t('connection.openWhenTitle')} onPress={() => router.push('/connect/open-when')} />
      </Stack>
    );
  }
  return (
    <Stack gap={space.lg}>
      <Stack gap={space.xs} style={{ alignItems: 'center' }}>
        <Text variant="label" color={colors.primaryText}>{t('connection.openWhenTitle')}</Text>
        <Text variant="display" style={{ fontSize: 28, lineHeight: 34, textAlign: 'center' }}>{conditionLabel}</Text>
        {letter.availableFrom ? <Text variant="caption" muted>{t('connection.openWhenAvailableFrom')}: {formatDate(letter.availableFrom)}</Text> : null}
      </Stack>
      <View style={{ borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
        <StationeryArt stationeryKey={letter.stationeryKey} variant="paper" width={w} height={78} />
        <Stack gap={space.sm} style={{ padding: space.md }}>
          {letter.title ? <Text variant="headline">{letter.title}</Text> : null}
          {letter.body ? <Text style={{ fontSize: 18, lineHeight: 29 }}>{letter.body}</Text> : null}
          {letter.mediaId ? <PrivateImage mediaId={letter.mediaId} style={{ width: '100%', height: 190, borderRadius: radius.lg }} label="Letter photo" /> : null}
          {letter.voiceLetterId ? <VoicePlayer mediaId={letter.voiceLetterId} compact /> : null}
          <Text variant="caption" muted>{when(letter.createdAt)}</Text>
        </Stack>
      </View>
      <Row gap={space.xs}>
        {mine && !letter.openedAt ? <Button variant="secondary" icon="create-outline" label={t('connection.editLetter')} onPress={() => router.push(`/connect/open-when-compose?id=${letter.id}`)} style={{ flex: 1 }} /> : null}
        {mine ? <Button variant="outline" icon="trash-outline" label={t('common.delete')} loading={remove.isPending} onPress={() => remove.mutate(letter.id)} style={{ flex: 1 }} /> : <Button variant="secondary" icon="mail-outline" label={t('connection.openWhenTitle')} onPress={() => router.push('/connect/open-when')} style={{ flex: 1 }} />}
      </Row>
    </Stack>
  );
}

export function OpenWhenComposeScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const w = useW();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const templates = useQuery({ queryKey: ['openWhenTemplates'], queryFn: api.letters.openWhenTemplates, staleTime: 5 * 60_000 });
  const stationery = useQuery({ queryKey: ['stationery'], queryFn: api.letters.stationery, staleTime: 5 * 60_000 });
  const existing = useQuery({ queryKey: ['openWhenLetter', params.id], queryFn: () => api.letters.openWhenLetter(params.id!), enabled: Boolean(params.id) });
  const [letterId, setLetterId] = useState<string | null>(params.id ?? null);
  const [conditionKey, setConditionKey] = useState<string>('miss-me');
  const [customCondition, setCustomCondition] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [stationeryKey, setStationeryKey] = useState('moonlit-evening');
  const [photo, setPhoto] = useState<{ id: string; uri: string } | null>(null);
  const [availableFrom, setAvailableFrom] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (loaded || !existing.data) return;
    const l = existing.data;
    setLoaded(true);
    setConditionKey(l.conditionKey ?? 'custom');
    setCustomCondition(l.customCondition ?? '');
    setTitle(l.title ?? ''); setBody(l.body ?? ''); setStationeryKey(l.stationeryKey ?? 'moonlit-evening');
    setAvailableFrom(l.availableFrom); if (l.mediaId) setPhoto({ id: l.mediaId, uri: '' });
  }, [existing.data, loaded]);
  const lockedEdit = Boolean(existing.data && !['draft', 'sent'].includes(existing.data.status));
  const save = async (draft: boolean) => {
    if (!customCondition.trim() && conditionKey === 'custom') { toast({ message: t('connection.openWhenNeed'), tone: 'info' }); return; }
    if (!body.trim() && !photo) { toast({ message: t('connect.answerPlaceholder'), tone: 'info' }); return; }
    setBusy(true);
    try {
      const payload = { conditionKey: conditionKey === 'custom' ? null : conditionKey, customCondition: conditionKey === 'custom' ? customCondition.trim() : null, title: title.trim() || null, body: body.trim(), stationeryKey, mediaId: photo?.id ?? null, availableFrom, draft };
      let saved: OpenWhenLetter;
      if (letterId) saved = await api.letters.updateOpenWhen(letterId, payload);
      else saved = await api.letters.createOpenWhen(payload);
      setLetterId(saved.id);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['openWhenLetters'] }), queryClient.invalidateQueries({ queryKey: ['inbox'] })]);
      feedback.success();
      toast({ message: draft ? t('connection.savedDraft') : t('connection.openWhenSent'), tone: 'success' });
      if (!draft) router.replace(`/connect/open-when?id=${saved.id}`);
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setBusy(false); }
  };
  const attach = async () => { const picked = await pickPhoto(); if (picked) setPhoto({ id: picked.mediaId, uri: picked.uri }); };
  return (
    <Stack gap={space.md}>
      <Section title={t('connection.openWhenTemplate')}>
        <Row wrap gap={space.xs}>
          {(templates.data?.items ?? []).map((tpl) => (
            <Chip key={tpl.key} label={tpl.condition} selected={conditionKey === tpl.key} onPress={() => { setConditionKey(tpl.key); feedback.select(); }} />
          ))}
          <Chip label={t('connection.openWhenCustom')} selected={conditionKey === 'custom'} onPress={() => setConditionKey('custom')} />
        </Row>
        {conditionKey === 'custom' ? <TextField label={t('connection.openWhenCustom')} placeholder={t('connection.openWhenCustomPlaceholder')} value={customCondition} onChangeText={setCustomCondition} maxLength={120} /> : null}
      </Section>
      <TextField label={t('connection.letterTitle')} value={title} onChangeText={setTitle} maxLength={120} editable={!lockedEdit} />
      <TextField label={t('connection.letterBody')} value={body} onChangeText={setBody} multiline maxLength={6000} style={{ minHeight: 170, fontSize: 17, lineHeight: 26 }} editable={!lockedEdit} />
      {photo ? <Row gap={space.sm}><PrivateImage mediaId={photo.id} style={{ width: 70, height: 70, borderRadius: radius.md }} />{!lockedEdit ? <Button size="sm" variant="tertiary" label={t('connection.removePhoto')} onPress={() => setPhoto(null)} /> : null}</Row> : null}
      <Row gap={space.xs} wrap>
        <Button size="sm" variant="secondary" icon="image-outline" label={t('connection.addPhoto')} disabled={lockedEdit} onPress={() => void attach()} />
      </Row>
      <Section title={t('connection.selectedStationery')}>
        <Row wrap gap={space.xs}>
          {(stationery.data?.items ?? []).slice(0, 8).map((s) => <Chip key={s.key} label={s.name} selected={stationeryKey === s.key} onPress={() => setStationeryKey(s.key)} />)}
        </Row>
        <StationeryArt stationeryKey={stationeryKey} variant="paper" width={w} height={70} />
      </Section>
      <DateField label={t('connection.openWhenAvailableFrom')} value={availableFrom} onChange={setAvailableFrom} />
      <Text variant="caption" muted>{t('connection.openWhenAvailableHint')}</Text>
      {lockedEdit ? <Text variant="small" muted>{t('errors.locked')}</Text> : (
        <Row gap={space.xs}>
          <Button variant="secondary" label={t('connection.saveDraft')} loading={busy} onPress={() => void save(true)} style={{ flex: 1 }} />
          <Button label={t('connection.openWhenSend')} icon="mail-outline" loading={busy} disabled={!body.trim() && !photo} onPress={() => void save(false)} style={{ flex: 1 }} />
        </Row>
      )}
      <Button variant="tertiary" label={t('connection.openWhenTitle')} onPress={() => router.push('/connect/open-when')} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  board: { width: '100%', aspectRatio: 0.8, borderRadius: radius.xl, borderWidth: 1, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  boardHint: { position: 'absolute', alignItems: 'center', gap: space.xs, opacity: 0.8 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 3 },
  voiceHero: { borderRadius: radius.xl, padding: space.md, alignItems: 'center', flexDirection: 'row' },
  coverOption: { borderRadius: radius.lg, borderWidth: 2, padding: 2 },
  waveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, height: 52 },
  waveBar: { width: 4, borderRadius: 2 },
});
