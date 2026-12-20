import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChartNoAxesColumnIncreasing,
  Dumbbell,
  Home,
  ScanLine,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { useHaptics } from '@/hooks/useHaptics';
import { useTranslation } from '@/hooks/useTranslation';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface TabRoute {
  key: string;
  name: string;
}

export interface PremiumTabBarProps {
  state: { index: number; routes: TabRoute[] };
  navigateToTab: (routeKey: string) => void;
  insets: { bottom: number };
}

interface Destination {
  name: string;
  labelKey: 'tabs.home' | 'tabs.nutrition' | 'tabs.fitness' | 'tabs.progress';
  icon: LucideIcon;
}

const DESTINATIONS: Destination[] = [
  { name: 'home', labelKey: 'tabs.home', icon: Home },
  { name: 'nutrition', labelKey: 'tabs.nutrition', icon: Utensils },
  { name: 'fitness', labelKey: 'tabs.fitness', icon: Dumbbell },
  { name: 'progress', labelKey: 'tabs.progress', icon: ChartNoAxesColumnIncreasing },
];

function TabButton({
  destination,
  active,
  onPress,
}: {
  destination: Destination;
  active: boolean;
  onPress: () => void;
}) {
  const { colors, isDark, isRamadan } = useTheme();
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    progress.value = reducedMotion ? (active ? 1 : 0) : withTiming(active ? 1 : 0, { duration: 180 });
  }, [active, progress, reducedMotion]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + progress.value * 0.07 }, { translateY: -progress.value * 1.5 }],
  }));

  const activeColor = isRamadan ? colors.accent : isDark ? colors.primary : colors.primary;
  const inactiveColor = colors.textMuted;

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={t(destination.labelKey)}
      accessibilityState={{ selected: active }}
      style={styles.tab}
      pressedScale={0.94}
    >
      <Animated.View style={[styles.iconWrap, iconStyle]}>
        <AppIcon
          icon={destination.icon}
          size={22}
          color={active ? activeColor : inactiveColor}
          strokeWidth={active ? 2.3 : 1.8}
        />
      </Animated.View>
      <AppText
        variant="caption"
        weight={active ? 'bold' : 'medium'}
        color={active ? activeColor : inactiveColor}
        style={{ fontSize: 11, lineHeight: 14, marginTop: 3 }}
        numberOfLines={1}
      >
        {t(destination.labelKey)}
      </AppText>
    </PressableScale>
  );
}

/**
 * Five-destination bottom bar. The centre Scan action is a raised deep-emerald
 * circle that opens the full-screen scanner outside the tab navigator, so the
 * bar is hidden during camera, workout, coach and auth experiences.
 */
export function PremiumTabBar({ state, navigateToTab, insets }: PremiumTabBarProps) {
  const { colors, spacing, radii, elevation, isDark, isRamadan } = useTheme();
  const router = useRouter();
  const haptics = useHaptics();
  const { t } = useTranslation();
  const activeRouteName = state.routes[state.index]?.name;
  const bottomInset = Math.max(insets.bottom, spacing[2]);

  const renderTab = (destination: Destination) => {
    const route = state.routes.find((item) => item.name === destination.name);
    if (!route) return null;
    return (
      <TabButton
        key={destination.name}
        destination={destination}
        active={activeRouteName === destination.name}
        onPress={() => {
          if (activeRouteName !== destination.name) haptics.selection();
          navigateToTab(route.key);
        }}
      />
    );
  };

  const scanBackground = isDark && !isRamadan ? colors.primary : colors.deepEmerald;
  const scanIcon = isDark && !isRamadan ? colors.onPrimary : '#FFFFFF';

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: bottomInset,
          height: 70 + bottomInset,
          shadowColor: colors.shadow,
          ...elevation.nav,
        },
      ]}
    >
      {renderTab(DESTINATIONS[0]!)}
      {renderTab(DESTINATIONS[1]!)}
      <View style={styles.scanSlot}>
        <PressableScale
          onPress={() => {
            haptics.medium();
            router.push('/scanner');
          }}
          accessibilityRole="button"
          accessibilityLabel={t('tabs.scan')}
          pressedScale={0.92}
          style={[
            styles.scanButton,
            {
              backgroundColor: scanBackground,
              borderRadius: radii.pill,
              borderColor: colors.surface,
              shadowColor: colors.shadow,
              ...elevation.raised,
            },
          ]}
        >
          <AppIcon icon={ScanLine} size={28} color={scanIcon} strokeWidth={2.1} />
        </PressableScale>
        <AppText
          variant="caption"
          weight="medium"
          color={colors.textMuted}
          style={{ fontSize: 11, lineHeight: 14, marginTop: 5 }}
        >
          {t('tabs.scan')}
        </AppText>
      </View>
      {renderTab(DESTINATIONS[2]!)}
      {renderTab(DESTINATIONS[3]!)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', minHeight: 54, paddingBottom: 2 },
  iconWrap: { height: 26, alignItems: 'center', justifyContent: 'center' },
  scanSlot: { width: 76, alignItems: 'center', justifyContent: 'flex-end' },
  scanButton: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -28,
    borderWidth: 3,
  },
});
