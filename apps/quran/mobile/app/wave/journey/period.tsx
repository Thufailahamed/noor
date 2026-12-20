/** A quiet look back over a stretch of time. */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { placeDay, useHijri, usePlaceToday } from '../../../src/life';
import { useStore, useT } from '../../../src/store';
import { waveById } from '../../../src/wave/catalog';
import { useFill, useNumber, useSeasonText, useWhen } from '../../../src/wave/hooks';
import { inRange, periodRange, PERIODS, wavesIn, type Period } from '../../../src/wave/period';
import { PERIOD_LABEL } from '../../../src/wave/period-label';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { Choices, Empty, IdentityMark, Row, SectionTitle, W, WaveButton, WavePage } from '../../../src/wave/ui';

function LookBack() {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const when = useWhen();
  const { range: dates } = useSeasonText();
  const params = useLocalSearchParams<{ period?: string }>();
  const [period, setPeriod] = useState<Period>(PERIODS.find((p) => p === params.period) ?? 'week');
  const place = useStore((s) => s.place);
  const convert = useHijri();
  const range = periodRange(period, usePlaceToday(), convert);
  const dayOf = (d: Date) => placeDay(place, d);
  const sessions = inRange(useWave((s) => s.history), (r) => r.startedAt, range, dayOf);
  const written = inRange(useWave((s) => s.journal), (e) => e.createdAt, range, dayOf);
  return (
    <WavePage title={t('waveLookBack')} lead={dates(range.from, range.to)} fallback="/wave/journey">
      <Choices label={t('waveLookBack')} value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ key: p, label: t(PERIOD_LABEL[p]) }))} />
      {sessions.length || written.length ? (
        <>
          {sessions.length ? (
            <View style={{ gap: 4 }}>
              <SectionTitle>{t('wavePeriodWaves')}</SectionTitle>
              <W as="support" color={wave.secondary}>
                {sessions.length === 1 ? t('wavePeriodSessionOne') : say('wavePeriodSessions', { count: number(sessions.length) })}
              </W>
              {wavesIn(sessions).map((id) => {
                const w = waveById(id)!;
                return (
                  <Row key={id} style={{ paddingVertical: 6 }}>
                    <IdentityMark identity={w.identity} icon={w.icon} size={36} />
                    <W as="card" style={{ flex: 1 }}>
                      {t(w.name)}
                    </W>
                  </Row>
                );
              })}
            </View>
          ) : null}
          {written.length ? (
            <View style={{ gap: 12 }}>
              <SectionTitle>{t('waveReflections')}</SectionTitle>
              {written.map((e) => (
                <View key={e.id} style={{ gap: 2 }}>
                  <W>{e.text}</W>
                  <W as="meta" color={wave.muted}>
                    {when(e.createdAt)}
                  </W>
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <Empty title={t('wavePeriodEmpty')} body={t('wavePeriodEmptyBody')} />
      )}
      <SectionTitle>{t('wavePeriodPrompt')}</SectionTitle>
      <WaveButton kind="secondary" icon="create-outline" label={t('waveJournalNew')} onPress={() => router.push({ pathname: '/wave/journey/journal', params: { kind: 'intention', write: '1' } })} />
    </WavePage>
  );
}

export default waveScreen(LookBack, 'journey');
