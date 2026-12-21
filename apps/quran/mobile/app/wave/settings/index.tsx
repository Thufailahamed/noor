import { MapStorage } from '../../../src/wave/globe/storage';
/** Wave settings. What cannot work yet is shown as not available, never as a switch that does nothing. */
import { router } from 'expo-router';
import { View } from 'react-native';
import { useT } from '../../../src/store';
import { waveEnabled } from '../../../src/wave/flags';
import { useFill, useNumber, useRendering } from '../../../src/wave/hooks';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { Choices, NavRow, SectionTitle, SettingRow, W, WavePage } from '../../../src/wave/ui';
import { wave } from '../../../src/wave/tokens';
import { usePresenceAvailable } from '../../../src/wave/presence';

function Settings() {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const { prefs, theme } = useRendering();
  const reminders = useWave((s) => Object.keys(s.notifications.waves).length);
  const haptics = useWave((s) => s.haptics);
  const reduceMotion = useWave((s) => s.rendering.reduceMotion);
  const { setRendering, setHaptics, setPrivacy } = useWave.getState();
  const privacy = useWave((s) => s.privacy);
  const presenceOpen = usePresenceAvailable();
  return (
    <WavePage title={t('waveSettings')}>
      <View>
        <NavRow
          icon="notifications-outline"
          title={t('waveSetNotifications')}
          detail={reminders ? say('waveSetNotificationsDetail', { count: number(reminders) }) : t('waveSetNotificationsNone')}
          onPress={() => router.push('/wave/settings/notifications')}
        />
        <NavRow icon="location-outline" title={t('waveSetLocation')} onPress={() => router.push('/wave/settings/location')} />
        <NavRow
          icon="shield-checkmark-outline"
          title={t('waveSetPrivacy')}
          detail={t('waveSetPrivacyDetail')}
          onPress={() => router.push('/wave/settings/privacy')}
          last
        />
      </View>

      <View>
        <SectionTitle>{t('waveSetVisual')}</SectionTitle>
        {waveEnabled('premiumThemes') ? (
          <NavRow icon="planet-outline" title={t('waveThemes')} detail={t(theme.name)} onPress={() => router.push('/wave/themes')} />
        ) : null}
        <View style={{ gap: 8, paddingVertical: 14 }}>
          <W as="card">{t('waveSetQuality')}</W>
          <Choices
            label={t('waveSetQuality')}
            value={prefs.quality}
            onChange={(quality) => setRendering({ quality })}
            options={[
              { key: 'auto' as const, label: t('waveQualityAuto') },
              { key: 'low' as const, label: t('waveQualityLow') },
              { key: 'balanced' as const, label: t('waveBalanced') },
              { key: 'high' as const, label: t('waveHigh') },
              { key: 'still' as const, label: t('waveStill') },
            ]}
          />
          <W as="support" color={wave.secondary}>
            {t('waveSetQualityBody')}
          </W>
        </View>
        <MapStorage />
        <SettingRow title={t('waveLayerTurn')} value={prefs.autoRotate} onChange={(autoRotate) => setRendering({ autoRotate })} />
        <SettingRow
          title={t('waveLayerAtmosphere')}
          value={prefs.atmosphere}
          onChange={(atmosphere) => setRendering({ atmosphere })}
        />
        <SettingRow title={t('waveLayerStars')} value={prefs.stars} onChange={(stars) => setRendering({ stars })} />
        <SettingRow
          title={t('waveSetReduceMotion')}
          body={t('waveSetReduceMotionBody')}
          value={reduceMotion === 'always'}
          onChange={(on) => setRendering({ reduceMotion: on ? 'always' : 'system' })}
        />
        <SettingRow title={t('waveSetHaptics')} body={t('waveSetHapticsBody')} value={haptics} onChange={setHaptics} />
        <SettingRow title={t('waveSetSound')} value={false} last />
      </View>

      {/* Live once the server has presence open; otherwise shown as not available, never as switches that do nothing. */}
      <View>
        <SectionTitle>{t('waveSetParticipation')}</SectionTitle>
        <SettingRow
          title={t('waveSetAnonymous')}
          body={t('waveSetAnonymousBody')}
          value={presenceOpen && privacy.anonymousParticipation}
          onChange={presenceOpen ? (anonymousParticipation) => setPrivacy({ anonymousParticipation, ...(anonymousParticipation ? null : { shareRegion: false }) }) : undefined}
        />
        <SettingRow
          title={t('waveSetRegion')}
          body={t('waveSetRegionBody')}
          value={presenceOpen && privacy.anonymousParticipation && privacy.shareRegion}
          onChange={presenceOpen && privacy.anonymousParticipation ? (shareRegion) => setPrivacy({ shareRegion }) : undefined}
        />
        <SettingRow title={t('waveSetReceive')} value={false} last />
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle>{t('waveAbout')}</SectionTitle>
        {(['waveAbout1', 'waveAbout2', 'waveAbout3'] as const).map((k) => (
          <W key={k} color={wave.secondary}>
            {t(k)}
          </W>
        ))}
      </View>
    </WavePage>
  );
}

export default waveScreen(Settings);
