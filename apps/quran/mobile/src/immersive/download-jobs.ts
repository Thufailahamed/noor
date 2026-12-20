import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';
import { useImmersive } from './preferences';

export type TransferState = { label: string; status: 'active' | 'paused'; written: number; total: number };
export const useTransfers = create<{ transfers: Record<string, TransferState> }>(() => ({ transfers: {} }));
const controls = new Map<string, { pause: () => void; resume: () => void; cancel: () => void }>();

export function controlTransfer(id: string, action: 'pause' | 'resume' | 'cancel') {
  controls.get(id)?.[action]();
}

export function immersiveStorageUsed() {
  return [new Directory(Paths.document, 'recitation'), new Directory(Paths.document, 'immersive-media')]
    .reduce((total, directory) => total + (directory.exists ? directory.size ?? 0 : 0), 0);
}

export async function enforceDownloadNetwork() {
  if (!useImmersive.getState().wifiOnly) return;
  const available = requireOptionalNativeModule('ExpoNetwork');
  if (!available) throw new Error('Wi-Fi-only downloads require a current NOOR build.');
  const { getNetworkStateAsync, NetworkStateType } = await import('expo-network');
  const state = await getNetworkStateAsync();
  if (state.type !== NetworkStateType.WIFI && state.type !== NetworkStateType.ETHERNET) {
    throw new Error('Connect to Wi-Fi to download.');
  }
}

export class TransferCancelled extends Error {}
export class TransferStorageLimit extends Error {}

export async function transferFile(id: string, label: string, url: string, part: File, expectedBytes?: number): Promise<File> {
  if (controls.has(id)) throw new Error('Download already active');
  await enforceDownloadNetwork();

  let state: TransferState = { label, status: 'active', written: 0, total: expectedBytes ?? -1 };
  const publish = (patch: Partial<TransferState>) => {
    state = { ...state, ...patch };
    useTransfers.setState((value) => ({ transfers: { ...value.transfers, [id]: state } }));
  };
  let cancelled = false;
  let tooLarge = false;
  let finalized = false;
  let continueTransfer: (() => void) | null = null;
  const limit = useImmersive.getState().storageLimitMb * 1024 * 1024;
  const used = immersiveStorageUsed();
  if (used + (expectedBytes ?? 0) > limit) throw new TransferStorageLimit('The offline storage limit is reached.');

  const task = File.createDownloadTask(url, part, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      if (finalized) return;
      if (used + Math.max(bytesWritten, totalBytes) > limit || (expectedBytes !== undefined && bytesWritten > expectedBytes)) {
        tooLarge = true;
        task.cancel();
      } else {
        publish({ written: bytesWritten, total: totalBytes > 0 ? totalBytes : state.total });
      }
    },
  });
  controls.set(id, {
    pause: () => { if (task.state === 'active') task.pause(); },
    resume: () => {
      void enforceDownloadNetwork().then(() => continueTransfer?.()).catch(() => undefined);
    },
    cancel: () => {
      cancelled = true;
      task.cancel();
      continueTransfer?.();
    },
  });
  publish({});
  let removeNetwork: (() => void) | undefined;
  try {
    if (useImmersive.getState().wifiOnly) {
      const network = await import('expo-network');
      const listener = network.addNetworkStateListener((state) => {
        if (state.type !== network.NetworkStateType.WIFI && state.type !== network.NetworkStateType.ETHERNET) {
          controls.get(id)?.pause();
        }
      });
      removeNetwork = () => listener.remove();
    }
    if (cancelled) throw new TransferCancelled();
    let file = await task.downloadAsync();
    while (!file) {
      if (cancelled) throw new TransferCancelled();
      const waiting = new Promise<void>((resolve) => { continueTransfer = resolve; });
      publish({ status: 'paused' });
      await waiting;
      continueTransfer = null;
      if (cancelled) throw new TransferCancelled();
      await enforceDownloadNetwork();
      publish({ status: 'active' });
      file = await task.resumeAsync();
    }
    if (cancelled) throw new TransferCancelled();
    if (tooLarge || immersiveStorageUsed() > limit) throw new TransferStorageLimit('The offline storage limit is reached.');
    if (!file.size || (state.total > 0 && file.size !== state.total)) throw new Error('The download failed its size check.');
    return file;
  } catch (error) {
    if (cancelled) throw new TransferCancelled();
    if (tooLarge) throw new TransferStorageLimit('The offline storage limit is reached.');
    throw error;
  } finally {
    finalized = true;
    removeNetwork?.();
    task.release();
    controls.delete(id);
    useTransfers.setState(({ transfers }) => {
      const next = { ...transfers };
      delete next[id];
      return { transfers: next };
    });
  }
}

export function cleanInterruptedDownloads() {
  const recitations = new Directory(Paths.document, 'recitation');
  const themes = new Directory(Paths.document, 'immersive-media');
  try {
    const studio = new Directory(Paths.cache, 'noor-studio');
    if (studio.exists) {
      for (const job of studio.list()) {
        if (job instanceof Directory && /^[a-f0-9-]{36}$/.test(job.name) &&
          (job.info().modificationTime ?? Date.now()) < Date.now() - 86_400_000) job.delete();
      }
    }
    const folders = [themes, ...(recitations.exists ? recitations.list().filter((item) => item instanceof Directory) : [])];
    for (const folder of folders) {
      if (!folder.exists) continue;
      for (const file of folder.list()) if (file instanceof File && file.name.endsWith('.part')) file.delete();
    }
  } catch {
    // Download controls can still remove prior files if cleanup is unavailable.
  }
}
