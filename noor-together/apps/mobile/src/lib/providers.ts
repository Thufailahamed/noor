/** Google and Apple sign-in. Verification happens on the server. */
import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytesAsync } from 'expo-crypto';
import { openAuthSessionAsync } from 'expo-web-browser';
import { api } from './api';

const hex = async (length: number) => Array.from(await getRandomBytesAsync(length), (b) => b.toString(16).padStart(2, '0')).join('');

export async function signInWithGoogle(): Promise<boolean> {
  const verifier = await hex(32);
  const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier, { encoding: CryptoEncoding.BASE64 });
  const { url, state } = await api.auth.googleStart(digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
  const result = await openAuthSessionAsync(url, 'noortogether://auth/google');
  if (result.type !== 'success') return false;
  const back = new URL(result.url);
  if (back.searchParams.get('state') !== state || back.searchParams.get('result') !== 'complete') return false;
  await api.auth.googleFinish({ state, verifier });
  return true;
}

export async function signInWithApple(): Promise<boolean> {
  const nonce = await hex(32);
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce),
    });
    if (!credential.identityToken) return false;
    await api.auth.apple({ identityToken: credential.identityToken, nonce, displayName: credential.fullName?.givenName ?? undefined });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
    throw error;
  }
}
