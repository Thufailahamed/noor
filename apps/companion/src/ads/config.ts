import { Platform } from 'react-native';
import { TestIds } from 'react-native-google-mobile-ads';

/**
 * Ad unit ids. Development builds, and release builds without EXPO_PUBLIC_ADMOB_LIVE=1, serve Google's test
 * ads, so a real unit is never tapped while testing. Real ids come from the environment (see .env.example).
 */
function unit(name: 'BANNER' | 'INTERSTITIAL' | 'REWARDED' | 'NATIVE' | 'APP_OPEN', ios?: string, android?: string): string {
  const live = !__DEV__ && process.env.EXPO_PUBLIC_ADMOB_LIVE === '1';
  const id = Platform.OS === 'ios' ? ios : android;
  return live && id ? id : TestIds[name];
}

export const AD_UNITS = {
  native: unit('NATIVE', process.env.EXPO_PUBLIC_ADMOB_IOS_NATIVE, process.env.EXPO_PUBLIC_ADMOB_ANDROID_NATIVE),
  // Home's second card has its own unit, so its reach and price are measured apart from the mid-page card.
  nativeHomeLower: unit(
    'NATIVE',
    process.env.EXPO_PUBLIC_ADMOB_IOS_NATIVE_HOME_LOWER,
    process.env.EXPO_PUBLIC_ADMOB_ANDROID_NATIVE_HOME_LOWER,
  ),
  banner: unit('BANNER', process.env.EXPO_PUBLIC_ADMOB_IOS_BANNER, process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER),
  interstitial: unit(
    'INTERSTITIAL',
    process.env.EXPO_PUBLIC_ADMOB_IOS_INTERSTITIAL,
    process.env.EXPO_PUBLIC_ADMOB_ANDROID_INTERSTITIAL,
  ),
  appOpen: unit('APP_OPEN', process.env.EXPO_PUBLIC_ADMOB_IOS_APP_OPEN, process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_OPEN),
  rewarded: unit('REWARDED', process.env.EXPO_PUBLIC_ADMOB_IOS_REWARDED, process.env.EXPO_PUBLIC_ADMOB_ANDROID_REWARDED),
};
