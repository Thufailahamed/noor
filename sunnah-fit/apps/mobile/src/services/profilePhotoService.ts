import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import { ApiClientError } from '@sunnahfit/api-client';
import { getActiveAccountScope } from '@/database/localDb';
import { useAppStore } from '@/stores/useAppStore';
import { apiClient } from './api';

export interface ProfilePhotoResult {
  ok: boolean;
  cancelled?: boolean;
  message?: string;
  uploaded?: boolean;
  localOnly?: boolean;
}

function safeScopeSegment(): string {
  return getActiveAccountScope().replace(/[^a-zA-Z0-9_-]/g, '_');
}

function avatarFileForScope(): File {
  return new File(Paths.document, `profile-avatar-${safeScopeSegment()}.jpg`);
}

export function localAvatarUri(): string | null {
  try {
    const file = avatarFileForScope();
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

export function clearLocalAvatarFile(): void {
  deleteLocalAvatar();
}

function deleteLocalAvatar(): void {
  try {
    const file = avatarFileForScope();
    if (file.exists) file.delete();
  } catch {
    // Best-effort cleanup.
  }
}

async function persistProcessedImage(uri: string): Promise<string> {
  const processed = await manipulateAsync(uri, [{ resize: { width: 512, height: 512 } }], {
    compress: 0.82,
    format: SaveFormat.JPEG,
  });
  const source = new File(processed.uri);
  const destination = avatarFileForScope();
  if (destination.exists) destination.delete();
  await source.copy(destination);
  return destination.uri;
}

async function uploadIfAccount(localUri: string): Promise<ProfilePhotoResult> {
  const auth = useAppStore.getState().auth;
  const localOnlyMessage =
    'Saved on this device. It will stay local until you are online or create an account.';
  if (auth.mode !== 'account' || auth.isGuest || auth.isDemo) {
    useAppStore.getState().updateProfile({
      avatarLocalUri: localUri,
      avatarUrl: undefined,
    });
    return {
      ok: true,
      uploaded: false,
      localOnly: true,
      message:
        auth.mode === 'guest'
          ? 'Profile photo saved locally on this device. It transfers when you create an account.'
          : 'Profile photo updated.',
    };
  }
  try {
    const uploaded = await apiClient.profile.uploadAvatar(
      { uri: localUri, name: 'avatar.jpg', type: 'image/jpeg' },
      'avatar.jpg',
    );
    useAppStore.getState().updateProfile({
      avatarLocalUri: localUri,
      avatarUrl: uploaded.url,
    });
    return { ok: true, uploaded: true, message: 'Profile photo updated privately.' };
  } catch (error) {
    useAppStore.getState().updateProfile({ avatarLocalUri: localUri });
    if (
      error instanceof ApiClientError &&
      (error.code === 'NETWORK_ERROR' || error.code === 'REQUEST_TIMEOUT')
    ) {
      return { ok: true, uploaded: false, localOnly: true, message: localOnlyMessage };
    }
    return {
      ok: true,
      uploaded: false,
      localOnly: true,
      message: error instanceof ApiClientError ? `${error.message} Photo kept on this device.` : 'Photo kept on this device.',
    };
  }
}

export async function chooseProfilePhoto(source: 'library' | 'camera'): Promise<ProfilePhotoResult> {
  if (Platform.OS === 'web') {
    return { ok: false, message: 'Profile photo editing is available in the mobile app.' };
  }
  try {
    let permission;
    if (source === 'camera') {
      permission = await ImagePicker.requestCameraPermissionsAsync();
    } else {
      permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    }
    if (!permission.granted) {
      return {
        ok: false,
        message:
          source === 'camera'
            ? 'Camera access is needed to take a profile photograph. You can allow it in device settings or choose from your gallery.'
            : 'Photo library access is needed to choose a profile photograph. You can allow it in device settings.',
      };
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      exif: false,
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets?.[0]?.uri) {
      return { ok: false, cancelled: true };
    }
    const localUri = await persistProcessedImage(result.assets[0].uri);
    return uploadIfAccount(localUri);
  } catch {
    return { ok: false, message: 'The photograph could not be prepared. Please try another image.' };
  }
}

export async function adoptLocalAvatarUri(sourceUri: string): Promise<ProfilePhotoResult> {
  try {
    const source = new File(sourceUri);
    if (!source.exists) return { ok: false, message: 'Guest photo file could not be found.' };
    const destination = avatarFileForScope();
    if (destination.exists) destination.delete();
    await source.copy(destination);
    return uploadIfAccount(destination.uri);
  } catch {
    return { ok: false, message: 'Guest photo could not be transferred.' };
  }
}

export async function removeProfilePhoto(): Promise<ProfilePhotoResult> {
  const auth = useAppStore.getState().auth;
  const profile = useAppStore.getState().profile;
  if (auth.mode === 'account' && !auth.isDemo && !auth.isGuest && profile.avatarUrl) {
    try {
      await apiClient.profile.deleteAvatar();
    } catch (error) {
      if (!(error instanceof ApiClientError && error.code === 'AVATAR_NOT_FOUND')) {
        return {
          ok: false,
          message:
            error instanceof ApiClientError
              ? error.message
              : 'Could not remove the profile photo from your account. Please try again.',
        };
      }
    }
  }
  deleteLocalAvatar();
  useAppStore.getState().updateProfile({ avatarLocalUri: undefined, avatarUrl: undefined });
  return { ok: true, message: 'Profile photo removed. Default avatar restored.' };
}

/** Downloads the authenticated account photo into the account-scoped local cache. */
export async function hydrateAccountAvatarFromServer(): Promise<void> {
  const auth = useAppStore.getState().auth;
  const profile = useAppStore.getState().profile;
  if (auth.mode !== 'account' || auth.isGuest || auth.isDemo) return;
  if (!profile.avatarUrl) return;
  const existing = localAvatarUri();
  if (existing) {
    if (profile.avatarLocalUri !== existing) useAppStore.getState().updateProfile({ avatarLocalUri: existing });
    return;
  }
  try {
    const downloaded = await apiClient.profile.downloadAvatar();
    const destination = avatarFileForScope();
    if (destination.exists) destination.delete();
    destination.write(new Uint8Array(downloaded.bytes));
    useAppStore.getState().updateProfile({ avatarLocalUri: destination.uri });
  } catch {
    // Keep default avatar when photo is unavailable offline.
  }
}
