import { t } from '@noor-together/localization';
import { BottomNav, useTheme, type NavItem } from '@noor-together/ui';
import { router, Tabs } from 'expo-router';

const tabs: NavItem[] = [
  { key: 'home', icon: 'home', label: '' }, { key: 'connect', icon: 'connect', label: '' }, { key: 'play', icon: 'play', label: '' },
  { key: 'journey', icon: 'journey', label: '' }, { key: 'profile', icon: 'profile', label: '' },
];

export default function TabsLayout() {
  const { reduceMotion } = useTheme();
  return (
    <Tabs screenOptions={{ headerShown: false, animation: reduceMotion ? 'none' : 'fade' }} tabBar={({ state }) => (
      <BottomNav items={tabs.map((x) => ({ ...x, label: t(`tabs.${x.key}`) }))} active={state.routes[state.index]!.name} onPress={(name) => router.navigate(`/${name}`)} />
    )}>
      {tabs.map((x) => <Tabs.Screen key={x.key} name={x.key} />)}
    </Tabs>
  );
}
