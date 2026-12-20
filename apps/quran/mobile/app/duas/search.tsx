import { Icon3D } from '../../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { searchDuas } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  withDuaTheme,
  DUA_CARD,
  DUA_CHIP,
  DUA_LINE,
  DUA_MUTED,
  DuaRow,
  duaStyles,
  openDuas,
} from '../../src/dua-ui';
import { fill } from '../../src/i18n-life';
import { useStore, useT } from '../../src/store';
import { T, usePalette } from '../../src/ui';

const SUGGESTIONS = {
  en: ['sleep', 'rain', 'travel', 'forgiveness', 'eating', 'sick', 'anxiety', 'knowledge', 'home', 'anger'],
  ar: ['النوم', 'المطر', 'السفر', 'الاستغفار', 'الطعام', 'المريض', 'الهم', 'العلم', 'المنزل', 'الغضب'],
};

export default withDuaTheme(DuaSearch, false);
function DuaSearch() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const language = useStore((s) => s.language);
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchDuas(query), [query]);
  const rtl = language === 'ar';
  const back = () => (router.canGoBack() ? router.back() : router.replace('/duas'));

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <View style={[styles.header, rtl && styles.rtl]}>
        <Pressable
          onPress={back}
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          style={({ pressed }) => [styles.back, pressed && duaStyles.pressed]}
        >
          <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={22} color="#103D35" />
        </Pressable>
        <View style={[styles.field, rtl && styles.rtl]}>
          <Icon3D icon="search" size={28} color={DUA_MUTED} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder={t('duasSearch')}
            placeholderTextColor={DUA_MUTED}
            returnKeyType="search"
            autoCorrect={false}
            style={[styles.input, { textAlign: rtl ? 'right' : 'left' }]}
            accessibilityLabel={t('duasSearch')}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel={t('close')}>
              <Ionicons name="close-circle" size={18} color={DUA_MUTED} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {query.trim() ? (
        <FlatList
          data={results}
          keyExtractor={(d) => d.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: spacing.md, gap: 10, paddingBottom: insets.bottom + spacing.xl }}
          ListHeaderComponent={
            results.length ? (
              <T variant="caption" color={DUA_MUTED} style={{ marginBottom: 2 }}>
                {fill(t('duasResults'), { n: results.length })}
              </T>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon3D icon="search" size={60} color={DUA_MUTED} />
              <T color={DUA_MUTED} style={{ textAlign: 'center' }}>
                {t('duasNoResults')}
              </T>
            </View>
          }
          renderItem={({ item, index }) => (
            <DuaRow
              dua={item}
              onPress={() =>
                openDuas(
                  results.map((d) => d.id),
                  index,
                  query.trim(),
                )
              }
            />
          )}
        />
      ) : (
        <View style={{ padding: spacing.md, gap: 12 }}>
          <View style={[styles.chips, rtl && styles.rtlWrap]}>
            {SUGGESTIONS[language].map((s) => (
              <Pressable
                key={s}
                onPress={() => setQuery(s)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.chip, pressed && duaStyles.pressed]}
              >
                <Ionicons name="trending-up" size={13} color={DUA_MUTED} />
                <T variant="caption" color="#103D35" style={{ fontFamily: fonts.semibold }}>
                  {s}
                </T>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rtl: { flexDirection: 'row-reverse' },
  rtlWrap: { flexDirection: 'row-reverse' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  back: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DUA_CHIP,
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: DUA_CARD,
    borderWidth: 1,
    borderColor: DUA_LINE,
  },
  input: { flex: 1, color: '#103D35', fontFamily: fonts.semibold, fontSize: 15, paddingVertical: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: DUA_CARD,
    borderWidth: 1,
    borderColor: DUA_LINE,
  },
  empty: { alignItems: 'center', gap: 10, paddingTop: 60 },
});
