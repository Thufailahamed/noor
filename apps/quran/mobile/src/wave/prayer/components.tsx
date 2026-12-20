/**
 * Pieces of the global prayer views: the layer chips, the legend, the explored-time bar, the local prayer
 * card and the details of a place. Words always come with colour, so nothing depends on colour alone.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { anyPrayerAlert, formatTime, METHOD_INFO, nightAt, SALAH, type PrayerName } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { PanResponder, Pressable, ScrollView, View } from 'react-native';
import type { StringKey } from '../../i18n';
import { fill } from '../../i18n-life';
import { hijriLabel, placeDay, prayerLabel, useHijri, useHijriToday, useNow, usePrayerDay, usePrayerWindow } from '../../life';
import { countdownText } from '../../life-ui';
import { useStore, useT } from '../../store';
import type { IconName } from '../../ui';
import { digits, useWaveDirection } from '../hooks';
import { useWave } from '../store';
import { goldFill, wave } from '../tokens';
import type { PrayerLayerChoice } from '../types';
import { Glyph, Row, useArabic, W } from '../ui';
import { useGlobalProfile } from './engine';
import { adjustedNames, type PlaceReport } from './place';
import { LAYER_COLOR, resolveLayer } from './scene';
import { Badge, Eyebrow, Footnote, Panel, PanelHeader, PillButton, PRAYER_TONE, Segmented } from './surfaces';
import { seasonDates, SPEEDS, useExploredTime, type Speed } from './time';

export const LAYER_CHOICES: readonly { key: PrayerLayerChoice; label: StringKey }[] = [
  { key: 'auto', label: 'gpLayerAll' },
  { key: 'fajr', label: 'fajr' },
  { key: 'dhuhr', label: 'dhuhr' },
  { key: 'asr', label: 'asr' },
  { key: 'maghrib', label: 'maghrib' },
  { key: 'isha', label: 'isha' },
  { key: 'lastThird', label: 'gpLayerLastThird' },
  { key: 'morning', label: 'gpLayerMorning' },
  { key: 'evening', label: 'gpLayerEvening' },
  { key: 'suhoor', label: 'gpLayerSuhoor' },
  { key: 'iftar', label: 'gpLayerIftar' },
  { key: 'none', label: 'gpLayerNone' },
];

const swatch = (choice: PrayerLayerChoice) => {
  const r = resolveLayer(choice);
  return r === 'all' ? wave.gold : r === 'none' ? wave.control : LAYER_COLOR[r];
};

/** The five prayer colours as one band, for the "all prayers" chip and legend. */
const ALL_BAND = `linear-gradient(135deg, ${LAYER_COLOR.fajr} 0%, ${LAYER_COLOR.dhuhr} 30%, ${LAYER_COLOR.asr} 50%, ${LAYER_COLOR.maghrib} 72%, ${LAYER_COLOR.isha} 100%)`;

/** The layer chooser: a row of chips, each with its colour and its name. */
export function LayerChips({ value, onChange }: { value: PrayerLayerChoice; onChange: (next: PrayerLayerChoice) => void }) {
  const t = useT();
  const { row } = useWaveDirection();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('gpLayers')}
    >
      {LAYER_CHOICES.map((o) => {
        const on = o.key === value;
        const color = swatch(o.key);
        const all = o.key === 'auto';
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={fill(t('gpLayerChipA11y'), { layer: t(o.label) })}
            style={({ pressed }) => ({
              flexDirection: row,
              alignItems: 'center',
              gap: 8,
              minHeight: 42,
              paddingHorizontal: 15,
              borderRadius: 21,
              borderWidth: 1,
              borderColor: on ? `${color}AA` : '#FFFFFF1C',
              backgroundColor: on ? undefined : '#FFFFFF07',
              backgroundImage: on ? `linear-gradient(135deg, ${color}3A 0%, ${color}10 100%)` : undefined,
              boxShadow: on ? `0px 6px 18px ${color}2E` : undefined,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <View
              style={{
                width: 11,
                height: 11,
                borderRadius: 6,
                backgroundColor: color,
                backgroundImage: all ? ALL_BAND : undefined,
                boxShadow: on ? `0px 0px 9px ${color}` : undefined,
              }}
            />
            <W as="meta" color={on ? wave.text : wave.secondary} style={{ fontFamily: fonts.bold, fontSize: 13 }}>
              {t(o.label)}
            </W>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function Key({ color, line, faint, children }: { color: string; line?: boolean; faint?: boolean; children: ReactNode }) {
  return (
    <Row gap={12} style={{ alignItems: 'flex-start' }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 26, alignItems: 'center', paddingTop: line ? 9 : 3 }}>
        {line ? (
          <View style={{ width: 24, height: faint ? 2 : 3, borderRadius: 2, backgroundColor: color, opacity: faint ? 0.55 : 1, boxShadow: faint ? undefined : `0px 0px 6px ${color}` }} />
        ) : (
          <View style={{ width: 24, height: 15, borderRadius: 5, backgroundColor: color, opacity: faint ? 0.4 : 0.9, borderWidth: 1, borderColor: '#FFFFFF26' }} />
        )}
      </View>
      <W as="support" color={wave.secondary} style={{ flex: 1 }}>
        {children}
      </W>
    </Row>
  );
}

/** What the colours and lines mean for the layer shown. Every entry is in words. */
export function Legend({ layer, framed = true }: { layer: PrayerLayerChoice; framed?: boolean }) {
  const t = useT();
  const { rtl } = useWaveDirection();
  const approach = useWave((s) => s.globalPrayer.approachMinutes);
  const upcoming = useWave((s) => s.globalPrayer.upcoming);
  const r = resolveLayer(layer);
  if (r === 'none') return null;
  const app = r === 'morning' || r === 'evening' || r === 'suhoor' || r === 'iftar';
  const body = (
    <View style={{ gap: 12 }} accessibilityRole="summary">
      <PanelHeader icon="color-palette-outline" color={r === 'all' ? wave.gold : LAYER_COLOR[r]} title={t('gpLegend')} />
      {r === 'all' ? (
        <>
          <W as="support" color={wave.secondary}>
            {t('gpLegendAll')}
          </W>
          <View style={{ gap: 8 }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 6, borderRadius: 3, backgroundImage: ALL_BAND.replace('135deg', rtl ? '270deg' : '90deg') }} />
            <Row gap={0} style={{ justifyContent: 'space-between' }}>
              {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((p) => (
                <W key={p} as="meta" color={PRAYER_TONE[p]} style={{ fontFamily: fonts.bold }}>
                  {t(p)}
                </W>
              ))}
            </Row>
          </View>
          <Key color={wave.ivory} line>
            {t('gpLegendLine')}
          </Key>
          <Key color={LAYER_COLOR.lastThird}>{t('gpLegendNight')}</Key>
        </>
      ) : (
        <>
          <Key color={LAYER_COLOR[r]}>{t('gpLegendEntered')}</Key>
          <Key color={LAYER_COLOR[r]} line>
            {t('gpLegendLine')}
          </Key>
          {upcoming ? (
            <>
              <Key color={LAYER_COLOR[r]} faint>
                {fill(t('gpLegendApproaching'), { n: approach })}
              </Key>
              <Key color={LAYER_COLOR[r]} line faint>
                {fill(t('gpLegendNext'), { n: approach })}
              </Key>
            </>
          ) : null}
        </>
      )}
      <Key color="#96A0B0">{t('gpLegendPolar')}</Key>
      <View style={{ gap: 6, paddingTop: 2 }}>
        {app ? <Footnote icon="construct-outline">{t('gpLegendApp')}</Footnote> : null}
        <Footnote icon="shield-checkmark-outline">{t('gpLegendCalculated')}</Footnote>
      </View>
    </View>
  );
  return framed ? <Panel glow={r === 'all' ? wave.gold : LAYER_COLOR[r]}>{body}</Panel> : body;
}

const HOUR = 3_600_000;
const SPEED_LABEL: Record<Speed, StringKey> = { 60: 'gpSpeedMinute', 600: 'gpSpeedTen', 3600: 'gpSpeedHour', 14400: 'gpSpeedFour' };
const SEASON_LABEL = {
  marchEquinox: 'gpMarchEquinox',
  juneSolstice: 'gpJuneSolstice',
  septemberEquinox: 'gpSeptemberEquinox',
  decemberSolstice: 'gpDecemberSolstice',
} as const satisfies Record<string, StringKey>;
const SEASON_ICON: Record<keyof typeof SEASON_LABEL, IconName> = {
  marchEquinox: 'flower-outline',
  juneSolstice: 'sunny-outline',
  septemberEquinox: 'leaf-outline',
  decemberSolstice: 'snow-outline',
};
const DAY_GRADIENT = 'linear-gradient(90deg, #222448 0%, #6E6BF2 14%, #FFC371 25%, #FFF3D1 50%, #E8A15A 64%, #FF7E57 75%, #6E6BF2 86%, #222448 100%)';

/** A round transport control. The main one is larger and gold. */
function Transport({ icon, label, onPress, main, active }: { icon: IconName; label: string; onPress: () => void; main?: boolean; active?: boolean }) {
  const size = main ? 60 : 46;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active === undefined ? undefined : { selected: active }}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
        main
          ? { backgroundColor: wave.gold, backgroundImage: goldFill, boxShadow: '0px 8px 22px rgba(217, 185, 120, 0.35)' }
          : { borderWidth: 1, borderColor: '#FFFFFF1F', backgroundColor: '#FFFFFF08' },
        pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] },
      ]}
    >
      <Ionicons name={icon} size={main ? 26 : 19} color={main ? wave.ink : wave.text} />
    </Pressable>
  );
}

/**
 * Explored time. Live by default; any step, drag or season makes it simulated and says so plainly.
 * It drives only the globe: reminders and prayer screens never read it.
 */
export function TimeBar({ utc, exploring, playing, lock }: { utc: number; exploring: boolean; playing: boolean; lock?: (locked: boolean) => void }) {
  const t = useT();
  const arabic = useArabic();
  const { row } = useWaveDirection();
  const language = useStore((s) => s.language);
  const time = useExploredTime();
  const [width, setWidth] = useState(1);
  const start = useRef(0);
  const latest = useRef({ utc, width });
  latest.current = { utc, width };
  const lockRef = useRef(lock);
  lockRef.current = lock;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          lockRef.current?.(true);
          start.current = latest.current.utc;
          if (useExploredTime.getState().playing) useExploredTime.getState().play(false);
        },
        onPanResponderRelease: () => lockRef.current?.(false),
        onPanResponderTerminate: () => lockRef.current?.(false),
        onPanResponderMove: (_, g) => {
          const shift = (g.dx / Math.max(1, latest.current.width)) * 24 * HOUR * (arabic ? -1 : 1);
          useExploredTime.getState().set(start.current + Math.round(shift / 60_000) * 60_000);
        },
      }),
    [arabic],
  );
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  const { stamp, clock, date } = useMemo(() => {
    try {
      const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' }).format(utc);
      return { stamp: f({ dateStyle: 'medium', timeStyle: 'short' }) + ' UTC', clock: f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), date: f({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) };
    } catch {
      const iso = new Date(utc).toISOString();
      return { stamp: iso.slice(0, 16).replace('T', ' ') + ' UTC', clock: iso.slice(11, 16), date: iso.slice(0, 10) };
    }
  }, [utc, locale]);
  const dayFraction = (((utc % (24 * HOUR)) + 24 * HOUR) % (24 * HOUR)) / (24 * HOUR);
  const step = (ms: number) => time.set(utc + ms);
  const tone = exploring ? '#B9B6FF' : wave.emerald;
  const x = Math.max(0, Math.min(width, (arabic ? 1 - dayFraction : dayFraction) * width));
  return (
    <Panel glow={exploring ? wave.indigo : wave.emerald} gap={16}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View accessibilityLiveRegion="polite">
          <Badge label={t(exploring ? 'gpSimulated' : 'gpLive')} color={tone} pulse={!exploring} icon={exploring ? 'time-outline' : undefined} />
        </View>
        {exploring ? <PillButton label={t('gpBackToLive')} icon="radio-outline" onPress={() => time.live()} /> : null}
      </Row>
      <View accessible accessibilityLabel={stamp} style={{ gap: 2 }}>
        <Row gap={8} style={{ alignItems: 'flex-end' }}>
          <W as="counter" style={{ fontSize: 44, lineHeight: 50, letterSpacing: -1 }}>
            {digits(clock, arabic)}
          </W>
          <W as="meta" color={wave.muted} style={{ marginBottom: 9, fontFamily: fonts.extrabold, letterSpacing: 1 }}>
            UTC
          </W>
        </Row>
        <W as="support" color={wave.secondary}>
          {digits(date, arabic)}
        </W>
      </View>
      <View>
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          {...pan.panHandlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('gpScrub')}
          accessibilityValue={{ text: stamp }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? HOUR : -HOUR)}
          style={{ height: 40, justifyContent: 'center' }}
        >
          <View style={{ height: 8, borderRadius: 4, backgroundImage: arabic ? DAY_GRADIENT.replace('90deg', '270deg') : DAY_GRADIENT, opacity: 0.92 }} />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: x - 13,
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: wave.text,
              borderWidth: 3,
              borderColor: wave.gold,
              boxShadow: '0px 0px 14px rgba(240, 215, 161, 0.65)',
            }}
          />
        </View>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: row, justifyContent: 'space-between', marginTop: 2 }}>
          {['00', '06', '12', '18', '24'].map((h) => (
            <W key={h} as="meta" color={wave.muted} style={{ fontSize: 11, fontVariant: ['tabular-nums'] }}>
              {digits(h, arabic)}
            </W>
          ))}
        </View>
      </View>
      <Row gap={10} style={{ justifyContent: 'center' }}>
        <Transport icon={arabic ? 'play-skip-forward' : 'play-skip-back'} label={t('gpDayBack')} onPress={() => step(-24 * HOUR)} />
        <Transport icon={arabic ? 'play-forward' : 'play-back'} label={t('gpHourBack')} onPress={() => step(-HOUR)} />
        <Transport main icon={playing ? 'pause' : 'play'} label={t(playing ? 'gpPause' : 'gpPlay')} active={playing} onPress={() => time.play(!playing)} />
        <Transport icon={arabic ? 'play-back' : 'play-forward'} label={t('gpHourForward')} onPress={() => step(HOUR)} />
        <Transport icon={arabic ? 'play-skip-back' : 'play-skip-forward'} label={t('gpDayForward')} onPress={() => step(24 * HOUR)} />
      </Row>
      {playing ? (
        <View style={{ gap: 8 }}>
          <Eyebrow icon="speedometer-outline">{t('gpSpeed')}</Eyebrow>
          <Segmented label={t('gpSpeed')} value={time.speed} options={SPEEDS.map((s) => ({ key: s as Speed, label: t(SPEED_LABEL[s as Speed]) }))} onChange={(s) => time.setSpeed(s)} />
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        <Eyebrow icon="earth-outline">{t('gpSeasons')}</Eyebrow>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {seasonDates().map((s) => (
            <Pressable
              key={s.key}
              accessibilityRole="button"
              accessibilityLabel={`${t('gpSeasons')}: ${t(SEASON_LABEL[s.key])}`}
              onPress={() => time.set(s.utc)}
              style={({ pressed }) => ({ flexDirection: row, alignItems: 'center', gap: 7, minHeight: 38, paddingHorizontal: 13, borderRadius: 19, borderWidth: 1, borderColor: '#FFFFFF1C', backgroundColor: '#FFFFFF07', opacity: pressed ? 0.7 : 1 })}
            >
              <Glyph name={SEASON_ICON[s.key]} size={14} color={wave.goldLight} />
              <W as="meta" color={wave.text} style={{ fontFamily: fonts.semibold }}>
                {t(SEASON_LABEL[s.key])}
              </W>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {exploring ? (
        <Footnote icon="shield-checkmark-outline" color="#B9B6FF">
          {t('gpSimulatedNote')}
        </Footnote>
      ) : null}
    </Panel>
  );
}

/** Which method the globe uses, and that it is separate from the person's own times. */
export function ProfileLine() {
  const t = useT();
  const { profile, label } = useGlobalProfile();
  const mine = useStore((s) => s.prayer.method);
  const text = label === 'reference' ? t('gpProfileReference') : label === 'mine' ? t('gpProfileMine') : fill(t('gpProfileChosen'), { method: METHOD_INFO[profile.method].name });
  return (
    <View style={{ gap: 6, flexShrink: 1 }}>
      <Badge label={text} color={wave.secondary} icon="compass-outline" />
      {label === 'mine' && mine === 'MoonsightingCommittee' ? <Footnote>{t('gpProfileSeasonal')}</Footnote> : null}
    </View>
  );
}

const PHASE_LABEL = { day: 'gpNightDay', first: 'gpNightFirst', second: 'gpNightSecond', last: 'gpNightLast' } as const satisfies Record<string, StringKey>;
const FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

/** A thin bar from one prayer to the next, coloured from the first to the second, with a glowing tip. */
function Between({ from, to, progress }: { from: string; to: string; progress: number }) {
  const { rtl } = useWaveDirection();
  const p = Math.max(0.02, Math.min(1, progress));
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 6, borderRadius: 3, backgroundColor: '#FFFFFF12' }}>
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          [rtl ? 'right' : 'left']: 0,
          width: `${p * 100}%`,
          borderRadius: 3,
          backgroundImage: `linear-gradient(${rtl ? 270 : 90}deg, ${from} 0%, ${to} 100%)`,
          boxShadow: `0px 0px 10px ${to}66`,
        }}
      />
    </View>
  );
}

/**
 * The person's own prayer now, from the real clock only: the current time, the next prayer and its
 * countdown, the Hijri date, the last third of the night, the method and whether alerts are on.
 */
export function LocalPrayerCard({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const arabic = useArabic();
  const { row } = useWaveDirection();
  const now = useNow(1000);
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const adhan = useStore((s) => s.adhan);
  const language = useStore((s) => s.language);
  const convert = useHijri();
  const window = usePrayerWindow(now);
  const hijriDay = useHijriToday(now);
  const day = place ? placeDay(place, now) : '';
  const today = usePrayerDay(day);
  const minute = Math.floor(now.getTime() / 60_000);
  const night = useMemo(
    () => (place ? nightAt(place, new Date(minute * 60_000), prayer, (d) => placeDay(place, d)) : null),
    [place, prayer, minute],
  );
  if (!place || !window) return null;
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  const clock = (d: Date) => formatTime(d, locale, place.tz);
  const adjusted = adjustedNames(today);
  const next = window.next;
  const current = window.current;
  const nextTone = PRAYER_TONE[next.name];
  const progress = current ? (now.getTime() - current.time.getTime()) / Math.max(1, next.time.getTime() - current.time.getTime()) : 0;
  const alertsOn = anyPrayerAlert(adhan);
  const countdown = countdownText(now, next.time);
  return (
    <Panel glow={LAYER_COLOR[next.name]} gap={compact ? 12 : 16}>
      <View accessibilityRole="summary" style={{ gap: compact ? 12 : 16 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flexShrink: 1 }}>
            <Eyebrow icon="location-outline" color={wave.secondary}>{`${t('gpLocalCard')} · ${place.name}`}</Eyebrow>
          </View>
          <Badge label={hijriLabel(convert, hijriDay, language === 'ar' ? 'ar' : 'en')} color={wave.goldLight} icon="moon-outline" />
        </Row>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <W as="meta" color={wave.muted}>
              {t('nextPrayer')}
            </W>
            <W as={compact ? 'section' : 'title'} color={nextTone} accessibilityLabel={`${t('nextPrayer')}: ${t(prayerLabel(next.name, next.day))} ${clock(next.time)}`}>
              {t(prayerLabel(next.name, next.day))}
            </W>
            <Row gap={6}>
              <Glyph name="time-outline" size={14} color={wave.secondary} />
              <W as="support" color={wave.secondary} style={{ fontVariant: ['tabular-nums'] }}>
                {digits(clock(next.time), arabic)}
              </W>
            </Row>
          </View>
          <View style={{ alignItems: arabic ? 'flex-start' : 'flex-end', gap: 2 }}>
            <W as="counter" color={wave.goldLight} style={{ fontSize: compact ? 30 : 38, lineHeight: compact ? 36 : 44, letterSpacing: -0.8 }} accessibilityLabel={countdown}>
              {digits(countdown, arabic)}
            </W>
            {current ? (
              <W as="meta" color={wave.muted}>
                {fill(t('gpCurrentSince'), { name: t(prayerLabel(current.name, current.day)), time: digits(clock(current.time), arabic) })}
              </W>
            ) : null}
          </View>
        </Row>
        {current ? <Between from={LAYER_COLOR[current.name]} to={LAYER_COLOR[next.name]} progress={progress} /> : null}
        {!compact && today ? (
          <View style={{ flexDirection: row, gap: 6 }} accessibilityRole="list">
            {FIVE.map((name) => {
              const at = today[name];
              const on = current?.name === name && current.day === today.day;
              const passed = at.getTime() <= now.getTime() && !on;
              const label = t(prayerLabel(name, today.day));
              return (
                <View
                  key={name}
                  accessible
                  accessibilityLabel={`${label} ${clock(at)}`}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    gap: 4,
                    paddingVertical: 10,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: on ? `${LAYER_COLOR[name]}88` : '#FFFFFF0F',
                    backgroundColor: on ? undefined : '#FFFFFF05',
                    backgroundImage: on ? `linear-gradient(180deg, ${LAYER_COLOR[name]}30 0%, ${LAYER_COLOR[name]}08 100%)` : undefined,
                    opacity: passed ? 0.5 : 1,
                  }}
                >
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: LAYER_COLOR[name], boxShadow: on ? `0px 0px 8px ${LAYER_COLOR[name]}` : undefined }} />
                  <W as="meta" center numberOfLines={1} adjustsFontSizeToFit color={on ? PRAYER_TONE[name] : wave.secondary} style={{ fontFamily: fonts.bold, fontSize: 11.5 }}>
                    {label}
                  </W>
                  <W as="meta" center numberOfLines={1} adjustsFontSizeToFit color={on ? wave.text : wave.secondary} style={{ fontVariant: ['tabular-nums'], fontSize: 12.5 }}>
                    {digits(clock(at), arabic)}
                  </W>
                </View>
              );
            })}
          </View>
        ) : null}
        {night ? (
          <Row gap={10} style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: `${LAYER_COLOR.lastThird}14`, borderWidth: 1, borderColor: `${LAYER_COLOR.lastThird}2E` }}>
            <Glyph name={night.phase === 'last' ? 'moon' : 'moon-outline'} size={16} color={PRAYER_TONE.lastThird} />
            <W as="meta" color={night.phase === 'last' ? PRAYER_TONE.lastThird : wave.secondary} style={{ flex: 1, fontFamily: fonts.semibold }}>
              {night.phase === 'last'
                ? t('gpLastThirdNow')
                : night.phase === 'day'
                  ? fill(t('gpLastThirdAt'), { time: digits(clock(night.night.lastThirdStart), arabic) })
                  : `${t(PHASE_LABEL[night.phase])} · ${fill(t('gpNightFrom'), { time: digits(clock(night.night.lastThirdStart), arabic) })}`}
            </W>
          </Row>
        ) : null}
        {compact ? null : (
          <>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              <Badge label={`${METHOD_INFO[prayer.method].name} · ${t(prayer.madhab === 'hanafi' ? 'prayerAsrHanafi' : 'prayerAsrStandard')}`} color={wave.secondary} icon="compass-outline" />
              <PillButton
                label={t(alertsOn ? 'gpAlertsOn' : 'gpAlertsOff')}
                icon={alertsOn ? 'notifications' : 'notifications-off-outline'}
                color={alertsOn ? wave.emerald : wave.secondary}
                onPress={() => router.push('/life/alerts')}
              />
            </Row>
            {today?.polar ? (
              <Footnote icon="snow-outline">{t('gpBasisPolar')}</Footnote>
            ) : adjusted.length ? (
              <Footnote icon="snow-outline">{fill(t('gpBasisNotice'), { names: adjusted.map((n) => t(n)).join(', ') })}</Footnote>
            ) : null}
          </>
        )}
      </View>
    </Panel>
  );
}

const offsetText = (tz: string, utc: number) => {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(utc).find((p) => p.type === 'timeZoneName');
    return part?.value ?? tz;
  } catch {
    return tz;
  }
};

/** A place's times and where it stands now. `utc` may be explored time: nothing here schedules anything. */
export function PlaceDetails({ report, utc }: { report: PlaceReport; utc: number }) {
  const t = useT();
  const arabic = useArabic();
  const language = useStore((s) => s.language);
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  const clock = (d: Date) => formatTime(d, locale, report.zone.tz);
  const { times, current, next, night, zone } = report;
  const notes: string[] = [];
  if (zone.source === 'city' && zone.city && (zone.km ?? 0) > 25) notes.push(fill(t('gpZoneCity'), { city: zone.city.name, km: Math.round(zone.km!) }));
  if (zone.source === 'solar') notes.push(fill(t('gpZoneSolar'), { offset: offsetText(zone.tz, utc) }));
  if (report.note === 'polar-day') notes.push(t('gpNotePolarDay'));
  else if (report.note === 'polar-night') notes.push(t('gpNotePolarNight'));
  else if (report.note === 'nearest-day') notes.push(t('gpNoteNearest'));
  else if (report.note === 'high-latitude') notes.push(fill(t('gpNoteHighLat'), { names: adjustedNames(times).map((n) => t(n)).join(', ') }));
  else if (report.note === 'unavailable') notes.push(t('gpNoteUnavailable'));
  const rows: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  return (
    <View style={{ gap: 12 }}>
      {times ? (
        <View accessibilityRole="list" style={{ gap: 4 }}>
          {rows.map((name) => {
            const on = current?.name === name && current.day === report.day;
            const label = t(prayerLabel(name, report.day));
            const sun = name === 'sunrise';
            const color = LAYER_COLOR[name];
            return (
              <View
                key={name}
                accessible
                accessibilityLabel={`${label} ${clock(times[name])}${on ? `, ${t('gpNowBadge')}` : ''}`}
                style={{
                  minHeight: 48,
                  justifyContent: 'center',
                  paddingHorizontal: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: on ? `${color}77` : 'transparent',
                  backgroundImage: on ? `linear-gradient(${arabic ? 270 : 90}deg, ${color}2E 0%, ${color}06 100%)` : undefined,
                }}
              >
                <Row style={{ justifyContent: 'space-between' }}>
                  <Row gap={12} style={{ flexShrink: 1 }}>
                    {sun ? (
                      <Glyph name="sunny-outline" size={14} color={wave.muted} style={{ width: 14, textAlign: 'center' }} />
                    ) : (
                      <View style={{ width: 10, height: 10, marginHorizontal: 2, borderRadius: 5, backgroundColor: color, boxShadow: on ? `0px 0px 10px ${color}` : undefined }} />
                    )}
                    <W as={sun ? 'support' : 'card'} color={on ? PRAYER_TONE[name] : sun ? wave.secondary : wave.text} style={{ flexShrink: 1 }}>
                      {label}
                    </W>
                    {on ? <Badge label={t('gpNowBadge')} color={PRAYER_TONE[name]} dot /> : null}
                  </Row>
                  <W as={sun ? 'support' : 'card'} color={on ? wave.text : sun ? wave.secondary : wave.text} style={{ fontVariant: ['tabular-nums'] }}>
                    {digits(clock(times[name]), arabic)}
                  </W>
                </Row>
              </View>
            );
          })}
        </View>
      ) : null}
      {next || night ? (
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {next ? (
            <Badge
              label={`${t('nextPrayer')}: ${t(prayerLabel(next.name, next.day))} · ${digits(countdownText(new Date(utc), next.time), arabic)}`}
              color={PRAYER_TONE[next.name]}
              icon="hourglass-outline"
            />
          ) : null}
          {night ? (
            <Badge
              label={night.phase === 'last' ? t('gpLastThirdNow') : `${t(PHASE_LABEL[night.phase])} · ${fill(t('gpNightFrom'), { time: digits(clock(night.night.lastThirdStart), arabic) })}`}
              color={PRAYER_TONE.lastThird}
              icon="moon-outline"
            />
          ) : null}
        </Row>
      ) : null}
      {notes.map((n) => (
        <Footnote key={n}>{n}</Footnote>
      ))}
    </View>
  );
}

/** Salah names in order, for screens that list counts per prayer. */
export const SALAH_ORDER = SALAH;
