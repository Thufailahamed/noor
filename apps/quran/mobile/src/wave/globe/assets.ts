/* eslint-disable @typescript-eslint/no-require-imports */
import { Asset } from 'expo-asset';
import * as fs from 'expo-file-system/legacy';
import { digest, CryptoDigestAlgorithm } from 'expo-crypto';
import { File } from 'expo-file-system';
import hashes from '../../../assets/wave/maps.json';
import type { Tier } from './quality';
const files = [
  [
    require('../../../assets/wave/day-1024.jpg'),
    require('../../../assets/wave/city-1024.jpg'),
    require('../../../assets/wave/cloud-1024.jpg'),
  ],
  [
    require('../../../assets/wave/day-2048.jpg'),
    require('../../../assets/wave/city-2048.jpg'),
    require('../../../assets/wave/cloud-2048.jpg'),
  ],
  [
    require('../../../assets/wave/day-4096.jpg'),
    require('../../../assets/wave/city-4096.jpg'),
    require('../../../assets/wave/cloud-4096.jpg'),
  ],
];
const url =
  'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/december/world.topo.bathy.200412.3x5400x2700.jpg';
const path = fs.cacheDirectory + 'wave-day-v1.jpg';
export const storage = async () => {
  const info = await fs.getInfoAsync(path);
  return info.exists ? info.size : 0;
};
export const clearHD = () => {
  checked.delete(path);
  return fs.deleteAsync(path, { idempotent: true });
};
/**
 * Files already checked in this session. Hashing several megabytes of JPEG on every mount was the slowest part of
 * showing the globe again after a tab switch; a file that passed once is not re-read until the app restarts.
 */
const checked = new Set<string>();
async function valid(uri: string) {
  if (checked.has(uri)) return true;
  const ok = await hashMatches(uri);
  if (ok) checked.add(uri);
  return ok;
}
async function hashMatches(uri: string) {
  const hash = await digest(CryptoDigestAlgorithm.SHA256, await new File(uri).bytes());
  return (
    Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('') ===
    'a9f0088972dee0254610af851c4d6838ca3f2cf79176987e0a5713e2c15ec042'
  );
}
export async function downloadHD(progress: (p: number) => void) {
  const temp = path + '.part';
  try {
    const task = fs.createDownloadResumable(url, temp, {}, (p) =>
      progress(p.totalBytesWritten / Math.max(p.totalBytesWritten, p.totalBytesExpectedToWrite, 1)),
    );
    const result = await task.downloadAsync();
    if (result?.status !== 200 || !(await valid(temp))) throw Error('Invalid surface');
    await fs.moveAsync({ from: temp, to: path });
  } finally {
    await fs.deleteAsync(temp, { idempotent: true });
  }
}
export async function loadMaps(t: Tier, hd: boolean) {
  const images = await Promise.all(
    files[t]!.slice(0, t === 0 ? 2 : 3).map(async (id: number, i) => {
      if (!i && hd && t === 2) {
        try {
          if ((await storage()) && (await valid(path))) return { localUri: path };
        } catch {
          /* cache evicted */
        }
      }
      const a = await Asset.fromModule(id).downloadAsync();
      if (!a.localUri) throw Error('missing texture');
      if (checked.has(a.localUri)) return { localUri: a.localUri };
      const info = await fs.getInfoAsync(a.localUri, { md5: true });
      const key = (['day', 'city', 'cloud'][i] + '-' + (1024 << t)) as keyof typeof hashes;
      if (!info.exists || !info.size || (info.md5 && info.md5 !== hashes[key])) throw Error('damaged texture');
      checked.add(a.localUri);
      return { localUri: a.localUri };
    }),
  );
  return { images: images as unknown as TexImageSource[], original: images[0]?.localUri === path };
}
