/** Globe themes. Premium ones can be looked at; nothing here sells anything. */
import { spacing } from '@noor/design-system';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useT } from '../../src/store';
import { usePremium } from '../../src/billing';
import { flagState } from '../../src/wave/flags';
import { LivingGlobe, Stars } from '../../src/wave/globe';
import { useFill, useRendering, useWaveDirection } from '../../src/wave/hooks';
import { waveScreen } from '../../src/wave/screen';
import { useWave } from '../../src/wave/store';
import { GLOBE_THEMES, themeById, usableTheme } from '../../src/wave/themes';
import { wave } from '../../src/wave/tokens';
import { Notice, Tag, W, WaveButton, WavePage } from '../../src/wave/ui';

function Themes() {
  const t = useT();
  const say = useFill();
  const { width } = useWindowDimensions();
  const { row } = useWaveDirection();
  const premium = usePremium();
  const { prefs, theme: current } = useRendering();
  const [id, setId] = useState(current.id);
  const shown = themeById(id);
  const allowed = usableTheme(id, premium, flagState('premiumThemes') === 'on').id === id;
  const size = Math.min(width * 0.66, 300);
  const tile = (Math.min(width, 640) - spacing.md * 2 - 12) / 2;
  return (
    <WavePage title={t('waveThemes')} fallback="/wave/settings">
      <View style={[styles.stage, { backgroundImage: `linear-gradient(180deg, ${shown.background[0]}, ${shown.background[1]}, ${shown.background[2]})` }]}>
        <Stars width={width} height={size + 70} theme={shown} />
        <LivingGlobe size={size} prefs={{ ...prefs, theme: id, stars: true, atmosphere: true }} />
      </View>
      <View style={{ gap: 4 }} accessibilityLiveRegion="polite">
        <W as="section">{t(shown.name)}</W>
        <W color={wave.secondary}>{t(shown.about)}</W>
      </View>
      <WaveButton
        label={id === current.id ? t('waveThemeUsed') : allowed ? t('waveThemeUse') : say('waveThemePreviewing', { name: t(shown.name) })}
        disabled={id === current.id || !allowed}
        onPress={() => useWave.getState().setRendering({ theme: id })}
      />
      <View accessibilityRole="radiogroup" accessibilityLabel={t('waveThemes')} style={{ flexDirection: row, flexWrap: 'wrap', gap: 12 }}>
        {GLOBE_THEMES.map((g) => (
          <Pressable
            key={g.id}
            onPress={() => setId(g.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: g.id === id }}
            accessibilityLabel={[t(g.name), t(g.about), g.entitlement === 'premium' ? t('waveThemePremium') : null].filter(Boolean).join(', ')}
            style={({ pressed }) => [
              styles.tile,
              { width: tile, borderColor: g.id === id ? wave.gold : wave.borderStrong, backgroundImage: `radial-gradient(circle at 50% 118%, ${g.atmosphere.color}AA 0%, ${g.atmosphere.color}00 62%), linear-gradient(180deg, ${g.background[0]}, ${g.background[2]})` },
              pressed && { opacity: 0.75 },
            ]}
          >
            <W as="support">{t(g.name)}</W>
            {g.entitlement === 'premium' ? <Tag label={t('waveThemePremium')} color={wave.goldLight} /> : null}
          </Pressable>
        ))}
      </View>
      <Notice>{t('waveThemePremiumNote')}</Notice>
    </WavePage>
  );
}

export default waveScreen(Themes, 'premiumThemes');

const styles = StyleSheet.create({
  stage: { borderRadius: 20, overflow: 'hidden', alignItems: 'center', paddingVertical: 35 },
  tile: { minHeight: 104, borderRadius: 14, borderWidth: 1, padding: 12, justifyContent: 'space-between', gap: 8, overflow: 'hidden' },
});
