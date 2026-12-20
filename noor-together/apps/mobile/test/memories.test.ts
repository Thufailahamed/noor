import { describe, expect, it } from 'vitest';
import { memoriesCollections, memoriesPalette, themeColors } from '@noor-together/design-tokens';
import { hasKey } from '@noor-together/localization';
import { featureById } from '@noor-together/types';
import { buildCovers, buildDecorAssets, buildScrapbookTemplates, buildFilmTimeline, filmTemplates } from '@noor-together/memories';
import { readFileSync } from 'node:fs';
import { manifest } from '../src/features/manifest';

describe('Phase 7 Memories design system', () => {
  it('provides the approved Memories palette and ten collection palettes', () => {
    expect(memoriesPalette).toMatchObject({
      dustyRose: '#B77D79', champagne: '#D9B4A0', softParchment: '#E9D8C7', warmIvory: '#FAF3EA',
      espresso: '#624B43', antiqueGold: '#C4A16D', midnightNavy: '#26334D',
    });
    expect(Object.keys(memoriesCollections)).toHaveLength(10);
    for (const palette of Object.values(memoriesCollections)) {
      expect(palette.paper).toMatch(/^#[0-9A-F]{6}$/i);
      expect(palette.ink).toMatch(/^#[0-9A-F]{6}$/i);
      expect(palette.accent).toMatch(/^#[0-9A-F]{6}$/i);
    }
    // Personal themes remain Azure Blue / Blossom Pink in both modes.
    expect(themeColors('light', 'default', 'ocean').primary).toBe('#4263EB');
    expect(themeColors('light', 'default', 'rose').primary).toBe('#D45D8C');
    expect(themeColors('dark', 'default', 'ocean').background).toBeTruthy();
    expect(themeColors('dark', 'default', 'rose').background).toBeTruthy();
  });

  it('ships original template and asset collections with provenance', () => {
    const templates = buildScrapbookTemplates();
    expect(templates).toHaveLength(100);
    expect(new Set(templates.map((t) => t.collection)).size).toBe(10);
    expect(buildCovers()).toHaveLength(30);
    const assets = buildDecorAssets();
    const count = (kind: string) => assets.filter((a) => a.kind === kind).length;
    expect(count('sticker')).toBe(100);
    expect(count('frame')).toBeGreaterThanOrEqual(40);
    expect(count('texture')).toBeGreaterThanOrEqual(20);
    expect(count('tape')).toBe(20);
    expect(count('stationery')).toBe(30);
    expect(count('capsule')).toBe(20);
    expect(count('anniversary_card')).toBe(20);
    expect(count('postcard')).toBe(20);
    expect(count('wedding_cover')).toBe(15);
    expect(count('film_template')).toBe(10);
    expect(assets.every((a) => a.provenance.includes('Original NOOR') && a.license.length > 0)).toBe(true);
    const templatesInDb = readFileSync(new URL('../../../database/seeds/memories.sql', import.meta.url), 'utf8');
    expect(templatesInDb).not.toMatch(/INSERT INTO memories\b/);
    expect(templatesInDb).toContain('Original NOOR Together procedural artwork');
  });
});

describe('Phase 7 screen registry completeness', () => {
  const screens: [string, string][] = [
    ['overview', 'memories.dashboard'], ['create', 'memories.timeline'], ['memory', 'memories.timeline'], ['gallery', 'memories.gallery'],
    ['albums', 'memories.albums'], ['album', 'memories.albums'], ['scrapbooks', 'memories.scrapbooks'], ['scrapbook', 'memories.scrapbooks'],
    ['scrapbook-editor', 'memories.scrapbook_editor'], ['scrapbook-templates', 'memories.scrapbook_templates'], ['cover-designer', 'memories.scrapbooks'],
    ['story', 'memories.timeline'], ['timeline', 'memories.timeline'], ['firsts', 'memories.timeline'], ['wedding-book', 'memories.wedding_book'],
    ['calendar', 'memories.calendar'], ['dates', 'memories.calendar'], ['on-this-day', 'memories.on_this_day'], ['map', 'memories.map'],
    ['travel', 'memories.map'], ['travel-detail', 'memories.map'], ['voice', 'memories.voice'], ['capsules', 'memories.capsules'], ['capsule', 'memories.capsules'],
    ['anniversary', 'memories.anniversary'], ['anniversary-presentation', 'memories.anniversary'], ['films', 'memories.films'], ['film', 'memories.films'],
    ['recap', 'memories.recaps'], ['keepsakes', 'memories.keepsakes'], ['exports', 'memories.keepsakes'], ['storage', 'memories.storage'],
    ['search', 'memories.timeline'], ['frames', 'memories.wall'], ['garden', 'memories.garden'], ['privacy', 'memories.privacy'],
  ];
  it('registers every memory screen as live with a feature and English copy', () => {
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

  it('keeps legacy links and existing seeds working', () => {
    expect(manifest.memories?.letters).toBeDefined();
    expect(manifest.memories?.anniversary).toBeDefined();
    expect(filmTemplates).toHaveLength(10);
    const timeline = buildFilmTimeline(filmTemplates[0]!, [{ id: 'a', kind: 'title' }, { id: 'b', kind: 'photo' }]);
    expect(timeline.items).toHaveLength(2);
  });

  it('new source avoids competitor branding and external AI transcription promises', () => {
    const files = ['shared.tsx', 'dashboard.tsx', 'compose.tsx', 'gallery.tsx', 'albums.tsx', 'scrapbook.tsx', 'scrapbook-editor.tsx', 'story.tsx', 'experiences.tsx', 'celebrations.tsx', 'page-view.tsx'];
    const source = files.map((f) => readFileSync(new URL(`../src/features/memories/${f}`, import.meta.url), 'utf8')).join('\n');
    expect(source.toLowerCase()).toContain('private memory');
    expect(source.toLowerCase()).toContain('consent');
    expect(source).not.toMatch(/Apple Photos|Google Photos|Pinterest|Day One|FamilyAlbum|Polarsteps/i);
    expect(source).not.toContain('automatically transcribe');
  });
});
