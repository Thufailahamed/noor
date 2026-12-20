import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { TimeStepper } from '../../../../src/kit';
import { useT } from '../../../../src/store';
import { useCircle } from '../../../../src/wave/circles';
import { waveScreen } from '../../../../src/wave/screen';
import { useWave } from '../../../../src/wave/store';
import type { CirclePreferences } from '../../../../src/wave/types';
import { Notice, Row, SettingRow, W, WavePage } from '../../../../src/wave/ui';

function Preferences() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  const draft = useWave((s) => s.circles.find((c) => c.id === id));
  if (!circle || !draft)
    return (
      <WavePage title={t('waveCirclePrefs')} fallback="/wave/circles">
        <Notice>{t(circle ? 'waveNotYet' : 'waveCircleNotFound')}</Notice>
      </WavePage>
    );
  const p = draft.preferences;
  const set = (preferences: Partial<CirclePreferences>) => useWave.getState().editCircle(id, { preferences });
  return (
    <WavePage title={t('waveCirclePrefs')} lead={circle.name} fallback="/wave/circles">
      <Notice>{t('waveCircleWhenOpen')}</Notice>
      <View>
        <SettingRow title={t('waveCircleShare')} body={t('waveCircleShareBody')} value={p.shareSessions} onChange={(shareSessions) => set({ shareSessions })} />
        <SettingRow title={t('waveCircleHide')} body={t('waveCircleHideBody')} value={p.hidden} onChange={(hidden) => set({ hidden })} />
        <SettingRow title={t('waveCircleMute')} value={p.muted} onChange={(muted) => set({ muted })} />
        <SettingRow title={t('waveCircleNudge')} body={t('waveCircleNudgeBody')} value={p.fajrNudge} onChange={(fajrNudge) => set({ fajrNudge })} last />
        {p.fajrNudge ? (
          <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap', paddingVertical: 8 }}>
            <W as="card">{t('waveCircleNudgeAfter')}</W>
            <TimeStepper label={t('waveCircleNudgeAfter')} value={p.nudgeNotBefore} onChange={(nudgeNotBefore) => set({ nudgeNotBefore })} />
          </Row>
        ) : null}
      </View>
    </WavePage>
  );
}

export default waveScreen(Preferences, 'lanternCircles');
