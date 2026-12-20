import type { Activity, LinkKey } from '../daily/journey';
import type { CompanionProfile } from './model';
const links: Record<string, LinkKey[]> = {
  minimal: ['readQuran'],
  salah: ['morningAdhkar', 'eveningAdhkar'],
  quran: ['readQuran', 'reviewHifz', 'kahf'],
  learning: ['learnDua', 'reviewHifz', 'reflect'],
  new: ['readQuran', 'learnDua', 'reflect'],
  ramadan: ['morningAdhkar', 'readQuran', 'reviewHifz', 'eveningAdhkar', 'reflect', 'learnDua'],
};
export function personalize(items: Activity[], profile: CompanionProfile) {
  const keys = profile.routine === 'custom' ? (profile.custom ?? []) : links[profile.routine ?? 'balanced'];
  if (!keys) return items;
  return items.filter((a) => a.type !== 'link' || keys.includes(a.key));
}
export const trips = [
  ['oasis', 'Desert oasis', 'واحة الصحراء', 2, 'oasis'],
  ['mountain', 'Mountain garden', 'حديقة الجبل', 5, 'mountain'],
  ['seaside', 'Seaside retreat', 'شاطئ البحر', 8, 'seaside'],
  ['village', 'Peaceful village', 'القرية الهادئة', 3, 'flower'],
  ['library', 'Learning library', 'المكتبة', 6, 'cap'],
  ['botanical', 'Botanical garden', 'حديقة النباتات', 10, 'festival'],
] as const;
export type TripId = (typeof trips)[number][0];
export type Trip = { id: TripId; end: number };
export function collect(trip: Trip | null, now: number, owned: string[]) {
  if (!trip || trip.end > now) return null;
  const entry = trips.find((t) => t[0] === trip.id);
  return entry ? [...new Set([...owned, entry[4]])] : null;
}
