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
import { goldBackground, usePalette, type IconName } from '../../src/ui';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

// Five places, always labelled: the Quran first, then what grows around it.
const TABS: Record<string, { label: StringKey; icon: IconName; active: IconName }> = {
  home: { label: 'home', icon: 'home-outline', active: 'home' },
  quran: { label: 'quran', icon: 'book-outline', active: 'book' },
  journey: { label: 'tabJourney', icon: 'trail-sign-outline', active: 'trail-sign' },
  life: { label: 'tabPrayer', icon: 'moon-outline', active: 'moon' },
  learn: { label: 'learn', icon: 'school-outline', active: 'school' },
};

/**
 * Docked emerald sheet across the bottom edge, its top corners rounded. On every tab but the Quran a banner ad
 * sits inside it, above the tabs. Every tab shows its label; the active icon sits in a gold pill.
 */
function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const setHeight = useTabChrome((s) => s.setHeight);
  const onQuran = state.routes[state.index]?.name === 'quran';
  return (
    <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={{ backgroundColor: p.background }}>
      <View style={styles.dock}>
        <View style={styles.sheen} pointerEvents="none" />
        {onQuran ? null : <DockedBanner />}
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
                <View style={[styles.pill, focused && styles.pillActive]}>
                  <Ionicons name={focused ? tab.active : tab.icon} size={21} color={focused ? INK : MUTED} />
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

const GOLD = '#E8CF9C';
const INK = '#1A1307';
const MUTED = 'rgba(229, 208, 172, 0.58)';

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
    overflow: 'hidden',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: '#0B231A',
    backgroundImage: 'linear-gradient(180deg, #0F2E22 0%, #0A2018 45%, #061510 100%)',
    borderTopWidth: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.22)',
    boxShadow: '0px -10px 28px rgba(10, 49, 39, 0.16)',
  },
  // A faint gold glow along the top edge.
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundImage: 'radial-gradient(ellipse at 50% 0%, rgba(229, 208, 172, 0.14) 0%, rgba(229, 208, 172, 0) 70%)',
  },
  bar: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingTop: 10,
  },
  item: { flex: 1, alignItems: 'center', gap: 4 },
  pill: { width: 58, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pillActive: {
    backgroundColor: '#C69C58',
    backgroundImage: goldBackground,
    boxShadow: '0px 4px 12px rgba(198, 156, 88, 0.35), inset 0px 1px 0px rgba(255, 255, 255, 0.35)',
  },
  label: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 0.1 },
  labelActive: { fontFamily: fonts.extrabold, color: GOLD },
});
