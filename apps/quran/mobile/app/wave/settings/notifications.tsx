import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { TimeStepper } from '../../../src/kit';
import { useT } from '../../../src/store';
import { setWaveReminder } from '../../../src/wave/actions';
import { WAVES } from '../../../src/wave/catalog';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { NavRow, NotificationsBlocked, Row, SectionTitle, SettingRow, W, WavePage } from '../../../src/wave/ui';

function Notifications() {
  const t = useT();
  const n = useWave((s) => s.notifications);
  const { setNotifications } = useWave.getState();
  const [blocked, setBlocked] = useState(false);
  const quiet = (patch: Partial<typeof n.quietHours>) => setNotifications({ quietHours: { ...n.quietHours, ...patch } });
  const waves = WAVES.filter((w) => w.remindBefore !== null);
  return (
    <WavePage title={t('waveSetNotifications')} fallback="/wave/settings">
      {blocked ? <NotificationsBlocked /> : null}
      <View>
        <SettingRow title={t('waveSetSessionEnd')} body={t('waveSetSessionEndBody')} value={n.sessionEnd} onChange={(sessionEnd) => setNotifications({ sessionEnd })} />
        <SettingRow title={t('waveSetQuiet')} body={t('waveSetQuietBody')} value={n.quietHours.enabled} onChange={(enabled) => quiet({ enabled })} last={!n.quietHours.enabled} />
        {n.quietHours.enabled
          ? (['from', 'to'] as const).map((k) => {
              const label = t(k === 'from' ? 'waveSetFrom' : 'waveSetTo');
              return (
                <Row key={k} style={{ justifyContent: 'space-between', flexWrap: 'wrap', paddingVertical: 8 }}>
                  <W as="card">{label}</W>
                  <TimeStepper label={label} value={n.quietHours[k]} onChange={(v) => quiet({ [k]: v })} />
                </Row>
              );
            })
          : null}
      </View>
      <View>
        <SectionTitle>{t('waveSetEachWave')}</SectionTitle>
        {waves.map((w, i) => (
          <SettingRow
            key={w.id}
            title={t(w.name)}
            value={Boolean(n.waves[w.id])}
            onChange={(on) => void setWaveReminder(w.id, on).then((permission) => setBlocked(permission === 'denied'))}
            last={i === waves.length - 1}
          />
        ))}
      </View>
      <NavRow icon="volume-medium-outline" title={t('waveSetPrayerAlerts')} detail={t('waveSetPrayerAlertsDetail')} onPress={() => router.push('/life/alerts')} last />
    </WavePage>
  );
}

export default waveScreen(Notifications, 'worshipWaves');
