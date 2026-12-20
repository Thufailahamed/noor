/** Companion choices and unlock rules. Pure. */
export const SPECIES = ['sheep', 'light', 'off'] as const;
export type Species = (typeof SPECIES)[number];

export const PERSONALITIES = ['gentle', 'cheerful', 'calm', 'curious', 'encouraging'] as const;
export type Personality = (typeof PERSONALITIES)[number];

export const COAT_COLORS = ['#FBF6E9', '#E9D9BF', '#D8E6D5', '#F3D9D2', '#D7E3F4'];

/** Cosmetics open after this many days on which the reader did anything. They measure app use only, never worship. */
export const ACCESSORIES = [
  { id: 'none', days: 0 },
  { id: 'scarf', days: 0 },
  { id: 'flower', days: 3 },
  { id: 'cap', days: 7 },
] as const;
export type AccessoryId = (typeof ACCESSORIES)[number]['id'];

export const ENVIRONMENTS = [
  { id: 'garden', days: 0 },
  { id: 'oasis', days: 5 },
  { id: 'mountain', days: 14 },
  { id: 'seaside', days: 21 },
] as const;
export type EnvironmentId = (typeof ENVIRONMENTS)[number]['id'];

export interface CompanionProfile {
  species: Species;
  phase?: DayPhase | 'auto';
  quality?: 'auto' | 'low' | 'flat';
  still?: boolean;
  stats?: boolean;
  particles?: boolean;
  muted?: boolean;
  voice?: string;
  speed?: number;
  journal?: boolean;
  festival?: boolean;
  routine?: Routine;
  custom?: string[];
  name: string;
  personality: Personality;
  color: string;
  accessory: AccessoryId;
  environment: EnvironmentId;
}

export const DEFAULT_COMPANION: CompanionProfile = {
  species: 'sheep',
  name: 'Lulu',
  personality: 'gentle',
  color: COAT_COLORS[0]!,
  accessory: 'scarf',
  environment: 'garden',
};

export const ROUTINES = ['balanced', 'minimal', 'quran', 'salah', 'learning', 'new', 'ramadan', 'custom'] as const;
export type Routine = (typeof ROUTINES)[number];
export type Mood =
  | 'reading'
  | 'returning'
  | 'listening'
  | 'learning'
  | 'waving'
  | 'encouraging'
  | 'idle'
  | 'greeting'
  | 'talking'
  | 'celebrating'
  | 'sleeping'
  | 'curious'
  | 'thinking';
export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export function dayPhase(hour: number): DayPhase {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}
