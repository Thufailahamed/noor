/**
 * Optional live Quran audio/recitation metadata via the Quran Foundation Content API.
 * Audio is streamed directly from the authorised provider URL; it is never proxied through the
 * multiplayer server or stored in R2. Without server credentials this reports unavailable honestly.
 */
import { ContentError, QuranFoundationProvider, type QuranContentProvider } from '@noor/quran-content';
import type { Env } from '../env';

let cached: { key: string; provider: QuranContentProvider } | undefined;

export function quranProviderFor(env: Env): QuranContentProvider | null {
  if (!env.QF_CLIENT_ID || !env.QF_CLIENT_SECRET) return null;
  const key = `${env.QF_ENVIRONMENT ?? 'prelive'}:${env.QF_CLIENT_ID}:${env.QF_SCOPE ?? 'content'}`;
  if (cached?.key !== key) {
    cached = {
      key,
      provider: new QuranFoundationProvider({
        clientId: env.QF_CLIENT_ID,
        clientSecret: env.QF_CLIENT_SECRET,
        environment: env.QF_ENVIRONMENT ?? 'prelive',
        scope: env.QF_SCOPE ?? 'content',
      }),
    };
  }
  return cached.provider;
}

export const AUDIO_NOT_CONFIGURED = 'Recitation streaming is not configured on this server yet. Add Quran Foundation API credentials (QF_CLIENT_ID / QF_CLIENT_SECRET) to enable licensed recitations.';

export function contentErrorCode(error: unknown): string {
  return error instanceof ContentError ? `content_${error.code}` : 'audio_unavailable';
}
