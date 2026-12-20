import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { alignedWordIndex, QURANENC, AYAH_COUNTS, QURAN_FONT, isValidAyah } from '@noor/quran-content';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { track } from '../../src/analytics/service';
import { usePremium } from '../../src/billing';
import { usePublishedTopics } from '../../src/immersive/discovery';
import { useSleepBrightness } from '../../src/immersive/device';
import { useImmersiveFont } from '../../src/immersive/font';
import { Backdrop } from '../../src/immersive/backdrop';
import { useImmersive, type ListeningMode } from '../../src/immersive/preferences';
import { adjacentAyah } from '../../src/immersive/session';
import { PlayerOptions } from '../../src/immersive/settings';
import { blackTheme, recommendedTheme, useThemes } from '../../src/immersive/themes';
import { Action, Control, cream, gold, muted } from '../../src/immersive/ui';
import { useQuran } from '../../src/quran';
import { shareAyahLink, useWords } from '../../src/reader';
import { Sheet } from '../../src/reader-ui';
import { useRecitationEngine } from '../../src/recitation';
import { useStore, useT } from '../../src/store';
import { useTranslation } from '../../src/translations';

const modes: Record<ListeningMode, string> = {
  surah: 'Full Surah',
  discover: 'Discover',
  reflection: 'Reflection',
  focus: 'Focus',
  sleep: 'Sleep',
};

const time = (value: number) => {
  const seconds = Math.max(0, Math.floor(value || 0));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export default function ImmersivePlayer() {
  const params = useLocalSearchParams<{ surah?: string; ayah?: string; mode?: string; resume?: string }>();
  const safe = useSafeAreaInsets();
  const t = useT();
  const engine = useRecitationEngine();
  const query = useQuran();
  const translation = useTranslation();
  const reciter = useStore((state) => state.reciter);
  const reader = useStore((state) => state.reader);
  const appearance = useImmersive((state) => state.appearance);
  const font = useImmersiveFont(appearance.font);
  const favorites = useImmersive((state) => state.favorites);
  const mode: ListeningMode =
    params.mode && Object.hasOwn(modes, params.mode) ? (params.mode as ListeningMode) : 'surah';
  const [selection, setSelection] = useState(() => {
    const surah = Number(params.surah) || engine.target || 1;
    const ayah = Number(params.ayah) || (surah === engine.target ? engine.ayah : null) || 1;
    return isValidAyah(surah, ayah) ? { surah, ayah } : { surah: 1, ayah: 1 };
  });
  const [follow, setFollow] = useState(
    !params.surah || (mode !== 'discover' && selection.surah === engine.target),
  );
  const [overlay, setOverlay] = useState<'options' | 'reflect' | null>(null);
  const [focused, setFocused] = useState(false);
  useSleepBrightness(focused && mode === 'sleep');
  const [hidden, setHidden] = useState(false);
  const [activeResume, setActiveResume] = useState(params.resume === '1');
  const themes = useThemes();
  const premium = usePremium();
  const automatic = useMemo(() => recommendedTheme(mode, new Date().getHours(), favorites), [mode, favorites]);
  const themeId = appearance.theme === 'auto' ? automatic : appearance.theme;
  const theme = themes.find((item) => item.id === themeId && (!item.remote?.premium || premium)) ?? blackTheme;
  const active = follow && engine.target !== null;
  const surah = active ? engine.target! : selection.surah;
  const activeAyah = active ? engine.ayah : null;
  const ayah = activeAyah ?? (selection.surah === surah ? selection.ayah : 1);
  const info = query.data?.surahs[surah - 1];
  const reviewed = usePublishedTopics(mode === 'reflection' || overlay === 'reflect').data;
  const related = reviewed
    ?.find((topic) => topic.passages.some((item) => item.surah === surah && ayah >= item.from && ayah <= item.to))
    ?.passages.filter((item) => item.surah !== surah || ayah < item.from || ayah > item.to)
    .slice(0, 3);
  // While a new chapter is loading or while untimed recitation plays, do not pair visible text with unknown audio.
  const showVerse = !active || (!engine.loading && (!engine.session || engine.session.timings !== null));
  const arabic = showVerse ? query.data?.verses[surah - 1]?.[ayah - 1] : undefined;
  const meaning = arabic ? translation.verses?.[surah - 1]?.[ayah - 1]?.text : undefined;
  const segments = active && activeAyah === ayah ? engine.session?.wordTimings?.[ayah] : undefined;
  const wordData = useWords(surah, Boolean(arabic && (reader.showTransliteration || segments))).data?.ayahs[
    ayah - 1
  ];
  const words = wordData?.ayah === ayah ? wordData.words : undefined;
  const highlightedWord =
    arabic && words && segments && engine.playing
      ? alignedWordIndex(arabic, words, segments, engine.seconds * 1000)
      : null;
  const transliteration =
    reader.showTransliteration && words?.length && words.every((word) => word.transliteration)
      ? words.map((word) => word.transliteration).join(' ')
      : null;
  const bookmarked = useStore((state) =>
    state.bookmarks.some((item) => item.surah === surah && item.ayah === ayah),
  );
  const position = useRef<ReturnType<typeof useImmersive.getState>['history'][number] | null>(null);
  const recorded = useRef<typeof position.current>(null);
  if (focused && active && activeAyah !== null && engine.playing && engine.session) {
    position.current = {
      surah,
      ayah: activeAyah,
      seconds: engine.seconds,
      reciter: engine.session.reciter,
      at: Date.now(),
    };
  }

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      track('immersive_opened', { mode });
      const flush = () => {
        if (position.current && position.current !== recorded.current) {
          useImmersive.getState().record(position.current);
          recorded.current = position.current;
        }
      };
      const interval = setInterval(flush, 8000);
      return () => {
        setFocused(false);
        clearInterval(interval);
        flush();
      };
    }, [mode]),
  );

  const start = (point: { surah: number; ayah: number }, fromHistory = false) => {
    if (!reciter) {
      router.push('/reciters');
      return;
    }
    setSelection(point);
    setFollow(true);
    if (mode === 'discover') {
      engine.playQueue([{ surah: point.surah, from: point.ayah, to: point.ayah }]);
    } else if (fromHistory) {
      const previous = useImmersive
        .getState()
        .history.find((item) => item.surah === point.surah && item.reciter === reciter.id);
      engine.playQueue([{ surah: point.surah, from: point.ayah }], {
        seconds: previous?.seconds,
        continueAfter: true,
      });
    } else if (point.ayah > 1) {
      engine.playQueue([{ surah: point.surah, from: point.ayah }], { continueAfter: true });
    } else {
      void engine.play(point.surah, point.ayah);
    }
  };

  const move = (delta: -1 | 1) => {
    const next = adjacentAyah(surah, ayah, delta);
    if (next) start(next);
  };
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  const swipeToChange = mode === 'discover' && content <= viewport + 1;
  const moveRef = useRef(move);
  moveRef.current = move;
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dy) > 17 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.5,
        onPanResponderRelease: (_, gesture) => {
          if (Math.abs(gesture.dy) >= 55) moveRef.current(gesture.dy < 0 ? 1 : -1);
        },
      }),
    [],
  );

  const toggle = () => {
    if (active && engine.loading) return;
    if (active && engine.session && !engine.failure && mode !== 'discover') return engine.toggle();
    if (active && mode === 'discover' && (engine.playing || engine.queue?.items[engine.queue.index]?.to === ayah))
      return engine.toggle();
    start({ surah, ayah }, activeResume);
    setActiveResume(false);
  };
  const passage = active && engine.passage?.surah === surah ? engine.passage : null;
  const timings = active ? engine.session?.timings : null;
  const fromSeconds = passage && passage.from > 1 ? (timings?.[passage.from - 1]?.[0] ?? 0) / 1000 : 0;
  const duration =
    passage?.to && timings?.[passage.to - 1]
      ? timings[passage.to - 1]![1] / 1000 - fromSeconds
      : active
        ? engine.duration
        : 0;
  const elapsed = active ? Math.max(0, Math.min(duration, engine.seconds - fromSeconds)) : 0;
  const progress = duration > 0 ? elapsed / duration : 0;
  const at = { surah, ayah };
  const openTafsir = () => {
    setOverlay(null);
    router.push({ pathname: '/tafsir', params: at });
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/immersive'));
  const minimal = mode === 'focus' || mode === 'sleep';
  const screenReaderSkip = (delta: -1 | 1) =>
    !adjacentAyah(surah, ayah, delta) ||
    (active && !engine.session?.timings && !engine.loading && Boolean(engine.session));
  const failure = active && engine.failure;
  const verseContent = (
    <View style={[styles.verse, appearance.align === 'right' && { alignItems: 'flex-end' }]}>
      {arabic && appearance.mode !== 'translation' ? (
        <Text
          selectable
          style={[
            styles.arabic,
            {
              fontFamily: font,
              fontSize: reader.arabicSize,
              color: appearance.text === 'warm' ? cream : 'white',
              textAlign: appearance.align,
            },
          ]}
          accessibilityLanguage="ar"
        >
          {highlightedWord === null
            ? arabic
            : arabic.split(/(\s+)/u).map((part, index) =>
                index === highlightedWord * 2 ? (
                  <Text key={index} style={{ color: gold }}>
                    {part}
                  </Text>
                ) : (
                  part
                ),
              )}
        </Text>
      ) : null}
      {transliteration && mode !== 'sleep' ? <Text style={styles.transliteration}>{transliteration}</Text> : null}
      {arabic && appearance.mode !== 'arabic' ? (
        meaning ? (
          <>
            <Text
              selectable
              style={[
                styles.meaning,
                {
                  fontSize: reader.translationSize + 2,
                  textAlign: appearance.align,
                  writingDirection: translation.entry?.direction,
                },
              ]}
            >
              {meaning}
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => void Linking.openURL(QURANENC.url).catch(() => undefined)}
            >
              <Text style={styles.credit}>
                {translation.entry?.title} · v{translation.entry?.version} · QuranEnc.com
              </Text>
            </Pressable>
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.push('/translations')}>
            <Text style={styles.credit}>{t(translation.failed ? 'translationFailed' : 'translations')}</Text>
          </Pressable>
        )
      ) : null}
      {active && engine.loading ? <ActivityIndicator color={gold} /> : null}
      {active && engine.session && !engine.session.timings && !engine.loading ? (
        <Text style={styles.meaning}>{t('noTimings')}</Text>
      ) : null}
      {query.isError ? (
        <Pressable accessibilityRole="button" onPress={() => void query.refetch()}>
          <Text style={styles.meaning}>{t('retry')}</Text>
        </Pressable>
      ) : null}
      {query.isPending && !engine.loading ? <ActivityIndicator color={gold} /> : null}
    </View>
  );

  return (
    <View style={[styles.screen, { paddingTop: safe.top + 7, paddingBottom: safe.bottom + 14 }]}>
      <Backdrop
        theme={theme}
        brightness={mode === 'sleep' ? 0 : appearance.brightness}
        dimming={appearance.dimming}
        motion={minimal ? 'still' : appearance.motion}
        active={focused}
      />
      {!minimal && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundImage: 'linear-gradient(180deg, #02181DE0, #03161A33 45%, #03161A99)' },
          ]}
        />
      )}
      <View style={styles.header}>
        <Control icon="chevron-down" label={t('back')} onPress={goBack} />
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={styles.eyebrow}>NOOR IMMERSIVE</Text>
          <Text style={styles.title}>{modes[mode]}</Text>
        </View>
        <Control icon="options-outline" label="Player settings" onPress={() => setOverlay('options')} />
      </View>
      <View style={styles.chapter}>
        <View style={styles.ornament}>
          <View style={styles.rule} />
          <Text style={{ color: gold }}>✦</Text>
          <Text style={styles.chapterArabic} accessibilityLanguage="ar">
            {info?.nameArabic}
          </Text>
          <Text style={{ color: gold }}>✦</Text>
          <View style={styles.rule} />
        </View>
        <Text accessibilityRole="header" style={styles.chapterName}>
          {info?.nameSimple ?? surah}
        </Text>
        {info ? (
          <Text style={styles.ref}>
            {info.nameTranslated} · {surah}:{ayah}
          </Text>
        ) : null}
      </View>
      <View style={{ flex: 1, width: '100%' }} {...(swipeToChange ? swipe.panHandlers : {})}>
        <ScrollView
          key={`${surah}:${ayah}`}
          style={{ flex: 1 }}
          contentContainerStyle={styles.scroller}
          onLayout={(e) => setViewport(e.nativeEvent.layout.height)}
          onContentSizeChange={(_, height) => setContent(height)}
          scrollEnabled={!swipeToChange}
          showsVerticalScrollIndicator={false}
        >
          {verseContent}
        </ScrollView>
      </View>
      {failure ? (
        <Text accessibilityRole="alert" style={styles.ref}>
          {t(
            failure === 'unavailable'
              ? 'audioUnavailable'
              : failure === 'not_configured'
                ? 'audioNotConfigured'
                : 'audioFailed',
          )}
        </Text>
      ) : null}
      {!hidden ? (
        <View style={[styles.bottom, !minimal && styles.dock]}>
          {!minimal ? (
            <View style={styles.actions}>
              <Control
                bare
                icon={bookmarked ? 'bookmark' : 'bookmark-outline'}
                label={t('bookmarks')}
                selected={bookmarked}
                disabled={!arabic}
                onPress={() => useStore.getState().toggleBookmark(at)}
              />
              <Control
                bare
                icon="images-outline"
                label="Visual themes"
                onPress={() => router.push('/immersive/themes')}
              />
              <Control
                bare
                icon="leaf-outline"
                label="Reflection"
                disabled={!arabic}
                onPress={() => setOverlay('reflect')}
              />
              <Control
                bare
                icon="share-outline"
                label={t('share')}
                disabled={!arabic || !info}
                onPress={() => {
                  if (info) shareAyahLink({ ...at, surahName: info.nameSimple });
                }}
              />
            </View>
          ) : null}
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Recitation progress"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
            style={styles.track}
          >
            <View style={[styles.fill, { width: `${progress * 100}%` }]} />
          </View>
          <View style={styles.times}>
            <Text style={styles.credit}>{time(elapsed)}</Text>
            <Text style={styles.credit}>{time(duration)}</Text>
          </View>
          <View style={styles.transport}>
            <Control
              bare
              icon="play-skip-back"
              label={t('previousAyah')}
              disabled={screenReaderSkip(-1)}
              onPress={() => move(-1)}
            />
            <Control
              icon={active && engine.playing ? 'pause' : 'play'}
              label={t(active && engine.playing ? 'pause' : 'play')}
              onPress={toggle}
              disabled={active && engine.loading}
              primary
            />
            <Control
              bare
              icon="play-skip-forward"
              label={t('nextAyah')}
              disabled={screenReaderSkip(1)}
              onPress={() => move(1)}
            />
          </View>
          <Pressable onPress={() => router.push('/reciters')} accessibilityRole="button" style={styles.reciter}>
            <Ionicons name="mic-outline" size={15} color={gold} />
            <Text numberOfLines={1} style={[styles.credit, { flexShrink: 1 }]}>
              {reciter ? `${reciter.name} · Quran Foundation` : t('reciters')}
            </Text>
            <Ionicons name="chevron-forward" size={13} color={gold} />
          </Pressable>
          {swipeToChange ? <Text style={styles.ref}>Swipe up or down to discover</Text> : null}
        </View>
      ) : (
        <Control icon="eye-outline" label="Show controls" onPress={() => setHidden(false)} />
      )}
      <Sheet title="Player settings" visible={overlay === 'options'} onClose={() => setOverlay(null)}>
        {overlay === 'options' ? (
          <PlayerOptions
            surah={surah}
            ayah={ayah}
            ayahCount={AYAH_COUNTS[surah - 1]!}
            timed={active && Boolean(engine.session?.timings)}
            onNavigate={() => setOverlay(null)}
            hide={() => {
              setOverlay(null);
              setHidden(true);
            }}
          />
        ) : null}
      </Sheet>
      <Sheet
        title="Reflect on this ayah"
        subtitle={`${info?.nameSimple ?? surah} · ${surah}:${ayah}`}
        visible={overlay === 'reflect'}
        onClose={() => setOverlay(null)}
      >
        <Text style={styles.prompt}>What stood out to you as you listened?</Text>
        <Action icon="book-outline" title={t('tafsir')} onPress={openTafsir} />
        <Action
          icon="create-outline"
          title="Personal reflection"
          onPress={() => {
            setOverlay(null);
            router.push({ pathname: '/journey/reflection', params: { ...at, source: 'immersive' } });
          }}
        />
        <Action
          icon="list-outline"
          title="Read in context"
          onPress={() => {
            setOverlay(null);
            router.push({ pathname: '/surah/[number]', params: { number: surah, ayah } });
          }}
        />
        {related?.map((item) => (
          <Action
            key={`${item.surah}:${item.from}`}
            icon="link-outline"
            title={`Related passage · ${item.surah}:${item.from}–${item.to}`}
            onPress={() => {
              setOverlay(null);
              router.push({
                pathname: '/immersive/player',
                params: { surah: item.surah, ayah: item.from, mode: 'reflection' },
              });
            }}
          />
        ))}
        <Action
          icon="flag-outline"
          title="Report a content issue"
          onPress={() => {
            const subject = encodeURIComponent(`NOOR content report ${surah}:${ayah}`);
            void Linking.openURL(`mailto:thufailahamed627@gmail.com?subject=${subject}`).catch(() => undefined);
          }}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#061F24', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    width: '100%',
    maxWidth: 700,
    paddingHorizontal: 18,
  },
  eyebrow: { fontFamily: fonts.bold, color: gold, letterSpacing: 2.5, fontSize: 10, textAlign: 'center' },
  title: { fontFamily: fonts.bold, color: cream, fontSize: 16, textAlign: 'center', marginTop: 2 },
  ornament: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { height: 1, width: 38, backgroundColor: '#EEC57788' },
  chapter: { alignItems: 'center', marginTop: 4, gap: 2, paddingHorizontal: 18 },
  chapterArabic: { fontFamily: QURAN_FONT.family, color: gold, fontSize: 29, writingDirection: 'rtl' },
  chapterName: { fontFamily: 'CormorantGaramond_700Bold', color: cream, fontSize: 37, textAlign: 'center' },
  ref: { fontFamily: fonts.semibold, color: muted, fontSize: 13, textAlign: 'center' },
  scroller: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 23,
  },
  verse: { gap: 12, width: '100%', maxWidth: 620, alignItems: 'center' },
  arabic: { width: '100%', fontFamily: QURAN_FONT.family, writingDirection: 'rtl', paddingVertical: 3 },
  meaning: { width: '100%', color: cream, fontFamily: fonts.regular, textAlign: 'center' },
  transliteration: { color: gold, fontFamily: fonts.semibold, fontSize: 15, textAlign: 'center' },
  credit: { color: muted, fontFamily: fonts.semibold, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  dock: {
    backgroundColor: '#031C20C9',
    borderWidth: 1,
    borderColor: '#EAD19550',
    borderRadius: 32,
    paddingBottom: 3,
    boxShadow: '0 6px 20px #00000032',
  },
  bottom: { width: '93%', maxWidth: 560, paddingHorizontal: 20, paddingTop: 5, gap: 5 },
  actions: { flexDirection: 'row', justifyContent: 'space-evenly', paddingBottom: 0 },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 32 },
  track: { marginTop: 3, height: 4, borderRadius: 2, backgroundColor: '#ffffff3d', overflow: 'hidden' },
  fill: { backgroundColor: gold, height: '100%' },
  prompt: { textAlign: 'center', color: '#104B40', fontFamily: fonts.semibold, fontSize: 15, marginBottom: 4 },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  reciter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
});
