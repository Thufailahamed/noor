import { AYAH_COUNTS, isValidAyah } from '@noor/quran-content';
import { requireOptionalNativeModule } from 'expo';
import { randomUUID } from 'expo-crypto';
import { Directory, File } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Text, TextInput, useWindowDimensions, View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { usePremium } from '../../src/billing';
import { premiumOffered } from '../../src/premium-prompt';
import { useImmersiveFont } from '../../src/immersive/font';
import { StudioCard, type StudioCardContent } from '../../src/immersive/studio-card';
import {
  getStudioRights,
  prepareStudioMedia,
  renderer,
  studioAvailable,
  workspace,
} from '../../src/immersive/studio-render';
import {
  prepareStudioComposition,
  studioAspectRatios,
  studioDimensions,
  studioFrameBounds,
  type StudioFrame,
  type StudioSpec,
} from '../../src/immersive/studio';
import { useImmersive } from '../../src/immersive/preferences';
import { builtInThemes, type Theme, useThemes } from '../../src/immersive/themes';
import { Action, PrimaryAction, ImmersivePage, styles } from '../../src/immersive/ui';
import { useQuran } from '../../src/quran';
import { Segmented } from '../../src/reader-ui';
import { useRecitationEngine } from '../../src/recitation';
import { useStore } from '../../src/store';
import { useTranslation } from '../../src/translations';

const Preview = lazy(() => import('../../src/immersive/studio-preview'));
const hasVideoView = Boolean(requireOptionalNativeModule('ExpoVideo'));

interface Job {
  id: string;
  abort: AbortController;
  folder: Directory;
}
interface FrameRequest {
  card: StudioCardContent;
  theme: Theme;
  posterUri?: string;
  ready: (fits: boolean) => void;
}
interface ExportResult {
  uri: string;
  aspect: number;
}
const asFile = (path: string) => (path.startsWith('file:') ? path : `file://${path}`);

export default function NoorStudio() {
  const params = useLocalSearchParams<{ surah?: string; ayah?: string }>();
  const [chapter, setChapter] = useState(params.surah ?? '1');
  const [first, setFirst] = useState(params.ayah ?? '1');
  const [last, setLast] = useState(params.ayah ?? '1');
  const [ratio, setRatio] = useState<StudioSpec['aspectRatio']>('9:16');
  const [font, setFont] = useState<'amiri' | 'naskh'>('amiri');
  const fontFamily = useImmersiveFont(font);
  const [quality, setQuality] = useState<StudioSpec['quality']>(720);
  const [translated, setTranslated] = useState(false);
  const [branding, showBranding] = useState(true);
  const [alignment, align] = useState<'center' | 'right'>('center');
  const [variant, setVariant] = useState<'cinematic' | 'minimal'>('cinematic');
  const [themeId, setTheme] = useState(useImmersive.getState().appearance.theme);
  const [frame, setFrame] = useState<FrameRequest>();
  const [status, setStatus] = useState('');
  const [percent, setPercent] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [result, setResult] = useState<ExportResult>();
  const [showThemes, browseThemes] = useState(false);
  const active = useRef<Job | null>(null);
  const canvas = useRef<ComponentRef<typeof View>>(null);
  const { width, height } = useWindowDimensions();
  const quran = useQuran().data;
  const translation = useTranslation();
  const reciter = useStore((state) => state.reciter);
  const premium = usePremium();
  const engine = useRecitationEngine();
  const themes = useThemes();
  const theme = themes.find((item) => item.id === themeId) ?? builtInThemes[0]!;
  const surah = Number(chapter);
  const from = Number(first);
  const to = Number(last);
  const dims = studioDimensions(ratio, quality);
  const stageWidth = Math.min(width - 36, 410);
  const stageHeight = (stageWidth * dims.height) / dims.width;
  // Scale the preview as a unit so line breaks match the captured frame.
  const scale = frame ? 1 : Math.min(1, Math.max(280, height * 0.43) / stageHeight);
  const chapterName = quran?.surahs[surah - 1]?.nameSimple;
  const valid = isValidAyah(surah, from) && isValidAyah(surah, to) && from <= to && to - from < 30;
  const busy = status !== '';
  const previewText = valid ? quran?.verses[surah - 1]?.[from - 1] : undefined;

  useEffect(
    () => () => {
      const job = active.current;
      if (job) {
        job.abort.abort();
        renderer.cancel(job.id);
      }
    },
    [],
  );

  const cardFor = (ayah: number, credit: string): StudioCardContent | null => {
    const arabic = quran?.verses[surah - 1]?.[ayah - 1];
    if (!arabic || !chapterName) return null;
    const meaning = translated ? translation.verses?.[surah - 1]?.[ayah - 1]?.text : undefined;
    if (translated && (!meaning || !translation.entry)) return null;
    return {
      chapter: chapterName,
      reference: `${surah}:${ayah}`,
      arabic,
      meaning,
      translationRTL: translation.entry?.direction === 'rtl',
      reciter: reciter?.name ?? 'Recitation',
      fontFamily,
      attribution:
        translated && translation.entry
          ? `${credit} · ${translation.entry.title} v${translation.entry.version} · QuranEnc.com`
          : credit,
    };
  };
  const [error, setError] = useState('');

  const makeFrame = (card: StudioCardContent, posterUri: string | undefined, signal: AbortSignal) =>
    new Promise<string>((resolve, reject) => {
      if (signal.aborted) {
        reject(new Error('Export cancelled'));
        return;
      }
      let settled = false;
      const finish = (error?: unknown, uri?: string) => {
        if (settled) {
          if (uri) releaseCapture(uri);
          return;
        }
        settled = true;
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
        if (uri) resolve(uri);
        else reject(error);
      };
      const abort = () => finish(new Error('Export cancelled'));
      const timeout = setTimeout(() => finish(new Error('The frame did not load.')), 12_000);
      signal.addEventListener('abort', abort, { once: true });
      const ready = (fits: boolean) => {
        if (settled) return;
        if (!fits) {
          finish(new Error('The verse and credits do not fit. Select a taller format or turn off translation.'));
          return;
        }
        void captureRef(canvas, {
          format: 'png',
          quality: 1,
          result: 'tmpfile',
          width: dims.width,
          height: dims.height,
        }).then(
          (uri) => finish(undefined, uri),
          (error: unknown) => finish(error),
        );
      };
      setFrame({ card, theme, posterUri, ready });
    });
  const start = async () => {
    if (active.current || !valid || !quran || !studioAvailable) return;
    if (!reciter) {
      router.push('/reciters');
      return;
    }
    if (translated && (!translation.verses || !translation.entry)) {
      router.push('/translations');
      return;
    }
    if (!premium && (quality === 1080 || theme.remote?.premium)) {
      // Premium is not on sale in this build, so there is no paywall to open.
      if (premiumOffered) router.push('/subscription');
      return;
    }
    const spec: StudioSpec = {
      surah,
      from,
      to,
      reciter: reciter.id,
      themeId: theme.id,
      aspectRatio: ratio,
      quality,
      ...(translated && translation.entry
        ? { translation: translation.entry.key, translationSha256: translation.entry.sha256 }
        : {}),
    };
    const id = randomUUID();
    const abort = new AbortController();
    let folder;
    try {
      folder = workspace(id);
    } catch {
      setError('Free some storage and try again.');
      return;
    }
    active.current = { id, folder, abort };
    const captures: StudioFrame[] = [];
    setError('');
    setPercent(0);
    setStatus('Checking media rights');
    let complete = false;
    try {
      const approved = await getStudioRights(spec, Boolean(theme.remote?.premium), abort.signal);
      abort.signal.throwIfAborted();
      setStatus('Preparing recitation');
      const media = await prepareStudioMedia(spec, approved, folder, abort.signal);
      const bounds = studioFrameBounds(spec, media);
      const credit = approved.attribution.join(' · ');
      for (const [index, boundary] of bounds.entries()) {
        abort.signal.throwIfAborted();
        const card = cardFor(boundary.ayah, credit);
        if (!card) throw new Error('The verified verse or translation is unavailable.');
        setStatus(`Preparing ayah ${index + 1} of ${bounds.length}`);
        const captured = await makeFrame(card, media.posterUri, abort.signal);
        const uri = asFile(captured);
        captures.push({ fileUri: uri, startMs: boundary.startMs, endMs: boundary.endMs });
      }
      abort.signal.throwIfAborted();
      setStatus('Encoding video');
      const plan = prepareStudioComposition(spec, media, approved, captures);
      const mp4 = await renderer.render(id, plan, setPercent);
      abort.signal.throwIfAborted();
      setResult({ uri: mp4.uri, aspect: dims.width / dims.height });
      complete = true;
    } catch (cause) {
      setError(
        abort.signal.aborted
          ? 'Export cancelled.'
          : cause instanceof Error
            ? cause.message
            : 'The video could not be exported.',
      );
    } finally {
      setFrame(undefined);
      for (const captured of captures) releaseCapture(captured.fileUri);
      try {
        if (complete) {
          for (const item of folder.list()) if (item instanceof File && item.name !== 'NOOR.mp4') item.delete();
        } else if (folder.exists) folder.delete();
      } catch {
        // Cache is reclaimed on a later launch if a platform file is still in use.
      }
      active.current = null;
      setStatus('');
    }
  };

  const preview = previewText ? cardFor(from, 'Tanzil Project · Quran Foundation') : null;
  const showShare = async () => {
    if (!result || !(await Sharing.isAvailableAsync())) {
      setError('Sharing is unavailable on this device.');
      return;
    }
    try {
      await Sharing.shareAsync(result.uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4' });
    } catch {
      setError('The share sheet could not be opened.');
    }
  };
  const field = (name: string, value: string, update: (value: string) => void) => (
    <View style={{ flex: 1, gap: 5 }}>
      <Text style={styles.detail}>{name}</Text>
      <TextInput
        accessibilityLabel={name}
        value={value}
        onChangeText={update}
        style={styles.input}
        maxLength={3}
        keyboardType="number-pad"
        editable={!busy}
      />
    </View>
  );

  if (!studioAvailable)
    return (
      <ImmersivePage illustration="camera" title="NOOR Studio">
        <Text accessibilityRole="alert" style={styles.actionTitle}>
          Install a NOOR build with the MP4 renderer to export a video.
        </Text>
      </ImmersivePage>
    );

  return (
    <ImmersivePage illustration="camera" title="NOOR Studio">
      {result && !busy && !previewPlaying ? (
        <>
          <Text style={styles.section}>Export preview</Text>
          {hasVideoView ? (
            <Action
              icon="play-outline"
              title="Open video preview"
              onPress={() => {
                if (engine.playing) engine.toggle();
                setPreviewPlaying(true);
              }}
            />
          ) : null}
          <Action icon="share-outline" title="Share MP4" onPress={() => void showShare()} />
          <Action
            icon="create-outline"
            title="Create another video"
            onPress={() => {
              setResult(undefined);
              setError('');
            }}
          />
        </>
      ) : previewPlaying && result ? (
        <>
          <Suspense fallback={<Text style={styles.detail}>Opening video…</Text>}>
            <Preview uri={result.uri} aspect={result.aspect} />
          </Suspense>
          <Action icon="chevron-back" title="Back to export" onPress={() => setPreviewPlaying(false)} />
        </>
      ) : (
        <>
          {frame || preview ? (
            <View
              style={{
                alignSelf: 'center',
                alignItems: 'center',
                justifyContent: 'center',
                width: stageWidth * scale,
                height: stageHeight * scale,
                borderRadius: 22,
                overflow: 'hidden',
              }}
            >
              <View style={{ transform: [{ scale }] }}>
                <StudioCard
                  key={frame?.card.reference ?? `preview:${surah}:${from}:${theme.id}`}
                  card={frame?.card ?? preview!}
                  theme={frame?.theme ?? theme}
                  posterUri={frame?.posterUri}
                  width={stageWidth}
                  height={stageHeight}
                  alignment={alignment}
                  variant={variant}
                  branding={branding}
                  ready={frame?.ready}
                  canvasRef={canvas}
                />
              </View>
            </View>
          ) : null}
          {busy ? (
            <>
              <Text accessibilityLiveRegion="polite" style={styles.detail}>
                {status}
                {status === 'Encoding video' ? ` · ${Math.floor(percent * 100)}%` : ''}
              </Text>
              <Action
                icon="close-circle-outline"
                title="Cancel export"
                onPress={() => {
                  if (!active.current) return;
                  active.current.abort.abort();
                  renderer.cancel(active.current.id);
                }}
              />
            </>
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {field('Surah', chapter, setChapter)}
                {field('From ayah', first, setFirst)}
                {field('To ayah', last, setLast)}
              </View>
              <Text style={styles.detail}>
                {chapterName ?? 'Choose a Surah from 1 to 114'}
                {AYAH_COUNTS[surah - 1] ? ` · ${AYAH_COUNTS[surah - 1]} ayahs` : ''}
              </Text>
              <Action
                icon="mic-outline"
                title="Reciter"
                detail={reciter?.name}
                onPress={() => router.push('/reciters')}
              />
              <Action
                icon="images-outline"
                title="Background"
                detail={theme.name}
                onPress={() => browseThemes(!showThemes)}
              />
              {showThemes
                ? themes.filter((item) => premium || premiumOffered || !item.remote?.premium).map((item) => (
                    <Action
                      key={item.id}
                      icon="image-outline"
                      title={item.name}
                      detail={item.remote?.premium ? 'Premium' : undefined}
                      onPress={() => {
                        setTheme(item.id);
                        browseThemes(false);
                      }}
                    />
                  ))
                : null}
              <Action
                icon="language-outline"
                title={translated ? 'Remove translation' : 'Include translation'}
                detail={translated ? translation.entry?.title : undefined}
                onPress={() => {
                  if (!translated && !translation.entry) {
                    router.push('/translations');
                    return;
                  }
                  setTranslated(!translated);
                }}
              />
              {translated ? (
                <Action
                  icon="globe-outline"
                  title="Change translation"
                  onPress={() => router.push('/translations')}
                />
              ) : null}
              <Text style={styles.section}>Format</Text>
              <Segmented
                options={studioAspectRatios.map((key) => ({ key, label: key }))}
                value={ratio}
                onChange={setRatio}
              />
              <Segmented
                options={[
                  { key: '720', label: '720p' },
                  ...(premium || premiumOffered
                    ? [{ key: '1080', label: premium ? '1080p' : '1080p · Premium' }]
                    : []),
                ]}
                value={String(quality)}
                onChange={(value) => setQuality(value === '720' ? 720 : 1080)}
              />
              <Segmented
                options={[
                  { key: 'cinematic', label: 'Cinematic' },
                  { key: 'minimal', label: 'Minimal' },
                ]}
                value={variant}
                onChange={setVariant}
              />
              <Segmented
                options={[
                  { key: 'amiri', label: 'Amiri Quran' },
                  { key: 'naskh', label: 'Noto Naskh' },
                ]}
                value={font}
                onChange={setFont}
              />
              <Segmented
                options={[
                  { key: 'center', label: 'Centered' },
                  { key: 'right', label: 'Right aligned' },
                ]}
                value={alignment}
                onChange={align}
              />
              <Action
                icon={branding ? 'checkmark-circle-outline' : 'ellipse-outline'}
                title="NOOR wordmark"
                detail={branding ? 'Shown' : 'Hidden'}
                onPress={() => showBranding(!branding)}
              />
              {valid ? (
                <PrimaryAction icon="film-outline" title="Export MP4" onPress={() => void start()} />
              ) : (
                <Text style={styles.detail}>Choose a valid range of up to 30 complete ayahs.</Text>
              )}
            </>
          )}
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={styles.detail}>
          {error}
        </Text>
      ) : null}
    </ImmersivePage>
  );
}
