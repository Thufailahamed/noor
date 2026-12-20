import { JourneySky } from '../../src/journey-ui';
import { Icon3D } from '../../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Vibration,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fill } from '../../src/i18n-life';
import { NoPlace, usePlaceName } from '../../src/life-ui';
import { KaabaMark, QiblaMap } from '../../src/qibla-art';
import {
  COMPASS_IDS,
  CompassDial,
  DEFAULT_COMPASS,
  compassName,
  isCompassId,
  type CompassId,
} from '../../src/qibla-compasses';
import {
  ALIGNMENT_DEGREES,
  positionSupportsGuidance,
  qiblaDestination,
  qiblaRoute,
  turnDegrees,
  wrapDegrees,
} from '../../src/qibla-navigation';
import { useStore, useT } from '../../src/store';
import { T, type IconName } from '../../src/ui';
import { useQiblaSensors } from '../../src/use-qibla-sensors';

const BG = '#061F24';
const CARD = '#0E3035';
const CHIP = '#12393DF5';
const CREAM = '#FFF8E9';
const GOLD = '#E7C58A';
const MUTED = '#B3C9C9';
const GREEN = '#00A360';
const AMBER = '#F2B84B';

function HeaderButton({
  icon,
  label,
  onPress,
  active,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.headerButton,
        active && styles.headerButtonActive,
        pressed && styles.pressed,
      ]}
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
  const [picker, setPicker] = useState(false);
  const saved = useStore((s) => s.qiblaCompass);
  const update = useStore((s) => s.update);
  const compass: CompassId = isCompassId(saved) ? saved : DEFAULT_COMPASS;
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
  const goodPosition = !!(
    sensors.fix &&
    destination &&
    positionSupportsGuidance(destination.km, destination.fromAntipode, sensors.fix.accuracy)
  );
  const heading = goodPosition && bearing != null && portrait ? sensors.heading : null;
  const turn = heading != null && bearing != null ? turnDegrees(heading, bearing) : null;
  const aligned = turn != null && Math.abs(turn) <= ALIGNMENT_DEGREES;
  const format = (n: number, digits = 0) =>
    n.toLocaleString(arabic ? 'ar-EG' : 'en', { maximumFractionDigits: digits });
  const angle = (deg: number) => `${format(wrapDegrees(Math.round(deg)))}°`;

  let title = t('qiblaNorthUp');
  let description = t('qiblaNoCompass');
  if (destination && bearing == null) {
    title = t(destination.km <= 0.001 ? 'qiblaAtKaaba' : 'qiblaNoUniqueBearing');
    description = '';
  } else if (turn != null) {
    title = aligned
      ? t('qiblaFacing')
      : fill(t(turn > 0 ? 'qiblaTurnRight' : 'qiblaTurnLeft'), {
          deg: format(Math.round(Math.abs(turn))),
        });
    description = t('qiblaFlat');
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

  const mapWidth = Math.min(width - 32, 476);
  const dialSize = Math.min(mapWidth - 40, 330);
  const thumb = Math.min(92, (Math.min(width, 520) - 36) / 3 - 22);

  // A short buzz the moment the phone comes round to the Qibla.
  useEffect(() => {
    if (aligned && Platform.OS !== 'web') Vibration.vibrate(35);
  }, [aligned]);
  const openLocation = () => router.push('/life/settings');
  // The town alone fits the chip; the full name is in location settings.
  const shownPlace = place?.name || (sensors.fix ? t('qiblaCurrentLocation') : placeName);
  const offerDeviceLocation =
    Platform.OS !== 'web' && ((place?.source === 'city' && !useDeviceLocation) || sensors.state === 'location');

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

  const accuracy: { label: string; icon: IconName; color: string } =
    heading != null
      ? { label: t('qiblaAccuracyGood'), icon: 'checkmark-circle', color: GREEN }
      : sensors.state === 'calibrate'
        ? { label: t('qiblaAccuracyCalibrate'), icon: 'sync-circle', color: AMBER }
        : sensors.fix && !goodPosition
          ? { label: t('qiblaAccuracyLow'), icon: 'alert-circle', color: AMBER }
          : Platform.OS !== 'web' && sensors.state === 'waiting' && (place?.source === 'gps' || useDeviceLocation)
            ? { label: t('qiblaAccuracyFinding'), icon: 'ellipsis-horizontal-circle', color: MUTED }
            : { label: t('qiblaAccuracyOff'), icon: 'compass-outline', color: MUTED };
  const headline = aligned ? t('qiblaFacingNow') : title;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 45, left: 0, right: 0, height: 245 }}>
        <JourneySky />
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundImage: 'linear-gradient(to bottom,#061F2422 0%,#061F2444 66%,#061F24 100%)' },
          ]}
        />
      </View>
      <View style={styles.header}>
        <HeaderButton
          icon={arabic ? 'chevron-forward' : 'chevron-back'}
          label={t('back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/life'))}
        />
        {width >= 375 && <Icon3D icon="compass" size={38} color={GOLD} />}
        <T variant="title" color={CREAM} accessibilityRole="header" style={styles.headerTitle}>
          {t('qibla')}
        </T>
        <HeaderButton
          icon="color-palette"
          label={t('qiblaCompassStyle')}
          onPress={() => setPicker(true)}
          active={picker}
        />
        <HeaderButton icon="help-circle-outline" label={t('qiblaHelp')} onPress={() => setHelp(true)} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {!place ? (
          <View style={{ width: mapWidth }}>
            <NoPlace />
          </View>
        ) : null}
        {place && !destination ? (
          <Pressable onPress={openLocation} accessibilityRole="button" style={styles.notice}>
            <T color={CREAM}>{t('qiblaLocationUnavailable')}</T>
            <T color={GREEN}>{t('qiblaLocationSettings')}</T>
          </Pressable>
        ) : null}
        {destination ? (
          <>
            <View style={[styles.chips, { width: mapWidth }, arabic && styles.rtl]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('qiblaLocationSettings')}
                onPress={openLocation}
                style={({ pressed }) => [styles.chip, styles.chipGrow, pressed && styles.pressed]}
              >
                <Ionicons name="location" size={14} color={GREEN} />
                <T variant="caption" color={CREAM} numberOfLines={1} style={styles.chipText}>
                  {shownPlace}
                </T>
              </Pressable>
              <View style={styles.chip}>
                <Ionicons name={accuracy.icon} size={15} color={accuracy.color} />
                <T variant="caption" color={CREAM} numberOfLines={1} style={styles.chipText}>
                  {accuracy.label}
                </T>
              </View>
              <View style={styles.chip} accessibilityLabel={t('qiblaTrueNorthLabel')}>
                <Ionicons name="navigate-circle" size={15} color={GOLD} />
                <T variant="caption" color={CREAM} style={[styles.chipText, styles.tabular]}>
                  {bearing == null ? '—' : angle(bearing)}
                </T>
              </View>
            </View>

            <View style={[styles.mapCard, { width: mapWidth }]}>
              <QiblaMap route={destination.route} width={mapWidth - 2} />
              <View style={[styles.mapBadge, arabic ? { right: 10 } : { left: 10 }]}>
                <KaabaMark size={18} />
                <T variant="caption" color={CREAM} style={styles.tabular}>
                  {fill(t('qiblaToMakkah'), { km: format(destination.km, 0) })}
                </T>
              </View>
            </View>

            <View style={[styles.instrument, { width: mapWidth }]}>
              <View style={[styles.pointer, aligned && styles.pointerAligned]} />
              <CompassDial
                id={compass}
                size={dialSize}
                heading={heading}
                bearing={bearing}
                aligned={aligned}
                arabic={arabic}
              />
            </View>

            <View style={[styles.readout, { width: mapWidth }]}>
              <View style={[styles.readoutTitle, arabic && styles.rtl]}>
                {aligned ? <Ionicons name="checkmark-circle" color={GREEN} size={26} /> : null}
                <T color={aligned ? GREEN : GOLD} style={styles.readoutText}>
                  {headline}
                </T>
              </View>
              {description ? (
                <T color={MUTED} variant="caption" style={styles.center}>
                  {description}
                </T>
              ) : null}
              {offerDeviceLocation ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={requestingLocation}
                  onPress={() => void useMyLocation()}
                  style={({ pressed }) => [styles.locationAction, pressed && styles.pressed]}
                >
                  <Ionicons name="locate" size={16} color="#FFFFFF" />
                  <T color="#FFFFFF" variant="label">
                    {t(requestingLocation ? 'prayerLocating' : 'prayerUseLocation')}
                  </T>
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => setPicker(true)}
              style={({ pressed }) => [
                styles.styleRow,
                { width: mapWidth },
                arabic && styles.rtl,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.styleThumb}>
                <CompassDial
                  id={compass}
                  size={40}
                  heading={null}
                  bearing={bearing ?? 0}
                  aligned={false}
                  arabic={arabic}
                  preview
                />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="caption" color={MUTED}>
                  {t('qiblaCompassStyle')}
                </T>
                <T variant="label" color={CREAM}>
                  {compassName(compass, arabic)}
                </T>
              </View>
              <Ionicons name={arabic ? 'chevron-back' : 'chevron-forward'} size={18} color={MUTED} />
            </Pressable>
          </>
        ) : null}
      </ScrollView>

      <Modal visible={picker} transparent animationType="slide" onRequestClose={() => setPicker(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setPicker(false)} accessibilityLabel={t('close')} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
          <View style={styles.sheetHandle} />
          <View style={[styles.sheetHead, arabic && styles.rtl]}>
            <T variant="title" color={CREAM} accessibilityRole="header">
              {t('qiblaCompassStyle')}
            </T>
            <Pressable onPress={() => setPicker(false)} accessibilityRole="button" style={styles.sheetDone}>
              <T variant="label" color="#FFFFFF">
                {t('done')}
              </T>
            </Pressable>
          </View>
          <View style={[styles.grid, arabic && styles.rtlWrap]}>
            {COMPASS_IDS.map((id) => {
              const selected = id === compass;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={compassName(id, arabic)}
                  onPress={() => update({ qiblaCompass: id })}
                  style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                >
                  <View style={[styles.optionRing, selected && styles.optionRingSelected]}>
                    <CompassDial
                      id={id}
                      size={thumb}
                      heading={null}
                      bearing={bearing ?? 294}
                      aligned={false}
                      arabic={arabic}
                      preview
                    />
                  </View>
                  <T
                    variant="caption"
                    color={selected ? GREEN : CREAM}
                    numberOfLines={1}
                    style={styles.optionName}
                  >
                    {compassName(id, arabic)}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      <Modal visible={help} transparent animationType="fade" onRequestClose={() => setHelp(false)}>
        <View style={styles.modal}>
          <View style={styles.helpCard} accessibilityViewIsModal>
            <T variant="headline" color={CREAM} accessibilityRole="header">
              {t('qiblaHelp')}
            </T>
            <T color={MUTED}>{t('qiblaHelpBody')}</T>
            <T color={MUTED}>
              {t('qiblaFlat')} {t('qiblaCalibrate')}
            </T>
            <Pressable onPress={() => setHelp(false)} accessibilityRole="button" style={styles.close}>
              <T variant="label" color="#FFFFFF">
                {t('close')}
              </T>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
    backgroundImage: 'radial-gradient(ellipse at 50% 55%, #0A4444 0%, #061F24 60%, #002626 100%)',
  },
  header: {
    width: '100%',
    maxWidth: 544,
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
  },
  headerTitle: { flex: 1, fontFamily: 'CormorantGaramond_700Bold', fontSize: 30, lineHeight: 34 },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CHIP,
    borderWidth: 1,
    borderColor: '#FFE2A839',
  },
  headerButtonActive: { backgroundColor: GREEN },
  pressed: { opacity: 0.7 },
  content: { alignItems: 'center', paddingTop: 6, gap: 14 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 17,
    backgroundColor: CHIP,
    borderWidth: 1,
    borderColor: '#FFE2A839',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipGrow: { flexShrink: 1 },
  chipText: { fontFamily: fonts.semibold, flexShrink: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  mapCard: {
    overflow: 'hidden',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E7C58A55',
    backgroundColor: CARD,
  },
  mapBadge: {
    position: 'absolute',
    bottom: 10,
    backgroundColor: '#061F24E6',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  rtl: { flexDirection: 'row-reverse' },
  rtlWrap: { flexDirection: 'row-reverse' },
  instrument: { alignItems: 'center', paddingTop: 22, paddingBottom: 6 },
  pointer: {
    position: 'absolute',
    top: 0,
    width: 4,
    height: 20,
    borderRadius: 2,
    backgroundColor: GOLD,
  },
  pointerAligned: { backgroundColor: GREEN, boxShadow: '0px 0px 12px rgba(0,230,140,0.8)' },
  readout: { alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  readoutTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  readoutText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_700Bold',
    fontSize: 30,
    lineHeight: 35,
  },
  locationAction: {
    marginTop: 6,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  styleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: CARD,
    backgroundImage: 'linear-gradient(110deg,#164D47,#092F34)',
    borderWidth: 1,
    borderColor: '#E7C58A55',
  },
  styleThumb: { width: 40, height: 40 },
  center: { textAlign: 'center' },
  notice: { alignItems: 'center', padding: 20, gap: 8 },
  sheetBackdrop: { flex: 1, backgroundColor: '#00000066' },
  sheet: {
    backgroundColor: CARD,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#E7C58A55',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF44',
    marginBottom: 10,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sheetDone: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, backgroundColor: GREEN },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  option: { width: '33.33%', alignItems: 'center', gap: 6 },
  optionRing: { padding: 5, borderRadius: 999, borderWidth: 2, borderColor: 'transparent' },
  optionRingSelected: { borderColor: GREEN, boxShadow: '0px 0px 14px rgba(0,163,96,0.55)' },
  optionName: { fontFamily: fonts.semibold, textAlign: 'center' },
  modal: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#001A1AD9', padding: 24 },
  helpCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 22,
    backgroundColor: CARD,
    borderColor: '#E7C58A55',
    borderWidth: 1,
    padding: 22,
    gap: 14,
  },
  close: {
    alignSelf: 'flex-end',
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 20,
    backgroundColor: GREEN,
  },
});
