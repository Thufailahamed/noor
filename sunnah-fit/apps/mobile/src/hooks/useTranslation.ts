import { useMemo } from 'react';
import {
  getDirection,
  getLocaleTag,
  translate,
  type TranslationKey,
} from '@sunnahfit/shared';
import { useAppStore } from '@/stores/useAppStore';

export function useTranslation() {
  const language = useAppStore((state) => state.preferences.language);
  return useMemo(() => {
    const localeTag = getLocaleTag(language);
    return {
      language,
      localeTag,
      direction: getDirection(language),
      isRTL: getDirection(language) === 'rtl',
      t: (key: TranslationKey, params?: Record<string, string | number>) => translate(language, key, params),
    };
  }, [language]);
}
