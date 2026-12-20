/**
 * The daily Ramadan check-in card, on the Ramadan programme and in each Ramadan circle. One check-in: the
 * ticks stay on the device, and every Ramadan circle under way learns only that today was checked in.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { track } from './analytics/service';
import { shareCheckin, useCircles } from './circles';
import type { StringKey } from './i18n';
import { fill } from './i18n-life';
import { DARK_INK, SectionCard, useDirection } from './kit';
import { RAMADAN_ITEMS, mergeFast, tickCount, type RamadanItem } from './ramadan-checkin';
import { useStore, useT } from './store';
import { T, goldBackground, usePalette, type IconName } from './ui';

const ITEMS: Record<RamadanItem, { icon: IconName; label: StringKey }> = {
  quran: { icon: 'book-outline', label: 'checkinQuran' },
  fast: { icon: 'water-outline', label: 'checkinFast' },
  qiyam: { icon: 'moon-outline', label: 'checkinQiyam' },
  dua: { icon: 'heart-outline', label: 'checkinDua' },
};

export function RamadanCheckinCard({ day, dayNumber }: { day: string; dayNumber: number }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const client = useQueryClient();
  const entry = useStore((s) => s.ramadanCheckins[day]);
  const fast = useStore((s) => s.fasts[day]);
  const setCheckin = useStore((s) => s.setRamadanCheckin);
  const setFast = useStore((s) => s.setFast);
  const account = useStore((s) => s.account);
  const circles = useCircles(day);
  const openCircles = (circles.data ?? []).filter((c) => c.kind === 'ramadan' && c.startDay && c.endDay && day >= c.startDay && day <= c.endDay);

  // Fasting is the fasting log's own entry, so the tracker and the check-in always agree.
  const ticked = (item: RamadanItem) => (item === 'fast' ? fast?.kind === 'ramadan' && fast.status === 'fasted' : Boolean(entry?.[item]));
  const count = RAMADAN_ITEMS.filter(ticked).length;

  // Catches up circles with ticks made offline, or a fast logged in the fasting tracker.
  const checkedIn = count > 0;
  const outOfStep = account ? openCircles.filter((c) => c.meCheckedIn !== checkedIn).map((c) => c.id).join() : '';
  useEffect(() => {
    if (!outOfStep) return;
    void shareCheckin(day, checkedIn, openCircles).then(() => client.invalidateQueries({ queryKey: ['circle'] }).then(() => circles.refetch()));
    // Only when what the circles hold differs from the device.
  }, [outOfStep]);

  const ticksNow = () => {
    const s = useStore.getState();
    return tickCount(mergeFast({ [day]: s.ramadanCheckins[day] ?? {} }, { [day]: s.fasts[day] })[day]);
  };

  const toggle = (item: RamadanItem) => {
    const next = !ticked(item);
    const before = ticksNow() > 0;
    if (item === 'fast') setFast(day, next ? { kind: 'ramadan', status: 'fasted' } : null);
    else setCheckin(day, item, next);
    const ticks = ticksNow();
    const after = ticks > 0;
    if (!before && after) track('ramadan_checked_in', { items: ticks });
    if (account && before !== after && openCircles.length) {
      void shareCheckin(day, after, openCircles).then(() => client.invalidateQueries({ queryKey: ['circle'] }).then(() => circles.refetch()));
    }
  };

  return (
    <SectionCard title={t('checkinTitle')}>
      <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between' }}>
        <T variant="title" style={{ textAlign: align }}>
          {fill(t('checkinSubtitle'), { n: dayNumber })}
        </T>
        {count ? (
          <View style={[styles.badge, { backgroundImage: goldBackground }]}>
            <T variant="caption" color={DARK_INK} style={{ fontFamily: fonts.bold }}>
              {fill(t('checkinDone'), { n: count })}
            </T>
          </View>
        ) : null}
      </View>
      <View style={{ gap: 8 }}>
        {RAMADAN_ITEMS.map((item) => {
          const on = ticked(item);
          return (
            <Pressable
              key={item}
              onPress={() => toggle(item)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [
                styles.item,
                { flexDirection: row, borderColor: on ? p.accent : p.border, backgroundColor: on ? `${p.accent}14` : p.surface },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Ionicons name={ITEMS[item].icon} size={19} color={p.accent} />
              <T variant="label" style={{ flex: 1, textAlign: align }}>
                {t(ITEMS[item].label)}
              </T>
              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? p.accent : p.textSecondary} />
            </Pressable>
          );
        })}
      </View>
      <T variant="caption" secondary style={{ textAlign: align }}>
        {account && openCircles.length ? fill(t('checkinShared'), { n: openCircles.length }) : t('checkinPrompt')}
      </T>
    </SectionCard>
  );
}

/** One square per day of Ramadan, gold when checked in; brighter for more ticks. */
export function CheckinMonth({ cells, max = 4 }: { cells: { night: number; value: number; future: boolean; today: boolean }[]; max?: number }) {
  const p = usePalette();
  const { row } = useDirection();
  return (
    <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 6 }}>
      {cells.map((c) => {
        const share = max > 0 ? Math.min(1, c.value / max) : 0;
        return (
          <View
            key={c.night}
            accessibilityLabel={`${c.night}: ${c.value}`}
            style={[
              styles.cell,
              { borderColor: c.today ? p.accent : 'transparent' },
              c.value > 0
                ? { backgroundImage: goldBackground, opacity: 0.35 + 0.65 * share }
                : { backgroundColor: c.future ? 'transparent' : p.surfaceMuted, borderStyle: c.future ? 'dashed' : 'solid', borderColor: c.today ? p.accent : c.future ? p.border : 'transparent' },
            ]}
          >
            <T style={{ fontFamily: fonts.bold, fontSize: 11, lineHeight: 14 }} color={c.value > 0 ? DARK_INK : p.textSecondary}>
              {c.night}
            </T>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  item: { alignItems: 'center', gap: spacing.md, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1 },
  cell: { width: 34, height: 34, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
