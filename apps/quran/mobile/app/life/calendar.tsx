import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import {
  HIJRI_MONTHS,
  eventsOn,
  fastingStatus,
  formatHijri,
  hijriMonth,
  isSacredMonth,
  nextHijriMonth,
  previousHijriMonth,
  upcomingEvents,
  weekday,
} from '@noor/lifestyle';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View, type ScrollView } from 'react-native';
import type { StringKey } from '../../src/i18n';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { Note, Stepper, useDirection } from '../../src/kit';
import { HIJRI_SOURCE, placeDay, useHijri, useNow } from '../../src/life';
import { useStore, useT } from '../../src/store';
import { T, usePalette } from '../../src/ui';

const WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_AR = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

export default withJourneyTheme(Calendar);

function Calendar() {
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const place = useStore((s) => s.place);
  // The chosen place's day, as on the prayer screens.
  const today = placeDay(place, useNow(60_000));
  const convert = useHijri();
  const language = useStore((s) => s.language);
  const offset = useStore((s) => s.hijriOffset);
  const update = useStore((s) => s.update);
  const todayHijri = convert(today);
  const [shown, setShown] = useState({ year: todayHijri.year, month: todayHijri.month });
  const [selected, setSelected] = useState(today);
  const month = useMemo(() => hijriMonth(convert, shown.year, shown.month), [convert, shown]);
  const upcoming = useMemo(() => upcomingEvents(convert, today).slice(0, 8), [convert, today]);
  const n = (v: number) => v.toLocaleString(rtl ? 'ar-EG' : 'en', { useGrouping: v >= 10_000 });

  const lead = weekday(month.start);
  const cells: ({ hijriDay: number; day: string } | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...month.days,
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const selHijri = convert(selected);
  const selEvents = eventsOn(selHijri);
  const selFast = fastingStatus(selected, selHijri);
  const selectedCivilDate = formatDay(selected, language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const monthName = HIJRI_MONTHS[shown.month - 1]![language];
  const monthStart = formatDay(month.start, language, { month: 'short', year: 'numeric' });
  const monthEnd = formatDay(month.days[month.days.length - 1]!.day, language, {
    month: 'short',
    year: 'numeric',
  });
  const gregorianSpan = monthStart === monthEnd ? monthStart : `${monthStart} – ${monthEnd}`;

  const occasionColor = p.primary;
  const fastColor = p.textSecondary;
  const chevron = rtl ? 'chevron-back' : 'chevron-forward';
  const monthArrow = (forward: boolean) => (
    <Pressable
      onPress={() => setShown((value) => (forward ? nextHijriMonth(value) : previousHijriMonth(value)))}
      accessibilityRole="button"
      accessibilityLabel={t(forward ? 'calendarNextMonth' : 'calendarPreviousMonth')}
      style={({ pressed }) => [styles.monthArrow, pressed && styles.pressed]}
    >
      <View style={styles.monthArrowIcon}>
        <Ionicons name={forward !== rtl ? 'chevron-forward' : 'chevron-back'} size={16} color={p.accentSoft} />
      </View>
    </Pressable>
  );

  return (
    <JourneyPage illustration="calendar" title={t('calendar')} fallback="/life" scrollRef={scrollRef}>
      <View style={[styles.panel, { backgroundColor: p.surfaceElevated, borderColor: p.border }]}>
        <View
          style={[
            styles.monthHeader,
            {
              backgroundColor: p.heroFrom,
              backgroundImage: `linear-gradient(${rtl ? 220 : 140}deg, ${p.heroFrom} 15%, ${p.heroTo} 100%)`,
            },
          ]}
        >
          <View style={[styles.monthNav, { flexDirection: row }]}>
            {monthArrow(false)}
            <View style={styles.monthTitle}>
              <T variant="headline" accessibilityRole="header" color={p.onHero} style={styles.monthName}>
                {monthName} {n(shown.year)}
              </T>
              <T variant="caption" color={p.accentSoft} style={styles.centered}>
                {gregorianSpan}
              </T>
            </View>
            {monthArrow(true)}
          </View>
          {isSacredMonth(shown.month) ? (
            <View style={[styles.sacred, { flexDirection: row }]}>
              <Ionicons name="shield-outline" size={13} color={p.accentSoft} />
              <T variant="caption" color={p.accentSoft}>
                {t('calendarSacred')}
              </T>
            </View>
          ) : null}
        </View>

        <View style={styles.grid}>
          <View style={[styles.weekdays, { flexDirection: row, borderColor: p.border }]}>
            {(rtl ? WEEK_AR : WEEK_EN).map((day) => (
              <T key={day} variant="caption" secondary style={styles.weekday}>
                {day}
              </T>
            ))}
          </View>
          {Array.from({ length: cells.length / 7 }, (_, week) => (
            <View key={week} style={[styles.week, { flexDirection: row, borderColor: p.border }]}>
              {cells.slice(week * 7, week * 7 + 7).map((cell, index) => {
                if (!cell) return <View key={index} style={styles.emptyCell} />;
                const hijri = convert(cell.day);
                const isToday = cell.day === today;
                const isSelected = cell.day === selected;
                const hasOccasion = eventsOn(hijri).length > 0;
                const fast = fastingStatus(cell.day, hijri);
                const hasFast = fast.recommended.length > 0;
                const civil = formatDay(cell.day, language, { weekday: 'long', day: 'numeric', month: 'long' });
                const label = [
                  isToday && t('calendarToday'),
                  `${n(cell.hijriDay)} ${monthName}`,
                  civil,
                  hasOccasion && t('calendarOccasion'),
                  hasFast && t('calendarFastDay'),
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <Pressable
                    key={cell.day}
                    onPress={() => setSelected(cell.day)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={label}
                    style={({ pressed }) => [
                      styles.cell,
                      isToday && { borderColor: p.primary },
                      isSelected && { backgroundColor: p.heroFrom, borderColor: p.heroFrom },
                      pressed && styles.pressed,
                    ]}
                  >
                    <T
                      color={isSelected ? p.onHero : fast.forbidden ? p.textSecondary : p.text}
                      style={styles.hijriDay}
                    >
                      {n(cell.hijriDay)}
                    </T>
                    <T color={isSelected ? p.accentSoft : p.textSecondary} style={styles.civilDay}>
                      {n(Number(cell.day.slice(8)))}
                    </T>
                    <View style={styles.marks}>
                      {hasOccasion ? (
                        <View
                          style={[styles.diamond, { backgroundColor: isSelected ? p.accentSoft : occasionColor }]}
                        />
                      ) : null}
                      {hasFast ? (
                        <View style={[styles.fastMark, { borderColor: isSelected ? p.onHero : fastColor }]} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <View style={[styles.gridFooter, { flexDirection: row }]}>
          <View style={[styles.legend, { flexDirection: row }]}>
            <View style={[styles.legendItem, { flexDirection: row }]}>
              <View style={[styles.diamond, { backgroundColor: occasionColor }]} />
              <T variant="caption" secondary style={styles.legendLabel}>
                {t('calendarOccasion')}
              </T>
            </View>
            <View style={[styles.legendItem, { flexDirection: row }]}>
              <View style={[styles.fastMark, { borderColor: fastColor }]} />
              <T variant="caption" secondary style={styles.legendLabel}>
                {t('calendarFastDay')}
              </T>
            </View>
          </View>
          <Pressable
            onPress={() => {
              setShown({ year: todayHijri.year, month: todayHijri.month });
              setSelected(today);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('calendarGoToToday')}
            style={({ pressed }) => [styles.todayButton, { flexDirection: row }, pressed && styles.pressed]}
          >
            <Ionicons name="locate-outline" size={15} color={p.primary} />
            <T variant="caption" color={p.primary} style={styles.todayLabel}>
              {t('calendarToday')}
            </T>
          </Pressable>
        </View>
      </View>

      <View style={[styles.panel, styles.selection, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
        <View style={[styles.selectionHeader, { flexDirection: row }]}>
          <View style={[styles.selectionIcon, { backgroundColor: p.surfaceElevated }]}>
            <Ionicons name="moon-outline" size={19} color={p.primary} />
          </View>
          <View style={styles.selectionText}>
            <T variant="label" accessibilityRole="header" style={{ textAlign: align }}>
              {formatHijri(selHijri, language)}
            </T>
            <T variant="caption" secondary style={{ textAlign: align }}>
              {selected === today ? `${t('calendarToday')} · ${selectedCivilDate}` : selectedCivilDate}
            </T>
          </View>
        </View>
        {selEvents.map((event) => (
          <View key={event.id} style={[styles.observance, { borderColor: p.border }]}>
            <T variant="label" color={p.primary} style={{ textAlign: align }}>
              {event[language].name}
            </T>
            <T variant="caption" style={{ textAlign: align }}>
              {event[language].about}
            </T>
            <T variant="caption" secondary style={{ textAlign: align }}>
              {t('calendarSource')}: {event.source}
            </T>
          </View>
        ))}
        {selFast.forbidden ? (
          <T variant="caption" secondary style={{ textAlign: align }}>
            {t('fastingForbidden')}
          </T>
        ) : selFast.recommended.length > 0 ? (
          <T variant="caption" color={p.primary} style={[styles.todayLabel, { textAlign: align }]}>
            {fill(t('fastingRecommended'), {
              reasons: selFast.recommended.map((reason) => t(`fastingReason_${reason}` as StringKey)).join(', '),
            })}
          </T>
        ) : null}
      </View>

      <View style={styles.upcomingSection}>
        <T variant="headline" accessibilityRole="header" style={{ textAlign: align }}>
          {t('calendarUpcoming')}
        </T>
        <View style={[styles.panel, { backgroundColor: p.surfaceElevated, borderColor: p.border }]}>
          {upcoming.map((item, index) => (
            <Pressable
              key={item.event.id}
              onPress={() => {
                setShown({ year: item.hijri.year, month: item.hijri.month });
                setSelected(item.day);
                scrollRef.current?.scrollTo({ y: 0, animated: true });
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.eventRow,
                { flexDirection: row, borderColor: p.border },
                index > 0 && styles.eventDivider,
                pressed && { backgroundColor: p.surfaceMuted },
              ]}
            >
              <View style={[styles.when, { backgroundColor: p.surfaceMuted }]}>
                <T color={p.primary} style={styles.whenDay}>
                  {n(item.hijri.day)}
                </T>
                <T secondary style={styles.whenMonth}>
                  {HIJRI_MONTHS[item.hijri.month - 1]![language]}
                </T>
              </View>
              <View style={styles.eventText}>
                <T variant="label" style={{ textAlign: align }}>
                  {item.event[language].name}
                </T>
                <T variant="caption" secondary style={{ textAlign: align }}>
                  {formatDay(item.day, language, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </T>
                <T variant="caption" color={p.primary} style={[styles.legendLabel, { textAlign: align }]}>
                  {item.ongoing || item.inDays === 0
                    ? t(item.ongoing ? 'calendarOngoing' : 'calendarToday')
                    : item.inDays === 1
                      ? t('tomorrow')
                      : fill(t('calendarInDays'), { n: n(item.inDays) })}
                </T>
              </View>
              <Ionicons name={chevron} size={15} color={p.textSecondary} />
            </Pressable>
          ))}
        </View>
      </View>

      <JourneyCard title={t('calendarAdjust')}>
        <T variant="caption" secondary style={{ textAlign: align }}>
          {t('calendarAdjustBody')}
        </T>
        <View style={{ alignItems: 'center' }}>
          <Stepper
            label={t('calendarAdjust')}
            value={offset}
            min={-3}
            max={3}
            format={(v) => `${v > 0 ? '+' : ''}${n(v)} ${t('daysUnit')}`}
            onChange={(hijriOffset) => update({ hijriOffset })}
          />
        </View>
      </JourneyCard>
      <Note icon="moon-outline">
        {t(HIJRI_SOURCE === 'umm-al-qura' ? 'calendarUmmAlQura' : 'calendarArithmetic')}. {t('ramadanDatesNote')}{' '}
        {t('hijriFromMaghrib')}
      </Note>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  panel: { overflow: 'hidden', borderWidth: 1, borderRadius: radius.lg },
  monthHeader: { paddingHorizontal: 8, paddingVertical: 15, gap: 6 },
  monthNav: { alignItems: 'center', gap: 3 },
  monthArrow: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  monthArrowIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { flex: 1, alignItems: 'center', gap: 3 },
  monthName: { textAlign: 'center', fontSize: 25, lineHeight: 29 },
  centered: { textAlign: 'center' },
  sacred: { alignItems: 'center', justifyContent: 'center', gap: 5 },
  grid: { paddingHorizontal: 10, paddingTop: 2 },
  weekdays: { alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, lineHeight: 15, fontFamily: fonts.bold },
  week: { paddingVertical: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  emptyCell: { flex: 1 },
  cell: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hijriDay: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 18, fontVariant: ['tabular-nums'] },
  civilDay: { fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 6 },
  diamond: { width: 5, height: 5, borderRadius: 1, transform: [{ rotate: '45deg' }] },
  fastMark: { width: 6, height: 6, borderRadius: 3, borderWidth: 1 },
  gridFooter: { alignItems: 'center', paddingHorizontal: 13, gap: spacing.sm },
  legend: { flex: 1, flexWrap: 'wrap', columnGap: 12, rowGap: 2 },
  legendItem: { alignItems: 'center', gap: 5 },
  legendLabel: { fontSize: 11, lineHeight: 15 },
  todayButton: { minHeight: 44, alignItems: 'center', gap: 5 },
  todayLabel: { fontFamily: fonts.bold },
  selection: { padding: 12, gap: 10, borderRadius: radius.md },
  selectionHeader: { alignItems: 'center', gap: 10 },
  selectionIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  selectionText: { flex: 1, gap: 2 },
  observance: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 9, gap: 3 },
  upcomingSection: { gap: 6 },
  eventRow: { alignItems: 'center', paddingVertical: 9, paddingHorizontal: 12, gap: 10 },
  eventDivider: { borderTopWidth: StyleSheet.hairlineWidth },
  when: { width: 60, minHeight: 46, padding: 4, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  whenDay: { fontFamily: fonts.displayBold, fontSize: 19, lineHeight: 24, fontVariant: ['tabular-nums'] },
  whenMonth: { textAlign: 'center', fontSize: 10, lineHeight: 12 },
  eventText: { flex: 1, gap: 1 },
  pressed: { opacity: 0.65 },
});
