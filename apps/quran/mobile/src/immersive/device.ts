import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

export function useConnectionQuality() {
  const [quality, setQuality] = useState<'offline' | 'standard' | 'wifi'>('standard');
  useEffect(() => {
    if (!requireOptionalNativeModule('ExpoNetwork')) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    void import('expo-network').then((network) => {
      if (disposed) return;
      const update = (state: Awaited<ReturnType<typeof network.getNetworkStateAsync>>) => {
        if (disposed) return;
        const fast = state.type === network.NetworkStateType.WIFI || state.type === network.NetworkStateType.ETHERNET;
        setQuality(state.isConnected === false || state.isInternetReachable === false ? 'offline' : fast ? 'wifi' : 'standard');
      };
      const listener = network.addNetworkStateListener(update);
      unsubscribe = () => listener.remove();
      void network.getNetworkStateAsync().then(update).catch(() => undefined);
    }).catch(() => undefined);
    return () => { disposed = true; unsubscribe?.(); };
  }, []);
  return quality;
}

/** Dim only while Sleep is on screen. Restore the user's brightness on blur or backgrounding. */
export function useSleepBrightness(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !requireOptionalNativeModule('ExpoBrightness')) return;
    let previous: number | undefined;
    let disposed = false;
    let queue = Promise.resolve();
    const apply = (dim: boolean) => {
      queue = queue.then(async () => {
        const brightness = await import('expo-brightness');
        if (dim && !disposed && previous === undefined) {
          const original = await brightness.getBrightnessAsync();
          previous = original;
          if (!disposed) await brightness.setBrightnessAsync(Math.min(original, 0.12));
        } else if (!dim && previous !== undefined) {
          const original = previous;
          previous = undefined;
          if (Platform.OS === 'android') await brightness.restoreSystemBrightnessAsync();
          else await brightness.setBrightnessAsync(original);
        }
      }).catch(() => undefined);
    };
    if (AppState.currentState === 'active') apply(true);
    const subscription = AppState.addEventListener('change', (next) => apply(next === 'active'));
    return () => { disposed = true; subscription.remove(); apply(false); };
  }, [enabled]);
}
