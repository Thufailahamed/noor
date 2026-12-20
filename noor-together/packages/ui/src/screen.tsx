import { Atmosphere } from './atmosphere';
import { elevation, iconSize, maxContentWidth, motion, radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { I18nManager, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandIcon, type BrandIconName } from './icons';
import { Appear, IconButton, Row, Stack, Text } from './primitives';
import { OfflineBanner } from './states';
import { useTheme } from './theme';

const ScrollLockContext = createContext<(locked: boolean) => void>(() => undefined);
/** Lets a drawing surface stop the page from scrolling while a finger is down on it. */
export const useScrollLock = () => useContext(ScrollLockContext);

/**
 * The screen container every route uses. Handles safe areas, keyboard, pull to refresh, offline notice and the
 * maximum content width on tablets.
 */
export function Screen({ title, subtitle, eyebrow, onBack, action, offline, children, footer, onRefresh, refreshing = false, padded = true, scroll = true, header, contentStyle, background }: {
  title?: string; subtitle?: string; eyebrow?: string; onBack?: () => void; action?: ReactNode; offline?: boolean; children: ReactNode; footer?: ReactNode;
  onRefresh?: () => void; refreshing?: boolean; padded?: boolean; scroll?: boolean; header?: ReactNode; contentStyle?: StyleProp<ViewStyle>; background?: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [locked, setLocked] = useState(false);
  const heading = title ? (
    <Appear><Stack gap={6}>
      {eyebrow ? <Text variant="label" color={colors.primaryText}>{eyebrow}</Text> : null}
      <Text variant="title">{title}</Text>
      {subtitle ? <Text muted>{subtitle}</Text> : null}
    </Stack></Appear>
  ) : null;
  const body = (
    <>
      {header}
      {heading}
      {children}
    </>
  );
  const content = [styles.content, !padded && styles.flush, contentStyle];
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: background ?? colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {!background && <Atmosphere />}
      <View style={{ paddingTop: insets.top }}><OfflineBanner visible={Boolean(offline)} /></View>
      {onBack || action ? (
        <Row style={styles.header}>
          {onBack ? <IconButton icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} variant="filled" size={44} label={t('common.back')} onPress={onBack} /> : null}
          <View style={{ flex: 1 }} />
          {action}
        </Row>
      ) : null}
      {scroll ? (
        <ScrollView {...(Platform.OS === 'ios' ? { canCancelContentTouches: !locked } : { scrollEnabled: !locked })} contentContainerStyle={content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}>
          <ScrollLockContext.Provider value={setLocked}>{body}</ScrollLockContext.Provider>
        </ScrollView>
      ) : <View style={[content, { flex: 1 }]}>{body}</View>}
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + space.sm, backgroundColor: background ?? colors.background }]}><View style={styles.footerInner}>{footer}</View></View> : null}
    </KeyboardAvoidingView>
  );
}

export interface NavItem { key: string; label: string; icon: BrandIconName | (string & {}) }

function NavButton({ item, on, onPress }: { item: NavItem; on: boolean; onPress: () => void }) {
  const { colors, feedback, reduceMotion } = useTheme();
  const scale = useSharedValue(1);
  const pill = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    pill.value = reduceMotion ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: motion.standard });
    if (on && !reduceMotion) scale.value = withSpring(1, motion.spring, () => undefined);
  }, [on, pill, scale, reduceMotion]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -2 * pill.value }, { scale: scale.value * (1 + pill.value * 0.05) }] }));
  const pillStyle = useAnimatedStyle(() => ({ opacity: pill.value, transform: [{ scaleX: 0.6 + pill.value * 0.4 }] }));
  const color = on ? colors.textOnPrimary : colors.textMuted;
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={item.label}
      onPressIn={() => { if (!reduceMotion) scale.value = withSpring(0.88, motion.spring); }}
      onPressOut={() => { scale.value = withSpring(1, motion.spring); }}
      onPress={() => { if (!on) feedback.select(); onPress(); }} style={styles.navItem}>
      <View style={styles.navIconWrap}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.navPill, { backgroundColor: colors.action }, pillStyle]} />
        <Animated.View style={iconStyle}>
          <BrandIcon name={item.icon as BrandIconName} color={color} filled={on} cutout={colors.action} size={iconSize.tab} />
        </Animated.View>
      </View>
      <Text variant="caption" weight={on ? 'bold' : 'medium'} color={on ? colors.primaryText : colors.textMuted} numberOfLines={1} maxFontSizeMultiplier={1.3}>{item.label}</Text>
    </Pressable>
  );
}

/** The five-tab bar. Docked, not floating, so it never covers content. */
export function BottomNav({ items, active, onPress }: { items: NavItem[]; active: string; onPress: (key: string) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={[styles.nav, elevation.low, { shadowColor: colors.shadow, shadowOffset: { width: 0, height: -4 }, backgroundColor: colors.surfaceRaised, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, space.xs) }]}>
      {items.map((item) => <NavButton key={item.key} item={item} on={item.key === active} onPress={() => onPress(item.key)} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingTop: space.xxs, minHeight: 48 },
  content: { paddingHorizontal: space.gutter, paddingTop: space.sm, gap: space.lg, paddingBottom: space.xxl, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
  flush: { paddingHorizontal: 0, maxWidth: undefined },
  footer: { paddingHorizontal: space.gutter, paddingTop: space.sm },
  footerInner: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', gap: space.xs },
  nav: { flexDirection: 'row', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, paddingTop: space.sm },
  navItem: { flex: 1, alignItems: 'center', gap: 2, minHeight: 50 },
  navIconWrap: { width: 48, height: 34, alignItems: 'center', justifyContent: 'center' },
  navPill: { borderRadius: radius.pill },
});
