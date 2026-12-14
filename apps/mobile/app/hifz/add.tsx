import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { isValidAyah, matchSurahs, type Surah } from '@noor/quran-content';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import { Button, Card, IconButton, Loading, StarBadge, T, TextError, usePalette } from '../../src/ui';

export default function AddToHifz() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const quran = useQuran();
  const add = useStore((s) => s.addToHifz);
  const [query, setQuery] = useState('');
  const [surah, setSurah] = useState<Surah | null>(null);
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState('1');

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  const back = () => (surah ? setSurah(null) : router.canGoBack() ? router.back() : router.replace('/learn'));
  const [first, last] = [Number(from), Number(to)];
  const valid = surah !== null && first <= last && isValidAyah(surah.number, first) && isValidAyah(surah.number, last);

  const field = (label: string, value: string, onChange: (v: string) => void) => (
    <View style={{ flex: 1, gap: 6 }}>
      <T variant="caption" secondary>
        {label}
      </T>
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        keyboardType="number-pad"
        selectTextOnFocus
        maxLength={3}
        style={[styles.input, { color: p.text, borderColor: p.border, backgroundColor: p.surface }]}
      />
    </View>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}
    >
      <View style={[styles.header, { borderBottomColor: p.border }]}>
        <IconButton icon="chevron-back" label={t('back')} onPress={back} />
        <T variant="label" style={{ flex: 1, textAlign: 'center' }}>
          {t('hifzAdd')}
        </T>
        <View style={{ width: 44 }} />
      </View>

      {surah ? (
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <T variant="headline">
            {surah.number}. {surah.nameSimple}
          </T>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            {field(t('hifzFrom'), from, setFrom)}
            {field(t('hifzTo'), to, setTo)}
          </View>
          {valid ? (
            <Button
              tone="gold"
              icon="add"
              label={`${t('hifzAdd')} (${last - first + 1})`}
              onPress={() => {
                add(surah.number, first, last);
                router.back();
              }}
            />
          ) : (
            <T variant="caption" color={p.accent} accessibilityRole="alert">
              {t('hifzRange')} (1 – {surah.ayahCount})
            </T>
          )}
        </View>
      ) : (
        <FlatList
          data={query.trim() ? matchSurahs(quran.data.surahs, query) : quran.data.surahs}
          keyExtractor={(s) => String(s.number)}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: insets.bottom + spacing.xl,
            gap: 10,
          }}
          ListHeaderComponent={
            <View style={[styles.search, { backgroundColor: p.surface, borderColor: p.border }]}>
              <Ionicons name="search" size={18} color={p.textSecondary} />
              <TextInput
                onChangeText={setQuery}
                placeholder={t('searchSurah')}
                placeholderTextColor={p.textSecondary}
                autoCorrect={false}
                style={{
                  flex: 1,
                  height: '100%',
                  color: p.text,
                  fontFamily: fonts.medium,
                }}
              />
            </View>
          }
          ListEmptyComponent={
            <T secondary style={{ textAlign: 'center' }}>
              {t('noResults')}
            </T>
          }
          renderItem={({ item }) => (
            <Card
              onPress={() => {
                setSurah(item);
                setFrom('1');
                // A whole short surah is the usual choice; a long one starts with a few ayahs.
                setTo(String(Math.min(item.ayahCount, 10)));
              }}
              accessibilityLabel={`${item.number}. ${item.nameSimple}`}
              style={styles.row}
            >
              <StarBadge label={item.number} size={40} />
              <View style={{ flex: 1 }}>
                <T variant="label">{item.nameSimple}</T>
                <T variant="caption" secondary>
                  {item.ayahCount} {t('ayahs')}
                </T>
              </View>
              <Ionicons name="chevron-forward" size={16} color={p.textSecondary} />
            </Card>
          )}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: 6,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  input: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 18,
    fontFamily: fonts.semibold,
  },
});
