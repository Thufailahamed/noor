/** A private look at one's own time with NOOR Wave. */
import { router } from 'expo-router';
import { View } from 'react-native';
import { useT } from '../../../src/store';
import { useNumber } from '../../../src/wave/hooks';
import { PERIODS } from '../../../src/wave/period';
import { PERIOD_LABEL } from '../../../src/wave/period-label';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { NavRow, Notice, SectionTitle, WaveButton, WavePage } from '../../../src/wave/ui';

function Journey() {
  const t = useT();
  const number = useNumber();
  const saving = useWave((s) => s.privacy.saveHistory);
  const history = useWave((s) => s.history.length);
  const journal = useWave((s) => s.journal);
  const count = (n: number) => (n ? number(n) : undefined);
  return (
    <WavePage title={t('waveJourney')} lead={t('waveJourneyLead')}>
      {saving ? null : (
        <Notice icon="eye-off-outline" action={<WaveButton kind="secondary" label={t('waveHistoryTurnOn')} onPress={() => useWave.getState().setPrivacy({ saveHistory: true })} />}>
          {t('waveHistoryOffBody')}
        </Notice>
      )}
      <View>
        <NavRow icon="time-outline" title={t('waveHistory')} detail={saving || history ? undefined : t('waveHistoryOff')} onPress={() => router.push('/wave/journey/history')} />
        <NavRow icon="book-outline" title={t('waveQuranHistory')} detail={t('waveQuranHistoryDetail')} onPress={() => router.push({ pathname: '/wave/journey/history', params: { only: 'quran' } })} />
        <NavRow icon="create-outline" title={t('waveReflections')} detail={t('waveReflectionsDetail')} tag={count(journal.filter((e) => e.kind === 'reflection').length)} onPress={() => router.push({ pathname: '/wave/journey/journal', params: { kind: 'reflection' } })} />
        <NavRow icon="leaf-outline" title={t('waveIntentions')} detail={t('waveIntentionsDetail')} tag={count(journal.filter((e) => e.kind === 'intention').length)} onPress={() => router.push({ pathname: '/wave/journey/journal', params: { kind: 'intention' } })} />
        <NavRow icon="hand-left-outline" title={t('waveDuaJournal')} detail={t('waveDuaJournalDetail')} onPress={() => router.push('/duas/mine')} />
        <NavRow icon="bookmarks-outline" title={t('waveQuranReflections')} detail={t('waveQuranReflectionsDetail')} onPress={() => router.push('/journey/reflections')} last />
      </View>
      <View>
        <SectionTitle>{t('waveLookBack')}</SectionTitle>
        {PERIODS.map((p) => (
          <NavRow key={p} icon="calendar-outline" title={t(PERIOD_LABEL[p])} onPress={() => router.push({ pathname: '/wave/journey/period', params: { period: p } })} last={p === 'year'} />
        ))}
      </View>
      <View>
        <SectionTitle>{t('waveData')}</SectionTitle>
        <NavRow icon="shield-checkmark-outline" title={t('waveSetPrivacy')} detail={t('waveSetPrivacyDetail')} onPress={() => router.push('/wave/settings/privacy')} last />
      </View>
    </WavePage>
  );
}

export default waveScreen(Journey, 'journey');
