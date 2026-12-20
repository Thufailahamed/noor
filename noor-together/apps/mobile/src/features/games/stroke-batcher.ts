/** Collects touch points into small batches so a long line is a few requests, not one per pointer move. */
export const CANVAS = 1000;
export const MAX_BATCH_NUMBERS = 200;
const MIN_STEP = 4;

export class StrokeBatcher {
  private pending: number[] = [];
  private last: [number, number] | null = null;
  constructor(readonly id: string) {}
  /** `x`,`y` are 0–1000. Returns true when the batch is large enough to send now. Tiny moves are dropped. */
  add(x: number, y: number): boolean {
    const px = Math.max(0, Math.min(CANVAS, Math.round(x)));
    const py = Math.max(0, Math.min(CANVAS, Math.round(y)));
    if (this.last && Math.abs(px - this.last[0]) < MIN_STEP && Math.abs(py - this.last[1]) < MIN_STEP && this.pending.length) return false;
    this.pending.push(px, py);
    this.last = [px, py];
    return this.pending.length >= MAX_BATCH_NUMBERS;
  }
  get size() { return this.pending.length; }
  /** Takes the pending points. A one-point tap becomes a dot (the point twice) so the server accepts it. */
  take(final = false): number[] | null {
    if (!this.pending.length) return null;
    const out = final && this.pending.length === 2 ? [...this.pending, ...this.pending] : this.pending;
    this.pending = [];
    return out;
  }
}

export const toPath = (pts: number[], size: number): string => {
  if (pts.length < 2) return '';
  const k = size / CANVAS;
  let d = `M${(pts[0]! * k).toFixed(1)} ${(pts[1]! * k).toFixed(1)}`;
  if (pts.length === 2) d += ` l0.1 0.1`;
  for (let i = 2; i < pts.length; i += 2) d += ` L${(pts[i]! * k).toFixed(1)} ${(pts[i + 1]! * k).toFixed(1)}`;
  return d;
};

export const PALETTE = ['#1F2937', '#E5484D', '#F76808', '#F5C518', '#30A46C', '#12A594', '#3E63DD', '#8E4EC6', '#E93D82', '#8B5E34', '#8D8D8D', '#FFFFFF'] as const;
export const PALETTE_NAMES = ['black', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'brown', 'grey', 'white'] as const;
export const WIDTHS = { pen: [1.5, 2.5, 4, 6, 8], brush: [5, 9, 14, 20, 28], eraser: [8, 14, 22, 32, 44] } as const;
