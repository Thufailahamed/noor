import { JourneyPage, withJourneyTheme } from '../../src/journey-ui';
import { Note, useDirection } from '../../src/kit';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { QURAN_FONT, isValidAyah, matchSurahs, type Surah } from '@noor/quran-content';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon3D } from '../../src/icon-3d';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import { Loading, StarBadge, T, TextError, goldBackground, softShadow, usePalette } from '../../src/ui';

export default withJourneyTheme(AddToHifz);

function AddToHifz() {
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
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
  const count = valid ? last - first + 1 : 0;
  const textAlign = { textAlign: align };
  const direction = { flexDirection: row };
  const chevron = rtl ? 'chevron-back' : 'chevron-forward';

  const select = (item: Surah) => {
    setSurah(item);
    setFrom('1');
    // A whole short surah is the usual choice; a long one starts with a few ayahs.
    setTo(String(Math.min(item.ayahCount, 10)));
  };

  const field = (label: string, value: string, onChange: (v: string) => void) => (
    <View style={{ flex: 1, gap: 6 }}>
      <T variant="eyebrow" color={p.accent} style={[textAlign, { textTransform: 'uppercase' }]}>
        {label}
      </T>
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        keyboardType="number-pad"
        selectTextOnFocus
        maxLength={3}
        style={[
          styles.input,
          { color: p.primary, borderColor: p.border, backgroundColor: p.surface, boxShadow: softShadow(p) },
        ]}
      />
    </View>
  );

  if (surah) {
    return (
      <JourneyPage
        illustration="school"
        eyebrow={t('hifz')}
        title={t('hifzAdd')}
        fallback="/learn"
        onBack={back}
        scroll={false}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 14, paddingBottom: insets.bottom + spacing.lg }}
          >
            <View
              style={[
                styles.surahHero,
                { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
              ]}
            >
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    borderRadius: 24,
                    backgroundImage: `radial-gradient(circle at 100% 0%, ${p.accent}26 0%, ${p.accent}00 58%)`,
                  },
                ]}
              />
              <View style={[direction, { alignItems: 'center', gap: 12 }]}>
                <StarBadge label={surah.number} size={58} filled />
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
                    {t('surah')}
                  </T>
                  <T
                    color={p.primary}
                    numberOfLines={1}
                    style={[styles.surahHeroName, rtl && { fontFamily: fonts.bold }, textAlign]}
                  >
                    {surah.nameSimple}
                  </T>
                  <T variant="caption" secondary style={textAlign}>
                    {surah.ayahCount} {t('ayahs')} · {t(surah.revelationPlace === 'Meccan' ? 'meccan' : 'medinan')}
                  </T>
                </View>
                <T style={styles.arabicName} numberOfLines={1}>
                  {surah.nameArabic}
                </T>
              </View>
            </View>

            <View style={[direction, { gap: 10, alignItems: 'flex-end' }]}>
              {field(t('hifzFrom'), from, setFrom)}
              <View style={[styles.between, { backgroundColor: p.surfaceMuted }]}>
                <Ionicons name={rtl ? 'arrow-back' : 'arrow-forward'} size={16} color={p.accent} />
              </View>
              {field(t('hifzTo'), to, setTo)}
            </View>

            {valid ? (
              <View style={[direction, styles.selection]}>
                <View style={[styles.diamond, { backgroundColor: p.accent }]} />
                <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                  {count} {t(count === 1 ? 'ayah' : 'ayahs')}
                </T>
                <View style={[styles.diamond, { backgroundColor: p.accent }]} />
              </View>
            ) : (
              <T variant="caption" color={p.accent} accessibilityRole="alert" style={textAlign}>
                {t('hifzRange')} (1 – {surah.ayahCount})
              </T>
            )}

            <Pressable
              disabled={!valid}
              onPress={() => {
                if (!valid) return;
                add(surah.number, first, last);
                router.back();
              }}
              accessibilityRole="button"
              accessibilityLabel={`${t('hifzAdd')}${valid ? ` (${count})` : ''}`}
              style={({ pressed }) => [
                styles.cta,
                direction,
                valid
                  ? {
                      backgroundImage: goldBackground,
                      boxShadow: '0px 6px 18px rgba(93,58,14,0.22)',
                    }
                  : { backgroundColor: p.surfaceMuted, borderColor: p.border, borderWidth: 1 },
                pressed && valid && styles.pressed,
              ]}
            >
              <Ionicons name="add-circle-outline" size={20} color={valid ? '#1A1307' : p.textSecondary} />
              <T variant="label" color={valid ? '#1A1307' : p.textSecondary}>
                {t('hifzAdd')}
                {valid ? ` (${count})` : ''}
              </T>
            </Pressable>

            <Note icon="phone-portrait-outline">{t('hifzLocal')}</Note>
          </ScrollView>
        </KeyboardAvoidingView>
      </JourneyPage>
    );
  }

  const list = query.trim() ? matchSurahs(quran.data.surahs, query) : quran.data.surahs;

  return (
    <JourneyPage
      illustration="school"
      eyebrow={t('hifz')}
      title={t('hifzAdd')}
      fallback="/learn"
      onBack={back}
      scroll={false}
    >
      <View
        style={[
          styles.search,
          { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p), flexDirection: row },
        ]}
      >
        <Icon3D icon="search" size={25} color={p.textSecondary} />
        <TextInput
          onChangeText={setQuery}
          placeholder={t('searchSurah')}
          placeholderTextColor={p.textSecondary}
          accessibilityLabel={t('searchSurah')}
          autoCorrect={false}
          style={[styles.searchInput, { color: p.text, textAlign: align }]}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel={t('searchClear')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={p.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <FlatList
        style={{ flex: 1 }}
        data={list}
        keyExtractor={(s) => String(s.number)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.lg, gap: 10 }}
        ListEmptyComponent={
          <View style={[styles.empty, { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) }]}>
            <View style={[styles.emptyIcon, { backgroundColor: p.surfaceMuted }]}>
              <Icon3D icon="search" size={50} color={p.textSecondary} />
            </View>
            <T variant="title" color={p.primary} style={{ textAlign: 'center' }}>
              {t('noResults')}
            </T>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => select(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.number}. ${item.nameSimple}, ${item.ayahCount} ${t('ayahs')}`}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p), flexDirection: row },
              pressed && styles.pressed,
            ]}
          >
            <StarBadge label={item.number} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <T
                color={p.primary}
                numberOfLines={1}
                style={[styles.surahName, rtl && { fontFamily: fonts.bold }, textAlign]}
              >
                {item.nameSimple}
              </T>
              <T variant="caption" secondary style={textAlign}>
                {item.ayahCount} {t('ayahs')} · {t(item.revelationPlace === 'Meccan' ? 'meccan' : 'medinan')}
              </T>
            </View>
            <View style={[styles.rowArrow, { backgroundColor: p.surfaceMuted }]}>
              <Ionicons name={chevron} size={16} color={p.primary} />
            </View>
          </Pressable>
        )}
      />
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  search: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, height: '100%', paddingVertical: 0 },
  row: { alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, borderWidth: 1 },
  surahName: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 23, lineHeight: 27, letterSpacing: -0.2 },
  rowArrow: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  surahHero: { borderRadius: 24, borderWidth: 1, padding: 16, overflow: 'hidden' },
  surahHeroName: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 27, lineHeight: 31, letterSpacing: -0.4 },
  arabicName: {
    fontFamily: QURAN_FONT.family,
    fontSize: 26,
    lineHeight: 50,
    color: '#946324',
    flexShrink: 1,
  },
  input: {
    height: 58,
    borderRadius: 18,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 22,
    fontFamily: fonts.extrabold,
    paddingVertical: 0,
  },
  between: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  selection: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  diamond: { width: 6, height: 6, transform: [{ rotate: '45deg' }] },
  cta: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 20,
  },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 28, paddingHorizontal: 20, borderRadius: 24, borderWidth: 1 },
  emptyIcon: { width: 86, height: 86, borderRadius: 43, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
});
