import type { RenderingQuality } from '../types';
export type Tier = 0 | 1 | 2;
export function choose(q: RenderingQuality, memory: number | null, pixels: number, max: number, power: boolean): Tier {
  if (power || q === 'low' || max < 2048 || (memory && memory < 3e9)) return 0;
  if (max >= 4096 && (!memory || memory >= 5e9) && (q === 'high' || (q === 'auto' && memory && memory >= 7e9 && pixels > 1150)))
    return 2;
  return 1;
}
export class Monitor {
  samples: number[] = [];
  slow = 0;
  avg = 0;
  p95 = 0;
  record(ms: number, active: boolean) {
    if (!active) {
      this.samples = [];
      return false;
    }
    this.samples.push(ms);
    if (this.samples.length < 45) return false;
    const sorted = this.samples.sort((a, b) => a - b);
    this.avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    this.p95 = sorted[42]!;
    this.samples = [];
    this.slow = this.avg > 49 && this.p95 > 60 ? this.slow + 1 : Math.max(0, this.slow - 1);
    return this.slow >= 2;
  }
}
