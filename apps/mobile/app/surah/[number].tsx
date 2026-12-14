import Ionicons from '@expo/vector-icons/Ionicons';
import { track } from '../../src/analytics/service';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURANENC, QURAN_FONT, arabicNumber, isValidAyah, splitBasmalah } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, FlatList, Linking, Pressable, StyleSheet, View, type FlatListProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerBar } from '../../src/player-bar';
import { PickerSheet, ReaderChoices, type Picker } from '../../src/reader-pickers';
import { useQuran } from '../../src/quran';
import { useRecitation } from '../../src/recitation';
import { useStore, useT } from '../../src/store';
import { useTranslation } from '../../src/translations';
import { LATIN_LANGUAGES, openReader, shareAyah, useLayout, useScript, useWords } from '../../src/reader';
import { AyahActionSheet, ReaderSettingsSheet, ReaderThemeProvider, type AyahTarget } from '../../src/reader-ui';
import { InlineExplanation, WordByWord } from '../../src/study-ui';
import { MeaningWithNotes } from '../../src/footnotes-ui';
import {
  Attribution,
  IconButton,
  Loading,
  Message,
  Ornament,
  Pattern,
  StarBadge,
  T,
  TextError,
  goldBackground,
  heroBackground,
  softShadow,
  usePalette,
} from '../../src/ui';

type ViewabilityPairs = NonNullable<FlatListProps<string>['viewabilityConfigCallbackPairs']>;
type ViewableCallback = NonNullable<ViewabilityPairs[number]['onViewableItemsChanged']>;

/** How long an ayah must stay on screen before it counts as read. */
const READ_DWELL_MS = 1200;

export default function SurahScreen() {
  useEffect(() => track('reader_opened', { mode: 'study' }), []);
  return (
    <ReaderThemeProvider>
      <SurahReader />
    </ReaderThemeProvider>
  );
}

function SurahReader() {
  const params = useLocalSearchParams<{ number: string; ayah?: string }>();
  const surah = Number(params.number);
  const target = Number(params.ayah) || 1;
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const quran = useQuran();
  const { bookmarks, reciter, toggleBookmark, reflections } = useStore();
  const recitation = useRecitation(surah);
  const list = useRef<FlatList<string>>(null);
  // Only a reader's own scrolling moves the saved place; opening a surah must not overwrite it.
  const scrolledByReader = useRef(false);
  const restored = useRef(false);
  const recordedAyahs = useRef(new Set<string>());
  const surahRef = useRef(surah);
  surahRef.current = surah;
  const translation = useTranslation();
  const [openNotes, setOpenNotes] = useState<number | null>(null);
  // Furthest ayah on screen, for the reading progress line.
  const [seen, setSeen] = useState(target);
  const [picker, setPicker] = useState<Picker | null>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const reader = useStore((s) => s.reader);
  const layout = useLayout();
  const script = useScript([surah, 1]);
  const words = useWords(surah, reader.showWords || reader.showTransliteration);
  const [selected, setSelected] = useState<AyahTarget | null>(null);
  const [settings, setSettings] = useState(false);

  // FlatList reads these pairs once, when it mounts: they must stay stable and read live values through refs.
  const viewabilityPairs = useRef<ViewabilityPairs | null>(null);
  if (!viewabilityPairs.current) {
    const markRead: ViewableCallback = ({ viewableItems }) => {
      const current = surahRef.current;
      for (const item of viewableItems) {
        if (item.index == null) continue;
        const ayah = item.index + 1;
        const key = `${current}:${ayah}`;
        if (recordedAyahs.current.has(key)) continue;
        recordedAyahs.current.add(key);
        useStore.getState().recordAyahRead(current, ayah);
      }
    };
    viewabilityPairs.current = [
      {
        viewabilityConfig: { itemVisiblePercentThreshold: 50 },
        onViewableItemsChanged: ({ viewableItems }) => {
          const last = viewableItems[viewableItems.length - 1]?.index;
          if (last != null) setSeen(last + 1);
          const index = viewableItems[0]?.index;
          if (index != null && scrolledByReader.current) {
            useStore.getState().update({
              position: { surah: surahRef.current, ayah: index + 1 },
            });
            useStore.getState().recordHistory({ surah: surahRef.current, ayah: index + 1, mode: 'study' });
          }
        },
      },
      // An ayah counts as read only once it has stayed on screen long enough to be read, so scrolling past does not.
      {
        viewabilityConfig: {
          itemVisiblePercentThreshold: 60,
          minimumViewTime: READ_DWELL_MS,
        },
        onViewableItemsChanged: markRead,
      },
      // A long ayah taller than the screen is never 60% visible: count it once it fills most of the view.
      {
        viewabilityConfig: {
          viewAreaCoveragePercentThreshold: 45,
          minimumViewTime: READ_DWELL_MS,
        },
        onViewableItemsChanged: markRead,
      },
    ];
  }

  // Keep the ayah being recited in view.
  const reciting = recitation.ayah;
  useEffect(() => {
    if (reciting !== null && recitation.playing) {
      list.current?.scrollToIndex({
        index: reciting - 1,
        viewPosition: 0.2,
        animated: true,
      });
    }
  }, [reciting, recitation.playing]);

  // Opening a surah is a visit, even before any scrolling.
  useEffect(() => {
    useStore.getState().recordHistory({ surah, ayah: target, mode: 'study' });
  }, [surah, target]);

  const listen = (ayah: number) => (reciter ? void recitation.play(ayah) : setPicker('reciter'));

  const back = () => (router.canGoBack() ? router.back() : router.replace('/quran'));

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;
  const verses = quran.data.verses[surah - 1];
  const info = quran.data.surahs[surah - 1];
  if (!verses || !info) return <Message title={t('unavailable')} />;

  const translated = translation.verses?.[surah - 1];
  // Interface fonts have no Indic, Arabic or Chinese glyphs: leave those to the system font.
  const latin = translation.entry && LATIN_LANGUAGES.includes(translation.entry.language);
  const showMeaning = reader.showTranslation;
  const arabicSize = reader.arabicSize * (layout.tablet ? 1.1 : 1);
  const scriptVerses = script.verses[surah];
  const indopak = Boolean(scriptVerses);
  const textOf = (ayah: number) => scriptVerses?.[ayah - 1] ?? verses[ayah - 1]!;
  const wordsOf = (ayah: number) => words.data?.ayahs[ayah - 1]?.words;
  const sidePad = Math.max(spacing.md, (layout.width - layout.contentWidth) / 2);
  const select = (ayah: number) =>
    setSelected({
      surah,
      ayah,
      surahName: info.nameSimple,
      arabic: verses[ayah - 1]!,
      meaning: showMeaning ? translated?.[ayah - 1]?.text : undefined,
    });

  const surahBookmarks = bookmarks.filter((b) => b.surah === surah).length;
  const progress = Math.min(1, Math.max(0, seen / verses.length));
  const heroPlaying = recitation.active && recitation.playing;
  const titleOpacity = scrollY.interpolate({
    inputRange: [140, 220],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const tint = `${p.accent}14`;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      {/* Top bar: the surah's name fades in once the banner has scrolled away. */}
      <View style={[styles.topBar, { paddingTop: insets.top + 6, backgroundColor: p.background }]}>
        <IconButton icon="chevron-back" label={t('back')} onPress={back} />
        <Animated.View style={{ flex: 1, alignItems: 'center', opacity: titleOpacity }}>
          <T variant="label" numberOfLines={1}>
            {info.nameSimple}
          </T>
          <T variant="caption" secondary numberOfLines={1} style={{ fontSize: 12 }}>
            {info.nameTranslated}
          </T>
        </Animated.View>
        <IconButton
          icon="book-outline"
          label={t('openInMushaf')}
          onPress={() => {
            useStore.getState().setReader({ mode: 'mushaf' });
            openReader(useStore.getState().position?.surah === surah ? useStore.getState().position! : { surah, ayah: target }, quran.data.pages, 'mushaf', true);
          }}
        />
        <IconButton
          icon="information-circle-outline"
          label={t('surahInfo')}
          onPress={() => router.push({ pathname: '/surah-info', params: { surah } })}
        />
        <IconButton icon="text" label={t('readerSettings')} onPress={() => setSettings(true)} />
        <View
          accessibilityLabel={`${surahBookmarks}`}
          style={[styles.bookmarkCount, { backgroundColor: p.surface, borderColor: p.border }]}
        >
          <Ionicons name={surahBookmarks ? 'bookmark' : 'bookmark-outline'} size={18} color={surahBookmarks ? p.accent : p.text} />
          {surahBookmarks ? (
            <View style={[styles.countBadge, { backgroundColor: p.accent, borderColor: p.background }]}>
              <T style={styles.countText} color="#1A1307">
                {surahBookmarks}
              </T>
            </View>
          ) : null}
        </View>
        {/* Reading progress through the surah. */}
        <View style={[styles.progressTrack, { backgroundColor: p.border }]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${progress * 100}%`,
                backgroundImage: goldBackground,
                backgroundColor: p.accent,
              },
            ]}
          />
        </View>
      </View>

      <Animated.FlatList
        ref={list}
        data={verses}
        extraData={[bookmarks, translated, openNotes, reciting, p, reflections, reader, words.data, scriptVerses]}
        keyExtractor={(_, index) => `${surah}:${index + 1}`}
        contentContainerStyle={{
          paddingHorizontal: sidePad,
          paddingTop: spacing.sm,
          paddingBottom: (recitation.active ? 0 : insets.bottom) + spacing.xl,
        }}
        showsVerticalScrollIndicator={false}
        viewabilityConfigCallbackPairs={viewabilityPairs.current}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          scrolledByReader.current = true;
        }}
        onContentSizeChange={() => {
          if (restored.current || target === 1 || !isValidAyah(surah, target)) return;
          restored.current = true;
          list.current?.scrollToIndex({ index: target - 1, animated: false });
        }}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          // Rows vary in height: jump close, let them render, then land exactly.
          list.current?.scrollToOffset({
            offset: index * averageItemLength,
            animated: false,
          });
          setTimeout(() => list.current?.scrollToIndex({ index, animated: false }), 100);
        }}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.md, gap: spacing.md }}>
            <View
              style={[
                styles.banner,
                {
                  backgroundImage: heroBackground(p),
                  boxShadow: '0px 16px 36px rgba(10, 49, 39, 0.28)',
                },
              ]}
            >
              <Pattern />
              <View style={styles.bannerTop}>
                <StarBadge label={info.number} size={40} color={p.accentSoft} textColor={p.onHero} />
                <View style={[styles.heroChip, { borderColor: 'rgba(229, 208, 172, 0.22)' }]}>
                  <Ionicons name={info.revelationPlace === 'Meccan' ? 'sunny-outline' : 'moon-outline'} size={12} color={p.accentSoft} />
                  <T style={styles.heroChipText} color={p.onHeroSecondary}>
                    {info.revelationPlace === 'Meccan' ? t('meccan') : t('medinan')}
                  </T>
                  <View style={[styles.dot, { backgroundColor: p.accentSoft }]} />
                  <T style={styles.heroChipText} color={p.onHeroSecondary}>
                    {info.ayahCount} {t('ayahs')}
                  </T>
                </View>
              </View>
              <T
                style={{
                  fontFamily: QURAN_FONT.family,
                  fontSize: 52,
                  lineHeight: 96,
                  color: p.accentSoft,
                  textAlign: 'center',
                }}
              >
                {info.nameArabic}
              </T>
              <View style={{ alignItems: 'center', gap: 2, marginTop: -spacing.sm }}>
                <T variant="display" color={p.onHero} style={{ textAlign: 'center' }}>
                  {info.nameSimple}
                </T>
                <T
                  style={{
                    fontFamily: fonts.displayItalic,
                    fontSize: 19,
                    lineHeight: 24,
                    textAlign: 'center',
                  }}
                  color={p.onHeroSecondary}
                >
                  {info.nameTranslated}
                </T>
              </View>
              <Ornament color={p.accentSoft} width={110} />
              <View style={styles.heroActions}>
                <Pressable
                  onPress={() => (recitation.active ? recitation.toggle() : listen(1))}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.listen,
                    {
                      backgroundImage: goldBackground,
                      backgroundColor: '#C69C58',
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.listenIcon}>
                    <Ionicons
                      name={heroPlaying ? 'pause' : 'play'}
                      size={16}
                      color="#1A1307"
                      style={heroPlaying ? undefined : { marginLeft: 2 }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="label" color="#1A1307">
                      {t(heroPlaying ? 'pause' : 'listen')}
                    </T>
                    {reciter ? (
                      <T
                        numberOfLines={1}
                        style={{
                          fontFamily: fonts.medium,
                          fontSize: 12,
                          lineHeight: 16,
                        }}
                        color="rgba(26, 19, 7, 0.72)"
                      >
                        {reciter.name}
                      </T>
                    ) : null}
                  </View>
                </Pressable>
              </View>
            </View>

            <ReaderChoices onOpen={setPicker} />

            {script.failed ? (
              <T variant="caption" secondary style={{ textAlign: 'center' }}>
                {t('scriptFallback')}
              </T>
            ) : null}
            {(reader.showWords || reader.showTransliteration) && words.isError ? (
              <T variant="caption" secondary style={{ textAlign: 'center' }}>
                {t('wordsOffline')}
              </T>
            ) : null}

            {translation.failed ? (
              <Pressable
                onPress={() => router.push('/translations')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.notice, { backgroundColor: p.surface, borderColor: p.border }, pressed && styles.pressed]}
              >
                <View style={[styles.noticeIcon, { backgroundColor: tint }]}>
                  <Ionicons name="alert-circle-outline" size={18} color={p.accent} />
                </View>
                <T variant="caption" style={{ flex: 1, fontFamily: fonts.semibold }}>
                  {t('translationFailed')}
                </T>
                <Ionicons name="chevron-forward" size={16} color={p.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View>
            {translated && translation.entry ? (
              <Pressable
                onPress={() => Linking.openURL(QURANENC.url)}
                accessibilityRole="link"
                style={{ alignItems: 'center', gap: 4, paddingTop: spacing.lg }}
              >
                <T variant="caption" secondary style={{ textAlign: 'center' }}>
                  {translation.entry.title} · {t('version')} {translation.entry.version} · {QURANENC.name}
                </T>
                <T variant="caption" color={p.accent}>
                  {t('reportIssue')}
                </T>
              </Pressable>
            ) : null}
            <Attribution />
          </View>
        }
        renderItem={({ item, index }) => {
          const ayah = index + 1;
          const saved = bookmarks.some((b) => b.surah === surah && b.ayah === ayah);
          const live = reciting === ayah;
          const toggle = () => toggleBookmark({ surah, ayah });
          const reflection = reflections.find((r) => r.surah === surah && r.ayah === ayah);
          const meaning = showMeaning ? translated?.[index] : undefined;
          const ayahWords = wordsOf(ayah);
          // The mushaf prints the basmalah on its own line; so does study mode, from the same stored string.
          const split = indopak ? { basmalah: null, rest: textOf(ayah) } : splitBasmalah(surah, ayah, item);
          const basmalah = split.basmalah ?? (indopak && ayah === 1 && surah !== 1 && surah !== 9 ? (script.verses[1]?.[0] ?? null) : null);
          const align =
            translation.entry?.direction === 'rtl'
              ? ({ writingDirection: 'rtl', textAlign: 'right' } as const)
              : ({ writingDirection: 'ltr', textAlign: 'left' } as const);
          const font = latin ? null : { fontFamily: undefined };
          return (
            <Pressable
              onPress={() => select(ayah)}
              onLongPress={toggle}
              accessibilityState={{ selected: saved }}
              style={[
                styles.ayah,
                {
                  backgroundColor: p.surface,
                  borderColor: live ? p.accent : saved ? `${p.accent}66` : p.border,
                  boxShadow: live ? `0px 10px 28px ${p.accent}33` : softShadow(p),
                },
              ]}
            >
              <View style={styles.ayahMeta}>
                <StarBadge label={ayah} size={36} filled={saved} />
                <View style={{ flex: 1 }} />
                <View style={[styles.actions, { backgroundColor: p.surfaceMuted }]}>
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/tafsir',
                        params: { surah, ayah },
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${t('tafsir')} ${surah}:${ayah}`}
                    hitSlop={4}
                    style={({ pressed }) => [styles.action, pressed && { backgroundColor: p.surface }]}
                  >
                    <Ionicons name="book-outline" size={17} color={p.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => listen(ayah)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('playAyah')} ${surah}:${ayah}`}
                    hitSlop={4}
                    style={({ pressed }) => [
                      styles.action,
                      live && { backgroundColor: p.accent },
                      pressed && !live && { backgroundColor: p.surface },
                    ]}
                  >
                    <Ionicons name={live ? 'volume-high' : 'play-outline'} size={17} color={live ? '#1A1307' : p.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={toggle}
                    accessibilityRole="button"
                    accessibilityLabel={t(saved ? 'bookmarkRemove' : 'bookmarkAdd')}
                    hitSlop={4}
                    style={({ pressed }) => [styles.action, pressed && { backgroundColor: p.surface }]}
                  >
                    <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={17} color={saved ? p.accent : p.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/journey/reflection',
                        params: reflection ? { id: reflection.id } : { surah, ayah },
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${t(reflection ? 'reflectionEdit' : 'reflectionWriteHere')} ${surah}:${ayah}`}
                    hitSlop={4}
                    style={({ pressed }) => [styles.action, pressed && { backgroundColor: p.surface }]}
                  >
                    <Ionicons name={reflection ? 'create' : 'create-outline'} size={17} color={reflection ? p.accent : p.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => select(ayah)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('moreActions')} ${surah}:${ayah}`}
                    hitSlop={4}
                    style={({ pressed }) => [styles.action, pressed && { backgroundColor: p.surface }]}
                  >
                    <Ionicons name="ellipsis-horizontal" size={17} color={p.textSecondary} />
                  </Pressable>
                </View>
              </View>
              {/* Rendered exactly as stored in the verified file. */}
              {basmalah ? (
                <T style={[styles.basmalah, { fontSize: arabicSize * 0.85, lineHeight: arabicSize * 2, color: p.accent }]}>{basmalah}</T>
              ) : null}
              <T variant="arabic" selectable style={[styles.arabic, { fontSize: arabicSize, lineHeight: arabicSize * 2.25 }]}>
                {split.rest}
                <T style={{ color: p.accent, fontFamily: QURAN_FONT.family, fontSize: arabicSize, lineHeight: arabicSize * 2.25 }}>
                  {' \u06DD'}
                  {arabicNumber(ayah)}
                </T>
              </T>
              {reader.showWords && ayahWords?.length ? (
                <WordByWord words={ayahWords} size={arabicSize} transliteration={reader.showTransliteration} />
              ) : reader.showTransliteration && ayahWords?.length ? (
                <T variant="caption" color={p.accent} style={{ fontFamily: fonts.semibold, fontSize: reader.translationSize - 1, lineHeight: (reader.translationSize - 1) * 1.55 }}>
                  {ayahWords.map((w) => w.transliteration).filter(Boolean).join(' ')}
                </T>
              ) : null}
              {meaning ? (
                <View style={styles.meaning}>
                  <MeaningWithNotes
                    text={meaning.text}
                    footnotes={meaning.footnotes ?? ''}
                    size={reader.translationSize}
                    textStyle={font ? [align, font] : [align]}
                    open={openNotes === ayah}
                    onToggle={(open) => setOpenNotes(open ? ayah : null)}
                  />
                </View>
              ) : null}
              <InlineExplanation surah={surah} ayah={ayah} />
            </Pressable>
          );
        }}
      />
      <PlayerBar recitation={recitation} surah={surah} ayahCount={verses.length} />
      <PickerSheet picker={picker} onClose={() => setPicker(null)} />
      <ReaderSettingsSheet visible={settings} onClose={() => setSettings(false)} />
      <AyahActionSheet
        target={selected}
        onClose={() => setSelected(null)}
        onPlay={(ref) => listen(ref.ayah)}
        onRepeat={(ref) => (reciter ? recitation.setLoop({ from: ref.ayah, to: ref.ayah, times: 0 }) : setPicker('reciter'))}
        onShare={(a) => shareAyah(a)}
        otherMode={{ label: t('openInMushaf'), icon: 'book-outline', onPress: (ref) => openReader(ref, quran.data.pages, 'mushaf') }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: 10,
    zIndex: 1,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
  },
  progressFill: {
    height: '100%',
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  bookmarkCount: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontFamily: fonts.extrabold, fontSize: 10, lineHeight: 12 },
  banner: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    paddingTop: spacing.md,
    paddingBottom: spacing.md + 4,
    paddingHorizontal: spacing.md + 4,
    gap: spacing.sm,
  },
  bannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    backgroundColor: 'rgba(249, 244, 236, 0.08)',
  },
  heroChipText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  dot: { width: 3, height: 3, borderRadius: 2, opacity: 0.7 },
  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  listen: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 52,
    paddingLeft: 6,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    boxShadow: '0px 8px 20px rgba(0, 0, 0, 0.22)',
  },
  listenIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
  },
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  noticeIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ayah: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    marginBottom: 12,
  },
  ayahMeta: { flexDirection: 'row', alignItems: 'center' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 3,
    borderRadius: radius.pill,
  },
  action: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  basmalah: { fontFamily: QURAN_FONT.family, textAlign: 'center', marginTop: 4 },
  arabic: {
    fontFamily: QURAN_FONT.family,
    fontSize: 32,
    lineHeight: 72,
    writingDirection: 'rtl',
    textAlign: 'right',
    marginTop: 6,
  },
  meaning: { gap: 10, paddingHorizontal: 2, paddingTop: 2, paddingBottom: 6 },
});
