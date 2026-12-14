/** Offline Quran: read from files bundled in the app, checked before use. No network involved. */
import { QURAN_FONT, TANZIL, parseTanzilMetadata, parseTanzilText, searchIndex } from '@noor/quran-content';
import { useQuery } from '@tanstack/react-query';
import { Asset } from 'expo-asset';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { File } from 'expo-file-system';
import { loadAsync } from 'expo-font';

async function readVerified(module: number, sha256: string): Promise<string> {
  const asset = await Asset.fromModule(module).downloadAsync();
  const content = await new File(asset.localUri!).text();
  const actual = await digestStringAsync(CryptoDigestAlgorithm.SHA256, content);
  if (actual !== sha256) throw new Error('Quran file failed its integrity check');
  return content;
}

async function load() {
  // Metro only bundles assets referenced through require().
  /* eslint-disable @typescript-eslint/no-require-imports */
  // The text is never shown in a fallback font: a font failure fails the whole load.
  const [text, metadata] = await Promise.all([
    readVerified(require('@noor/quran-content/data/quran-uthmani.txt'), TANZIL.textSha256),
    // Bundle XML as raw text so Android preserves the bytes for the integrity check.
    readVerified(require('@noor/quran-content/data/quran-data.xml.txt'), TANZIL.metadataSha256),
    loadAsync({
      [QURAN_FONT.family]: require('@noor/quran-content/fonts/AmiriQuran.ttf'),
    }),
  ]);
  return { verses: parseTanzilText(text), ...parseTanzilMetadata(metadata) };
}

export const useQuran = () =>
  useQuery({
    queryKey: ['quran'],
    queryFn: load,
    staleTime: Infinity,
    gcTime: Infinity,
    // Local files: must run without a connection.
    networkMode: 'always',
  });

/** Arabic in ordinary spelling, for matching only. Loaded when search is first opened. */
export const useArabicSearchIndex = () =>
  useQuery({
    queryKey: ['quran-search'],
    queryFn: async () => {
      const text = await readVerified(require('@noor/quran-content/data/quran-simple-clean.txt'), TANZIL.searchTextSha256);
      return searchIndex(parseTanzilText(text));
    },
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
  });
