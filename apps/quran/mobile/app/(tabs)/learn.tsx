import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { QURAN_FONT, dueHifz, hifzEntries, localDay } from '@noor/quran-content';
import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdSlot } from '../../src/ads/components';
import { JourneySky, JourneyStatusFade, withJourneyTheme } from '../../src/journey-ui';
import { useDirection } from '../../src/kit';
import { useQuran } from '../../src/quran';
import { ivoryBackground, readingPalette } from '../../src/reading-theme';
import { useStore, useT } from '../../src/store';
import {
  Eyebrow,
  Loading,
  PaletteContext,
  ProgressBar,
  StarBadge,
  T,
  TAB_BAR_SPACE,
  TextError,
  goldBackground,
  softShadow,
  usePalette,
} from '../../src/ui';

/* eslint-disable @typescript-eslint/no-require-imports -- Static assets bundled by Metro. */
const art = {
  scholar: require('../../assets/learn/scholar.png'),
  search: require('../../assets/learn/magnify.png'),
  translations: require('../../assets/learn/languages.png'),
  resources: require('../../assets/learn/volumes.png'),
  notes: require('../../assets/quran/notes.png'),
  tafsir: require('../../assets/home/surahs.png'),
  star: require('../../assets/quran/folio-star.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export default withJourneyTheme(LearnScreen);

function LearnScreen() {
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
  const insets = useSafeAreaInsets();
  const quran = useQuran();
  const hifz = useStore((s) => s.hifz);
  const remove = useStore((s) => s.removeHifzSurah);
  const position = useStore((s) => s.position) ?? { surah: 1, ayah: 1 };
  // The tab stays mounted, so the day is read again each time it is shown.
  const [today, setToday] = useState(() => localDay(new Date()));
  useFocusEffect(useCallback(() => setToday(localDay(new Date())), []));

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  const entries = hifzEntries(hifz);
  const due = dueHifz(hifz, today);
  const surahs = [...new Set(entries.map((e) => e.surah))].map((number) => ({
    ...quran.data.surahs[number - 1]!,
    planned: entries.filter((e) => e.surah === number).length,
    due: due.filter((e) => e.surah === number).length,
  }));

  const openTafsir = () => router.push({ pathname: '/tafsir', params: { surah: position.surah, ayah: position.ayah } });

  const confirmRemove = (surah: number, name: string) =>
    Alert.alert(`${t('hifzRemove')}: ${name}`, t('hifzRemoveBody'), [
      { text: t('hifzCancel'), style: 'cancel' },
      {
        text: t('hifzRemove'),
        style: 'destructive',
        onPress: () => remove(surah),
      },
    ]);

  const tools = [
    {
      icon: art.search,
      label: t('searchQuran'),
      detail: t('searchSubtitle'),
      onPress: () => router.push('/search'),
    },
    {
      icon: art.translations,
      label: t('translations'),
      detail: t('translationsSubtitle'),
      onPress: () => router.push('/translations'),
    },
    {
      icon: art.notes,
      label: t('notes'),
      detail: t('notesSubtitle'),
      onPress: () => router.push({ pathname: '/library', params: { tab: 'notes' } }),
    },
    {
      icon: art.resources,
      label: t('resources'),
      detail: t('resourcesSubtitle'),
      onPress: () => router.push('/life/resources'),
    },
  ];
  const chapter = quran.data.surahs[position.surah - 1]!;
  const verse = quran.data.verses[position.surah - 1]![position.ayah - 1]!;
  const direction = { flexDirection: row };
  const textAlign = { textAlign: align };
  const review = due.length > 0;
  const add = () => router.push('/hifz/add');
  const chevron = rtl ? 'chevron-back' : 'chevron-forward';

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <PaletteContext.Provider value={readingPalette}>
          <View style={[styles.hero, { paddingTop: insets.top + 15 }]}>
            <JourneySky />
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundImage: 'linear-gradient(to bottom, #061F2455 0%, #061F2488 50%, #061F2400 80%)' },
              ]}
            />
            <View style={[direction, styles.kicker]}>
              <T
                variant="eyebrow"
                color="#FFE2A8"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ textTransform: 'uppercase', flexShrink: 1, textAlign: 'center', letterSpacing: 1.4 }}
              >
                {t('learnSubtitle')}
              </T>
            </View>
            <T
              variant="display"
              accessibilityRole="header"
              color="#FFF8E6"
              style={[!rtl && styles.title, { textAlign: 'center' }]}
            >
              {t('learn')}
            </T>
            {entries.length ? (
              <View style={[direction, styles.heroPill]}>
                <Ionicons name="bookmarks" size={14} color="#FFD381" />
                <T
                  variant="caption"
                  color="#FFEBBF"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{ fontFamily: fonts.bold, flexShrink: 1 }}
                >
                  {rtl
                    ? `${t('surahs')} · ${surahs.length} · ${entries.length} ${t('hifzInPlan')}`
                    : `${surahs.length} ${t(surahs.length === 1 ? 'surah' : 'surahs')} · ${entries.length} ${t(entries.length === 1 ? 'ayah' : 'ayahs')} ${t('hifzInPlan')}`}
                </T>
              </View>
            ) : null}
          </View>
        </PaletteContext.Provider>

        {/* Hifz plan */}
        <View style={[styles.hifzCard, { backgroundImage: ivoryBackground }]}>
          <View style={[direction, { alignItems: 'center' }]}>
            <View style={{ flex: 1, gap: 7, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
              <View style={[direction, styles.line]}>
                <Ionicons name="bookmarks" size={14} color="#87581F" />
                <Eyebrow color="#87581F">{t('hifz')}</Eyebrow>
              </View>
              <T variant="headline" color="#143A32" style={[!rtl && styles.heading, textAlign]}>
                {!entries.length ? t('learnPlanEmptyTitle') : review ? t('hifzDue') : t('hifzDone')}
              </T>
              {review ? (
                <View style={[direction, styles.line]}>
                  <T color="#143A32" style={styles.number}>
                    {due.length}
                  </T>
                  <T variant="label" color="#425C52">
                    {t(due.length === 1 || (rtl && due.length > 10) ? 'ayah' : 'ayahs')}
                  </T>
                </View>
              ) : (
                <T variant="caption" color="#425C52" style={[styles.hint, textAlign]}>
                  {t(entries.length ? 'hifzNothingDue' : 'learnPlanHint')}
                </T>
              )}
            </View>
            <View style={styles.art}>
              {[0, 15, 30, 45, 60, 75].map((angle) => (
                <View key={angle} style={[styles.ornament, { transform: [{ rotate: `${angle}deg` }] }]} />
              ))}
              <Image accessible={false} source={art.scholar} style={styles.scholar} />
            </View>
          </View>
          <View style={[direction, styles.actions]}>
            <Pressable
              accessibilityRole="button"
              onPress={review ? () => router.push('/hifz/session') : add}
              style={({ pressed }) => [styles.button, direction, pressed && styles.pressed]}
            >
              <T variant="label" color="#FFFAED">
                {t(review ? 'hifzReview' : 'hifzAdd')}
              </T>
              <Ionicons name={review ? (rtl ? 'arrow-back' : 'arrow-forward') : 'add'} size={19} color="#FFFAED" />
            </Pressable>
            {review ? (
              <Pressable
                accessibilityRole="button"
                onPress={add}
                style={({ pressed }) => [styles.secondary, direction, pressed && styles.pressed]}
              >
                <Ionicons name="add" size={18} color="#09493F" />
                <T variant="label" color="#09493F">
                  {t('hifzAdd')}
                </T>
              </Pressable>
            ) : null}
          </View>
          {entries.length > 0 ? (
            <View style={[styles.stats, direction]}>
              <T variant="caption" color="#425C52">
                {rtl
                  ? `${t('surahs')} · ${surahs.length}`
                  : `${surahs.length} ${t(surahs.length === 1 ? 'surah' : 'surahs')}`}
              </T>
              <T variant="caption" color="#425C52">
                {rtl
                  ? `${t('hifzInPlan')} · ${entries.length}`
                  : `${entries.length} ${t(entries.length === 1 ? 'ayah' : 'ayahs')} ${t('hifzInPlan')}`}
              </T>
            </View>
          ) : null}
        </View>

        {/* Study tools */}
        <View style={[direction, styles.sectionHead]}>
          <View style={[styles.diamond, { backgroundColor: p.accent }]} />
          <T
            color={p.primary}
            style={[styles.sectionTitle, rtl && { fontFamily: fonts.bold }, textAlign]}
          >
            {t('learnTools')}
          </T>
        </View>
        <View style={{ gap: 10 }}>
          {[tools.slice(0, 2), tools.slice(2, 4)].map((pair, index) => (
            <View key={index} style={[direction, { gap: 10 }]}>
              {pair.map((tool) => (
                <Pressable
                  key={tool.label}
                  accessibilityRole="button"
                  accessibilityLabel={tool.label}
                  onPress={tool.onPress}
                  style={({ pressed }) => [
                    styles.tool,
                    { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[direction, { justifyContent: 'space-between', alignItems: 'center' }]}>
                    <View style={[styles.toolIconTile, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
                      <Image accessible={false} source={tool.icon} style={styles.toolIcon} />
                    </View>
                    <View style={[styles.toolArrow, { backgroundColor: p.surfaceMuted }]}>
                      <Ionicons name={chevron} size={15} color={p.primary} />
                    </View>
                  </View>
                  <View style={{ gap: 2 }}>
                    <T variant="label" style={[styles.toolLabel, textAlign]} numberOfLines={2}>
                      {tool.label}
                    </T>
                    <T variant="caption" secondary style={[styles.toolDetail, textAlign]} numberOfLines={2}>
                      {tool.detail}
                    </T>
                  </View>
                </Pressable>
              ))}
            </View>
          ))}
        </View>

        {/* Tafsir of the current ayah */}
        <Pressable
          accessibilityRole="button"
          onPress={openTafsir}
          style={({ pressed }) => [
            styles.tafsir,
            { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
            pressed && styles.pressed,
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: 24,
                backgroundImage: `radial-gradient(circle at 100% 0%, ${p.accent}24 0%, ${p.accent}00 55%)`,
              },
            ]}
          />
          <View style={[direction, { alignItems: 'center', gap: 12 }]}>
            <View style={[styles.tafsirIconTile, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
              <Image accessible={false} source={art.tafsir} style={{ width: 42, height: 42 }} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Eyebrow color={p.accent}>{t('studyTafsir')}</Eyebrow>
              <T
                color={p.primary}
                numberOfLines={1}
                style={[styles.tafsirTitle, rtl && { fontFamily: fonts.bold }, textAlign]}
              >
                {rtl ? chapter.nameArabic : chapter.nameSimple} · {t('ayah')} {position.ayah}
              </T>
            </View>
            <View style={[styles.chevCircle, { backgroundColor: `${p.primary}12` }]}>
              <Ionicons name={chevron} size={18} color={p.primary} />
            </View>
          </View>
          <View style={[direction, styles.tafsirRuleRow]}>
            <View style={[styles.tafsirRule, { backgroundColor: p.border }]} />
            <Image accessible={false} source={art.star} style={{ width: 18, height: 18 }} />
            <View style={[styles.tafsirRule, { backgroundColor: p.border }]} />
          </View>
          <View
            style={[
              styles.verseBox,
              {
                borderColor: p.border,
                backgroundImage: `linear-gradient(180deg, ${p.surfaceMuted}55 0%, ${p.surfaceMuted}AA 100%)`,
              },
            ]}
          >
            <T style={[styles.verse, { color: p.text }]}>{verse}</T>
          </View>
        </Pressable>

        {/* Mid page, after the tools and before the surah list. */}
        <AdSlot />

        {/* Surahs in the plan. */}
        {surahs.length ? (
          <>
            <View style={[direction, styles.sectionHead]}>
              <View style={[styles.diamond, { backgroundColor: p.accent }]} />
              <T color={p.primary} style={[styles.sectionTitle, rtl && { fontFamily: fonts.bold }, textAlign]}>
                {t('surahs')}
              </T>
            </View>
            <View
              style={[
                styles.list,
                { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
              ]}
            >
              {surahs.map((s, i) => (
                <Fragment key={s.number}>
                  {i ? (
                    <View
                      style={[
                        styles.divider,
                        { backgroundColor: p.border },
                        rtl ? { marginRight: 60 } : { marginLeft: 60 },
                      ]}
                    />
                  ) : null}
                  <View style={[styles.surahRow, { flexDirection: row }]}>
                    <StarBadge label={s.number} size={44} filled={s.due > 0} />
                    <View style={{ flex: 1, gap: 6 }}>
                      <View style={[direction, { alignItems: 'center', gap: 8 }]}>
                        <T
                          color={p.primary}
                          numberOfLines={1}
                          style={[styles.surahName, rtl && { fontFamily: fonts.bold }, textAlign, { flexShrink: 1 }]}
                        >
                          {s.nameSimple}
                        </T>
                        {s.due ? (
                          <View style={[styles.duePill, { backgroundImage: goldBackground }]}>
                            <T style={styles.duePillText}>{s.due}</T>
                          </View>
                        ) : null}
                        <View style={{ flex: 1 }} />
                        <T style={[styles.arabicSmall, { color: p.accent }]} numberOfLines={1}>
                          {s.nameArabic}
                        </T>
                      </View>
                      <ProgressBar value={s.planned / s.ayahCount} track={p.surfaceMuted} height={6} />
                      <T variant="caption" secondary style={{ fontSize: 12, textAlign: align }}>
                        {s.planned}/{s.ayahCount} {t('hifzInPlan')}
                      </T>
                    </View>
                    <Pressable
                      onPress={() => confirmRemove(s.number, s.nameSimple)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('hifzRemove')}: ${s.nameSimple}`}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.trash,
                        { backgroundColor: p.surfaceMuted },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="trash-outline" size={16} color={p.textSecondary} />
                    </Pressable>
                  </View>
                </Fragment>
              ))}
            </View>
          </>
        ) : null}

        <View style={{ alignItems: 'center', gap: 4, paddingTop: spacing.sm }}>
          <View style={[direction, { alignItems: 'center', gap: 6 }]}>
            <Ionicons name="lock-closed-outline" size={12} color={p.textSecondary} />
            <T variant="caption" secondary style={{ fontSize: 12, textAlign: align }}>
              {t('hifzLocal')}
            </T>
          </View>
          <T variant="caption" secondary style={{ fontSize: 12, textAlign: 'center' }}>
            {t('hifzLessons')}
          </T>
        </View>
      </ScrollView>
      <JourneyStatusFade />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 670,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: TAB_BAR_SPACE,
    gap: 16,
  },
  hero: {
    marginHorizontal: -spacing.md,
    alignItems: 'center',
    paddingBottom: 88,
    paddingHorizontal: spacing.md,
    backgroundColor: readingPalette.background,
    gap: 5,
  },
  kicker: { alignItems: 'center', justifyContent: 'center', marginTop: 4, paddingHorizontal: spacing.md },
  title: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 44, lineHeight: 49, letterSpacing: -1 },
  heroPill: {
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#062C30EE',
    borderWidth: 1,
    borderColor: '#E7CD923D',
    borderRadius: 22,
    paddingHorizontal: 14,
    minHeight: 33,
    marginTop: 3,
  },
  hifzCard: {
    marginTop: -70,
    padding: 18,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E9D2A2',
    backgroundColor: '#FFF9E9',
    gap: 14,
    overflow: 'hidden',
    boxShadow: '0px 8px 24px rgba(58,35,5,0.14)',
  },
  line: { alignItems: 'center', gap: 8 },
  heading: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 30, lineHeight: 35, letterSpacing: -0.85 },
  number: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 32 },
  hint: { fontSize: 14, lineHeight: 20 },
  art: { width: '42%', maxWidth: 176, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  ornament: {
    position: 'absolute',
    width: '86%',
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: 'rgba(165,102,23,0.2)',
    borderRadius: 10,
  },
  scholar: {
    width: '104%',
    height: '104%',
    shadowColor: '#3B230D',
    shadowOffset: { width: 2, height: 7 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
  },
  actions: { alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  button: {
    backgroundColor: '#09493F',
    borderRadius: 25,
    paddingHorizontal: 20,
    minHeight: 46,
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondary: { minHeight: 44, alignItems: 'center', gap: 4, paddingHorizontal: 6 },
  stats: {
    borderTopWidth: 1,
    borderTopColor: '#143A322A',
    paddingTop: 12,
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  pressed: { opacity: 0.82, transform: [{ scale: 0.975 }] },
  sectionHead: { alignItems: 'center', gap: 9, marginTop: 4 },
  diamond: { width: 7, height: 7, transform: [{ rotate: '45deg' }] },
  sectionTitle: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 26, lineHeight: 30, letterSpacing: -0.4 },
  tool: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    minHeight: 132,
    justifyContent: 'space-between',
  },
  toolIconTile: {
    width: 50,
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolIcon: { width: 42, height: 42 },
  toolArrow: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 19 },
  toolDetail: { fontSize: 12, lineHeight: 16 },
  tafsir: { padding: 16, borderRadius: 24, borderWidth: 1, gap: 13, overflow: 'hidden' },
  tafsirIconTile: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tafsirTitle: {
    fontFamily: 'CormorantGaramond_700Bold',
    fontSize: 23,
    lineHeight: 27,
    letterSpacing: -0.3,
  },
  chevCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tafsirRuleRow: { alignItems: 'center', gap: 8 },
  tafsirRule: { flex: 1, height: 1 },
  verseBox: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  verse: {
    fontFamily: QURAN_FONT.family,
    fontSize: 27,
    lineHeight: 60,
    writingDirection: 'rtl',
    textAlign: 'center',
  },
  list: { borderRadius: 24, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: 2 },
  divider: { height: 1 },
  surahRow: { alignItems: 'center', gap: spacing.md, paddingVertical: 15 },
  surahName: {
    fontFamily: 'CormorantGaramond_700Bold',
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  arabicSmall: {
    fontFamily: QURAN_FONT.family,
    fontSize: 20,
    lineHeight: 32,
    flexShrink: 1,
  },
  duePill: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  duePillText: { fontFamily: fonts.bold, fontSize: 11, color: '#1A1307' },
  trash: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
