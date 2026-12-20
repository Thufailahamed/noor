import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ourLifeModulePalettes, ourLifePalette, themeColors } from '@noor-together/design-tokens';
import { hasKey, locales, localeNames } from '@noor-together/localization';
import { artworkTargets, lifeArtworkAssets, ourLifeTemplateCounts } from '@noor-together/life';
import { featureById } from '@noor-together/types';
import { manifest } from '../src/features/manifest';

describe('Phase 8 Our Life design system and navigation', () => {
  it('ships the approved Our Life palette, module identities and personal themes', () => {
    expect(ourLifePalette).toEqual({
      deepTeal: '#286B68', softTeal: '#70B7B2', sageGreen: '#91B6A0', warmIvory: '#FAF7EF',
      softMint: '#E5F3ED', champagneGold: '#C5A46D', deepCharcoal: '#263B40',
    });
    expect(Object.keys(ourLifeModulePalettes)).toEqual(expect.arrayContaining([
      'calendar', 'household', 'shopping', 'meal', 'finance', 'savings', 'dream', 'travel', 'date', 'document',
    ]));
    expect(ourLifeModulePalettes.calendar.primary).toMatch(/^#[0-9A-F]{6}$/i);
    expect(ourLifeModulePalettes.finance.primary).toMatch(/^#[0-9A-F]{6}$/i);
    expect(themeColors('light', 'default', 'ocean').primary).toBe('#4263EB');
    expect(themeColors('light', 'default', 'rose').primary).toBe('#D45D8C');
    expect(themeColors('dark', 'default', 'ocean').background).toBeTruthy();
    expect(themeColors('dark', 'default', 'rose').background).toBeTruthy();
  });

  it('registers every Our Life screen as live with copy, a feature and a component', () => {
    const required = [
      'overview', 'calendar', 'calendar-integrations', 'tasks', 'household', 'routines', 'inventory', 'maintenance',
      'shopping', 'shopping-mode', 'pantry', 'meals', 'recipes', 'cooking', 'finances', 'budgets', 'recurring', 'savings',
      'financial-reports', 'obligations', 'dreams', 'goals', 'roadmap', 'dates', 'travel', 'trip', 'documents', 'family',
      'decisions', 'review', 'reminders', 'planning-room',
    ];
    const journey = readFileSync(new URL('../src/features/modules/journey.tsx', import.meta.url), 'utf8');
    for (const screen of required) {
      const meta = manifest.future?.[screen];
      expect(meta, `future/${screen}`).toBeDefined();
      expect(meta!.live).toBe(true);
      expect(meta!.couple).toBe('space');
      expect(featureById(meta!.feature), meta!.feature).toBeDefined();
      expect(hasKey(`screens.future.${screen}.title`), `${screen} title`).toBe(true);
      expect(hasKey(`screens.future.${screen}.intro`), `${screen} intro`).toBe(true);
      expect(journey, `${screen} component key`).toMatch(new RegExp(`\\n  ['"]?${screen}['"]?:`));
    }
    expect(hasKey('life.shared.privacyNote')).toBe(true);
  });

  it('prepares ten locales including Bengali and keeps English fallback', () => {
    expect(locales).toHaveLength(10);
    expect(locales).toContain('bn');
    expect(localeNames.bn).toBe('বাংলা');
  });

  it('ships original artwork metadata and template catalogs with provenance', () => {
    const assets = lifeArtworkAssets();
    expect(assets).toHaveLength(Object.values(artworkTargets).reduce((a, b) => a + b, 0));
    expect(assets.every((a) => a.provenance.includes('Original NOOR') && a.license.length > 0)).toBe(true);
    expect(ourLifeTemplateCounts().recipes).toBeGreaterThanOrEqual(20);
    expect(ourLifeTemplateCounts().planningRoomObjects).toBe(20);
  });

  it('keeps financial, privacy and no-fabrication language honest in the mobile source', () => {
    const files = ['dashboard.tsx', 'calendar.tsx', 'shopping.tsx', 'meals.tsx', 'finances.tsx', 'future.tsx', 'travel.tsx', 'collab.tsx', 'shared.tsx', 'tasks.tsx'];
    const source = files.map((f) => readFileSync(new URL(`../src/features/life/${f}`, import.meta.url), 'utf8')).join('\n');
    expect(source.toLowerCase()).toContain('private by default');
    expect(source.toLowerCase()).toMatch(/does not hold, transfer,? (?:or )?invest|never holds, transfers or invests/);
    expect(source.toLowerCase()).toContain('bank');
    expect(source.toLowerCase()).toMatch(/never (?:decides|decide|chooses|choose)[^.]*for you/);
    expect(source).not.toMatch(/Guaranteed returns|halal certified|bank connection enabled/i);
  });
});
