import { immersiveTheme, type ImmersiveTheme, type ThemeCollection } from '@noor/quran-content';
import { useEffect, useMemo } from 'react';
import { deleteThemeAsset } from './media';
import { useImmersive } from './preferences';
import { useQuery } from '@tanstack/react-query';
import { API_URL } from '../config';

export const collections: Record<ThemeCollection, string> = {
  islamic: 'Islamic atmosphere',
  nature: 'Nature',
  ocean: 'Ocean',
  universe: 'Universe',
  atmospheric: 'Atmospheric',
  minimal: 'Minimal',
};

export interface Theme {
  id: string;
  name: string;
  collection: ThemeCollection;
  tone: string;
  image?: number;
  /** Bundled silent loop played behind the text; `image` is its first frame, shown while loading or with reduced motion. */
  video?: number;
  remote?: ImmersiveTheme;
}

export const builtInThemes: Theme[] = [
  // The bitmap assets are original NOOR artwork. See assets/immersive/licenses.json.
  /* eslint-disable @typescript-eslint/no-require-imports */
  { id: 'night-dunes', name: 'Crescent over dunes', collection: 'islamic', tone: '#191b29', image: require('../../assets/immersive/night-dunes.webp') },
  { id: 'alpine-mist', name: 'Alpine stillness', collection: 'nature', tone: '#152d2b', image: require('../../assets/immersive/alpine-mist.webp') },
  { id: 'ocean-light', name: 'Beneath the surface', collection: 'ocean', tone: '#09282f', image: require('../../assets/immersive/ocean-light.webp') },
  { id: 'violet-nebula', name: 'Violet nebula', collection: 'universe', tone: '#20172e', image: require('../../assets/immersive/violet-nebula.webp') },
  { id: 'cosmic-bloom', name: 'Cosmic bloom', collection: 'universe', tone: '#2a1030', image: require('../../assets/immersive/cosmic-bloom.webp'), video: require('../../assets/immersive/cosmic-bloom.mp4') },
  { id: 'aurora', name: 'Northern lights', collection: 'atmospheric', tone: '#112b29', image: require('../../assets/immersive/aurora.webp') },
  { id: 'black', name: 'Still black', collection: 'minimal', tone: '#000000' },
  { id: 'soft-light', name: 'Amber dusk', collection: 'minimal', tone: '#251710' },
  /* eslint-enable @typescript-eslint/no-require-imports */
];

export const blackTheme = builtInThemes.find((theme) => theme.id === 'black')!;

export function recommendedTheme(mode: string, hour: number, favorites: readonly string[]) {
  if (mode === 'sleep' || mode === 'focus') return 'black';
  if (mode === 'reflection') return 'alpine-mist';
  return favorites[0] ?? (hour < 6 || hour >= 18 ? 'night-dunes' : 'alpine-mist');
}

export function useThemes() {
  const local = useImmersive((state) => state.downloadedThemes);
  const { data } = useQuery({
    queryKey: ['immersive-themes'],
    enabled: API_URL !== null,
    queryFn: async ({ signal }) => {
      const response = await fetch(`${API_URL}/api/v1/immersive/themes`, { signal });
      if (!response.ok) throw new Error('Theme catalog unavailable');
      const { data } = await response.json() as { data: unknown };
      return immersiveTheme.array().max(1000).parse(data);
    },
    staleTime: 15 * 60_000,
    retry: false,
  });
  useEffect(() => {
    if (!data || !local.length) return;
    const live = new Map(data.map((theme) => [theme.id, theme]));
    for (const saved of local) {
      const current = live.get(saved.id);
      const obsolete = !current || current.premium || saved.assets.some((asset) =>
        !current.assets.some((published) => published.id === asset.id && published.sha256 === asset.sha256));
      if (!obsolete) continue;
      for (const asset of saved.assets) deleteThemeAsset(asset);
      useImmersive.getState().setDownloadedTheme(saved, false);
    }
  }, [data, local]);
  return useMemo(() => {
    const reserved = new Set(builtInThemes.map((theme) => theme.id));
    return [
      ...builtInThemes,
      ...(data ?? local).filter((theme) => !reserved.has(theme.id)).map((remote): Theme => ({
        id: remote.id, name: remote.name, collection: remote.collection, tone: '#121921', remote,
      })),
    ];
  }, [data, local]);
}
