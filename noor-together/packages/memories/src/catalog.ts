/**
 * Original NOOR Memories catalog: page templates, covers, stickers, frames, textures, tapes, stationery,
 * capsule art, anniversary cards, postcards, wedding covers and memory-film templates.
 *
 * Everything is defined procedurally as structured metadata + original vector "motif" keys. No third-party
 * artwork, photography, brand assets or unlicensed fonts are included. Each item records its provenance and
 * licence (original NOOR work, CC0-equivalent internal licence).
 */
import { memoriesCollections, type MemoriesCollectionKey } from '@noor-together/design-tokens';
import { normalizePageDocument, type PageDocument, type PageElement } from './scrapbook';

export const ORIGINAL_PROVENANCE = 'Original NOOR Together procedural artwork';
export const ORIGINAL_LICENSE = 'NOOR Together original work';

export interface MemoryCategoryDef {
  key: string; name: string; description: string; icon: string; position: number;
}

export const memoryCategories: MemoryCategoryDef[] = [
  { key: 'everyday', name: 'Everyday moments', description: 'Ordinary days worth keeping.', icon: 'sunny-outline', position: 0 },
  { key: 'nikah', name: 'Nikah', description: 'Your nikah ceremony and vows.', icon: 'heart-circle-outline', position: 1 },
  { key: 'wedding', name: 'Wedding', description: 'The wedding day and celebrations.', icon: 'sparkles-outline', position: 2 },
  { key: 'anniversary', name: 'Anniversary', description: 'Years and milestones celebrated together.', icon: 'calendar-outline', position: 3 },
  { key: 'travel', name: 'Travel', description: 'Journeys, trips and places shared.', icon: 'airplane-outline', position: 4 },
  { key: 'family', name: 'Family', description: 'Family moments and gatherings.', icon: 'people-outline', position: 5 },
  { key: 'celebrations', name: 'Celebrations', description: 'Birthdays, graduations and joyful days.', icon: 'gift-outline', position: 6 },
  { key: 'ramadan', name: 'Ramadan', description: 'Ramadan memories together.', icon: 'moon-outline', position: 7 },
  { key: 'eid', name: 'Eid', description: 'Eid celebrations and traditions.', icon: 'star-outline', position: 8 },
  { key: 'hajj_umrah', name: 'Hajj & Umrah', description: 'Pilgrimage memories.', icon: 'compass-outline', position: 9 },
  { key: 'achievements', name: 'Achievements', description: 'Goals reached and proud moments.', icon: 'trophy-outline', position: 10 },
  { key: 'special_occasions', name: 'Special occasions', description: 'Other meaningful occasions.', icon: 'ribbon-outline', position: 11 },
  { key: 'shared_activities', name: 'Shared activities', description: 'Things you love doing together.', icon: 'color-palette-outline', position: 12 },
  { key: 'reflections', name: 'Personal reflections', description: 'Thoughts and lessons you choose to keep.', icon: 'leaf-outline', position: 13 },
];

export const albumTemplates = [
  { key: 'wedding', name: 'Our Wedding', description: 'The wedding day, family and celebration.', category: 'wedding' },
  { key: 'nikah', name: 'Our Nikah', description: 'The nikah ceremony and vows.', category: 'nikah' },
  { key: 'honeymoon', name: 'Our Honeymoon', description: 'The first trip as a married couple.', category: 'travel' },
  { key: 'everyday', name: 'Everyday Together', description: 'Small ordinary moments worth remembering.', category: 'everyday' },
  { key: 'travel', name: 'Travel Adventures', description: 'Places visited and journeys shared.', category: 'travel' },
  { key: 'ramadan', name: 'Ramadan Together', description: 'Suhoor, iftar, prayers and quiet nights.', category: 'ramadan' },
  { key: 'eid', name: 'Eid Memories', description: 'Eid mornings, visits and celebrations.', category: 'eid' },
  { key: 'family', name: 'Family Moments', description: 'Parents, siblings, children and gatherings.', category: 'family' },
  { key: 'home', name: 'Our Home', description: 'The home you are building together.', category: 'special_occasions' },
  { key: 'anniversaries', name: 'Anniversaries', description: 'Each year you celebrate together.', category: 'anniversary' },
  { key: 'favorites', name: 'Favorite Moments', description: 'The memories you both love most.', category: 'everyday' },
] as const;

/* ------------------------------------------------------------------------------------------------------------
 * Page templates — 10 collections × 10 distinct layout archetypes = 100 original pages.
 * ---------------------------------------------------------------------------------------------------------- */

const collectionSlugs: MemoriesCollectionKey[] = [
  'wedding_elegance', 'our_nikah', 'romantic_botanical', 'everyday_moments', 'travel_journal',
  'vintage_memories', 'ramadan_together', 'eid_celebrations', 'anniversary_luxury', 'modern_minimalist',
];

const templateNames: Record<MemoriesCollectionKey, string[]> = {
  wedding_elegance: ['Champagne Vows', 'Ivory Lace', 'Golden Arch', 'Silk Ribbon', 'Candlelight', 'Pearl Button', 'Garden Ceremony', 'The Promise', 'Evening Reception', 'First Dance'],
  our_nikah: ['Nikah Blessing', 'Warm Ivory', 'Geometric Light', 'Garden Courtyard', 'The Vow', 'Family Blessing', 'Lantern Glow', 'Quiet Dua', 'Sacred Promise', 'Two Hearts'],
  romantic_botanical: ['Rose Garden', 'Jasmine Morning', 'Wildflower Meadow', 'Peony Blush', 'Olive Branch', 'Lavender Field', 'Soft Petals', 'Botanical Frame', 'Pressed Flowers', 'Spring Letter'],
  everyday_moments: ['Slow Morning', 'Coffee for Two', 'Sunday Kitchen', 'Evening Walk', 'Little Joys', 'At Home', 'Rainy Afternoon', 'Everyday Magic', 'Together Ordinary', 'Simple Days'],
  travel_journal: ['Boarding Pass', 'Old Town Map', 'Mountain Air', 'Seaside Postcard', 'Night Train', 'City Lights', 'Desert Road', 'Harbour Morning', 'Travel Notes', 'Far From Home'],
  vintage_memories: ['Film Roll', 'Sepia Afternoon', 'Kodak Frame', 'Old Letter', 'Polaroid 1978', 'Paper & Ink', 'Nostalgia', 'The Album', 'Memory Lane', 'Golden Hour'],
  ramadan_together: ['Lantern Nights', 'Iftar Table', 'Midnight Prayer', 'Crescent Sky', 'Quiet Suhoor', 'Ramadan Courtyard', 'Last Ten Nights', 'Moonlit Dua', 'Sweet Dates', 'Family Iftar'],
  eid_celebrations: ['Eid Morning', 'Gift Table', 'Festive Bunting', 'Henna & Joy', 'Eid Visitor', 'Celebration Meal', 'Colorful Hearts', 'Family Eid', 'Sweet Greetings', 'Eid Gathering'],
  anniversary_luxury: ['Golden Year', 'The Letter', 'Champagne Toast', 'Five Years', 'Forever Vows', 'Anniversary Rose', 'Gold Frame', 'Together Again', 'A Thousand Days', 'Our Next Chapter'],
  modern_minimalist: ['White Space', 'One Photograph', 'Quiet Caption', 'Gallery Wall', 'Square Story', 'Editorial', 'Less Is More', 'Still Life', 'The Essentials', 'Clean Lines'],
};

interface ArchetypeResult { pageSize: 'portrait' | 'square' | 'landscape'; elements: Omit<PageElement, 'id'>[] }

const base = (partial: Partial<PageElement> & { type: PageElement['type']; x: number; y: number; w: number; h: number; z: number }): Omit<PageElement, 'id'> => ({
  rotation: 0, opacity: 1, ...partial,
} as Omit<PageElement, 'id'>);

function archetype(index: number, c: MemoriesCollectionKey, accent: string, ink: string, paper: string, foliage: string, decoA: string, decoB: string): ArchetypeResult {
  const serifFont = 'serif' as const;
  switch (index) {
    case 0: return { pageSize: 'portrait', elements: [
      base({ type: 'photo', x: 0.06, y: 0.06, w: 0.88, h: 0.6, z: 0, frameKey: 'frame-champagne', caption: 'Our favorite photograph' }),
      base({ type: 'tape', x: 0.38, y: 0.02, w: 0.24, h: 0.08, z: 1, assetKey: decoA, rotation: -3 }),
      base({ type: 'text', x: 0.1, y: 0.72, w: 0.8, h: 0.07, z: 2, text: 'A day to remember', fontFamily: serifFont, fontSize: 28, color: ink, align: 'center' }),
      base({ type: 'text', x: 0.16, y: 0.82, w: 0.68, h: 0.09, z: 3, text: 'Add the date and a few words…', fontFamily: 'hand', fontSize: 14, color: accent, align: 'center' }),
      base({ type: 'sticker', x: 0.08, y: 0.84, w: 0.12, h: 0.1, z: 4, assetKey: decoB, decorative: true }),
    ] };
    case 1: return { pageSize: 'portrait', elements: [
      base({ type: 'tape', x: 0.1, y: 0.09, w: 0.18, h: 0.06, z: 5, assetKey: decoA, rotation: -10 }),
      base({ type: 'photo', x: 0.1, y: 0.12, w: 0.46, h: 0.42, z: 1, rotation: -4, frameKey: 'frame-ivory', caption: 'Photo one' }),
      base({ type: 'photo', x: 0.46, y: 0.4, w: 0.44, h: 0.4, z: 2, rotation: 3, frameKey: 'frame-ivory', caption: 'Photo two' }),
      base({ type: 'sticker', x: 0.76, y: 0.14, w: 0.16, h: 0.14, z: 3, assetKey: decoB, decorative: true }),
      base({ type: 'text', x: 0.14, y: 0.84, w: 0.72, h: 0.1, z: 4, text: 'Two moments, one story', fontFamily: 'hand', fontSize: 18, color: ink, align: 'center' }),
    ] };
    case 2: return { pageSize: 'portrait', elements: [
      base({ type: 'photo', x: 0.05, y: 0.08, w: 0.52, h: 0.74, z: 0, frameKey: 'frame-minimal', caption: 'Editorial portrait' }),
      base({ type: 'shape', x: 0.6, y: 0.12, w: 0.34, h: 0.68, z: -1, shape: 'arch', color: paper }),
      base({ type: 'text', x: 0.63, y: 0.2, w: 0.28, h: 0.16, z: 2, text: 'Our chapter', fontFamily: serifFont, fontSize: 26, color: ink }),
      base({ type: 'line', x: 0.63, y: 0.4, w: 0.2, h: 0.01, z: 3, shape: 'line', color: accent }),
      base({ type: 'text', x: 0.63, y: 0.44, w: 0.28, h: 0.28, z: 4, text: 'Write what this moment meant to you both.', fontFamily: 'sans', fontSize: 12, color: ink, lineSpacing: 1.4 }),
      base({ type: 'sticker', x: 0.78, y: 0.76, w: 0.14, h: 0.12, z: 5, assetKey: decoA, decorative: true }),
    ] };
    case 3: return { pageSize: 'portrait', elements: [
      base({ type: 'shape', x: 0.07, y: 0.06, w: 0.86, h: 0.88, z: 0, shape: 'rect', color: paper, cornerRadius: 10 }),
      base({ type: 'text', x: 0.14, y: 0.12, w: 0.72, h: 0.16, z: 2, text: 'Dear us,', fontFamily: 'hand', fontSize: 30, color: ink }),
      base({ type: 'text', x: 0.14, y: 0.3, w: 0.72, h: 0.34, z: 3, text: 'A letter to this season of our life. Write freely — this page is yours.', fontFamily: serifFont, fontSize: 16, color: ink, lineSpacing: 1.6, align: 'left' }),
      base({ type: 'photo', x: 0.14, y: 0.68, w: 0.42, h: 0.22, z: 4, frameKey: 'frame-film', caption: 'A small photograph' }),
      base({ type: 'sticker', x: 0.66, y: 0.68, w: 0.2, h: 0.2, z: 5, assetKey: decoB, decorative: true }),
    ] };
    case 4: return { pageSize: 'square', elements: [
      base({ type: 'photo', x: 0.06, y: 0.06, w: 0.52, h: 0.52, z: 0, frameKey: 'frame-linen', caption: 'Large photo' }),
      base({ type: 'photo', x: 0.6, y: 0.06, w: 0.34, h: 0.3, z: 1, frameKey: 'frame-linen', caption: 'Small photo' }),
      base({ type: 'photo', x: 0.6, y: 0.38, w: 0.34, h: 0.2, z: 2, frameKey: 'frame-linen', caption: 'Small photo' }),
      base({ type: 'text', x: 0.08, y: 0.66, w: 0.84, h: 0.12, z: 3, text: 'A collage of little moments', fontFamily: serifFont, fontSize: 24, color: ink, align: 'center' }),
      base({ type: 'tape', x: 0.42, y: 0.62, w: 0.18, h: 0.06, z: 4, assetKey: decoA, rotation: 2 }),
      base({ type: 'text', x: 0.16, y: 0.8, w: 0.68, h: 0.1, z: 5, text: 'Write a caption here', fontFamily: 'hand', fontSize: 15, color: accent, align: 'center' }),
    ] };
    case 5: return { pageSize: 'portrait', elements: [
      base({ type: 'shape', x: 0.12, y: 0.08, w: 0.76, h: 0.84, z: 0, shape: 'rect', color: paper }),
      base({ type: 'photo', x: 0.2, y: 0.16, w: 0.6, h: 0.54, z: 1, frameKey: 'frame-gold-leaf', caption: 'Framed memory' }),
      base({ type: 'text', x: 0.18, y: 0.74, w: 0.64, h: 0.08, z: 2, text: 'The centerpiece', fontFamily: serifFont, fontSize: 24, color: ink, align: 'center' }),
      base({ type: 'text', x: 0.24, y: 0.83, w: 0.52, h: 0.06, z: 3, text: 'A quiet caption', fontFamily: 'sans', fontSize: 11, color: accent, align: 'center' }),
      base({ type: 'sticker', x: 0.06, y: 0.06, w: 0.14, h: 0.12, z: 4, assetKey: decoA, decorative: true }),
      base({ type: 'sticker', x: 0.8, y: 0.82, w: 0.14, h: 0.12, z: 5, assetKey: decoB, decorative: true }),
    ] };
    case 6: return { pageSize: 'portrait', elements: [
      base({ type: 'photo', x: 0.06, y: 0.08, w: 0.88, h: 0.46, z: 0, frameKey: 'frame-postcard', caption: 'Postcard view' }),
      base({ type: 'sticker', x: 0.72, y: 0.56, w: 0.18, h: 0.14, z: 1, assetKey: decoA, rotation: 4, decorative: true }),
      base({ type: 'shape', x: 0.06, y: 0.58, w: 0.6, h: 0.34, z: 2, shape: 'rect', color: paper, cornerRadius: 6 }),
      base({ type: 'text', x: 0.1, y: 0.62, w: 0.5, h: 0.1, z: 3, text: 'Greetings from…', fontFamily: serifFont, fontSize: 22, color: ink }),
      base({ type: 'text', x: 0.1, y: 0.74, w: 0.5, h: 0.14, z: 4, text: 'A few lines about the place and the day.', fontFamily: 'hand', fontSize: 14, color: ink }),
      base({ type: 'line', x: 0.08, y: 0.92, w: 0.84, h: 0.01, z: 5, shape: 'line', color: accent }),
    ] };
    case 7: return { pageSize: 'portrait', elements: [
      base({ type: 'shape', x: 0.04, y: 0.1, w: 0.92, h: 0.76, z: 0, shape: 'rect', color: '#2B2622', cornerRadius: 4 }),
      base({ type: 'photo', x: 0.08, y: 0.16, w: 0.26, h: 0.24, z: 1, frameKey: 'frame-film', caption: 'Frame 1' }),
      base({ type: 'photo', x: 0.37, y: 0.16, w: 0.26, h: 0.24, z: 2, frameKey: 'frame-film', caption: 'Frame 2' }),
      base({ type: 'photo', x: 0.66, y: 0.16, w: 0.26, h: 0.24, z: 3, frameKey: 'frame-film', caption: 'Frame 3' }),
      base({ type: 'text', x: 0.1, y: 0.46, w: 0.8, h: 0.08, z: 4, text: 'Summer, remembered', fontFamily: serifFont, fontSize: 24, color: '#F4E8D6', align: 'center' }),
      base({ type: 'text', x: 0.16, y: 0.58, w: 0.68, h: 0.2, z: 5, text: 'Three frames from a day we never want to forget.', fontFamily: 'hand', fontSize: 15, color: '#E7D2B6', align: 'center', lineSpacing: 1.5 }),
      base({ type: 'sticker', x: 0.05, y: 0.68, w: 0.12, h: 0.1, z: 6, assetKey: decoA, decorative: true }),
    ] };
    case 8: return { pageSize: 'portrait', elements: [
      base({ type: 'text', x: 0.1, y: 0.1, w: 0.8, h: 0.24, z: 0, text: '“Some memories are felt before they are spoken.”', fontFamily: serifFont, fontSize: 26, color: ink, align: 'center', lineSpacing: 1.3 }),
      base({ type: 'line', x: 0.32, y: 0.37, w: 0.36, h: 0.01, z: 1, shape: 'line', color: accent }),
      base({ type: 'photo', x: 0.08, y: 0.44, w: 0.5, h: 0.42, z: 2, frameKey: 'frame-vintage', caption: 'Photograph' }),
      base({ type: 'photo', x: 0.62, y: 0.5, w: 0.3, h: 0.3, z: 3, rotation: 5, frameKey: 'frame-ivory', caption: 'Small photo' }),
      base({ type: 'tape', x: 0.56, y: 0.44, w: 0.14, h: 0.05, z: 4, assetKey: decoB, rotation: -6 }),
      base({ type: 'sticker', x: 0.78, y: 0.82, w: 0.14, h: 0.12, z: 5, assetKey: decoA, decorative: true }),
    ] };
    default: return { pageSize: 'portrait', elements: [
      base({ type: 'text', x: 0.1, y: 0.1, w: 0.62, h: 0.12, z: 0, text: 'Quietly, together.', fontFamily: serifFont, fontSize: 30, color: ink }),
      base({ type: 'line', x: 0.1, y: 0.25, w: 0.22, h: 0.01, z: 1, shape: 'line', color: accent }),
      base({ type: 'photo', x: 0.34, y: 0.34, w: 0.58, h: 0.56, z: 2, frameKey: 'frame-minimal', caption: 'One photograph' }),
      base({ type: 'text', x: 0.1, y: 0.72, w: 0.24, h: 0.14, z: 3, text: 'Add a short note about this day.', fontFamily: 'sans', fontSize: 11, color: ink, lineSpacing: 1.5 }),
      base({ type: 'sticker', x: 0.82, y: 0.24, w: 0.1, h: 0.09, z: 4, assetKey: decoB, decorative: true, opacity: 0.8 }),
    ] };
  }
}

const collectionDecoration: Record<MemoriesCollectionKey, [string, string]> = {
  wedding_elegance: ['sticker-wedding-rings', 'sticker-wedding-bouquet'],
  our_nikah: ['sticker-nikah-geometric-star', 'sticker-nikah-arch'],
  romantic_botanical: ['sticker-botanical-rose', 'sticker-botanical-eucalyptus'],
  everyday_moments: ['sticker-home-teapot', 'sticker-stationery-tape'],
  travel_journal: ['sticker-travel-compass', 'sticker-travel-postcard'],
  vintage_memories: ['sticker-home-frame', 'sticker-stationery-stamp'],
  ramadan_together: ['sticker-ramadan-lantern', 'sticker-ramadan-crescent'],
  eid_celebrations: ['sticker-eid-gift', 'sticker-eid-flower-garland'],
  anniversary_luxury: ['sticker-love-ribbon', 'sticker-love-seal'],
  modern_minimalist: ['sticker-stationery-paperclip', 'sticker-botanical-olive'],
};

export interface ScrapbookTemplateSeed {
  key: string; collection: MemoriesCollectionKey; name: string; description: string;
  pageSize: 'portrait' | 'square' | 'landscape'; layout: PageDocument; palette: readonly string[];
  decorations: string[]; premium: boolean; position: number; status: 'published'; version: number;
  provenance: string; license: string;
}

export function buildScrapbookTemplates(): ScrapbookTemplateSeed[] {
  const out: ScrapbookTemplateSeed[] = [];
  let position = 0;
  for (const [ci, collection] of collectionSlugs.entries()) {
    const palette = memoriesCollections[collection];
    const [decoA, decoB] = collectionDecoration[collection];
    for (let i = 0; i < 10; i++) {
      const layout = archetype(i, collection, palette.accent, palette.ink, palette.paper, palette.foliage, decoA, decoB);
      // Give every collection its own spatial variation (mirrored set + gentle inset) so pages are not copies.
      const mirror = ci % 2 === 1;
      const dx = ((ci % 5) - 2) * 0.008;
      const dy = Math.floor(ci / 5) * 0.012;
      const varied = layout.elements.map((e) => {
        const rawX = mirror ? 1 - e.x - e.w : e.x;
        const x = Math.min(1 - e.w, Math.max(0, rawX + dx));
        const y = Math.min(1 - e.h, Math.max(0, e.y + dy));
        const align = e.align ? (mirror ? (e.align === 'left' ? 'right' : e.align === 'right' ? 'left' : 'center') : e.align) : e.align;
        return { ...e, x, y, align, rotation: mirror ? -(e.rotation ?? 0) : e.rotation };
      });
      const doc = normalizePageDocument({ schemaVersion: 1, backgroundKey: 'paper-default', elements: varied }).document;
      const slug = String(i + 1).padStart(2, '0');
      out.push({
        key: `tpl-${collection.replaceAll('_', '-')}-${slug}`,
        collection, name: templateNames[collection][i]!, description: `${memoriesCollections[collection].name} portrait layout using ${palette.paper} paper and ${palette.accent} accents.`,
        pageSize: layout.pageSize, layout: doc,
        palette: [palette.paper, palette.ink, palette.accent, palette.secondary, palette.foliage],
        decorations: [decoA, decoB], premium: i >= 7, position: position++, status: 'published', version: 1,
        provenance: ORIGINAL_PROVENANCE, license: ORIGINAL_LICENSE,
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------------------
 * Covers (30), wedding covers (15) and other assets.
 * ---------------------------------------------------------------------------------------------------------- */

const coverStyleNames: [string, string[]][] = [
  ['linen', ['Ivory Linen', 'Sage Linen', 'Dusty Rose Linen', 'Midnight Linen']],
  ['leather', ['Espresso Leather', 'Cognac Leather', 'Navy Leather']],
  ['botanical', ['Botanical Press', 'Rose Garden Cover', 'Olive & Sage']],
  ['wedding', ['Champagne Wedding', 'Ivory & Gold Wedding', 'Lace & Pearl', 'Wedding Garden']],
  ['minimal', ['Minimal Ivory', 'Minimal Sand', 'Minimal Charcoal']],
  ['vintage', ['Vintage Postcard', 'Old Library', 'Sepia Album']],
  ['islamic-geometric', ['Geometric Ivory', 'Geometric Navy', 'Geometric Emerald']],
  ['travel', ['Passport Cover', 'Travel Linen', 'Map Atlas']],
  ['anniversary', ['Golden Anniversary', 'Rose Anniversary', 'Ten Years Cover', 'Forever Gold']],
];

export interface CoverSeed {
  key: string; name: string; style: string; description: string; palette: string[];
  patternKey: string; textureKey: string; illustrationKey: string; premium: boolean; position: number;
  status: 'published'; version: number; provenance: string; license: string;
}

export function buildCovers(): CoverSeed[] {
  const styles = coverStyleNames;
  const paletteByStyle: Record<string, string[]> = {
    linen: ['#FAF3EA', '#4C3B32', '#C4A16D'], leather: ['#6B4A3A', '#F8EEE2', '#D9B4A0'],
    botanical: ['#F6F1E7', '#466052', '#B77D79'], wedding: ['#FFF9EF', '#5A4638', '#C4A16D'],
    minimal: ['#FBFAF7', '#2D2D2D', '#B8A58E'], vintage: ['#E8DAC3', '#533F32', '#9C6B4F'],
    'islamic-geometric': ['#20334A', '#EFE3C9', '#C4A16D'], travel: ['#F2E8D7', '#3F4B45', '#B08968'],
    anniversary: ['#2B2730', '#F5E7CE', '#C4A16D'],
  };
  const out: CoverSeed[] = [];
  let position = 0;
  for (const [style, names] of styles) {
    for (const name of names) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      out.push({
        key: `cover-${slug}`, name, style, description: `${name} — original ${style} inspired scrapbook cover with tactile paper and refined typography.`,
        palette: paletteByStyle[style]!, patternKey: style === 'islamic-geometric' ? 'geometric' : style === 'botanical' ? 'botanical' : style === 'travel' ? 'map' : 'linen',
        textureKey: style === 'linen' ? 'texture-linen' : style === 'leather' ? 'texture-leather' : style === 'vintage' ? 'texture-vintage-paper' : style === 'wedding' ? 'texture-cotton-rag' : 'texture-paper',
        illustrationKey: style === 'botanical' ? 'botanical-sprig' : style === 'travel' ? 'travel-compass' : style === 'anniversary' ? 'anniversary-rings' : style === 'islamic-geometric' ? 'geometric-star' : style,
        premium: position % 5 === 4, position: position++, status: 'published', version: 1, provenance: ORIGINAL_PROVENANCE, license: ORIGINAL_LICENSE,
      });
    }
  }
  return out;
}

export function buildWeddingCovers(): Array<{ key: string; name: string; description: string; palette: string[]; patternKey: string; illustrationKey: string; premium: boolean; position: number; provenance: string; license: string }> {
  const entries: [string, string, string[]][] = [
    ['Champagne Vows', 'Ivory and champagne gold with botanical corners.', ['#FFF9EF', '#C4A16D', '#D9B4A0']],
    ['Nikah Garden', 'Warm ivory with emerald foliage and geometric border.', ['#FAF6EA', '#2E5D52', '#C4A16D']],
    ['Lace & Pearl', 'Soft cream lace pattern with pearl accents.', ['#FCF8F0', '#D8C7B2', '#FFFFFF']],
    ['Golden Hour', 'Warm amber paper with a fine gold arch.', ['#F6E8D2', '#B98A4E', '#5A4638']],
    ['Midnight Wedding', 'Deep navy with gold line art and stars.', ['#1C2A40', '#E2C48C', '#F7EEDC']],
    ['Botanical Bride', 'Blush paper with hand-drawn roses and sage leaves.', ['#FBF1F0', '#B77D79', '#7C9480']],
    ['Ivory Minimal', 'Uncluttered ivory with one thin rule.', ['#FDFBF7', '#3B3935', '#C9B79C']],
    ['Romantic Rose', 'Rose-tinted paper with soft petals and gold script.', ['#F8E8E6', '#A96263', '#C4A16D']],
    ['Emerald Vows', 'Deep emerald with ivory arabesque border.', ['#1E463C', '#F6EDDA', '#D6B477']],
    ['Blush Garden', 'Garden party palette with daisies and ribbons.', ['#FFF6F4', '#D68FA4', '#8CAA8F']],
    ['Old World', 'Vintage parchment with botanical sepia details.', ['#EFE2CC', '#6B5140', '#A77B58']],
    ['Pearl & Sage', 'Quiet sage linen with pearl white lettering.', ['#EFF2EC', '#50675B', '#D9D2C2']],
    ['Sunset Vows', 'Warm terracotta and cream for evening ceremonies.', ['#F9E9DC', '#B56E55', '#C4A16D']],
    ['Royal Navy', 'Midnight blue with champagne foil ornament.', ['#1F2C45', '#D9B4A0', '#F6EFE4']],
    ['Our Nikah', 'Respectful geometric motifs on warm ivory.', ['#FBF4E7', '#7A6440', '#3D6B5E']],
  ];
  return entries.map(([name, description, palette], position) => ({
    key: `wedding-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, description, palette,
    patternKey: position % 3 === 1 ? 'geometric' : position % 3 === 2 ? 'botanical' : 'arch',
    illustrationKey: position % 4 === 0 ? 'anniversary-rings' : position % 4 === 1 ? 'geometric-star' : position % 4 === 2 ? 'botanical-sprig' : 'wedding-arch',
    premium: position >= 10, position, provenance: ORIGINAL_PROVENANCE, license: ORIGINAL_LICENSE,
  }));
}

export interface DecorAssetSeed {
  id: string; kind: string; key: string; name: string; collection: string; description: string;
  data: Record<string, unknown>; premium: boolean; status: 'published'; position: number;
  provenance: string; license: string; version: number;
}

function slugify(value: string) { return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

const stickerGroups: Array<{ group: string; palette: string[]; motifs: string[] }> = [
  { group: 'botanical', palette: ['#8E9E86', '#B77D79', '#D9B4A0'], motifs: ['rose', 'peony', 'olive', 'jasmine', 'lavender', 'eucalyptus', 'fern', 'tulip', 'daisy', 'wildflower'] },
  { group: 'celestial', palette: ['#26334D', '#C4A16D', '#D9B4A0'], motifs: ['crescent', 'star', 'sun', 'moon-phase', 'comet', 'constellation', 'planet', 'eclipse', 'starburst', 'night-sky'] },
  { group: 'wedding', palette: ['#FAF3EA', '#C4A16D', '#B77D79'], motifs: ['rings', 'veil', 'bouquet', 'cake', 'champagne', 'arch', 'lace', 'vow', 'invitation', 'confetti'] },
  { group: 'nikah', palette: ['#F7F1E3', '#C4A16D', '#2E5D52'], motifs: ['geometric-star', 'arabesque', 'arch', 'lantern', 'prayer-beads', 'date-fruit', 'palace', 'tile', 'crescent-door', 'calligraphy-frame'] },
  { group: 'travel', palette: ['#F2E8D7', '#B08968', '#3F4B45'], motifs: ['airplane', 'compass', 'map', 'suitcase', 'passport', 'camera', 'postcard', 'mountain', 'sailboat', 'beach-umbrella'] },
  { group: 'ramadan', palette: ['#26334D', '#C4A16D', '#2E5D52'], motifs: ['lantern', 'crescent', 'dates', 'prayer-mat', 'mosque-arch', 'lantern-string', 'quran-stand', 'star-lantern', 'moon-garland', 'lantern-cluster'] },
  { group: 'eid', palette: ['#D45D8C', '#C4A16D', '#8AB79C'], motifs: ['gift', 'bunting', 'flower-garland', 'star-cookie', 'henna', 'festive-cup', 'lantern', 'crescent-ornament', 'sweets', 'balloon'] },
  { group: 'love', palette: ['#B77D79', '#C4A16D', '#D45D8C'], motifs: ['heart', 'envelope', 'seal', 'ribbon', 'key', 'lock', 'letter', 'speech-bubble', 'cup', 'music-note'] },
  { group: 'home', palette: ['#D9B4A0', '#8E9E86', '#624B43'], motifs: ['house', 'window', 'plant', 'teapot', 'frame', 'candle', 'bookshelf', 'key', 'mug', 'lamp'] },
  { group: 'stationery', palette: ['#E9D8C7', '#B77D79', '#26334D'], motifs: ['tape', 'paperclip', 'stamp', 'pencil', 'scissors', 'button', 'ribbon-bow', 'wax-seal', 'tag', 'notebook'] },
];

const frameStyles = ['champagne', 'ivory', 'gold-leaf', 'botanical', 'film', 'lace', 'minimal', 'vintage', 'arch', 'linen'];
const frameVariants = ['classic', 'thin', 'wide', 'deckled'];
const framePalettes: Record<string, string[]> = {
  champagne: ['#E9D8C7', '#C4A16D'], ivory: ['#FAF3EA', '#D9B4A0'], 'gold-leaf': ['#C4A16D', '#F6E7C4'], botanical: ['#8E9E86', '#FAF3EA'],
  film: ['#2B2622', '#F4E8D6'], lace: ['#FFFFFF', '#E9D8C7'], minimal: ['#FFFFFF', '#D8D2C8'], vintage: ['#E8DAC3', '#7C5F48'],
  arch: ['#B77D79', '#FAF3EA'], linen: ['#E8DFD2', '#9C8B79'],
};
const textureNames: [string, string, string[]][] = [
  ['paper-ivory', 'Warm Ivory Paper', ['#FAF3EA', '#EFE3D2']], ['paper-default', 'Natural Paper', ['#F7F2EA', '#E5D8C7']],
  ['paper-parchment', 'Aged Parchment', ['#E9D8C7', '#D4BCA0']], ['paper-linen', 'Linen Grain', ['#F1E9DD', '#D9CBB8']],
  ['paper-cotton-rag', 'Cotton Rag', ['#FBF8F2', '#E8DFD0']], ['paper-kraft', 'Kraft Paper', ['#D9BF9E', '#B89872']],
  ['paper-vintage-paper', 'Vintage Paper', ['#E8DAC3', '#C9B391']], ['paper-watercolor', 'Watercolour Wash', ['#F6F0E8', '#E3D5C6']],
  ['paper-marble', 'Soft Marble', ['#F7F5F1', '#DCD6CC']], ['paper-handmade', 'Handmade Deckle', ['#F4ECDD', '#DFD0B8']],
  ['paper-midnight', 'Midnight Navy Paper', ['#26334D', '#1B263B']], ['paper-blush', 'Blush Paper', ['#FCE8F0', '#F4D2DF']],
  ['paper-sage', 'Sage Paper', ['#EDF2EA', '#D5E0D0']], ['paper-champagne', 'Champagne Paper', ['#F4E6D2', '#E1C9AA']],
  ['paper-espresso', 'Espresso Paper', ['#4A3B35', '#352B27']], ['paper-sky', 'Pale Sky Paper', ['#EDF3F8', '#D3E0EB']],
  ['paper-grid', 'Notebook Grid', ['#FAF9F5', '#DCE2E8']], ['paper-dots', 'Bullet Dots', ['#FBFAF6', '#D7D2C5']],
  ['paper-floral', 'Floral Tissue', ['#FBF3F1', '#EBD3CF']], ['paper-gold-fleck', 'Gold Fleck', ['#F7EFE1', '#D9B882']],
];
const tapeNames = ['linen', 'washi-rose', 'washi-sage', 'gold-foil', 'lace', 'vintage-news', 'stripe-ivory', 'grid-navy', 'polka-blush', 'botanical', 'kraft', 'masking-gold', 'check-rose', 'stamp-post', 'muslin', 'silk-ribbon', 'sparkle', 'terracotta', 'ocean-stripe', 'honeycomb'];
const stationeryNames: [string, string][] = [
  ['minimal-ivory', 'Minimal Ivory'], ['rose-letter', 'Rose Letter'], ['botanical-sprig', 'Botanical Sprig'], ['midnight-gold', 'Midnight & Gold'],
  ['ramadan-lantern', 'Ramadan Lantern'], ['eid-festive', 'Eid Festive'], ['travel-postcard', 'Travel Postcard'], ['vintage-typewriter', 'Vintage Typewriter'],
  ['linen-ivory', 'Linen Ivory'], ['silk-blush', 'Silk Blush'], ['sage-garden', 'Sage Garden'], ['champagne-foil', 'Champagne Foil'],
  ['ocean-mist', 'Ocean Mist'], ['dawn-sky', 'Dawn Sky'], ['pressed-flower', 'Pressed Flower'], ['gold-arch', 'Gold Arch'],
  ['watercolor-wash', 'Watercolour Wash'], ['storybook', 'Storybook'], ['letterpress', 'Letterpress'], ['desk-note', 'Desk Note'],
  ['anniversary-gold', 'Anniversary Gold'], ['heirloom', 'Heirloom'], ['boho-sun', 'Boho Sun'], ['cottage-garden', 'Cottage Garden'],
  ['paper-bag', 'Paper Bag'], ['folded-note', 'Folded Note'], ['grid-card', 'Grid Card'], ['soft-cloud', 'Soft Cloud'],
  ['terracotta', 'Terracotta'], ['celebration', 'Celebration'],
];
const capsuleStyles: [string, string][] = [
  ['vintage-wooden-box', 'Vintage Wooden Memory Box'], ['golden-envelope', 'Elegant Golden Envelope'], ['botanical-keepsake-box', 'Botanical Keepsake Box'],
  ['midnight-celestial', 'Midnight Celestial Capsule'], ['wedding-memory-chest', 'Wedding Memory Chest'], ['anniversary-gift-box', 'Anniversary Gift Box'],
  ['minimal-ivory', 'Minimal Ivory Capsule'], ['ramadan-lantern-box', 'Ramadan Lantern Box'], ['eid-gift-chest', 'Eid Gift Chest'], ['rose-memory-trunk', 'Rose Memory Trunk'],
  ['travel-suitcase', 'Travel Suitcase Capsule'], ['letterpress-drawer', 'Letterpress Drawer'], ['ivory-champagne', 'Ivory & Champagne Box'], ['navy-starlight', 'Navy Starlight Box'],
  ['botanical-greenhouse', 'Botanical Greenhouse Box'], ['vintage-postbox', 'Vintage Postbox'], ['pearl-shell', 'Pearl Shell Capsule'], ['memory-linen', 'Linen Memory Box'],
  ['celestial-crescent', 'Celestial Crescent Capsule'], ['golden-arch', 'Golden Arch Chest'],
];
const anniversaryCardNames = [
  'One Year of Us', 'Golden Vows', 'Rose Anniversary', 'Paper Anniversary', 'Cotton Anniversary', 'Leather Anniversary', 'Wood Anniversary', 'Silk Anniversary',
  'Crystal Anniversary', 'Silver Years', 'Pearl Anniversary', 'Ruby Celebration', 'Emerald Years', 'Diamond Anniversary', 'Forever Begins', 'Our First Year',
  'Ten Years Together', 'A Decade of Love', 'To My Spouse', 'Anniversary Letter',
];
const postcardNames = [
  'Seaside Morning', 'Old City Walls', 'Mountain Sunrise', 'Desert Sunset', 'Garden Café', 'Night Train', 'Harbour Lights', 'Olive Grove',
  'Snowy Cabin', 'Island Ferry', 'Market Street', 'Countryside Road', 'Airport Window', 'Temple Courtyard', 'Coastal Cliffs', 'Lake Reflection',
  'City Rooftops', 'Desert Camp', 'Rainy Parisian', 'Home Sweet Home',
];

const filmTemplateDefs: Array<{ key: string; title: string; description: string; theme: string; background: string; accent: string; transition: 'fade' | 'slide' | 'zoom' | 'dissolve'; perItemMs: number; aspect: '16:9' | '9:16' | '1:1' | '4:5' }> = [
  { key: 'film-wedding', title: 'Our Wedding', description: 'A gentle cinematic retelling of your wedding day.', theme: 'wedding_elegance', background: '#FAF3EA', accent: '#C4A16D', transition: 'dissolve', perItemMs: 4500, aspect: '16:9' },
  { key: 'film-year', title: 'Our Year Together', description: 'Twelve months of selected moments in order.', theme: 'modern_minimalist', background: '#FBFAF7', accent: '#B6A48C', transition: 'fade', perItemMs: 3800, aspect: '16:9' },
  { key: 'film-first-ramadan', title: 'Our First Ramadan', description: 'Lantern light, iftar tables and quiet nights.', theme: 'ramadan_together', background: '#26334D', accent: '#C4A16D', transition: 'dissolve', perItemMs: 4200, aspect: '16:9' },
  { key: 'film-travels', title: 'Our Travels', description: 'Postcard captions and maps from your journeys.', theme: 'travel_journal', background: '#F7F1E5', accent: '#B08968', transition: 'slide', perItemMs: 3600, aspect: '16:9' },
  { key: 'film-anniversary', title: 'Our Anniversary', description: 'An intimate anniversary highlight reel.', theme: 'anniversary_luxury', background: '#2B2730', accent: '#C4A16D', transition: 'fade', perItemMs: 5000, aspect: '16:9' },
  { key: 'film-everyday', title: 'Everyday Moments', description: 'Ordinary days, tenderly remembered.', theme: 'everyday_moments', background: '#FAF8F4', accent: '#C8A98D', transition: 'zoom', perItemMs: 3200, aspect: '9:16' },
  { key: 'film-story', title: 'Our Story', description: 'From the first meeting to today.', theme: 'romantic_botanical', background: '#FBF4F2', accent: '#B77D79', transition: 'dissolve', perItemMs: 4500, aspect: '16:9' },
  { key: 'film-eid', title: 'Eid Joy', description: 'Festive colours, family and celebration.', theme: 'eid_celebrations', background: '#FFF5E6', accent: '#D45D8C', transition: 'slide', perItemMs: 3600, aspect: '1:1' },
  { key: 'film-home', title: 'Home Sweet Home', description: 'The little home you are building together.', theme: 'everyday_moments', background: '#FAF8F4', accent: '#8E9E86', transition: 'fade', perItemMs: 4000, aspect: '4:5' },
  { key: 'film-nikah', title: 'Our Nikah', description: 'A respectful, serene nikah keepsake film.', theme: 'our_nikah', background: '#FBF6EA', accent: '#B89B62', transition: 'dissolve', perItemMs: 4800, aspect: '16:9' },
];

export interface FilmTemplateDef { key: string; title: string; description: string; theme: string; background: string; accent: string; transition: 'fade' | 'slide' | 'zoom' | 'dissolve'; perItemMs: number; aspect: '16:9' | '9:16' | '1:1' | '4:5' }

export const filmTemplates: FilmTemplateDef[] = filmTemplateDefs;

export function buildDecorAssets(): DecorAssetSeed[] {
  const out: DecorAssetSeed[] = [];
  let position = 0;
  const push = (kind: string, key: string, name: string, collection: string, description: string, data: Record<string, unknown>, premium = false) => {
    out.push({ id: `${kind}:${key}`, kind, key, name, collection, description, data, premium, status: 'published', position: position++, provenance: ORIGINAL_PROVENANCE, license: ORIGINAL_LICENSE, version: 1 });
  };
  for (const group of stickerGroups) {
    for (const motif of group.motifs) {
      push('sticker', `sticker-${group.group}-${motif}`, `${group.group[0]!.toUpperCase()}${group.group.slice(1)} ${motif.replaceAll('-', ' ')}`, group.group, `Original illustrated ${motif.replaceAll('-', ' ')} sticker.`, { motif, palette: group.palette }, position % 9 === 8);
    }
  }
  for (const style of frameStyles) {
    for (const variant of frameVariants) {
      push('frame', `frame-${style === 'gold-leaf' ? 'gold-leaf' : style}${variant === 'classic' ? '' : `-${variant}`}`, `${style.replaceAll('-', ' ')} frame (${variant})`, 'frames', `Original ${variant} photograph frame in ${style.replaceAll('-', ' ')}.`, { style, variant, palette: framePalettes[style]! });
    }
  }
  // Aliases used by templates (frame-postcard) map to an original frame style.
  push('frame', 'frame-postcard', 'Postcard Frame', 'frames', 'Clean frame with a postcard edge.', { style: 'ivory', variant: 'classic', palette: ['#FFFFFF', '#D9B4A0'] });
  for (const [key, name, palette] of textureNames) {
    push('texture', `texture-${key.replace(/^paper-/, '')}`, name, 'textures', `${name} background texture rendered originally in the app.`, { textureKey: key, palette, motif: key.includes('linen') ? 'linen' : key.includes('grid') ? 'grid' : key.includes('dots') ? 'dots' : 'paper' });
  }
  // Common aliases for covers and mobile defaults.
  push('texture', 'texture-paper', 'Natural Paper', 'textures', 'Warm natural paper.', { textureKey: 'paper-default', palette: ['#F7F2EA', '#E5D8C7'], motif: 'paper' });
  push('texture', 'texture-leather', 'Leather Grain', 'textures', 'Soft leather-inspired grain for covers.', { textureKey: 'paper-espresso', palette: ['#6B4A3A', '#4A3328'], motif: 'leather' });
  for (const tape of tapeNames) {
    push('tape', `tape-${tape}`, `Washi ${tape.replaceAll('-', ' ')}`, 'tapes', `Original ${tape.replaceAll('-', ' ')} decorative tape.`, { motif: tape, palette: ['#E9D8C7', '#C4A16D', '#B77D79'] });
  }
  for (const [key, name] of stationeryNames) {
    push('stationery', `stationery-${key}`, name, 'stationery', `${name} original stationery design.`, { motif: key, palette: ['#FAF3EA', '#B77D79', '#C4A16D'] }, position % 7 === 6);
  }
  for (const [key, name] of capsuleStyles) {
    push('capsule', `capsule-${key}`, name, 'capsules', `${name} — original interactive time-capsule design.`, { motif: key, palette: key.includes('midnight') || key.includes('navy') ? ['#26334D', '#C4A16D'] : ['#FAF3EA', '#C4A16D', '#B77D79'] }, position % 4 === 3);
  }
  anniversaryCardNames.forEach((name, i) => push('anniversary_card', `anniversary-card-${slugify(name)}`, name, 'anniversary', `Original anniversary card: ${name}.`, { motif: i % 5 === 0 ? 'gold-arch' : i % 5 === 1 ? 'rose' : i % 5 === 2 ? 'rings' : i % 5 === 3 ? 'botanical' : 'midnight', palette: ['#FAF3EA', '#C4A16D', '#B77D79'], index: i }, i >= 16));
  postcardNames.forEach((name, i) => push('postcard', `postcard-${slugify(name)}`, name, 'postcards', `Original travel postcard: ${name}.`, { motif: i % 4 === 0 ? 'sea' : i % 4 === 1 ? 'city' : i % 4 === 2 ? 'mountain' : 'desert', palette: ['#F7F1E5', '#B08968', '#6C8B7A'] }, i >= 16));
  for (const wc of buildWeddingCovers()) {
    push('wedding_cover', wc.key, wc.name, 'wedding', wc.description, { palette: wc.palette, patternKey: wc.patternKey, illustrationKey: wc.illustrationKey }, wc.premium);
  }
  for (const film of filmTemplates) {
    push('film_template', film.key, film.title, 'films', film.description, { ...film }, false);
  }
  // Keepsake stationery kinds
  for (const kind of ['photo_collage', 'dua_card', 'milestone_card', 'timeline_poster', 'annual_highlights']) {
    push('keepsake_template', `keepsake-${kind}`, kind.split('_').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' '), 'keepsakes', `Original ${kind.replaceAll('_', ' ')} template.`, { kind, palette: ['#FAF3EA', '#C4A16D', '#26334D'] });
  }
  return out;
}

export const catalogCounts = {
  templates: 100, covers: 30, stickers: 100, frames: 42, textures: 21, tapes: 20, stationery: 30,
  capsuleArt: 20, anniversaryCards: 20, postcards: 20, weddingCovers: 15, filmTemplates: 10,
} as const;
