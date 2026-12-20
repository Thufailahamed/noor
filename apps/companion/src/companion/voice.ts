import { requireOptionalNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';
export type VoiceEvent = {
  state: 'listening' | 'speaking' | 'partial' | 'thinking' | 'result' | 'idle' | 'error' | 'word';
  value: string;
};
export type VoiceChoice = { id: string; name: string };
interface Driver {
  lowPower?(): Promise<boolean>;
  touch(): Promise<void>;
  speak(text: string, locale: string, speed: number, id: string): Promise<void>;
  stop(): Promise<void>;
  listen(locale: string): Promise<void>;
  voices(locale: string): Promise<VoiceChoice[]>;
  addListener(event: 'voice', fn: (e: VoiceEvent) => void): { remove(): void };
}
export const voice = requireOptionalNativeModule<Driver>('LuluVoice');
export async function allowMic() {
  if (Platform.OS !== 'android') return true;
  return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) === 'granted';
}
