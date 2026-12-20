import { withJourneyTheme, JourneyPage } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { ALLAH_NAMES, ALLAH_NAMES_SOURCES } from '@noor/lifestyle';
import { Link } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { searchAllahNames } from '../../src/allah-names';
import { fill } from '../../src/i18n-life';
import { Note, useDirection } from '../../src/kit';
import { useStore, useT } from '../../src/store';
import { T, usePalette } from '../../src/ui';

export default withJourneyTheme(AllahNames);
function AllahNames() {
  const t = useT();
  const p = usePalette();
  const { row, align, rtl } = useDirection();
  const language = useStore((s) => s.language);
  const insets = useSafeAreaInsets();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const searching = query.trim().length > 0;
  const names = useMemo(() => searchAllahNames(query), [query]);
  const number = useMemo(() => new Intl.NumberFormat(language === 'ar' ? 'ar-u-nu-arab' : 'en'), [language]);
  const references = [
    { label: t('allahNamesQuran'), href: '/surah/7?ayah=180' },
    { label: t('allahNamesHadith'), href: ALLAH_NAMES_SOURCES.hadith },
    { label: t('allahNamesList'), href: ALLAH_NAMES_SOURCES.list },
  ] as const;
  const card = [styles.card, { backgroundColor: p.surface, borderColor: p.border }];

  return (
    <JourneyPage illustration="names" title={t('allahNames')} fallback="/life" scroll={false}>
      <View style={[styles.search, { flexDirection: row, backgroundColor: p.surface, borderColor: p.border }]}>
        <Ionicons
          name="search-outline"
          size={19}
          color={p.textSecondary}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <TextInput
          ref={input}
          onChangeText={setQuery}
          placeholder={t('allahNamesSearch')}
          placeholderTextColor={p.textSecondary}
          accessibilityLabel={t('allahNamesSearch')}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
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
            style={styles.clear}
          >
            <Ionicons name="close-circle" size={19} color={p.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <FlatList
        data={names}
        keyExtractor={(item) => String(item.number)}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.lg }]}
        ListHeaderComponent={
          searching ? (
            <T variant="caption" secondary accessibilityLiveRegion="polite" style={{ textAlign: align }}>
              {fill(t('allahNamesResults'), {
                n: number.format(names.length),
                total: number.format(ALLAH_NAMES.length),
              })}
            </T>
          ) : (
            <View style={[card, styles.intro]}>
              <T style={{ textAlign: align }}>{t('allahNamesIntro')}</T>
              <View style={[styles.references, { flexDirection: row }]}>
                {references.map(({ label, href }) => (
                  <Link key={href} href={href} asChild>
                    <Pressable accessibilityRole="link" style={styles.reference}>
                      <T variant="caption" color={p.primary} style={styles.referenceLabel}>
                        {label}
                      </T>
                    </Pressable>
                  </Link>
                ))}
              </View>
              <Note>{t('allahNamesReview')}</Note>
            </View>
          )
        }
        ListEmptyComponent={
          <View style={card}>
            <T secondary style={{ textAlign: align }}>
              {t('allahNamesEmpty')}
            </T>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[card, styles.nameCard]}>
            <View style={[styles.nameHeading, { flexDirection: row }]}>
              <T variant="caption" color={p.primary} style={[styles.number, { backgroundColor: p.surfaceMuted }]}>
                {number.format(item.number)}
              </T>
              <T
                variant="arabic"
                accessibilityRole="header"
                accessibilityLanguage="ar"
                color={p.primary}
                style={styles.arabic}
              >
                {item.arabic}
              </T>
            </View>
            <T
              variant="label"
              color={p.primary}
              style={{
                textAlign: align,
                writingDirection: 'ltr',
                fontFamily: 'CormorantGaramond_700Bold',
                fontSize: 25,
                lineHeight: 29,
              }}
            >
              {item.transliteration}
            </T>
            {!rtl ? <T variant="label">{item.translation}</T> : null}
            <T secondary style={{ textAlign: align }}>
              {item.meaning[language]}
            </T>
          </View>
        )}
      />
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  search: {
    alignItems: 'center',
    minHeight: 48,

    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  input: { flex: 1, minHeight: 46, fontFamily: fonts.medium, fontSize: 16 },
  clear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  list: { gap: 12 },
  card: { padding: spacing.md, borderWidth: 1, borderRadius: radius.lg },
  intro: { gap: spacing.sm },
  references: { flexWrap: 'wrap', columnGap: spacing.md },
  reference: { minHeight: 44, justifyContent: 'center' },
  referenceLabel: { textDecorationLine: 'underline' },
  nameCard: { gap: 6, borderRadius: 22, borderTopColor: '#D5AE67', borderTopWidth: 2 },
  nameHeading: { alignItems: 'flex-start', gap: spacing.sm },
  number: {
    minWidth: 32,
    paddingHorizontal: spacing.xs,
    paddingVertical: 4,
    borderRadius: radius.pill,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontVariant: ['tabular-nums'],
  },
  arabic: { flex: 1, textAlign: 'right', writingDirection: 'rtl', lineHeight: 53 },
});
