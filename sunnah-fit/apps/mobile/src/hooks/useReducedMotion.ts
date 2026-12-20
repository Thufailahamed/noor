import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useAppStore } from '@/stores/useAppStore';

/** Respects both the in-app reduced-motion preference and the OS accessibility setting. */
export function useReducedMotion(): boolean {
  const inApp = useAppStore((state) => state.preferences.reducedMotion);
  const [systemReduce, setSystemReduce] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setSystemReduce(enabled);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setSystemReduce(enabled);
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return inApp || systemReduce;
}
