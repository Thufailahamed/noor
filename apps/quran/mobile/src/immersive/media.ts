import type { ImmersiveTheme } from '@noor/quran-content';
import { useQuery } from '@tanstack/react-query';
import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { authed } from '../account';
import { transferFile } from './download-jobs';
import { API_URL } from '../config';

type Asset = ImmersiveTheme['assets'][number];
const directory = () => new Directory(Paths.document, 'immersive-media');
const filename = (asset: Asset) => `${asset.id}-${asset.sha256}.${asset.kind === 'poster' ? 'image' : 'mp4'}`;
const staged = (asset: Asset) => new File(directory(), `${filename(asset)}.part`);
const local = (asset: Asset) => new File(directory(), filename(asset));
export const assetPath = (id: string) => `/immersive/assets/${id}`;

export function localAsset(asset: Asset | undefined) {
  if (!asset) return undefined;
  const file = local(asset);
  return file.exists && file.size === asset.bytes ? file.uri : undefined;
}

async function validateFile(file: File, asset: Asset) {
  if (file.size !== asset.bytes) throw new Error('Theme size differs from its manifest');
  const checksum = await file.digest('SHA-256');
  if (checksum !== asset.sha256) throw new Error('Theme failed its integrity check');
}

const downloads = new Map<string, Promise<File>>();
export function downloadThemeAsset(asset: Asset, label: string) {
  const name = filename(asset);
  const prior = downloads.get(name);
  if (prior) return prior;
  const job = (async () => {
    if (!API_URL) throw new Error('Theme server unavailable');
    const folder = directory();
    folder.create({ intermediates: true, idempotent: true });
    if (localAsset(asset)) return local(asset);
    const part = staged(asset);
    if (part.exists) part.delete();
    try {
      const file = await transferFile(`theme:${asset.id}`, label, `${API_URL}/api/v1${assetPath(asset.id)}`, part, asset.bytes);
      await validateFile(file, asset);
      await file.move(local(asset), { overwrite: true });
      return local(asset);
    } finally {
      if (part.exists) part.delete();
    }
  })().finally(() => downloads.delete(name));
  downloads.set(name, job);
  return job;
}

export function deleteThemeAsset(asset: Asset) {
  if (downloads.has(filename(asset))) return;
  const file = local(asset);
  if (file.exists) file.delete();
}

const premiumCache = () => new Directory(Paths.cache, 'immersive-premium');

export function usePremiumLoop(asset: Asset | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['premium-theme', asset?.id, asset?.sha256],
    enabled: enabled && Boolean(asset),
    retry: false,
    staleTime: 4 * 60_000,
    queryFn: async () => {
      if (!asset) throw new Error('No premium loop');
      const folder = premiumCache();
      folder.create({ intermediates: true, idempotent: true });
      const file = new File(folder, filename(asset));
      const response = await authed('GET', assetPath(asset.id), undefined, 45_000);
      if (!response.ok || Number(response.headers.get('content-length')) !== asset.bytes) throw new Error('Premium theme unavailable');
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== asset.bytes) throw new Error('Theme size differs from its manifest');
      const hash = new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes));
      if (Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('') !== asset.sha256) {
        throw new Error('Theme failed its integrity check');
      }
      await file.write(new Uint8Array(bytes));
      return file.uri;
    },
  });
}
