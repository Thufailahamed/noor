import { paper } from '../../src/reading-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { track } from '../../src/analytics/service';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURANENC, QURAN_FONT, arabicNumber, localDay, isValidAyah, splitBasmalah } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, FlatList, Linking, Pressable, StyleSheet, View, type FlatListProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReaderPlayer } from '../../src/reader-player';
import { PickerSheet, type Picker } from '../../src/reader-pickers';
import { useQuran } from '../../src/quran';
import { useRecitation } from '../../src/recitation';
import { useStore, useT } from '../../src/store';
import { KahfInvitation, QuranWaveInvitation, ReaderWaveStatus } from '../../src/wave/reader';
import { useTranslation } from '../../src/translations';
import { LATIN_LANGUAGES, openReader, shareAyah, useLayout, useScript, useWords } from '../../src/reader';
import { AyahActionSheet, ReaderSettingsSheet, ReaderThemeProvider, type AyahTarget } from '../../src/reader-ui';
import { InlineExplanation, WordByWord } from '../../src/study-ui';
import { MeaningWithNotes } from '../../src/footnotes-ui';
import {
  Attribution,
  Loading,
  Message,
  T,
  TextError,
  usePalette,
} from '../../src/ui';

type ViewabilityPairs = NonNullable<FlatListProps<string>['viewabilityConfigCallbackPairs']>;
type ViewableCallback = NonNullable<ViewabilityPairs[number]['onViewableItemsChanged']>;

/** How long an ayah must stay on screen before it counts as read. */
const READ_DWELL_MS = 1200;

export default function SurahScreen() {
  useEffect(() => track('reader_opened', { mode: 'study' }), []);
  return (
    <ReaderThemeProvider mode="study">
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
  const { bookmarks, reciter, toggleBookmark, reflections, dailyActivity, dailyTarget, reader } = useStore();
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
  const [explanation, setExplanation] = useState<number | null>(null);
  const today = dailyActivity[localDay(new Date())]?.ayahsRead ?? 0;
  const [first, setFirst] = useState(target);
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
          if (index != null) setFirst(index + 1);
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
  const sidePad = Math.max(5, (layout.width - layout.contentWidth) / 2);
  const select = (ayah: number) =>
    setSelected({
      surah,
      ayah,
      surahName: info.nameSimple,
      arabic: verses[ayah - 1]!,
      meaning: showMeaning ? translated?.[ayah - 1]?.text : undefined,
    });

  const progress = Math.min(1, Math.max(0, seen / verses.length));
  const tint = `${p.accent}14`;
  const button = (icon: React.ComponentProps<typeof Ionicons>['name'], label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && { backgroundColor: tint }]}>
      <Ionicons name={icon} size={23} color={p.text} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <View style={{ paddingTop: insets.top + 4, paddingHorizontal: sidePad }}>
        <View style={styles.row}>
          {button('arrow-back', t('back'), back)}
          <Pressable style={[styles.row, { flex: 1, paddingLeft: 6 }]} accessibilityRole="button"
            accessibilityLabel={`${info.nameSimple}, ${t('surahs')}`} onPress={() => router.navigate('/quran?mode=surahs')}>
            <T variant="title" numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.extrabold }}>{info.nameSimple}</T>
            <Ionicons name="caret-down" size={14} color={p.text} />
          </Pressable>
          {button('book-outline', t('openInMushaf'), () => {
            useStore.getState().setReader({ mode: 'mushaf' });
            openReader({ surah, ayah: first }, quran.data.pages, 'mushaf', true);
          })}
          {button('information-circle-outline', t('surahInfo'), () => router.push({ pathname: '/surah-info', params: { surah } }))}
          {button('settings-outline', t('readerSettings'), () => setSettings(true))}
        </View>
        <View style={[styles.row, { paddingHorizontal: 14 }]}>
          <T variant="caption" numberOfLines={1} style={{ flex: 1 }}>{surah}. {info.nameTranslated}</T>
          <Pressable accessibilityRole="button" style={styles.row} onPress={() => router.push('/progress')}>
            <T variant="caption" numberOfLines={1}>{t('dailyGoal')}  {today}/{dailyTarget} {t('ayahs')}</T>
            <Ionicons name={today >= dailyTarget ? 'checkmark-circle' : 'chevron-forward'} size={16} color={p.primary} />
          </Pressable>
        </View>
        <ReaderWaveStatus />
      </View>
      <View style={{ height: 2, backgroundColor: p.border }}>
        <View style={{ height: 2, width: `${progress * 100}%`, backgroundColor: p === paper ? '#449c80' : p.accent }} />
      </View>

      <FlatList
        ref={list}
        data={verses}
        extraData={[bookmarks, translated, openNotes, explanation, reciting, p, reflections, reader, words.data, scriptVerses]}
        keyExtractor={(_, index) => `${surah}:${index + 1}`}
        contentContainerStyle={{
          paddingHorizontal: sidePad,
          paddingTop: spacing.sm,
          paddingBottom: spacing.xl,
        }}
        showsVerticalScrollIndicator={false}
        viewabilityConfigCallbackPairs={viewabilityPairs.current}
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
          <View style={{ paddingHorizontal: 14, paddingTop: 10, gap: 8 }}>
            <View style={styles.frame}>
              {/* eslint-disable-next-line @typescript-eslint/no-require-imports */}
              <Image source={require('../../assets/quran/surah-frame.png')} resizeMode="stretch" style={styles.art} />
              <T numberOfLines={1} adjustsFontSizeToFit style={styles.surahName}>{info.nameArabic}</T>
            </View>
            <KahfInvitation surah={surah} />
            <QuranWaveInvitation surah={surah} />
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
              : ({ writingDirection: 'ltr', textAlign: 'right' } as const);
          const font = latin ? null : { fontFamily: undefined };
          return (
            <Pressable
              onPress={() => select(ayah)}
              onLongPress={toggle}
              accessibilityState={{ selected: saved }}
              style={[
                styles.ayah,
                {
                  backgroundColor: live ? (p === paper ? '#D9EBD1' : `${p.accent}20`) : 'transparent',
                  borderBottomColor: live ? 'transparent' : p.border,
                  borderRadius: live ? 18 : 0,
                },
              ]}
            >
              <View style={styles.row}>
                <Pressable accessibilityRole="button" onPress={() => select(ayah)} style={[styles.chip, { backgroundColor: `${p.text}0E` }]} hitSlop={7}>
                  <T variant="caption" style={{ fontFamily: fonts.bold }}>{t('ayah')} {surah}:{ayah}</T>
                  <Ionicons name="chevron-down" size={14} color={p.text} />
                </Pressable>
                {reflection ? <Ionicons name="create-outline" size={17} color={p.accent} /> : null}
                <View style={{ flex: 1 }} />
                {ayah === 1 ? (
                  <Pressable style={[styles.chip, { flexShrink: 1 }]} onPress={() => setPicker('translation')} accessibilityRole="button" accessibilityLabel={t('translation')}>
                    <Ionicons name="language" color={p.textSecondary} size={17} />
                    <T variant="caption" secondary style={{ flexShrink: 1 }} numberOfLines={1}>{translation.entry?.languageName ?? t('translation')}</T>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('explanation')}
                  accessibilityState={{ expanded: explanation === ayah }}
                  style={styles.button}
                  onPress={() => {
                    if (explanation !== ayah) useStore.getState().recordTafsirView();
                    setExplanation(explanation === ayah ? null : ayah);
                  }}
                >
                  <Ionicons name={explanation === ayah ? 'reader' : 'reader-outline'} size={19} color={p.textSecondary} />
                </Pressable>
                <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={t(saved ? 'bookmarkRemove' : 'bookmarkAdd')} hitSlop={10}>
                  <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={saved ? p.accent : p.textSecondary} />
                </Pressable>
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
                <T variant="caption" secondary style={{ textAlign: 'right', fontFamily: fonts.semibold, fontSize: reader.translationSize, lineHeight: reader.translationSize * 1.55 }}>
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
              {explanation === ayah ? <InlineExplanation surah={surah} ayah={ayah} /> : null}
            </Pressable>
          );
        }}
      />
      <ReaderPlayer name={info.nameSimple} first={first} onChoose={() => setPicker('reciter')} recitation={recitation} surah={surah} ayahCount={verses.length} />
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
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 42, gap: 4 },
  button: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  frame: { alignItems: 'center', justifyContent: 'center', height: 68, width: '100%', maxWidth: 500, alignSelf: 'center' },
  art: { position: 'absolute', width: '100%', height: 54 },
  surahName: { fontFamily: QURAN_FONT.family, color: '#103D30', fontSize: 34, lineHeight: 68, textAlign: 'center', width: '47%', transform: [{ translateY: -7 }] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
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
  ayah: { borderBottomWidth: 1, paddingHorizontal: 15, paddingTop: 9, paddingBottom: 16, marginVertical: 2, gap: 5 },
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
