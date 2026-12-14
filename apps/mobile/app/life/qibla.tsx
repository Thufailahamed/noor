import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fill } from '../../src/i18n-life';
import { NoPlace, usePlaceName } from '../../src/life-ui';
import { KaabaMark, QiblaDial, QiblaMap } from '../../src/qibla-art';
import {
  ALIGNMENT_DEGREES, positionSupportsGuidance, qiblaDestination, qiblaRoute, turnDegrees, wrapDegrees,
} from '../../src/qibla-navigation';
import { useStore, useT } from '../../src/store';
import { T, type IconName } from '../../src/ui';
import { useQiblaSensors } from '../../src/use-qibla-sensors';

const INK = '#0E1816';
const CREAM = '#F7EDDB';
const GOLD = '#E7C58A';
const MUTED = '#B2BFB6';
const MINT = '#AFE4CA';

function HeaderButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={CREAM} />
    </Pressable>
  );
}

export default function Qibla() {
  const t = useT();
  const place = useStore((s) => s.place);
  const arabic = useStore((s) => s.language === 'ar');
  const placeName = usePlaceName();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const portrait = height >= width;
  const [help, setHelp] = useState(false);
  const [locationAttempt, setLocationAttempt] = useState(0);
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);
  const useDeviceLocation = locationAttempt > 0;
  const sensors = useQiblaSensors(place?.source === 'gps' || useDeviceLocation, portrait, locationAttempt);
  const origin = sensors.fix ?? place;
  const latitude = origin?.latitude;
  const longitude = origin?.longitude;
  const destination = useMemo(() => {
    if (latitude == null || longitude == null) return null;
    const coords = { latitude, longitude };
    const target = qiblaDestination(coords);
    return target ? { ...target, route: qiblaRoute(coords, target.km, target.bearing) } : null;
  }, [latitude, longitude]);

  const bearing = destination?.bearing ?? null;
  const goodPosition = !!(sensors.fix && destination &&
    positionSupportsGuidance(destination.km, destination.fromAntipode, sensors.fix.accuracy));
  const heading = goodPosition && bearing != null && portrait ? sensors.heading : null;
  const turn = heading != null && bearing != null ? turnDegrees(heading, bearing) : null;
  const aligned = turn != null && Math.abs(turn) <= ALIGNMENT_DEGREES;
  const format = (n: number, digits = 0) => n.toLocaleString(arabic ? 'ar-EG' : 'en', { maximumFractionDigits: digits });
  const angle = (deg: number) => `${format(wrapDegrees(Math.round(deg)))}°`;

  let title = t('qiblaNorthUp');
  let description = t('qiblaNoCompass');
  let icon: IconName = 'compass-outline';
  if (destination && bearing == null) {
    title = t(destination.km <= 0.001 ? 'qiblaAtKaaba' : 'qiblaNoUniqueBearing');
    description = '';
  } else if (turn != null) {
    title = aligned ? t('qiblaFacing') : fill(t(turn > 0 ? 'qiblaTurnRight' : 'qiblaTurnLeft'), {
      deg: format(Math.round(Math.abs(turn))),
    });
    description = t('qiblaFlat');
    icon = aligned ? 'checkmark-circle-outline' : 'phone-portrait-outline';
  } else if (place?.source === 'city' && !useDeviceLocation) {
    description = t(locationDenied ? 'qiblaLocationDenied' : 'qiblaCityCompass');
  } else if (Platform.OS !== 'web' && !portrait) {
    description = t('qiblaPortrait');
  } else if (Platform.OS !== 'web' && sensors.state === 'waiting') {
    description = t(sensors.fix ? 'qiblaFindingCompass' : 'qiblaFindingLocation');
  } else if (Platform.OS !== 'web' && !sensors.fix) {
    description = t('qiblaLocationUnavailable');
  } else if (sensors.fix && !goodPosition) {
    description = t('qiblaLocationAccuracy');
  } else if (sensors.state === 'calibrate') {
    description = t('qiblaCalibrate');
  }

  const mapWidth = Math.min(width - 44, 476);
  const dialSize = Math.min(mapWidth - 20, 340);
  const openLocation = () => router.push('/life/settings');
  const shownPlace = sensors.fix ? t('qiblaCurrentLocation') : placeName;
  const offerDeviceLocation = Platform.OS !== 'web' &&
    ((place?.source === 'city' && !useDeviceLocation) || sensors.state === 'location');

  const useMyLocation = async () => {
    setRequestingLocation(true);
    setLocationDenied(false);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.granted || !permission.canAskAgain) setLocationAttempt((attempt) => attempt + 1);
      if (!permission.granted && !permission.canAskAgain) await Linking.openSettings();
      else setLocationDenied(!permission.granted);
    } catch {
      setLocationDenied(true);
    } finally {
      setRequestingLocation(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <HeaderButton icon={arabic ? 'chevron-forward' : 'chevron-back'} label={t('back')}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/life')} />
        <T variant="headline" color={CREAM} accessibilityRole="header">{t('qibla')}</T>
        <HeaderButton icon="help-circle-outline" label={t('qiblaHelp')} onPress={() => setHelp(true)} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {!place ? <View style={{ width: mapWidth }}><NoPlace /></View> : null}
        {place && !destination ? (
          <Pressable onPress={openLocation} accessibilityRole="button" style={styles.notice}>
            <T color={CREAM}>{t('qiblaLocationUnavailable')}</T>
            <T color={GOLD}>{t('qiblaLocationSettings')}</T>
          </Pressable>
        ) : null}
        {destination ? (
          <>
            <View style={[styles.mapCard, { width: mapWidth }]}>
              <QiblaMap route={destination.route} width={mapWidth - 2} />
              <View style={styles.mapHeader}>
                <View style={styles.mapDestination}>
                  <KaabaMark size={20} />
                  <T variant="caption" color={CREAM}>{t('qiblaMakkah')}</T>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('qiblaLocationSettings')}
                  onPress={openLocation}
                  style={({ pressed }) => [styles.mapButton, pressed && styles.pressed]}
                >
                  <Ionicons name="location-outline" size={16} color={GOLD} />
                  <T variant="caption" color={CREAM} style={styles.place} numberOfLines={1}>{shownPlace}</T>
                  <Ionicons name={arabic ? 'chevron-back' : 'chevron-forward'} size={12} color={MUTED} />
                </Pressable>
              </View>
              <View style={[styles.stats, arabic && styles.rtl]}>
                <View style={styles.metric}>
                  <T color={CREAM} style={styles.metricNumber}>
                    {fill(t('qiblaKmValue'), { km: format(destination.km, 1) })}
                  </T>
                  <T variant="caption" color={MUTED} style={styles.center}>{t('qiblaDistanceLabel')}</T>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metric}>
                  <T color={GOLD} style={styles.metricNumber}>{bearing == null ? '—' : angle(bearing)}</T>
                  <T variant="caption" color={MUTED} style={styles.center}>{t('qiblaTrueNorthLabel')}</T>
                </View>
              </View>
            </View>

            <View style={[styles.instrument, { width: mapWidth }]}>
              {heading != null ? (
                <View style={[styles.live, aligned && styles.liveAligned]}>
                  <View style={styles.liveDot} />
                  <T variant="caption" color={MINT}>{t('qiblaLive')}</T>
                </View>
              ) : null}
              <QiblaDial size={dialSize} heading={heading} bearing={bearing} aligned={aligned} arabic={arabic} />
            </View>

            <View style={[styles.readout, { width: mapWidth }]}>
              <View style={[styles.readoutTitle, arabic && styles.rtl]}>
                <Ionicons name={icon} color={aligned ? MINT : GOLD} size={22} />
                <T variant="title" color={aligned ? MINT : CREAM} style={styles.readoutText}>{title}</T>
              </View>
              {description ? <T color={MUTED} variant="caption" style={styles.center}>{description}</T> : null}
              {offerDeviceLocation ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={requestingLocation}
                  onPress={() => void useMyLocation()}
                  style={({ pressed }) => [styles.locationAction, pressed && styles.pressed]}
                >
                  <T color={GOLD} variant="label">
                    {t(requestingLocation ? 'prayerLocating' : 'prayerUseLocation')}
                  </T>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}
      </ScrollView>
      <Modal visible={help} transparent animationType="fade" onRequestClose={() => setHelp(false)}>
        <View style={styles.modal}>
          <View style={styles.helpCard} accessibilityViewIsModal>
            <T variant="headline" color={CREAM} accessibilityRole="header">{t('qiblaHelp')}</T>
            <T color={MUTED}>{t('qiblaHelpBody')}</T>
            <T color={MUTED}>{t('qiblaFlat')} {t('qiblaCalibrate')}</T>
            <Pressable onPress={() => setHelp(false)} accessibilityRole="button" style={styles.close}>
              <T variant="label" color={INK}>{t('close')}</T>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1, backgroundColor: INK,
    backgroundImage: 'radial-gradient(ellipse at 50% 45%, #23382E 0%, #131F1B 55%, #0B1312 100%)',
  },
  header: {
    width: '100%', maxWidth: 544, paddingHorizontal: 22, paddingVertical: 7,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'center',
  },
  headerButton: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#1A2824', borderWidth: 1, borderColor: '#2D4138',
  },
  pressed: { opacity: 0.66 },
  content: { alignItems: 'center', paddingTop: 10 },
  mapCard: {
    overflow: 'hidden', borderRadius: 20, borderWidth: 1, borderColor: '#354C41',
    backgroundColor: '#15221F', boxShadow: '0px 6px 19px #02060544',
  },
  mapHeader: {
    position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between', gap: 6,
  },
  mapDestination: {
    backgroundColor: '#10201ee8', borderRadius: 16, paddingHorizontal: 7, paddingVertical: 5,
    flexDirection: 'row', gap: 4, alignItems: 'center',
  },
  mapButton: {
    flexShrink: 1, backgroundColor: '#10201ef2', borderRadius: 16, paddingHorizontal: 9,
    minHeight: 36, flexDirection: 'row', gap: 5, alignItems: 'center',
  },
  place: { flexShrink: 1 },
  stats: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, borderColor: '#30443B' },
  metric: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 10, gap: 1 },
  metricNumber: { fontFamily: fonts.extrabold, fontVariant: ['tabular-nums'], fontSize: 23, lineHeight: 29, textAlign: 'center' },
  metricDivider: { width: 1, backgroundColor: '#34493F', marginVertical: 13 },
  rtl: { flexDirection: 'row-reverse' },
  instrument: { alignItems: 'center', paddingTop: 40, paddingBottom: 23 },
  live: {
    position: 'absolute', right: 0, top: 8, zIndex: 1, backgroundColor: '#142822', borderWidth: 1,
    borderColor: '#3C5F50', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20,
    flexDirection: 'row', alignItems: 'center', gap: 5,
  },
  liveAligned: { borderColor: '#8BC9A9' },
  liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: MINT },
  readout: {
    alignItems: 'center', gap: 5, paddingVertical: 12, paddingHorizontal: 15, backgroundColor: '#15231FE8',
    borderRadius: 16, borderWidth: 1, borderColor: '#33463D',
  },
  readoutTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  readoutText: { flexShrink: 1, textAlign: 'center' },
  locationAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  center: { textAlign: 'center' },
  notice: { alignItems: 'center', padding: 20, gap: 8 },
  modal: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#060D0BD9', padding: 24 },
  helpCard: {
    width: '100%', maxWidth: 440, borderRadius: 22, backgroundColor: '#1A2C25',
    borderColor: '#40594B', borderWidth: 1, padding: 22, gap: 14,
  },
  close: { alignSelf: 'flex-end', paddingVertical: 10, paddingHorizontal: 22, borderRadius: 20, backgroundColor: GOLD },
});
