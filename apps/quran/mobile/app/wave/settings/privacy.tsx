/** What Wave keeps, a copy of it, and its deletion. */
import { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { useT } from '../../../src/store';
import { exportText } from '../../../src/wave/export';
import { forgetParticipation, identity, presenceBuilt } from '../../../src/wave/presence';
import { useFill, useNumber } from '../../../src/wave/hooks';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { Confirm, Notice, SectionTitle, SettingRow, W, WaveButton, WavePage } from '../../../src/wave/ui';

function Privacy() {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const saving = useWave((s) => s.privacy.saveHistory);
  const count = useWave((s) => s.history.length);
  const [asking, setAsking] = useState<'history' | 'all' | null>(null);
  const [note, setNote] = useState<'deleted' | 'failed' | null>(null);
  const [forgot, setForgot] = useState<'done' | 'offline' | null>(null);
  const [hasIdentity, setHasIdentity] = useState(false);
  useEffect(() => {
    void identity.exists().then(setHasIdentity);
  }, [forgot]);
  const share = async () => {
    try {
      await Share.share({ message: exportText(useWave.getState(), new Date()) });
      setNote(null);
    } catch {
      setNote('failed');
    }
  };
  return (
    <WavePage title={t('waveSetPrivacy')} lead={t('waveDataLead')} fallback="/wave/settings">
      <SettingRow title={t('waveSetHistory')} body={t('waveSetHistoryBody')} value={saving} onChange={(saveHistory) => useWave.getState().setPrivacy({ saveHistory })} last />
      {!saving && count ? <Notice>{t('waveSetClearRemaining')}</Notice> : null}
      <View style={{ gap: 10 }}>
        <SectionTitle>{t('waveData')}</SectionTitle>
        <W as="support" color={wave.secondary}>
          {t('waveExportBody')}
        </W>
        <WaveButton kind="secondary" icon="share-outline" label={t('waveExport')} onPress={() => void share()} />
        <WaveButton kind="secondary" danger label={t('waveDeleteHistory')} disabled={!count} onPress={() => setAsking('history')} />
        <WaveButton kind="secondary" danger label={t('waveDeleteAll')} onPress={() => setAsking('all')} />
        <View accessibilityLiveRegion="polite">{note ? <Notice icon={note === 'deleted' ? 'checkmark-circle-outline' : 'alert-circle-outline'}>{t(note === 'deleted' ? 'waveDeleted' : 'waveExportFailed')}</Notice> : null}</View>
      </View>
      {presenceBuilt() && (hasIdentity || forgot) ? (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('presenceSettingsLive')}</SectionTitle>
          <W as="support" color={wave.secondary}>
            {t('presenceForgetBody')}
          </W>
          <WaveButton
            kind="secondary"
            danger
            label={t('presenceForget')}
            disabled={!hasIdentity}
            onPress={() => void forgetParticipation().then((r) => setForgot(r.ok ? 'done' : 'offline'))}
          />
          <View accessibilityLiveRegion="polite">{forgot ? <Notice icon="checkmark-circle-outline">{t(forgot === 'done' ? 'presenceForgotten' : 'presenceForgetFailed')}</Notice> : null}</View>
        </View>
      ) : null}
      <Confirm
        visible={asking !== null}
        danger
        title={t(asking === 'all' ? 'waveDeleteAll' : 'waveDeleteHistory')}
        body={asking === 'all' ? t('waveDeleteAllBody') : say('waveDeleteHistoryBody', { count: number(count) })}
        confirm={t('waveDelete')}
        onClose={() => setAsking(null)}
        onConfirm={() => {
          if (asking === 'all') useWave.getState().clearAll();
          else useWave.getState().clearHistory();
          setAsking(null);
          setNote('deleted');
        }}
      />
    </WavePage>
  );
}

export default waveScreen(Privacy);
