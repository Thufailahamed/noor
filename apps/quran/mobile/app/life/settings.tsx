import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import {
  clampCustom,
  DEFAULT_CUSTOM_METHOD,
  DEFAULT_PRAYER_SETTINGS,
  METHOD_INFO,
  METHODS,
  PRAYER_NAMES,
  searchCities,
  type HighLatitude,
  type Madhhab,
  type MethodId,
  type PrayerName,
  type PrayerSettings,
} from '@noor/lifestyle';
import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import type { StringKey } from '../../src/i18n';
import { Chips, Note, Stepper, Toggle, useDirection } from '../../src/kit';
import { LocateError, PRAYER_LABEL, locate, refreshLocation, setPlace, useFormatTime } from '../../src/life';
import { usePlaceName } from '../../src/life-ui';
import { useStore, useT } from '../../src/store';
import { Button, Card, T, usePalette } from '../../src/ui';

const HIGH_LAT: { key: HighLatitude; label: StringKey }[] = [
  { key: 'auto', label: 'prayerHighLatAuto' },
  { key: 'middle', label: 'prayerHighLatMiddle' },
  { key: 'seventh', label: 'prayerHighLatSeventh' },
  { key: 'angle', label: 'prayerHighLatAngle' },
];

export default withJourneyTheme(PrayerSettingsScreen);

function PrayerSettingsScreen() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const update = useStore((s) => s.update);
  const placeName = usePlaceName();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(!place);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cities = useMemo(() => searchCities(query, 40), [query]);
  const placeAuto = useStore((s) => s.placeAuto);
  const checkedAt = useStore((s) => s.placeCheckedAt);
  const format = useFormatTime();
  const [accessOff, setAccessOff] = useState(false);

  /** Turning following on asks for location access if needed and takes a fix at once. */
  const follow = async (on: boolean) => {
    setError(null);
    setAccessOff(false);
    update({ placeAuto: on });
    if (!on) return;
    setBusy(true);
    try {
      await refreshLocation({ prompt: true, force: true });
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        update({ placeAuto: false });
        setAccessOff(true);
      } else setSearching(false);
    } finally {
      setBusy(false);
    }
  };

  /** Any manual choice stops the method following the place's country. */
  const setPrayer = (patch: Partial<PrayerSettings>) =>
    update({ prayer: { ...prayer, ...patch }, prayerAuto: false });

  const findMe = async () => {
    setBusy(true);
    setError(null);
    try {
      setPlace(await locate());
      setSearching(false);
    } catch (e) {
      setError(
        t(e instanceof LocateError && e.reason === 'denied' ? 'prayerLocationDenied' : 'prayerLocationFailed'),
      );
    } finally {
      setBusy(false);
    }
  };

  const adjusted = PRAYER_NAMES.some((n) => prayer.adjustments[n] !== 0);

  return (
    <JourneyPage
      illustration="location"
      eyebrow={t('prayerTimes')}
      title={t('prayerSettings')}
      fallback="/life/prayer"
    >
      <JourneyCard
        title={t('prayerLocation')}
        action={place && !searching ? t('prayerChange') : undefined}
        onAction={() => setSearching(true)}
      >
        {place ? (
          <View
            style={{
              flexDirection: row,
              alignItems: 'center',
              gap: spacing.sm,
            }}
          >
            <Ionicons name={place.source === 'gps' ? 'navigate' : 'location'} size={18} color={p.accent} />
            <T variant="label" style={{ flex: 1, textAlign: align }}>
              {placeName}
            </T>
            <T variant="caption" secondary>
              {place.latitude.toFixed(2)}, {place.longitude.toFixed(2)}
            </T>
          </View>
        ) : null}
        <Toggle
          icon="navigate-outline"
          label={t('placeFollow')}
          body={
            placeAuto && checkedAt && place?.source === 'gps'
              ? `${t('placeFollowBody')} ${t('placeChecked')} ${format(new Date(checkedAt))}.`
              : t('placeFollowBody')
          }
          value={placeAuto}
          disabled={busy}
          onChange={(on) => void follow(on)}
        />
        {placeAuto && place?.source === 'gps' ? (
          <Button
            icon="refresh"
            label={busy ? t('prayerLocating') : t('placeUpdateNow')}
            onPress={() => {
              if (busy) return;
              setBusy(true);
              void refreshLocation({ force: true }).finally(() => setBusy(false));
            }}
          />
        ) : null}
        {accessOff ? (
          <View style={{ gap: spacing.sm }}>
            <T variant="caption" color={p.accent} style={{ textAlign: align }}>
              {t('placeAccessOff')}
            </T>
            <Button label={t('placeOpenSettings')} onPress={() => void Linking.openSettings()} />
          </View>
        ) : null}
        {searching ? (
          <>
            <Button
              tone="gold"
              icon="navigate-outline"
              label={busy ? t('prayerLocating') : t('prayerUseLocation')}
              onPress={() => void (busy ? undefined : findMe())}
            />
            {error ? (
              <T variant="caption" color={p.accent} style={{ textAlign: align }}>
                {error}
              </T>
            ) : null}
            <View
              style={[
                styles.search,
                {
                  backgroundColor: p.surfaceMuted,
                  borderColor: p.border,
                  flexDirection: row,
                },
              ]}
            >
              <Ionicons name="search" size={18} color={p.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('prayerSearchCity')}
                placeholderTextColor={p.textSecondary}
                accessibilityLabel={t('prayerSearchCity')}
                autoCorrect={false}
                autoCapitalize="none"
                style={{
                  flex: 1,
                  color: p.text,
                  fontFamily: fonts.medium,
                  fontSize: 15,
                  paddingVertical: 11,
                  textAlign: align,
                }}
              />
            </View>
            <View>
              {cities.map((city, i) => (
                <Pressable
                  key={`${city.name}-${city.cc}`}
                  onPress={() => {
                    setPlace({
                      name: city.name,
                      country: city.country,
                      cc: city.cc,
                      latitude: city.lat,
                      longitude: city.lng,
                      tz: city.tz,
                      source: 'city',
                    });
                    setSearching(false);
                    setQuery('');
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.city,
                    {
                      flexDirection: row,
                      borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderColor: p.border,
                    },
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <T variant="label" style={{ flex: 1, textAlign: align }}>
                    {city.name}
                  </T>
                  <T variant="caption" secondary>
                    {city.country}
                  </T>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </JourneyCard>

      <JourneyCard title={t('prayerMethod')}>
        {METHODS.map((id: MethodId) => {
          const on = prayer.method === id;
          return (
            <Pressable
              key={id}
              onPress={() => setPrayer({ method: id })}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [
                styles.method,
                {
                  flexDirection: row,
                  borderColor: on ? p.accent : p.border,
                  backgroundColor: on ? p.surfaceMuted : 'transparent',
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons
                name={on ? 'radio-button-on' : 'radio-button-off'}
                size={20}
                color={on ? p.accent : p.textSecondary}
              />
              <View style={{ flex: 1 }}>
                <T variant="label" style={{ textAlign: align }}>
                  {METHOD_INFO[id].name}
                </T>
                <T variant="caption" secondary style={{ textAlign: align }}>
                  {METHOD_INFO[id].detail}
                </T>
              </View>
            </Pressable>
          );
        })}
      </JourneyCard>

      {prayer.method === 'Custom' ? (
        <JourneyCard title={t('gpCustomAngles')}>
          {(
            [
              { key: 'fajrAngle', label: 'gpFajrAngle', min: 10, max: 22, step: 0.5, unit: '°' },
              { key: 'ishaAngle', label: 'gpIshaAngle', min: 10, max: 22, step: 0.5, unit: '°' },
              { key: 'ishaInterval', label: 'gpIshaInterval', min: 0, max: 180, step: 5, unit: ` ${t('minutesUnit')}` },
              { key: 'maghribAngle', label: 'gpMaghribAngle', min: 0, max: 6, step: 0.5, unit: '°' },
            ] as const
          ).map((f) => {
            const custom = prayer.custom ?? DEFAULT_CUSTOM_METHOD;
            return (
              <View key={f.key} style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between' }}>
                <T variant="label" style={{ flexShrink: 1 }}>
                  {t(f.label)}
                </T>
                <Stepper
                  label={t(f.label)}
                  value={custom[f.key]}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  format={(n) => (f.key === 'ishaInterval' && n === 0 ? t('gpIshaIshaAngleShort') : `${n}${f.unit}`)}
                  onChange={(n) => setPrayer({ custom: clampCustom({ ...custom, [f.key]: n }) })}
                />
              </View>
            );
          })}
        </JourneyCard>
      ) : null}

      <ManualCard />

      <JourneyCard title={t('prayerAsr')}>
        <Chips<Madhhab>
          options={[
            { key: 'shafi', label: t('prayerAsrStandard') },
            { key: 'hanafi', label: t('prayerAsrHanafi') },
          ]}
          value={prayer.madhab}
          onChange={(madhab) => setPrayer({ madhab })}
        />
      </JourneyCard>

      <JourneyCard title={t('prayerHighLat')}>
        <Chips<HighLatitude>
          options={HIGH_LAT.map((o) => ({ key: o.key, label: t(o.label) }))}
          value={prayer.highLatitude}
          onChange={(highLatitude) => setPrayer({ highLatitude })}
        />
      </JourneyCard>

      <JourneyCard
        title={t('prayerAdjust')}
        action={adjusted ? t('prayerResetAdjust') : undefined}
        onAction={() => setPrayer({ adjustments: DEFAULT_PRAYER_SETTINGS.adjustments })}
      >
        <T variant="caption" secondary style={{ textAlign: align }}>
          {t('prayerAdjustBody')}
        </T>
        {PRAYER_NAMES.map((name: PrayerName) => (
          <View
            key={name}
            style={{
              flexDirection: row,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <T variant="label">{t(PRAYER_LABEL[name])}</T>
            <Stepper
              label={t(PRAYER_LABEL[name])}
              value={prayer.adjustments[name]}
              min={-30}
              max={30}
              format={(n) => `${n > 0 ? '+' : ''}${n} ${t('minutesUnit')}`}
              onChange={(n) => setPrayer({ adjustments: { ...prayer.adjustments, [name]: n } })}
            />
          </View>
        ))}
      </JourneyCard>

      <Card style={{ gap: 4 }}>
        <Note>{t('prayerNote')}</Note>
      </Card>
    </JourneyPage>
  );
}

const MANUAL_NAMES = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** A mosque timetable entered by hand: it replaces the calculated times for the person's own place. */
function ManualCard() {
  const t = useT();
  const { row, align } = useDirection();
  const p = usePalette();
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const update = useStore((s) => s.update);
  const [draft, setDraft] = useState<Record<string, string>>(() => ({ ...prayer.manual?.times }));
  const [invalid, setInvalid] = useState(false);
  const on = !!prayer.manual?.enabled;
  const save = () => {
    const filled = MANUAL_NAMES.filter((n) => draft[n]?.trim());
    const values = filled.map((n) => draft[n]!.trim());
    const minutes = values.map((v) => (HHMM.test(v) ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3)) : NaN));
    const ordered = minutes.every((m, i) => Number.isFinite(m) && (i === 0 || m > minutes[i - 1]!));
    if (!filled.length || !ordered) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    update({ prayer: { ...prayer, manual: { enabled: true, times: Object.fromEntries(filled.map((n, i) => [n, values[i]!])) } } });
  };
  return (
    <JourneyCard title={t('gpManual')}>
      <T variant="caption" secondary style={{ textAlign: align }}>
        {t('gpManualBody')}
      </T>
      {!place?.tz ? (
        <Note>{t('gpManualNeedsZone')}</Note>
      ) : (
        <>
          {MANUAL_NAMES.map((name) => (
            <View key={name} style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <T variant="label">{t(PRAYER_LABEL[name])}</T>
              <TextInput
                value={draft[name] ?? ''}
                onChangeText={(v) => setDraft({ ...draft, [name]: v })}
                placeholder="HH:MM"
                placeholderTextColor={p.textSecondary}
                accessibilityLabel={`${t(PRAYER_LABEL[name])} HH:MM`}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                style={{ minWidth: 88, borderWidth: 1, borderColor: p.border, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 12, color: p.text, fontFamily: fonts.medium, textAlign: 'center' }}
              />
            </View>
          ))}
          {invalid ? <Note icon="alert-circle-outline">{t('gpManualInvalid')}</Note> : null}
          {on ? <Note icon="checkmark-circle-outline">{t('gpManualOn')}</Note> : null}
          <Button label={t('gpManualSave')} onPress={save} />
          {on ? (
            <Button
              label={t('gpManualClear')}
              quiet
              onPress={() => update({ prayer: { ...prayer, manual: { enabled: false, times: prayer.manual?.times ?? {} } } })}
            />
          ) : null}
        </>
      )}
    </JourneyCard>
  );
}

const styles = StyleSheet.create({
  search: {
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
  },
  city: { alignItems: 'center', gap: spacing.sm, paddingVertical: 12 },
  method: {
    alignItems: 'center',
    gap: spacing.md,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
});
