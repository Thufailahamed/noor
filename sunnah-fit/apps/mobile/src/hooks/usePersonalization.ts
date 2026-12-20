import { useMemo } from 'react';
import { buildPersonalizationFromRecords } from '@sunnahfit/personalization';
import type { PersonalizationContext } from '@sunnahfit/personalization';
import { useAppStore } from '@/stores/useAppStore';

/** Deterministic personalization context derived from the signed-in profile, preferences and onboarding. */
export function usePersonalizationContext(): PersonalizationContext {
  const profile = useAppStore((state) => state.profile);
  const preferences = useAppStore((state) => state.preferences);
  const goals = useAppStore((state) => state.goals);
  const onboarding = useAppStore((state) => state.onboarding);
  return useMemo(
    () =>
      buildPersonalizationFromRecords({
        profile,
        appPreferences: preferences,
        goals,
        onboarding,
      }),
    [goals, onboarding, preferences, profile],
  );
}
