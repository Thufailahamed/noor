/**
 * Settings for the global prayer views: the method the globe uses (kept apart from the person's own),
 * the layer and how it is drawn, and the worship reminders that come from prayer times.
 */
import { METHOD_INFO, METHODS, type GlobalProfile, type HighLatitude } from '@noor/lifestyle';
import { router } from 'expo-router';
import { View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { useStore, useT, type ReminderSettings } from '../../../src/store';
import { LayerChips, ProfileLine } from '../../../src/wave/prayer/components';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import type { GlobalPrayerPreferences } from '../../../src/wave/types';
import { Choices, NavRow, SectionTitle, SettingRow, W, WavePage } from '../../../src/wave/ui';

const GLOBE_METHODS = METHODS.filter((m): m is GlobalProfile['method'] => m !== 'MoonsightingCommittee' && m !== 'Custom');
const HIGH: { key: HighLatitude; label: 'gpHighAuto' | 'gpHighMiddle' | 'gpHighSeventh' | 'gpHighAngle' }[] = [
  { key: 'auto', label: 'gpHighAuto' },
  { key: 'middle', label: 'gpHighMiddle' },
  { key: 'seventh', label: 'gpHighSeventh' },
  { key: 'angle', label: 'gpHighAngle' },
];

const setReminders = (patch: Partial<ReminderSettings>) => {
  const { reminders, update } = useStore.getState();
  update({ reminders: { ...reminders, ...patch } });
};

function Settings() {
  const t = useT();
  const prefs = useWave((s) => s.globalPrayer);
  const set = (patch: Partial<GlobalPrayerPreferences>) => useWave.getState().setGlobalPrayer(patch);
  const profile = prefs.profile;
  const reminders = useStore((s) => s.reminders);
  const minutes = (n: number) => (n ? fill(t('gpMinutesAfter'), { n }) : t('gpAtStart'));
  return (
    <WavePage title={t('gpSettings')} fallback="/wave/prayer">
      <SectionTitle>{t('gpProfileTitle')}</SectionTitle>
      <Choices
        label={t('gpProfileTitle')}
        value={profile.mode}
        options={[
          { key: 'reference', label: t('gpModeReference') },
          { key: 'mine', label: t('gpModeMine') },
          { key: 'chosen', label: t('gpModeChosen') },
        ]}
        onChange={(mode) => set({ profile: { ...profile, mode } })}
      />
      {profile.mode === 'chosen' ? (
        <View style={{ gap: 12 }}>
          <W as="meta" color={wave.secondary}>
            {t('gpMethod')}
          </W>
          <Choices
            label={t('gpMethod')}
            value={profile.method}
            options={GLOBE_METHODS.map((m) => ({ key: m, label: METHOD_INFO[m].name }))}
            onChange={(method) => set({ profile: { ...profile, method } })}
          />
          <W as="meta" color={wave.secondary}>
            {t('gpAsr')}
          </W>
          <Choices
            label={t('gpAsr')}
            value={profile.madhab}
            options={[
              { key: 'shafi', label: t('prayerAsrStandard') },
              { key: 'hanafi', label: t('prayerAsrHanafi') },
            ]}
            onChange={(madhab) => set({ profile: { ...profile, madhab } })}
          />
          <W as="meta" color={wave.secondary}>
            {t('gpHighLat')}
          </W>
          <Choices label={t('gpHighLat')} value={profile.highLatitude} options={HIGH.map((h) => ({ key: h.key, label: t(h.label) }))} onChange={(highLatitude) => set({ profile: { ...profile, highLatitude } })} />
        </View>
      ) : null}
      <ProfileLine />
      <W as="meta" color={wave.muted}>
        {t('gpProfileSeparate')}
      </W>

      <SectionTitle>{t('gpDefaultLayer')}</SectionTitle>
      <LayerChips value={prefs.layer} onChange={(layer) => set({ layer })} />
      <W as="meta" color={wave.secondary}>
        {t('gpIntensity')}
      </W>
      <Choices
        label={t('gpIntensity')}
        value={prefs.intensity}
        options={[0.4, 0.6, 0.75, 1].map((v) => ({ key: v, label: `${Math.round(v * 100)}%` }))}
        onChange={(intensity) => set({ intensity })}
      />
      <View>
        <SettingRow title={t('gpRegions')} value={prefs.regions} onChange={(regions) => set({ regions })} />
        <SettingRow title={t('gpBoundaries')} value={prefs.boundaries} onChange={(boundaries) => set({ boundaries })} />
        <SettingRow title={t('gpUpcoming')} value={prefs.upcoming} onChange={(upcoming) => set({ upcoming })} />
        <SettingRow title={t('gpAutoFocus')} value={prefs.autoFocus} onChange={(autoFocus) => set({ autoFocus })} last />
      </View>
      {prefs.upcoming ? (
        <>
          <W as="meta" color={wave.secondary}>
            {t('gpApproach')}
          </W>
          <Choices
            label={t('gpApproach')}
            value={prefs.approachMinutes}
            options={([10, 15, 20, 30] as const).map((m) => ({ key: m, label: `${m} min` }))}
            onChange={(approachMinutes) => set({ approachMinutes })}
          />
        </>
      ) : null}

      <SectionTitle>{t('gpPersonal')}</SectionTitle>
      <View>
        <NavRow icon="compass-outline" title={t('gpPersonal')} detail={t('gpPersonalDetail')} onPress={() => router.push('/life/settings')} />
        <NavRow icon="notifications-outline" title={t('gpAlerts')} detail={t('gpAlertsDetail')} onPress={() => router.push('/life/alerts')} last />
      </View>

      <SectionTitle>{t('gpReminders')}</SectionTitle>
      <SettingRow
        title={t('gpLastThirdReminder')}
        body={t('gpLastThirdReminderBody')}
        value={reminders.lastThird.enabled}
        onChange={(enabled) => setReminders({ lastThird: { ...reminders.lastThird, enabled } })}
      />
      {reminders.lastThird.enabled ? (
        <Choices
          label={t('gpLastThirdDelay')}
          value={reminders.lastThird.minutes}
          options={[0, 15, 30].map((n) => ({ key: n, label: minutes(n) }))}
          onChange={(m) => setReminders({ lastThird: { ...reminders.lastThird, minutes: m } })}
        />
      ) : null}
      <SettingRow title={t('gpKahf')} body={t('gpKahfBody')} value={reminders.kahf.enabled} onChange={(enabled) => setReminders({ kahf: { ...reminders.kahf, enabled } })} />
      {reminders.kahf.enabled ? (
        <Choices
          label={t('gpKahfWhen')}
          value={reminders.kahf.when}
          options={[
            { key: 'thursday-maghrib' as const, label: t('gpKahfThursday') },
            { key: 'friday-morning' as const, label: t('gpKahfFriday') },
            { key: 'both' as const, label: t('gpKahfBoth') },
          ]}
          onChange={(when) => setReminders({ kahf: { ...reminders.kahf, when } })}
        />
      ) : null}
      <SettingRow
        title={t('gpPostSalah')}
        body={t('gpPostSalahBody')}
        value={reminders.postSalah.enabled}
        onChange={(enabled) => setReminders({ postSalah: { ...reminders.postSalah, enabled } })}
      />
      {reminders.postSalah.enabled ? (
        <Choices
          label={t('gpPostSalahDelay')}
          value={reminders.postSalah.delay}
          options={[5, 10, 15, 20].map((n) => ({ key: n, label: fill(t('gpMinutesAfter'), { n }) }))}
          onChange={(delay) => setReminders({ postSalah: { ...reminders.postSalah, delay } })}
        />
      ) : null}
      <View style={{ gap: 8 }}>
        <W as="card">{t('gpAdhkarWindows')}</W>
        <W as="support" color={wave.secondary}>
          {t('gpAdhkarWindowsBody')}
        </W>
        <W as="meta" color={wave.secondary}>
          {t('gpMorningWindow')}
        </W>
        <Choices
          label={t('gpMorningWindow')}
          value={reminders.adhkarTimes.morning}
          options={[
            { key: 'fajr-sunrise' as const, label: t('gpMorningFajr') },
            { key: 'fajr-dhuhr' as const, label: t('gpMorningDhuhr') },
          ]}
          onChange={(morning) => setReminders({ adhkarTimes: { ...reminders.adhkarTimes, morning } })}
        />
        <W as="meta" color={wave.secondary}>
          {t('gpEveningWindow')}
        </W>
        <Choices
          label={t('gpEveningWindow')}
          value={reminders.adhkarTimes.evening}
          options={[
            { key: 'asr-maghrib' as const, label: t('gpEveningAsr') },
            { key: 'asr-isha' as const, label: t('gpEveningIsha') },
            { key: 'maghrib-isha' as const, label: t('gpEveningMaghrib') },
          ]}
          onChange={(evening) => setReminders({ adhkarTimes: { ...reminders.adhkarTimes, evening } })}
        />
      </View>
      <View style={{ gap: 8 }}>
        <W as="card">{t('gpSuhoorPrecaution')}</W>
        <W as="support" color={wave.secondary}>
          {t('gpSuhoorPrecautionBody')}
        </W>
        <Choices
          label={t('gpSuhoorPrecaution')}
          value={reminders.suhoorPrecaution}
          options={[0, 10, 20, 30].map((n) => ({ key: n, label: n ? `${n} min` : t('gpNone') }))}
          onChange={(suhoorPrecaution) => setReminders({ suhoorPrecaution })}
        />
      </View>
      <W as="meta" color={wave.muted}>
        {t('gpQuietNote')}
      </W>
    </WavePage>
  );
}

export default waveScreen(Settings, 'globalPrayer');
