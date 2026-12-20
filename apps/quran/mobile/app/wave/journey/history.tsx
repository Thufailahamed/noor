/** Sessions kept on this device, when the person asked for them to be kept. */
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useT } from '../../../src/store';
import { waveById } from '../../../src/wave/catalog';
import { useClock, useFill, useWhen } from '../../../src/wave/hooks';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { Empty, IdentityMark, Notice, Row, W, WaveButton, WaveIconButton, WavePage } from '../../../src/wave/ui';

/** Enough for a long look back without drawing a thousand rows at once. */
const SHOWN = 200;

function History() {
  const t = useT();
  const say = useFill();
  const clockText = useClock();
  const when = useWhen();
  const { only } = useLocalSearchParams<{ only?: string }>();
  const saving = useWave((s) => s.privacy.saveHistory);
  const history = useWave((s) => s.history);
  const shown = (only === 'quran' ? history.filter((r) => waveById(r.waveId)?.category === 'quran') : history).slice(0, SHOWN);
  return (
    <WavePage title={t(only === 'quran' ? 'waveQuranHistory' : 'waveHistory')} fallback="/wave/journey">
      {saving ? null : (
        <Notice icon="eye-off-outline" action={<WaveButton kind="secondary" label={t('waveHistoryTurnOn')} onPress={() => useWave.getState().setPrivacy({ saveHistory: true })} />}>
          {t('waveHistoryOffBody')}
        </Notice>
      )}
      {shown.length ? (
        <View>
          {shown.map((r) => {
            const w = waveById(r.waveId)!;
            return (
              <Row key={r.id} style={{ paddingVertical: 10 }}>
                <IdentityMark identity={w.identity} icon={w.icon} size={38} />
                <View style={{ flex: 1 }}>
                  <W as="card">{t(w.name)}</W>
                  <W as="support" color={wave.secondary}>
                    {`${when(r.startedAt)} · ${say('waveHistoryOpenFor', { time: clockText(r.openMs) })}`}
                  </W>
                </View>
                <WaveIconButton icon="close" label={`${t('waveHistoryRemove')}, ${t(w.name)}`} onPress={() => useWave.getState().removeRecord(r.id)} />
              </Row>
            );
          })}
        </View>
      ) : saving ? (
        <Empty title={t('waveHistoryEmpty')} body={t('waveHistoryEmptyBody')} />
      ) : null}
    </WavePage>
  );
}

export default waveScreen(History, 'journey');
