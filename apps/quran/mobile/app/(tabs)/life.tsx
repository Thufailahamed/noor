import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { eventsOn, fastingStatus, ramadanPhase } from '@noor/lifestyle';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { JourneySky, JourneyStatusFade, withJourneyTheme } from '../../src/journey-ui';
import { readingPalette } from '../../src/reading-theme';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AdSlot } from '../../src/ads/components';
import type { StringKey } from '../../src/i18n';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { Pill, useDirection } from '../../src/kit';
import {
  hijriLabel,
  prayerLabel,
  useFormatTime,
  placeDay,
  useHijri,
  useHijriToday,
  useNow,
  usePrayerDay,
  usePrayerWindow,
  useRamadan,
} from '../../src/life';
import { countdownText, NoPlace, PrayerRows, usePlaceName } from '../../src/life-ui';
import { useStore, useT } from '../../src/store';
import {
  Card,
  Eyebrow,
  PaletteContext,
  ProgressBar,
  IconButton,
  T,
  TAB_BAR_SPACE,
  usePalette,
} from '../../src/ui';
/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles local artwork via static require. */
const quran = require('../../assets/home/quran.png');
const TOOLS = [
  { icon: require('../../assets/home/qibla.png'), title: 'qibla', href: '/life/qibla' },
  { icon: require('../../assets/home/duas.png'), title: 'adhkar', href: '/duas' },
  { icon: require('../../assets/prayer/counter.png'), title: 'tasbih', href: '/life/tasbih' },
  { icon: require('../../assets/prayer/names.png'), title: 'allahNames', href: '/life/allah-names' },
  { icon: require('../../assets/journey/habits.png'), title: 'calendar', href: '/life/calendar' },
  { icon: require('../../assets/journey/ramadan.png'), title: 'timetable', href: '/life/ramadan' },
  { icon: require('../../assets/prayer/dates.png'), title: 'fasting', href: '/life/fasting' },
  { icon: require('../../assets/home/juz.png'), title: 'resources', href: '/life/resources' },
] as const satisfies readonly { icon: number; title: StringKey; href: Href }[];
/* eslint-enable @typescript-eslint/no-require-imports */

export default withJourneyTheme(PrayerScreen);

function PrayerScreen() {
  const insets = useSafeAreaInsets();
  const format = useFormatTime();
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

  const current = window?.current;
  const next = window?.next;
  const span = current && next ? next.time.getTime() - current.time.getTime() : 0;
  const progress = current && span > 0 ? (now.getTime() - current.time.getTime()) / span : 0;
  const date = formatDay(day, language, { weekday: 'long', day: 'numeric', month: 'long' });
  const notice = events.length
    ? events.map((e) => e[language].name).join(' · ')
    : fast.recommended.length
      ? fill(t('fastingRecommended'), {
          reasons: fast.recommended.map((r) => t(`fastingReason_${r}` as StringKey)).join(', '),
        })
      : null;
  const direction = { flexDirection: row };
  const textAlign = { textAlign: align };
  const tools = (start: number) => (
    <View
      style={[
        direction,
        styles.tools,
        { backgroundColor: p.surface, borderColor: p.border, boxShadow: '0px 6px 18px rgba(53,37,13,.08)' },
      ]}
    >
      {TOOLS.slice(start, start + 4).map((tool) => (
        <Pressable
          key={tool.title}
          onPress={() => router.push(tool.href)}
          accessibilityRole="button"
          accessibilityLabel={t(tool.title)}
          style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
        >
          <Image accessible={false} source={tool.icon} style={{ width: 41, height: 41 }} />
          <T variant="caption" style={styles.label}>
            {t(tool.title)}
          </T>
        </Pressable>
      ))}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <PaletteContext.Provider value={readingPalette}>
          <View
            style={{
              marginHorizontal: -16,
              paddingHorizontal: 18,
              paddingTop: insets.top + 6,
              paddingBottom: 66,
              backgroundColor: '#061F24',
              gap: 11,
            }}
          >
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: 69 }]}>
              <JourneySky />
            </View>
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundImage: 'linear-gradient(110deg, #061F24BB 0%, #061F2466 47%, #061F2400 85%)' },
              ]}
            />
            <View style={[styles.line, direction]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/life/calendar')}
                style={({ pressed }) => [{ flex: 1 }, pressed && styles.pressed]}
              >
                <T variant="display" style={[!rtl && styles.title, textAlign]}>
                  {t('tabPrayer')}
                </T>
                <T variant="caption" color="#F7D89C" style={textAlign}>
                  {hijriLabel(convert, hijriToday, language)}
                </T>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={[placeName, t('prayerSettingsShort')].filter(Boolean).join(', ')}
                onPress={() => router.push('/life/settings')}
                style={({ pressed }) => [
                  styles.location,
                  direction,
                  { backgroundColor: '#0D383CC9', borderColor: '#FFE2A847' },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="location-outline" size={16} color="#FFE2A8" />
                <T variant="caption" numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.bold }}>
                  {place?.name || placeName || t('prayerSettingsShort')}
                </T>
                <Ionicons name="chevron-down" size={13} color="#FFE2A8" />
              </Pressable>
              <IconButton
                icon="notifications-outline"
                onDark
                label={t('adhanShort')}
                onPress={() => router.push('/life/alerts')}
              />
            </View>
            {next && times ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/life/prayer')}
                style={({ pressed }) => [
                  { alignItems: rtl ? 'flex-end' : 'flex-start', gap: 5 },
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.line, direction]}>
                  <Ionicons name="time-outline" size={15} color="#FFE2A8" />
                  <Eyebrow color="#FFE2A8">{t('nextPrayer')}</Eyebrow>
                </View>
                <View style={[styles.line, direction, { gap: 14, flexWrap: 'wrap' }]}>
                  <T variant="display" color="#FFFAE9" style={[!rtl && styles.name, textAlign]}>
                    {t(prayerLabel(next.name, next.day))}
                  </T>
                  <T color="#FFE2A8" style={styles.time}>
                    {format(next.time)}
                  </T>
                </View>
                <View style={[styles.line, direction, { flexWrap: 'wrap' }]}>
                  <View style={[styles.timer, direction]}>
                    <Ionicons name="hourglass-outline" color="#FFE2A8" size={14} />
                    <T
                      variant="caption"
                      color="#FFF7E3"
                      style={{ fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}
                    >
                      {fill(t('prayerIn'), { time: countdownText(now, next.time) })}
                    </T>
                  </View>
                  {current ? (
                    <T
                      variant="caption"
                      color="#FFF7E3"
                      style={{ textShadowColor: '#061F24', textShadowRadius: 6, fontFamily: fonts.bold }}
                    >
                      {t('prayerNow')} · {t(prayerLabel(current.name, current.day))}
                    </T>
                  ) : null}
                </View>
                {current ? (
                  <View style={{ width: '55%', marginTop: 4, transform: [{ scaleX: rtl ? -1 : 1 }] }}>
                    <ProgressBar value={progress} track="#FFFAE944" fill="#FFE2A8" height={3} />
                  </View>
                ) : null}
              </Pressable>
            ) : null}
          </View>
        </PaletteContext.Provider>
        <View style={{ marginTop: -59 }}>{tools(0)}</View>
        {notice || phase.phase === 'during' ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/life/calendar')} style={{ gap: 6 }}>
            {notice ? (
              <T variant="caption" color={p.accent} style={textAlign}>
                {notice}
              </T>
            ) : null}
            {phase.phase === 'during' ? (
              <Pill tone="gold" icon="moon" label={fill(t('ramadanDay'), { n: phase.dayNumber })} />
            ) : null}
          </Pressable>
        ) : null}
        <View style={{ gap: 5 }}>
          <View style={[styles.line, direction]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/life/calendar')}
              style={{ flex: 1 }}
            >
              <T variant="headline" color={p.primary} style={[!rtl && styles.heading, textAlign]}>
                {t('lifeToday')}
              </T>
              <T variant="caption" secondary style={textAlign}>
                {date}
              </T>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('prayerTimes')}
              onPress={() => router.push('/life/prayer')}
              style={({ pressed }) => [styles.line, direction, { minHeight: 44 }, pressed && styles.pressed]}
            >
              <T variant="caption" color={p.primary} style={{ fontFamily: fonts.bold }}>
                {t('prayerTimes')}
              </T>
              <Ionicons name={chevron} size={14} color={p.primary} />
            </Pressable>
          </View>
          {!place ? (
            <NoPlace />
          ) : next && times ? (
            <PrayerRows times={times} highlight={next.day === day ? next.name : null} />
          ) : (
            <Card>
              <T secondary>{t('prayerLocationFailed')}</T>
            </Card>
          )}
        </View>
        <AdSlot refreshAfterMs={5 * 60 * 1000} />
        <T variant="headline" style={[!rtl && styles.heading, textAlign]} color={p.primary}>
          {t('lifeTools')}
        </T>
        {tools(4)}
        <Pressable
          onPress={() => router.push(`/surah/${position.surah}?ayah=${position.ayah}`)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.quranCard,
            { flexDirection: row, backgroundColor: p.heroFrom, borderColor: `${p.accent}66` },
            pressed && styles.pressed,
          ]}
        >
          <Image accessible={false} source={quran} style={{ width: 52, height: 52 }} />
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
      </ScrollView>
      <JourneyStatusFade />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,

    paddingBottom: TAB_BAR_SPACE,
    gap: 10,
    maxWidth: 670,
    width: '100%',
    alignSelf: 'center',
  },
  pressed: { opacity: 0.84, transform: [{ scale: 0.985 }] },
  line: { alignItems: 'center', gap: 7 },
  title: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 38, lineHeight: 42, letterSpacing: -1 },
  location: {
    maxWidth: '51%',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 24,
    borderWidth: 1,
  },
  heading: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 29, lineHeight: 32 },
  name: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 49, lineHeight: 54, letterSpacing: -1 },
  time: { fontFamily: fonts.bold, fontSize: 27, lineHeight: 34, fontVariant: ['tabular-nums'] },
  timer: {
    backgroundColor: '#062F32C9',
    borderColor: '#FFDE9E66',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: 'center',
    gap: 5,
  },
  tools: {
    flexWrap: 'wrap',
    rowGap: 20,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  tool: { width: '25%', alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  label: { textAlign: 'center', fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  quranCard: { alignItems: 'center', padding: 16, gap: 14, borderRadius: 20, borderWidth: 1 },
});
