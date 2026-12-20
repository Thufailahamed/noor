import { CormorantGaramond_600SemiBold } from '@expo-google-fonts/cormorant-garamond';
import { NotoNaskhArabic_400Regular, NotoNaskhArabic_700Bold } from '@expo-google-fonts/noto-naskh-arabic';
import { NotoSansArabic_400Regular, NotoSansArabic_700Bold } from '@expo-google-fonts/noto-sans-arabic';
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { isRtl, setLocale, type Locale } from '@noor-together/localization';
import { ThemeProvider, ToastProvider, useTheme } from '@noor-together/ui';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { I18nManager } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { queryClient, tokenStore } from '../src/lib/api';
import { useMe } from '../src/lib/hooks';
import { useRealtime } from '../src/lib/realtime';
import { safeRoute } from '../src/lib/routes';
import { screenStatusBarStyle } from '../src/lib/status-bar';
import { useSession } from '../src/lib/state';
import { useWidgetSync } from '../src/lib/widgets';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

function App() {
  const [fontsReady, fontError] = useFonts({
    CormorantGaramond_600SemiBold, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold, NotoSansArabic_400Regular, NotoSansArabic_700Bold, NotoNaskhArabic_400Regular, NotoNaskhArabic_700Bold,
  });
  // A font that fails to load falls back to the system face rather than blocking the app.
  const ready = fontsReady || Boolean(fontError);
  const status = useSession((s) => s.status);
  const me = useMe().data;
  const locale = (me?.profile.language ?? 'en') as Locale;
  setLocale(locale);

  useEffect(() => {
    void tokenStore.get().then((tokens) => useSession.setState({ status: tokens ? 'in' : 'out' }));
  }, []);
  useEffect(() => {
    I18nManager.allowRTL(true);
    I18nManager.forceRTL(isRtl(locale));
  }, [locale]);
  useEffect(() => {
    if (ready && status !== 'loading') void SplashScreen.hideAsync();
  }, [ready, status]);

  // Invitation links: keep the code until the person is able to use it.
  const url = Linking.useURL();
  useEffect(() => {
    if (!url) return;
    const { hostname, path, queryParams } = Linking.parse(url);
    const code = queryParams?.code;
    if ((hostname === 'join' || path === 'join') && typeof code === 'string') useSession.setState({ pendingCode: code });
  }, [url]);

  // Widget taps (`noortogether://w/...`) are handled by app/w/[...path].tsx.

  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const route = safeRoute(response?.notification.request.content.data?.route);
    if (route && status === 'in') router.push(route);
  }, [response, status]);

  useRealtime(me?.couple?.id ?? null, me?.user.id ?? null);
  useWidgetSync(status === 'in' ? me?.user.id ?? null : null, me?.couple?.id ?? null);

  // Simulator review overrides never write to the user's preferences.
  const preview = __DEV__ && url ? Linking.parse(url).queryParams?.previewTheme : null;
  const previewPalette = preview === 'ocean-light' || preview === 'ocean-dark' ? 'ocean'
    : preview === 'rose-light' || preview === 'rose-dark' ? 'rose' : null;
  if (!ready) return null;
  return (
    <ThemeProvider appearance={previewPalette ? String(preview).endsWith('dark') ? 'dark' : 'light' : me?.preferences.appearance} season={me?.preferences.season} palette={previewPalette ?? me?.preferences.palette} role={me?.preferences.role}
      reduceMotion={me?.preferences.reduceMotion} haptics={me?.preferences.haptics}>
      <ToastProvider>
        <Navigator signedIn={status === 'in'} onboarded={Boolean(me?.onboardedAt)} />
      </ToastProvider>
    </ThemeProvider>
  );
}

function Navigator({ signedIn, onboarded }: { signedIn: boolean; onboarded: boolean }) {
  const { colors, scheme, reduceMotion } = useTheme();
  useEffect(() => { void SystemUI.setBackgroundColorAsync(colors.background).catch(() => {}); }, [colors.background]);
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, statusBarStyle: screenStatusBarStyle(scheme), contentStyle: { backgroundColor: colors.background }, animation: reduceMotion ? 'none' : 'slide_from_right', animationDuration: 280 }}>
        <Stack.Screen name="index" options={{ animation: reduceMotion ? 'none' : 'fade' }} />
        <Stack.Screen name="join" />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="welcome" />
          <Stack.Screen name="intro" />
          <Stack.Screen name="register" />
          <Stack.Screen name="login" />
          <Stack.Screen name="forgot" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="[module]/[screen]" />
        </Stack.Protected>
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="dev/showcase" />
          <Stack.Screen name="dev/salon" />
          <Stack.Screen name="dev/book" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
