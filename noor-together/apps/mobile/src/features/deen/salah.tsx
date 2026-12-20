/** Salah companion: prayer times, private prayer journal, settings and Qibla. */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Svg, { Circle, G, Line, Polygon } from 'react-native-svg';
import { Button, Chip, Dialog, ErrorState, Icon, Loading, Row, Segmented, Select, Stack, Text, TextField, Toggle, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, DeenStat, todayIso, useDeenColors } from './shared';

const PRAYERS = [
  { key: 'fajr', label: 'Fajr' }, { key: 'sunrise', label: 'Sunrise' }, { key: 'dhuhr', label: 'Dhuhr' },
  { key: 'asr', label: 'Asr' }, { key: 'maghrib', label: 'Maghrib' }, { key: 'isha', label: 'Isha' },
] as const;
const SALAH = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
type SalahKey = (typeof SALAH)[number];
type PrayerState = 'prayed' | 'qada' | 'missed';
const STATE_LABEL: Record<PrayerState, string> = { prayed: 'Recorded', qada: 'Make-up noted', missed: 'Not recorded as prayed' };
const STATE_SHORT: Record<PrayerState, string> = { prayed: 'Prayed', qada: 'Qada', missed: 'Missed' };

function useNextCountdown(targetIso: string | undefined, initial: number) {
  const [seconds, setSeconds] = useState(initial);
  useEffect(() => {
    if (!targetIso) { setSeconds(initial); return; }
    const target = Date.parse(targetIso);
    const update = () => setSeconds(Math.max(0, Math.floor((target - Date.now()) / 1000)));
    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, [targetIso, initial]);
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

export function SalahScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const prefs = useQuery({ queryKey: ['deen', 'prayer', 'settings'], queryFn: api.deen.prayer.settings });
  const hasLocation = prefs.data?.preferences.locationMode !== 'none';
  const times = useQuery({ queryKey: ['deen', 'prayer', 'times'], queryFn: () => api.deen.prayer.times(), enabled: Boolean(prefs.data) && hasLocation });
  const reminders = useQuery({ queryKey: ['deen', 'prayer', 'reminders'], queryFn: api.deen.prayer.reminders, enabled: prefs.isSuccess });
  const [remindPrayer, setRemindPrayer] = useState<SalahKey>('maghrib');
  const [minutes, setMinutes] = useState('15');
  const countdown = useNextCountdown(times.data?.nextPrayer?.at, times.data?.nextPrayer?.countdownSeconds ?? 0);
  const sendReminder = useAction(async (kind: 'approaching' | 'reflection_invite') => api.deen.prayer.sendReminder({ prayer: remindPrayer, kind }), { onDone: (res) => toast({ message: res.message, tone: res.sent ? 'success' : 'info' }) });
  const setShared = useAction(async ({ prayer, enabled }: { prayer: SalahKey; enabled: boolean }) => api.deen.prayer.setReminder({ prayer, minutesBefore: Math.max(0, Math.min(120, Number(minutes) || 15)), enabled }), { invalidate: [['deen', 'prayer', 'reminders']] });
  if (prefs.isLoading) return <Loading layout="cards" />;
  if (prefs.isError || !prefs.data) return <ErrorState message={errorText(prefs.error)} onRetry={() => void prefs.refetch()} />;
  const reminderMap = new Map((reminders.data?.items ?? []).map((r) => [r.prayer, r]));
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="salah" eyebrow="PRAYER COMPANION" title="Salah, without pressure" body="Calculated times, Qibla and a private journal. Nothing here judges your worship." />
      {!hasLocation ? (
        <DeenCard onPress={() => router.push('/deen/prayer-settings')} label="Open Salah settings">
          <Stack gap={space.xs}>
            <Text variant="cardTitle">Set your location</Text>
            <Text variant="small" muted>Choose a city, enter coordinates or share your device location to calculate prayer times and Qibla. Your exact location stays private.</Text>
            <Button size="sm" label="Open Salah settings" icon="settings-outline" onPress={() => router.push('/deen/prayer-settings')} />
          </Stack>
        </DeenCard>
      ) : times.isLoading ? <Loading layout="cards" /> : times.isError ? <ErrorState message={errorText(times.error)} onRetry={() => void times.refetch()} /> : times.data ? (
        <DeenCard>
          <Stack gap={space.sm}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="label" color={c.emerald}>TODAY'S TIMES · {prefs.data.preferences.locationLabel ?? 'Saved location'}</Text>
                <Text variant="headline">{times.data.hijri.formatted}</Text>
              </Stack>
              <DeenPill label={times.data.method.replace(/([A-Z])/g, ' $1').trim()} tone="gold" />
            </Row>
            {times.data.nextPrayer ? (
              <View style={[styles.nextPrayer, { backgroundColor: c.midnight }]}>
                <Icon name="moon-outline" size={20} color={c.gold} />
                <Stack gap={1} style={{ flex: 1 }}>
                  <Text variant="label" color={c.gold}>NEXT PRAYER</Text>
                  <Text variant="cardTitle" color="#FAF7EF">{PRAYERS.find((p) => p.key === times.data!.nextPrayer!.name)?.label ?? times.data.nextPrayer.name} at {times.data.nextPrayer.formatted}</Text>
                </Stack>
                <Text variant="label" color="#FAF7EF">{countdown}</Text>
              </View>
            ) : null}
            {PRAYERS.map((p) => (
              <Row key={p.key} style={{ justifyContent: 'space-between' }}>
                <Text weight={p.key === times.data.nextPrayer?.name ? 'bold' : 'medium'} color={p.key === 'sunrise' ? c.muted : c.text}>{p.label}{p.key === 'sunrise' ? ' (information only)' : ''}</Text>
                <Text weight={p.key === times.data.nextPrayer?.name ? 'bold' : 'regular'} color={p.key === times.data.nextPrayer?.name ? c.emerald : c.text}>{times.data.formatted[p.key]}</Text>
              </Row>
            ))}
            <DeenNotice>{times.data.notice}</DeenNotice>
            <Text variant="caption" muted>Madhab for Asr: {times.data.madhab === 'hanafi' ? 'Hanafi (two shadow lengths)' : 'Shafi’i / Maliki / Hanbali (one shadow length)'} — your personal choice.</Text>
          </Stack>
        </DeenCard>
      ) : null}
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon="settings-outline" label="Salah settings" onPress={() => router.push('/deen/prayer-settings')} />
        <Button size="sm" variant="secondary" icon="compass-outline" label="Qibla" onPress={() => router.push('/deen/qibla')} />
        <Button size="sm" variant="secondary" icon="journal-outline" label="Prayer journal" onPress={() => router.push('/deen/prayer-journal')} />
      </Row>
      <DeenSection title="Shared prayer reminders" subtitle="Voluntary and mutually configurable. Never triggered by prayer records.">
        {!reminders.data?.paired ? <DeenNotice icon="people-outline">Pair with your spouse to configure shared reminders.</DeenNotice> : null}
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><Select label="Prayer" value={remindPrayer} onChange={(v) => setRemindPrayer(v)} options={SALAH.map((p) => ({ value: p, label: p[0]!.toUpperCase() + p.slice(1) }))} /></View>
          <View style={{ width: 110 }}><TextField label="Minutes before" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" /></View>
        </Row>
        {(reminders.data?.items ?? []).map((r) => (
          <Row key={r.prayer} style={[styles.reminderRow, { borderColor: c.border, backgroundColor: c.card }]}>
            <Stack gap={1} style={{ flex: 1 }}>
              <Text weight="semibold">{r.prayer[0]!.toUpperCase() + r.prayer.slice(1)} reminder</Text>
              <Text variant="caption" muted>{r.minutesBefore} minutes before · {r.enabled ? 'On' : 'Muted'}</Text>
            </Stack>
            <Toggle label={`${r.prayer} reminder`} value={r.enabled} onChange={(on) => setShared.mutate({ prayer: r.prayer as SalahKey, enabled: on })} />
          </Row>
        ))}
        {!reminderMap.has(remindPrayer) && reminders.data?.paired ? (
          <Button size="sm" variant="secondary" icon="alarm-outline" label={`Enable ${remindPrayer} reminder`} onPress={() => setShared.mutate({ prayer: remindPrayer, enabled: true })} />
        ) : null}
        {reminders.data?.paired ? (
          <Row wrap gap={space.xs}>
            <Button size="sm" label="Send gentle approaching reminder" icon="notifications-outline" loading={sendReminder.isPending} onPress={() => sendReminder.mutate('approaching')} />
            <Button size="sm" variant="secondary" label="Invite a quiet reflection" icon="heart-outline" onPress={() => sendReminder.mutate('reflection_invite')} />
          </Row>
        ) : null}
        <DeenNotice>Reminders are gentle and optional. A spouse is never told whether you recorded a prayer, and no reminder is ever sent because a prayer was missed.</DeenNotice>
      </DeenSection>
      <DeenNotice tone="gold">If you follow a local mosque timetable that differs from calculated times, adjust each prayer in Salah settings or follow your mosque. Calculated times are an aid, not a ruling.</DeenNotice>
    </Stack>
  );
}

export function PrayerSettingsScreen() {
  const toast = useToast();
  const prefs = useQuery({ queryKey: ['deen', 'prayer', 'settings'], queryFn: api.deen.prayer.settings });
  const [locationMode, setLocationMode] = useState<'none' | 'manual' | 'device'>('manual');
  const [label, setLabel] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [timeZone, setTimeZone] = useState('');
  const [method, setMethod] = useState('MuslimWorldLeague');
  const [madhab, setMadhab] = useState<'shafi' | 'hanafi'>('shafi');
  const [highLatitude, setHighLatitude] = useState<'auto' | 'middle' | 'seventh' | 'angle'>('auto');
  const [hijriMethod, setHijriMethod] = useState<'arithmetic' | 'umm_al_qura'>('arithmetic');
  const [hijriOffset, setHijriOffset] = useState('0');
  const [imsak, setImsak] = useState('10');
  const [adjust, setAdjust] = useState<Record<string, string>>({});
  const loaded = useState(false)[0];
  void loaded;
  const [inited, setInited] = useState(false);
  useEffect(() => {
    if (!prefs.data || inited) return;
    const p = prefs.data.preferences;
    setInited(true);
    setLocationMode(p.locationMode === 'none' ? 'manual' : p.locationMode);
    setLabel(p.locationLabel ?? ''); setLat(p.latitude !== null ? String(p.latitude) : ''); setLng(p.longitude !== null ? String(p.longitude) : '');
    setTimeZone(p.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    setMethod(p.prayerMethod); setMadhab(p.madhab); setHighLatitude(p.highLatitude); setHijriMethod(p.hijriMethod);
    setHijriOffset(String(p.hijriOffsetDays)); setImsak(String(p.imsakMinutes));
    setAdjust(Object.fromEntries(Object.entries(p.adjustments).map(([k, v]) => [k, String(v)])));
  }, [prefs.data, inited]);
  const update = useAction(async () => api.deen.prayer.updateSettings({
    locationMode, latitude: locationMode === 'none' ? null : Number(lat), longitude: locationMode === 'none' ? null : Number(lng), locationLabel: label.trim() || null,
    timeZone: timeZone.trim(), method: method as never, madhab, highLatitude, hijriMethod, hijriOffsetDays: Math.max(-3, Math.min(3, Math.round(Number(hijriOffset) || 0))),
    imsakMinutes: Math.max(0, Math.min(60, Math.round(Number(imsak) || 0))),
    adjustments: Object.fromEntries(Object.entries(adjust).map(([k, v]) => [k, Math.max(-60, Math.min(60, Math.round(Number(v) || 0)))])),
  }), { invalidate: [['deen', 'prayer', 'settings'], ['deen', 'prayer', 'times'], ['deen', 'dashboard'], ['deen', 'prayer', 'qibla']], onDone: () => toast({ message: 'Salah settings saved privately.', tone: 'success' }) });
  if (prefs.isLoading) return <Loading layout="cards" />;
  if (prefs.isError || !prefs.data) return <ErrorState message={errorText(prefs.error)} onRetry={() => void prefs.refetch()} />;
  const useDevice = () => {
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      // Web fallback only; native device permission requires expo-location (not installed in this build).
    }
    toast({ message: 'Device location isn’t available in this build. Enter a city or coordinates manually, or choose Makkah to start.', tone: 'info' });
  };
  return (
    <Stack gap={space.md}>
      <DeenHero variant="salah" eyebrow="PRIVATE LOCATION" title="Salah settings" body="Your location and calculation choices are personal and never shown to your spouse." />
      <DeenSection title="Location">
        <Segmented value={locationMode === 'none' ? 'manual' : locationMode} onChange={(v) => (v === 'device' ? useDevice() : setLocationMode(v))} label="Location source" options={[{ value: 'manual', label: 'Manual', icon: 'create-outline' }, { value: 'device', label: 'Device', icon: 'location-outline' }]} />
        <TextField label="Location label" value={label} onChangeText={setLabel} placeholder="Home, London, Makkah…" maxLength={120} />
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TextField label="Latitude" value={lat} onChangeText={setLat} keyboardType="numbers-and-punctuation" placeholder="21.4225" /></View>
          <View style={{ flex: 1 }}><TextField label="Longitude" value={lng} onChangeText={setLng} keyboardType="numbers-and-punctuation" placeholder="39.8262" /></View>
        </Row>
        <Row wrap gap={space.xs}>
          <Chip label="Use Makkah" onPress={() => { setLabel('Makkah'); setLat('21.4225'); setLng('39.8262'); setTimeZone('Asia/Riyadh'); setMethod('UmmAlQura'); setMadhab('shafi'); }} />
          <Chip label="Use London" onPress={() => { setLabel('London'); setLat('51.5074'); setLng('-0.1278'); setTimeZone('Europe/London'); setMethod('MoonsightingCommittee'); setMadhab('shafi'); }} />
          <Chip label="Use New York" onPress={() => { setLabel('New York'); setLat('40.7128'); setLng('-74.006'); setTimeZone('America/New_York'); setMethod('NorthAmerica'); setMadhab('shafi'); }} />
          <Chip label="Use Karachi" onPress={() => { setLabel('Karachi'); setLat('24.8607'); setLng('67.0011'); setTimeZone('Asia/Karachi'); setMethod('Karachi'); setMadhab('hanafi'); }} />
        </Row>
        <TextField label="IANA time zone" value={timeZone} onChangeText={setTimeZone} placeholder="Europe/London" autoCapitalize="none" />
        <Text variant="caption" muted>Suggested starting choices only. You are always free to change the method and madhab; nothing is inferred from nationality.</Text>
      </DeenSection>
      <DeenSection title="Calculation method">
        <Select label="Prayer calculation method" value={method} onChange={(v) => setMethod(v)} options={prefs.data.methods.items.map((m) => ({ value: m.id, label: m.name, description: m.detail }))} />
        <Select label="Asr (madhab)" value={madhab} onChange={(v) => setMadhab(v)} options={[{ value: 'shafi', label: 'Shafi’i, Maliki, Hanbali (one shadow length)' }, { value: 'hanafi', label: 'Hanafi (two shadow lengths)' }]} />
        <Select label="High-latitude rule" value={highLatitude} onChange={(v) => setHighLatitude(v as 'auto' | 'middle' | 'seventh' | 'angle')} options={prefs.data.highLatitudeGuide.map((h) => ({ value: h.id, label: h.title, description: h.detail }))} />
      </DeenSection>
      <DeenSection title="Manual time adjustments" subtitle="Up to ±60 minutes per prayer to follow your local mosque.">
        <Row wrap gap={space.sm}>
          {PRAYERS.map((p) => (
            <View key={p.key} style={{ width: '47%' }}><TextField label={`${p.label} (± min)`} value={adjust[p.key] ?? '0'} onChangeText={(v) => setAdjust((a) => ({ ...a, [p.key]: v }))} keyboardType="numbers-and-punctuation" /></View>
          ))}
        </Row>
      </DeenSection>
      <DeenSection title="Hijri calendar & Ramadan">
        <Select label="Hijri calculation" value={hijriMethod} onChange={(v) => setHijriMethod(v)} options={[{ value: 'arithmetic', label: 'Tabular (arithmetic)' }, { value: 'umm_al_qura', label: 'Umm al-Qura (when available)' }]} />
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TextField label="Hijri date offset (−3 to +3 days)" value={hijriOffset} onChangeText={setHijriOffset} keyboardType="numbers-and-punctuation" /></View>
          <View style={{ flex: 1 }}><TextField label="Imsak precaution (minutes before Fajr)" value={imsak} onChangeText={setImsak} keyboardType="number-pad" /></View>
        </Row>
        <DeenNotice>Local moon sighting may differ from calculated dates. Adjust the offset to match your local calendar.</DeenNotice>
      </DeenSection>
      <Button label="Save Salah settings" icon="save-outline" loading={update.isPending} onPress={() => update.mutate(undefined as never)} />
    </Stack>
  );
}

export function QiblaScreen() {
  const c = useDeenColors();
  const qibla = useQuery({ queryKey: ['deen', 'prayer', 'qibla'], queryFn: () => api.deen.prayer.qibla() });
  if (qibla.isLoading) return <Loading layout="cards" />;
  if (qibla.isError || !qibla.data) return <ErrorState message={errorText(qibla.error)} onRetry={() => void qibla.refetch()} />;
  const q = qibla.data;
  const angle = q.bearing ?? 0;
  return (
    <Stack gap={space.md}>
      <DeenHero variant="salah" eyebrow="DIRECTION TO THE KAABA" title="Qibla" body="A calculated bearing with honest limits about phone compass sensors." />
      {!q.available ? (
        <DeenCard onPress={() => router.push('/deen/prayer-settings')} label="Open Salah settings">
          <Stack gap={space.xs}>
            <Text variant="cardTitle">{q.guidance}</Text>
            <Text variant="small" muted>{q.notice}</Text>
            <Button size="sm" label="Open Salah settings" icon="settings-outline" onPress={() => router.push('/deen/prayer-settings')} />
          </Stack>
        </DeenCard>
      ) : (
        <>
          <DeenCard>
            <Stack gap={space.sm} style={{ alignItems: 'center' }}>
              <Text variant="label" color={c.emerald}>{q.locationLabel ?? 'Saved location'}</Text>
              <View style={styles.compass}>
                <Svg width={260} height={260} viewBox="0 0 260 260">
                  <Circle cx={130} cy={130} r={122} fill={c.midnight} stroke={c.gold} strokeWidth={2} />
                  <Circle cx={130} cy={130} r={102} fill="none" stroke={c.sage} strokeWidth={1} opacity={0.5} />
                  <Circle cx={130} cy={130} r={78} fill="none" stroke={c.gold} strokeWidth={0.8} opacity={0.4} />
                  {Array.from({ length: 36 }, (_, i) => {
                    const a = (i * 10 * Math.PI) / 180;
                    const r1 = i % 9 === 0 ? 100 : i % 3 === 0 ? 108 : 113;
                    return <Line key={i} x1={130 + Math.sin(a) * r1} y1={130 - Math.cos(a) * r1} x2={130 + Math.sin(a) * 120} y2={130 - Math.cos(a) * 120} stroke={c.gold} strokeWidth={i % 9 === 0 ? 1.8 : 0.8} opacity={0.7} />;
                  })}
                  <G rotation={angle} origin="130, 130">
                    <Polygon points="130,42 141,130 130,146 119,130" fill={c.gold} />
                    <Polygon points="130,146 137,130 130,218 123,130" fill={c.sage} opacity={0.75} />
                    <Circle cx={130} cy={42} r={6} fill="#FFF3D2" />
                  </G>
                  <Circle cx={130} cy={130} r={9} fill={c.midnight} stroke={c.gold} strokeWidth={2} />
                </Svg>
              </View>
              <Text variant="numeric" color={c.emerald}>{q.bearing?.toFixed(0)}°</Text>
              <Text variant="small" muted center>from true north · {q.distanceKm?.toLocaleString()} km to the Kaaba</Text>
              <DeenNotice>{q.guidance}</DeenNotice>
            </Stack>
          </DeenCard>
          <DeenSection title="Compass calibration">
            {q.calibration.map((step, i) => (
              <Row key={i} gap={space.sm} align="flex-start">
                <View style={[styles.stepDot, { backgroundColor: c.soft }]}><Text variant="caption" weight="bold" color={c.emerald}>{i + 1}</Text></View>
                <Text variant="small" color={c.text} style={{ flex: 1 }}>{step}</Text>
              </Row>
            ))}
          </DeenSection>
          <DeenNotice tone="gold" icon="warning-outline">{q.limitations}</DeenNotice>
          <DeenNotice>This build shows the calculated bearing on a static dial. Live device compass rotation needs the expo-sensors magnetometer integration; use the numeric bearing with a physical compass until then. Your exact location is never shared with your spouse.</DeenNotice>
        </>
      )}
    </Stack>
  );
}

export function PrayerJournalScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const prefs = useQuery({ queryKey: ['deen', 'preferences'], queryFn: api.deen.preferences });
  const records = useQuery({ queryKey: ['deen', 'prayer', 'records'], queryFn: () => api.deen.prayer.records() });
  const summary = useQuery({ queryKey: ['deen', 'prayer', 'summary'], queryFn: () => api.deen.prayer.summary() });
  const today = todayIso(prefs.data?.preferences.timeZone);
  const [notePrayer, setNotePrayer] = useState<SalahKey>('fajr');
  const [note, setNote] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const save = useAction(async ({ prayer, state, noteText }: { prayer: SalahKey; state: PrayerState; noteText?: string | null }) => api.deen.prayer.saveRecord({ day: today, prayer, state, note: noteText ?? null }), {
    invalidate: [['deen', 'prayer', 'records'], ['deen', 'prayer', 'summary']], onDone: () => toast({ message: 'Saved privately on this device account.', tone: 'success' }),
  });
  const updatePrefs = useAction(async (trackingEnabled: boolean) => api.deen.updatePreferences({ trackingEnabled }), { invalidate: [['deen', 'preferences']] });
  const remove = useAction(async (id: string) => api.deen.prayer.deleteRecord(id), { invalidate: [['deen', 'prayer', 'records'], ['deen', 'prayer', 'summary']] });
  const clear = useAction(async () => api.deen.prayer.clearRecords(), { invalidate: [['deen', 'prayer', 'records'], ['deen', 'prayer', 'summary']], onDone: () => { setConfirmClear(false); toast({ message: 'Your private prayer tracking history was cleared.', tone: 'success' }); } });
  const todayMap = new Map((records.data?.items ?? []).filter((r) => r.day === today).map((r) => [r.prayer, r]));
  return (
    <Stack gap={space.md}>
      <DeenHero variant="salah" eyebrow="PRIVATE BY DEFAULT" title="Prayer journal" body="Record only what you want to remember. No reasons are required, and your spouse is never shown this." />
      <DeenNotice icon="lock-closed-outline">These records are private to you. They are never sent to your spouse, notifications, realtime events, analytics or administrators.</DeenNotice>
      <Toggle label="Enable private prayer journal" value={Boolean(prefs.data?.preferences.trackingEnabled)} onChange={(v) => updatePrefs.mutate(v)} hint="Turning this off only hides tracking options; your history stays until you delete it." />
      <DeenSection title="Today · private check-in" subtitle="Tap the state you want to remember. Editing and correcting is always allowed.">
        <Text variant="caption" muted>Today is {today} · your time zone {prefs.data?.preferences.timeZone ?? 'UTC'}</Text>
        {SALAH.map((p) => {
          const current = todayMap.get(p);
          return (
            <View key={p} style={[styles.journalRow, { backgroundColor: c.card, borderColor: c.border }]}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text weight="semibold">{p[0]!.toUpperCase() + p.slice(1)}</Text>
                {current ? <DeenPill label={STATE_LABEL[current.state]} tone={current.state === 'prayed' ? 'emerald' : current.state === 'qada' ? 'gold' : 'soft'} /> : <Text variant="caption" muted>Not recorded</Text>}
              </Row>
              <Row wrap gap={space.xs}>
                {(['prayed', 'qada', 'missed'] as const).map((state) => (
                  <Chip key={state} label={STATE_SHORT[state]} selected={current?.state === state} onPress={() => save.mutate({ prayer: p, state, noteText: current?.note ?? null })} />
                ))}
              </Row>
            </View>
          );
        })}
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><Select label="Note for" value={notePrayer} onChange={(v) => setNotePrayer(v)} options={SALAH.map((p) => ({ value: p, label: p[0]!.toUpperCase() + p.slice(1) }))} /></View>
        </Row>
        <TextField label="Optional note" value={note} onChangeText={setNote} placeholder="Anything you want to remember — entirely optional." multiline maxLength={500} />
        <Button size="sm" variant="secondary" label="Save note with today's record" disabled={!note.trim() || !todayMap.has(notePrayer)} onPress={() => { save.mutate({ prayer: notePrayer, state: todayMap.get(notePrayer)!.state, noteText: note.trim() }); setNote(''); }} />
      </DeenSection>
      <DeenSection title="Private month summary" subtitle={summary.data?.notice}>
        {summary.data ? (
          <Row gap={space.xs} wrap>
            <DeenStat label="Recorded this month" value={String(summary.data.totalRecorded)} hint={summary.data.month} />
            <DeenStat label="Prayed entries" value={String(Object.values(summary.data.counts).reduce((n, v) => n + (v.prayed ?? 0), 0))} hint="Voluntary record only" />
            <DeenStat label="Journal" value={summary.data.trackingEnabled ? 'On' : 'Paused'} hint="No streak or score" />
          </Row>
        ) : null}
      </DeenSection>
      <DeenSection title="Recent history" subtitle="Only you can see this list.">
        {(records.data?.items ?? []).length === 0 ? <Text variant="small" muted>Nothing recorded yet. That is completely fine.</Text> : (records.data?.items ?? []).slice(0, 30).map((r) => (
          <View key={r.id} style={[styles.recordRow, { borderColor: c.border, backgroundColor: c.card }]}>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text weight="semibold">{r.day} · {r.prayer[0]!.toUpperCase() + r.prayer.slice(1)}</Text>
              <Text variant="caption" muted>{STATE_LABEL[r.state]}{r.note ? ` · ${r.note}` : ''}</Text>
            </Stack>
            <Button size="sm" variant="secondary" label="Correct" onPress={() => save.mutate({ prayer: r.prayer as SalahKey, state: r.state === 'prayed' ? 'missed' : 'prayed', noteText: r.note })} />
            <Button size="sm" variant="outline" label="Delete" onPress={() => remove.mutate(r.id)} />
          </View>
        ))}
      </DeenSection>
      <Button variant="danger" label="Delete all prayer tracking history" icon="trash-outline" onPress={() => setConfirmClear(true)} />
      <Dialog visible={confirmClear} title="Delete all prayer history?" body="This permanently removes every private prayer record you saved. It cannot be undone." confirmLabel="Delete everything" destructive loading={clear.isPending} onConfirm={() => clear.mutate(undefined as never)} onClose={() => setConfirmClear(false)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  nextPrayer: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, padding: space.md },
  reminderRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md },
  compass: { width: 260, height: 260, alignItems: 'center', justifyContent: 'center' },
  stepDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  journalRow: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm, gap: space.xs },
  recordRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm },
});
