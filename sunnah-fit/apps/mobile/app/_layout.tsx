import 'react-native-gesture-handler';
import '../global.css';
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, useTheme } from '@/theme';
import { ToastProvider } from '@/providers/ToastProvider';
import { useAppStore } from '@/stores/useAppStore';
import { repository } from '@/repositories';
import { initializeAuth } from '@/services/authService';
import { setAnalyticsConsentProvider } from '@/services/analytics';
import { queryClient } from '@/services/queryClient';
import { ErrorState, FullScreenLoader } from '@/components/feedback/Feedback';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

setAnalyticsConsentProvider(
  () => useAppStore.getState().preferences.privacyPrefs.analytics === true,
);

function AppStack() {
  const { colors, isDark } = useTheme();
  const pathname = usePathname();
  // Immersive dark headers (photo heroes, scanner, Ramadan, welcome and paywall)
  // always need a light status bar, independent of the active theme.
  const immersiveLight =
    pathname === '/fitness' ||
    pathname.startsWith('/scanner') ||
    pathname.startsWith('/ramadan') ||
    pathname.startsWith('/welcome') ||
    pathname.startsWith('/subscription');
  return (
    <>
      <StatusBar style={isDark || immersiveLight ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
          // react-native-screens derives the iOS status bar from each screen's
          // preferred style, so keep it in sync with the active route + theme.
          statusBarStyle: isDark || immersiveLight ? 'light' : 'dark',
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="scanner/index" options={{ animation: 'fade' }} />
        <Stack.Screen name="scanner/result" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="coach/index" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="subscription/index" options={{ animation: 'slide_from_bottom', presentation: 'fullScreenModal' }} />
      </Stack>
    </>
  );
}

function Bootstrap() {
  const hydrated = useAppStore((state) => state.hydrated);
  const [fontsLoaded, fontError] = useFonts({
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [repoReady, setRepoReady] = useState(false);
  const [repoError, setRepoError] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const initRepository = useCallback(() => {
    setRepoError(false);
    setRepoReady(false);
    setAuthReady(false);
    repository
      .init()
      .then(async () => {
        setRepoReady(true);
        try {
          await initializeAuth();
        } catch {
          // Initialization always resolves to a UI-safe auth state; continue to welcome/sign-in.
        }
        setAuthReady(true);
      })
      .catch(() => setRepoError(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    initRepository();
  }, [hydrated, initRepository, retryKey]);

  const ready = (fontsLoaded || Boolean(fontError)) && hydrated && (repoReady || repoError) && (authReady || repoError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          {repoError ? (
            <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
              <ErrorState
                title="Local storage couldn’t start"
                body="Sunnah Fit could not open its local database. Your existing data was not changed."
                onRetry={() => {
                  setRetryKey((key) => key + 1);
                }}
              />
            </View>
          ) : (
            <ToastProvider>
              <QueryClientProvider client={queryClient}>
                <AppStack />
              </QueryClientProvider>
            </ToastProvider>
          )}
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  return <Bootstrap />;
}

export { FullScreenLoader };
