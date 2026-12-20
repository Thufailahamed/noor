/** Our Deen V2 dashboard: editorial, immersive, personal and calm — with compact utility controls and deterministic personalization. */
import { formatDate } from '@noor-together/localization';
import { radius, space } from '@noor-together/design-tokens';
import { Appear, Button, ErrorState, Icon, Loading, Pill, ProgressBar, Row, Stack, Text, useTheme } from '@noor-together/ui';
import type { DeenActivityDto } from '@noor-together/types';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { DeenArabic, DeenCard, DeenNotice, DeenSection, DeenStat, RAMADAN, useDeenColors } from './shared';
import { JourneyScene } from './v2-art';

const PRAYER_LABELS: Record<string, string> = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const SEGMENT_LABELS: Record<string, { label: string; hint: string }> = {
  night: { label: 'Night', hint: 'A quiet moment for rest or reading.' },
  before_fajr: { label: 'Before Fajr', hint: 'Suhoor time and a gentle start.' },
  morning: { label: 'Morning', hint: 'Begin with the day’s reflection.' },
  afternoon: { label: 'Afternoon', hint: 'A moment to prepare for the evening.' },
  evening: { label: 'Evening', hint: 'Wind down with reflection or shared reading.' },
};

function useCountdown(targetIso: string | null | undefined, fallbackSeconds: number) {
  const [seconds, setSeconds] = useState(fallbackSeconds);
  useEffect(() => {
    if (!targetIso) { setSeconds(fallbackSeconds); return; }
    const target = Date.parse(targetIso);
    if (Number.isNaN(target)) { setSeconds(fallbackSeconds); return; }
    const update = () => setSeconds(Math.max(0, Math.floor((target - Date.now()) / 1000)));
    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, [targetIso, fallbackSeconds]);
  return seconds;
}

function formatCountdown(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

function QuickAction({ icon, label, onPress, personal }: { icon: string; label: string; onPress: () => void; personal?: boolean }) {
  const { colors } = useTheme();
  const c = useDeenColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.quick, { opacity: pressed ? 0.85 : 1 }]}>
      <View style={[styles.quickIcon, { backgroundColor: personal ? colors.primarySoft : c.soft, borderColor: personal ? colors.border : c.border }]}>
        <Icon name={icon} size={21} color={personal ? colors.primaryText : c.emerald} />
      </View>
      <Text variant="caption" weight="semibold" color={colors.text} numberOfLines={2} style={{ textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

function ActivityRow({ item }: { item: DeenActivityDto }) {
  const c = useDeenColors();
  const label = item.statusForCouple === 'completed' ? 'Completed' : item.statusForCouple === 'suggested' ? 'Suggested by your spouse' : item.statusForCouple === 'accepted' ? 'Accepted' : item.statusForCouple === 'saved' ? 'Saved' : 'Available';
  return (
    <DeenCard onPress={() => router.push('/deen/activities')} label={`${item.title}. ${label}`}>
      <Row gap={space.sm}>
        <View style={[styles.smallIcon, { backgroundColor: c.soft }]}><Icon name="leaf-outline" size={18} color={c.emerald} /></View>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="small" weight="semibold" numberOfLines={1}>{item.title}</Text>
          <Text variant="caption" color={c.muted} numberOfLines={2}>{item.description}</Text>
        </Stack>
        <Pill label={item.classification === 'sunnah' ? 'Sunnah' : 'Beneficial'} tone="surface" />
      </Row>
    </DeenCard>
  );
}

export function OurDeenDashboard() {
  const c = useDeenColors();
  const { colors } = useTheme();
  const query = useQuery({ queryKey: ['deen', 'dashboard'], queryFn: api.deen.dashboard });
  const data = query.data;
  const countdown = useCountdown(data?.nextPrayer?.at, data?.nextPrayer?.countdownSeconds ?? 0);
  if (query.isLoading) return <Loading layout="hero" />;
  if (query.isError || !data) return <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />;

  const segment = data.daySegment ?? (data.greeting.partOfDay === 'morning' ? 'morning' : data.greeting.partOfDay === 'afternoon' ? 'afternoon' : 'evening');
  const segmentMeta = SEGMENT_LABELS[segment] ?? SEGMENT_LABELS.morning!;
  const isRamadanSeason = data.ramadan.phase === 'during' || data.ramadan.phase === 'before';
  const heroEnv = data.ramadan.phase === 'during' ? data.journeyToday?.environmentKey ?? 'crescent-courtyard' : data.season === 'eid' ? 'eid-courtyard' : 'moonlit-arches';
  const sections = data.personalization.sections;

  const renderSection = (key: string): ReactNode => {
    switch (key) {
      case 'quran':
        return (
          <DeenSection key={key} title="Quran" subtitle="Verified text, quiet listening and shared reading." action={<Button size="sm" variant="tertiary" label="Open" onPress={() => router.push('/deen/quran')} />}>
            {data.continueReading ? (
              <DeenCard onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(data.continueReading!.surah), ayah: String(data.continueReading!.ayah) } })} label={`Continue reading ${data.continueReading.surahName} from ayah ${data.continueReading.ayah}`}>
                <Row gap={space.sm}>
                  <View style={[styles.smallIcon, { backgroundColor: colors.primarySoft }]}><Icon name="book-outline" size={20} color={colors.primaryText} /></View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="cardTitle" color={c.text}>{data.continueReading.surahName || `Surah ${data.continueReading.surah}`} · {data.continueReading.surah}:{data.continueReading.ayah}</Text>
                    <Text variant="small" muted>Continue in the reader · your place stays private</Text>
                  </Stack>
                  <Icon name="arrow-forward-circle" size={28} color={colors.primaryText} />
                </Row>
              </DeenCard>
            ) : (
              <DeenCard onPress={() => router.push('/deen/quran')} label="Open the Quran reader">
                <Stack gap={space.xs}>
                  <Text variant="cardTitle" color={c.text}>Open the Quran</Text>
                  <Text variant="small" muted>All 114 surahs with verified Tanzil Arabic and licensed translations. Your reading history is private.</Text>
                </Stack>
              </DeenCard>
            )}
            <Row gap={space.xs} wrap>
              <Button size="sm" variant="secondary" icon="sparkles-outline" label="Quran Immersion" onPress={() => router.push('/deen/immersion')} />
              <Button size="sm" variant="secondary" icon="headset-outline" label="Listen together" onPress={() => router.push('/deen/listen')} />
              <Button size="sm" variant="secondary" icon="book-outline" label="Read together" onPress={() => router.push('/deen/shared-reading')} />
              <Button size="sm" variant="secondary" icon="images-outline" label="Reflection cards" onPress={() => router.push('/deen/reflection-cards')} />
            </Row>
          </DeenSection>
        );
      case 'ramadan':
        return (
          <DeenSection key={key} title={data.eid && data.ramadan.phase !== 'during' ? 'Eid Together' : isRamadanSeason ? 'Ramadan Journey' : 'Ramadan together'} subtitle="Seasonal experiences, planning and shared tables.">
            {data.ramadan.phase === 'during' && data.journeyToday ? (
              <DeenCard onPress={() => router.push({ pathname: '/deen/ramadan-journey-day', params: { day: String(data.journeyToday!.ramadanDay) } })} label={`Open Ramadan Journey day ${data.journeyToday.ramadanDay}`} style={{ backgroundColor: RAMADAN.emerald, borderColor: RAMADAN.gold }}>
                <Row gap={space.sm}>
                  <View style={[styles.dayBadge, { backgroundColor: RAMADAN.gold }]}><Text variant="caption" weight="bold" color={RAMADAN.navy}>DAY</Text><Text variant="headline" color={RAMADAN.navy}>{data.journeyToday.ramadanDay}</Text></View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="label" color={RAMADAN.gold}>{data.journeyToday.theme.toUpperCase()}</Text>
                    <Text variant="cardTitle" color="#FAF7EF">{data.journeyToday.title}</Text>
                    <Text variant="caption" color="#D5E4DB" numberOfLines={2}>{data.journeyToday.reflectionBody}</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={18} color={RAMADAN.gold} />
                </Row>
              </DeenCard>
            ) : data.ramadan.phase === 'before' ? (
              <DeenCard onPress={() => router.push('/deen/ramadan-journey')} label="Open the Ramadan Journey">
                <Row gap={space.sm}>
                  <View style={[styles.smallIcon, { backgroundColor: RAMADAN.navy }]}><Icon name="moon-outline" size={20} color={RAMADAN.gold} /></View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="cardTitle" color={c.text}>{data.journey?.countdownEnabled === false ? `Ramadan ${data.ramadan.year} AH is approaching` : `Ramadan begins in ${data.ramadan.daysUntil} days (estimated)`}</Text>
                    <Text variant="small" muted>Explore the illustrated Journey, prepare gently, and adjust the local date in settings.</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={18} color={c.muted} />
                </Row>
              </DeenCard>
            ) : data.eid ? (
              <DeenCard onPress={() => router.push('/deen/eid')} label="Open Eid Together">
                <Row gap={space.sm}>
                  <View style={[styles.smallIcon, { backgroundColor: c.goldSoft }]}><Icon name="gift-outline" size={20} color={c.gold} /></View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="cardTitle" color={c.text}>{data.eid.name} in {data.eid.inDays} days (estimated)</Text>
                    <Text variant="small" muted>Plan visits, meals and gifts, and send a personal Eid greeting.</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={18} color={c.muted} />
                </Row>
              </DeenCard>
            ) : (
              <DeenCard onPress={() => router.push('/deen/ramadan')} label="Open Ramadan Together">
                <Text variant="small" muted>Ramadan planning, calendar and shared moments — always unhurried and optional.</Text>
              </DeenCard>
            )}
            <Row gap={space.xs} wrap>
              <Button size="sm" variant="secondary" icon="map-outline" label="Journey" onPress={() => router.push('/deen/ramadan-journey')} />
              <Button size="sm" variant="secondary" icon="restaurant-outline" label="Kitchen" onPress={() => router.push('/deen/kitchen')} />
              <Button size="sm" variant="secondary" icon="calendar-outline" label="Calendar" onPress={() => router.push('/deen/ramadan-calendar')} />
              <Button size="sm" variant="secondary" icon="moon-outline" label="Last ten nights" onPress={() => router.push('/deen/last-ten')} />
              <Button size="sm" variant="secondary" icon="home-outline" label="Ramadan home" onPress={() => router.push('/deen/ramadan-home')} />
              <Button size="sm" variant="secondary" icon="people-outline" label="Shared sessions" onPress={() => router.push('/deen/ramadan-sessions')} />
            </Row>
          </DeenSection>
        );
      case 'duas':
        return (
          <DeenSection key={key} title="Duas & letters" subtitle="Sourced supplications, your own words and quiet keepsakes.">
            {data.dailyDua ? (
              <DeenCard onPress={() => router.push('/deen/duas')} label="Open the Dua library">
                <Stack gap={space.xs}>
                  <Row style={{ justifyContent: 'space-between' }}><Text variant="label" color={c.gold}>DUA OF THE DAY</Text><Pill label="Cited · review pending" tone="surface" /></Row>
                  {data.dailyDua.arabic ? <DeenArabic size={25}>{data.dailyDua.arabic}</DeenArabic> : <Text variant="small" muted>Quranic supplication — open to read the verified ayahs.</Text>}
                  {data.dailyDua.meaning ? <Text variant="small" muted>{data.dailyDua.meaning}</Text> : null}
                  <Text variant="caption" muted>{data.dailyDua.source}</Text>
                </Stack>
              </DeenCard>
            ) : null}
            <Row gap={space.xs} wrap>
              <Button size="sm" variant="secondary" icon="mail-outline" label="Dua Letters" onPress={() => router.push('/deen/dua-letters')} />
              <Button size="sm" variant="secondary" icon="flower-outline" label="Dua Garden" onPress={() => router.push('/deen/dua-garden')} />
              <Button size="sm" variant="secondary" icon="heart-outline" label="For my spouse" onPress={() => router.push('/deen/spouse')} />
            </Row>
          </DeenSection>
        );
      case 'dhikr':
        return (
          <DeenSection key={key} title="Dhikr & Tasbih" subtitle="A calm private counter with no rankings.">
            <DeenCard onPress={() => router.push('/deen/dhikr')} label="Open Dhikr and Tasbih">
              <Row gap={space.sm}>
                <View style={[styles.smallIcon, { backgroundColor: c.midnight }]}><Icon name="ellipse-outline" size={20} color={c.gold} /></View>
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="cardTitle" color={c.text}>Morning & evening adhkar</Text>
                  <Text variant="small" muted>Wood, pearl, emerald, rose quartz, amber and minimal Tasbih styles.</Text>
                </Stack>
                <Icon name="chevron-forward" size={18} color={c.muted} />
              </Row>
            </DeenCard>
          </DeenSection>
        );
      case 'learning':
        return (
          <DeenSection key={key} title="Learning & discovery" subtitle="Editorial guidance and illustrated knowledge.">
            <Row gap={space.xs} wrap>
              <Button size="sm" variant="secondary" icon="compass-outline" label="Islamic Discovery" onPress={() => router.push('/deen/discovery')} />
              <Button size="sm" variant="secondary" icon="school-outline" label="All collections" onPress={() => router.push('/deen/learning')} />
            </Row>
            {data.learningCollections.slice(0, 3).map((col) => (
              <DeenCard key={col.id} onPress={() => router.push({ pathname: '/deen/learning', params: { key: col.key } })} label={col.title}>
                <Row gap={space.sm}>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="cardTitle" color={c.text} numberOfLines={1}>{col.title}</Text>
                    <Text variant="caption" muted numberOfLines={1}>{col.description}</Text>
                  </Stack>
                  <Text variant="caption" color={colors.primaryText}>{col.completedCount}/{col.lessonCount}</Text>
                </Row>
              </DeenCard>
            ))}
          </DeenSection>
        );
      case 'marriage':
        return (
          <DeenSection key={key} title="Marriage & family" subtitle="Editorial collections; not religious rulings or therapy.">
            <Row gap={space.xs} wrap>
              <Button size="sm" variant="secondary" icon="heart-outline" label="Marriage learning" onPress={() => router.push('/deen/learning')} />
              <Button size="sm" variant="secondary" icon="school-outline" label="Discovery: marriage & family" onPress={() => router.push('/deen/discovery')} />
            </Row>
          </DeenSection>
        );
      case 'calendar':
        return (
          <DeenSection key={key} title="Islamic calendar" subtitle="Calculated dates — local sighting may differ." action={<Button size="sm" variant="tertiary" label="Calendar" onPress={() => router.push('/deen/calendar')} />}>
            {data.upcomingOccasions.length ? (
              <DeenCard>
                <Stack gap={space.sm}>
                  {data.upcomingOccasions.slice(0, 3).map((o) => (
                    <Row key={o.id} gap={space.sm}>
                      <View style={[styles.dateDot, { backgroundColor: c.goldSoft }]}><Text variant="caption" weight="bold" color={c.gold}>{o.inDays === 0 ? 'Today' : `${o.inDays}d`}</Text></View>
                      <Stack gap={1} style={{ flex: 1 }}>
                        <Text variant="small" weight="semibold" color={c.text}>{o.name}</Text>
                        <Text variant="caption" color={c.muted}>{formatDate(o.start)} · {o.source}</Text>
                      </Stack>
                    </Row>
                  ))}
                </Stack>
              </DeenCard>
            ) : <Text variant="small" muted>No upcoming occasions in the next weeks.</Text>}
          </DeenSection>
        );
      case 'hajj_umrah':
        return (
          <DeenSection key={key} title="Hajj & Umrah" subtitle="Preparation, checklists, savings and travel mode.">
            <DeenCard onPress={() => router.push('/deen/pilgrimage-travel')} label="Open pilgrimage travel mode">
              <Row gap={space.sm}>
                <View style={[styles.smallIcon, { backgroundColor: c.soft }]}><Icon name="airplane-outline" size={20} color={c.emerald} /></View>
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="cardTitle" color={c.text}>Travel mode</Text>
                  <Text variant="small" muted>Packing, itinerary, contacts, expenses and saved duas — offline-friendly.</Text>
                </Stack>
                <Icon name="chevron-forward" size={18} color={c.muted} />
              </Row>
            </DeenCard>
          </DeenSection>
        );
      case 'shared':
        return (
          <DeenSection key={key} title="Together" subtitle="Voluntary shared goals, sessions and activities." action={<Button size="sm" variant="tertiary" label="Activities" onPress={() => router.push('/deen/activities')} />}>
            {data.upcomingSession ? (
              <DeenCard onPress={() => router.push(data.upcomingSession!.kind === 'reading' ? '/deen/shared-reading' : '/deen/listen')} label="Open the shared Quran session">
                <Row gap={space.sm}>
                  <View style={[styles.smallIcon, { backgroundColor: colors.primarySoft }]}><Icon name={data.upcomingSession.kind === 'reading' ? 'book-outline' : 'headset-outline'} size={20} color={colors.primaryText} /></View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="label" color={colors.primaryText}>{data.upcomingSession.kind === 'reading' ? 'SHARED READING' : 'SHARED LISTENING'} · {data.upcomingSession.status.toUpperCase()}</Text>
                    <Text variant="small" muted>Your spouse started a session · Surah {data.upcomingSession.surah}</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={18} color={c.muted} />
                </Row>
              </DeenCard>
            ) : null}
            <DeenCard onPress={() => router.push(data.sharedQuranGoal ? { pathname: '/deen/goal', params: { id: data.sharedQuranGoal.id } } : '/deen/goals')} label="Shared Quran goal">
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="cardTitle" color={c.text} style={{ flex: 1 }}>{data.sharedQuranGoal ? data.sharedQuranGoal.title : 'Set a gentle shared Quran goal'}</Text>
                  {data.sharedQuranGoal ? <Text variant="label" color={colors.primaryText}>{data.sharedQuranGoal.progress.percent}%</Text> : <Icon name="add-circle-outline" size={22} color={colors.primaryText} />}
                </Row>
                {data.sharedQuranGoal ? <ProgressBar value={data.sharedQuranGoal.progress.percent / 100} label="Shared goal progress" color={colors.primary} /> : <Text variant="small" muted>Invite your spouse to read or listen together at your own pace.</Text>}
                {data.sharedQuranGoal ? <Text variant="caption" muted>{data.sharedQuranGoal.progress.total} / {data.sharedQuranGoal.target} {data.sharedQuranGoal.unit} · {data.sharedQuranGoal.completionLabel}</Text> : null}
              </Stack>
            </DeenCard>
            <Row gap={space.xs} wrap>
              <Button size="sm" variant="secondary" icon="people-outline" label="Ramadan sessions" onPress={() => router.push('/deen/ramadan-sessions')} />
              <Button size="sm" variant="secondary" icon="map-outline" label="Spiritual Journey" onPress={() => router.push('/deen/spiritual-journey')} />
            </Row>
            {data.sharedActivities.slice(0, 2).map((item) => <ActivityRow key={item.key} item={item} />)}
          </DeenSection>
        );
      default: return null;
    }
  };

  return (
    <Stack gap={space.lg}>
      <Appear>
        <View style={[styles.hero, { borderColor: c.border }]}>
          <JourneyScene envKey={heroEnv} height={224} rounded={radius.xl}>
            <View style={styles.heroOverlay}>
              <Text variant="label" color={RAMADAN.gold}>ASSALAMU ALAIKUM, {data.greeting.name.toUpperCase()}</Text>
              <Text variant="display" color="#FAF7EF" style={{ fontSize: 30, lineHeight: 34 }}>{segmentMeta.label} · a little time for reflection</Text>
              <Text variant="small" color="#E7E4D8">{segmentMeta.hint} No scoring, no pressure — everything here is voluntary.</Text>
            </View>
          </JourneyScene>
        </View>
      </Appear>

      <View style={[styles.dateStrip, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="label" color={colors.primaryText}>TODAY · {formatDate(data.today, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
          <Text variant="cardTitle" color={colors.text}>{data.hijri.formatted}</Text>
          <Text variant="caption" color={colors.textMuted}>{data.hijri.offsetDays ? `Local adjustment ${data.hijri.offsetDays > 0 ? '+' : ''}${data.hijri.offsetDays}d · ` : ''}{data.hijri.note}</Text>
        </Stack>
        <Pressable accessibilityRole="button" accessibilityLabel="Adjust Hijri date in settings" onPress={() => router.push('/deen/settings')} style={[styles.calendarBadge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text variant="headline" color={colors.primaryText}>{data.today.slice(8)}</Text>
          <Text variant="caption" color={colors.textMuted}>{data.hijri.monthName.en.slice(0, 3)}</Text>
        </Pressable>
      </View>

      {data.nextPrayer ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Next prayer ${PRAYER_LABELS[data.nextPrayer.name] ?? data.nextPrayer.name} at ${data.nextPrayer.formatted}. ${formatCountdown(countdown)} remaining.`} onPress={() => router.push('/deen/salah')}
          style={({ pressed }) => [styles.prayerStrip, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.9 : 1 }]}>
          <View style={[styles.prayerIcon, { backgroundColor: colors.primary }]}><Icon name="moon-outline" size={20} color="#FFFFFF" /></View>
          <Stack gap={1} style={{ flex: 1 }}>
            <Text variant="label" color={colors.primaryText}>NEXT PRAYER</Text>
            <Text variant="cardTitle" color={colors.text}>{PRAYER_LABELS[data.nextPrayer.name] ?? data.nextPrayer.name} · {data.nextPrayer.formatted}</Text>
            <Text variant="caption" color={colors.textMuted}>{formatCountdown(countdown)} remaining · calculated for your saved location</Text>
          </Stack>
          <Icon name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Set up Salah settings" onPress={() => router.push('/deen/prayer-settings')} style={[styles.prayerStrip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.prayerIcon, { backgroundColor: colors.primarySoft }]}><Icon name="location-outline" size={20} color={colors.primaryText} /></View>
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="cardTitle" color={colors.text}>Prayer times & Qibla</Text>
            <Text variant="small" muted>{data.prayerNotice ?? 'Add your location in Salah settings.'}</Text>
          </Stack>
          <Icon name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      )}

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2, paddingRight: space.md }}>
          <QuickAction icon="book-outline" label="Quran" personal onPress={() => router.push('/deen/quran')} />
          <QuickAction icon="sparkles-outline" label="Immersion" personal onPress={() => router.push('/deen/immersion')} />
          <QuickAction icon="map-outline" label="Journey" onPress={() => router.push('/deen/ramadan-journey')} />
          <QuickAction icon="restaurant-outline" label="Kitchen" onPress={() => router.push('/deen/kitchen')} />
          <QuickAction icon="mail-outline" label="Dua Letters" onPress={() => router.push('/deen/dua-letters')} />
          <QuickAction icon="flower-outline" label="Dua Garden" onPress={() => router.push('/deen/dua-garden')} />
          <QuickAction icon="compass-outline" label="Discovery" onPress={() => router.push('/deen/discovery')} />
          <QuickAction icon="images-outline" label="Cards" onPress={() => router.push('/deen/reflection-cards')} />
          <QuickAction icon="book-outline" label="Read together" onPress={() => router.push('/deen/shared-reading')} />
          <QuickAction icon="ellipse-outline" label="Dhikr" onPress={() => router.push('/deen/dhikr')} />
        </ScrollView>
      </View>

      <DeenSection title="Daily focus" subtitle="Original editorial reflection — not a religious ruling or tafsir.">
        {data.dailyReflection ? (
          <View style={[styles.editorial, { backgroundColor: c.midnight, borderColor: c.border }]}>
            <Row gap={space.xs}><Icon name="sparkles-outline" size={16} color={RAMADAN.gold} /><Text variant="label" color={RAMADAN.gold}>EDITORIAL REFLECTION</Text></Row>
            <Text variant="headline" color="#FAF7EF">{data.dailyReflection.title}</Text>
            <Text color="#E9E6DC" style={{ lineHeight: 25 }}>{data.dailyReflection.body}</Text>
            <Text variant="caption" color="#BFC8C2">Original NOOR editorial writing. For religious rulings or tafsir, consult a qualified teacher.</Text>
          </View>
        ) : null}
      </DeenSection>

      {sections.map((key) => renderSection(key))}

      <DeenSection title="More of Our Deen" subtitle="Planning, knowledge, privacy and settings.">
        <View style={styles.grid}>
          <QuickAction icon="airplane-outline" label="Hajj & Umrah" onPress={() => router.push('/deen/pilgrimage')} />
          <QuickAction icon="hand-left-outline" label="Sadaqah" onPress={() => router.push('/deen/charity')} />
          <QuickAction icon="calculator-outline" label="Zakat planning" onPress={() => router.push('/deen/zakat')} />
          <QuickAction icon="musical-notes-outline" label="Audio library" onPress={() => router.push('/deen/audio')} />
          <QuickAction icon="home-outline" label="Reading room" onPress={() => router.push('/deen/reading-room')} />
          <QuickAction icon="home-outline" label="Seasonal home" onPress={() => router.push('/deen/ramadan-home')} />
          <QuickAction icon="lock-closed-outline" label="Sharing & privacy" onPress={() => router.push('/deen/sharing')} />
          <QuickAction icon="notifications-outline" label="Reminders" onPress={() => router.push('/deen/reminders')} />
          <QuickAction icon="calendar-outline" label="Calendar" onPress={() => router.push('/deen/calendar')} />
          <QuickAction icon="settings-outline" label="Our Deen settings" onPress={() => router.push('/deen/settings')} />
        </View>
      </DeenSection>

      <Row gap={space.xs} wrap>
        <DeenStat label="Saved duas" value={String(data.savedCounts.duas)} />
        <DeenStat label="Saved lessons" value={String(data.savedCounts.lessons)} />
        <DeenStat label="Saved content" value={String(data.savedCounts.content)} />
      </Row>

      <DeenNotice icon="heart-outline">{data.notices.join(' ')}</DeenNotice>
    </Stack>
  );
}

const ROOM_OBJECTS: { keys: string[]; label: string; icon: string; hint: string; route: string }[] = [
  { keys: ['quran_stand'], label: 'Quran stand', icon: 'book-outline', hint: 'Open the verified Quran reader', route: '/deen/quran' },
  { keys: ['bookshelf'], label: 'Bookshelf', icon: 'school-outline', hint: 'Browse the Academy Marriage Library & Islamic learning', route: '/learn/library' },
  { keys: ['study_desk'], label: 'Study desk', icon: 'school-outline', hint: 'Open NOOR Academy home', route: '/learn/dashboard' },
  { keys: ['learning_table', 'study_table'], label: 'Learning table', icon: 'people-outline', hint: 'Learn Together in sync', route: '/learn/shared' },
  { keys: ['prayer_rug'], label: 'Prayer rug', icon: 'moon-outline', hint: 'Prayer times, Qibla and journal', route: '/deen/salah' },
  { keys: ['tasbih_beads', 'tasbih'], label: 'Tasbih beads', icon: 'ellipse-outline', hint: 'Open the Dhikr counter', route: '/deen/dhikr' },
  { keys: ['writing_desk'], label: 'Writing desk', icon: 'create-outline', hint: 'Reflections & Dua Letters', route: '/deen/dua-letters' },
  { keys: ['ramadan_lantern'], label: 'Ramadan lantern', icon: 'flame-outline', hint: 'Open the Ramadan Journey', route: '/deen/ramadan-journey' },
  { keys: ['wall_calendar'], label: 'Decorative calendar', icon: 'calendar-outline', hint: 'Ramadan calendar and plans', route: '/deen/ramadan-calendar' },
  { keys: ['iftar_table'], label: 'Iftar dining table', icon: 'restaurant-outline', hint: 'Open the Ramadan Kitchen', route: '/deen/kitchen' },
  { keys: ['gift_box'], label: 'Gift box', icon: 'gift-outline', hint: 'Open Eid Together', route: '/deen/eid' },
  { keys: ['garden_bench'], label: 'Garden bench', icon: 'people-outline', hint: 'Ramadan shared sessions', route: '/deen/ramadan-sessions' },
];

export function ReadingRoomScreen() {
  const c = useDeenColors();
  const query = useQuery({ queryKey: ['deen', 'home-actions'], queryFn: api.deen.homeActions });
  const data = query.data;
  if (query.isLoading) return <Loading layout="cards" />;
  if (query.isError || !data) return <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <View style={[styles.hero, { borderColor: c.border }]}>
        <JourneyScene envKey="quiet-library" height={200} rounded={radius.xl}>
          <View style={styles.heroOverlay}>
            <Text variant="label" color={RAMADAN.gold}>A QUIET CORNER</Text>
            <Text variant="display" color="#FAF7EF" style={{ fontSize: 28, lineHeight: 34 }}>Our reading room</Text>
            <Text variant="small" color="#E7E4D8">Tap an object to open a calm, respectful experience. No Quranic text is printed on decorative artwork.</Text>
          </View>
        </JourneyScene>
      </View>
      <Row wrap gap={space.xs}>
        {ROOM_OBJECTS.map((obj) => (
          <Pressable key={obj.label} accessibilityRole="button" accessibilityLabel={`${obj.label}: ${obj.hint}`} onPress={() => router.push(obj.route as never)}
            style={({ pressed }) => [styles.roomObject, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.82 : 1 }]}>
            <View style={[styles.smallIcon, { backgroundColor: c.soft }]}><Icon name={obj.icon} size={20} color={c.emerald} /></View>
            <Text variant="caption" weight="semibold" color={c.text} center numberOfLines={1}>{obj.label}</Text>
            <Text variant="caption" muted center numberOfLines={2}>{obj.hint}</Text>
          </Pressable>
        ))}
      </Row>
      <DeenSection title="Open in the room" subtitle="The same objects through the existing home_object_actions registry.">
        {data.objects.map((group) => (
          <DeenCard key={group.objectKey}>
            <Stack gap={space.sm}>
              <Text variant="cardTitle" color={c.text}>{ROOM_OBJECTS.find((r) => r.keys.includes(group.objectKey))?.label ?? group.objectKey.replaceAll('_', ' ')}</Text>
              {group.actions.map((action) => (
                <Pressable key={action.actionKey} accessibilityRole="button" accessibilityLabel={`${action.label}: ${action.description}`} onPress={() => router.push(action.route as never)}
                  style={({ pressed }) => [styles.roomAction, { backgroundColor: c.soft, opacity: pressed ? 0.85 : 1 }]}>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text weight="semibold" color={c.text}>{action.label}</Text>
                    <Text variant="small" color={c.muted}>{action.description}</Text>
                  </Stack>
                  <Icon name="arrow-forward" size={18} color={c.emerald} />
                </Pressable>
              ))}
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      {data.seasonal?.enabled ? (
        <DeenCard onPress={() => router.push('/deen/ramadan-home')} label="Customise seasonal home decorations">
          <Row gap={space.sm}>
            <View style={[styles.smallIcon, { backgroundColor: c.goldSoft }]}><Icon name="sparkles-outline" size={20} color={c.gold} /></View>
            <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold" color={c.text}>Seasonal decorations are active</Text><Text variant="caption" muted>{data.seasonal.themeKey?.replaceAll('-', ' ')} · tap to customise or remove.</Text></Stack>
            <Icon name="chevron-forward" size={18} color={c.muted} />
          </Row>
        </DeenCard>
      ) : (
        <Button size="sm" variant="secondary" icon="sparkles-outline" label="Decorate the shared home" onPress={() => router.push('/deen/ramadan-home')} />
      )}
      <DeenNotice>{data.notice} Private worship records are never shown through shared home objects.</DeenNotice>
    </Stack>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1 },
  heroOverlay: { flex: 1, justifyContent: 'flex-end', padding: space.lg, gap: 4, backgroundColor: 'rgba(8,14,24,0.2)' },
  dateStrip: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  calendarBadge: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  prayerStrip: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 68 },
  prayerIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  smallIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quick: { width: 78, alignItems: 'center', gap: 6 },
  quickIcon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  editorial: { borderRadius: radius.xl, padding: space.lg, gap: space.sm, borderWidth: 1 },
  dayBadge: { width: 54, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dateDot: { minWidth: 46, height: 32, paddingHorizontal: 6, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, columnGap: 6 },
  roomObject: { width: '31%', minWidth: 98, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm, alignItems: 'center', gap: 4, minHeight: 108 },
  roomAction: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md, padding: space.sm },
});
