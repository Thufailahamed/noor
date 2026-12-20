/**
 * Pieces of the global prayer views: the layer chips, the legend, the explored-time bar, the local prayer
 * card and the details of a place. Words always come with colour, so nothing depends on colour alone.
 */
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
import { digits } from '../hooks';
import { useWave } from '../store';
import { wave } from '../tokens';
import type { PrayerLayerChoice } from '../types';
import { Glyph, Row, useArabic, W, WaveIconButton, Choices } from '../ui';
import { useGlobalProfile } from './engine';
import { adjustedNames, type PlaceReport } from './place';
import { LAYER_COLOR, resolveLayer } from './scene';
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

/** The layer chooser: a row of chips, each with its colour and its name. */
export function LayerChips({ value, onChange }: { value: PrayerLayerChoice; onChange: (next: PrayerLayerChoice) => void }) {
  const t = useT();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }} accessibilityRole="radiogroup" accessibilityLabel={t('gpLayers')}>
      {LAYER_CHOICES.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={fill(t('gpLayerChipA11y'), { layer: t(o.label) })}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              minHeight: 40,
              paddingHorizontal: 14,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: on ? wave.gold : wave.borderStrong,
              backgroundColor: on ? '#D9B97822' : '#FFFFFF08',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: swatch(o.key) }} />
            <W as="meta" color={on ? wave.goldLight : wave.text} style={{ fontFamily: fonts.bold }}>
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
    <Row gap={10} style={{ alignItems: 'flex-start' }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={line ? { width: 18, height: faint ? 2 : 4, borderRadius: 2, marginTop: 8, backgroundColor: color, opacity: faint ? 0.5 : 1 } : { width: 18, height: 12, borderRadius: 4, marginTop: 4, backgroundColor: color, opacity: faint ? 0.45 : 0.85 }}
      />
      <W as="support" color={wave.secondary} style={{ flex: 1 }}>
        {children}
      </W>
    </Row>
  );
}

/** What the colours and lines mean for the layer shown. Every entry is in words. */
export function Legend({ layer }: { layer: PrayerLayerChoice }) {
  const t = useT();
  const approach = useWave((s) => s.globalPrayer.approachMinutes);
  const upcoming = useWave((s) => s.globalPrayer.upcoming);
  const r = resolveLayer(layer);
  if (r === 'none') return null;
  const app = r === 'morning' || r === 'evening' || r === 'suhoor' || r === 'iftar';
  return (
    <View style={{ gap: 8 }} accessibilityRole="summary">
      <W as="card">{t('gpLegend')}</W>
      {r === 'all' ? (
        <>
          <W as="support" color={wave.secondary}>
            {t('gpLegendAll')}
          </W>
          <Row gap={14} style={{ flexWrap: 'wrap' }}>
            {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((p) => (
              <Row key={p} gap={6}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: LAYER_COLOR[p] }} />
                <W as="meta">{t(p)}</W>
              </Row>
            ))}
          </Row>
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
      {app ? (
        <W as="meta" color={wave.muted}>
          {t('gpLegendApp')}
        </W>
      ) : null}
      <W as="meta" color={wave.muted}>
        {t('gpLegendCalculated')}
      </W>
    </View>
  );
}

const HOUR = 3_600_000;
const SPEED_LABEL: Record<Speed, StringKey> = { 60: 'gpSpeedMinute', 600: 'gpSpeedTen', 3600: 'gpSpeedHour', 14400: 'gpSpeedFour' };
const SEASON_LABEL = {
  marchEquinox: 'gpMarchEquinox',
  juneSolstice: 'gpJuneSolstice',
  septemberEquinox: 'gpSeptemberEquinox',
  decemberSolstice: 'gpDecemberSolstice',
} as const satisfies Record<string, StringKey>;

/**
 * Explored time. Live by default; any step, drag or season makes it simulated and says so plainly.
 * It drives only the globe: reminders and prayer screens never read it.
 */
export function TimeBar({ utc, exploring, playing, lock }: { utc: number; exploring: boolean; playing: boolean; lock?: (locked: boolean) => void }) {
  const t = useT();
  const arabic = useArabic();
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
  const stamp = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(utc) + ' UTC';
    } catch {
      return new Date(utc).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
    }
  }, [utc, language]);
  const dayFraction = (((utc % (24 * HOUR)) + 24 * HOUR) % (24 * HOUR)) / (24 * HOUR);
  const step = (ms: number) => time.set(utc + ms);
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={8} style={{ flexShrink: 1 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: exploring ? wave.indigo : wave.emerald }} />
          <View style={{ flexShrink: 1 }}>
            <W as="meta" color={exploring ? '#B9B6FF' : wave.emerald} accessibilityLiveRegion="polite">
              {t(exploring ? 'gpSimulated' : 'gpLive')}
            </W>
            <W as="support" style={{ fontVariant: ['tabular-nums'] }}>
              {digits(stamp, arabic)}
            </W>
          </View>
        </Row>
        {exploring ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('gpBackToLive')} onPress={() => time.live()} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
            <W as="meta" color={wave.goldLight}>
              {t('gpBackToLive')}
            </W>
          </Pressable>
        ) : null}
      </Row>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        {...pan.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('gpScrub')}
        accessibilityValue={{ text: stamp }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? HOUR : -HOUR)}
        style={{ height: 36, justifyContent: 'center' }}
      >
        <View style={{ height: 6, borderRadius: 3, backgroundImage: 'linear-gradient(90deg, #222448 0%, #FFC371 25%, #FFF3D1 50%, #FF7E57 75%, #222448 100%)', opacity: 0.7 }} />
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: Math.max(0, Math.min(width - 4, (arabic ? 1 - dayFraction : dayFraction) * width - 2)), width: 4, height: 26, borderRadius: 2, backgroundColor: wave.text }}
        />
      </View>
      <Row gap={6} style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
        <WaveIconButton icon="play-skip-back-outline" label={t('gpDayBack')} onPress={() => step(-24 * HOUR)} />
        <WaveIconButton icon="play-back-outline" label={t('gpHourBack')} onPress={() => step(-HOUR)} />
        <WaveIconButton icon={playing ? 'pause' : 'play'} label={t(playing ? 'gpPause' : 'gpPlay')} active={playing} onPress={() => time.play(!playing)} />
        <WaveIconButton icon="play-forward-outline" label={t('gpHourForward')} onPress={() => step(HOUR)} />
        <WaveIconButton icon="play-skip-forward-outline" label={t('gpDayForward')} onPress={() => step(24 * HOUR)} />
      </Row>
      {playing ? (
        <Choices label={t('gpSpeed')} value={time.speed} options={SPEEDS.map((s) => ({ key: s as Speed, label: t(SPEED_LABEL[s as Speed]) }))} onChange={(s) => time.setSpeed(s)} />
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {seasonDates().map((s) => (
          <Pressable
            key={s.key}
            accessibilityRole="button"
            accessibilityLabel={`${t('gpSeasons')}: ${t(SEASON_LABEL[s.key])}`}
            onPress={() => time.set(s.utc)}
            style={({ pressed }) => ({ minHeight: 36, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: wave.border, opacity: pressed ? 0.7 : 1 })}
          >
            <W as="meta" color={wave.secondary}>
              {t(SEASON_LABEL[s.key])}
            </W>
          </Pressable>
        ))}
      </ScrollView>
      {exploring ? (
        <W as="meta" color={wave.muted}>
          {t('gpSimulatedNote')}
        </W>
      ) : null}
    </View>
  );
}

/** Which method the globe uses, and that it is separate from the person's own times. */
export function ProfileLine() {
  const t = useT();
  const { profile, label } = useGlobalProfile();
  const mine = useStore((s) => s.prayer.method);
  const text = label === 'reference' ? t('gpProfileReference') : label === 'mine' ? t('gpProfileMine') : fill(t('gpProfileChosen'), { method: METHOD_INFO[profile.method].name });
  return (
    <View style={{ gap: 2 }}>
      <W as="meta" color={wave.secondary}>
        {text}
      </W>
      {label === 'mine' && mine === 'MoonsightingCommittee' ? (
        <W as="meta" color={wave.muted}>
          {t('gpProfileSeasonal')}
        </W>
      ) : null}
    </View>
  );
}

const PHASE_LABEL = { day: 'gpNightDay', first: 'gpNightFirst', second: 'gpNightSecond', last: 'gpNightLast' } as const satisfies Record<string, StringKey>;

/**
 * The person's own prayer now, from the real clock only: the current time, the next prayer and its
 * countdown, the Hijri date, the last third of the night, the method and whether alerts are on.
 */
export function LocalPrayerCard({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const arabic = useArabic();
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
  return (
    <View style={{ gap: 6 }} accessibilityRole="summary">
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <W as="meta" color={wave.muted}>
            {`${t('gpLocalCard')} · ${place.name} · ${hijriLabel(convert, hijriDay, language === 'ar' ? 'ar' : 'en')}`}
          </W>
          {window.current ? (
            <W as="support" color={wave.secondary}>
              {fill(t('gpCurrentSince'), { name: t(prayerLabel(window.current.name, window.current.day)), time: clock(window.current.time) })}
            </W>
          ) : null}
          <W as="card">{`${t('nextPrayer')}: ${t(prayerLabel(window.next.name, window.next.day))} ${clock(window.next.time)}`}</W>
        </View>
        <W as="card" color={wave.goldLight} style={{ fontVariant: ['tabular-nums'] }} accessibilityLabel={countdownText(now, window.next.time)}>
          {digits(countdownText(now, window.next.time), arabic)}
        </W>
      </Row>
      {night ? (
        <Row gap={8}>
          <Glyph name="moon-outline" size={14} color={LAYER_COLOR.lastThird} />
          <W as="meta" color={wave.secondary} style={{ flex: 1 }}>
            {night.phase === 'last' ? t('gpLastThirdNow') : night.phase === 'day' ? fill(t('gpLastThirdAt'), { time: clock(night.night.lastThirdStart) }) : `${t(PHASE_LABEL[night.phase])} · ${fill(t('gpNightFrom'), { time: clock(night.night.lastThirdStart) })}`}
          </W>
        </Row>
      ) : null}
      {compact ? null : (
        <>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <W as="meta" color={wave.muted}>
              {`${METHOD_INFO[prayer.method].name} · ${t(prayer.madhab === 'hanafi' ? 'prayerAsrHanafi' : 'prayerAsrStandard')}`}
            </W>
            <Pressable accessibilityRole="button" onPress={() => router.push('/life/alerts')} style={{ minHeight: 32, justifyContent: 'center' }}>
              <W as="meta" color={anyPrayerAlert(adhan) ? wave.emerald : wave.muted}>
                {t(anyPrayerAlert(adhan) ? 'gpAlertsOn' : 'gpAlertsOff')}
              </W>
            </Pressable>
          </Row>
          {today?.polar ? (
            <W as="meta" color={wave.muted}>
              {t('gpBasisPolar')}
            </W>
          ) : adjusted.length ? (
            <W as="meta" color={wave.muted}>
              {fill(t('gpBasisNotice'), { names: adjusted.map((n) => t(n)).join(', ') })}
            </W>
          ) : null}
        </>
      )}
    </View>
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
    <View style={{ gap: 10 }}>
      {times ? (
        <View accessibilityRole="list">
          {rows.map((name, i) => {
            const on = current?.name === name && current.day === report.day;
            const label = t(prayerLabel(name, report.day));
            return (
              <View
                key={name}
                accessible
                accessibilityLabel={`${label} ${clock(times[name])}`}
                style={{ paddingVertical: 7, borderBottomWidth: i < rows.length - 1 ? 1 : 0, borderBottomColor: wave.border }}
              >
                <Row style={{ justifyContent: 'space-between' }}>
                <Row gap={8}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: name === 'sunrise' ? 'transparent' : LAYER_COLOR[name] }} />
                  <W as="support" color={on ? wave.goldLight : name === 'sunrise' ? wave.secondary : wave.text} style={on ? { fontFamily: fonts.bold } : undefined}>
                    {label}
                  </W>
                </Row>
                <W as="support" color={on ? wave.goldLight : wave.text} style={{ fontVariant: ['tabular-nums'] }}>
                  {digits(clock(times[name]), arabic)}
                </W>
                </Row>
              </View>
            );
          })}
        </View>
      ) : null}
      {next ? (
        <W as="meta" color={wave.secondary}>
          {`${t('nextPrayer')}: ${t(prayerLabel(next.name, next.day))} · ${digits(countdownText(new Date(utc), next.time), arabic)}`}
        </W>
      ) : null}
      {night ? (
        <W as="meta" color={wave.secondary}>
          {night.phase === 'last' ? t('gpLastThirdNow') : `${t(PHASE_LABEL[night.phase])} · ${fill(t('gpNightFrom'), { time: clock(night.night.lastThirdStart) })}`}
        </W>
      ) : null}
      {notes.map((n) => (
        <W key={n} as="meta" color={wave.muted}>
          {n}
        </W>
      ))}
    </View>
  );
}

/** Salah names in order, for screens that list counts per prayer. */
export const SALAH_ORDER = SALAH;
