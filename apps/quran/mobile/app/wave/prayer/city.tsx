/** One city's prayer times: today, tomorrow, the prayer now, the night, and how they were found. */
import { addDays, cityLabel, METHOD_INFO, worldCityById, zonedInstant } from '@noor/lifestyle';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { setPlace, useHijri, isRamadanDay, useNow } from '../../../src/life';
import { useStore, useT } from '../../../src/store';
import { PlaceDetails } from '../../../src/wave/prayer/components';
import { placeReport } from '../../../src/wave/prayer/place';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { Notice, SectionTitle, W, WaveButton, WaveIconButton, WavePage } from '../../../src/wave/ui';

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
  return (
    <WavePage
      title={city.name}
      lead={cityLabel(city)}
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
      <SectionTitle>{t('gpToday')}</SectionTitle>
      <PlaceDetails report={report} utc={now.getTime()} />
      {tomorrow?.times ? (
        <View>
          <SectionTitle>{t('gpTomorrow')}</SectionTitle>
          <PlaceDetails report={{ ...tomorrow, current: null, next: null, night: null }} utc={now.getTime()} />
        </View>
      ) : null}
      <W as="meta" color={wave.muted}>
        {`${fill(t('gpCalculatedWith'), { method: METHOD_INFO[prayer.method].name })} · ${t(prayer.madhab === 'hanafi' ? 'prayerAsrHanafi' : 'prayerAsrStandard')} · ${city.tz}`}
      </W>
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
      {saved ? (
        <W as="support" color={wave.emerald} accessibilityLiveRegion="polite">
          {fill(t('gpUsedAsMine'), { city: city.name })}
        </W>
      ) : null}
    </WavePage>
  );
}

export default waveScreen(City, 'globalPrayer');
