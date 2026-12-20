/**
 * Mushaf mode: the Quran page by page in the Madani 604-page order, read right to left.
 * The page breaks come from Tanzil's metadata. Lines are justified by the platform, so line breaks do not
 * match a printed mushaf exactly; every word on a page is the page's own.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { track } from '../../src/analytics/service';
import { fonts, radius, spacing } from '@noor/design-system';
import {
  MUSHAF_PAGE_COUNT,
  QURAN_FONT,
  containing,
  hizbOf,
  pageAyahs,
  pageOf,
  type AyahRef,
} from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View, type FlatListProps } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

type ViewableChange = NonNullable<FlatListProps<number>['onViewableItemsChanged']>;
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerBar } from '../../src/player-bar';
import { PickerSheet, type Picker } from '../../src/reader-pickers';
import { useQuran } from '../../src/quran';
import { openReader, shareAyah, useLayout } from '../../src/reader';
import { AyahActionSheet, INK, ReaderSettingsSheet, ReaderThemeProvider, Segmented, Sheet, type AyahTarget } from '../../src/reader-ui';
import { MushafPage, bookTones } from '../../src/mushaf-page';
import { useRecitation } from '../../src/recitation';
import { useStore, useT } from '../../src/store';
import { MushafWaveLine, STATUS_HEIGHT, useMushafWave } from '../../src/wave/reader';
import { useTranslation } from '../../src/translations';
import { IconButton, Loading, T, TextError, usePalette } from '../../src/ui';

type QuranData = NonNullable<ReturnType<typeof useQuran>['data']>;

/** Camera distance for the page turn, in page widths. Nearer than this and the lifted page balloons toward the reader. */
const PERSPECTIVE = 5;

/** Seconds a page must stay open before its ayahs count as read. */
const PAGE_DWELL_MS = 6000;

export default function MushafScreen() {
  useEffect(() => track('reader_opened', { mode: 'mushaf' }), []);
  return (
    <ReaderThemeProvider>
      <Mushaf />
    </ReaderThemeProvider>
  );
}

function parseRef(value: string | undefined): AyahRef | null {
  const match = /^(\d{1,3}):(\d{1,3})$/.exec(value ?? '');
  return match ? { surah: Number(match[1]), ayah: Number(match[2]) } : null;
}

function Mushaf() {
  const params = useLocalSearchParams<{ page: string; ayah?: string }>();
  const quran = useQuran();
  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;
  const start = Math.min(MUSHAF_PAGE_COUNT, Math.max(1, Number(params.page) || 1));
  return <MushafReader data={quran.data} initialPage={start} focus={parseRef(params.ayah)} />;
}

function MushafReader({ data, initialPage, focus }: { data: QuranData; initialPage: number; focus: AyahRef | null }) {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const layout = useLayout();
  const { spread } = layout;
  const reader = useStore((s) => s.reader);
  const bookmarks = useStore((s) => s.bookmarks);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const reciter = useStore((s) => s.reciter);
  const translation = useTranslation();

  const [page, setPage] = useState(initialPage);
  // Short landscape screens give the page the whole height; a tap brings the bars back.
  const compact = layout.height < 500;
  const [chrome, setChrome] = useState(!compact);
  useEffect(() => setChrome(!compact), [compact]);
  const [selected, setSelected] = useState<AyahTarget | null>(null);
  const [highlight, setHighlight] = useState<AyahRef | null>(focus);
  const [settings, setSettings] = useState(false);
  const [playerHeight, setPlayerHeight] = useState(0);
  const [navigator, setNavigator] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);

  // Recitation follows whichever surah is being listened to, which may differ from the page's first surah.
  const firstOnPage = useMemo(() => pageAyahs(data.pages, page)[0]!, [data.pages, page]);
  const [audioSurah, setAudioSurah] = useState(firstOnPage.surah);
  const recitation = useRecitation(audioSurah);
  const pendingPlay = useRef<number | null>(null);
  useEffect(() => {
    if (pendingPlay.current !== null) {
      const ayah = pendingPlay.current;
      pendingPlay.current = null;
      void recitation.play(ayah);
    }
  }, [audioSurah, recitation]);

  const listen = useCallback(
    (ref: AyahRef) => {
      if (!reciter) return setPicker('reciter');
      if (ref.surah === audioSurah) return void recitation.play(ref.ayah);
      pendingPlay.current = ref.ayah;
      setAudioSurah(ref.surah);
    },
    [reciter, audioSurah, recitation],
  );

  const playingRef = recitation.ayah !== null && recitation.active ? { surah: audioSurah, ayah: recitation.ayah } : null;

  // Pages, or two-page spreads on wide screens. The list runs left to right with the last page first,
  // so page 1 sits at the far right and reading forward swipes to the right, like an Arabic book.
  // `item` is the page (or spread) index; `slot` is its position in the list.
  const itemCount = spread ? Math.ceil(MUSHAF_PAGE_COUNT / 2) : MUSHAF_PAGE_COUNT;
  const indexOf = useCallback((n: number) => (spread ? Math.floor((n - 1) / 2) : n - 1), [spread]);
  const slotOf = useCallback((item: number) => itemCount - 1 - item, [itemCount]);
  const list = useRef<FlatList<number>>(null);
  const items = useMemo(() => Array.from({ length: itemCount }, (_, i) => itemCount - 1 - i), [itemCount]);
  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });
  const goTo = useCallback(
    (n: number, animated = true) => {
      const target = Math.min(MUSHAF_PAGE_COUNT, Math.max(1, n));
      list.current?.scrollToIndex({ index: slotOf(indexOf(target)), animated });
      setPage(target);
    },
    [indexOf, slotOf],
  );

  // The recited ayah turns the page when it moves on.
  useEffect(() => {
    if (!playingRef || !recitation.playing) return;
    const target = pageOf(data.pages, playingRef.surah, playingRef.ayah);
    if (indexOf(target) !== indexOf(page)) goTo(target);
    // Only the recited ayah drives this effect; page and goTo are read fresh.
  }, [playingRef?.surah, playingRef?.ayah, recitation.playing]);

  // Place, history and reading progress.
  useEffect(() => {
    const first = pageAyahs(data.pages, page)[0]!;
    const state = useStore.getState();
    state.update({ lastPage: page, position: first });
    state.recordHistory({ surah: first.surah, ayah: first.ayah, mode: 'mushaf', page });
    const timer = setTimeout(() => {
      const pages = spread ? [page % 2 ? page : page - 1, page % 2 ? page + 1 : page] : [page];
      for (const n of pages) for (const ref of pageAyahs(data.pages, n)) useStore.getState().recordAyahRead(ref.surah, ref.ayah);
    }, PAGE_DWELL_MS);
    return () => clearTimeout(timer);
  }, [page, data.pages, spread]);

  const onViewable = useRef<ViewableChange>(({ viewableItems }) => {
    const index = viewableItems[0]?.item as number | undefined;
    if (index == null) return;
    setPage((current) => {
      const n = spreadRef.current ? index * 2 + 1 : index + 1;
      // In a spread keep the page the reader was on if it is still visible.
      if (spreadRef.current && (current === n || current === n + 1)) return current;
      return n;
    });
  }).current;
  const spreadRef = useRef(spread);
  spreadRef.current = spread;

  const onAyah = useCallback(
    (ref: AyahRef) => {
      const arabic = data.verses[ref.surah - 1]![ref.ayah - 1]!;
      setHighlight(ref);
      setSelected({
        ...ref,
        surahName: data.surahs[ref.surah - 1]!.nameSimple,
        arabic,
        meaning: translation.verses?.[ref.surah - 1]?.[ref.ayah - 1]?.text,
      });
    },
    [data, translation.verses],
  );

  const ayahsOnPage = pageAyahs(data.pages, page);
  const surahsOnPage = [...new Set(ayahsOnPage.map((a) => a.surah))];
  const info = data.surahs[surahsOnPage[0]! - 1]!;
  const juz = containing(data.juzs, firstOnPage.surah, firstOnPage.ayah);
  const { hizb } = hizbOf(data.quarters, firstOnPage.surah, firstOnPage.ayah);
  const pageSaved = ayahsOnPage.some((a) => bookmarks.some((b) => b.surah === a.surah && b.ayah === a.ayah));

  const pageWidth = layout.width;
  const book = bookTones(p);
  const waveLine = useMushafWave(surahsOnPage);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/quran'));

  return (
    <View style={{ flex: 1, backgroundColor: book.desk }}>
      <Animated.FlatList
        key={`${pageWidth}-${spread}`}
        ref={list}
        data={items}
        horizontal
        pagingEnabled
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={1}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={slotOf(indexOf(page))}
        getItemLayout={(_, index) => ({ length: pageWidth, offset: pageWidth * index, index })}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        keyExtractor={(i) => String(i)}
        extraData={[chrome, waveLine, playerHeight, recitation.active, highlight, playingRef?.ayah, bookmarks, reader]}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        renderItem={({ item }) => (
          <PageTurn
            scrollX={scrollX}
            slot={slotOf(item)}
            width={pageWidth}
            shade={book.shade}
            style={{
              width: pageWidth,
              flexDirection: 'row-reverse',
              paddingTop: chrome ? insets.top + 60 + (waveLine ? STATUS_HEIGHT : 0) : Math.max(insets.top, 8),
              paddingBottom: recitation.active ? playerHeight || insets.bottom + 130 : insets.bottom + (chrome ? 64 : 0),
              paddingLeft: insets.left,
              paddingRight: insets.right,
            }}
          >
            {(spread ? [item * 2 + 1, item * 2 + 2] : [item + 1])
              .filter((n) => n <= MUSHAF_PAGE_COUNT)
              .map((n) => (
                <MushafPage
                  key={n}
                  data={data}
                  page={n}
                  size={reader.mushafSize * (layout.tablet && !spread ? 1.15 : 1)}
                  highlight={highlight}
                  playing={playingRef}
                  bookmarks={bookmarks}
                  onAyah={onAyah}
                  onToggleChrome={() => setChrome((c) => !c)}
                  spread={spread}
                />
              ))}
          </PageTurn>
        )}
      />

      {/* Top bar */}
      {chrome ? (
        <View style={[styles.topBar, { paddingTop: insets.top + 6, backgroundColor: `${book.desk}F2`, borderBottomColor: p.border }]}>
          <IconButton icon="arrow-back" label={t('back')} onPress={back} />
          <Pressable onPress={() => setNavigator(true)} accessibilityRole="button" accessibilityLabel={t('goTo')} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <T variant="label" numberOfLines={1} adjustsFontSizeToFit color={book.dark || p.background === book.desk ? p.accent : p.text} style={{ fontFamily: 'CormorantGaramond_700Bold', fontSize: 25, lineHeight: 29, flexShrink: 1 }}>
                {info.nameSimple}
                {surahsOnPage.length > 1 ? ` · ${data.surahs[surahsOnPage.at(-1)! - 1]!.nameSimple}` : ''}
              </T>
              <Ionicons name="chevron-down" size={14} color={p.textSecondary} />
            </View>
            <T variant="caption" secondary style={{ fontSize: 12 }}>
              {t('juz')} {juz} · {t('hizb')} {hizb}
            </T>
          </Pressable>
          <IconButton
            icon={pageSaved ? 'bookmark' : 'bookmark-outline'}
            label={t(pageSaved ? 'bookmarkRemove' : 'bookmarkPage')}
            onPress={() => {
              const saved = ayahsOnPage.filter((a) => bookmarks.some((b) => b.surah === a.surah && b.ayah === a.ayah));
              if (saved.length) saved.forEach((a) => toggleBookmark(a));
              else toggleBookmark(firstOnPage);
            }}
          />
          <IconButton icon="options-outline" label={t('readerSettings')} onPress={() => setSettings(true)} />
        </View>
      ) : null}

      {chrome && waveLine ? (
        <View style={{ position: 'absolute', top: insets.top + 60, left: insets.left, right: insets.right, backgroundColor: book.desk }}>
          <MushafWaveLine show={waveLine} />
        </View>
      ) : null}

      {/* Bottom bar */}
      {recitation.active ? (
        <View style={styles.bottom} onLayout={(e) => setPlayerHeight(e.nativeEvent.layout.height)}>
          <PlayerBar recitation={recitation} surah={audioSurah} ayahCount={data.surahs[audioSurah - 1]!.ayahCount} />
        </View>
      ) : chrome ? (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 8, backgroundColor: book.desk }]}>
          <View style={[styles.track, { backgroundColor: p.border }]}>
            <View style={[styles.trackFill, { width: `${(page / MUSHAF_PAGE_COUNT) * 100}%`, backgroundColor: p.accent }]} />
          </View>
          <View style={styles.pageRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('openInStudy')}
              style={[styles.pill, { borderColor: p.accent }]}
              onPress={() => {
                useStore.getState().setReader({ mode: 'study' });
                const selectedHere = highlight && pageOf(data.pages, highlight.surah, highlight.ayah) === page;
                openReader(selectedHere ? highlight : firstOnPage, data.pages, 'study', true);
              }}
            >
              <Ionicons name="list-outline" size={18} color={p.text} />
              <T variant="caption" numberOfLines={1} adjustsFontSizeToFit style={styles.buttonLabel}>{t('modeStudy')}</T>
            </Pressable>
            <Pressable accessibilityLabel={t('nextPage')} accessibilityRole="button" style={styles.arrow}
              onPress={() => goTo(page + (spread ? 2 : 1))} disabled={indexOf(page) === indexOf(MUSHAF_PAGE_COUNT)}>
              <Ionicons name="chevron-back" size={21} color={p.text} />
            </Pressable>
            <Pressable style={styles.pageNumber} accessibilityRole="button" accessibilityLabel={t('goTo')} onPress={() => setNavigator(true)}>
              <T variant="caption" numberOfLines={1} adjustsFontSizeToFit>
                <T variant="label">{page}</T>  /  {MUSHAF_PAGE_COUNT}
              </T>
            </Pressable>
            <Pressable accessibilityLabel={t('previousPage')} accessibilityRole="button" style={styles.arrow}
              onPress={() => goTo(page - (spread ? 2 : 1))} disabled={indexOf(page) === 0}>
              <Ionicons name="chevron-forward" size={21} color={p.text} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('listen')} onPress={() => listen(firstOnPage)}
              style={({ pressed }) => [styles.pill, { backgroundColor: p.accent, borderColor: p.accent }, pressed && { opacity: 0.8 }]}>
              <Ionicons name="play" size={16} color={INK} />
              <T variant="caption" color={INK} numberOfLines={1} adjustsFontSizeToFit style={styles.buttonLabel}>{t('listen')}</T>
            </Pressable>
          </View>
        </View>
      ) : null}

      <AyahActionSheet
        target={selected}
        onClose={() => setSelected(null)}
        onPlay={listen}
        onRepeat={(ref) => {
          if (!reciter) return setPicker('reciter');
          if (ref.surah !== audioSurah) {
            pendingPlay.current = ref.ayah;
            setAudioSurah(ref.surah);
          } else recitation.setLoop({ from: ref.ayah, to: ref.ayah, times: 0 });
        }}
        onShare={(a) => shareAyah(a)}
        otherMode={{
          label: t('openInStudy'),
          icon: 'list-outline',
          onPress: (ref) => openReader(ref, data.pages, 'study'),
        }}
      />
      <ReaderSettingsSheet visible={settings} onClose={() => setSettings(false)} />
      <MushafNavigator
        visible={navigator}
        onClose={() => setNavigator(false)}
        data={data}
        page={page}
        onGo={(n) => {
          setNavigator(false);
          goTo(n, false);
        }}
      />
      <PickerSheet picker={picker} onClose={() => setPicker(null)} />
    </View>
  );
}

/**
 * One page of the list, turned like a leaf of a book as the list scrolls.
 * Every page near the screen is held in place over the others; the page being left lifts from its outer
 * (left) edge and swings over the spine on the right, and the page beneath sits in its shadow until it
 * is uncovered. Runs on the UI thread from the scroll offset, so it follows the finger and native paging.
 */
function PageTurn({
  scrollX,
  slot,
  width,
  shade,
  style,
  children,
}: {
  scrollX: SharedValue<number>;
  slot: number;
  width: number;
  shade: string;
  style: object;
  children: ReactNode;
}) {
  // progress: 0 at rest, toward -1 while this page turns away, toward 1 while it is being uncovered.
  const leaf = useAnimatedStyle(() => {
    const progress = scrollX.value / width - slot;
    const near = progress > -0.999 && progress < 0.999;
    const turning = Math.min(0, progress);
    // Angles chosen so that, seen through PERSPECTIVE, the page's outer edge stays under the finger.
    const angle = interpolate(turning, [-1, -0.89, -0.68, -0.4, -0.12, -0.04, 0], [91, 85, 75, 60, 40, 30, 0], Extrapolation.CLAMP);
    return {
      // Hold the page still while it is near; let it scroll away once it is fully turned or fully covered.
      opacity: progress <= -1 ? 0 : 1,
      transform: [{ translateX: near ? progress * width : 0 }, { perspective: width * PERSPECTIVE }, { rotateY: `${angle}deg` }],
    };
  });
  // Light falls off the lifted page as it turns away from the reader.
  const lifted = useAnimatedStyle(() => {
    const progress = scrollX.value / width - slot;
    return { opacity: interpolate(progress, [-1, -0.15, 0], [0.9, 0.25, 0], Extrapolation.CLAMP) };
  });
  // The page beneath sits in the turning page's shadow, darkest just as the turn begins.
  const covered = useAnimatedStyle(() => {
    const progress = scrollX.value / width - slot;
    return { opacity: interpolate(progress, [0, 0.12, 1], [0, 1, 1], Extrapolation.CLAMP) * Math.min(1, Math.max(0, progress)) };
  });
  const padding = style as { paddingTop: number; paddingBottom: number; paddingLeft: number; paddingRight: number };
  const sheet = { top: padding.paddingTop, bottom: padding.paddingBottom, left: padding.paddingLeft + 6, right: padding.paddingRight + 6 };
  return (
    <Animated.View style={[style, { transformOrigin: 'right center', backfaceVisibility: 'hidden' }, leaf]}>
      {children}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.turnShade,
          sheet,
          { backgroundImage: `linear-gradient(90deg, ${shade} 0%, rgba(0,0,0,0.04) 55%, rgba(255,255,255,0.10) 100%)` },
          lifted,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.turnShade,
          sheet,
          { backgroundImage: `linear-gradient(90deg, rgba(0,0,0,0.04) 0%, ${shade} 70%, ${shade} 100%)` },
          covered,
        ]}
      />
    </Animated.View>
  );
}

/** Jump to a page, a surah or a juz. */
function MushafNavigator({
  visible,
  onClose,
  data,
  page,
  onGo,
}: {
  visible: boolean;
  onClose: () => void;
  data: QuranData;
  page: number;
  onGo: (page: number) => void;
}) {
  const t = useT();
  const p = usePalette();
  const [tab, setTab] = useState<'surah' | 'juz' | 'page'>('surah');
  const [typed, setTyped] = useState('');
  const number = Number(typed);
  const valid = Number.isInteger(number) && number >= 1 && number <= MUSHAF_PAGE_COUNT;
  const firstRef = pageAyahs(data.pages, page)[0]!;
  const currentSurah = firstRef.surah;
  return (
    <Sheet visible={visible} onClose={onClose} title={t('goTo')} subtitle={`${t('page')} ${page} ${t('of')} ${MUSHAF_PAGE_COUNT}`}>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { key: 'surah', label: t('surahs') },
          { key: 'juz', label: t('juz') },
          { key: 'page', label: t('page') },
        ]}
      />
      {tab === 'page' ? (
        <View style={{ gap: 10 }}>
          <View style={[styles.input, { backgroundColor: p.surface, borderColor: valid || !typed ? p.border : '#B3261E' }]}>
            <Ionicons name="document-text-outline" size={18} color={p.textSecondary} />
            <TextInput
              value={typed}
              onChangeText={(v) => setTyped(v.replace(/\D/g, '').slice(0, 3))}
              placeholder={`1 – ${MUSHAF_PAGE_COUNT}`}
              placeholderTextColor={p.textSecondary}
              keyboardType="number-pad"
              returnKeyType="go"
              onSubmitEditing={() => valid && onGo(number)}
              accessibilityLabel={t('page')}
              style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 17, color: p.text }}
            />
            <Pressable
              onPress={() => valid && onGo(number)}
              disabled={!valid}
              accessibilityRole="button"
              style={[styles.go, { backgroundColor: valid ? p.accent : p.surfaceMuted }]}
            >
              <T variant="label" color={valid ? INK : p.textSecondary} style={{ fontSize: 14 }}>
                {t('go')}
              </T>
            </Pressable>
          </View>
          <View style={styles.quickPages}>
            {[1, 2, 50, 100, 151, 201, 250, 302, 350, 402, 450, 502, 550, 582, 604].map((n) => (
              <Pressable
                key={n}
                onPress={() => onGo(n)}
                accessibilityRole="button"
                style={[styles.quick, { backgroundColor: n === page ? p.accent : p.surface, borderColor: n === page ? p.accent : p.border }]}
              >
                <T variant="caption" style={{ fontFamily: fonts.bold }} color={n === page ? INK : p.text}>
                  {n}
                </T>
              </Pressable>
            ))}
          </View>
        </View>
      ) : tab === 'surah' ? (
        <View style={{ gap: 6 }}>
          {data.surahs.map((s) => {
            const on = s.number === currentSurah;
            return (
              <Pressable
                key={s.number}
                onPress={() => onGo(s.pages[0])}
                accessibilityRole="button"
                style={[styles.navRow, { backgroundColor: on ? `${p.accent}14` : p.surface, borderColor: on ? p.accent : p.border }]}
              >
                <T variant="caption" style={{ width: 28, fontFamily: fonts.bold }} color={p.accent}>
                  {s.number}
                </T>
                <View style={{ flex: 1 }}>
                  <T variant="label" style={{ fontSize: 14 }}>
                    {s.nameSimple}
                  </T>
                  <T variant="caption" secondary style={{ fontSize: 12 }}>
                    {t('page')} {s.pages[0]}
                  </T>
                </View>
                <Text style={{ fontFamily: QURAN_FONT.family, fontSize: 18, lineHeight: 36, color: p.accent }}>{s.nameArabic}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.juzGrid}>
          {data.juzs.map((j) => {
            const start = pageOf(data.pages, j.surah, j.ayah);
            const on = containing(data.juzs, firstRef.surah, firstRef.ayah) === j.index;
            return (
              <Pressable
                key={j.index}
                onPress={() => onGo(start)}
                accessibilityRole="button"
                accessibilityLabel={`${t('juz')} ${j.index}`}
                style={[styles.juzCell, { backgroundColor: on ? p.accent : p.surface, borderColor: on ? p.accent : p.border }]}
              >
                <T variant="title" color={on ? INK : p.text}>
                  {j.index}
                </T>
                <T variant="caption" style={{ fontSize: 11 }} color={on ? INK : p.textSecondary}>
                  {t('page')} {start}
                </T>
              </Pressable>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  turnShade: { position: 'absolute', borderRadius: 6 },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    gap: 8,
  },
  pageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  pageNumber: { flex: 1, maxWidth: 130, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  arrow: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  track: { height: 2, borderRadius: 2, overflow: 'hidden', flexDirection: 'row-reverse' },
  trackFill: { height: '100%', borderRadius: 2, minWidth: 3 },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 42, width: '27%', maxWidth: 135, paddingHorizontal: 7, borderRadius: radius.pill, borderWidth: 1 },
  buttonLabel: { flexShrink: 1, fontFamily: fonts.extrabold },
  input: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, paddingLeft: 14, paddingRight: 6, borderRadius: radius.pill, borderWidth: 1 },
  go: { height: 42, paddingHorizontal: 18, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  quickPages: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: { minWidth: 52, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1 },
  juzGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  juzCell: { width: '18%', flexGrow: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, borderWidth: 1 },
});
