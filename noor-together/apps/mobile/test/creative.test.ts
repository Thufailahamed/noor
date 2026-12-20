import { hasKey } from '@noor-together/localization';
import { featureById } from '@noor-together/types';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { manifest } from '../src/features/manifest';

const screens: [string, string][] = [
  ['creative', 'creative.studio'], ['creative-editor', 'creative.studio'], ['collage-studio', 'creative.studio'], ['memory-book', 'creative.studio'],
  ['love-cards', 'creative.studio'], ['invitations', 'creative.studio'], ['print-studio', 'creative.print'], ['film-studio', 'creative.films'],
  ['virtual-cinema', 'creative.films'], ['digital-gifts', 'creative.gifts'], ['memory-room', 'creative.experiences'], ['memory-globe', 'creative.experiences'],
];

describe('Phase 7.1 Creative Studio screen registry', () => {
  it('registers every creative screen as live with a typed feature and English copy', () => {
    for (const [screen, feature] of screens) {
      const meta = manifest.memories?.[screen];
      expect(meta, `memories/${screen}`).toBeDefined();
      expect(meta!.live).toBe(true);
      expect(meta!.feature).toBe(feature);
      expect(featureById(feature), feature).toBeDefined();
      expect(hasKey(`screens.memories.${screen}.title`), `${screen} title`).toBe(true);
      expect(hasKey(`screens.memories.${screen}.intro`), `${screen} intro`).toBe(true);
    }
  });

  it('labels film MP4 rendering honestly as partially implemented', () => {
    expect(featureById('creative.films')?.status).toBe('partially_implemented');
    for (const id of ['creative.studio', 'creative.print', 'creative.gifts', 'creative.experiences']) {
      expect(featureById(id)?.status).toBe('tested');
    }
  });

  it('keeps Creative Studio copy original, private-by-default and honest about limits', () => {
    const files = ['shared.tsx', 'renderer.tsx', 'dashboard.tsx', 'collage-studio.tsx', 'editor.tsx', 'print.tsx', 'film.tsx', 'book.tsx', 'cards.tsx', 'gifts.tsx', 'experiences.tsx', 'noor-studio.ts'];
    const source = files.map((f) => readFileSync(new URL(`../src/features/creative/${f}`, import.meta.url), 'utf8')).join('\n');
    expect(source.toLowerCase()).toContain('private');
    expect(source).toContain('NoorStudio');
    expect(source).toMatch(/not available in this build|not bundled|not compiled/i);
    expect(source).not.toMatch(/Apple Photos|Google Photos|Pinterest|Day One|FamilyAlbum|Polarsteps|\bCanva\b|\bCapCut\b/i);
    expect(source).not.toMatch(/end-to-end encrypted|military-grade encryption/i);
    expect(source).not.toMatch(/merit score|relationship score|read receipt guaranteed/i);
    expect(source).not.toMatch(/automatically transcribe/i);
  });

  it('does not promise automatic music or generated religious text', () => {
    const film = readFileSync(new URL('../src/features/creative/film.tsx', import.meta.url), 'utf8');
    expect(film).toContain('No music is added automatically');
    expect(film.toLowerCase()).toContain('never generates');
    expect(film).toContain('Quran recitation');
    const cards = readFileSync(new URL('../src/features/creative/cards.tsx', import.meta.url), 'utf8');
    expect(cards).toContain('never generates Quranic text');
  });
});
