import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { MUSHAF_PAGE_COUNT, QURAN_FONT, containing, pageAyahs, pageOf } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from '../../src/quran';
import { openPage, openReader, useLayout, useReaderPalette } from '../../src/reader';
import { useDirection } from '../../src/kit';
import { paper, readingPalette } from '../../src/reading-theme';
import { useStore, useT } from '../../src/store';
import {
  Attribution,
  Eyebrow,
  IconButton,
  Loading,
  PaletteContext,
  T,
  TAB_BAR_SPACE,
  TextError,
  usePalette,
} from '../../src/ui';

type Mode = 'surahs' | 'juz' | 'hizb' | 'manzil' | 'pages';
const MODES: readonly Mode[] = ['surahs', 'juz', 'hizb', 'manzil', 'pages'];
const isMode = (m: string | undefined): m is Mode => MODES.includes(m as Mode);
/** Where in its hizb a quarter starts: the hizb itself, then a quarter, a half and three quarters in. */
const QUARTER_MARKS = ['', '¼', '½', '¾'] as const;

/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles local artwork via static require. */
const art = {
  sky: require('../../assets/quran/twilight.webp'),
  seal: require('../../assets/quran/index-seal.png'),
  bookmarks: require('../../assets/quran/bookmarks.png'),
  collections: require('../../assets/quran/collections.png'),
  notes: require('../../assets/quran/notes.png'),
  history: require('../../assets/quran/history.png'),
  immersive: require('../../assets/quran/immersive.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export default function QuranIndex() {
  const { palette } = useReaderPalette('study');
  return (
    <PaletteContext.Provider value={palette}>
      <View style={{ flex: 1, backgroundColor: readingPalette.background }}>
        <QuranLibrary />
      </View>
    </PaletteContext.Provider>
  );
}

function QuranLibrary() {
  const { row, align, rtl } = useDirection();
  const t = useT();
  const p = usePalette();
  const ink = p === paper ? '#104B40' : p.text;
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(isMode(params.mode) ? params.mode : 'surahs');
  useEffect(() => {
    if (isMode(params.mode)) setMode(params.mode);
  }, [params.mode]);
  const reader = useStore((s) => s.reader);
  const setReader = useStore((s) => s.setReader);
  const lastPage = useStore((s) => s.lastPage);
  const bookmarkCount = useStore((s) => s.bookmarks.length);
  const collectionCount = useStore((s) => s.collections.length);
  const noteCount = useStore((s) => s.reflections.length);
  const layout = useLayout();
  const list = useRef<FlatList>(null);
  const [searchOffset, setSearchOffset] = useState(0);
  const [query, setQuery] = useState('');
  const position = useStore((s) => s.position);
  const quran = useQuran();

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  const { surahs, juzs, pages, quarters, manzils } = quran.data;
  const resumePage = reader.mode === 'mushaf' ? lastPage : null;
  const start =
    resumePage && (!position || pageOf(pages, position.surah, position.ayah) !== resumePage)
      ? pageAyahs(pages, resumePage)[0]!
      : (position ?? { surah: 1, ayah: 1 });
  const chapter = surahs[start.surah - 1]!;
  const chapterName = rtl ? chapter.nameArabic : chapter.nameSimple;
  const shortcuts = [
    { tab: 'bookmarks', label: t('bookmarks'), count: bookmarkCount },
    { tab: 'collections', label: t('collections'), count: collectionCount },
    { tab: 'notes', label: t('notes'), count: noteCount },
    { tab: 'history', label: t('history'), count: 0 },
    { tab: 'immersive', label: t('immersiveLabel'), count: 0 },
  ] as const;
  const columns = layout.width >= 900 ? 2 : 1;
  const gutter = Math.max(spacing.md, (layout.width - 1100) / 2);
  const q = query.trim().toLowerCase();
  const rows: {
    key: string;
    badge: number;
    title: string;
    detail: string;
    arabic: string;
    open: () => void;
    current: boolean;
  }[] =
    mode === 'surahs'
      ? surahs
          .filter(
            (s) =>
              !q ||
              String(s.number) === q ||
              s.nameSimple.toLowerCase().includes(q) ||
              s.nameTranslated.toLowerCase().includes(q) ||
              s.nameArabic.includes(query.trim()),
          )
          .map((s) => ({
            key: `s${s.number}`,
            badge: s.number,
            title: s.nameSimple,
            detail: `${s.revelationPlace === 'Meccan' ? t('meccan') : t('medinan')} · ${s.ayahCount} ${t('ayahs')}`,
            arabic: s.nameArabic,
            open: () => openReader({ surah: s.number, ayah: 1 }, pages),
            current: position?.surah === s.number,
          }))
      : mode === 'pages'
        ? Array.from({ length: MUSHAF_PAGE_COUNT }, (_, i) => {
            const n = i + 1;
            const first = pageAyahs(pages, n)[0]!;
            const s = surahs[first.surah - 1]!;
            return {
              key: `p${n}`,
              badge: n,
              title: `${t('page')} ${n}`,
              detail: `${s.nameSimple} ${first.surah}:${first.ayah} · ${t('juz')} ${containing(juzs, first.surah, first.ayah)}`,
              arabic: s.nameArabic,
              open: () => openPage(n),
              current: lastPage === n,
            };
          })
        : mode === 'hizb'
          ? quarters.map((qr, i) => {
              const s = surahs[qr.surah - 1]!;
              const hizb = Math.floor(i / 4) + 1;
              const mark = QUARTER_MARKS[i % 4]!;
              return {
                key: `q${qr.index}`,
                badge: hizb,
                title: mark ? `${t('hizb')} ${hizb} · ${mark}` : `${t('hizb')} ${hizb}`,
                detail: `${s.nameSimple} ${qr.surah}:${qr.ayah} · ${t('juz')} ${containing(juzs, qr.surah, qr.ayah)}`,
                arabic: s.nameArabic,
                open: () => openReader({ surah: qr.surah, ayah: qr.ayah }, pages),
                current: position ? containing(quarters, position.surah, position.ayah) === qr.index : false,
              };
            })
          : mode === 'manzil'
            ? manzils.map((m) => {
                const s = surahs[m.surah - 1]!;
                const last = manzils[m.index] ? manzils[m.index]!.surah - 1 : surahs.length;
                return {
                  key: `m${m.index}`,
                  badge: m.index,
                  title: `${t('manzil')} ${m.index}`,
                  detail: `${t('surahs')} ${m.surah}–${last}`,
                  arabic: s.nameArabic,
                  open: () => openReader({ surah: m.surah, ayah: m.ayah }, pages),
                  current: position ? containing(manzils, position.surah, position.ayah) === m.index : false,
                };
              })
            : juzs.map((j) => {
                const s = surahs[j.surah - 1]!;
                return {
                  key: `j${j.index}`,
                  badge: j.index,
                  title: `${t('juz')} ${j.index}`,
                  detail: `${s.nameSimple} · ${t('ayah')} ${j.ayah}`,
                  arabic: s.nameArabic,
                  open: () => openReader({ surah: j.surah, ayah: j.ayah }, pages),
                  current: position ? containing(juzs, position.surah, position.ayah) === j.index : false,
                };
              });

  return (
    <FlatList
      ref={list}
      key={`${mode}-${columns}`}
      data={rows}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? { gap: 10 } : undefined}
      initialNumToRender={20}
      style={{ backgroundColor: p.background, marginTop: insets.top }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        paddingHorizontal: gutter,
        paddingBottom: TAB_BAR_SPACE,
        minHeight: mode === 'surahs' && q ? layout.height + searchOffset : undefined,
      }}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View>
          <PaletteContext.Provider value={readingPalette}>
            <View style={{ marginHorizontal: -gutter, backgroundColor: readingPalette.background }}>
              <View style={[styles.header, { paddingHorizontal: gutter }, { flexDirection: row }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="display" style={[!rtl && styles.display, { textAlign: align }]}>
                    {t('quran')}
                  </T>
                  <T variant="caption" secondary style={{ textAlign: align }}>
                    {t('quranSubtitle')}
                  </T>
                </View>
                <IconButton onDark icon="search" label={t('searchQuran')} onPress={() => router.push('/search')} />
                <IconButton
                  onDark
                  icon="albums-outline"
                  label={t('library')}
                  onPress={() => router.push('/library')}
                />
                <IconButton
                  onDark
                  icon="text"
                  label={t('readerSettings')}
                  onPress={() => router.push('/reader-settings')}
                />
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${position || resumePage ? t('continueReading') : t('beginReading')}, ${chapterName}, ${t('ayah')} ${start.ayah}`}
                onPress={() => (resumePage ? openPage(resumePage) : openReader(start, pages))}
                style={({ pressed }) => [styles.resume, pressed && { opacity: 0.85 }]}
              >
                <View style={StyleSheet.absoluteFill}>
                  <Image source={art.sky} resizeMode="stretch" style={styles.sky} accessible={false} />
                </View>
                <View style={[styles.kicker, { flexDirection: row }]}>
                  <View style={styles.rule} />
                  <Ionicons name="bookmark" size={13} color="#FFDB98" />
                  <Eyebrow color="#FFDB98">
                    {position || resumePage ? t('continueReading') : t('beginReading')}
                  </Eyebrow>
                  <View style={styles.rule} />
                </View>
                <T numberOfLines={1} adjustsFontSizeToFit style={styles.calligraphy}>
                  {chapter.nameArabic}
                </T>
                <View style={[styles.kicker, { flexDirection: row, maxWidth: '78%' }]}>
                  <T
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.display, { color: '#FFF9EC', flexShrink: 1 }]}
                  >
                    {chapter.nameSimple}
                  </T>
                  <Ionicons name={rtl ? 'arrow-back-circle' : 'arrow-forward-circle'} size={25} color="#FFE1A4" />
                </View>
                <T variant="caption" color="#FFF5D9" style={styles.meta}>
                  {t('ayah')} {start.ayah} · {t('page')} {resumePage ?? pageOf(pages, start.surah, start.ayah)} ·{' '}
                  {t('juz')} {containing(juzs, start.surah, start.ayah)}
                </T>
              </Pressable>
            </View>
          </PaletteContext.Provider>
          <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border }]}>
            <View
              style={[styles.switch, { backgroundColor: p.surfaceMuted, flexDirection: row }]}
              accessibilityRole="tablist"
              accessibilityLabel={t('readingMode')}
            >
              {(['study', 'mushaf'] as const).map((option) => {
                const selected = reader.mode === option;
                const color = selected ? '#FFF9E9' : ink;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => setReader({ mode: option })}
                    style={[styles.option, { flexDirection: row }, selected && styles.selected]}
                  >
                    <Ionicons name={option === 'study' ? 'list' : 'book-outline'} size={17} color={color} />
                    <T variant="label" color={color}>
                      {t(option === 'study' ? 'modeStudy' : 'modeMushaf')}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            <View style={[styles.shortcuts, { flexDirection: row }]}>
              {shortcuts.map(({ tab, label, count }) => (
                <Pressable
                  key={tab}
                  accessibilityRole="button"
                  accessibilityLabel={tab === 'immersive' ? 'NOOR Immersive' : label}
                  accessibilityValue={count ? { text: String(count) } : undefined}
                  onPress={() =>
                    tab === 'immersive'
                      ? router.push('/immersive')
                      : router.push({ pathname: '/library', params: { tab } })
                  }
                  style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}
                >
                  <View style={styles.iconWrap}>
                    <Image source={art[tab]} style={styles.icon} accessible={false} />
                    {count > 0 && (
                      <T variant="caption" color="#163B34" style={styles.count}>
                        {count}
                      </T>
                    )}
                  </View>
                  <T variant="caption" adjustsFontSizeToFit numberOfLines={1} style={styles.shortcutLabel}>
                    {label}
                  </T>
                </Pressable>
              ))}
            </View>
          </View>
          <View
            onLayout={({ nativeEvent }) => {
              setSearchOffset(nativeEvent.layout.y);
            }}
            style={[styles.tabs, { borderBottomColor: p.border, flexDirection: row }]}
            accessibilityRole="tablist"
          >
            {MODES.map((m) => (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
                style={[styles.tab, mode === m && { borderBottomColor: ink }]}
              >
                <T
                  variant="label"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  color={mode === m ? ink : p.textSecondary}
                >
                  {t(m)}
                </T>
              </Pressable>
            ))}
          </View>

          {mode === 'surahs' && (
            <View
              style={[styles.search, { backgroundColor: p.surface, borderColor: p.border, flexDirection: row }]}
            >
              <Ionicons name="search" size={18} color={p.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                onFocus={() =>
                  list.current?.scrollToOffset({
                    offset: searchOffset,
                    animated: true,
                  })
                }
                placeholder={t('searchSurah')}
                accessibilityLabel={t('searchSurah')}
                placeholderTextColor={p.textSecondary}
                returnKeyType="search"
                autoCorrect={false}
                style={[styles.searchInput, { color: p.text, textAlign: align }]}
              />
              {query ? (
                <Pressable
                  onPress={() => setQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel={t('clearSearch')}
                  hitSlop={10}
                >
                  <Ionicons name="close-circle" size={19} color={p.textSecondary} />
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        <T secondary style={{ textAlign: 'center', paddingVertical: spacing.xl }}>
          {t('noResults')}
        </T>
      }
      ListFooterComponent={<Attribution />}
      renderItem={({ item }) => (
        <Pressable
          onPress={item.open}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: p.border },
            { flexDirection: row },
            columns > 1 && { flex: 1 },
            item.current && [
              styles.current,
              { backgroundColor: p.surfaceMuted, borderColor: p.accent, borderBottomColor: p.accent },
            ],
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.seal}>
            <Image
              source={art.seal}
              style={{ position: 'absolute', width: 46, height: 46 }}
              resizeMode="contain"
              accessible={false}
            />
            <T numberOfLines={1} adjustsFontSizeToFit style={styles.number}>
              {item.badge}
            </T>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={[styles.kicker, { flexDirection: row }]}>
              <T variant="title" color={ink} style={{ flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit>
                {item.title}
              </T>
              {item.current && (
                <Ionicons name="bookmark" size={14} color={p.accent} accessibilityLabel={t('lastRead')} />
              )}
            </View>
            <T variant="caption" secondary style={{ textAlign: align }}>
              {item.detail}
            </T>
          </View>
          <T numberOfLines={1} adjustsFontSizeToFit style={[styles.arabic, { color: ink }]}>
            {item.arabic}
          </T>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 8, paddingTop: 6, paddingBottom: 10 },
  display: {
    fontFamily: 'CormorantGaramond_700Bold',
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1,
  },
  resume: { alignItems: 'center', paddingTop: 6, paddingBottom: 84 },
  sky: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  rule: { width: 28, height: 1, backgroundColor: '#EAC68488' },
  calligraphy: {
    transform: [{ translateY: -8 }],
    paddingBottom: 16,
    marginBottom: -16,
    fontFamily: QURAN_FONT.family,
    fontSize: 44,
    lineHeight: 72,
    color: '#FFE1A4',
    maxWidth: '60%',
  },
  meta: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 18,
    backgroundColor: '#052D30CE',
    overflow: 'hidden',
  },
  card: {
    marginTop: -46,
    borderRadius: 22,
    borderWidth: 1,
    padding: 9,
    gap: 11,
    boxShadow: '0 5px 14px rgba(58, 35, 5, 0.11)',
  },
  kicker: { alignItems: 'center', gap: 6 },
  switch: { borderRadius: 24, padding: 4 },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 20,
  },
  selected: { backgroundColor: '#09493F' },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  shortcuts: { paddingBottom: 4 },
  seal: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  number: { color: '#104B40', fontFamily: fonts.extrabold, fontSize: 13, maxWidth: 27 },
  shortcut: { flex: 1, alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  shortcutLabel: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: -0.1,
  },
  iconWrap: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { width: 48, height: 48 },
  count: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    textAlign: 'center',
    backgroundColor: readingPalette.accent,
    overflow: 'hidden',
    fontFamily: fonts.extrabold,
  },
  tabs: { marginTop: 8, borderBottomWidth: 1 },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    marginBottom: -1,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },

  search: {
    alignItems: 'center',
    gap: 10,
    marginVertical: 8,
    borderRadius: 16,
    borderWidth: 1,

    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 15,
    minHeight: 44,
  },
  row: {
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 6,
    paddingVertical: 12,
    minHeight: 76,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  current: {
    borderRadius: 18,

    marginVertical: 4,
  },
  arabic: {
    fontFamily: QURAN_FONT.family,
    fontSize: 24,
    lineHeight: 40,

    maxWidth: '36%',
  },
});
