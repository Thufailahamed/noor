/** The city explorer: prayer times for any listed place, searched offline. */
import { cityLabel, formatTime, searchWorldCities, worldCities, worldCityById, type WorldCity } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { useNow } from '../../../src/life';
import { useStore, useT } from '../../../src/store';
import { digits } from '../../../src/wave/hooks';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { NavRow, SectionTitle, useArabic, W, WavePage } from '../../../src/wave/ui';

function CityRows({ cities }: { cities: WorldCity[] }) {
  const now = useNow(30_000);
  const language = useStore((s) => s.language);
  const arabic = useArabic();
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  return (
    <View>
      {cities.map((c, i) => (
        <NavRow
          key={c.id}
          icon={c.curated ? 'star-outline' : 'location-outline'}
          title={c.name}
          detail={`${cityLabel(c).slice(c.name.length + 2) || c.country} · ${digits(formatTime(now, locale, c.tz), arabic)}`}
          onPress={() => router.push({ pathname: '/wave/prayer/city', params: { id: c.id } })}
          last={i === cities.length - 1}
        />
      ))}
    </View>
  );
}

function Cities() {
  const t = useT();
  const [query, setQuery] = useState('');
  const { favorites, recent } = useWave((s) => s.explorer);
  const results = useMemo(() => (query.trim() ? searchWorldCities(query, 40) : []), [query]);
  const pick = (ids: string[]) => ids.map((id) => worldCityById(id)).filter((c): c is WorldCity => !!c);
  const favs = pick(favorites);
  const recents = pick(recent.filter((r) => !favorites.includes(r)));
  return (
    <WavePage title={t('gpCities')} lead={fill(t('gpListedCount'), { n: worldCities().length.toLocaleString() })} fallback="/wave/prayer">
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('gpSearch')}
        accessibilityLabel={t('gpSearch')}
        placeholderTextColor={wave.muted}
        autoCorrect={false}
        style={{ borderWidth: 1, borderColor: wave.control, borderRadius: 14, padding: 14, color: wave.text, fontSize: 16 }}
      />
      {query.trim() ? (
        results.length ? (
          <CityRows cities={results} />
        ) : (
          <W color={wave.secondary}>{t('gpNoResults')}</W>
        )
      ) : (
        <>
          {favs.length ? (
            <View>
              <SectionTitle>{t('gpFavorites')}</SectionTitle>
              <CityRows cities={favs} />
            </View>
          ) : null}
          {recents.length ? (
            <View>
              <SectionTitle>{t('gpRecent')}</SectionTitle>
              <CityRows cities={recents} />
            </View>
          ) : null}
          <View>
            <SectionTitle>{t('waveExplore')}</SectionTitle>
            <CityRows cities={worldCities().filter((c) => c.curated).slice(0, 24)} />
          </View>
        </>
      )}
    </WavePage>
  );
}

export default waveScreen(Cities, 'globalPrayer');
