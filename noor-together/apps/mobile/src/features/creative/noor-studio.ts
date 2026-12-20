/** Optional bridge to the NoorStudio on-device video renderer (AVFoundation/Media3). */
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * The NoorStudio module renders the same deterministic timeline JSON used by the preview into an H.264/AAC MP4.
 * It is not bundled in the standard Expo Go / web build. When a development build includes the module, MP4 export
 * becomes available; otherwise the Film Studio honestly offers JSON manifests only.
 */
export interface NoorStudioNativeModule {
  readonly isAvailable?: boolean;
  renderFilm?: (requestJson: string) => Promise<{ mediaUri: string; bytes: number; width: number; height: number; durationMs: number }>;
  cancelRender?: (jobId: string) => Promise<void>;
}

export function getNoorStudioModule(): NoorStudioNativeModule | null {
  try {
    const mod = requireOptionalNativeModule('NoorStudio') as NoorStudioNativeModule | null;
    return mod && typeof mod.renderFilm === 'function' ? mod : null;
  } catch {
    return null;
  }
}

export function isNoorStudioAvailable(): boolean {
  return getNoorStudioModule() !== null;
}

export function deviceExportProfile(): { platform: 'ios' | 'android' | 'web'; tier: 'low' | 'mid' | 'high'; nativeModuleAvailable: boolean } {
  const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
  return {
    platform,
    tier: platform === 'web' ? 'low' : 'mid',
    nativeModuleAvailable: isNoorStudioAvailable(),
  };
}
