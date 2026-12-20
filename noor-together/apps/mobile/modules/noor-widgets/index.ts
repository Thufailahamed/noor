/**
 * JS side of the native widget bridge. Uses an optional native module so Expo Go, web and tests
 * keep working (every call becomes a no-op and `supported` is false).
 */
import { requireOptionalNativeModule } from 'expo';

interface NativeBridge {
  isSupported(): boolean;
  writeSnapshots(json: string): void;
  setCredential(token: string, api: string, scope: string): void;
  clearAll(): void;
  reloadAll(): void;
  takePendingActions(): string;
  installedWidgets(): Promise<string>;
}

const native = requireOptionalNativeModule<NativeBridge>('NoorWidgets');

export const widgetBridge = {
  supported: Boolean(native?.isSupported()),
  writeSnapshots: (json: string) => native?.writeSnapshots(json),
  setCredential: (token: string, api: string, scope: string) => native?.setCredential(token, api, scope),
  clearAll: () => native?.clearAll(),
  reloadAll: () => native?.reloadAll(),
  takePendingActions: (): unknown[] => {
    try { return JSON.parse(native?.takePendingActions() ?? '[]') as unknown[]; } catch { return []; }
  },
  /** Widget kinds the OS reports as placed. Null when the platform cannot tell us. */
  installedWidgets: async (): Promise<{ kind: string; family: string }[] | null> => {
    if (!native) return null;
    try { return JSON.parse(await native.installedWidgets()) as { kind: string; family: string }[]; } catch { return null; }
  },
};
