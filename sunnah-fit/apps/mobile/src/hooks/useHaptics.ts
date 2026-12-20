import * as Haptics from 'expo-haptics';
import { useAppStore } from '@/stores/useAppStore';

/** Haptics wrapper that respects the user's in-app preference and never throws. */
export function useHaptics() {
  const enabled = useAppStore((state) => state.preferences.hapticsEnabled);

  const safe = async (run: () => Promise<void>) => {
    if (!enabled) return;
    try {
      await run();
    } catch {
      // Haptics are best-effort (simulators and web may not support them).
    }
  };

  return {
    light: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
    medium: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
    heavy: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
    selection: () => safe(() => Haptics.selectionAsync()),
    success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
    warning: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
    error: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  };
}
