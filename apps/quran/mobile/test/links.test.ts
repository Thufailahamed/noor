import { describe, expect, it } from 'vitest';
import { ANDROID_STORE_URL, IOS_STORE_URL, ayahAppUrl, ayahShareUrl, siteDisplayHost, storeUrlFor } from '../src/links';

describe('shareable ayah links', () => {
  it('builds canonical HTTPS links for valid ayahs', () => {
    expect(ayahShareUrl(2, 255, 'https://noor.app')).toBe('https://noor.app/ayah/2/255');
    expect(ayahShareUrl(114, 6, 'https://noor.app/')).toBe('https://noor.app/ayah/114/6');
  });

  it('falls back to 1:1 when the ayah reference is invalid', () => {
    expect(ayahShareUrl(0, 1, 'https://noor.app')).toBe('https://noor.app/ayah/1/1');
    expect(ayahShareUrl(2, 999, 'https://noor.app')).toBe('https://noor.app/ayah/1/1');
  });

  it('builds custom-scheme deep links for opening inside NOOR', () => {
    expect(ayahAppUrl(2, 255)).toBe('noor://surah/2?ayah=255');
    expect(ayahAppUrl(999, 1)).toBe('noor://surah/1?ayah=1');
  });

  it('formats display host without protocol or trailing slash', () => {
    expect(siteDisplayHost('https://noor.app/')).toBe('noor.app');
  });

  it('returns the right store URL per platform', () => {
    expect(storeUrlFor('ios')).toBe(IOS_STORE_URL);
    expect(storeUrlFor('android')).toBe(ANDROID_STORE_URL);
  });
});
