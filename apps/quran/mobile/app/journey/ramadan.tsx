import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import { radius, spacing } from '@noor/design-system';
import { ramadanPhase } from '@noor/lifestyle';
import { EMPTY_MARKS } from '@noor/quran-content';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { Chips, LinkRow, Note, Pill, useDirection } from '../../src/kit';
import { useRamadan, usePlaceToday, useToday } from '../../src/life';
import { useStore, useT } from '../../src/store';
import { checkinMonth, checkinSummary, mergeFast, tickCount } from '../../src/ramadan-checkin';
import { CheckinMonth, RamadanCheckinCard } from '../../src/ramadan-checkin-ui';
import { useCircles } from '../../src/circles';
import { Button, Eyebrow, Mosque, Pattern, T, heroBackground, usePalette } from '../../src/ui';

type Finish = 20 | 27 | 29 | 'end';

export default withJourneyTheme(RamadanProgramme);

function RamadanProgramme() {
  const t = useT();
  const p = usePalette();
  const { align } = useDirection();
  // Ramadan's dates follow the chosen place; plans count days on the device.
  const today = usePlaceToday();
  const deviceToday = useToday();
  const language = useStore((s) => s.language);
  const plans = useStore((s) => s.plans);
  const startPlan = useStore((s) => s.startPlan);
  const ramadan = useRamadan(today);
  const phase = ramadanPhase(ramadan, today);
  const [finish, setFinish] = useState<Finish>('end');
  const checkins = useStore((s) => s.ramadanCheckins);
  const fasts = useStore((s) => s.fasts);
  // Check-ins follow the device's day, like plans; the month's dates follow the place.
  const merged = useMemo(() => mergeFast(checkins, fasts), [checkins, fasts]);
  const month = checkinMonth(ramadan.days, merged, deviceToday);
  const checkSummary = checkinSummary(ramadan.days, merged, deviceToday);
  const todayInMonth = month.find((d) => d.today);
  const groupChallenge = (useCircles(deviceToday).data ?? []).find(
    (c) => c.kind === 'ramadan' && c.hijriYear === ramadan.year,
  );
  const fmt = (n: number) => n.toLocaleString(language === 'ar' ? 'ar-EG' : 'en');

  const active = plans.find((plan) => !plan.completedDay);
  const thisRamadan = plans.find((plan) => plan.kind === 'ramadan' && plan.hijriYear === ramadan.year);

  // The 27th night begins at Maghrib on the 26th day, and the last ten at Maghrib on the 20th.
  const endIndex = (f: Finish) =>
    f === 'end' ? ramadan.length - 1 : f === 27 ? 25 : Math.min(f, ramadan.length) - 1;
  const startDay = phase.phase === 'during' && deviceToday > ramadan.start ? deviceToday : ramadan.start;
  const endDay = ramadan.days[endIndex(finish)]!.day;
  const options: { key: Finish; label: string }[] = (
    [
      { key: 20, label: t('ramadanBy20') },
      { key: 27, label: t('ramadanBy27') },
      { key: 29, label: t('ramadanBy29') },
      { key: 'end', label: t('ramadanByEnd') },
    ] as { key: Finish; label: string }[]
  ).filter((o) => ramadan.days[endIndex(o.key)]!.day >= startDay);

  const start = () =>
    startPlan({
      id: randomUUID(),
      kind: 'ramadan',
      hijriYear: ramadan.year,
      startDay,
      endDay,
      marks: EMPTY_MARKS,
      createdAt: Date.now(),
    });

  const phaseText =
    phase.phase === 'during'
      ? fill(t('ramadanDay'), { n: fmt(phase.dayNumber) })
      : phase.phase === 'before'
        ? phase.inDays === 1
          ? t('ramadanBeginsTomorrow')
          : fill(t('ramadanBeginsIn'), {
              year: ramadan.year,
              n: fmt(phase.inDays),
            })
        : t('ramadanOver');

  return (
    <JourneyPage
      illustration="bulb"
      eyebrow={t('ramadanProgrammeSubtitle')}
      title={t('ramadanProgramme')}
      fallback="/journey"
    >
      <View style={[styles.hero, { backgroundImage: heroBackground(p) }]}>
        <Pattern />
        <Mosque
          color="rgba(229, 208, 172, 0.10)"
          scale={0.85}
          style={{ position: 'absolute', bottom: 0, right: -16 }}
        />
        <Eyebrow color={p.accentSoft}>{`${t('fastingRamadan')} ${ramadan.year}`}</Eyebrow>
        <T variant="display" color={p.onHero} style={{ textAlign: align }}>
          {phaseText}
        </T>
        <Pill
          tone="hero"
          icon="moon-outline"
          label={`${formatDay(ramadan.start, language)} – ${formatDay(ramadan.end, language)} · ${ramadan.length} ${t('daysUnit')}`}
        />
      </View>

      {phase.phase === 'during' && todayInMonth ? (
        <RamadanCheckinCard day={deviceToday} dayNumber={todayInMonth.night} />
      ) : null}

      <JourneyCard title={t('checkinTitle')}>
        {phase.phase === 'before' ? (
          <T secondary style={{ textAlign: align }}>
            {t('checkinBefore')}
          </T>
        ) : phase.phase === 'after' ? (
          <T secondary style={{ textAlign: align }}>
            {fill(t('checkinAfter'), { n: fmt(checkSummary.checked) })}
          </T>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Pill
              icon="calendar-outline"
              label={fill(t('checkinMonth'), {
                checked: fmt(checkSummary.checked),
                elapsed: fmt(checkSummary.elapsed),
              })}
            />
            {checkSummary.run > 1 ? (
              <Pill tone="gold" icon="flame-outline" label={fill(t('checkinRun'), { n: fmt(checkSummary.run) })} />
            ) : null}
          </View>
        )}
        <CheckinMonth
          cells={month.map((d) => ({
            night: d.night,
            value: tickCount(merged[d.day]),
            future: d.future,
            today: d.today,
          }))}
        />
      </JourneyCard>

      <LinkRow
        icon="people-outline"
        title={t('circleRamadanLink')}
        detail={t('circleRamadanLinkBody')}
        onPress={() =>
          groupChallenge
            ? router.push({ pathname: '/circles/[id]', params: { id: groupChallenge.id } })
            : router.push({ pathname: '/circles/new', params: { kind: 'ramadan' } })
        }
        badge={groupChallenge ? `${groupChallenge.checkedInToday}/${groupChallenge.memberCount}` : undefined}
      />

      {thisRamadan ? (
        <JourneyCard title={t('ramadanYourPlan')}>
          <T style={{ textAlign: align }}>
            {formatDay(thisRamadan.startDay, language)} → {formatDay(thisRamadan.endDay, language)}
          </T>
          <Button
            tone="gold"
            icon="arrow-forward"
            label={t('khatamContinue')}
            onPress={() => router.push('/journey/khatam')}
          />
        </JourneyCard>
      ) : phase.phase === 'after' ? null : active ? (
        <Note icon="alert-circle-outline">{t('khatamActiveExists')}</Note>
      ) : (
        <JourneyCard title={t('ramadanFinishBy')}>
          <T secondary style={{ textAlign: align }}>
            {t('ramadanIntro')}
          </T>
          <Chips
            options={options}
            value={options.some((o) => o.key === finish) ? finish : null}
            onChange={setFinish}
          />
          <T variant="caption" secondary style={{ textAlign: align }}>
            {formatDay(startDay, language)} → {formatDay(endDay, language)}
          </T>
          <Button tone="gold" icon="checkmark" label={t('ramadanStart')} onPress={start} />
        </JourneyCard>
      )}

      <JourneyCard title={t('ramadanLastTen')}>
        <T style={{ textAlign: align }}>{t('ramadanLastTenBody')}</T>
        <Button label={t('adhkar')} icon="heart-outline" onPress={() => router.push('/life/adhkar/fasting')} />
      </JourneyCard>

      <LinkRow icon="time-outline" title={t('ramadanTimetable')} onPress={() => router.push('/life/ramadan')} />
      <LinkRow icon="water-outline" title={t('fasting')} onPress={() => router.push('/life/fasting')} />
      <LinkRow
        icon="calendar-outline"
        title={t('calendar')}
        detail={t('calendarAdjust')}
        onPress={() => router.push('/life/calendar')}
      />
      <Note>{t('ramadanDatesNote')}</Note>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    overflow: 'hidden',
    gap: spacing.sm,
    minHeight: 170,
    boxShadow: '0px 18px 40px rgba(10, 49, 39, 0.32)',
  },
});
