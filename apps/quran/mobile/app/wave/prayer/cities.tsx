/** The city explorer: prayer times for any listed place, searched offline. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { cityLabel, formatTime, searchWorldCities, worldCities, worldCityById, type WorldCity } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { useNow } from '../../../src/life';
import { useStore, useT } from '../../../src/store';
import { digits, useWaveDirection } from '../../../src/wave/hooks';
import { Eyebrow, IconTile, Panel } from '../../../src/wave/prayer/surfaces';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { Empty, useArabic, W, WavePage } from '../../../src/wave/ui';

function CityRow({ city, now, last }: { city: WorldCity; now: Date; last: boolean }) {
  const language = useStore((s) => s.language);
  const arabic = useArabic();
  const { row, rtl } = useWaveDirection();
  const region = cityLabel(city).slice(city.name.length + 2) || city.country;
  const time = digits(formatTime(now, language === 'ar' ? 'ar-EG' : 'en-GB', city.tz), arabic);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/wave/prayer/city', params: { id: city.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${city.name}, ${region}, ${time}`}
      style={({ pressed }) => [styles.row, { flexDirection: row }, !last && styles.divided, pressed && { opacity: 0.6 }]}
    >
      <IconTile icon={city.curated ? 'star' : 'location-outline'} color={city.curated ? wave.gold : wave.secondary} size={36} />
      <View style={{ flex: 1, gap: 1 }}>
        <W as="card" numberOfLines={1}>
          {city.name}
        </W>
        <W as="meta" color={wave.secondary} numberOfLines={1}>
          {region}
        </W>
      </View>
      <W as="card" color={wave.goldLight} style={{ fontVariant: ['tabular-nums'] }}>
        {time}
      </W>
      <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={16} color={wave.muted} />
    </Pressable>
  );
}

function CityGroup({ title, icon, cities }: { title: string; icon: 'heart-outline' | 'time-outline' | 'sparkles-outline' | 'search-outline'; cities: WorldCity[] }) {
  const now = useNow(30_000);
  return (
    <View style={{ gap: spacing.sm }}>
      <Eyebrow icon={icon}>{title}</Eyebrow>
      <Panel padding={4} gap={0} style={{ paddingHorizontal: 14 }}>
        {cities.map((c, i) => (
          <CityRow key={c.id} city={c} now={now} last={i === cities.length - 1} />
        ))}
      </Panel>
    </View>
  );
}

function Cities() {
  const t = useT();
  const arabic = useArabic();
  const { row } = useWaveDirection();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const { favorites, recent } = useWave((s) => s.explorer);
  const results = useMemo(() => (query.trim() ? searchWorldCities(query, 40) : []), [query]);
  const pick = (ids: string[]) => ids.map((id) => worldCityById(id)).filter((c): c is WorldCity => !!c);
  const favs = pick(favorites);
  const recents = pick(recent.filter((r) => !favorites.includes(r)));
  return (
    <WavePage title={t('gpCities')} lead={fill(t('gpListedCount'), { n: digits(worldCities().length.toLocaleString(), arabic) })} fallback="/wave/prayer">
      <View style={[styles.search, { flexDirection: row }, focused && styles.searchFocused]}>
        <Ionicons name="search" size={19} color={focused ? wave.goldLight : wave.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={t('gpSearch')}
          accessibilityLabel={t('gpSearch')}
          placeholderTextColor={wave.muted}
          autoCorrect={false}
          returnKeyType="search"
          selectionColor={wave.gold}
          style={[styles.input, { textAlign: arabic ? 'right' : 'left', writingDirection: arabic ? 'rtl' : 'ltr' }]}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('clearSearch')} hitSlop={10} onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={20} color={wave.secondary} />
          </Pressable>
        ) : null}
      </View>
      {query.trim() ? (
        results.length ? (
          <CityGroup title={`${digits(String(results.length), arabic)} · ${t('gpSearch')}`} icon="search-outline" cities={results} />
        ) : (
          <Empty title={t('gpNoResults')} />
        )
      ) : (
        <>
          {favs.length ? <CityGroup title={t('gpFavorites')} icon="heart-outline" cities={favs} /> : null}
          {recents.length ? <CityGroup title={t('gpRecent')} icon="time-outline" cities={recents} /> : null}
          <CityGroup title={t('waveExplore')} icon="sparkles-outline" cities={worldCities().filter((c) => c.curated).slice(0, 24)} />
        </>
      )}
    </WavePage>
  );
}

const styles = StyleSheet.create({
  search: {
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF24',
    backgroundColor: '#FFFFFF0A',
  },
  searchFocused: { borderColor: `${wave.gold}99`, boxShadow: '0px 0px 0px 3px rgba(217, 185, 120, 0.14)' },
  input: { flex: 1, color: wave.text, fontSize: 16.5, fontFamily: fonts.medium, paddingVertical: 14 },
  row: { alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64 },
  divided: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: wave.borderStrong },
});

export default waveScreen(Cities, 'globalPrayer');
