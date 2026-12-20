import {
  CormorantGaramond_700Bold,
  CormorantGaramond_500Medium_Italic,
} from '@expo-google-fonts/cormorant-garamond';
import {
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
} from '@expo-google-fonts/nunito';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { watchSync } from '../src/account';
import { cleanInterruptedDownloads } from '../src/immersive/download-jobs';
import { syncRecitations } from '../src/audio';
import { watchBilling, useSuppressSubscriptionAds } from '../src/billing';
import { watchMilestones } from '../src/journey';
import { AppOpenAds } from '../src/ads/app-open';
import { PremiumSheet } from '../src/premium-sheet';
import { countSession, startAds } from '../src/ads/service';
import { startAnalytics } from '../src/analytics/watch';
import { MiniPlayer } from '../src/mini-player';
import { useQuran } from '../src/quran';
import { RecitationProvider } from '../src/recitation';
import { PAGE_STARTS, rescheduleReminders, watchReminders } from '../src/reminders';
import { watchLocation } from '../src/life';
import { useStore } from '../src/store';
import { usePalette } from '../src/ui';
import { watchWave } from '../src/wave/lifecycle';

// Content is cached in memory only: the provider's terms forbid keeping API responses long term.
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60 * 60 * 1000, retry: 1 } },
});

/** Keeps reminders scheduled, milestones recorded and the place in step with the device while the app runs. */
function Background() {
  const quran = useQuran();
  const data = quran.data;
  useEffect(() => {
    const stopReminders = watchReminders();
    const stopMilestones = watchMilestones();
    // The place follows the device, so prayer times, alerts, the qibla and the day stay right after travel.
    const stopLocation = watchLocation();
    const stopWave = watchWave();
    return () => {
      stopReminders();
      stopMilestones();
      stopLocation();
      stopWave();
    };
  }, []);
  // Khatam portions in reminders follow the printed pages once the Quran's metadata has loaded.
  useEffect(() => {
    if (!data) return;
    PAGE_STARTS.current = data.pages;
    PAGE_STARTS.names = data.surahs.map((s) => s.nameSimple);
    void rescheduleReminders();
  }, [data]);
  return null;
}

export default function RootLayout() {
  const p = usePalette();
  const [ready, setReady] = useState(useStore.persist.hasHydrated());
  useEffect(() => useStore.persist.onFinishHydration(() => setReady(true)), []);
  useEffect(() => setReady(useStore.persist.hasHydrated()), []);
  // Saved recitations are checked for corrections when the app is opened or comes back.
  useEffect(() => {
    if (!ready) return;
    cleanInterruptedDownloads();
    void syncRecitations();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncRecitations();
    });
    return () => subscription.remove();
  }, [ready]);
  useEffect(() => (ready ? watchSync() : undefined), [ready]);
  useEffect(() => (ready ? watchBilling() : undefined), [ready]);
  useEffect(() => (ready ? startAnalytics() : undefined), [ready]);
  // Consent and the ad SDK start after saved data is read, so pacing rules see the real first open date.
  const onboarded = useStore((s) => s.onboarded);
  const suppressAds = useSuppressSubscriptionAds();
  useEffect(() => {
    if (ready) countSession();
  }, [ready]);
  useEffect(() => {
    if (ready && onboarded && !suppressAds) void startAds();
  }, [ready, onboarded, suppressAds]);
  // Interface fonts are bundled; a load error falls back to the system font rather than blocking the app.
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_700Bold,
    CormorantGaramond_500Medium_Italic,
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });

  if (!ready || (!fontsLoaded && !fontError)) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="light" />
        <Background />
        <AppOpenAds enabled={onboarded && !suppressAds} />
        <RecitationProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            statusBarStyle: 'light',
            contentStyle: { backgroundColor: p.background },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="onboarding" options={{ statusBarStyle: 'light' }} />
          {/* Going back starts only at the edge here, or turning the Wave globe would leave the tabs when a link opened them over another page. */}
          <Stack.Screen name="(tabs)" options={{ statusBarStyle: 'light', fullScreenGestureEnabled: false }} />
          <Stack.Screen name="surah/[number]" />
          <Stack.Screen name="mushaf/[page]" />
          <Stack.Screen name="library" />
          <Stack.Screen name="immersive" />
          <Stack.Screen name="collection/[id]" />
          <Stack.Screen name="reader-settings" />
          <Stack.Screen name="translations" />
          <Stack.Screen name="reciters" />
          <Stack.Screen name="tafsir" />
          <Stack.Screen name="surah-info" />
          <Stack.Screen name="search" />
          <Stack.Screen name="hifz/add" />
          <Stack.Screen name="hifz/session" />
          <Stack.Screen name="habits/index" />
          <Stack.Screen name="habits/[id]" />
          <Stack.Screen name="account" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="subscription" options={{ statusBarStyle: 'light' }} />
          <Stack.Screen name="progress" />
          <Stack.Screen name="journey/khatam" />
          <Stack.Screen name="journey/ramadan" />
          <Stack.Screen name="journey/milestones" />
          <Stack.Screen name="journey/reflections" />
          <Stack.Screen name="journey/reflection" />
          <Stack.Screen name="journey/reminders" />
          <Stack.Screen name="circles/index" />
          <Stack.Screen name="circles/new" />
          <Stack.Screen name="circles/join" />
          <Stack.Screen name="circles/[id]" />
          <Stack.Screen name="share" options={{ presentation: 'modal' }} />
          <Stack.Screen name="life/prayer" />
          <Stack.Screen name="life/alerts" />
          <Stack.Screen name="life/adhan" options={{ animation: 'fade_from_bottom', gestureEnabled: true }} />
          <Stack.Screen name="life/settings" />
          <Stack.Screen name="life/qibla" options={{ statusBarStyle: 'light', orientation: 'portrait_up' }} />
          <Stack.Screen name="life/calendar" />
          <Stack.Screen name="life/ramadan" />
          <Stack.Screen name="life/adhkar/index" />
          <Stack.Screen name="life/adhkar/[category]" />
          <Stack.Screen name="life/allah-names" />
          <Stack.Screen name="life/tasbih" options={{ statusBarStyle: 'light' }} />
          <Stack.Screen name="life/fasting" />
          <Stack.Screen name="life/resources" />
          <Stack.Screen name="wave/waves/index" />
          <Stack.Screen name="wave/waves/[id]" />
          <Stack.Screen name="wave/session" options={{ animation: 'fade' }} />
          <Stack.Screen name="wave/duas" />
          <Stack.Screen name="wave/circles/index" />
          <Stack.Screen name="wave/circles/new" />
          <Stack.Screen name="wave/circles/[id]/index" />
          <Stack.Screen name="wave/circles/[id]/members" />
          <Stack.Screen name="wave/circles/[id]/invite" />
          <Stack.Screen name="wave/circles/[id]/preferences" />
          <Stack.Screen name="wave/seasons/index" />
          <Stack.Screen name="wave/seasons/[id]" />
          <Stack.Screen name="wave/journey/index" />
          <Stack.Screen name="wave/journey/history" />
          <Stack.Screen name="wave/journey/journal" />
          <Stack.Screen name="wave/journey/period" />
          <Stack.Screen name="wave/settings/index" />
          <Stack.Screen name="wave/settings/notifications" />
          <Stack.Screen name="wave/settings/location" />
          <Stack.Screen name="wave/settings/privacy" />
          <Stack.Screen name="wave/themes" />
          <Stack.Screen name="wave/prayer/index" />
          <Stack.Screen name="wave/prayer/cities" />
          <Stack.Screen name="wave/prayer/city" />
          <Stack.Screen name="wave/prayer/tahajjud" />
          <Stack.Screen name="wave/prayer/about" />
          <Stack.Screen name="wave/prayer/settings" />
        </Stack>
        <MiniPlayer />
        {onboarded ? <PremiumSheet /> : null}
        </RecitationProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
