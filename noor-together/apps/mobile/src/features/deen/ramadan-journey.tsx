/** Ramadan Journey: a 29/30-day illustrated pathway. No locks, no completion requirements, no spiritual score. */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, ErrorState, Icon, Loading, Row, Stack, Text, TextField, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { DeenArabic, DeenCard, DeenNotice, DeenPill, DeenSection, RAMADAN, useDeenColors } from './shared';
import { CrescentCountdown, JourneyScene } from './v2-art';

export function RamadanJourneyScreen() {
  const c = useDeenColors();
  const journey = useQuery({ queryKey: ['deen', 'ramadan', 'journey'], queryFn: api.deen.ramadan.journey });
  if (journey.isLoading) return <Loading layout="cards" />;
  if (journey.isError || !journey.data) return <ErrorState message={errorText(journey.error)} onRetry={() => void journey.refetch()} />;
  const d = journey.data;
  const during = d.phase === 'during';
  return (
    <Stack gap={space.lg}>
      <View style={[styles.hero, { borderColor: c.border }]}>
        <JourneyScene envKey={during && d.todayDay ? d.days.find((x) => x.ramadanDay === d.todayDay)?.environmentKey ?? 'crescent-courtyard' : 'crescent-courtyard'} height={252} rounded={radius.xl}>
          <View style={styles.heroOverlay}>
            <Text variant="label" color={RAMADAN.gold}>{during ? `RAMADAN DAY ${d.todayDay} · ${d.year} AH` : d.phase === 'before' ? `RAMADAN ${d.year} AH · ${d.length} DAYS` : `RAMADAN ${d.year} AH COMPLETE`}</Text>
            <Text variant="display" color="#FAF7EF" style={{ fontSize: 30, lineHeight: 36 }}>Ramadan Journey</Text>
            <Text variant="small" color="#E9E1D1">An illustrated pathway of {d.length} days to wander, revisit and reflect — never a measure of progress.</Text>
          </View>
        </JourneyScene>
      </View>

      {d.phase === 'before' ? (
        d.countdownEnabled ? (
          <View style={[styles.countdownCard, { backgroundColor: RAMADAN.navy, borderColor: c.border }]}>
            <CrescentCountdown days={d.daysUntil} label={`Estimated days until Ramadan begins (${d.start}). Local moon sighting may differ by a day.`} />
            <Text variant="caption" color="#C9C3DA" center>Calculated from your chosen Hijri calendar and local adjustment. Adjust it in settings or disable this countdown at any time. No pressure, no selling.</Text>
            <Row gap={space.xs} wrap style={{ justifyContent: 'center' }}>
              <Button size="sm" variant="secondary" label="Adjust local date" onPress={() => router.push('/deen/settings')} />
              <Button size="sm" variant="tertiary" label="Preview Day 1" onPress={() => router.push({ pathname: '/deen/ramadan-journey-day', params: { day: '1' } })} />
            </Row>
          </View>
        ) : (
          <DeenNotice tone="gold" icon="moon-outline">Ramadan {d.year} AH is estimated to begin around {d.start} ({d.length} days). The countdown is turned off in your settings. Every Journey day is open to preview now.</DeenNotice>
        )
      ) : null}

      {during && d.todayDay ? (
        <DeenCard onPress={() => router.push({ pathname: '/deen/ramadan-journey-day', params: { day: String(d.todayDay) } })} label={`Open today's Journey day ${d.todayDay}`} style={{ backgroundColor: RAMADAN.emerald, borderColor: RAMADAN.gold }}>
          <Row gap={space.sm}>
            <View style={[styles.todayBadge, { backgroundColor: RAMADAN.gold }]}><Text variant="caption" weight="bold" color={RAMADAN.navy}>TODAY</Text><Text variant="headline" color={RAMADAN.navy}>{d.todayDay}</Text></View>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={RAMADAN.gold}>DAY {d.todayDay} OF {d.length}</Text>
              <Text variant="cardTitle" color="#FAF7EF">{d.days.find((x) => x.ramadanDay === d.todayDay)?.title ?? 'Today’s reflection'}</Text>
              <Text variant="caption" color="#D6E5DC">Verified Quran passage, a sourced dua and an editorial reflection.</Text>
            </Stack>
            <Icon name="arrow-forward-circle" size={30} color={RAMADAN.gold} />
          </Row>
        </DeenCard>
      ) : null}

      <DeenSection title={`${d.length} days of Ramadan`} subtitle="Tap any day to revisit it at any time. Nothing is locked.">
        <View style={styles.path}>
          {d.days.map((day, i) => {
            const side = i % 2 === 0 ? 'left' : 'right';
            return (
              <View key={day.ramadanDay} style={[styles.pathRow, { justifyContent: side === 'left' ? 'flex-start' : 'flex-end' }]}>
                <View style={[styles.pathLine, { backgroundColor: c.border }]} />
                <Pressable accessibilityRole="button" accessibilityLabel={`Day ${day.ramadanDay}: ${day.title}${day.isToday ? ', today' : ''}${day.journaled ? ', journal written' : ''}`}
                  onPress={() => router.push({ pathname: '/deen/ramadan-journey-day', params: { day: String(day.ramadanDay) } })}
                  style={({ pressed }) => [styles.dayCard, { borderColor: day.isToday ? RAMADAN.gold : c.border, opacity: pressed ? 0.9 : 1 }]}>
                  <JourneyScene envKey={day.environmentKey} height={86} rounded={radius.md} />
                  <View style={[styles.dayNumber, { backgroundColor: day.isToday ? RAMADAN.gold : RAMADAN.navy }]}>
                    <Text variant="caption" weight="bold" color={day.isToday ? RAMADAN.navy : RAMADAN.cream}>{day.ramadanDay}</Text>
                  </View>
                  <View>
                    <Text variant="caption" color={RAMADAN.gold} numberOfLines={1}>{day.theme.toUpperCase()}</Text>
                    <Text variant="small" weight="semibold" color="#FAF7EF" numberOfLines={2}>{day.title}</Text>
                    <Row gap={6} style={{ marginTop: 4 }}>
                      {day.isToday ? <DeenPill label="Today" tone="gold" /> : null}
                      {day.journaled ? <DeenPill label="Journal written" tone="emerald" /> : null}
                    </Row>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      </DeenSection>
      <DeenNotice tone="gold" icon="information-circle-outline">{d.notice} Local date adjustment is in Our Deen settings. If Ramadan is 29 days locally, day 30 is simply not part of it.</DeenNotice>
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon="calendar-outline" label="Ramadan calendar" onPress={() => router.push('/deen/ramadan-calendar')} />
        <Button size="sm" variant="secondary" icon="restaurant-outline" label="Ramadan Kitchen" onPress={() => router.push('/deen/kitchen')} />
        <Button size="sm" variant="secondary" icon="book-outline" label="Quran reader" onPress={() => router.push('/deen/quran')} />
        <Button size="sm" variant="secondary" icon="moon-outline" label="Last ten nights" onPress={() => router.push('/deen/last-ten')} />
      </Row>
    </Stack>
  );
}

export function RamadanJourneyDayScreen() {
  const params = useLocalSearchParams<{ day?: string }>();
  const day = Math.max(1, Math.min(30, Number(params.day ?? 1) || 1));
  const toast = useToast();
  const c = useDeenColors();
  const detail = useQuery({ queryKey: ['deen', 'ramadan', 'journey', 'day', day], queryFn: () => api.deen.ramadan.journeyDay(day) });
  const [journal, setJournal] = useState('');
  const [journalInit, setJournalInit] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  useEffect(() => {
    if (detail.data && !journalInit) {
      setJournalInit(true);
      setJournal(detail.data.journalEntry?.body ?? '');
    }
  }, [detail.data, journalInit]);
  const saveJournal = useAction(async () => {
    const existing = detail.data?.journalEntry;
    if (existing) return api.deen.journal.update(existing.id, { body: journal.trim() });
    return api.deen.journal.create({ context: 'ramadan_journey', refKey: `ramadan-journey:${day}`, title: detail.data?.title ?? `Ramadan day ${day}`, body: journal.trim() });
  }, {
    invalidate: [['deen', 'ramadan', 'journey'], ['deen', 'ramadan', 'journey', 'day', day]],
    onDone: () => { setSavedAt(Date.now()); toast({ message: 'Saved privately. Only you can read this journal.', tone: 'success' }); },
  });
  const removeJournal = useAction(async () => api.deen.journal.remove(detail.data!.journalEntry!.id), {
    invalidate: [['deen', 'ramadan', 'journey'], ['deen', 'ramadan', 'journey', 'day', day]],
    onDone: () => { setJournal(''); setSavedAt(null); toast({ message: 'Journal entry deleted.', tone: 'success' }); },
  });
  if (detail.isLoading) return <Loading layout="cards" />;
  if (detail.isError || !detail.data) return <ErrorState message={errorText(detail.error)} onRetry={() => void detail.refetch()} />;
  const d = detail.data;
  const length = d.journey.length;
  const prev = day > 1 ? day - 1 : null;
  const next = day < length ? day + 1 : null;
  const firstTranslation = (a: (typeof d.quranAyahs)[number]) => a.translations[0] ?? null;
  return (
    <Stack gap={space.lg}>
      <View style={[styles.hero, { borderColor: c.border }]}>
        <JourneyScene envKey={d.environmentKey} height={210}>
          <View style={styles.heroOverlay}>
            <Text variant="label" color={RAMADAN.gold}>DAY {d.ramadanDay} OF {length} · {d.theme.toUpperCase()}</Text>
            <Text variant="display" color="#FAF7EF" style={{ fontSize: 28, lineHeight: 34 }}>{d.title}</Text>
            {d.journey.date ? <Text variant="caption" color="#E6DFD0">{d.journey.date}</Text> : null}
          </View>
        </JourneyScene>
      </View>

      <DeenSection title="From the Qur’an" subtitle={`${d.quran.surahName} · ${d.quran.surah}:${d.quran.from}${d.quran.to !== d.quran.from ? `–${d.quran.to}` : ''}`}>
        <DeenCard>
          <Stack gap={space.sm}>
            {d.quranAyahs.map((a) => {
              const t = firstTranslation(a);
              return (
                <Stack key={`${a.surah}:${a.ayah}`} gap={space.xs}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="label" color={RAMADAN.gold}>{a.surah}:{a.ayah}</Text>
                    <Text variant="caption" color={c.muted}>{d.quran.surahNameArabic}</Text>
                  </Row>
                  <DeenArabic size={27}>{a.textUthmani}</DeenArabic>
                  {t ? (
                    <Stack gap={2}>
                      <Text color={c.text} style={{ lineHeight: 24 }}>{t.text}</Text>
                      <Text variant="caption" color={c.muted}>{t.title} · v{t.version} · QuranEnc.com</Text>
                    </Stack>
                  ) : null}
                </Stack>
              );
            })}
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" icon="book-outline" label="Open in Quran reader" onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(d.quran.surah), ayah: String(d.quran.from) } })} />
              <Button size="sm" variant="secondary" icon="headset-outline" label="Quran Immersion" onPress={() => router.push('/deen/immersion')} />
            </Row>
          </Stack>
        </DeenCard>
      </DeenSection>

      {d.dua ? (
        <DeenSection title="A supplication" subtitle="Sourced supplication with its citation; scholarly review remains pending.">
          <DeenCard onPress={() => router.push({ pathname: '/deen/dua', params: { id: d.dua!.id } })} label="Open this supplication">
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="cardTitle" style={{ flex: 1 }}>{d.dua.title?.en ?? 'Supplication'}</Text>
                <DeenPill label={d.dua.kind === 'quranic' ? 'Quranic' : 'Cited'} tone={d.dua.kind === 'quranic' ? 'gold' : 'soft'} />
              </Row>
              {d.dua.arabic ? <DeenArabic size={25}>{d.dua.arabic}</DeenArabic> : <Text variant="small" muted>Quranic supplication — open to read the verified ayahs in the reader.</Text>}
              {d.dua.meaning ? <Text variant="small" muted>{d.dua.meaning}</Text> : null}
              <Text variant="caption" muted>{d.dua.source}</Text>
            </Stack>
          </DeenCard>
        </DeenSection>
      ) : null}

      <DeenSection title="Reflection" subtitle="Original NOOR editorial writing — not a tafsir or religious ruling.">
        <DeenCard>
          <Stack gap={space.xs}>
            <Text variant="label" color={RAMADAN.gold}>EDITORIAL REFLECTION</Text>
            <Text variant="headline" color={c.text}>{d.reflectionTitle}</Text>
            <Text color={c.text} style={{ lineHeight: 24 }}>{d.reflectionBody}</Text>
            <DeenNotice>{d.reflectionAttribution} For deeper study of the verse, consult a qualified teacher and reliable tafsir.</DeenNotice>
          </Stack>
        </DeenCard>
      </DeenSection>

      <DeenSection title="Optional shared activity" subtitle="A gentle idea, never a requirement and never scored.">
        <DeenCard>
          <Stack gap={space.xs}>
            <Row gap={space.xs}><Icon name="leaf-outline" size={18} color={c.emerald} /><Text variant="cardTitle" style={{ flex: 1 }}>{d.activityTitle}</Text></Row>
            <Text color={c.text} style={{ lineHeight: 23 }}>{d.activityBody}</Text>
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" icon="restaurant-outline" label="Meal planner" onPress={() => router.push('/deen/kitchen')} />
              <Button size="sm" variant="secondary" icon="people-outline" label="Together session" onPress={() => router.push('/deen/ramadan-sessions')} />
            </Row>
          </Stack>
        </DeenCard>
      </DeenSection>

      <DeenSection title="Personal journal" subtitle="Private to you. Nothing is shared automatically.">
        <DeenNotice icon="lock-closed-outline">This journal is never sent to your spouse, shown in notifications, published in realtime events or accessed by administrators.</DeenNotice>
        <TextField label="Journal prompt" value={journal} onChangeText={setJournal} placeholder={d.journalPrompt} multiline maxLength={8000} />
        <Row wrap gap={space.xs}>
          <Button size="sm" label="Save privately" icon="save-outline" loading={saveJournal.isPending} disabled={!journal.trim()} onPress={() => saveJournal.mutate(undefined as never)} />
          {d.journalEntry ? <Button size="sm" variant="outline" label="Delete entry" icon="trash-outline" loading={removeJournal.isPending} onPress={() => removeJournal.mutate(undefined as never)} /> : null}
        </Row>
        {savedAt ? <Text variant="caption" color={c.emerald}>Saved privately at {new Date(savedAt).toLocaleTimeString()}.</Text> : null}
      </DeenSection>

      <Row gap={space.sm} style={{ justifyContent: 'space-between' }}>
        <Button style={{ flex: 1 }} size="sm" variant="secondary" icon="chevron-back" label={prev ? `Day ${prev}` : 'Journey'} disabled={!prev} onPress={() => prev && router.replace({ pathname: '/deen/ramadan-journey-day', params: { day: String(prev) } })} />
        {next ? <Button style={{ flex: 1 }} size="sm" variant="secondary" icon="chevron-forward" label={`Day ${next}`} onPress={() => router.replace({ pathname: '/deen/ramadan-journey-day', params: { day: String(next) } })} /> : <Button style={{ flex: 1 }} size="sm" variant="secondary" icon="map-outline" label="Journey map" onPress={() => router.replace('/deen/ramadan-journey')} />}
      </Row>
      <Text variant="caption" muted center>Every day is available to revisit. The Journey never locks content or measures spiritual progress.</Text>
    </Stack>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1 },
  heroOverlay: { flex: 1, justifyContent: 'flex-end', padding: space.lg, gap: 4, backgroundColor: 'rgba(8,16,26,0.18)' },
  countdownCard: { borderRadius: radius.xl, borderWidth: 1, padding: space.lg, gap: space.md, alignItems: 'center' },
  todayBadge: { width: 58, height: 62, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  path: { gap: space.md, position: 'relative' },
  pathRow: { flexDirection: 'row', alignItems: 'stretch', position: 'relative' },
  pathLine: { position: 'absolute', left: '50%', top: 0, bottom: -space.md, width: 1, opacity: 0.55 },
  dayCard: { width: '86%', borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, backgroundColor: '#10202C', padding: space.sm, gap: space.xs },
  dayNumber: { position: 'absolute', top: 12, left: 12, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
