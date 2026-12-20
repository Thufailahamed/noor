import { z } from 'zod';
import { isValidAyah } from './reference';

export const themeCollection = z.enum(['islamic', 'nature', 'ocean', 'universe', 'atmospheric', 'minimal']);
export const themeId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
export const mediaVariant = z.object({
  id: themeId,
  kind: z.enum(['poster', 'loop-720', 'loop-1080']),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z.number().int().positive().max(20_000_000),
  attribution: z.string().max(500),
});

export const immersiveTheme = z.object({
  id: themeId,
  name: z.string().trim().min(1).max(80),
  collection: themeCollection,
  featured: z.boolean(),
  premium: z.boolean(),
  publishedAt: z.number().int().nonnegative(),
  assets: mediaVariant.array().max(3).refine(
    (items) => items.some((item) => item.kind === 'poster') && new Set(items.map((item) => item.kind)).size === items.length,
  ),
});

export type ImmersiveTheme = z.infer<typeof immersiveTheme>;
export type ThemeCollection = z.infer<typeof themeCollection>;

export const immersiveTopic = z.object({
  id: themeId,
  title: z.string().trim().min(1).max(80),
  passages: z.array(z.object({
    surah: z.number().int().min(1).max(114),
    from: z.number().int().min(1).max(286),
    to: z.number().int().min(1).max(286),
  }).refine((item) => item.to >= item.from &&
    isValidAyah(item.surah, item.from) && isValidAyah(item.surah, item.to))).min(1).max(50),
});

export const studioRights = z.object({
  reciter: z.number().int().positive(),
  surah: z.number().int().min(1).max(114),
  recordingId: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z.number().int().min(1).max(50_000_000),
  translationKey: z.string().optional(),
  translationSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  themeId,
  poster: mediaVariant.optional(),
  verified: z.literal(true),
  permitsSocialVideo: z.literal(true),
  attribution: z.array(z.string().trim().min(1).max(500)).min(1).max(8),
});

export const immersiveAppearance = z.object({
  theme: themeId,
  brightness: z.number().min(0).max(1),
  dimming: z.number().min(0).max(1),
  motion: z.enum(['still', 'slow', 'normal']),
  mode: z.enum(['both', 'arabic', 'translation']),
  align: z.enum(['center', 'right']),
  text: z.enum(['warm', 'white']),
  font: z.enum(['amiri', 'naskh']).optional(),
});

export const immersiveProfile = z.object({
  appearance: immersiveAppearance,
  favorites: themeId.array().max(100),
  presets: z.array(z.object({ name: z.string().trim().min(1).max(50), appearance: immersiveAppearance })).max(30),
});
