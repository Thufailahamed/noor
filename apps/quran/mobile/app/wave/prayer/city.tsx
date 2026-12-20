/** One city's prayer times: today, tomorrow, the prayer now, the night, and how they were found. */
import { spacing } from '@noor/design-system';
import { addDays, cityLabel, METHOD_INFO, worldCityById, zonedInstant } from '@noor/lifestyle';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { isRamadanDay, setPlace, useHijri, useNow } from '../../../src/life';
import { useStore, useT } from '../../../src/store';
import { PlaceDetails } from '../../../src/wave/prayer/components';
import { placeReport } from '../../../src/wave/prayer/place';
import { Badge, Footnote, Panel, PanelHeader, PRAYER_TONE } from '../../../src/wave/prayer/surfaces';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { Notice, WaveButton, WaveIconButton, WavePage } from '../../../src/wave/ui';

function City() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const city = id ? worldCityById(id) : undefined;
  const prayer = useStore((s) => s.prayer);
  const convert = useHijri();
  const favorite = useWave((s) => (id ? s.explorer.favorites.includes(id) : false));
  const [saved, setSaved] = useState(false);
  // Real time only: the city explorer never follows explored time.
  const now = useNow(1000);
  const minute = Math.floor(now.getTime() / 60_000);
  useEffect(() => {
    if (city) useWave.getState().visitCity(city.id);
  }, [city]);
  const report = useMemo(
    () => (city ? placeReport({ latitude: city.lat, longitude: city.lng, tz: city.tz }, minute * 60_000, prayer, { isRamadan: (d) => isRamadanDay(convert, d) }) : null),
    [city, prayer, minute, convert],
  );
  const tomorrow = useMemo(() => {
    if (!city || !report) return null;
    const day = addDays(report.day, 1);
    const noon = zonedInstant(day, '12:00', report.zone.tz);
    return noon ? placeReport({ latitude: city.lat, longitude: city.lng, tz: city.tz }, noon.getTime(), prayer, { zone: report.zone }) : null;
  }, [city, report, prayer]);
  if (!city || !report) {
    return (
      <WavePage title={t('gpCities')} fallback="/wave/prayer/cities">
        <Notice>{t('gpCityMissing')}</Notice>
      </WavePage>
    );
  }
  const glow = report.current ? PRAYER_TONE[report.current.name] : wave.gold;
  return (
    <WavePage
      title={city.name}
      lead={cityLabel(city)}
      identity="salah"
      fallback="/wave/prayer/cities"
      trailing={
        <WaveIconButton
          icon={favorite ? 'heart' : 'heart-outline'}
          active={favorite}
          label={t(favorite ? 'gpUnfavorite' : 'gpFavorite')}
          onPress={() => useWave.getState().toggleFavorite(city.id)}
        />
      }
    >
      <Panel glow={glow}>
        <PanelHeader icon="today-outline" title={t('gpToday')} trailing={<Badge label={city.tz.split('/').pop()!.replace(/_/g, ' ')} color={wave.secondary} icon="time-outline" />} />
        <PlaceDetails report={report} utc={now.getTime()} />
      </Panel>
      {tomorrow?.times ? (
        <Panel glow={wave.indigo}>
          <PanelHeader icon="calendar-outline" color={wave.secondary} title={t('gpTomorrow')} />
          <PlaceDetails report={{ ...tomorrow, current: null, next: null, night: null }} utc={now.getTime()} />
        </Panel>
      ) : null}
      <Footnote icon="compass-outline">
        {`${fill(t('gpCalculatedWith'), { method: METHOD_INFO[prayer.method].name })} · ${t(prayer.madhab === 'hanafi' ? 'prayerAsrHanafi' : 'prayerAsrStandard')} · ${city.tz}`}
      </Footnote>
      <View style={{ gap: spacing.sm }}>
        <WaveButton icon="globe-outline" label={t('gpShowOnGlobe')} onPress={() => router.push({ pathname: '/wave/prayer', params: { city: city.id } })} />
        <WaveButton
          kind="secondary"
          icon="location-outline"
          label={t('gpUseAsMine')}
          onPress={() => {
            setPlace({ name: city.name, country: city.country, cc: city.cc, latitude: city.lat, longitude: city.lng, tz: city.tz, source: 'city' });
            setSaved(true);
          }}
        />
      </View>
      {saved ? (
        <View accessibilityLiveRegion="polite" style={{ alignItems: 'center' }}>
          <Badge label={fill(t('gpUsedAsMine'), { city: city.name })} color={wave.emerald} icon="checkmark-circle" />
        </View>
      ) : null}
    </WavePage>
  );
}

export default waveScreen(City, 'globalPrayer');
