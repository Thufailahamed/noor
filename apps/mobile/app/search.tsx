import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, matchSurahs, pageAyahs, pageOf, parseJump, parseReference, searchAyahs, searchIndex } from '@noor/quran-content';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useArabicSearchIndex, useQuran } from '../src/quran';
import { openPage, openReader } from '../src/reader';
import { useT } from '../src/store';
import { useTranslation } from '../src/translations';
import { Attribution, Card, IconButton, Loading, T, TextError, usePalette } from '../src/ui';

export default function Search() {
  const t = useT();
  const p = usePalette();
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

  const back = () => (router.canGoBack() ? router.back() : router.replace('/quran'));
  const open = (surah: number, ayah: number) => openReader({ surah, ayah }, quran.data?.pages);

  if (quran.isError || arabic.isError) {
    return <TextError onRetry={() => void Promise.all([quran.refetch(), arabic.refetch()])} />;
  }
  if (!quran.data || !arabic.data) return <Loading />;

  const { verses } = quran.data;
  const name = (surah: number) => quran.data.surahs[surah - 1]!.nameSimple;
  const latin = translation.entry && ['en', 'fr', 'es', 'pt', 'de', 'tr', 'id', 'sw', 'ha'].includes(translation.entry.language);
  const align = translation.entry?.direction === 'rtl' ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : null;
  const typed = wanted.trim().length > 0;

  const jump = (title: string, detail: string, onPress: () => void) => (
    <Card key={title} onPress={onPress} accessibilityLabel={`${title}, ${detail}`} style={styles.jump}>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="label">{title}</T>
        <T variant="caption" secondary>
          {detail}
        </T>
      </View>
      <Ionicons name="arrow-forward" size={18} color={p.accent} />
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <View style={[styles.header, { borderBottomColor: p.border }]}>
        <IconButton icon="chevron-back" label={t('back')} onPress={back} />
        <View style={[styles.field, { backgroundColor: p.surface, borderColor: p.border }]}>
          <Ionicons name="search" size={18} color={p.textSecondary} />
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
            style={[styles.input, { color: p.text }]}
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
              <Ionicons name="close-circle" size={18} color={p.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        data={found}
        keyExtractor={(r) => `${r.surah}:${r.ayah}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          padding: spacing.md,
          paddingBottom: insets.bottom + spacing.xl,
          gap: 10,
        }}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            {!typed ? (
              <T secondary style={{ textAlign: 'center' }}>
                {t('searchHint')}
              </T>
            ) : null}
            {!translation.entry ? (
              <Pressable onPress={() => router.push('/translations')} accessibilityRole="button" style={styles.add}>
                <T variant="caption" color={p.accent} style={{ textAlign: 'center' }}>
                  {t('searchTranslationHint')}
                </T>
              </Pressable>
            ) : null}
            {jumpTo
              ? jumpTo.kind === 'page'
                ? jump(`${t('page')} ${jumpTo.number}`, `${name(pageAyahs(quran.data.pages, jumpTo.number)[0]!.surah)} · ${t('modeMushaf')}`, () => openPage(jumpTo.number))
                : jump(`${t('juz')} ${jumpTo.number}`, `${t('page')} ${pageOf(quran.data.pages, quran.data.juzs[jumpTo.number - 1]!.surah, quran.data.juzs[jumpTo.number - 1]!.ayah)}`, () =>
                    open(quran.data.juzs[jumpTo.number - 1]!.surah, quran.data.juzs[jumpTo.number - 1]!.ayah),
                  )
              : null}
            {reference
              ? jump(`${name(reference.surah)} ${reference.surah}:${reference.ayah}`, t('searchGo'), () =>
                  open(reference.surah, reference.ayah),
                )
              : surahs.map((s) => jump(`${s.number}. ${s.nameSimple}`, s.nameTranslated, () => open(s.number, 1)))}
            {found.length ? (
              <T variant="caption" secondary accessibilityRole="header">
                {t('searchFound')}: {found.length}
              </T>
            ) : typed && !reference && !jumpTo && !surahs.length ? (
              <T secondary style={{ textAlign: 'center', paddingVertical: spacing.xl }}>
                {t('searchNone')}
              </T>
            ) : null}
          </View>
        }
        ListFooterComponent={found.length ? <Attribution /> : undefined}
        renderItem={({ item }) => {
          const meaning = meanings?.[item.surah - 1]?.[item.ayah - 1]?.text;
          return (
            <Card onPress={() => open(item.surah, item.ayah)} style={{ gap: 8 }}>
              <T variant="caption" secondary style={{ fontFamily: fonts.semibold }}>
                {name(item.surah)} {item.surah}:{item.ayah}
              </T>
              {/* Rendered exactly as stored in the verified file, not the spelling used for matching. */}
              <T
                variant="arabic"
                style={{
                  fontFamily: QURAN_FONT.family,
                  writingDirection: 'rtl',
                  textAlign: 'right',
                }}
              >
                {verses[item.surah - 1]![item.ayah - 1]}
              </T>
              {meaning ? <T style={[align, latin ? null : { fontFamily: undefined }]}>{meaning}</T> : null}
            </Card>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: 6,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 15, height: '100%' },
  jump: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  add: { paddingVertical: 4 },
});
