/** Discrete pet poses for widgets. Widgets never animate continuously; they show one composed pose. */
import type { PetPose } from './contracts';

type CareKind = 'greet' | 'pet' | 'feed' | 'drink' | 'play' | 'brush' | 'treat' | 'sleep';
const RECENT_MS = 2 * 3_600_000;

/**
 * Picks a pose from the most recent care action (within two hours) and the companion's nature.
 * `localHour` is the viewer's hour; night hours always show the companion asleep.
 */
export function petPose(pet: { nature: string; actions: Partial<Record<CareKind, number>> }, now: number, localHour: number): PetPose {
  if (localHour >= 22 || localHour < 6) return 'sleeping';
  const recent = (Object.entries(pet.actions) as [CareKind, number][])
    .filter(([, at]) => typeof at === 'number' && now - at >= 0 && now - at < RECENT_MS)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  switch (recent) {
    case 'feed': case 'drink': case 'treat': return 'eating';
    case 'play': return 'playing';
    case 'sleep': return 'sleeping';
    case 'pet': case 'brush': case 'greet': return 'curious';
    default: break;
  }
  if (pet.nature === 'Sleepy' || pet.nature === 'Calm') return 'resting';
  if (pet.nature === 'Adventurous') return 'garden';
  if (pet.nature === 'Curious') return 'curious';
  return 'sitting';
}

export const PET_ENVIRONMENTS = [
  'cozy-bedroom', 'sunny-living-room', 'flower-garden', 'rainy-window', 'moonlit-courtyard', 'warm-fireplace',
  'ramadan-lantern-room', 'minimal-pastel', 'winter-window', 'botanical-greenhouse',
] as const;
export type PetEnvironment = (typeof PET_ENVIRONMENTS)[number];
export const FREE_PET_ENVIRONMENTS: readonly PetEnvironment[] = ['sunny-living-room', 'cozy-bedroom', 'flower-garden'];
