import { motion, radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Panorama } from './artwork';
import { Illustration, type IllustrationName } from './illustrations';
import { Button, Icon, Row, Stack, Text } from './primitives';
import { useTheme } from './theme';

const iconToArt: Record<string, IllustrationName> = {
  'images-outline': 'memories', 'image-outline': 'memories', 'git-commit-outline': 'memories', 'film-outline': 'memories', 'heart-circle-outline': 'celebrate',
  'flag-outline': 'goals', 'cloud-outline': 'goals', 'wallet-outline': 'goals', 'checkbox-outline': 'goals', 'people-outline': 'pairing',
  'calendar-outline': 'calendar', 'restaurant-outline': 'calendar', 'mail-outline': 'mail', 'flower-outline': 'mail', 'hand-left-outline': 'mail',
  'lock-closed-outline': 'secure', 'hourglass-outline': 'waiting', 'notifications-outline': 'notifications', 'moon-outline': 'deen',
  'book-outline': 'deen', 'headset-outline': 'deen', 'sparkles-outline': 'deen', 'shield-checkmark-outline': 'deen', 'gift-outline': 'celebrate',
  'leaf-outline': 'grow', 'airplane-outline': 'deen', 'school-outline': 'learn', 'document-text-outline': 'learn', 'library-outline': 'learn',
  'stats-chart-outline': 'learn', 'ribbon-outline': 'celebrate', 'paw-outline': 'pets', 'cloud-offline-outline': 'offline',
  'game-controller-outline': 'play', 'trophy-outline': 'celebrate', 'paper-plane-outline': 'mail', 'time-outline': 'waiting',
  'bookmark-outline': 'empty', 'bag-outline': 'premium', 'pricetag-outline': 'premium', 'receipt-outline': 'premium', 'refresh-outline': 'premium',
  'chatbubble-ellipses-outline': 'discover', 'heart-outline': 'together', 'cube-outline': 'empty', 'albums-outline': 'memories',
  'pulse-outline': 'notifications', 'home': 'together', 'heart': 'celebrate', 'close-circle-outline': 'waiting',
};

/** An empty state says what this place is for and what to do next. */
export function EmptyState({ icon = 'sparkles-outline', art, title, body, actionLabel, onAction, secondaryLabel, onSecondary, compact }: {
  icon?: string; art?: IllustrationName; title: string; body?: string; actionLabel?: string; onAction?: () => void;
  secondaryLabel?: string; onSecondary?: () => void; compact?: boolean;
}) {
  const name = art ?? iconToArt[icon] ?? 'empty';
  return (
    <Stack gap={space.sm} style={[styles.state, compact && { paddingVertical: space.md }]}>
      {!compact && (name === 'memories' || name === 'mail' || name === 'goals' || name === 'pairing' || name === 'celebrate' || name === 'deen' || name === 'premium')
        ? <Panorama name={name === 'goals' ? 'future' : name === 'pairing' || name === 'celebrate' ? 'together' : name} />
        : <Illustration name={name} width={compact ? 120 : 164} />}
      <Text variant="heading" center>{title}</Text>
      {body ? <Text muted center style={styles.body}>{body}</Text> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} style={styles.action} /> : null}
      {secondaryLabel && onSecondary ? <Button label={secondaryLabel} variant="tertiary" onPress={onSecondary} style={styles.action} /> : null}
    </Stack>
  );
}

export const ErrorState = ({ message, onRetry, offline }: { message: string; onRetry?: () => void; offline?: boolean }) => (
  <EmptyState art={offline ? 'offline' : 'error'} title={t(offline ? 'errors.offlineTitle' : 'errors.title')} body={message}
    actionLabel={onRetry ? t('common.retry') : undefined} onAction={onRetry} />
);

/** One shimmering block. Compose blocks to match the layout that is loading. */
export function Skeleton({ height = 80, width = '100%', round }: { height?: number; width?: DimensionValue; round?: boolean }) {
  const { colors, reduceMotion } = useTheme();
  const opacity = useSharedValue(1);
  useEffect(() => { opacity.value = reduceMotion ? 1 : withRepeat(withTiming(0.5, { duration: 900 }), -1, true); }, [opacity, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ height, width, borderRadius: round ? radius.pill : radius.md, backgroundColor: colors.surfaceMuted }, style]} />;
}

export type SkeletonLayout = 'list' | 'cards' | 'hero' | 'home' | 'grid';
/** Skeletons shaped like the screen they stand in for. */
export function Loading({ layout = 'hero' }: { layout?: SkeletonLayout }) {
  const { reduceMotion } = useTheme();
  const row = (i: number) => (
    <Row key={i} gap={space.sm}>
      <Skeleton height={40} width={40} round />
      <Stack gap={6} style={{ flex: 1 }}><Skeleton height={14} width="70%" /><Skeleton height={12} width="45%" /></Stack>
    </Row>
  );
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t('common.loading')}>
      <Animated.View entering={reduceMotion ? undefined : FadeIn.delay(motion.micro)}>
        {layout === 'list' ? <Stack>{[0, 1, 2, 3, 4].map(row)}</Stack>
          : layout === 'grid' ? <Row wrap gap={space.sm}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ width: '48%' }}><Skeleton height={150} /></View>)}</Row>
          : layout === 'home' ? <Stack><Skeleton height={20} width="50%" /><Skeleton height={300} /><Row gap={space.xs}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1 }}><Skeleton height={56} /></View>)}</Row></Stack>
          : layout === 'cards' ? <Stack><Skeleton height={120} /><Skeleton height={120} /><Skeleton height={120} /></Stack>
          : <Stack><Skeleton height={180} /><Skeleton height={18} width="60%" /><Skeleton height={14} width="85%" />{[0, 1].map(row)}</Stack>}
      </Animated.View>
    </View>
  );
}

export function OfflineBanner({ visible }: { visible: boolean }) {
  const { colors } = useTheme();
  if (!visible) return null;
  return (
    <Row accessibilityRole="alert" style={[styles.banner, { backgroundColor: colors.rewardSoft }]}>
      <Icon name="cloud-offline-outline" size={16} color={colors.reward} />
      <Text variant="small" weight="medium" color={colors.reward} style={{ flex: 1 }}>{t('common.offline')}</Text>
    </Row>
  );
}

/** Honest status for a screen whose feature is not built yet. */
export function DevelopmentNote({ title, body }: { title?: string; body?: string }) {
  const { colors } = useTheme();
  if (!title && !body) return (
    <Row gap={space.xs} accessibilityRole="text">
      <Icon name="time-outline" color={colors.warning} size={16} />
      <Text variant="caption" color={colors.warning} style={{ flex: 1 }}>{t('common.inDevelopment')} · {t('common.preview')}</Text>
    </Row>
  );
  return (
    <Row align="flex-start" style={[styles.note, { backgroundColor: colors.rewardSoft }]} accessibilityRole="text">
      <Icon name="construct-outline" size={18} color={colors.reward} />
      <Stack gap={2} style={{ flex: 1 }}>
        <Text variant="small" weight="semibold" color={colors.reward}>{title ?? t('common.inDevelopment')}</Text>
        <Text variant="small" color={colors.reward}>{body ?? t('common.preview')}</Text>
      </Stack>
    </Row>
  );
}

export function PermissionPrompt({ title, body, allowLabel, laterLabel, onAllow, onLater, art = 'notifications', loading }: {
  title: string; body: string; allowLabel: string; laterLabel: string; onAllow: () => void; onLater: () => void; art?: IllustrationName; loading?: boolean;
}) {
  return (
    <Stack gap={space.md} style={{ alignItems: 'stretch' }}>
      <Illustration name={art} width={220} />
      <Text variant="headline" center>{title}</Text>
      <Text muted center>{body}</Text>
      <Button label={allowLabel} onPress={onAllow} loading={loading} />
      <Button label={laterLabel} variant="tertiary" onPress={onLater} />
    </Stack>
  );
}

/** Frames artwork (for example the shared room) on the stage colour. */
export function IllustrationFrame({ children, label, height = 240, radius: r = radius.xl }: { children: ReactNode; label: string; height?: number; radius?: number }) {
  const { colors } = useTheme();
  return <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ height, borderRadius: r, overflow: 'hidden', backgroundColor: colors.stage, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
}

const styles = StyleSheet.create({
  state: { alignItems: 'center', paddingVertical: space.xl, paddingHorizontal: space.md },
  body: { maxWidth: 340 },
  action: { alignSelf: 'stretch', marginTop: space.xs },
  banner: { paddingHorizontal: space.gutter, paddingVertical: space.xs },
  note: { borderRadius: radius.md, padding: space.sm, gap: space.sm },
});
