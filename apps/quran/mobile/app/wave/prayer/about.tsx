/** How the global prayer views work, in plain words: the methods, the lines, the poles and the limits. */
import { router } from 'expo-router';
import { View } from 'react-native';
import { useT } from '../../../src/store';
import { Legend } from '../../../src/wave/prayer/components';
import { waveScreen } from '../../../src/wave/screen';
import { wave } from '../../../src/wave/tokens';
import { NavRow, W, WavePage } from '../../../src/wave/ui';

const PARAGRAPHS = ['gpAbout1', 'gpAbout2', 'gpAbout3', 'gpAbout4', 'gpAbout5', 'gpAbout6', 'gpAbout7'] as const;

function About() {
  const t = useT();
  return (
    <WavePage title={t('gpAbout')} fallback="/wave/prayer">
      {PARAGRAPHS.map((k) => (
        <W key={k} color={wave.text}>
          {t(k)}
        </W>
      ))}
      <W as="meta" color={wave.muted}>
        {t('gpAboutSources')}
      </W>
      <View style={{ gap: 16, marginTop: 8 }}>
        <Legend layer="auto" />
        <Legend layer="fajr" />
      </View>
      <W as="support" color={wave.secondary}>
        {t('gpProfileSeparate')}
      </W>
      <NavRow icon="options-outline" title={t('gpSettings')} detail={t('gpSettingsDetail')} onPress={() => router.push('/wave/prayer/settings')} last />
    </WavePage>
  );
}

export default waveScreen(About, 'globalPrayer');
