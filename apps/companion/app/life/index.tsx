import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '../../src/design';
import { eventsOn, fastingStatus, ramadanPhase } from '@noor/lifestyle';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AdSlot } from '../../src/ads/components';
import type { StringKey } from '../../src/i18n';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { Pill, SubScreen, useDirection } from '../../src/kit';
import { hijriLabel, placeDay, useHijri, useHijriToday, useNow, usePrayerDay, usePrayerWindow, useRamadan } from '../../src/life';
import { NextPrayerHero, NoPlace, PrayerRows, usePlaceName } from '../../src/life-ui';
import { useStore, useT } from '../../src/store';
import { Card, heroBackground, SectionTitle, softShadow, T, usePalette, type IconName } from '../../src/ui';

// Every tool on this tab, shown together near the top.
const TOOLS: { icon: IconName; title: StringKey; href: Href }[] = [
  { icon: 'time-outline', title: 'prayerTimes', href: '/life/prayer' },
  { icon: 'compass-outline', title: 'qibla', href: '/life/qibla' },
  { icon: 'hand-left-outline', title: 'adhkar', href: '/life/adhkar' },
  { icon: 'ellipse-outline', title: 'tasbih', href: '/life/tasbih' },
  { icon: 'sparkles-outline', title: 'allahNames', href: '/life/allah-names' },
  { icon: 'calendar-outline', title: 'calendar', href: '/life/calendar' },
  { icon: 'moon-outline', title: 'timetable', href: '/life/ramadan' },
  { icon: 'restaurant-outline', title: 'fasting', href: '/life/fasting' },
  { icon: 'library-outline', title: 'resources', href: '/life/resources' },
  { icon: 'location-outline', title: 'prayerSettingsShort', href: '/life/settings' },
];

export default function Life() {
  const t = useT();
  const p = usePalette();
  const { row, align, rtl } = useDirection();
  const chevron = rtl ? 'chevron-back' : 'chevron-forward';
  const now = useNow(1000);
  const place = useStore((s) => s.place);
  const language = useStore((s) => s.language);
  const convert = useHijri();
  const day = placeDay(place, now);
  // The Hijri date turns over at Maghrib; fasting and events still follow the civil day.
  const hijriToday = useHijriToday(now);
  const times = usePrayerDay(day);
  const window = usePrayerWindow(now);
  const placeName = usePlaceName();
  const ramadan = useRamadan(day);
  const phase = ramadanPhase(ramadan, day);
  const hijri = convert(day);
  const events = eventsOn(hijri);
  const fast = fastingStatus(day, hijri);

  const position = useStore((s) => s.position) ?? { surah: 1, ayah: 1 };
  const tools = (
    <>
      <SectionTitle title={t('lifeTools')} />
      <View style={[styles.toolsCard, { backgroundColor: p.surfaceElevated, borderColor: p.border, flexDirection: row }]}>
        {TOOLS.map((tool) => (
          <Pressable
            key={tool.title}
            onPress={() => router.push(tool.href)}
            accessibilityRole="button"
            accessibilityLabel={t(tool.title)}
            style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
          >
            <View style={[styles.toolIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
              <Ionicons name={tool.icon} size={22} color={p.primary} />
            </View>
            <T variant="caption" numberOfLines={2} style={{ textAlign: 'center', fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15 }}>
              {t(tool.title)}
            </T>
          </Pressable>
        ))}
      </View>
    </>
  );

  return (
    <SubScreen title={t('life')} fallback="/home">
      {window && times ? <NextPrayerHero now={now} next={window.next} current={window.current} subtitle={placeName} /> : null}

      <Pressable
        onPress={() => router.push('/life/calendar')}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.dateCard,
          { flexDirection: row, backgroundColor: p.surfaceElevated, borderColor: p.border, boxShadow: softShadow(p) },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.dateIcon, { backgroundColor: p.heroFrom, backgroundImage: heroBackground(p) }]}>
          <Ionicons name="moon" size={20} color={p.accentSoft} />
        </View>
        <View style={{ flex: 1, alignItems: rtl ? 'flex-end' : 'flex-start', gap: 1 }}>
          <T variant="headline" style={[styles.hijri, { textAlign: align }]}>
            {hijriLabel(convert, hijriToday, language)}
          </T>
          <T variant="caption" secondary style={{ textAlign: align }}>
            {events.length > 0
              ? events.map((e) => e[language].name).join(' · ')
              : fast.recommended.length > 0
                ? fill(t('fastingRecommended'), {
                    reasons: fast.recommended.map((r) => t(`fastingReason_${r}` as StringKey)).join(', '),
                  })
                : formatDay(day, language, { weekday: 'long', day: 'numeric', month: 'long' })}
          </T>
          {phase.phase === 'during' ? (
            <Pill tone="gold" icon="moon" label={fill(t('ramadanDay'), { n: phase.dayNumber })} />
          ) : null}
        </View>
        <View style={[styles.chevron, { backgroundColor: p.surfaceMuted }]}>
          <Ionicons name={chevron} size={15} color={p.primary} />
        </View>
      </Pressable>

      {!place ? (
        <NoPlace />
      ) : window && times ? (
        <View style={styles.scheduleSection}>
          <View style={[styles.scheduleHeading, { flexDirection: row }]}>
            <T variant="headline" accessibilityRole="header" style={{ flex: 1, textAlign: align }}>
              {t('lifeToday')}
            </T>
            <Pressable
              onPress={() => router.push('/life/prayer')}
              accessibilityRole="button"
              accessibilityLabel={t('prayerTimes')}
              hitSlop={8}
              style={({ pressed }) => [styles.scheduleLink, { flexDirection: row, backgroundColor: p.surfaceMuted }, pressed && styles.pressed]}
            >
              <T variant="caption" color={p.primary} style={{ fontFamily: fonts.bold }}>
                {t('seeAll')}
              </T>
              <Ionicons name={chevron} size={14} color={p.primary} />
            </Pressable>
          </View>
          <PrayerRows times={times} highlight={window.next.day === day ? window.next.name : null} />
        </View>
      ) : (
        <Card>
          <T secondary>{t('prayerLocationFailed')}</T>
        </Card>
      )}

      {/* Mid page, after today's times and before the tools; never inside the prayer card or list. */}
      {/* People come back here several times a day for the next prayer: a fresh ad after five minutes away. */}
      <AdSlot refreshAfterMs={5 * 60 * 1000} />

      {tools}

      <Pressable
        onPress={() => router.push(`/surah/${position.surah}?ayah=${position.ayah}`)}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.quranCard,
          { flexDirection: row, backgroundColor: p.heroFrom, borderColor: `${p.accent}66` },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.quranIcon, { borderColor: `${p.accentSoft}55` }]}>
          <Ionicons name="book" size={20} color={p.accentSoft} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="label" color={p.onHero} style={{ textAlign: align }}>
            {t('lifeBackToQuran')}
          </T>
          <T variant="caption" color={p.onHeroSecondary} style={{ textAlign: align }}>
            {t('lifeBackToQuranBody')}
          </T>
        </View>
        <Ionicons name={chevron} size={18} color={p.accentSoft} />
      </Pressable>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  dateCard: {
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 24,
    borderWidth: 1,
  },
  dateIcon: {
    width: 50,
    height: 50,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.4)',
  },
  hijri: { fontFamily: fonts.display, fontSize: 18, lineHeight: 23, letterSpacing: -0.2 },
  chevron: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  scheduleSection: { gap: 10, marginTop: spacing.xs },
  scheduleHeading: { alignItems: 'center', gap: spacing.sm },
  scheduleLink: { height: 32, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 12, borderRadius: radius.pill },
  toolsCard: {
    flexWrap: 'wrap',
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: 4,
  },
  tool: {
    width: '25%',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  toolIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quranCard: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: spacing.sm,
  },
  quranIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(249, 244, 236, 0.06)',
  },
});
