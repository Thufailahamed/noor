import { ADHKAR } from '@noor/lifestyle';

export const TASBIH_DHIKR_IDS = [
  'tasbih-33', 'tahmid-33', 'takbir-33', 'subhanallah-wa-bihamdihi-day', 'istighfar-100', 'salawat',
] as const;

export type TasbihDhikrId = 'free' | (typeof TASBIH_DHIKR_IDS)[number];

export const TASBIH_DHIKR = TASBIH_DHIKR_IDS.map((id) => ({
  ...ADHKAR.find((dhikr) => dhikr.id === id)!,
  id,
}));

export const TASBIH_MATERIALS = ['jade', 'amber', 'pearl', 'onyx', 'wood'] as const;
export type TasbihMaterial = (typeof TASBIH_MATERIALS)[number];

export const TASBIH_MIN_TARGET = 1;
export const TASBIH_MAX_TARGET = 999;

export interface TasbihSession {
  total: number;
  target: number;
}

export const newTasbihSession = (id: TasbihDhikrId): TasbihSession => ({
  total: 0,
  target: TASBIH_DHIKR.find((dhikr) => dhikr.id === id)?.count ?? 33,
});

export function stepTasbih(session: TasbihSession, direction: 1 | -1): TasbihSession {
  const total = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, session.total + direction));
  return total === session.total ? session : { ...session, total };
}

export function tasbihProgress({ total, target }: TasbihSession) {
  // Keep a completed round on screen until the next bead, so its end is visible and undo works at the boundary.
  const round = total === 0 ? 1 : Math.ceil(total / target);
  const count = total - (round - 1) * target;
  return { round, count, complete: count === target };
}

export function parseTasbihTarget(input: string) {
  const digits = input.trim().replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
  if (!/^\d{1,3}$/.test(digits)) return null;
  const target = Number(digits);
  return target >= TASBIH_MIN_TARGET && target <= TASBIH_MAX_TARGET ? target : null;
}
