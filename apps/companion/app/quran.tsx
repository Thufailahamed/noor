import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '../src/design';
import { MUSHAF_PAGE_COUNT, QURAN_FONT, containing, pageAyahs, pageOf, type AyahRef } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from '../src/quran';
import { openPage, openReader, useLayout } from '../src/reader';
import { INK, Segmented } from '../src/reader-ui';
import { useStore, useT } from '../src/store';
import {
  Attribution,
  Eyebrow,
  IconButton,
  Loading,
  Pattern,
  StarBadge,
  T,
  TextError,
  goldBackground,
  heroBackground,
  softShadow,
  usePalette,
} from '../src/ui';

type Mode = 'surahs' | 'juz' | 'hizb' | 'manzil' | 'pages';
const MODES: readonly Mode[] = ['surahs', 'juz', 'hizb', 'manzil', 'pages'];
const isMode = (m: string | undefined): m is Mode => MODES.includes(m as Mode);
/** Where in its hizb a quarter starts: the hizb itself, then a quarter, a half and three quarters in. */
const QUARTER_MARKS = ['', '¼', '½', '¾'] as const;

export default function QuranIndex() {
  const t = useT();
  const p = usePalette();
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
  const [query, setQuery] = useState('');
  const position = useStore((s) => s.position);
  const quran = useQuran();

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  const { surahs, juzs, pages, quarters, manzils } = quran.data;
  const columns = layout.width >= 900 ? 2 : 1;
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
      key={`${mode}-${columns}`}
      data={rows}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? { gap: 10 } : undefined}
      initialNumToRender={20}
      style={{ backgroundColor: p.background }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingHorizontal: Math.max(spacing.md, (layout.width - 1100) / 2),
        paddingBottom: insets.bottom + spacing.xl,
        gap: 10,
      }}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View style={{ gap: spacing.md, marginBottom: spacing.sm }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 4,
              paddingTop: spacing.sm,
            }}
          >
            <IconButton icon="chevron-back" label={t('back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
            <View style={{ flex: 1, gap: 2, marginLeft: spacing.sm }}>
              <Eyebrow>{t('quranSubtitle')}</Eyebrow>
              <T variant="display">{t('quran')}</T>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <IconButton icon="search" label={t('searchQuran')} onPress={() => router.push('/search')} />
              <IconButton icon="albums-outline" label={t('library')} onPress={() => router.push('/library')} />
              <IconButton icon="text" label={t('readerSettings')} onPress={() => router.push('/reader-settings')} />
            </View>
          </View>

          {position ? (
            <ContinueCard
              position={position}
              surahName={surahs[position.surah - 1]!.nameSimple}
              arabicName={surahs[position.surah - 1]!.nameArabic}
              page={lastPage ?? pageOf(pages, position.surah, position.ayah)}
              juz={containing(juzs, position.surah, position.ayah)}
              mode={reader.mode}
              onOpen={() =>
                reader.mode === 'mushaf' && lastPage ? openPage(lastPage) : openReader(position, pages)
              }
            />
          ) : null}

          <View style={{ gap: 8 }}>
            <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase', marginLeft: 4 }}>
              {t('readingMode')}
            </T>
            <Segmented
              value={reader.mode}
              onChange={(m) => setReader({ mode: m })}
              options={[
                { key: 'study', label: t('modeStudy'), icon: 'list-outline' },
                { key: 'mushaf', label: t('modeMushaf'), icon: 'book-outline' },
              ]}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(
              [
                { icon: 'bookmark-outline', label: t('bookmarks'), count: bookmarkCount, tab: 'bookmarks' },
                { icon: 'albums-outline', label: t('collections'), count: collectionCount, tab: 'collections' },
                { icon: 'create-outline', label: t('notes'), count: noteCount, tab: 'notes' },
                { icon: 'time-outline', label: t('history'), count: null, tab: 'history' },
              ] as const
            ).map((x) => (
              <Pressable
                key={x.tab}
                onPress={() => router.push({ pathname: '/library', params: { tab: x.tab } })}
                accessibilityRole="button"
                accessibilityLabel={x.label}
                style={({ pressed }) => [styles.shortcut, { backgroundColor: p.surface, borderColor: p.border }, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name={x.icon} size={18} color={p.accent} />
                <T variant="caption" numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: 11.5 }}>
                  {x.label}
                  {x.count ? ` ${x.count}` : ''}
                </T>
              </Pressable>
            ))}
          </View>

          <View style={[styles.segment, { backgroundColor: p.surfaceMuted }]}>
            {MODES.map((m) => {
              const selected = mode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMode(m)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={[
                    styles.segmentItem,
                    selected && {
                      backgroundColor: p.surface,
                      boxShadow: softShadow(p),
                    },
                  ]}
                >
                  <T variant="label" numberOfLines={1} style={{ fontSize: 13 }} color={selected ? p.text : p.textSecondary}>
                    {t(m)}
                  </T>
                </Pressable>
              );
            })}
          </View>

          {mode === 'surahs' ? (
            <View style={[styles.search, { backgroundColor: p.surface, borderColor: p.border }]}>
              <Ionicons name="search" size={18} color={p.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('searchSurah')}
                placeholderTextColor={p.textSecondary}
                returnKeyType="search"
                autoCorrect={false}
                style={[styles.searchInput, { color: p.text }]}
              />
              {query ? (
                <Pressable onPress={() => setQuery('')} accessibilityRole="button" hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={p.textSecondary} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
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
            columns > 1 && { flex: 1 },
            {
              backgroundColor: p.surface,
              borderColor: item.current ? p.accent : p.border,
            },
            pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
          ]}
        >
          <StarBadge label={item.badge} size={44} filled={item.current} />
          <View style={{ flex: 1, gap: 3 }}>
            <T variant="label">{item.title}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {item.current ? (
                <View style={[styles.currentChip, { backgroundColor: p.surfaceMuted }]}>
                  <T
                    variant="eyebrow"
                    color={p.accent}
                    style={{
                      fontSize: 9,
                      lineHeight: 12,
                      textTransform: 'uppercase',
                    }}
                  >
                    {t('lastRead')}
                  </T>
                </View>
              ) : null}
              <T
                variant="caption"
                secondary
                style={{
                  textTransform: 'uppercase',
                  fontFamily: fonts.semibold,
                  fontSize: 11,
                  letterSpacing: 0.6,
                }}
              >
                {item.detail}
              </T>
            </View>
          </View>
          <T
            style={{
              fontFamily: QURAN_FONT.family,
              fontSize: 22,
              lineHeight: 44,
              color: p.accent,
            }}
          >
            {item.arabic}
          </T>
        </Pressable>
      )}
    />
  );
}

function ContinueCard({
  position,
  surahName,
  arabicName,
  page,
  juz,
  mode,
  onOpen,
}: {
  position: AyahRef;
  surahName: string;
  arabicName: string;
  page: number;
  juz: number;
  mode: 'study' | 'mushaf';
  onOpen: () => void;
}) {
  const t = useT();
  const p = usePalette();
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${t('continueReading')}: ${surahName} ${position.surah}:${position.ayah}`}
      style={({ pressed }) => [styles.continue, { backgroundImage: heroBackground(p), boxShadow: '0px 14px 30px rgba(10, 49, 39, 0.25)' }, pressed && { opacity: 0.92 }]}
    >
      <Pattern />
      <View style={{ flex: 1, gap: 4 }}>
        <T variant="eyebrow" color={p.accentSoft} style={{ textTransform: 'uppercase' }}>
          {t('continueReading')}
        </T>
        <T variant="title" color={p.onHero}>
          {surahName}
        </T>
        <T variant="caption" color={p.onHeroSecondary}>
          {t('ayah')} {position.ayah} · {t('page')} {page} · {t('juz')} {juz}
        </T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 8 }}>
        <T style={{ fontFamily: QURAN_FONT.family, fontSize: 24, lineHeight: 48, color: p.accentSoft }}>{arabicName}</T>
        <View style={[styles.continueButton, { backgroundImage: goldBackground, backgroundColor: '#C69C58' }]}>
          <Ionicons name={mode === 'mushaf' ? 'book' : 'list'} size={14} color={INK} />
          <T variant="caption" color={INK} style={{ fontFamily: fonts.bold }}>
            {t(mode === 'mushaf' ? 'modeMushaf' : 'modeStudy')}
          </T>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  continue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md + 2,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  continueButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill },
  shortcut: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 16, borderWidth: 1 },
  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.pill },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: radius.pill,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    height: 50,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 15,
    height: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: spacing.md,
    borderRadius: 22,
    borderWidth: 1,
  },
  currentChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
});
