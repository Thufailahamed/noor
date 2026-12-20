/**
 * Settings for the global prayer views: the method the globe uses (kept apart from the person's own),
 * the layer and how it is drawn, and the worship reminders that come from prayer times.
 */
import { METHOD_INFO, METHODS, type GlobalProfile, type HighLatitude } from '@noor/lifestyle';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { useStore, useT, type ReminderSettings } from '../../../src/store';
import { LayerChips, ProfileLine } from '../../../src/wave/prayer/components';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import type { GlobalPrayerPreferences } from '../../../src/wave/types';
import { Choices, NavRow, SettingRow, WavePage } from '../../../src/wave/ui';
import { LAYER_COLOR } from '../../../src/wave/prayer/scene';
import { Eyebrow, Footnote, IconTile, Panel, PanelHeader, PRAYER_TONE, Segmented } from '../../../src/wave/prayer/surfaces';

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
    <WavePage title={t('gpSettings')} lead={t('gpSettingsDetail')} fallback="/wave/prayer">
      <Panel>
        <PanelHeader icon="globe-outline" title={t('gpProfileTitle')} />
        <Segmented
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
            <Eyebrow>{t('gpMethod')}</Eyebrow>
            <Choices
              label={t('gpMethod')}
              value={profile.method}
              options={GLOBE_METHODS.map((m) => ({ key: m, label: METHOD_INFO[m].name }))}
              onChange={(method) => set({ profile: { ...profile, method } })}
            />
            <Eyebrow>{t('gpAsr')}</Eyebrow>
            <Segmented
              label={t('gpAsr')}
              value={profile.madhab}
              options={[
                { key: 'shafi', label: t('prayerAsrStandard') },
                { key: 'hanafi', label: t('prayerAsrHanafi') },
              ]}
              onChange={(madhab) => set({ profile: { ...profile, madhab } })}
            />
            <Eyebrow>{t('gpHighLat')}</Eyebrow>
            <Choices label={t('gpHighLat')} value={profile.highLatitude} options={HIGH.map((h) => ({ key: h.key, label: t(h.label) }))} onChange={(highLatitude) => set({ profile: { ...profile, highLatitude } })} />
          </View>
        ) : null}
        <ProfileLine />
        <Footnote icon="git-branch-outline">{t('gpProfileSeparate')}</Footnote>
      </Panel>

      <Panel glow={wave.indigo}>
        <PanelHeader icon="layers-outline" color="#AEACFF" title={t('gpDefaultLayer')} />
        <LayerChips value={prefs.layer} onChange={(layer) => set({ layer })} />
        <Eyebrow>{t('gpIntensity')}</Eyebrow>
        <Segmented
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
          <View style={{ gap: 10 }}>
            <Eyebrow>{t('gpApproach')}</Eyebrow>
            <Segmented
              label={t('gpApproach')}
              value={prefs.approachMinutes}
              options={([10, 15, 20, 30] as const).map((m) => ({ key: m, label: `${m} min` }))}
              onChange={(approachMinutes) => set({ approachMinutes })}
            />
          </View>
        ) : null}
      </Panel>

      <Panel glow={wave.emerald} padding={6} gap={0} style={{ paddingHorizontal: 14 }}>
        <NavRow lead={<IconTile icon="compass-outline" color={wave.emerald} />} title={t('gpPersonal')} detail={t('gpPersonalDetail')} onPress={() => router.push('/life/settings')} />
        <NavRow lead={<IconTile icon="notifications-outline" color={wave.emerald} />} title={t('gpAlerts')} detail={t('gpAlertsDetail')} onPress={() => router.push('/life/alerts')} last />
      </Panel>

      <Panel glow={LAYER_COLOR.lastThird}>
        <PanelHeader icon="sparkles-outline" color={PRAYER_TONE.lastThird} title={t('gpReminders')} />
        <View>
          <SettingRow
            title={t('gpLastThirdReminder')}
            body={t('gpLastThirdReminderBody')}
            value={reminders.lastThird.enabled}
            onChange={(enabled) => setReminders({ lastThird: { ...reminders.lastThird, enabled } })}
            last={reminders.lastThird.enabled}
          />
          {reminders.lastThird.enabled ? (
            <View style={styles.sub}>
              <Segmented
                label={t('gpLastThirdDelay')}
                value={reminders.lastThird.minutes}
                options={[0, 15, 30].map((n) => ({ key: n, label: minutes(n) }))}
                onChange={(m) => setReminders({ lastThird: { ...reminders.lastThird, minutes: m } })}
              />
            </View>
          ) : null}
          <SettingRow title={t('gpKahf')} body={t('gpKahfBody')} value={reminders.kahf.enabled} onChange={(enabled) => setReminders({ kahf: { ...reminders.kahf, enabled } })} last={reminders.kahf.enabled} />
          {reminders.kahf.enabled ? (
            <View style={styles.sub}>
              <Segmented
                label={t('gpKahfWhen')}
                value={reminders.kahf.when}
                options={[
                  { key: 'thursday-maghrib' as const, label: t('gpKahfThursday') },
                  { key: 'friday-morning' as const, label: t('gpKahfFriday') },
                  { key: 'both' as const, label: t('gpKahfBoth') },
                ]}
                onChange={(when) => setReminders({ kahf: { ...reminders.kahf, when } })}
              />
            </View>
          ) : null}
          <SettingRow
            title={t('gpPostSalah')}
            body={t('gpPostSalahBody')}
            value={reminders.postSalah.enabled}
            onChange={(enabled) => setReminders({ postSalah: { ...reminders.postSalah, enabled } })}
            last
          />
          {reminders.postSalah.enabled ? (
            <View style={[styles.sub, { borderBottomWidth: 0, paddingBottom: 0 }]}>
              <Segmented
                label={t('gpPostSalahDelay')}
                value={reminders.postSalah.delay}
                options={[5, 10, 15, 20].map((n) => ({ key: n, label: fill(t('gpMinutesAfter'), { n }) }))}
                onChange={(delay) => setReminders({ postSalah: { ...reminders.postSalah, delay } })}
              />
            </View>
          ) : null}
        </View>
      </Panel>

      <Panel glow={LAYER_COLOR.morning}>
        <PanelHeader icon="partly-sunny-outline" color="#FFE2A6" title={t('gpAdhkarWindows')} detail={t('gpAdhkarWindowsBody')} />
        <Eyebrow icon="sunny-outline">{t('gpMorningWindow')}</Eyebrow>
        <Segmented
          label={t('gpMorningWindow')}
          value={reminders.adhkarTimes.morning}
          options={[
            { key: 'fajr-sunrise' as const, label: t('gpMorningFajr') },
            { key: 'fajr-dhuhr' as const, label: t('gpMorningDhuhr') },
          ]}
          onChange={(morning) => setReminders({ adhkarTimes: { ...reminders.adhkarTimes, morning } })}
        />
        <Eyebrow icon="moon-outline">{t('gpEveningWindow')}</Eyebrow>
        <Segmented
          label={t('gpEveningWindow')}
          value={reminders.adhkarTimes.evening}
          options={[
            { key: 'asr-maghrib' as const, label: t('gpEveningAsr') },
            { key: 'asr-isha' as const, label: t('gpEveningIsha') },
            { key: 'maghrib-isha' as const, label: t('gpEveningMaghrib') },
          ]}
          onChange={(evening) => setReminders({ adhkarTimes: { ...reminders.adhkarTimes, evening } })}
        />
      </Panel>

      <Panel glow={LAYER_COLOR.suhoor}>
        <PanelHeader icon="restaurant-outline" color="#7FE0B8" title={t('gpSuhoorPrecaution')} detail={t('gpSuhoorPrecautionBody')} />
        <Segmented
          label={t('gpSuhoorPrecaution')}
          value={reminders.suhoorPrecaution}
          options={[0, 10, 20, 30].map((n) => ({ key: n, label: n ? `${n} min` : t('gpNone') }))}
          onChange={(suhoorPrecaution) => setReminders({ suhoorPrecaution })}
        />
      </Panel>
      <Footnote icon="moon-outline">{t('gpQuietNote')}</Footnote>
    </WavePage>
  );
}

const styles = StyleSheet.create({
  sub: { paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: wave.borderStrong },
});

export default waveScreen(Settings, 'globalPrayer');
