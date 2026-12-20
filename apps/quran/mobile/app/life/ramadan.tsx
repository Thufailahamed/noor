import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import { fonts, radius, spacing } from '@noor/design-system';
import { HIJRI_MONTHS, ramadanPhase, ramadanTimetable } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { LinkRow, Note, Pill, Stepper, useDirection } from '../../src/kit';
import { placeDay, useFormatTime, useNow, useRamadan } from '../../src/life';
import { NoPlace, usePlaceName } from '../../src/life-ui';
import { useStore, useT } from '../../src/store';
import { Card, T, usePalette } from '../../src/ui';

export default withJourneyTheme(RamadanTimetable);

function RamadanTimetable() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const now = useNow(60_000);
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const imsak = useStore((s) => s.imsakMinutes);
  const language = useStore((s) => s.language);
  const update = useStore((s) => s.update);
  const format = useFormatTime();
  const placeName = usePlaceName();
  const today = placeDay(place, now);
  const ramadan = useRamadan(today);
  const phase = ramadanPhase(ramadan, today);
  const rows = useMemo(
    () => (place ? ramadanTimetable(place, prayer, ramadan, imsak) : []),
    [place, prayer, ramadan, imsak],
  );
  const n = (v: number) => v.toLocaleString(language === 'ar' ? 'ar-EG' : 'en', { useGrouping: v >= 10_000 });
  const todayRow = rows.find((r) => r.day === today);

  const header = (
    <Card style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: row,
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <T variant="title" style={{ textAlign: align }}>
          {HIJRI_MONTHS[8]![language]} {n(ramadan.year)}
        </T>
        {phase.phase === 'during' ? (
          <Pill tone="gold" icon="moon" label={fill(t('ramadanDay'), { n: n(phase.dayNumber) })} />
        ) : null}
      </View>
      <T variant="caption" secondary style={{ textAlign: align }}>
        {formatDay(ramadan.start, language, { day: 'numeric', month: 'long' })} –{' '}
        {formatDay(ramadan.end, language, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}
      </T>
      {phase.phase === 'before' ? (
        <T variant="caption" color={p.accent} style={{ textAlign: align, fontFamily: fonts.bold }}>
          {phase.inDays === 1
            ? t('ramadanBeginsTomorrow')
            : fill(t('ramadanBeginsIn'), {
                year: n(ramadan.year),
                n: n(phase.inDays),
              })}
        </T>
      ) : null}
    </Card>
  );

  if (!place) {
    return (
      <JourneyPage illustration="bulb" eyebrow={t('ramadanTimetable')} title={t('timetable')} fallback="/life">
        {header}
        <NoPlace />
      </JourneyPage>
    );
  }

  return (
    <JourneyPage illustration="bulb" eyebrow={placeName} title={t('timetable')} fallback="/life">
      {header}
      {todayRow ? (
        <View style={{ flexDirection: row, gap: spacing.sm }}>
          <Card style={{ flex: 1, gap: 2, alignItems: 'center' }}>
            <T variant="caption" secondary>
              {t('timetableSuhoor')}
            </T>
            <T variant="headline">{format(todayRow.fajr)}</T>
          </Card>
          <Card style={{ flex: 1, gap: 2, alignItems: 'center' }}>
            <T variant="caption" secondary>
              {t('timetableIftar')}
            </T>
            <T variant="headline">{format(todayRow.maghrib)}</T>
          </Card>
        </View>
      ) : null}

      <Card style={{ paddingHorizontal: 8, paddingVertical: 8 }}>
        <View style={[styles.row, { flexDirection: row }]}>
          {['#', '', t('timetableImsak'), t('timetableSuhoor'), t('timetableIftar')].map((h, i) => (
            <T
              key={i}
              variant="caption"
              secondary
              style={[styles.cell, i === 1 && styles.date, { fontFamily: fonts.bold, fontSize: 11 }]}
              numberOfLines={2}
            >
              {h}
            </T>
          ))}
        </View>
        {rows.map((r) => {
          const on = r.day === today;
          return (
            <View
              key={r.day}
              style={[
                styles.row,
                {
                  flexDirection: row,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: p.border,
                },
                on && {
                  backgroundColor: p.surfaceMuted,
                  borderRadius: radius.sm,
                },
              ]}
              accessible
              accessibilityLabel={`${r.ramadanDay}, ${formatDay(r.day, language)}: ${t('timetableImsak')} ${format(r.imsak)}, ${t('timetableSuhoor')} ${format(r.fajr)}, ${t('timetableIftar')} ${format(r.maghrib)}`}
            >
              <T
                style={[
                  styles.cell,
                  {
                    fontFamily: fonts.extrabold,
                    color: on ? p.accent : p.text,
                  },
                ]}
              >
                {n(r.ramadanDay)}
              </T>
              <T variant="caption" secondary style={[styles.cell, styles.date]} numberOfLines={1}>
                {formatDay(r.day, language, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
              </T>
              <T variant="caption" secondary style={styles.cell}>
                {format(r.imsak)}
              </T>
              <T variant="caption" style={[styles.cell, { fontFamily: fonts.bold }]}>
                {format(r.fajr)}
              </T>
              <T variant="caption" style={[styles.cell, { fontFamily: fonts.bold, color: p.accent }]}>
                {format(r.maghrib)}
              </T>
            </View>
          );
        })}
      </Card>

      <JourneyCard title={t('timetableImsak')}>
        <T variant="caption" secondary style={{ textAlign: align }}>
          {fill(t('timetableImsakNote'), { n: n(imsak) })}
        </T>
        <View style={{ alignItems: 'center' }}>
          <Stepper
            label={t('timetableImsak')}
            value={imsak}
            min={0}
            max={20}
            step={5}
            format={(v) => `${n(v)} ${t('minutesUnit')}`}
            onChange={(imsakMinutes) => update({ imsakMinutes })}
          />
        </View>
      </JourneyCard>

      <LinkRow
        icon="book-outline"
        title={t('ramadanProgramme')}
        detail={t('ramadanProgrammeSubtitle')}
        onPress={() => router.push('/journey/ramadan')}
      />
      <Note>{t('ramadanDatesNote')}</Note>
      <Note>{t('prayerNote')}</Note>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', paddingVertical: 9, paddingHorizontal: 4 },
  cell: { flex: 1, textAlign: 'center', fontVariant: ['tabular-nums'] },
  date: { flex: 2 },
});
