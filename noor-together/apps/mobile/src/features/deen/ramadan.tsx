/** Ramadan Together, calendar, fasting journal, meal planner, last ten nights and Eid Together. */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, DateField, Dialog, ErrorState, Icon, IconButton, Loading, Pill, Row, Segmented, Select, Stack, Text, TextField, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import type { FastingRecordDto } from '@noor-together/types';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenArabic, DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, DeenStat, RAMADAN, todayIso, useDeenColors } from './shared';
import { CrescentCountdown, EidCardArt, JourneyScene } from './v2-art';
import { pickPhoto, PrivateImage } from '../connect/ui';

const PRAYER_LABEL: Record<string, string> = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };

function liveCountdown(targetIso: string | null | undefined) {
  const target = targetIso ? Date.parse(targetIso) : NaN;
  if (Number.isNaN(target)) return { seconds: 0, label: '—' };
  const seconds = Math.max(0, Math.floor((target - Date.now()) / 1000));
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
  return { seconds, label: h > 0 ? `${h}h ${m}m` : `${m}m ${String(s).padStart(2, '0')}s` };
}

function useTick(ms = 1000) {
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), ms); return () => clearInterval(t); }, [ms]);
  return tick;
}

export function RamadanScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const tick = useTick(1000);
  const dash = useQuery({ queryKey: ['deen', 'ramadan', 'dashboard'], queryFn: api.deen.ramadan.dashboard, refetchInterval: 60_000 });
  const journey = useQuery({ queryKey: ['deen', 'ramadan', 'journey'], queryFn: api.deen.ramadan.journey });
  const plan = useQuery({ queryKey: ['deen', 'ramadan', 'plan'], queryFn: () => api.deen.ramadan.plan() });
  const shared = useQuery({ queryKey: ['deen', 'ramadan', 'shared-plan'], queryFn: api.deen.ramadan.sharedPlan });
  const me = useMe();
  const [personalText, setPersonalText] = useState('');
  const [sharedText, setSharedText] = useState('');
  const [personalInit, setPersonalInit] = useState(false);
  const [sharedInit, setSharedInit] = useState(false);
  useEffect(() => { if (plan.data && !personalInit) { setPersonalInit(true); setPersonalText(String(plan.data.plan.intentions ?? plan.data.plan.quran ?? '')); } }, [plan.data, personalInit]);
  useEffect(() => { if (shared.data && !sharedInit) { setSharedInit(true); setSharedText(String(shared.data.plan.intentions ?? shared.data.plan.iftarDays ?? '')); } }, [shared.data, sharedInit]);
  const savePersonal = useAction(async () => api.deen.ramadan.savePlan({ ...(plan.data?.plan ?? {}), intentions: personalText.trim() }), { invalidate: [['deen', 'ramadan', 'plan']], onDone: () => toast({ message: 'Private Ramadan plan saved.', tone: 'success' }) });
  const saveShared = useAction(async () => api.deen.ramadan.saveSharedPlan({ ...(shared.data?.plan ?? {}), intentions: sharedText.trim() }), { invalidate: [['deen', 'ramadan', 'shared-plan']] });
  if (dash.isLoading) return <Loading layout="hero" />;
  if (dash.isError || !dash.data) return <ErrorState message={errorText(dash.error)} onRetry={() => void dash.refetch()} />;
  const d = dash.data;
  const segment = d.daySegment ?? 'evening';
  const next = d.timings.available ? liveCountdown(Date.now() < Date.parse(d.timings.suhoorEnds ?? '') ? d.timings.suhoorEnds : d.timings.iftar) : null;
  void tick; // refresh countdown
  const eyebrow = d.context.phase === 'during' ? `RAMADAN DAY ${d.context.dayNumber} · ${d.hijri.monthName.en} ${d.context.year} AH` : d.context.phase === 'before' ? `RAMADAN BEGINS IN ${d.context.daysUntil} DAYS (ESTIMATED)` : 'RAMADAN TOGETHER';
  const segmentCopy: Record<string, { title: string; body: string }> = {
    before_fajr: { title: 'Before Fajr', body: 'Suhoor time. Keep it gentle — eat simply, read a little, and rest if you can.' },
    morning: { title: 'Morning', body: 'Begin with today’s Journey reflection or a short passage of Quran.' },
    afternoon: { title: 'Afternoon', body: 'A good time to peek at the meal plan and prepare iftar without rush.' },
    evening: { title: 'Evening', body: 'Iftar time and a calm evening. Listen together or share a short reflection.' },
    night: { title: 'Night', body: 'Quiet reading, personal reflection or a shared session if you would like.' },
  };
  const seg = segmentCopy[segment] ?? segmentCopy.evening!;
  return (
    <Stack gap={space.lg}>
      <View style={[styles.seasonHero, { borderColor: c.border }]}>
        <JourneyScene envKey={d.context.phase === 'during' && d.journeyToday ? d.journeyToday.environmentKey : 'crescent-courtyard'} height={216} rounded={radius.xl}>
          <View style={styles.seasonOverlay}>
            <Text variant="label" color={RAMADAN.gold}>{eyebrow}</Text>
            <Text variant="display" color="#FAF7EF" style={{ fontSize: 30, lineHeight: 35 }}>{seg.title} · Ramadan Together</Text>
            <Text variant="small" color="#E7E3D5">{seg.body}</Text>
          </View>
        </JourneyScene>
      </View>

      {d.context.phase === 'before' && journey.data?.countdownEnabled ? (
        <View style={[styles.countdownCard, { backgroundColor: RAMADAN.navy, borderColor: c.border }]}>
          <CrescentCountdown days={d.context.daysUntil} label={`Estimated start ${d.context.start}. Local moon sighting may differ — adjust in settings.`} />
          <Row wrap gap={space.xs} style={{ justifyContent: 'center' }}>
            <Button size="sm" variant="secondary" label="Open Ramadan Journey" onPress={() => router.push('/deen/ramadan-journey')} />
            <Button size="sm" variant="tertiary" label="Preview day 1" onPress={() => router.push({ pathname: '/deen/ramadan-journey-day', params: { day: '1' } })} />
          </Row>
        </View>
      ) : d.context.phase === 'before' && journey.data && !journey.data.countdownEnabled ? (
        <DeenNotice tone="gold" icon="moon-outline">Ramadan {d.context.year} AH is estimated around {d.context.start}. Countdown is disabled in your settings. Every Journey day is open to preview.</DeenNotice>
      ) : null}

      {d.timings.available ? (
        <DeenCard>
          <Stack gap={space.sm}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" color={c.emerald}>{d.today} · {d.hijri.formatted}</Text>
              <DeenPill label={d.context.phase === 'during' ? 'Ramadan' : d.context.phase === 'before' ? 'Upcoming' : 'After Ramadan'} tone="gold" />
            </Row>
            <Row gap={space.sm}>
              <View style={[styles.timeBox, { backgroundColor: c.soft, borderColor: c.border }]}>
                <Icon name="cloudy-night-outline" size={18} color={c.emerald} />
                <Text variant="label" color={c.muted}>SUHOOR ENDS (FAJR)</Text>
                <Text variant="headline" color={c.emerald}>{(d.timings.formatted?.suhoorEnds ?? '—')}</Text>
              </View>
              <View style={[styles.timeBox, { backgroundColor: c.goldSoft, borderColor: c.border }]}>
                <Icon name="sunny-outline" size={18} color={c.gold} />
                <Text variant="label" color={c.muted}>IFTAR (MAGHRIB)</Text>
                <Text variant="headline" color={c.gold}>{(d.timings.formatted?.iftar ?? '—')}</Text>
              </View>
            </Row>
            {next && next.seconds > 0 ? (
              <View style={[styles.countStrip, { backgroundColor: c.midnight }]}>
                <Icon name="time-outline" size={18} color={c.gold} />
                <Text variant="small" color="#E7F0E9" style={{ flex: 1 }}>
                  {Date.now() < Date.parse(d.timings.suhoorEnds ?? '') ? 'Time until suhoor ends' : 'Time until iftar'}
                </Text>
                <Text variant="headline" color="#FAF7EF">{next.label}</Text>
              </View>
            ) : null}
            {d.nextPrayer ? <Text variant="small" muted>Next prayer: {PRAYER_LABEL[d.nextPrayer.name] ?? d.nextPrayer.name} at {d.nextPrayer.formatted} · {d.timings.notice}</Text> : <Text variant="small" muted>{d.timings.notice}</Text>}
          </Stack>
        </DeenCard>
      ) : (
        <DeenCard onPress={() => router.push('/deen/prayer-settings')} label="Open Salah settings">
          <Stack gap={space.xs}>
            <Text variant="cardTitle">Add your location for suhoor & iftar times</Text>
            <Text variant="small" muted>{d.timings.notice}</Text>
          </Stack>
        </DeenCard>
      )}

      {d.journeyToday ? (
        <DeenCard onPress={() => router.push({ pathname: '/deen/ramadan-journey-day', params: { day: String(d.journeyToday!.ramadanDay) } })} label="Open today’s Ramadan Journey day" style={{ backgroundColor: RAMADAN.emerald, borderColor: RAMADAN.gold }}>
          <Stack gap={space.sm}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" color={RAMADAN.gold}>TODAY’S JOURNEY · DAY {d.journeyToday.ramadanDay}</Text>
              <Icon name="arrow-forward-circle" size={24} color={RAMADAN.gold} />
            </Row>
            <Text variant="headline" color="#FAF7EF">{d.journeyToday.title}</Text>
            <Text variant="small" color="#D9E8DF" numberOfLines={3}>{d.journeyToday.reflectionBody}</Text>
            <Row wrap gap={space.xs}>
              <DeenPill label={`${d.journeyToday.quran.surah}:${d.journeyToday.quran.from}`} tone="gold" />
              <DeenPill label="Verified Quran passage" tone="soft" />
              <DeenPill label="Editorial reflection" tone="soft" />
            </Row>
          </Stack>
        </DeenCard>
      ) : null}

      {d.upcomingSession ? (
        <DeenCard onPress={() => router.push(d.upcomingSession!.kind === 'reading' ? '/deen/shared-reading' : '/deen/listen')} label="Open your shared session">
          <Row gap={space.sm}>
            <View style={[styles.mealIcon, { backgroundColor: c.soft }]}><Icon name={d.upcomingSession.kind === 'reading' ? 'book-outline' : 'headset-outline'} size={20} color={c.emerald} /></View>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={c.emerald}>UPCOMING SHARED SESSION · {d.upcomingSession.status.toUpperCase()}</Text>
              <Text variant="cardTitle">{d.upcomingSession.kind === 'reading' ? 'Shared Quran reading' : 'Shared Quran listening'} · Surah {d.upcomingSession.surah}</Text>
              <Text variant="small" muted>{d.upcomingSession.title ?? 'Tap to join, pause or decline.'}</Text>
            </Stack>
            <Icon name="chevron-forward" size={18} color={c.muted} />
          </Row>
        </DeenCard>
      ) : null}

      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon="map-outline" label="Journey" onPress={() => router.push('/deen/ramadan-journey')} />
        <Button size="sm" variant="secondary" icon="restaurant-outline" label="Kitchen" onPress={() => router.push('/deen/kitchen')} />
        <Button size="sm" variant="secondary" icon="calendar-outline" label="Calendar" onPress={() => router.push('/deen/ramadan-calendar')} />
        <Button size="sm" variant="secondary" icon="moon-outline" label="Last ten nights" onPress={() => router.push('/deen/last-ten')} />
        <Button size="sm" variant="secondary" icon="gift-outline" label="Eid Together" onPress={() => router.push('/deen/eid')} />
        <Button size="sm" variant="secondary" icon="home-outline" label="Ramadan home" onPress={() => router.push('/deen/ramadan-home')} />
        <Button size="sm" variant="secondary" icon="people-outline" label="Sessions" onPress={() => router.push('/deen/ramadan-sessions')} />
        <Button size="sm" variant="secondary" icon="journal-outline" label="Fasting journal" onPress={() => router.push('/deen/fasting')} />
        <Button size="sm" variant="secondary" icon="flag-outline" label="Quran goals" onPress={() => router.push('/deen/goals')} />
      </Row>

      {segment === 'afternoon' || segment === 'evening' ? (
        <Button variant="secondary" icon="restaurant-outline" label={segment === 'afternoon' ? 'Plan or check tonight’s iftar' : 'Open the iftar table plan'} onPress={() => router.push('/deen/kitchen')} />
      ) : null}
      {segment === 'evening' || segment === 'night' ? (
        <Row gap={space.xs} wrap>
          <Button size="sm" variant="secondary" icon="headset-outline" label="Listen together" onPress={() => router.push('/deen/listen')} />
          <Button size="sm" variant="secondary" icon="book-outline" label="Read together" onPress={() => router.push('/deen/shared-reading')} />
          <Button size="sm" variant="secondary" icon="create-outline" label="Write a Dua Letter" onPress={() => router.push('/deen/dua-letters')} />
        </Row>
      ) : null}

      {d.quranPlan ? (
        <DeenCard onPress={() => router.push('/deen/quran')} label="Open Quran">
          <Stack gap={space.xs}>
            <Text variant="label" color={c.emerald}>TODAY'S READING PLAN</Text>
            <Text variant="cardTitle">{d.quranPlan.title}</Text>
            <Text variant="small" muted>{d.quranPlan.todayPortion ?? 'No portion scheduled for today — adjust your plan any time.'}</Text>
            <DeenPill label={`${d.quranPlan.percent}% of plan read`} tone="soft" />
          </Stack>
        </DeenCard>
      ) : null}
      {d.dailyReflection ? (
        <DeenCard>
          <Stack gap={space.xs}>
            <Text variant="label" color={c.gold}>DAILY REFLECTION · EDITORIAL</Text>
            <Text variant="headline">{d.dailyReflection.title}</Text>
            <Text color={c.text} style={{ lineHeight: 24 }}>{d.dailyReflection.body}</Text>
          </Stack>
        </DeenCard>
      ) : null}
      {d.dailyDua ? (
        <DeenCard onPress={() => router.push('/deen/duas')} label="Open Dua library">
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}><Text variant="label" color={c.emerald}>DUA OF THE DAY</Text><Pill label="Cited · review pending" tone="surface" /></Row>
            {d.dailyDua.arabic ? <DeenArabic size={25}>{d.dailyDua.arabic}</DeenArabic> : <Text variant="small" muted>Quranic supplication — open to read the verified ayahs.</Text>}
            {d.dailyDua.meaning ? <Text variant="small" muted>{d.dailyDua.meaning}</Text> : null}
            <Text variant="caption" muted>{d.dailyDua.source}</Text>
          </Stack>
        </DeenCard>
      ) : null}
      <DeenSection title="My private Ramadan plan" subtitle="Just for you. Your spouse never sees this unless you share it in words.">
        <TextField label="Intentions, reading or charity plan" value={personalText} onChangeText={setPersonalText} placeholder="Read one juz, a little charity each Friday, call family on Sundays…" multiline maxLength={1200} />
        <Button size="sm" variant="secondary" icon="save-outline" label="Save private plan" loading={savePersonal.isPending} onPress={() => savePersonal.mutate(undefined as never)} />
      </DeenSection>
      {me.data?.couple ? (
        <DeenSection title="Our shared Ramadan plan" subtitle="Both of you can edit this gentle plan.">
          <TextField label="Shared intentions" value={sharedText} onChangeText={setSharedText} placeholder="Iftar together on weekends, help with groceries, host family once…" multiline maxLength={1200} />
          <Button size="sm" variant="secondary" icon="save-outline" label="Save shared plan" loading={saveShared.isPending} onPress={() => saveShared.mutate(undefined as never)} />
        </DeenSection>
      ) : null}
      <DeenSection title="Upcoming occasions" subtitle="Calculated Hijri dates — local sighting may differ.">
        {d.upcoming.map((o) => (
          <DeenCard key={o.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{o.name}</Text><Text variant="caption" muted>{o.start}</Text></Stack>
              <Pill label={o.inDays === 0 ? 'Today' : `in ${o.inDays}d`} tone="surface" />
            </Row>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenNotice tone="gold">{d.reviewNotice} {d.context.notice}</DeenNotice>
      <DeenNotice>No task or tick in this app is an obligation, and completing app activities is not equivalent to fulfilling religious obligations. Nothing here infers whether you are fasting or have completed a prayer.</DeenNotice>
    </Stack>
  );
}

export function RamadanCalendarScreen() {
  const c = useDeenColors();
  const [view, setView] = useState<'day' | 'week' | 'month' | 'agenda'>('month');
  const [focusDay, setFocusDay] = useState<string | null>(todayIso());
  const cal = useQuery({ queryKey: ['deen', 'ramadan', 'calendar', 'v2', view, focusDay], queryFn: () => api.deen.ramadan.calendarView({ view, day: focusDay ?? undefined }) });
  if (cal.isLoading) return <Loading layout="list" />;
  if (cal.isError || !cal.data) return <ErrorState message={errorText(cal.error)} onRetry={() => void cal.refetch()} />;
  const d = cal.data;
  const selected = d.focusDay ?? focusDay ?? d.start;
  const selectedWeek = weekDays(selected);
  const dayFor = (iso: string) => d.days.find((x) => x.day === iso);
  const agendaFor = (iso: string) => (d.agenda ?? []).filter((a) => a.day === iso);
  const selectedInfo = dayFor(selected);
  return (
    <Stack gap={space.md}>
      <View style={[styles.seasonHero, { borderColor: c.border }]}>
        <JourneyScene envKey="moonlit-arches" height={190} rounded={radius.xl}>
          <View style={styles.seasonOverlay}>
            <Text variant="label" color={RAMADAN.gold}>{d.year} AH · {d.timeZone}</Text>
            <Text variant="display" color="#FAF7EF" style={{ fontSize: 28, lineHeight: 34 }}>Ramadan calendar</Text>
            <Text variant="small" color="#E7E3D5">Gregorian and Hijri dates, prayer times, suhoor & iftar and your shared plans — private worship records never appear here.</Text>
          </View>
        </JourneyScene>
      </View>
      <DeenNotice>{d.notice} Preview only shared plans and explicitly shared calendar events.</DeenNotice>
      {!d.days.some((x) => x.fajr) ? <DeenNotice tone="gold" icon="location-outline">Add a location in Salah settings to calculate suhoor and iftar times. You can still use the shared agenda.</DeenNotice> : null}
      <Segmented value={view} onChange={setView} label="Calendar view" options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'agenda', label: 'Agenda' }]} />
      <DateField label="Focus day (select any date to view)" value={focusDay} onChange={setFocusDay} />

      {view === 'day' ? (
        <Stack gap={space.sm}>
          {selectedInfo ? (
            <DeenCard>
              <Stack gap={space.sm}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="label" color={c.gold}>RAMADAN DAY {selectedInfo.ramadanDay}</Text>
                    <Text variant="headline">{selectedInfo.weekday} · {selectedInfo.day}</Text>
                    <Text variant="small" muted>{selectedInfo.hijri ? `${selectedInfo.hijri.day}/${selectedInfo.hijri.month}/${selectedInfo.hijri.year} AH · ` : ''}calculated, local sighting may differ</Text>
                  </Stack>
                  {selectedInfo.day === d.today ? <DeenPill label="Today" tone="emerald" /> : null}
                </Row>
                <Row gap={space.sm}>
                  <View style={[styles.timeBox, { backgroundColor: c.soft, borderColor: c.border }]}><Text variant="caption" muted>SUHOOR ENDS</Text><Text variant="headline" color={c.emerald}>{selectedInfo.formatted?.suhoorEnds ?? selectedInfo.formatted?.fajr ?? '—'}</Text></View>
                  <View style={[styles.timeBox, { backgroundColor: c.goldSoft, borderColor: c.border }]}><Text variant="caption" muted>IFTAR</Text><Text variant="headline" color={c.gold}>{selectedInfo.formatted?.iftar ?? selectedInfo.formatted?.maghrib ?? '—'}</Text></View>
                </Row>
                {selectedInfo.prayerTimes ? (
                  <Stack gap={4}>
                    <Text variant="label" color={c.emerald}>PRAYER TIMES</Text>
                    {Object.entries(selectedInfo.prayerTimes).map(([name, time]) => <Row key={name} style={{ justifyContent: 'space-between' }}><Text variant="small" muted>{name[0]!.toUpperCase() + name.slice(1)}</Text><Text variant="small" weight="semibold">{time}</Text></Row>)}
                  </Stack>
                ) : <Text variant="caption" muted>Add a location to see calculated prayer times.</Text>}
              </Stack>
            </DeenCard>
          ) : <DeenNotice tone="gold">This date is outside the selected Ramadan {d.year} AH.</DeenNotice>}
          <DeenSection title="Shared plans on this day" subtitle="Only explicitly shared meals, sessions and calendar events.">
            {agendaFor(selected).length === 0 ? <Text variant="small" muted>Nothing shared on this day yet. You can add shared plans in Ramadan Kitchen or the Islamic calendar.</Text> : agendaFor(selected).map((a, i) => (
              <DeenCard key={`${a.kind}-${a.title}-${i}`}>
                <Stack gap={2}><Text variant="label" color={c.gold}>{a.kind.toUpperCase()}</Text><Text weight="semibold">{a.title}</Text>{a.detail ? <Text variant="small" muted>{a.detail}</Text> : null}</Stack>
              </DeenCard>
            ))}
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" icon="restaurant-outline" label="Plan a meal" onPress={() => router.push('/deen/kitchen')} />
              <Button size="sm" variant="secondary" icon="calendar-outline" label="Add shared event" onPress={() => router.push('/deen/calendar')} />
            </Row>
          </DeenSection>
          <Text variant="caption" muted>{d.personalReminders ? `${d.personalReminders} personal Ramadan reminder(s) configured · ` : ''}Personal reminders are private to you and never displayed in shared views.</Text>
        </Stack>
      ) : null}

      {view === 'week' ? (
        <Stack gap={space.sm}>
          <Text variant="headline">Week of {selectedWeek[0]}</Text>
          {selectedWeek.map((iso) => {
            const info = dayFor(iso);
            const items = agendaFor(iso);
            return (
              <DeenCard key={iso} style={iso === d.today ? { borderColor: c.emerald } : undefined}>
                <Stack gap={space.xs}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text weight="semibold">{new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })}</Text>
                    {info ? <DeenPill label={`Ramadan ${info.ramadanDay}`} tone={iso === d.today ? 'emerald' : 'soft'} /> : <DeenPill label="Outside Ramadan" tone="soft" />}
                  </Row>
                  {info?.formatted ? <Text variant="caption" muted>Suhoor ends {info.formatted.suhoorEnds ?? info.formatted.fajr} · Iftar {info.formatted.iftar ?? info.formatted.maghrib}</Text> : null}
                  {items.length ? items.map((a, i) => <Text key={i} variant="small" color={c.text}>• {a.title}{a.detail ? ` — ${a.detail}` : ''}</Text>) : <Text variant="caption" muted>No shared plans.</Text>}
                </Stack>
              </DeenCard>
            );
          })}
        </Stack>
      ) : null}

      {view === 'month' ? (
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Stack gap={2}><Text variant="headline">{d.start} → {d.end}</Text><Text variant="caption" muted>{d.days.length} days · local offset {d.offsetDays >= 0 ? '+' : ''}{d.offsetDays}d</Text></Stack>
          </Row>
          {d.days.map((dayInfo) => (
            <Pressable key={dayInfo.day} accessibilityRole="button" accessibilityLabel={`Open day ${dayInfo.ramadanDay}, ${dayInfo.day}`} onPress={() => { setFocusDay(dayInfo.day); setView('day'); }}
              style={[styles.calRow, { backgroundColor: dayInfo.day === d.today ? c.soft : c.card, borderColor: dayInfo.day === d.today ? c.emerald : c.border }]}>
              <View style={[styles.calDay, { backgroundColor: RAMADAN.navy }]}><Text variant="caption" weight="bold" color={RAMADAN.gold}>{dayInfo.ramadanDay}</Text></View>
              <Stack gap={1} style={{ flex: 1 }}>
                <Text weight="semibold">{dayInfo.weekday} · {dayInfo.day}</Text>
                <Text variant="caption" muted>{dayInfo.formatted ? `Suhoor ends ${dayInfo.formatted.suhoorEnds ?? dayInfo.formatted.fajr} · Iftar ${dayInfo.formatted.iftar ?? dayInfo.formatted.maghrib}` : 'Times unavailable without a location'}</Text>
                {agendaFor(dayInfo.day).length ? <Text variant="caption" color={c.gold}>{agendaFor(dayInfo.day).length} shared plan(s)</Text> : null}
              </Stack>
              {dayInfo.day === d.today ? <DeenPill label="Today" tone="emerald" /> : null}
            </Pressable>
          ))}
        </Stack>
      ) : null}

      {view === 'agenda' ? (
        <Stack gap={space.sm}>
          {(d.agenda ?? []).length === 0 ? <Text variant="small" muted>No shared plans yet. Meals, shared reading/listening sessions and shared calendar events will appear here. Private fasting and prayer records never do.</Text> : (d.agenda ?? []).map((a, i) => (
            <DeenCard key={`${a.day}-${a.kind}-${i}`}>
              <Stack gap={2}>
                <Row style={{ justifyContent: 'space-between' }}><Text variant="label" color={c.gold}>{a.kind.toUpperCase()}</Text><Text variant="caption" muted>{a.day}</Text></Row>
                <Text weight="semibold">{a.title}</Text>
                {a.detail ? <Text variant="small" muted>{a.detail}</Text> : null}
              </Stack>
            </DeenCard>
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
}

function weekDays(day: string): string[] {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return [];
  const offset = (date.getUTCDay() + 6) % 7;
  const start = new Date(date.getTime() - offset * 86_400_000);
  return Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10));
}

const FAST_LABEL: Record<FastingRecordDto['status'], string> = { fasted: 'Fasted', missed: 'Did not fast', excused: 'Excused — no details needed', not_fasting: 'Not fasting today' };

export function FastingScreen() {
  const toast = useToast();
  const list = useQuery({ queryKey: ['deen', 'fasting'], queryFn: () => api.deen.fasting.list({ includeShared: true }) });
  const summary = useQuery({ queryKey: ['deen', 'fasting', 'summary'], queryFn: api.deen.fasting.summary });
  const [day, setDay] = useState<string | null>(todayIso());
  const [kind, setKind] = useState<FastingRecordDto['kind']>('ramadan');
  const [status, setStatus] = useState<FastingRecordDto['status']>('fasted');
  const [note, setNote] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [confirmClear, setConfirmClear] = useState(false);
  const save = useAction(async () => api.deen.fasting.save({ day: day ?? todayIso(), kind, status, note: note.trim() || null, visibility }), { invalidate: [['deen', 'fasting']], onDone: () => { setNote(''); toast({ message: visibility === 'shared' ? 'Saved and shared with your spouse.' : 'Saved privately.', tone: 'success' }); } });
  const update = useAction(async ({ id, visibility: vis }: { id: string; visibility: 'private' | 'shared' }) => api.deen.fasting.update(id, { visibility: vis }), { invalidate: [['deen', 'fasting']] });
  const remove = useAction(async (id: string) => api.deen.fasting.remove(id), { invalidate: [['deen', 'fasting']] });
  const clear = useAction(async () => api.deen.fasting.clear(), { invalidate: [['deen', 'fasting']], onDone: () => { setConfirmClear(false); toast({ message: 'Fasting journal cleared.', tone: 'success' }); } });
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="ramadan" eyebrow="PRIVATE BY DEFAULT" title="Fasting journal" body="A personal record, or a shared note only when you choose. No reasons are ever requested." />
      <DeenNotice icon="lock-closed-outline">Fasting records are private by default and are never shared with your spouse automatically. You never need to disclose health, menstruation, pregnancy, travel or any reason for not fasting.</DeenNotice>
      <DeenSection title="Add or update an entry">
        <DateField label="Day" value={day} onChange={setDay} />
        <Select label="Kind" value={kind} onChange={setKind} options={[{ value: 'ramadan', label: 'Ramadan' }, { value: 'voluntary', label: 'Voluntary fast' }, { value: 'qada', label: 'Make-up fast' }, { value: 'vow', label: 'Vow' }]} />
        <Select label="How would you like to record it?" value={status} onChange={setStatus} options={[
          { value: 'fasted', label: 'Fasted' }, { value: 'not_fasting', label: 'Not fasting today' },
          { value: 'excused', label: 'Excused — no details needed' }, { value: 'missed', label: 'Did not fast (optional note)' },
        ]} />
        <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="Only if you want to remember something." multiline maxLength={600} />
        <Segmented value={visibility} onChange={setVisibility} label="Visibility" options={[{ value: 'private', label: 'Only me', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share this day', icon: 'people-outline' }]} />
        <Button label="Save fasting entry" icon="save-outline" loading={save.isPending} onPress={() => save.mutate(undefined as never)} />
      </DeenSection>
      {summary.data ? (
        <Row gap={space.xs} wrap>
          <DeenStat label="Entries" value={String(summary.data.total)} hint="Private summary" />
          <DeenStat label="Fasted days" value={String(summary.data.counts.ramadan_fasted ?? 0)} hint="Ramadan records" />
          <DeenStat label="Voluntary" value={String(summary.data.counts.voluntary_fasted ?? 0)} hint="Your own record" />
        </Row>
      ) : null}
      {summary.data ? <DeenNotice>{summary.data.notice}</DeenNotice> : null}
      <DeenSection title="My entries">
        {list.data.items.length === 0 ? <Text variant="small" muted>No fasting entries yet.</Text> : list.data.items.map((f) => (
          <DeenCard key={f.id}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{f.day} · {FAST_LABEL[f.status]}</Text><Text variant="caption" muted>{f.kind}{f.note ? ` · ${f.note}` : ''}</Text></Stack>
                <DeenPill label={f.visibility === 'shared' ? 'Shared' : 'Private'} tone={f.visibility === 'shared' ? 'gold' : 'soft'} />
              </Row>
              <Row wrap gap={space.xs}>
                <Button size="sm" variant="secondary" label={f.visibility === 'shared' ? 'Make private' : 'Share this day'} onPress={() => update.mutate({ id: f.id, visibility: f.visibility === 'shared' ? 'private' : 'shared' })} />
                <Button size="sm" variant="outline" label="Delete" onPress={() => remove.mutate(f.id)} />
              </Row>
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      {list.data.shared.length > 0 ? (
        <DeenSection title="Shared by your spouse" subtitle="Only entries your spouse explicitly chose to share.">
          {list.data.shared.map((f) => (
            <DeenCard key={f.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text>{f.day} · {FAST_LABEL[f.status]}</Text>
                <DeenPill label="Shared voluntarily" tone="gold" />
              </Row>
            </DeenCard>
          ))}
        </DeenSection>
      ) : null}
      <Button variant="danger" label="Clear my fasting history" icon="trash-outline" onPress={() => setConfirmClear(true)} />
      <Dialog visible={confirmClear} title="Clear fasting history?" body="This permanently deletes all your private fasting entries. It cannot be undone." confirmLabel="Delete all entries" destructive loading={clear.isPending} onConfirm={() => clear.mutate(undefined as never)} onClose={() => setConfirmClear(false)} />
    </Stack>
  );
}

export function MealsScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const me = useMe();
  const meals = useQuery({ queryKey: ['deen', 'meals'], queryFn: () => api.deen.meals.list() });
  const recipes = useQuery({ queryKey: ['deen', 'meals', 'recipes'], queryFn: () => api.deen.meals.recipes() });
  const [day, setDay] = useState<string | null>(todayIso());
  const [meal, setMeal] = useState<'suhoor' | 'iftar'>('iftar');
  const [title, setTitle] = useState('');
  const [recipeKey, setRecipeKey] = useState<string | null>(null);
  const [servings, setServings] = useState('2');
  const [guests, setGuests] = useState('0');
  const [notes, setNotes] = useState('');
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const [grocery, setGrocery] = useState('');
  const [groceryQty, setGroceryQty] = useState('');
  const [showRecipes, setShowRecipes] = useState(false);
  const createMeal = useAction(async () => api.deen.meals.create({ day: day ?? todayIso(), meal, title: title.trim(), recipeKey, servings: Math.max(1, Number(servings) || 2), guestCount: Math.max(0, Number(guests) || 0), notes: notes.trim() || null, assignedTo: assignedTo || null }), { invalidate: [['deen', 'meals']], onDone: () => { setTitle(''); setNotes(''); setRecipeKey(null); setGuests('0'); toast({ message: 'Meal plan saved.', tone: 'success' }); } });
  const removeMeal = useAction(async (id: string) => api.deen.meals.remove(id), { invalidate: [['deen', 'meals']] });
  const addGrocery = useAction(async () => api.deen.meals.addGrocery({ label: grocery.trim(), quantity: groceryQty.trim() || null }), { invalidate: [['deen', 'meals']], onDone: () => { setGrocery(''); setGroceryQty(''); } });
  const checkGrocery = useAction(async ({ id, checked }: { id: string; checked: boolean }) => api.deen.meals.updateGrocery(id, { checked }), { invalidate: [['deen', 'meals']] });
  const removeGrocery = useAction(async (id: string) => api.deen.meals.removeGrocery(id), { invalidate: [['deen', 'meals']] });
  if (meals.isLoading) return <Loading layout="cards" />;
  if (meals.isError || !meals.data) return <ErrorState message={errorText(meals.error)} onRetry={() => void meals.refetch()} />;
  const partner = me.data?.couple?.partner;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="ramadan" eyebrow="SHARED TABLE" title="Meals together" body="Plan suhoor and iftar, share the grocery list and prepare gently together." />
      <DeenSection title="Add a meal plan">
        <DateField label="Day" value={day} onChange={setDay} />
        <Segmented value={meal} onChange={setMeal} label="Meal" options={[{ value: 'suhoor', label: 'Suhoor', icon: 'cafe-outline' }, { value: 'iftar', label: 'Iftar', icon: 'restaurant-outline' }]} />
        <TextField label="Meal" value={title} onChangeText={setTitle} placeholder="Lentil soup & dates" maxLength={120} />
        <Select label="Recipe idea (optional)" value={recipeKey} onChange={setRecipeKey} options={(recipes.data?.items ?? []).map((r) => ({ value: r.key, label: r.title, description: r.summary }))} />
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TextField label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><TextField label="Guests" value={guests} onChangeText={setGuests} keyboardType="number-pad" /></View>
        </Row>
        {partner ? (
          <Select label="Who is preparing?" value={assignedTo} onChange={setAssignedTo} options={[{ value: me.data!.user.id, label: 'Me' }, { value: partner.id, label: partner.displayName ?? 'My spouse' }]} />
        ) : null}
        <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Allergies, timing, shopping notes…" multiline maxLength={600} />
        <Button label="Save meal plan" icon="restaurant-outline" loading={createMeal.isPending} disabled={!title.trim()} onPress={() => createMeal.mutate(undefined as never)} />
      </DeenSection>
      <DeenSection title="Planned meals" subtitle="Both spouses can edit the shared plan.">
        {meals.data.items.length === 0 ? <Text variant="small" muted>No meals planned yet. Keep it simple.</Text> : meals.data.items.map((m) => (
          <DeenCard key={m.id}>
            <Row gap={space.sm}>
              <View style={[styles.mealIcon, { backgroundColor: m.meal === 'suhoor' ? c.soft : c.goldSoft }]}><Icon name={m.meal === 'suhoor' ? 'cafe-outline' : 'restaurant-outline'} size={20} color={m.meal === 'suhoor' ? c.emerald : c.gold} /></View>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text weight="semibold">{m.title}</Text>
                <Text variant="caption" muted>{m.day} · {m.meal} · {m.servings} servings{m.guestCount ? ` · ${m.guestCount} guests` : ''}{m.assignedTo ? ` · ${m.assignedTo === me.data?.user.id ? 'Me' : partner?.displayName ?? 'Spouse'}` : ''}</Text>
                {m.notes ? <Text variant="caption" muted>{m.notes}</Text> : null}
              </Stack>
              <IconButton icon="trash-outline" size={36} label="Remove meal" onPress={() => removeMeal.mutate(m.id)} />
            </Row>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenSection title="Shared grocery list">
        <Row gap={space.sm}>
          <View style={{ flex: 2 }}><TextField label="Grocery item" value={grocery} onChangeText={setGrocery} placeholder="Red lentils" /></View>
          <View style={{ flex: 1 }}><TextField label="Qty" value={groceryQty} onChangeText={setGroceryQty} placeholder="1 kg" /></View>
        </Row>
        <Button size="sm" variant="secondary" label="Add item" icon="add-circle-outline" loading={addGrocery.isPending} disabled={!grocery.trim()} onPress={() => addGrocery.mutate(undefined as never)} />
        {meals.data.groceries.map((g) => (
          <Row key={g.id} gap={space.xs} style={[styles.groceryRow, { borderColor: c.border, backgroundColor: c.card }]}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: g.checked }} accessibilityLabel={`${g.label}${g.quantity ? `, ${g.quantity}` : ''}`} onPress={() => checkGrocery.mutate({ id: g.id, checked: !g.checked })} style={[styles.check, { borderColor: g.checked ? c.emerald : c.border, backgroundColor: g.checked ? c.emerald : 'transparent' }]}>
              {g.checked ? <Icon name="checkmark" size={14} color="#FFFDF7" /> : null}
            </Pressable>
            <Text style={{ flex: 1, textDecorationLine: g.checked ? 'line-through' : 'none' }} color={g.checked ? c.muted : c.text}>{g.label}{g.quantity ? ` · ${g.quantity}` : ''}</Text>
            <IconButton icon="close-outline" size={32} label={`Remove ${g.label}`} onPress={() => removeGrocery.mutate(g.id)} />
          </Row>
        ))}
      </DeenSection>
      <DeenSection title="Recipe ideas" subtitle="Original NOOR recipes with allergens and food-safety notes." action={<Button size="sm" variant="tertiary" label={showRecipes ? 'Hide' : 'Show'} onPress={() => setShowRecipes((v) => !v)} />}>
        {showRecipes && recipes.data ? recipes.data.items.map((r) => (
          <DeenCard key={r.key}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle">{r.title}</Text><Pill label={r.meal === 'both' ? 'Suhoor or iftar' : r.meal} tone="surface" /></Row>
              <Text variant="small" muted>{r.summary}</Text>
              <Text variant="caption" color={c.emerald}>Ingredients: {r.ingredients.join(', ')}</Text>
              <Text variant="caption" muted>Steps: {r.steps.join(' ')}</Text>
              <Text variant="caption" color={c.gold}>Allergens: {r.allergens.length ? r.allergens.join(', ') : 'None highlighted — check labels.'}</Text>
              <Text variant="caption" muted>Food safety: {r.foodSafety}</Text>
            </Stack>
          </DeenCard>
        )) : <Text variant="small" muted>Open recipe ideas for 8 original, tested-style suggestions with allergen and food safety notes. No medical or nutritional claims.</Text>}
      </DeenSection>
      <DeenNotice>Guest counts and meal plans are shared with your spouse. This is meal planning only, not medical or nutritional advice.</DeenNotice>
    </Stack>
  );
}

export function LastTenScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const data = useQuery({ queryKey: ['deen', 'ramadan', 'last-ten'], queryFn: api.deen.ramadan.lastTen });
  const [plan, setPlan] = useState('');
  const [inited, setInited] = useState(false);
  const [journal, setJournal] = useState('');
  useEffect(() => { if (data.data && !inited) { setInited(true); setPlan(String(data.data.plan.intentions ?? '')); } }, [data.data, inited]);
  const save = useAction(async () => api.deen.ramadan.saveLastTenPlan({ ...(data.data?.plan ?? {}), intentions: plan.trim() }), { invalidate: [['deen', 'ramadan', 'last-ten']], onDone: () => toast({ message: 'Last ten nights plan saved privately.', tone: 'success' }) });
  const saveJournal = useAction(async () => api.deen.journal.create({ context: 'last_ten', refKey: 'last-ten', title: 'Last ten nights reflection', body: journal.trim() }), {
    invalidate: [['deen', 'ramadan', 'last-ten'], ['deen', 'journal']], onDone: () => { setJournal(''); toast({ message: 'Reflection saved privately.', tone: 'success' }); },
  });
  const removeJournal = useAction(async (id: string) => api.deen.journal.remove(id), { invalidate: [['deen', 'ramadan', 'last-ten']] });
  if (data.isLoading) return <Loading layout="cards" />;
  if (data.isError || !data.data) return <ErrorState message={errorText(data.error)} onRetry={() => void data.refetch()} />;
  const d = data.data;
  const firstPassage = d.qadrPassage.ayahs[0];
  const firstTranslation = firstPassage?.translations[0];
  return (
    <Stack gap={space.lg}>
      <View style={[styles.seasonHero, { borderColor: c.border }]}>
        <JourneyScene envKey="river-lanterns" height={222} rounded={radius.xl}>
          <View style={styles.seasonOverlay}>
            <Text variant="label" color={RAMADAN.gold}>NIGHTS 21–30 · SEEK THE NIGHT</Text>
            <Text variant="display" color="#FAF7EF" style={{ fontSize: 30, lineHeight: 36 }}>The last ten nights</Text>
            <Text variant="small" color="#E9E1D2">A quiet nighttime guide for supplication, Qur’an, reflection and planning — without dating Laylat al-Qadr.</Text>
          </View>
        </JourneyScene>
      </View>
      <DeenNotice tone="gold">Laylat al-Qadr is not dated in this app, and no spiritual outcome is guaranteed. The exact night is known only to Allah; the Prophet ﷺ taught seeking it in the odd nights of the last ten. Use these nights gently, without pressure.</DeenNotice>

      <DeenSection title={`Nights of Ramadan ${d.year} AH`} subtitle="Odd nights are marked as a gentle prompt for dua, Qur’an and reflection.">
        {d.nights.map((n) => (
          <View key={n.night} style={[styles.nightRow, { backgroundColor: n.today ? c.soft : c.card, borderColor: n.odd ? c.gold : c.border }]}>
            <View style={[styles.calDay, { backgroundColor: n.odd ? c.gold : RAMADAN.navy }]}><Text variant="caption" weight="bold" color={n.odd ? c.deep : '#FAF7EF'}>{n.night}</Text></View>
            <Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{n.weekday} · {n.day}</Text><Text variant="caption" muted>{n.odd ? 'Odd night — a prompt for dua, Qur’an and reflection' : 'Evening of Ramadan'}</Text></Stack>
            {n.today ? <DeenPill label="Today" tone="emerald" /> : null}
          </View>
        ))}
      </DeenSection>

      <DeenSection title="Surah Al-Qadr · verified text" subtitle="Read directly from the verified Tanzil text with a licensed translation.">
        <DeenCard>
          <Stack gap={space.sm}>
            {d.qadrPassage.ayahs.map((a) => {
              const t = a.translations[0];
              return (
                <Stack key={`${a.surah}:${a.ayah}`} gap={space.xs}>
                  <Text variant="label" color={c.gold}>{a.surah}:{a.ayah} · {d.qadrPassage.surahName}</Text>
                  <DeenArabic size={26}>{a.textUthmani}</DeenArabic>
                  {t ? <Text variant="small" muted style={{ lineHeight: 22 }}>{t.text}</Text> : null}
                </Stack>
              );
            })}
            {firstTranslation ? <Text variant="caption" muted>{firstTranslation.title} · v{firstTranslation.version} · QuranEnc.com</Text> : null}
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" icon="book-outline" label="Open in Quran reader" onPress={() => router.push({ pathname: '/deen/surah', params: { number: '97', ayah: '1' } })} />
              <Button size="sm" variant="secondary" icon="sparkles-outline" label="Listen in Immersion" onPress={() => router.push({ pathname: '/deen/immersion', params: { surah: '97' } })} />
            </Row>
          </Stack>
        </DeenCard>
      </DeenSection>

      {d.laylatDua ? (
        <DeenSection title="A supplication for these nights" subtitle="Sourced supplication with its citation; scholarly review remains pending.">
          <DeenCard onPress={() => router.push({ pathname: '/deen/dua', params: { id: d.laylatDua!.id } })} label="Open this supplication">
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle" style={{ flex: 1 }}>{d.laylatDua.title?.en ?? 'Supplication'}</Text><DeenPill label="Cited" tone="gold" /></Row>
              {d.laylatDua.arabic ? <DeenArabic size={26}>{d.laylatDua.arabic}</DeenArabic> : <Text variant="small" muted>Open the Dua library for the verified reference.</Text>}
              {d.laylatDua.transliteration ? <Text variant="small" color={c.emerald}>{d.laylatDua.transliteration}</Text> : null}
              {d.laylatDua.meaning ? <Text variant="small" muted>{d.laylatDua.meaning}</Text> : null}
              <Text variant="caption" muted>{d.laylatDua.source}</Text>
            </Stack>
          </DeenCard>
        </DeenSection>
      ) : null}

      <DeenSection title="Reflections for the last ten days" subtitle="Editorial reflections with verified passages. Tap a day to open it fully.">
        {d.journeyDays.map((day) => (
          <DeenCard key={day.ramadanDay}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="label" color={c.gold}>DAY {day.ramadanDay} · {day.theme.toUpperCase()}</Text>
                <DeenPill label={`${day.quran.surah}:${day.quran.from}${day.quran.to !== day.quran.from ? `–${day.quran.to}` : ''}`} tone="soft" />
              </Row>
              <Text variant="cardTitle">{day.title}</Text>
              <Text variant="small" color={c.text} style={{ lineHeight: 22 }}>{day.reflectionBody}</Text>
              {day.dua ? <Text variant="caption" muted>Supplication: {day.dua.title?.en ?? 'Cited dua'} · {day.dua.source}</Text> : null}
              <Text variant="caption" muted>{day.reflectionAttribution}</Text>
              <Row wrap gap={space.xs}>
                <Button size="sm" variant="secondary" icon="book-outline" label="Open this day" onPress={() => router.push({ pathname: '/deen/ramadan-journey-day', params: { day: String(day.ramadanDay) } })} />
                <Button size="sm" variant="tertiary" icon="book-outline" label="Read passage" onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(day.quran.surah), ayah: String(day.quran.from) } })} />
              </Row>
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>

      <DeenSection title="My private worship plan" subtitle="Optional and private. Only you can see it.">
        <TextField label="Intentions for these nights" value={plan} onChangeText={setPlan} placeholder="Dua list, Quran portion, quiet reflection, charity…" multiline maxLength={2000} />
        <Button size="sm" variant="secondary" label="Save private plan" icon="save-outline" loading={save.isPending} onPress={() => save.mutate(undefined as never)} />
      </DeenSection>

      <DeenSection title="Private reflection journal" subtitle="Never shared automatically, never scored.">
        <DeenNotice icon="lock-closed-outline">These reflections stay private to you. Nothing is broadcast or shown to your spouse unless you choose to share in your own words.</DeenNotice>
        <TextField label="Write a reflection" value={journal} onChangeText={setJournal} placeholder="What are you asking for in these nights?" multiline maxLength={4000} />
        <Button size="sm" label="Save reflection privately" icon="save-outline" loading={saveJournal.isPending} disabled={!journal.trim()} onPress={() => saveJournal.mutate(undefined as never)} />
        {d.journalEntries.length ? d.journalEntries.slice(0, 6).map((j) => (
          <DeenCard key={j.id}>
            <Stack gap={2}>
              <Row style={{ justifyContent: 'space-between' }}><Text variant="label" color={c.gold}>{j.context === 'last_ten' ? 'LAST TEN NIGHTS' : 'RAMADAN JOURNEY'} · {new Date(j.updatedAt).toLocaleDateString()}</Text><IconButton icon="trash-outline" size={32} label="Delete this private journal entry" onPress={() => removeJournal.mutate(j.id)} /></Row>
              <Text variant="small" color={c.text}>{j.body}</Text>
            </Stack>
          </DeenCard>
        )) : null}
      </DeenSection>

      {d.content.length > 0 ? (
        <DeenSection title="Published learning">
          {d.content.map((item) => <DeenCard key={item.id}><Stack gap={4}><Text variant="cardTitle">{item.title}</Text><Text variant="small" muted>{item.body}</Text><Text variant="caption" muted>{item.sourceTitle ?? ''}</Text></Stack></DeenCard>)}
        </DeenSection>
      ) : null}

      <DeenNotice tone="gold">{d.notice}</DeenNotice>
      <Row wrap gap={space.xs}>
        {d.shortcuts.map((sc) => (
          <Button key={sc.key} size="sm" variant="secondary" icon={sc.key === 'charity' ? 'hand-left-outline' : sc.key === 'immersion' ? 'sparkles-outline' : sc.key === 'journey' ? 'map-outline' : 'book-outline'} label={sc.label} onPress={() => router.push(sc.route as never)} />
        ))}
        <Button size="sm" variant="secondary" icon="notifications-outline" label="Flexible reminders" onPress={() => router.push('/deen/reminders')} />
        <Button size="sm" variant="secondary" icon="flower-outline" label="Dua Letters" onPress={() => router.push('/deen/dua-letters')} />
      </Row>
    </Stack>
  );
}

export function EidScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const eid = useQuery({ queryKey: ['deen', 'eid'], queryFn: api.deen.eid.overview });
  const me = useMe();
  const [plan, setPlan] = useState('');
  const [planInit, setPlanInit] = useState(false);
  const [checklist, setChecklist] = useState<{ label: string; done: boolean }[]>([]);
  const [message, setMessage] = useState('');
  const [cardKey, setCardKey] = useState('eid-lantern');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    if (eid.data && !planInit) {
      setPlanInit(true);
      setPlan(String(eid.data.plan.intentions ?? ''));
      const stored = Array.isArray(eid.data.plan.checklist) ? eid.data.plan.checklist as { label?: unknown; done?: unknown }[] : null;
      const list = stored?.length ? stored.map((x) => ({ label: String(x.label ?? ''), done: Boolean(x.done) })).filter((x) => x.label) : eid.data.prepSuggestions.checklist.map((label) => ({ label, done: false }));
      setChecklist(list);
    }
  }, [eid.data, planInit]);
  const kind: 'eid_al_fitr' | 'eid_al_adha' = eid.data?.next?.kind === 'eid_al_adha' ? 'eid_al_adha' : 'eid_al_fitr';
  const savePlan = useAction(async () => api.deen.eid.savePlan({ kind, plan: { ...(eid.data?.plan ?? {}), intentions: plan.trim(), checklist } }), { invalidate: [['deen', 'eid']], onDone: () => toast({ message: 'Eid plan saved for both of you.', tone: 'success' }) });
  const sendGreeting = useAction(async () => api.deen.eid.sendGreeting({ kind, message: message.trim(), cardKey }), { invalidate: [['deen', 'eid']], onDone: () => { setMessage(''); toast({ message: 'Eid greeting sent to your spouse.', tone: 'success' }); } });
  const openGreeting = useAction(async (id: string) => api.deen.eid.openGreeting(id), { invalidate: [['deen', 'eid']], onDone: (res) => setRevealed((r) => ({ ...r, [res.id]: true })) });
  const addMemory = useAction(async (mediaId: string) => api.deen.eid.addMemory({ mediaId, caption: caption.trim() || null }), { invalidate: [['deen', 'eid']], onDone: () => { setCaption(''); toast({ message: 'Eid memory added privately for your couple.', tone: 'success' }); } });
  const removeMemory = useAction(async (id: string) => api.deen.eid.deleteMemory(id), { invalidate: [['deen', 'eid']] });
  const addPhoto = async () => {
    setUploading(true);
    try { const picked = await pickPhoto(); if (picked) addMemory.mutate(picked.mediaId); } catch { toast({ message: 'Could not add that photo right now.', tone: 'error' }); }
    setUploading(false);
  };
  if (eid.isLoading) return <Loading layout="hero" />;
  if (eid.isError || !eid.data) return <ErrorState message={errorText(eid.error)} onRetry={() => void eid.refetch()} />;
  const d = eid.data;
  const paired = me.data?.couple?.status === 'paired';
  const myId = me.data?.user.id;
  return (
    <Stack gap={space.lg}>
      <View style={[styles.seasonHero, { borderColor: c.border }]}>
        <JourneyScene envKey="eid-courtyard" height={224} rounded={radius.xl}>
          <View style={styles.seasonOverlay}>
            <Text variant="label" color="#F6D9A6">{d.next ? `${d.next.name.toUpperCase()} · ESTIMATED IN ${d.next.inDays} DAY${d.next.inDays === 1 ? '' : 'S'}` : 'EID TOGETHER'}</Text>
            <Text variant="display" color="#FAF7EF" style={{ fontSize: 30, lineHeight: 35 }}>Eid Together</Text>
            <Text variant="small" color="#EAF3EC">Prepare a joyful, simple celebration, share photos and send a personal greeting.</Text>
          </View>
        </JourneyScene>
      </View>
      {d.eids.length ? (
        <DeenCard>
          <Stack gap={space.xs}>
            {d.eids.map((e) => (
              <Row key={e.kind} style={{ justifyContent: 'space-between' }}>
                <Stack gap={1} style={{ flex: 1 }}><Text variant="cardTitle">{e.name}</Text><Text variant="caption" muted>{e.day} · estimated calculation — never confirmed unless verified locally</Text></Stack>
                <DeenPill label={e.inDays === 0 ? 'Today' : `in ${e.inDays}d`} tone="gold" />
              </Row>
            ))}
            <DeenNotice tone="gold">{d.notice}</DeenNotice>
          </Stack>
        </DeenCard>
      ) : null}
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon="home-outline" label="Eid home decorations" onPress={() => router.push('/deen/ramadan-home')} />
        <Button size="sm" variant="secondary" icon="restaurant-outline" label="Eid meal planning" onPress={() => router.push('/deen/kitchen')} />
        <Button size="sm" variant="secondary" icon="people-outline" label="Together sessions" onPress={() => router.push('/deen/ramadan-sessions')} />
      </Row>

      {paired ? (
        <DeenSection title="Our Eid preparation" subtitle="A shared checklist and gentle notes. Nothing is scored.">
          {checklist.map((item, i) => (
            <Pressable key={`${item.label}-${i}`} accessibilityRole="checkbox" accessibilityState={{ checked: item.done }} onPress={() => setChecklist((list) => list.map((x, xi) => xi === i ? { ...x, done: !x.done } : x))}
              style={({ pressed }) => [styles.checkRow, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.85 : 1 }]}>
              <View style={[styles.check, { borderColor: item.done ? c.emerald : c.border, backgroundColor: item.done ? c.emerald : 'transparent' }]}>{item.done ? <Icon name="checkmark" size={13} color="#FFFDF7" /> : null}</View>
              <Text variant="small" color={item.done ? c.muted : c.text} style={{ flex: 1, textDecorationLine: item.done ? 'line-through' : 'none' }}>{item.label}</Text>
            </Pressable>
          ))}
          <TextField label="Celebration notes" value={plan} onChangeText={setPlan} placeholder="Family visit after Eid prayer, simple lunch, a small gift, sadaqah for the children…" multiline maxLength={1500} />
          <Row wrap gap={space.xs}>
            {Object.entries({ visits: 'Family visits', gifts: 'Gift ideas', meals: 'Meal ideas', charity: 'Eid charity' }).map(([key, label]) => (
              <DeenNotice key={key} tone="soft">{label}: {(d.prepSuggestions as Record<string, string[]>)[key]?.join(' · ')}</DeenNotice>
            ))}
          </Row>
          <Button size="sm" variant="secondary" label="Save shared Eid plan" icon="save-outline" loading={savePlan.isPending} onPress={() => savePlan.mutate(undefined as never)} />
        </DeenSection>
      ) : <DeenNotice icon="people-outline">Pair with your spouse to share an Eid plan, send greetings and add photos.</DeenNotice>}

      {paired ? (
        <DeenSection title="Send an Eid greeting" subtitle="Choose an original animated-style card design and write a personal message.">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}>
            {d.cardKeys.map((key) => (
              <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: cardKey === key }} accessibilityLabel={`Card design ${key.replace('eid-', '')}`} onPress={() => setCardKey(key)} style={[styles.cardOption, { borderColor: cardKey === key ? c.gold : c.border }]}>
                <EidCardArt cardKey={key} height={92} />
                <Text variant="caption" weight="semibold" center>{key.replace('eid-', '').replace(/^\w/, (ch) => ch.toUpperCase())}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <EidCardArt cardKey={cardKey} height={170}>
            <Text variant="label" color="#F8EDDA">EID MUBARAK</Text>
            <Text style={{ fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 24, lineHeight: 28, color: '#FAF7EF' }}>{message.trim() || 'Taqabbal Allahu minna wa minkum'}</Text>
            <Text variant="caption" color="#E5DAC6">Original NOOR card · no religious merit attached</Text>
          </EidCardArt>
          <TextField label="Your greeting" value={message} onChangeText={setMessage} placeholder="Taqabbal Allahu minna wa minkum — may your Eid be full of peace." multiline maxLength={600} />
          <Button label="Send greeting to my spouse" icon="paper-plane-outline" loading={sendGreeting.isPending} disabled={!message.trim()} onPress={() => sendGreeting.mutate(undefined as never)} />
        </DeenSection>
      ) : null}

      {d.greetings.length > 0 ? (
        <DeenSection title="Eid greetings for us" subtitle="Open a greeting from your spouse to reveal their message.">
          {d.greetings.map((g) => {
            const mine = g.senderId === myId;
            const open = mine || g.openedAt !== null || revealed[g.id];
            return (
              <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={open ? `Eid greeting from ${mine ? 'you' : 'your spouse'}` : 'Open Eid greeting from your spouse'} disabled={mine || open}
                onPress={() => { openGreeting.mutate(g.id); setRevealed((r) => ({ ...r, [g.id]: true })); }}>
                <EidCardArt cardKey={g.cardKey} height={160}>
                  <Text variant="label" color="#F8EDDA">{mine ? 'YOU SENT' : 'FROM YOUR SPOUSE'} · {new Date(g.createdAt).toLocaleDateString()}</Text>
                  <Text style={{ fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 22, lineHeight: 26, color: '#FAF7EF' }}>{open ? g.message : 'Tap to open your greeting'}</Text>
                  {!open ? <Text variant="caption" color="#E5DAC6">A personal greeting is waiting for you.</Text> : null}
                </EidCardArt>
              </Pressable>
            );
          })}
        </DeenSection>
      ) : null}

      {paired ? (
        <DeenSection title="Shared Eid memories" subtitle="Private photos kept only in your couple space. Never public.">
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><TextField label="Caption (optional)" value={caption} onChangeText={setCaption} placeholder="Eid morning at home" maxLength={300} /></View>
          </Row>
          <Button size="sm" variant="secondary" icon="image-outline" label="Add a photo memory" loading={uploading || addMemory.isPending} onPress={() => void addPhoto()} />
          <View style={styles.memoryGrid}>
            {d.memories.map((m) => (
              <View key={m.id} style={[styles.memoryCard, { borderColor: c.border, backgroundColor: c.card }]}>
                <PrivateImage mediaId={m.mediaId} style={styles.memoryImage} label={m.caption ?? 'Shared Eid memory'} />
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>{m.caption || (m.mine ? 'Your photo' : 'From your spouse')}</Text>
                  {m.mine ? <IconButton icon="trash-outline" size={30} label="Delete this memory" onPress={() => removeMemory.mutate(m.id)} /> : null}
                </Row>
              </View>
            ))}
          </View>
          {d.memories.length === 0 ? <Text variant="small" muted>No Eid photos yet. Add a favourite moment when you are ready.</Text> : null}
        </DeenSection>
      ) : null}

      <DeenNotice>Eid dates are calculated and may differ from your local authority. Decorations, cards and memories are original or private and carry no religious merit. Photos stay private to your couple.</DeenNotice>
    </Stack>
  );
}

const styles = StyleSheet.create({
  seasonHero: { borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1 },
  seasonOverlay: { flex: 1, justifyContent: 'flex-end', padding: space.lg, gap: 4, backgroundColor: 'rgba(8,14,24,0.2)' },
  countdownCard: { borderRadius: radius.xl, borderWidth: 1, padding: space.lg, gap: space.md, alignItems: 'center' },
  timeBox: { flex: 1, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm, gap: 4 },
  countStrip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm },
  calRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm },
  calDay: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nightRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm },
  mealIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  groceryRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.sm, minHeight: 48 },
  check: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  eidCard: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, borderWidth: 1, padding: space.md },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.sm, minHeight: 46 },
  cardOption: { width: 118, borderRadius: radius.lg, borderWidth: 1.5, padding: 4, gap: 4 },
  memoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between' },
  memoryCard: { width: '48%', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.xs, gap: 4 },
  memoryImage: { width: '100%', height: 130, borderRadius: radius.md },
});
