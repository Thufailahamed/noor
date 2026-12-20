import { router } from 'expo-router';
import { View } from 'react-native';
import { useStore, useT } from '../../../src/store';
import { REGION_LABEL, regionOf, REGIONS } from '../../../src/wave/regions';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import type { RegionBucket } from '../../../src/wave/types';
import { Choices, NavRow, Notice, SectionTitle, W, WavePage } from '../../../src/wave/ui';
import { wave } from '../../../src/wave/tokens';

function Location() {
  const t = useT();
  const place = useStore((s) => s.place);
  const picked = useWave((s) => s.privacy.region);
  const fromPlace = regionOf(place?.cc);
  const automatic = `${t('waveSetRegionFromPlace')}: ${t(fromPlace ? REGION_LABEL[fromPlace] : 'waveSetRegionUnknown')}`;
  return (
    <WavePage title={t('waveSetLocation')} lead={t('waveSetLocationBody')} fallback="/wave/settings">
      <NavRow icon="location-outline" title={t('waveSetPlace')} detail={place?.name ?? t('waveSetPlaceNone')} onPress={() => router.push('/life/settings')} last />
      <View style={{ gap: 10 }}>
        <SectionTitle>{t('waveRegion')}</SectionTitle>
        <W as="support" color={wave.secondary}>
          {t('waveSetRegionLead')}
        </W>
        <Choices<RegionBucket | 'place'>
          label={t('waveRegion')}
          value={picked ?? 'place'}
          onChange={(key) => useWave.getState().setPrivacy({ region: key === 'place' ? null : key })}
          options={[{ key: 'place', label: automatic }, ...REGIONS.map((r) => ({ key: r, label: t(REGION_LABEL[r]) }))]}
        />
      </View>
      <Notice icon="eye-off-outline">{t('waveAbout3')}</Notice>
    </WavePage>
  );
}

export default waveScreen(Location);
