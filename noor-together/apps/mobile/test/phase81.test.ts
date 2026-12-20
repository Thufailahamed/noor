import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { hasKey } from '@noor-together/localization';
import { intelligentLifeArtworkAssets, planningRoomV2Objects, ourLifeTemplateCounts } from '@noor-together/life';
import { featureById } from '@noor-together/types';
import { manifest } from '../src/features/manifest';

describe('Phase 8.1 Intelligent Life screens and catalogs', () => {
  it('registers every Intelligent Life screen as live with copy, a feature and a component', () => {
    const required = [
      'planner', 'find-time', 'morning-briefing', 'evening-review', 'quick-capture', 'automation', 'autopilot',
      'grocery-assistant', 'meal-recommendations', 'leftovers', 'financial-dashboard', 'forecast', 'future-simulator',
      'calculators', 'savings-visual', 'projects', 'project', 'moving-home', 'renovation', 'celebrations', 'celebration',
      'gifts', 'emergency', 'family-organizer', 'templates', 'inbox', 'search', 'recommendations', 'weekly-review',
      'annual-planning', 'plan-together', 'command-center', 'room-v2',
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
  });

  it('preserves Phase 8 room count and ships the Intelligent Life catalogs', () => {
    expect(ourLifeTemplateCounts().planningRoomObjects).toBe(20);
    expect(intelligentLifeArtworkAssets()).toHaveLength(360);
    expect(planningRoomV2Objects).toHaveLength(30);
    expect(intelligentLifeArtworkAssets().every((a) => a.provenance.includes('Original NOOR') && a.license.length > 0)).toBe(true);
  });

  it('keeps Phase 8.1 UI language honest about local processing and privacy', () => {
    const files = ['intelligent.tsx', 'intelligent-finance.tsx', 'intelligent-projects.tsx'];
    const source = files.map((f) => readFileSync(new URL(`../src/features/life/${f}`, import.meta.url), 'utf8')).join('\n');
    expect(source).toMatch(/never sent to external AI|no AI inference|never sent to external AI providers/i);
    expect(source).toMatch(/no automatic (booking|purchase)|never purchases/i);
    expect(source).toMatch(/Surprise|surprise/i);
    expect(source).not.toMatch(/Guaranteed returns|halal certified|bank connection enabled/i);
  });
});
