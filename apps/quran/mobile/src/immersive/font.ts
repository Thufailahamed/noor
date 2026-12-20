import { IMMERSIVE_NASKH_FONT, QURAN_FONT } from '@noor/quran-content';
import { useQuery } from '@tanstack/react-query';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { loadAsync } from 'expo-font';

export function useImmersiveFont(choice?: 'amiri' | 'naskh') {
  const { data } = useQuery({
    queryKey: ['immersive-naskh-font'],
    enabled: choice === 'naskh',
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    queryFn: async () => {
      // Metro bundles native font assets referenced with require().
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const asset = await Asset.fromModule(require('@noor/quran-content/fonts/NotoNaskhArabic.ttf')).downloadAsync();
      if (!asset.localUri || await new File(asset.localUri).digest('SHA-256') !== IMMERSIVE_NASKH_FONT.sha256) {
        throw new Error('The Naskh font failed its integrity check');
      }
      await loadAsync({ [IMMERSIVE_NASKH_FONT.family]: asset.localUri });
      return IMMERSIVE_NASKH_FONT.family;
    },
  });
  return choice === 'naskh' && data ? data : QURAN_FONT.family;
}
