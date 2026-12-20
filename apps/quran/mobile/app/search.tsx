import { Icon3D } from '../src/icon-3d';
import { JourneyPage, withJourneyTheme } from '../src/journey-ui';
import { useDirection } from '../src/kit';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { QURAN_FONT, matchSurahs, pageAyahs, pageOf, parseJump, parseReference, searchAyahs, searchIndex } from '@noor/quran-content';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useArabicSearchIndex, useQuran } from '../src/quran';
import { openPage, openReader } from '../src/reader';
import { useT } from '../src/store';
import { useTranslation } from '../src/translations';
import { Attribution, Loading, T, TextError, softShadow, usePalette } from '../src/ui';

export default withJourneyTheme(Search);

function Search() {
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
  const insets = useSafeAreaInsets();
  const quran = useQuran();
  const arabic = useArabicSearchIndex();
  const translation = useTranslation();
  const [query, setQuery] = useState('');
  // Comparing 6236 ayahs blocks JavaScript for a moment, so search once typing pauses.
  const [wanted, setWanted] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setWanted(query), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const meanings = translation.verses;
  const meaningIndex = useMemo(() => meanings && searchIndex(meanings.map((s) => s.map((v) => v.text))), [meanings]);
  const reference = parseReference(wanted);
  const jumpTo = parseJump(wanted);
  const surahs = useMemo(() => (quran.data ? matchSurahs(quran.data.surahs, wanted) : []), [quran.data, wanted]);
  const found = useMemo(
    () => (arabic.data ? searchAyahs(meaningIndex ? [arabic.data, meaningIndex] : [arabic.data], wanted) : []),
    [arabic.data, meaningIndex, wanted],
  );

  const back = () => (router.canGoBack() ? router.back() : router.replace('/learn'));
  const open = (surah: number, ayah: number) => openReader({ surah, ayah }, quran.data?.pages);

  if (quran.isError || arabic.isError) {
    return <TextError onRetry={() => void Promise.all([quran.refetch(), arabic.refetch()])} />;
  }
  if (!quran.data || !arabic.data) return <Loading />;

  const { verses } = quran.data;
  const name = (surah: number) => quran.data.surahs[surah - 1]!.nameSimple;
  const latin =
    translation.entry && ['en', 'fr', 'es', 'pt', 'de', 'tr', 'id', 'sw', 'ha'].includes(translation.entry.language);
  const alignStyle =
    translation.entry?.direction === 'rtl' ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : null;
  const typed = wanted.trim().length > 0;
  const direction = { flexDirection: row };
  const textAlign = { textAlign: align };

  const jump = (key: string, icon: 'book-outline' | 'search' | 'layers-outline' | 'locate-outline', title: string, detail: string, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}`}
      style={({ pressed }) => [
        styles.jump,
        { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p), flexDirection: row },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.jumpIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
        <Ionicons name={icon} size={19} color={p.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="label" style={textAlign}>
          {title}
        </T>
        <T variant="caption" secondary style={textAlign}>
          {detail}
        </T>
      </View>
      <View style={[styles.goCircle, { backgroundColor: `${p.primary}12` }]}>
        <Ionicons name={rtl ? 'arrow-back' : 'arrow-forward'} size={16} color={p.primary} />
      </View>
    </Pressable>
  );

  return (
    <JourneyPage
      illustration="search"
      eyebrow={t('searchSubtitle')}
      title={t('searchQuran')}
      fallback="/learn"
      onBack={back}
      scroll={false}
    >
      <View
        style={[
          styles.field,
          {
            backgroundColor: p.surface,
            borderColor: query ? p.accent : p.border,
            boxShadow: softShadow(p),
            flexDirection: row,
          },
        ]}
      >
        <Icon3D icon="search" size={26} color={p.textSecondary} />
        {/* Uncontrolled: writing the value back while JavaScript is busy loses typed letters. */}
        <TextInput
          ref={input}
          autoFocus
          onChangeText={setQuery}
          placeholder={t('searchPlaceholder')}
          placeholderTextColor={p.textSecondary}
          accessibilityLabel={t('searchQuran')}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={[styles.input, { color: p.text, textAlign: align }]}
        />
        {query ? (
          <Pressable
            onPress={() => {
              input.current?.clear();
              setQuery('');
            }}
            accessibilityRole="button"
            accessibilityLabel={t('searchClear')}
            hitSlop={8}
          >
            <Ionicons name="close-circle" size={19} color={p.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        style={{ flex: 1 }}
        data={found}
        keyExtractor={(r) => `${r.surah}:${r.ayah}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: insets.bottom + spacing.lg,
          gap: 12,
        }}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            {!typed ? (
              <View
                style={[
                  styles.hintCard,
                  { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p), flexDirection: row },
                ]}
              >
                <View style={[styles.hintArt, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
                  <Icon3D icon="reader" size={46} color={p.accent} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
                    {t('searchQuran')}
                  </T>
                  <T style={[styles.hintText, textAlign]}>{t('searchHint')}</T>
                </View>
              </View>
            ) : null}
            {!translation.entry ? (
              <Pressable
                onPress={() => router.push('/translations')}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.translationHint,
                  { backgroundColor: p.surfaceMuted, borderColor: p.border, flexDirection: row },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="language-outline" size={18} color={p.accent} />
                <T variant="caption" color={p.accent} style={[styles.translationHintText, textAlign, { flex: 1 }]}>
                  {t('searchTranslationHint')}
                </T>
                <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={15} color={p.accent} />
              </Pressable>
            ) : null}
            {jumpTo
              ? jumpTo.kind === 'page'
                ? jump(
                    'page',
                    'book-outline',
                    `${t('page')} ${jumpTo.number}`,
                    `${name(pageAyahs(quran.data.pages, jumpTo.number)[0]!.surah)} · ${t('modeMushaf')}`,
                    () => openPage(jumpTo.number),
                  )
                : jump(
                    'juz',
                    'layers-outline',
                    `${t('juz')} ${jumpTo.number}`,
                    `${t('page')} ${pageOf(quran.data.pages, quran.data.juzs[jumpTo.number - 1]!.surah, quran.data.juzs[jumpTo.number - 1]!.ayah)}`,
                    () => open(quran.data.juzs[jumpTo.number - 1]!.surah, quran.data.juzs[jumpTo.number - 1]!.ayah),
                  )
              : null}
            {reference
              ? jump(
                  'reference',
                  'locate-outline',
                  `${name(reference.surah)} ${reference.surah}:${reference.ayah}`,
                  t('searchGo'),
                  () => open(reference.surah, reference.ayah),
                )
              : surahs.map((s) =>
                  jump(
                    `surah-${s.number}`,
                    'search',
                    `${s.number}. ${s.nameSimple}`,
                    s.nameTranslated,
                    () => open(s.number, 1),
                  ),
                )}
            {found.length ? (
              <View style={[direction, styles.resultHead]}>
                <View style={[styles.diamond, { backgroundColor: p.accent }]} />
                <T
                  variant="caption"
                  color={p.accent}
                  accessibilityRole="header"
                  style={{ fontFamily: fonts.bold }}
                >
                  {t('searchFound')}: {found.length}
                </T>
                <View style={{ flex: 1, height: 1, backgroundColor: p.border }} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          typed && !reference && !jumpTo && !surahs.length ? (
            <View
              style={[
                styles.empty,
                { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
              ]}
            >
              <View style={[styles.emptyIcon, { backgroundColor: p.surfaceMuted }]}>
                <Icon3D icon="search" size={54} color={p.textSecondary} />
              </View>
              <T variant="title" color={p.primary} style={{ textAlign: 'center' }}>
                {t('searchNone')}
              </T>
            </View>
          ) : undefined
        }
        ListFooterComponent={found.length ? <Attribution /> : undefined}
        renderItem={({ item }) => {
          const meaning = meanings?.[item.surah - 1]?.[item.ayah - 1]?.text;
          return (
            <Pressable
              onPress={() => open(item.surah, item.ayah)}
              accessibilityRole="button"
              accessibilityLabel={`${name(item.surah)} ${item.surah}:${item.ayah}`}
              style={({ pressed }) => [
                styles.result,
                { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
                pressed && styles.pressed,
              ]}
            >
              <View style={[direction, styles.resultTop]}>
                <View style={[styles.refBadge, { backgroundColor: p.surfaceMuted, borderColor: p.border, flexDirection: row }]}>
                  <Ionicons name="book-outline" size={13} color={p.primary} />
                  <T variant="caption" color={p.primary} style={{ fontFamily: fonts.bold, fontSize: 12 }}>
                    {name(item.surah)} {item.surah}:{item.ayah}
                  </T>
                </View>
                <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={16} color={p.textSecondary} />
              </View>
              {/* Rendered exactly as stored in the verified file, not the spelling used for matching. */}
              <T
                style={{
                  fontFamily: QURAN_FONT.family,
                  fontSize: 28,
                  lineHeight: 62,
                  writingDirection: 'rtl',
                  textAlign: 'center',
                  color: p.text,
                }}
              >
                {verses[item.surah - 1]![item.ayah - 1]}
              </T>
              {meaning ? (
                <>
                  <View style={[direction, styles.resultRule]}>
                    <View style={[styles.ruleLine, { backgroundColor: p.border }]} />
                    <View style={[styles.ruleDiamond, { backgroundColor: p.accent }]} />
                    <View style={[styles.ruleLine, { backgroundColor: p.border }]} />
                  </View>
                  <T style={[{ fontSize: 14.5, lineHeight: 23 }, alignStyle, latin ? null : { fontFamily: undefined }]}>
                    {meaning}
                  </T>
                </>
              ) : null}
            </Pressable>
          );
        }}
      />
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  field: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
  },
  input: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, height: '100%', paddingVertical: 0 },
  hintCard: { alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, borderWidth: 1 },
  hintArt: { width: 58, height: 58, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  hintText: { fontSize: 13.5, lineHeight: 20 },
  translationHint: { alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 16, borderWidth: 1 },
  translationHintText: { fontSize: 12.5, lineHeight: 17 },
  jump: { alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, borderWidth: 1 },
  jumpIcon: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  goCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  resultHead: { alignItems: 'center', gap: 8, marginTop: 4 },
  diamond: { width: 6, height: 6, transform: [{ rotate: '45deg' }] },
  result: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 10 },
  resultTop: { alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  refBadge: {
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  resultRule: { alignItems: 'center', gap: 7, paddingVertical: 2 },
  ruleLine: { flex: 1, height: 1 },
  ruleDiamond: { width: 5, height: 5, transform: [{ rotate: '45deg' }] },
  empty: { alignItems: 'center', gap: 14, paddingVertical: 30, paddingHorizontal: 20, borderRadius: 24, borderWidth: 1 },
  emptyIcon: { width: 90, height: 90, borderRadius: 45, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
});
