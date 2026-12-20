import { AYAH_COUNTS, isValidAyah, type Timings } from '@noor/quran-content';

export interface Passage {
  surah: number;
  from: number;
  to?: number;
}

export function validPassage({ surah, from, to }: Passage): boolean {
  return Number.isInteger(surah) && Number.isInteger(from) && isValidAyah(surah, from) &&
    (to === undefined || (Number.isInteger(to) && to >= from && isValidAyah(surah, to)));
}

export function needsTimings({ surah, from, to }: Passage): boolean {
  return from !== 1 || (to !== undefined && to < AYAH_COUNTS[surah - 1]!);
}

export function passageEnd(passage: Passage, timings: Timings | null): number | undefined {
  if (passage.to === undefined || passage.to === AYAH_COUNTS[passage.surah - 1]) return undefined;
  return timings?.[passage.to - 1]?.[1];
}

export function adjacentAyah(surah: number, ayah: number, delta: -1 | 1) {
  const next = ayah + delta;
  if (isValidAyah(surah, next) && next <= AYAH_COUNTS[surah - 1]!) return { surah, ayah: next };
  const chapter = surah + delta;
  if (chapter < 1 || chapter > 114) return null;
  return { surah: chapter, ayah: delta === 1 ? 1 : AYAH_COUNTS[chapter - 1]! };
}

export interface Queue {
  items: readonly Passage[];
  index: number;
  repeat: boolean;
  continueAfter?: boolean;
  journeyName?: string;
}

export interface QueueOptions {
  repeat?: boolean;
  seconds?: number;
  continueAfter?: boolean;
  startIndex?: number;
  journeyName?: string;
}

export function queueIdentity(items: readonly Passage[]) {
  return items.map(({ surah, from, to }) => `${surah}:${from}-${to ?? ''}`).join(',');
}

export function advanceQueue(queue: Queue): Queue | null {
  const next = queue.index + 1;
  if (next < queue.items.length) return { ...queue, index: next };
  return queue.repeat ? { ...queue, index: 0 } : null;
}

/** Keep the queue in the chosen order and include at least one complete passage. */
export function fitJourney(items: readonly Passage[], seconds: readonly number[], targetSeconds: number): Passage[] {
  let elapsed = 0;
  const result: Passage[] = [];
  for (const [index, item] of items.entries()) {
    const duration = seconds[index];
    if (duration === undefined || !Number.isFinite(duration) || duration <= 0) break;
    if (result.length && elapsed + duration > targetSeconds) break;
    result.push(item);
    elapsed += duration;
  }
  return result;
}
