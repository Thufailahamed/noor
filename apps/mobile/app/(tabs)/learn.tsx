import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, dueHifz, hifzEntries, localDay } from '@noor/quran-content';
import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DARK_INK, useDirection } from '../../src/kit';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import {
  Loading,
  Pattern,
  ProgressBar,
  ScreenHeader,
  SectionTitle,
  StarBadge,
  T,
  TAB_BAR_SPACE,
  TextError,
  goldBackground,
  heroBackground,
  softShadow,
  usePalette,
  type IconName,
} from '../../src/ui';
import { AdSlot } from '../../src/ads/components';

export default function Learn() {
  const t = useT();
  const p = usePalette();
  const { row } = useDirection();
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
  const current = quran.data.surahs[position.surah - 1];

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

  const tools: { key: string; icon: IconName; label: string; onPress: () => void }[] = [
    { key: 'search', icon: 'search', label: t('searchQuran'), onPress: () => router.push('/search') },
    { key: 'translations', icon: 'language-outline', label: t('translations'), onPress: () => router.push('/translations') },
    { key: 'resources', icon: 'library-outline', label: t('resources'), onPress: () => router.push('/life/resources') },
  ];

  return (
    <ScrollView
      style={{ backgroundColor: p.background }}
      contentContainerStyle={{
        paddingTop: insets.top,
        paddingBottom: TAB_BAR_SPACE,
      }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader eyebrow={t('learnSubtitle')} title={t('learn')} />
      <View style={{ paddingHorizontal: spacing.md, gap: spacing.md }}>
        {/* Hifz hero: what is due today, and the plan at a glance. */}
        <View
          style={[
            styles.hero,
            {
              backgroundColor: p.heroFrom,
              backgroundImage: heroBackground(p),
              boxShadow: '0px 18px 40px rgba(10, 49, 39, 0.35)',
            },
          ]}
        >
          <Pattern />
          <View style={[styles.heroTag, { flexDirection: row }]}>
            <Ionicons name="bookmarks-outline" size={13} color={p.accentSoft} />
            <T variant="eyebrow" color={p.accentSoft} style={{ textTransform: 'uppercase' }}>
              {t('hifz')}
            </T>
          </View>

          {entries.length ? (
            <>
              <View style={[styles.heroMain, { flexDirection: row }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="caption" color={p.onHeroSecondary}>
                    {t('hifzDue')}
                  </T>
                  <View style={{ flexDirection: row, alignItems: 'baseline', gap: 8 }}>
                    <T style={styles.heroCount} color={p.onHero}>
                      {due.length}
                    </T>
                    <T variant="label" color={p.accentSoft}>
                      {t('ayahs')}
                    </T>
                  </View>
                  {!due.length ? (
                    <T variant="caption" color={p.onHeroSecondary}>
                      {t('hifzNothingDue')}
                    </T>
                  ) : null}
                </View>
                <View style={styles.heroStar}>
                  <StarBadge size={84} color="rgba(229, 208, 172, 0.55)" />
                  <View style={StyleSheet.absoluteFill}>
                    <View style={styles.heroStarInner}>
                      <Ionicons name={due.length ? 'flame' : 'checkmark'} size={26} color={p.accentSoft} />
                    </View>
                  </View>
                </View>
              </View>

              <View style={[styles.stats, { flexDirection: row }]}>
                <Stat value={surahs.length} label={t('surahs')} />
                <View style={styles.statRule} />
                <Stat value={entries.length} label={t('hifzInPlan')} />
                <View style={styles.statRule} />
                <Stat value={due.length} label={t('hifzDue')} />
              </View>
            </>
          ) : (
            <View style={{ gap: 6, marginTop: spacing.md }}>
              <T variant="headline" color={p.onHero}>
                {t('learnPlanEmptyTitle')}
              </T>
              <T variant="caption" color={p.onHeroSecondary}>
                {t('hifzEmpty')}
              </T>
            </View>
          )}

          <View style={{ gap: 10, marginTop: spacing.lg }}>
            {due.length ? (
              <HeroButton gold label={t('hifzReview')} icon="arrow-forward" onPress={() => router.push('/hifz/session')} />
            ) : null}
            <HeroButton gold={!due.length} label={t('hifzAdd')} icon="add" onPress={() => router.push('/hifz/add')} />
          </View>
        </View>

        {/* Featured AI study card. */}
        <Pressable
          onPress={openTafsir}
          accessibilityRole="button"
          accessibilityLabel={`${t('studyAi')}, ${t('learnContinue')} ${position.surah}:${position.ayah}`}
          style={({ pressed }) => [
            styles.aiCard,
            { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
            pressed && styles.pressed,
          ]}
        >
          <View style={[styles.aiGlow, { backgroundImage: goldBackground }]} />
          <View style={{ flexDirection: row, alignItems: 'center', gap: spacing.md }}>
            <View style={[styles.aiIcon, { backgroundImage: goldBackground }]}>
              <Ionicons name="sparkles" size={22} color={DARK_INK} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="title">{t('studyAi')}</T>
              <T variant="caption" secondary numberOfLines={2}>
                {t('studyExplainBody')}
              </T>
            </View>
          </View>
          <View style={[styles.aiFooter, { flexDirection: row, borderTopColor: p.border }]}>
            <View style={{ flex: 1 }}>
              <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
                {t('learnContinue')}
              </T>
              <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
                <T variant="label">
                  {current?.nameSimple ?? ''} · {position.surah}:{position.ayah}
                </T>
                {current?.nameArabic ? (
                  <T style={[styles.arabicSmall, { color: p.accent }]} numberOfLines={1}>
                    {current.nameArabic}
                  </T>
                ) : null}
              </View>
            </View>
            <View style={[styles.circleArrow, { backgroundColor: p.primary }]}>
              <Ionicons name="arrow-forward" size={18} color={p.onPrimary} />
            </View>
          </View>
        </Pressable>

        {/* Secondary tools. */}
        <SectionTitle title={t('learnTools')} />
        <View style={{ flexDirection: row, gap: 10 }}>
          {tools.map((tool) => (
            <Pressable
              key={tool.key}
              onPress={tool.onPress}
              accessibilityRole="button"
              accessibilityLabel={tool.label}
              style={({ pressed }) => [
                styles.tool,
                { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.toolIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
                <Ionicons name={tool.icon} size={20} color={p.primary} />
              </View>
              <T variant="caption" numberOfLines={2} style={{ textAlign: 'center', fontFamily: fonts.semibold, color: p.text }}>
                {tool.label}
              </T>
            </Pressable>
          ))}
        </View>

        {/* Mid page, after the tools and before the surah list. */}
        <AdSlot />

        {/* Surahs in the plan. */}
        {surahs.length ? (
          <>
            <SectionTitle title={t('surahs')} />
            <View style={[styles.list, { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) }]}>
              {surahs.map((s, i) => (
                <Fragment key={s.number}>
                  {i ? <View style={[styles.divider, { backgroundColor: p.border }]} /> : null}
                  <View style={[styles.surahRow, { flexDirection: row }]}>
                    <StarBadge label={s.number} size={42} filled={s.due > 0} />
                    <View style={{ flex: 1, gap: 6 }}>
                      <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
                        <T variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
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
                      <ProgressBar value={s.planned / s.ayahCount} track={p.surfaceMuted} fill={p.accent} height={5} />
                      <T variant="caption" secondary style={{ fontSize: 12 }}>
                        {s.planned}/{s.ayahCount} {t('hifzInPlan')}
                      </T>
                    </View>
                    <Pressable
                      onPress={() => confirmRemove(s.number, s.nameSimple)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('hifzRemove')}: ${s.nameSimple}`}
                      hitSlop={10}
                      style={({ pressed }) => [styles.trash, { backgroundColor: p.surfaceMuted }, pressed && styles.pressed]}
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
          <View style={{ flexDirection: row, alignItems: 'center', gap: 6 }}>
            <Ionicons name="lock-closed-outline" size={12} color={p.textSecondary} />
            <T variant="caption" secondary style={{ fontSize: 12 }}>
              {t('hifzLocal')}
            </T>
          </View>
          <T variant="caption" secondary style={{ fontSize: 12, textAlign: 'center' }}>
            {t('studyNoChat')} {t('hifzLessons')}
          </T>
        </View>
      </View>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T variant="title" color={p.onHero}>
        {value}
      </T>
      <T variant="caption" color={p.onHeroSecondary} numberOfLines={1} style={{ fontSize: 11 }}>
        {label}
      </T>
    </View>
  );
}

function HeroButton({ label, icon, onPress, gold }: { label: string; icon: IconName; onPress: () => void; gold?: boolean }) {
  const p = usePalette();
  const fg = gold ? DARK_INK : p.onHero;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.heroButton,
        gold
          ? { backgroundImage: goldBackground, boxShadow: '0px 10px 24px rgba(193, 154, 89, 0.35)' }
          : { backgroundColor: 'rgba(249, 244, 236, 0.08)', borderWidth: 1, borderColor: 'rgba(229, 208, 172, 0.28)' },
        pressed && styles.pressed,
      ]}
    >
      <T variant="label" color={fg}>
        {label}
      </T>
      <Ionicons name={icon} size={18} color={fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  heroTag: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(249, 244, 236, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.22)',
  },
  heroMain: {
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.md,
  },
  heroCount: {
    fontFamily: fonts.displayBold,
    fontSize: 52,
    lineHeight: 60,
  },
  heroStar: { width: 84, height: 84 },
  heroStarInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stats: {
    marginTop: spacing.lg,
    paddingVertical: 14,
    borderRadius: radius.md,
    backgroundColor: 'rgba(249, 244, 236, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.16)',
    alignItems: 'center',
  },
  statRule: { width: 1, height: 28, backgroundColor: 'rgba(229, 208, 172, 0.2)' },
  heroButton: {
    height: 54,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  aiCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md + 2,
    overflow: 'hidden',
  },
  aiGlow: {
    position: 'absolute',
    top: -70,
    right: -70,
    width: 160,
    height: 160,
    borderRadius: 80,
    opacity: 0.14,
  },
  aiIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 8px 18px rgba(193, 154, 89, 0.35)',
  },
  aiFooter: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    alignItems: 'center',
    gap: spacing.md,
  },
  circleArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arabicSmall: {
    fontFamily: QURAN_FONT.family,
    fontSize: 18,
    lineHeight: 30,
    flexShrink: 1,
  },
  tool: {
    flex: 1,
    minHeight: 108,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 14,
  },
  toolIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  divider: { height: 1, marginLeft: 58 },
  surahRow: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 14,
  },
  duePill: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  duePillText: { fontFamily: fonts.bold, fontSize: 11, color: DARK_INK },
  trash: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
