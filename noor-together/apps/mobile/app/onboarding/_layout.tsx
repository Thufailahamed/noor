import { useTheme } from '@noor-together/ui';
import { Stack } from 'expo-router';
import { screenStatusBarStyle } from '../../src/lib/status-bar';
export default function Layout() {
  const { reduceMotion, scheme } = useTheme();
  return <Stack screenOptions={{ headerShown: false, animation: reduceMotion ? 'none' : 'default', statusBarStyle: screenStatusBarStyle(scheme) }} />;
}
