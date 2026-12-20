/** Wraps every Wave route: its palette, its status bar, and the way out when its feature is off in this build. */
import { Redirect, Stack, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentType } from 'react';
import { View } from 'react-native';
import { PaletteContext } from '../ui';
import { waveEnabled, type WaveFlag } from './flags';
import { useWaveHydrated } from './hooks';
import { wave, wavePalette } from './tokens';

export function waveScreen(Component: ComponentType, flag: WaveFlag = 'wave') {
  return function WaveRoute() {
    const ready = useWaveHydrated();
    const focused = useIsFocused();
    if (!waveEnabled(flag)) return <Redirect href={flag !== 'wave' && waveEnabled() ? '/wave' : '/home'} />;
    return (
      <PaletteContext.Provider value={wavePalette}>
        {focused ? <StatusBar style="light" /> : null}
        <Stack.Screen options={{ statusBarStyle: 'light', contentStyle: { backgroundColor: wave.space } }} />
        {ready ? <Component /> : <View style={{ flex: 1, backgroundColor: wave.space }} />}
      </PaletteContext.Provider>
    );
  };
}
