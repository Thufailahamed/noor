import { describe, expect, it } from 'vitest';
import { deenPalette, ramadanPalette, themeColors } from '@noor-together/design-tokens';
import { hasKey } from '@noor-together/localization';
import { featureById } from '@noor-together/types';
import { readFileSync } from 'node:fs';
import { manifest } from '../src/features/manifest';

describe('Phase 6.1 personal and seasonal palettes', () => {
  it('uses the approved Azure Blue and Blossom Pink personal theme values', () => {
    const azure = themeColors('light', 'default', 'ocean');
    expect(azure.primary).toBe('#4263EB');
    expect(azure.background).toBe('#F7F9FE');
    expect(azure.primarySoft).toBe('#E8EEFF');
    expect(azure.text).toBe('#18243D');
    const blossom = themeColors('light', 'default', 'rose');
    expect(blossom.primary).toBe('#D45D8C');
    expect(blossom.background).toBe('#FFF8FB');
    expect(blossom.primarySoft).toBe('#FCE8F0');
    expect(blossom.text).toBe('#392330');
  });

  it('keeps shared Our Deen and Ramadan seasonal palettes distinct', () => {
    expect(deenPalette).toMatchObject({ deepEmerald: '#25463C', emerald: '#327A62', sage: '#80AC91', champagneGold: '#C5A46D', warmIvory: '#FAF7EF', midnightGreen: '#142C26' });
    expect(ramadanPalette).toMatchObject({ midnightNavy: '#142039', deepEmerald: '#245447', lanternGold: '#D6B477', warmCream: '#F8EDDA', softLavender: '#B8B4D5' });
  });
});

describe('Phase 6.1 screen registry completeness', () => {
  const newScreens: [string, string, string][] = [
    ['deen', 'ramadan-journey', 'deen.ramadan_journey'],
    ['deen', 'ramadan-journey-day', 'deen.ramadan_journey'],
    ['deen', 'ramadan-home', 'deen.home'],
    ['deen', 'ramadan-sessions', 'deen.sessions'],
    ['deen', 'immersion', 'deen.immersion'],
    ['deen', 'dua-letters', 'deen.dua_letters'],
    ['deen', 'dua-letter', 'deen.dua_letters'],
    ['deen', 'dua-letter-open', 'deen.dua_letters'],
    ['deen', 'dua-garden', 'deen.dua_garden'],
    ['deen', 'discovery', 'deen.discovery'],
    ['deen', 'discovery-card', 'deen.discovery'],
    ['deen', 'spiritual-journey', 'deen.spiritual_journey'],
    ['deen', 'spiritual-journey-entry', 'deen.spiritual_journey'],
    ['deen', 'shared-reading', 'deen.shared_reading'],
    ['deen', 'reflection-cards', 'deen.reflection_cards'],
    ['deen', 'kitchen', 'deen.kitchen'],
    ['deen', 'pilgrimage-travel', 'deen.pilgrimage'],
  ];

  it('registers every new screen with live status, a feature and English copy', () => {
    for (const [module, screen, feature] of newScreens) {
      const meta = manifest[module]?.[screen];
      expect(meta, `${module}/${screen}`).toBeDefined();
      expect(meta!.live).toBe(true);
      expect(meta!.feature).toBe(feature);
      expect(featureById(feature), feature).toBeDefined();
      expect(hasKey(`screens.${module}.${screen}.title`), `${module}/${screen} title`).toBe(true);
      expect(hasKey(`screens.${module}.${screen}.intro`), `${module}/${screen} intro`).toBe(true);
    }
  });

  it('keeps existing Phase 6 screens registered', () => {
    for (const screen of ['overview', 'quran', 'surah', 'listen', 'duas', 'dhikr', 'ramadan', 'ramadan-calendar', 'fasting', 'meals', 'last-ten', 'eid', 'calendar', 'learning', 'pilgrimage', 'charity', 'settings', 'offline']) {
      expect(manifest.deen?.[screen], screen).toBeDefined();
    }
  });
});

describe('Phase 6.1 religious content guardrails in shipped source', () => {
  it('does not claim qualified scholarly review for seeded duas or journey reflections', () => {
    const seed = readFileSync(new URL('../../../database/seeds/deen_v2_content.sql', import.meta.url), 'utf8');
    expect(seed).toContain('Original NOOR editorial reflection');
    expect(seed).toContain('not a tafsir or religious ruling');
    expect(seed).not.toContain("'scholarly_approved'");
    expect(seed).not.toContain('scholar-reviewed');
    expect(seed).not.toContain('guaranteed acceptance');
  });

  it('never embeds fabricated Arabic calligraphy generation or competitor branding in new code', () => {
    const files = ['v2-art.tsx', 'ramadan-journey.tsx', 'immersion.tsx', 'dua-letters.tsx', 'dua-garden.tsx', 'discovery.tsx', 'spiritual-journey.tsx', 'shared-reading.tsx', 'kitchen.tsx', 'reflection-cards.tsx', 'ramadan-home.tsx', 'pilgrimage-travel.tsx'];
    for (const file of files) {
      const source = readFileSync(new URL(`../src/features/deen/${file}`, import.meta.url), 'utf8');
      for (const competitor of ['Tarteel', 'Quranly', 'Headspace', 'Calm', 'Finch']) expect(source).not.toContain(competitor);
      expect(source).not.toMatch(/guaranteed (accepted|reward|outcome)/i);
    }
  });
});
