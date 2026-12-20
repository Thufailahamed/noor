import { PaletteContext } from '../../src/ui';
import { paper } from '../../src/reading-theme';
import { Stack } from 'expo-router';

export default function ImmersiveLayout() {
  return (
    <PaletteContext.Provider value={paper}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#061F24' },
          statusBarStyle: 'light',
        }}
      >
        <Stack.Screen name="player" options={{ orientation: 'portrait_up' }} />
      </Stack>
    </PaletteContext.Provider>
  );
}
