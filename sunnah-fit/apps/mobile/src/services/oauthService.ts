import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { AuthRequest, ResponseType, makeRedirectUri } from 'expo-auth-session';
import { mobileConfig } from '@/config';

WebBrowser.maybeCompleteAuthSession();

export type OAuthStartResult =
  | {
      status: 'success';
      provider: 'google' | 'apple';
      idToken?: string;
      code?: string;
      redirectUri?: string;
      identityToken?: string;
      rawNonce?: string;
      fullName?: { givenName?: string; familyName?: string };
      email?: string;
    }
  | { status: 'cancelled' }
  | { status: 'unavailable'; message: string };

function googleClientId(): string {
  if (Platform.OS === 'ios' && mobileConfig.googleIosClientId) return mobileConfig.googleIosClientId;
  if (Platform.OS === 'android' && mobileConfig.googleAndroidClientId) return mobileConfig.googleAndroidClientId;
  return mobileConfig.googleClientId || mobileConfig.googleIosClientId || mobileConfig.googleAndroidClientId;
}

export function resetWebBrowserAuth(): void {
  WebBrowser.maybeCompleteAuthSession();
}

/**
 * Launches the system browser for Google OAuth using an ID token request
 * (installed apps can request id_token directly; the server still verifies
 * the signature, issuer and audience — client-supplied emails are never trusted).
 */
export async function startGoogleAuthorization(): Promise<OAuthStartResult> {
  const clientId = googleClientId();
  if (!clientId) {
    return {
      status: 'unavailable',
      message:
        'Google sign-in needs EXPO_PUBLIC_GOOGLE_CLIENT_ID (and platform client IDs) configured for this build.',
    };
  }
  try {
    const redirectUri = makeRedirectUri({
      native: `${Constants.expoConfig?.ios?.bundleIdentifier ?? Constants.expoConfig?.android?.package ?? mobileConfig.bundleIdentifier}:/oauthredirect`,
      scheme: 'sunnahfit',
      path: 'oauth',
    });
    const nonce = Crypto.randomUUID().replace(/-/g, '');
    const request = new AuthRequest({
      clientId,
      redirectUri,
      scopes: ['openid', 'email', 'profile'],
      responseType: ResponseType.IdToken,
      usePKCE: false,
      extraParams: { nonce, prompt: 'select_account' },
    });
    const result = await request.promptAsync(
      { authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth' },
      { showInRecents: true },
    );
    if (result.type === 'success') {
      const idToken = result.params.id_token;
      const code = result.params.code;
      if (!idToken && !code) {
        return { status: 'unavailable', message: 'Google did not return a sign-in token. Please try again.' };
      }
      return {
        status: 'success',
        provider: 'google',
        idToken,
        code,
        redirectUri,
      };
    }
    if (result.type === 'cancel' || result.type === 'dismiss') return { status: 'cancelled' };
    return {
      status: 'unavailable',
      message: result.type === 'error' ? result.error?.message ?? 'Google sign-in could not be completed.' : 'Google sign-in is unavailable right now.',
    };
  } catch (error) {
    return {
      status: 'unavailable',
      message: error instanceof Error && error.message ? error.message : 'Google sign-in could not be started.',
    };
  }
}

export async function startAppleAuthorization(): Promise<OAuthStartResult> {
  if (Platform.OS !== 'ios') {
    return { status: 'unavailable', message: 'Sign in with Apple is available on iOS devices.' };
  }
  try {
    const available = await AppleAuthentication.isAvailableAsync();
    if (!available) {
      return { status: 'unavailable', message: 'Sign in with Apple is not available on this device.' };
    }
    const rawNonce = Crypto.randomUUID().replace(/-/g, '');
    const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) {
      return { status: 'unavailable', message: 'Apple did not return an identity token. Please try again.' };
    }
    const fullName = credential.fullName
      ? {
          givenName: credential.fullName.givenName ?? undefined,
          familyName: credential.fullName.familyName ?? undefined,
        }
      : undefined;
    return {
      status: 'success',
      provider: 'apple',
      identityToken: credential.identityToken,
      rawNonce,
      fullName,
      email: credential.email ?? undefined,
    };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'ERR_REQUEST_CANCELED' || code === 'ERR_REQUEST_UNKNOWN') {
      return code === 'ERR_REQUEST_CANCELED' ? { status: 'cancelled' } : { status: 'unavailable', message: 'Apple sign-in could not be completed.' };
    }
    return { status: 'unavailable', message: 'Apple sign-in could not be completed. Please try again.' };
  }
}
