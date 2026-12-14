/** Pieces shared by the lifestyle screens and the home screen. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { countdown, PRAYER_NAMES, type AlertStyle, type DayTimes, type PrayerName } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { fill } from './i18n-life';
import { useDirection } from './kit';
import { LocateError, locate, prayerLabel, refreshLocation, setPlace, useFormatTime } from './life';
import { askPermission, rescheduleReminders } from './reminders';
import { useStore, useT } from './store';
import { Button, Card, Eyebrow, goldBackground, T, usePalette } from './ui';

const pad = (n: number) => String(n).padStart(2, '0');

export function countdownText(now: Date, to: Date): string {
  const { hours, minutes, seconds } = countdown(now, to);
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

/** Shown wherever prayer times need a place and none is set. */
export function NoPlace() {
  const t = useT();
  const p = usePalette();
  const { align } = useDirection();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);
  // While the place follows the device, the first time prayer times need a place the app asks for location
  // itself; a city can still be chosen instead.
  useEffect(() => {
    if (asked.current || !useStore.getState().placeAuto) return;
    asked.current = true;
    setBusy(true);
    void refreshLocation({ prompt: true, force: true }).finally(() => setBusy(false));
  }, []);
  const findMe = async () => {
    setBusy(true);
    setError(null);
    try {
      setPlace(await locate());
    } catch (e) {
      setError(t(e instanceof LocateError && e.reason === 'denied' ? 'prayerLocationDenied' : 'prayerLocationFailed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: spacing.md }}>
      <Ionicons name="location-outline" size={28} color={p.accent} style={{ alignSelf: 'center' }} />
      <T style={{ textAlign: 'center' }}>{t('prayerSetLocation')}</T>
      <Button
        tone="gold"
        icon="navigate-outline"
        label={busy ? t('prayerLocating') : t('prayerUseLocation')}
        onPress={() => void (busy ? undefined : findMe())}
      />
      <Button label={t('prayerChooseCity')} onPress={() => router.push('/life/settings')} />
      {error ? (
        <T variant="caption" color={p.accent} style={{ textAlign: align }}>
          {error}
        </T>
      ) : null}
    </Card>
  );
}

/** The dark hero with the next prayer and a live countdown. */
export function NextPrayerHero({
  now,
  next,
  current,
  subtitle,
}: {
  now: Date;
  next: { name: PrayerName; time: Date; day: string };
  current: { name: PrayerName; time?: Date; day: string } | null;
  subtitle?: string;
}) {
  const t = useT();
  const p = usePalette();
  const format = useFormatTime();
  const { row, align, rtl } = useDirection();
  const currentTime = current?.time?.getTime();
  const span = currentTime === undefined ? 0 : next.time.getTime() - currentTime;
  const progress = currentTime !== undefined && span > 0
    ? Math.min(1, Math.max(0, (now.getTime() - currentTime) / span))
    : 0;
  const name = t(prayerLabel(next.name, next.day));
  const remaining = countdownText(now, next.time);
  const edge = rtl ? 'right' : 'left';
  const glow = `radial-gradient(circle at ${rtl ? '8%' : '92%'} 0%, rgba(229, 208, 172, 0.30) 0%, rgba(229, 208, 172, 0) 52%), radial-gradient(circle at ${rtl ? '100%' : '0%'} 100%, rgba(20, 92, 70, 0.55) 0%, rgba(20, 92, 70, 0) 60%), linear-gradient(${rtl ? 220 : 140}deg, ${p.heroFrom} 0%, ${p.heroTo} 100%)`;

  return (
    <View style={[styles.hero, { backgroundColor: p.heroFrom, backgroundImage: glow }]}>
      {/* Concentric rings, an echo of the mihrab, bleeding off the top corner. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.rings, rtl ? { left: -96 } : { right: -96 }]}
      >
        <View style={[styles.ring, { borderColor: 'rgba(229, 208, 172, 0.10)' }]}>
          <View style={[styles.ring, { borderColor: 'rgba(229, 208, 172, 0.14)' }]}>
            <View style={[styles.ring, { borderColor: 'rgba(229, 208, 172, 0.18)' }]} />
          </View>
        </View>
      </View>

      <View style={[styles.heroTop, { flexDirection: row }]}>
        <View style={[styles.eyebrowRow, { flexDirection: row }]}>
          <View style={[styles.liveDot, { backgroundColor: p.accentSoft }]} />
          <Eyebrow color={p.accentSoft}>{t('nextPrayer')}</Eyebrow>
        </View>
        {subtitle ? (
          <View style={[styles.placeChip, { flexDirection: row }]}>
            <Ionicons name="location" size={11} color={p.accentSoft} />
            <T variant="caption" numberOfLines={1} color={p.onHero} style={styles.placeText}>
              {subtitle}
            </T>
          </View>
        ) : null}
      </View>

      <View style={[styles.heroMain, { flexDirection: row }]}>
        <View style={{ flex: 1, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
          <T
            variant="display"
            color={p.onHero}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.heroName, { textAlign: align }]}
          >
            {name}
          </T>
          <View style={[styles.heroTimeRow, { flexDirection: row }]}>
            <T color={p.onHero} style={styles.heroTime}>
              {format(next.time)}
            </T>
          </View>
        </View>

        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.mihrab}
        >
          <View style={styles.mihrabInner}>
            <View style={[styles.medal, { backgroundImage: goldBackground }]}>
              <Ionicons name={ICON[next.name]} size={24} color={p.heroFrom} />
            </View>
          </View>
        </View>
      </View>

      <View style={styles.countPanel}>
        <View style={[styles.countRow, { flexDirection: row }]}>
          {current ? (
            <View style={{ flexShrink: 1, alignItems: rtl ? 'flex-end' : 'flex-start', gap: 2 }}>
              <T color={p.onHeroSecondary} style={styles.countLabel}>
                {t('prayerNow')}
              </T>
              <T variant="label" color={p.onHero} numberOfLines={1} style={{ textAlign: align }}>
                {t(prayerLabel(current.name, current.day))}
              </T>
            </View>
          ) : null}
          <View
            accessible
            accessibilityLabel={fill(t('prayerIn'), { time: remaining })}
            style={[{ alignItems: rtl ? 'flex-start' : 'flex-end', gap: 0 }, rtl ? { marginRight: 'auto' } : { marginLeft: 'auto' }]}
          >
            <T color={p.onHeroSecondary} style={styles.countLabel}>
              {t('prayerStartsIn')}
            </T>
            <T color={p.accentSoft} style={styles.countdown}>
              {remaining}
            </T>
          </View>
        </View>
        {current ? (
          <View style={styles.trackWrap}>
            <View style={styles.track}>
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  [edge]: 0,
                  width: `${progress * 100}%`,
                  borderRadius: 3,
                  backgroundImage: goldBackground,
                }}
              />
            </View>
            <View
              style={[
                styles.knob,
                { [edge]: `${progress * 100}%`, backgroundColor: p.onHero },
                rtl ? { marginRight: -7 } : { marginLeft: -7 },
              ]}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Order a prayer's bell steps through when tapped. */
const NEXT_STYLE: Record<AlertStyle, AlertStyle> = { off: 'adhan', adhan: 'notify', notify: 'silent', silent: 'off' };
const BELL: Record<AlertStyle, 'notifications-off-outline' | 'volume-high' | 'notifications' | 'phone-portrait-outline'> = {
  off: 'notifications-off-outline',
  adhan: 'volume-high',
  notify: 'notifications',
  silent: 'phone-portrait-outline',
};
const STYLE_LABEL = { off: 'alertOff', adhan: 'alertAdhan', notify: 'alertNotify', silent: 'alertSilent' } as const;

export function PrayerRows({ times, highlight }: { times: DayTimes; highlight?: PrayerName | null }) {
  const t = useT();
  const p = usePalette();
  const format = useFormatTime();
  const { row, align } = useDirection();
  const adhan = useStore((s) => s.adhan);
  const update = useStore((s) => s.update);
  const styleOf = (name: PrayerName): AlertStyle =>
    name === 'sunrise' ? (adhan.sunrise ? 'notify' : 'off') : adhan.prayers[name].style;
  const cycle = (name: PrayerName) => {
    const next = name === 'sunrise' ? (adhan.sunrise ? 'off' : 'notify') : NEXT_STYLE[adhan.prayers[name].style];
    update({
      adhan:
        name === 'sunrise'
          ? { ...adhan, sunrise: next !== 'off' }
          : { ...adhan, prayers: { ...adhan.prayers, [name]: { ...adhan.prayers[name], style: next } } },
    });
    if (next !== 'off') void askPermission();
    void rescheduleReminders();
  };
  // Rows before the next prayer have already passed today.
  const nextIndex = highlight ? PRAYER_NAMES.indexOf(highlight) : -1;
  return (
    <View style={[styles.schedule, { backgroundColor: p.surfaceElevated, borderColor: p.border, boxShadow: `0px 10px 28px ${p.shadow}` }]}>
      {PRAYER_NAMES.map((name, index) => {
        const on = name === highlight;
        const past = index < nextIndex;
        const dim = name === 'sunrise' || past;
        const alert = styleOf(name);
        const label = t(prayerLabel(name, times.day));
        const divider = index > 0 && !on && PRAYER_NAMES[index - 1] !== highlight;
        const nameColor = on ? p.onHero : dim ? p.textSecondary : p.text;
        return (
          <View key={name}>
            {divider ? <View style={[styles.divider, { backgroundColor: p.border }]} /> : null}
            <View
              style={[
                styles.prayerRow,
                { flexDirection: row },
                on && {
                  backgroundColor: p.heroFrom,
                  backgroundImage: `linear-gradient(135deg, ${p.heroFrom} 0%, ${p.heroTo} 100%)`,
                  boxShadow: '0px 8px 18px rgba(10, 49, 39, 0.28)',
                },
              ]}
            >
              <View
                style={[
                  styles.prayerIcon,
                  on
                    ? { backgroundColor: 'rgba(229, 208, 172, 0.14)', borderColor: 'rgba(229, 208, 172, 0.35)' }
                    : { backgroundColor: p.surfaceMuted, borderColor: 'transparent' },
                ]}
              >
                <Ionicons
                  name={past ? 'checkmark' : ICON[name]}
                  size={18}
                  color={on ? p.accentSoft : dim ? p.textSecondary : p.primary}
                />
              </View>
              <View style={[styles.prayerName, { flexDirection: row }]}>
                <T variant="label" color={nameColor} style={[styles.prayerLabel, { textAlign: align }]}>
                  {label}
                </T>
                {on ? (
                  <View style={[styles.nextPill, { backgroundImage: goldBackground }]}>
                    <T color={p.heroFrom} style={styles.nextLabel}>
                      {t('prayerNextShort')}
                    </T>
                  </View>
                ) : null}
              </View>
              <T color={on ? p.accentSoft : dim ? p.textSecondary : p.text} style={[styles.prayerTime, on && styles.prayerTimeOn]}>
                {format(times[name])}
              </T>
              <Pressable
                onPress={() => cycle(name)}
                accessibilityRole="button"
                accessibilityLabel={`${label}: ${t(STYLE_LABEL[alert])}`}
                style={({ pressed }) => [styles.bell, pressed && { opacity: 0.6, transform: [{ scale: 0.92 }] }]}
              >
                <View
                  style={[
                    styles.bellIcon,
                    on
                      ? { backgroundColor: 'rgba(249, 244, 236, 0.12)' }
                      : alert !== 'off' && { backgroundColor: p.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name={BELL[alert]}
                    size={16}
                    color={on ? p.accentSoft : alert === 'off' ? p.textSecondary : p.primary}
                  />
                </View>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const ICON: Record<PrayerName, 'partly-sunny-outline' | 'sunny-outline' | 'sunny' | 'cloudy-night-outline' | 'moon-outline' | 'moon'> = {
  fajr: 'partly-sunny-outline',
  sunrise: 'sunny-outline',
  dhuhr: 'sunny',
  asr: 'partly-sunny-outline',
  maghrib: 'cloudy-night-outline',
  isha: 'moon',
};

/** "London, United Kingdom" */
export function usePlaceName() {
  const place = useStore((s) => s.place);
  return place ? [place.name, place.country].filter(Boolean).join(', ') : '';
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: 30,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.32)',
    boxShadow: '0px 18px 36px rgba(10, 49, 39, 0.26), inset 0px 1px 0px rgba(255, 255, 255, 0.08)',
  },
  rings: { position: 'absolute', top: -120, width: 300, height: 300 },
  ring: {
    flex: 1,
    padding: 34,
    borderRadius: 999,
    borderWidth: 1,
  },
  heroTop: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  eyebrowRow: { alignItems: 'center', gap: 7 },
  liveDot: { width: 6, height: 6, borderRadius: 3, boxShadow: '0px 0px 8px rgba(229, 208, 172, 0.9)' },
  placeChip: {
    flexShrink: 1,
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(249, 244, 236, 0.09)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.30)',
  },
  placeText: { flexShrink: 1, fontSize: 12, lineHeight: 16, fontFamily: fonts.semibold },
  heroMain: { alignItems: 'center', gap: spacing.md, marginTop: 10 },
  heroName: { fontSize: 44, lineHeight: 52, letterSpacing: -1, fontFamily: fonts.displayBold },
  heroTimeRow: { alignItems: 'center', gap: 10, marginTop: -2 },
  heroTime: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, letterSpacing: 1, fontVariant: ['tabular-nums'] },
  mihrab: {
    width: 78,
    height: 96,
    padding: 6,
    borderRadius: 39,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.55)',
    backgroundColor: 'rgba(229, 208, 172, 0.05)',
  },
  mihrabInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 33,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.30)',
  },
  medal: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 6px 16px rgba(198, 156, 88, 0.45), inset 0px 1px 0px rgba(255, 255, 255, 0.45)',
  },
  countPanel: {
    marginTop: 16,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 12,
    borderRadius: 20,
    backgroundColor: 'rgba(249, 244, 236, 0.07)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.22)',
  },
  countRow: { alignItems: 'flex-end', gap: spacing.sm },
  countLabel: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 14, letterSpacing: 1.2, textTransform: 'uppercase' },
  countdown: { fontFamily: fonts.extrabold, fontSize: 28, lineHeight: 32, letterSpacing: 0.5, fontVariant: ['tabular-nums'] },
  trackWrap: { height: 14, justifyContent: 'center' },
  track: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: 'rgba(249, 244, 236, 0.14)',
  },
  knob: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: '#E5D0AC',
    boxShadow: '0px 0px 10px rgba(229, 208, 172, 0.8)',
  },
  schedule: {
    padding: 6,
    borderWidth: 1,
    borderRadius: 26,
  },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 14 },
  prayerRow: {
    minHeight: 58,
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
    paddingStart: 10,
    paddingEnd: 6,
    borderRadius: 20,
  },
  prayerIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prayerName: { flex: 1, alignItems: 'center', gap: 8 },
  prayerLabel: { fontSize: 16, lineHeight: 21, flexShrink: 1 },
  nextPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill },
  nextLabel: { fontFamily: fonts.extrabold, fontSize: 9, lineHeight: 12, letterSpacing: 1, textTransform: 'uppercase' },
  prayerTime: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, letterSpacing: 0.3, fontVariant: ['tabular-nums'] },
  prayerTimeOn: { fontFamily: fonts.extrabold, fontSize: 17 },
  bell: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  bellIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
