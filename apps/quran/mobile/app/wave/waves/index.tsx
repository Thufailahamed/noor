/** All worship waves. */
import { useState } from 'react';
import { View } from 'react-native';
import type { StringKey } from '../../../src/i18n';
import { useNow } from '../../../src/life';
import { useT } from '../../../src/store';
import { CATEGORIES, WAVES } from '../../../src/wave/catalog';
import { useScheduler } from '../../../src/wave/hooks';
import { FeaturedWave, SessionStrip, useBegin, WaveRow } from '../../../src/wave/parts';
import { featuredWave } from '../../../src/wave/schedule';
import { waveScreen } from '../../../src/wave/screen';
import type { WaveCategory } from '../../../src/wave/types';
import { Choices, SectionTitle, WavePage } from '../../../src/wave/ui';

const LABEL: Record<WaveCategory, StringKey> = {
  daily: 'waveCategoryDaily',
  quran: 'waveCategoryQuran',
  night: 'waveCategoryNight',
  seasonal: 'waveCategorySeasonal',
  always: 'waveCategoryAlways',
};

function Waves() {
  const t = useT();
  const now = useNow(30_000);
  const scheduler = useScheduler();
  const lead = featuredWave(scheduler, now);
  const [category, setCategory] = useState<WaveCategory | 'all'>('all');
  const { begin, dialog } = useBegin();
  return (
    <WavePage title={t('waveWaves')} lead={t('waveWavesDetail')}>
      <SessionStrip />
      <Choices
        label={t('waveWaves')}
        value={category}
        onChange={setCategory}
        options={[{ key: 'all' as const, label: t('waveFilterAll') }, ...CATEGORIES.map((c) => ({ key: c, label: t(LABEL[c]) }))]}
      />
      {category === 'all' ? <FeaturedWave wave={lead.wave} availability={lead.availability} now={now} onJoin={() => begin(lead.wave, lead.wave.defaultDuration)} /> : null}
      {CATEGORIES.filter((c) => category === 'all' || c === category).map((c) => {
        const waves = WAVES.filter((w) => w.category === c);
        return (
          <View key={c}>
            <SectionTitle>{t(LABEL[c])}</SectionTitle>
            {waves.map((w, i) => (
              <WaveRow key={w.id} wave={w} availability={scheduler.availability(w, now)} now={now} last={i === waves.length - 1} />
            ))}
          </View>
        );
      })}
      {dialog}
    </WavePage>
  );
}

export default waveScreen(Waves, 'worshipWaves');
