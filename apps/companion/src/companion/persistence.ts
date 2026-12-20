import { z } from 'zod';
import { SPECIES, COAT_COLORS, PERSONALITIES, DEFAULT_COMPANION, ROUTINES, ENVIRONMENTS, ACCESSORIES } from './model';
import { trips } from './journey';
const toggle = z.boolean().optional().catch(undefined);
const profile = z.object({
  species: z.enum(SPECIES).catch('sheep'),
  name: z.string().trim().min(1).max(20).catch('Lulu'),
  personality: z.enum(PERSONALITIES).catch('gentle'),
  color: z.enum(COAT_COLORS).catch(DEFAULT_COMPANION.color),
  accessory: z.enum(ACCESSORIES.map((x) => x.id)).catch('none'),
  environment: z.enum(ENVIRONMENTS.map((x) => x.id)).catch('garden'),
  phase: z.enum(['auto', 'dawn', 'day', 'dusk', 'night']).catch('auto'),
  quality: z.enum(['auto', 'low', 'flat']).catch('auto'),
  still: toggle,
  stats: toggle,
  muted: toggle,
  festival: toggle,
  journal: toggle,
  particles: toggle,
  speed: z.number().min(0.6).max(1.3).optional().catch(undefined),
  voice: z.string().max(240).optional().catch(undefined),
  routine: z.enum(ROUTINES).catch('balanced'),
  custom: z.array(z.string()).max(8).catch([]),
});
// New companion fields are parsed separately. Invalid settings cannot erase the existing logs.
export function restoreCompanion(value: unknown) {
  const snapshot = z
    .object({
      profile: profile.catch(() => profile.parse(DEFAULT_COMPANION)),
      inventory: z
        .array(z.enum(trips.map((t) => t[4])))
        .max(trips.length)
        .catch([]),
      trip: z
        .object({ id: z.enum(trips.map((t) => t[0])), end: z.number().int().positive() })
        .nullable()
        .catch(null),
      memory: z
        .object({ enabled: z.boolean(), name: z.string().max(30), minutes: z.number().int().min(1).max(60) })
        .catch({ enabled: false, name: '', minutes: 5 }),
      reviews: z
        .record(
          z.string().regex(/^(?:[0-9]|[1-9][0-9]|10[0-9]|11[0-3])$/),
          z.object({ due: z.number().positive(), interval: z.number().min(0).max(30) }),
        )
        .catch({}),
    })
    .parse(value ?? {});
  return snapshot;
}
