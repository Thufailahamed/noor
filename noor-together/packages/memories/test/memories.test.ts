import { describe, expect, it } from 'vitest';
import {
  albumTemplates, buildCovers, buildDecorAssets, buildFilmTimeline, buildScrapbookTemplates, buildTextPdf, buildWeddingCovers,
  catalogCounts, filmTemplates, memoryCategories, monthGrid, nextOccurrence, normalizePageDocument, onThisDayLookbacks,
  shiftedYearsIso, storagePolicy, alignmentGuides, duplicateElementInDocument, instantiateTemplate, removeElement, reorderElements,
  createBlankDocument, upsertElement, normalizeSearchText, mediaKindForMime, maxBytesForKind,
} from '../src/index';

describe('original NOOR Memories catalog', () => {
  it('ships the planned page-template collection', () => {
    const templates = buildScrapbookTemplates();
    expect(templates).toHaveLength(100);
    expect(new Set(templates.map((t) => t.key)).size).toBe(100);
    expect(new Set(templates.map((t) => t.collection)).size).toBe(10);
    for (const t of templates) {
      expect(t.layout.elements.length).toBeGreaterThanOrEqual(3);
      expect(t.layout.schemaVersion).toBe(1);
      expect(t.provenance).toContain('NOOR');
    }
    // Each collection has 10 distinct layouts, not duplicates of one layout.
    const layouts = new Set(templates.map((t) => JSON.stringify(t.layout.elements.map((e) => [e.type, e.x, e.y, e.w, e.h]))));
    expect(layouts.size).toBe(100);
  });

  it('ships covers and decorative asset targets', () => {
    const covers = buildCovers();
    expect(covers).toHaveLength(30);
    expect(new Set(covers.map((c) => c.style)).size).toBe(9);
    expect(buildWeddingCovers()).toHaveLength(15);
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
    expect(filmTemplates).toHaveLength(10);
    expect(catalogCounts.templates).toBe(100);
    expect(assets.every((a) => a.provenance.includes('Original NOOR') && a.license.length > 0)).toBe(true);
    expect(new Set(assets.map((a) => a.id)).size).toBe(assets.length);
  });

  it('defines memory categories and album templates', () => {
    expect(memoryCategories.map((c) => c.key)).toContain('ramadan');
    expect(memoryCategories).toHaveLength(14);
    expect(albumTemplates.map((a) => a.name)).toContain('Our Wedding');
    expect(albumTemplates).toHaveLength(11);
  });
});

describe('scrapbook document engine', () => {
  it('normalises untrusted documents and clamps bounds', () => {
    const { document, issues } = normalizePageDocument({
      backgroundKey: '../evil',
      elements: [
        { type: 'photo', x: -2, y: 0.9, w: 4, h: 4, z: 5 },
        { type: 'text', text: 'x'.repeat(5000), fontSize: 500, x: 0.1, y: 0.1, w: 0.5, h: 0.2 },
        { type: 'script', x: 0, y: 0, w: 1, h: 1 },
        { type: 'text', text: 'bad id', id: 'bad id!' },
      ],
    });
    expect(document.backgroundKey).toBe('paper-ivory');
    expect(document.elements).toHaveLength(3);
    for (const e of document.elements) {
      expect(e.x).toBeGreaterThanOrEqual(0);
      expect(e.y).toBeGreaterThanOrEqual(0);
      expect(e.x + e.w).toBeLessThanOrEqual(1.0001);
      expect(e.y + e.h).toBeLessThanOrEqual(1.0001);
    }
    expect(document.elements.some((e) => e.type === 'text' && (e.text?.length ?? 0) <= 2000)).toBe(true);
  });

  it('limits elements and issues unique ids', () => {
    const many = Array.from({ length: 120 }, (_, i) => ({ type: 'shape', id: 'same', x: 0, y: 0, w: 0.1, h: 0.1 }));
    const { document, issues } = normalizePageDocument({ elements: many });
    expect(document.elements).toHaveLength(80);
    expect(new Set(document.elements.map((e) => e.id)).size).toBe(80);
    expect(issues.some((i) => i.includes('truncated'))).toBe(true);
  });

  it('instantiates templates with fresh ids and supports editing operations', () => {
    const template = buildScrapbookTemplates()[0]!;
    const page = instantiateTemplate({ layout: template.layout, pageSize: template.pageSize });
    expect(page.elements).toHaveLength(template.layout.elements.length);
    const ids = page.elements.map((e) => e.id);
    const again = instantiateTemplate({ layout: template.layout });
    expect(again.elements.map((e) => e.id)).not.toEqual(ids);

    const added = upsertElement(createBlankDocument(), { id: 'el_1', type: 'sticker', x: 0.2, y: 0.2, w: 0.2, h: 0.2, rotation: 0, z: 0, opacity: 1, assetKey: 'sticker-love-heart' });
    const dup = duplicateElementInDocument(added, 'el_1');
    expect(dup.document.elements).toHaveLength(2);
    expect(dup.element?.x).toBeGreaterThan(0.2);
    const reordered = reorderElements(dup.document, 'el_1', 'front');
    expect(reordered.elements.at(-1)?.id).toBe('el_1');
    const removed = removeElement(reordered, 'el_1');
    expect(removed.elements).toHaveLength(1);
  });

  it('computes alignment guides and snapping targets', () => {
    const doc = normalizePageDocument({ elements: [
      { id: 'a', type: 'photo', x: 0.1, y: 0.1, w: 0.3, h: 0.3 },
      { id: 'b', type: 'photo', x: 0.105, y: 0.5, w: 0.3, h: 0.3 },
    ] }).document;
    const guides = alignmentGuides(doc, 'b');
    expect(guides.some((g) => g.axis === 'x' && Math.abs(g.at - 0.1) < 0.001)).toBe(true);
  });
});

describe('memory helpers', () => {
  it('handles leap years and deterministic On This Day lookbacks', () => {
    expect(shiftedYearsIso('2024-02-29', 1)).toBe('2023-02-28');
    const lookbacks = onThisDayLookbacks('2026-12-18');
    expect(lookbacks.map((l) => l.date)).toEqual(['2026-11-18', '2025-12-18', '2024-12-18', '2023-12-18', '2021-12-18']);
  });

  it('calculates next anniversaries across year boundaries', () => {
    expect(nextOccurrence('2020-05-01', '2026-12-18')).toBe('2027-05-01');
    expect(nextOccurrence('2020-05-01', '2026-05-01')).toBe('2026-05-01');
    expect(nextOccurrence('2020-02-29', '2026-01-01')).toBe('2026-02-28');
  });

  it('builds calendar grids starting on Monday', () => {
    const cells = monthGrid('2026-12');
    expect(cells).toHaveLength(42);
    expect(cells.find((c) => c.date === '2026-12-01')?.inMonth).toBe(true);
    expect(cells[0]!.weekday).toBe(0);
  });

  it('enforces storage policy defaults and media kinds', () => {
    expect(storagePolicy(false).limitBytes).toBe(1024 ** 3);
    expect(storagePolicy(true).limitBytes).toBe(20 * 1024 ** 3);
    expect(storagePolicy(true, { plusBytes: 5 })).toMatchObject({ limitBytes: 5 });
    expect(mediaKindForMime('video/mp4')).toBe('video');
    expect(mediaKindForMime('image/heic; charset=x')).toBe('image');
    expect(mediaKindForMime('application/x-msdownload')).toBeNull();
    expect(maxBytesForKind('video')).toBeGreaterThan(maxBytesForKind('image'));
    expect(normalizeSearchText('  Our   Nikah ', null)).toBe('our nikah');
  });

  it('compiles a deterministic film timeline capped at five minutes', () => {
    const template = filmTemplates[0]!;
    const items = Array.from({ length: 100 }, (_, i) => ({ id: `i${i}`, kind: 'photo' as const }));
    const timeline = buildFilmTimeline(template, items, '16:9');
    expect(timeline.totalDurationMs).toBeLessThanOrEqual(5 * 60 * 1000);
    expect(timeline.items.length).toBeLessThan(100);
    expect(timeline.items[0]!.startMs).toBe(0);
    expect(timeline.items[1]!.startMs).toBe(timeline.items[0]!.endMs);
    const again = buildFilmTimeline(template, items, '16:9');
    expect(again).toEqual(timeline);
  });

  it('generates a valid dependency-free PDF keepsake', () => {
    const pdf = buildTextPdf('Our Anniversary', [{ text: 'Aisha & Bilal', size: 16, bold: true }, { text: 'Five years together (2021-2026)' }]);
    const text = new TextDecoder().decode(pdf);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('xref');
    expect(text).toContain('%%EOF');
    expect(text).toContain('Our Anniversary');
    expect(text).toContain('Aisha & Bilal');
  });
});
