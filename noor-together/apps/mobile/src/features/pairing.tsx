/** Pieces of the pairing moment: both spouses, the thread between them, the code and its QR, and the celebration. */
import { motion, radius, space, type SpouseRole } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Avatar, Icon, Illustration, Row, Stack, Text, useTheme } from '@noor-together/ui';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
// The core encoder is plain JavaScript with no Node or DOM dependency.
import { create as createQr } from 'qrcode/lib/core/qrcode';

/** Both avatars and a thread between them. While waiting the empty seat breathes; when joined a heart appears. */
export function PairingStage({ me, partner, myRole, partnerRole, joined }: { me: string; partner: string | null; myRole?: SpouseRole | null; partnerRole?: SpouseRole | null; joined: boolean }) {
  const { colors, reduceMotion } = useTheme();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (joined || reduceMotion) { pulse.value = 1; return; }
    pulse.value = withRepeat(withSequence(withTiming(1.08, { duration: 1100, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) })), -1);
  }, [joined, reduceMotion, pulse]);
  const seat = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const size = 84;
  return (
    <View style={styles.stage} accessible accessibilityLabel={joined && partner ? t('pairing.joinedLabel', { me, partner }) : t('pairing.waitingLabel', { me })}>
      <Stack gap={space.xs} style={styles.person}>
        <Avatar name={me} size={size} role={myRole} />
        <Text variant="small" weight="semibold" numberOfLines={1}>{me}</Text>
      </Stack>
      <View style={styles.thread}>
        <Svg width="100%" height={40} viewBox="0 0 100 40" preserveAspectRatio="none">
          <Path d="M0 20 Q50 -4 100 20" stroke={joined ? colors.primary : colors.borderStrong} strokeWidth={2.5} strokeDasharray={joined ? undefined : '4 6'} fill="none" strokeLinecap="round" />
        </Svg>
        {joined ? (
          <Animated.View entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)} style={[styles.heart, { backgroundColor: colors.surface, borderColor: colors.primarySoft }]}>
            <Icon name="heart" size={20} color={colors.primary} />
          </Animated.View>
        ) : null}
      </View>
      <Stack gap={space.xs} style={styles.person}>
        {partner ? <Avatar name={partner} size={size} role={partnerRole} tone="accentSoft" /> : (
          <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }, seat]}>
            <Icon name="person-add-outline" size={30} color={colors.primaryText} />
          </Animated.View>
        )}
        <Text variant="small" weight="semibold" muted={!partner} numberOfLines={1}>{partner ?? t('common.spouse')}</Text>
      </Stack>
    </View>
  );
}

/** The invitation code, set in two groups for reading aloud. */
export function CodeDisplay({ code }: { code: string }) {
  const { colors } = useTheme();
  const groups = code.length === 10 ? [code.slice(0, 5), code.slice(5)] : [code];
  return (
    <Row gap={space.sm} style={{ justifyContent: 'center' }} accessible accessibilityLabel={t('pairing.codeLabel', { code: code.split('').join(' ') })}>
      {groups.map((g) => (
        <View key={g} style={[styles.codeGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text variant="headline" selectable style={{ letterSpacing: 4, fontVariant: ['tabular-nums'] }}>{g}</Text>
        </View>
      ))}
    </Row>
  );
}

/** A QR code drawn as SVG. Shown only while the code itself is on screen, so it reveals nothing more. */
export function QrCode({ value, size = 168 }: { value: string; size?: number }) {
  const { colors } = useTheme();
  const qr = useMemo(() => createQr(value, { errorCorrectionLevel: 'M' }), [value]);
  const n = qr.modules.size;
  const quiet = 2;
  const cells: string[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(y, x)) cells.push(`M${x + quiet} ${y + quiet}h1v1h-1z`);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('pairing.qrLabel')} style={[styles.qr, { backgroundColor: '#FFFFFF', borderColor: colors.border }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${n + quiet * 2} ${n + quiet * 2}`}>
        <Rect width={n + quiet * 2} height={n + quiet * 2} fill="#FFFFFF" />
        <Path d={cells.join('')} fill="#111827" />
      </Svg>
    </View>
  );
}

/** A short, one-time celebration. Disabled entirely when reduce motion is on. */
export function Celebration() {
  const { reduceMotion } = useTheme();
  const lift = useSharedValue(0);
  useEffect(() => { if (!reduceMotion) lift.value = withDelay(motion.micro, withSpring(1, motion.springGentle)); }, [lift, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: reduceMotion ? 1 : lift.value, transform: [{ translateY: (1 - lift.value) * 16 }, { scale: 0.9 + lift.value * 0.1 }] }));
  return (
    <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.large)} style={reduceMotion ? undefined : style}>
      <Illustration name="celebrate" width={220} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: space.md },
  person: { alignItems: 'center', width: 110 },
  thread: { flex: 1, maxWidth: 120, height: 40, justifyContent: 'center', alignItems: 'center', marginBottom: 28 },
  heart: { position: 'absolute', width: 38, height: 38, borderRadius: 19, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  codeGroup: { borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: space.md, paddingVertical: space.sm },
  qr: { padding: space.xs, borderRadius: radius.lg, borderWidth: 1, alignSelf: 'center' },
});
