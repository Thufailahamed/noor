/** How the global prayer views work, in plain words: the methods, the lines, the poles and the limits. */
import { spacing } from '@noor/design-system';
import { router } from 'expo-router';
import { View } from 'react-native';
import type { StringKey } from '../../../src/i18n';
import { useT } from '../../../src/store';
import type { IconName } from '../../../src/ui';
import { Legend } from '../../../src/wave/prayer/components';
import { Eyebrow, Footnote, IconTile, Panel } from '../../../src/wave/prayer/surfaces';
import { waveScreen } from '../../../src/wave/screen';
import { wave } from '../../../src/wave/tokens';
import { NavRow, Row, W, WavePage } from '../../../src/wave/ui';

const SECTIONS: readonly { title: StringKey; body: StringKey; icon: IconName; color: string }[] = [
  { title: 'gpAboutT1', body: 'gpAbout1', icon: 'sunny-outline', color: '#FFD08F' },
  { title: 'gpAboutT2', body: 'gpAbout2', icon: 'git-compare-outline', color: wave.goldLight },
  { title: 'gpAboutT3', body: 'gpAbout3', icon: 'analytics-outline', color: '#FF9A7A' },
  { title: 'gpAboutT4', body: 'gpAbout4', icon: 'snow-outline', color: '#B9C6D6' },
  { title: 'gpAboutT5', body: 'gpAbout5', icon: 'construct-outline', color: '#CFC2FF' },
  { title: 'gpAboutT6', body: 'gpAbout6', icon: 'lock-closed-outline', color: wave.emerald },
  { title: 'gpAboutT7', body: 'gpAbout7', icon: 'checkmark-done-outline', color: '#AEACFF' },
];

function About() {
  const t = useT();
  return (
    <WavePage title={t('gpAbout')} lead={t('gpAboutDetail')} fallback="/wave/prayer">
      {SECTIONS.map((s) => (
        <Panel key={s.title} glow={s.color} gap={10}>
          <Row>
            <IconTile icon={s.icon} color={s.color} />
            <W as="card" accessibilityRole="header" style={{ flex: 1 }}>
              {t(s.title)}
            </W>
          </Row>
          <W color={wave.secondary}>{t(s.body)}</W>
        </Panel>
      ))}
      <Footnote icon="book-outline">{t('gpAboutSources')}</Footnote>
      <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
        <Eyebrow icon="color-palette-outline">{t('gpAboutLegends')}</Eyebrow>
        <Legend layer="auto" />
        <Legend layer="fajr" />
      </View>
      <Footnote icon="git-branch-outline" color={wave.secondary}>
        {t('gpProfileSeparate')}
      </Footnote>
      <Panel padding={6} gap={0} style={{ paddingHorizontal: 14 }}>
        <NavRow lead={<IconTile icon="options-outline" color={wave.secondary} />} title={t('gpSettings')} detail={t('gpSettingsDetail')} onPress={() => router.push('/wave/prayer/settings')} last />
      </Panel>
    </WavePage>
  );
}

export default waveScreen(About, 'globalPrayer');
