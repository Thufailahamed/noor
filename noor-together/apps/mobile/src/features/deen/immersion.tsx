/** Quran Immersion: original animated environments around calm, unobstructed Quran listening and reading. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, ErrorState, IconButton, Loading, Row, Select, Stack, Text, Toggle, useTheme, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { DeenArabic, DeenNotice, RAMADAN } from './shared';
import { ImmersionBackdrop } from './v2-art';

const hhmm = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const ENV_META: Record<string, { ambient: string; swatch: string[] }> = {
  'galaxy-stars': { ambient: 'stars', swatch: ['#0D1633', '#4D5F99', '#F8EDDA'] },
  'peaceful-ocean': { ambient: 'ocean', swatch: ['#0E2B44', '#437A93', '#FFE2B8'] },
  'rainy-forest': { ambient: 'rain', swatch: ['#0F2024', '#21433E', '#CFE7E1'] },
  'mountain-sunrise': { ambient: 'sunrise', swatch: ['#1D2C47', '#E8A98D', '#F6D5A8'] },
  'desert-sunset': { ambient: 'desert', swatch: ['#2E2648', '#E5A26E', '#F6D7A5'] },
  'moonlit-courtyard': { ambient: 'moon', swatch: ['#0D1830', '#1D334C', '#D6B477'] },
  'flower-garden': { ambient: 'garden', swatch: ['#173F36', '#3C7C63', '#F6DDE6'] },
  waterfall: { ambient: 'waterfall', swatch: ['#14313A', '#4C8589', '#E4F5F2'] },
  'cloud-night-sky': { ambient: 'clouds', swatch: ['#0B1530', '#27395B', '#DCE6F8'] },
  'reading-room': { ambient: 'room', swatch: ['#2B241B', '#1F2923', '#F4E3B8'] },
  'snow-mountain': { ambient: 'snow', swatch: ['#122138', '#4D6F8E', '#E6F1F8'] },
  'ramadan-lantern-courtyard': { ambient: 'lanterns', swatch: ['#142039', '#245447', '#D6B477'] },
};

export function ImmersionScreen() {
  const params = useLocalSearchParams<{ surah?: string }>();
  const theme = useTheme();
  const toast = useToast();
  const envs = useQuery({ queryKey: ['deen', 'immersion', 'environments'], queryFn: api.deen.immersion.environments });
  const surahs = useQuery({ queryKey: ['deen', 'quran', 'surahs'], queryFn: () => api.deen.quran.surahs() });
  const reciters = useQuery({ queryKey: ['deen', 'quran', 'reciters'], queryFn: api.deen.quran.reciters });
  const progressList = useQuery({ queryKey: ['deen', 'quran', 'audio-progress'], queryFn: api.deen.quran.audioProgress });
  const [envKey, setEnvKey] = useState<string | null>(null);
  const [staticMode, setStaticMode] = useState<boolean | null>(null);
  const [surah, setSurah] = useState(Math.min(114, Math.max(1, Number(params.surah ?? 1) || 1)));
  const [reciterId, setReciterId] = useState<number | undefined>(undefined);
  const [showTranslation, setShowTranslation] = useState(true);
  const [showArabic, setShowArabic] = useState(true);
  const [sleepAt, setSleepAt] = useState<number | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [readingAyah, setReadingAyah] = useState(1);
  const [pendingSeekMs, setPendingSeekMs] = useState<number | null>(null);
  const [clock, setClock] = useState(0);
  const savedOnce = useRef(false);
  const lastSavedAt = useRef(0);

  const environments = envs.data?.items ?? [];
  useEffect(() => {
    if (envs.data && envKey === null) setEnvKey(envs.data.selectedEnvironment);
    if (envs.data && staticMode === null) setStaticMode(Boolean(envs.data.staticMode));
  }, [envs.data, envKey, staticMode]);
  useEffect(() => {
    if (reciters.data && reciterId === undefined) {
      const preferred = reciters.data.items.find((r) => r.available) ?? reciters.data.items[0];
      if (preferred) setReciterId(preferred.id);
    }
  }, [reciters.data, reciterId]);
  const activeEnv = environments.find((e) => e.key === envKey) ?? environments[0];
  const meta = ENV_META[envKey ?? 'galaxy-stars'] ?? ENV_META['galaxy-stars']!;
  const audio = useQuery({ queryKey: ['deen', 'quran', 'audio', surah, reciterId], queryFn: () => api.deen.quran.audio(surah, reciterId), enabled: Boolean(reciterId) && surahs.isSuccess });
  const surahText = useQuery({ queryKey: ['deen', 'quran', 'surah', surah, 'immersion'], queryFn: () => api.deen.quran.surah(surah, { translation: 'english_saheeh' }) });
  const player = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);
  const loadedUrl = useRef<string | null>(null);
  const surahName = surahs.data?.items.find((s) => s.number === surah)?.nameSimple ?? `Surah ${surah}`;
  const reciter = reciters.data?.items.find((r) => r.id === reciterId);

  useEffect(() => { void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => undefined); }, []);
  useEffect(() => {
    const url = audio.data?.available ? audio.data.url : null;
    if (url && loadedUrl.current !== url) {
      player.replace({ uri: url });
      loadedUrl.current = url;
      savedOnce.current = false;
    }
  }, [audio.data?.url, audio.data?.available, player]);
  useEffect(() => {
    if (pendingSeekMs !== null && status.isLoaded && audio.data?.available) {
      void player.seekTo(pendingSeekMs / 1000).finally(() => setPendingSeekMs(null));
    }
  }, [pendingSeekMs, status.isLoaded, audio.data?.available, player]);
  useEffect(() => {
    const t = setInterval(() => setClock((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!sleepAt) return;
    if (Date.now() >= sleepAt) {
      player.pause();
      setSleepAt(null);
      toast({ message: 'Sleep timer ended. Recitation paused.', tone: 'info' });
    }
  }, [clock, sleepAt, player, toast]);
  useEffect(() => {
    if (status.didJustFinish && repeat && audio.data?.available) {
      void player.seekTo(0).then(() => player.play()).catch(() => undefined);
    }
  }, [status.didJustFinish, repeat, audio.data?.available, player]);
  useEffect(() => {
    if (!status.playing) return;
    if (Date.now() - lastSavedAt.current < 10_000) return;
    lastSavedAt.current = Date.now();
    void api.deen.quran.saveAudioProgress({ surah, reciterId: reciterId ?? null, positionMs: Math.floor(status.currentTime * 1000) }).catch(() => undefined);
  }, [clock, status.playing, status.currentTime, surah, reciterId]);
  useEffect(() => () => {
    if (audio.data?.available && status.currentTime > 2) {
      void api.deen.quran.saveAudioProgress({ surah, reciterId: reciterId ?? null, positionMs: Math.floor(status.currentTime * 1000) }).catch(() => undefined);
    }
  }, [audio.data?.available, status.currentTime, surah, reciterId]);

  const saveEnvPref = useAction(async (patch: { quranImmersionEnvironment?: string; quranImmersionStatic?: boolean }) => api.deen.updatePreferences(patch), {
    invalidate: [['deen', 'immersion', 'environments'], ['deen', 'preferences'], ['deen', 'dashboard']],
  });
  const chooseEnv = (key: string) => {
    setEnvKey(key);
    saveEnvPref.mutate({ quranImmersionEnvironment: key });
  };
  const toggleStatic = (value: boolean) => {
    setStaticMode(value);
    saveEnvPref.mutate({ quranImmersionStatic: value });
  };
  const timing = audio.data?.timings ?? null;
  const timings = useMemo(() => timing, [timing]);
  const activeAyah = useMemo(() => {
    if (timings && audio.data?.available) {
      const ms = status.currentTime * 1000;
      for (let i = timings.length - 1; i >= 0; i--) if (ms >= timings[i]![0]) return i + 1;
      return 1;
    }
    return readingAyah;
  }, [timings, audio.data?.available, status.currentTime, readingAyah]);
  const ayahs = surahText.data?.ayahs ?? [];
  const current = ayahs.find((a) => a.ayah === activeAyah) ?? ayahs[0];
  const translation = current?.translations[0];
  const maxAyah = surahText.data?.total ?? 1;
  const savedProgress = progressList.data?.items.find((p) => p.surah === surah && (!reciterId || p.reciterId === reciterId || p.reciterId === null));
  const totalAyahs = surahs.data?.items.find((s) => s.number === surah)?.ayahCount ?? maxAyah;

  if (envs.isLoading || surahs.isLoading) return <Loading layout="hero" />;
  if (envs.isError || !envs.data || surahs.isError || !surahs.data || !activeEnv || staticMode === null) return <ErrorState message={errorText(envs.error ?? surahs.error)} onRetry={() => { void envs.refetch(); void surahs.refetch(); }} />;

  const still = staticMode || theme.reduceMotion;
  const ambient = meta.ambient;
  const seekAyah = (target: number) => {
    const clamped = Math.max(1, Math.min(totalAyahs, target));
    if (audio.data?.available && timings?.[clamped - 1]) {
      const ms = timings[clamped - 1]![0]!;
      if (status.isLoaded) void player.seekTo(ms / 1000).catch(() => undefined); else setPendingSeekMs(ms);
    }
    setReadingAyah(clamped);
  };

  const controls = (full: boolean) => (
    <Stack gap={space.sm} style={{ flex: 1, justifyContent: 'space-between' }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text variant="label" color={RAMADAN.gold}>{activeEnv.name.toUpperCase()}</Text>
          <Text variant="headline" color="#FAF7EF" numberOfLines={1}>{surah}. {surahName}</Text>
          <Text variant="caption" color="#D4DDD8" numberOfLines={1}>Ayah {activeAyah} of {totalAyahs} · {reciter?.name ?? 'Reciter'}</Text>
        </View>
        <Row gap={space.xs}>
          <IconButton icon={staticMode ? 'snow-outline' : 'sparkles-outline'} label={staticMode ? 'Static environment on' : 'Static environment off'} size={40} variant="filled" onPress={() => toggleStatic(!staticMode)} />
          <IconButton icon={full ? 'contract-outline' : 'expand-outline'} label={full ? 'Exit full screen' : 'Full screen'} size={40} variant="filled" onPress={() => setFullScreen(!full)} />
        </Row>
      </Row>

      <View style={{ gap: space.sm, paddingVertical: space.md }}>
        {current ? (
          <>
            {showArabic ? <DeenArabic size={full ? 34 : 28} color="#FBF7EC">{current.textUthmani}</DeenArabic> : null}
            {showTranslation && translation ? (
              <Stack gap={4}>
                <Text color="#EDEBE1" style={{ lineHeight: 24, textAlign: 'center' }}>{translation.text}</Text>
                <Text variant="caption" color="#B9C8C1" center>{translation.title} · v{translation.version} · QuranEnc.com</Text>
              </Stack>
            ) : null}
          </>
        ) : <Text variant="small" color="#E7E1D2" center>Loading verified text…</Text>}
      </View>

      <Stack gap={space.sm}>
        {!audio.data?.available && !audio.isLoading ? (
          <View style={[styles.notice, { backgroundColor: 'rgba(10,16,28,0.62)' }]}>
            <Text variant="caption" color="#F1DEB8">{audio.data?.notice ?? 'Licensed recitation is not configured on this server yet. Reading mode is available below with the verified Quran text.'}</Text>
          </View>
        ) : null}
        <ProgressBar value={status.duration > 0 ? status.currentTime / status.duration : 0} label="Recitation progress" color={RAMADAN.gold} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="caption" color="#D4DDD8">{hhmm(status.currentTime)}</Text>
          <Text variant="caption" color="#D4DDD8">{repeat ? 'Repeat surah on' : 'Repeat off'}{sleepAt ? ` · Sleep ${hhmm(Math.max(0, Math.ceil((sleepAt - Date.now()) / 1000)))}` : ''}</Text>
          <Text variant="caption" color="#D4DDD8">{status.duration ? hhmm(status.duration) : '—'}</Text>
        </Row>
        <Row gap={space.sm} style={{ justifyContent: 'center' }}>
          <IconButton icon="play-skip-back" size={44} variant="filled" label="Previous ayah" onPress={() => seekAyah(activeAyah - 1)} />
          <IconButton icon={status.playing ? 'pause' : 'play'} size={58} variant="filled" label={status.playing ? 'Pause recitation' : 'Play recitation'} disabled={!audio.data?.available} onPress={() => { if (status.playing) player.pause(); else player.play(); }} />
          <IconButton icon="play-skip-forward" size={44} variant="filled" label="Next ayah" onPress={() => seekAyah(activeAyah + 1)} />
        </Row>
        <Row gap={space.xs} wrap style={{ justifyContent: 'center' }}>
          <Chip label={showTranslation ? 'Translation on' : 'Translation off'} selected={showTranslation} onPress={() => setShowTranslation((v) => !v)} />
          <Chip label={showArabic ? 'Arabic on' : 'Arabic off'} selected={showArabic} onPress={() => setShowArabic((v) => !v)} />
          <Chip label={repeat ? 'Repeat surah' : 'Repeat off'} selected={repeat} onPress={() => setRepeat((v) => !v)} />
          <Chip label="15 min" selected={sleepAt !== null && sleepAt - Date.now() <= 16 * 60_000} onPress={() => setSleepAt(Date.now() + 15 * 60_000)} />
          <Chip label="30 min" selected={sleepAt !== null && sleepAt - Date.now() > 16 * 60_000 && sleepAt - Date.now() <= 31 * 60_000} onPress={() => setSleepAt(Date.now() + 30 * 60_000)} />
          <Chip label="60 min" selected={sleepAt !== null && sleepAt - Date.now() > 31 * 60_000} onPress={() => setSleepAt(Date.now() + 60 * 60_000)} />
          {sleepAt ? <Chip label="Cancel timer" onPress={() => setSleepAt(null)} /> : null}
        </Row>
        {savedProgress && savedProgress.positionMs > 5000 ? (
          <Button size="sm" variant="secondary" label={`Resume at ${hhmm(savedProgress.positionMs / 1000)}`} icon="time-outline" onPress={() => { if (status.isLoaded) void player.seekTo(savedProgress.positionMs / 1000).then(() => audio.data?.available && player.play()).catch(() => undefined); else setPendingSeekMs(savedProgress.positionMs); }} />
        ) : null}
      </Stack>
    </Stack>
  );

  return (
    <Stack gap={space.md}>
      <View style={[styles.stage, { borderColor: theme.colors.border, height: 560 }]}>
        <ImmersionBackdrop ambient={ambient} artKey={activeEnv.artKey} staticMode={staticMode} reducedMotion={theme.reduceMotion}>
          <View style={styles.stageInner}>{controls(false)}</View>
        </ImmersionBackdrop>
      </View>

      <DeenNotice icon={staticMode ? 'snow-outline' : 'leaf-outline'}>
        {still ? 'Static / reduced-motion mode is on: only calm still artwork is shown.' : 'Gentle ambient motion is on. You can switch to static mode at any time; Quran text stays calm and unobstructed.'} Environments are original procedural artwork.
      </DeenNotice>

      <Stack gap={space.sm}>
        <Text variant="headline">Choose an environment</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}>
          {environments.map((e) => {
            const sw = ENV_META[e.key]?.swatch ?? ['#142039', '#245447', '#D6B477'];
            const selected = e.key === envKey;
            return (
              <Pressable key={e.key} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${e.name} environment`} onPress={() => chooseEnv(e.key)}
                style={[styles.envCard, { borderColor: selected ? theme.colors.primary : theme.colors.border, backgroundColor: theme.colors.surface }]}>
                <View style={styles.envSwatch}>
                  {sw.map((color) => <View key={color} style={{ flex: 1, backgroundColor: color }} />)}
                </View>
                <Text variant="caption" weight="semibold" numberOfLines={2} style={{ maxWidth: 112 }}>{e.name}</Text>
                <Text variant="caption" muted numberOfLines={2} style={{ maxWidth: 112 }}>{e.description}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Stack>

      <Stack gap={space.sm}>
        <Text variant="headline">Recitation & display</Text>
        <Select label="Surah" value={String(surah)} onChange={(v) => { setSurah(Number(v)); setReadingAyah(1); }} options={surahs.data.items.map((s) => ({ value: String(s.number), label: `${s.number}. ${s.nameSimple}`, description: `${s.nameTranslated} · ${s.ayahCount} ayahs` }))} />
        {reciters.data?.items.length ? (
          <Select label="Reciter" value={reciterId ? String(reciterId) : null} onChange={(v) => setReciterId(Number(v))} options={reciters.data.items.map((r) => ({ value: String(r.id), label: r.name, description: `${r.style ?? ''}${r.available ? '' : ' · unavailable until configured'}` }))} />
        ) : null}
        <Toggle label="Static environment" hint="Disables all ambient animation. Also respects your system reduced-motion setting." value={staticMode} onChange={toggleStatic} />
        <Toggle label="Show translation" value={showTranslation} onChange={setShowTranslation} hint="Verified QuranEnc translation only; never generated." />
        {!audio.data?.available ? (
          <Row gap={space.xs} wrap>
            <Button size="sm" variant="secondary" label="Previous ayah" icon="chevron-back" onPress={() => seekAyah(activeAyah - 1)} />
            <Button size="sm" variant="secondary" label="Next ayah" icon="chevron-forward" onPress={() => seekAyah(activeAyah + 1)} />
            <Button size="sm" variant="tertiary" label="Open Quran reader" icon="book-outline" onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(surah), ayah: String(activeAyah) } })} />
          </Row>
        ) : null}
      </Stack>

      <DeenNotice icon="cloud-download-outline">Quran audio streams directly from the licensed source. Offline audio downloads are only offered where the provider licence explicitly permits them; this build does not cache unlicensed recitations. Background playback, lock-screen controls and interruption handling use the system audio session.</DeenNotice>

      <Modal visible={fullScreen} animationType="fade" onRequestClose={() => setFullScreen(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: '#08111F' }}>
          <ImmersionBackdrop ambient={ambient} artKey={activeEnv.artKey} staticMode={staticMode} reducedMotion={theme.reduceMotion} style={{ flex: 1 }}>
            <View style={[styles.stageInner, { paddingTop: 54, paddingBottom: 36 }]}>{controls(true)}</View>
          </ImmersionBackdrop>
        </View>
      </Modal>
    </Stack>
  );
}

function ProgressBar({ value, label, color }: { value: number; label: string; color: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}>
      <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(pct * 100)}%`, backgroundColor: color }]} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, height: 560 },
  stageInner: { flex: 1, padding: space.lg },
  notice: { borderRadius: radius.md, padding: space.sm },
  envCard: { width: 132, borderRadius: radius.lg, borderWidth: 1.5, padding: space.xs, gap: 4 },
  envSwatch: { height: 56, borderRadius: radius.md, overflow: 'hidden', flexDirection: 'row' },
  track: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3 },
});
