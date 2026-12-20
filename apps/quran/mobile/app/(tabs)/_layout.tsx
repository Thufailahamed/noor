import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StringKey } from '../../src/i18n';
import { useT } from '../../src/store';
import { DockedBanner } from '../../src/ads/components';
import { useTabChrome } from '../../src/tab-chrome';
import { usePalette, type IconName } from '../../src/ui';
import { waveEnabled } from '../../src/wave/flags';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

// Always labelled: the Quran first, then what grows around it. NOOR Wave sits beside it, unless its flag is off.
const TABS: Record<string, { label: StringKey; icon: IconName; active: IconName }> = {
  home: { label: 'home', icon: 'home-outline', active: 'home' },
  quran: { label: 'quran', icon: 'book-outline', active: 'book' },
  ...(waveEnabled() ? { wave: { label: 'waveTab' as const, icon: 'planet-outline' as const, active: 'planet' as const } } : null),
  journey: { label: 'tabJourney', icon: 'trail-sign-outline', active: 'trail-sign' },
  life: { label: 'tabPrayer', icon: 'moon-outline', active: 'moon' },
  learn: { label: 'learn', icon: 'school-outline', active: 'school' },
};

/**
 * Flat deep teal bar across the bottom edge with a hairline on top. On every tab but the Quran and NOOR Wave a
 * banner ad sits inside it, above the tabs. Every tab shows its label; the active tab turns mint.
 */
function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const setHeight = useTabChrome((s) => s.setHeight);
  const current = state.routes[state.index]?.name;
  const quiet = current === 'quran' || current === 'wave';
  return (
    <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <View style={styles.dock}>
        {quiet ? null : <DockedBanner />}
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom - 14, 8) }]}>
          {state.routes.map((route, index) => {
            const tab = TABS[route.name];
            if (!tab) return null;
            const focused = state.index === index;
            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            };
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                accessibilityRole="tab"
                accessibilityLabel={t(tab.label)}
                accessibilityState={{ selected: focused }}
                style={({ pressed }) => [styles.item, pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]}
              >
                <View style={styles.iconBox}>
                  <Ionicons name={focused ? tab.active : tab.icon} size={24} color={focused ? ACTIVE : MUTED} />
                </View>
                <Text numberOfLines={1} style={[styles.label, focused ? styles.labelActive : { color: MUTED }]}>
                  {t(tab.label)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const BAR = '#0C2A2F';
const ACTIVE = '#88DDC7';
const MUTED = '#A0B9BB';

export default function TabsLayout() {
  const p = usePalette();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: p.background },
      }}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="quran" />
      <Tabs.Screen name="wave" options={waveEnabled() ? undefined : { href: null }} />
      <Tabs.Screen name="journey" />
      <Tabs.Screen name="life" />
      <Tabs.Screen name="learn" />
      {/* Old address of the AI study screen, now part of Learn. */}
      <Tabs.Screen name="study" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dock: {
    backgroundColor: BAR,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  bar: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingTop: 10,
  },
  item: { flex: 1, alignItems: 'center', gap: 3 },
  iconBox: { height: 28, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.semibold, fontSize: 12.5, letterSpacing: 0.1 },
  labelActive: { fontFamily: fonts.bold, color: ACTIVE },
});
