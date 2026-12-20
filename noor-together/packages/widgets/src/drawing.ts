/**
 * Reduces an editable vector drawing to a small display copy for widgets. The editable strokes
 * stay on the server; the widget gets normalized, decimated polylines it can draw natively.
 */
export interface EditableStroke { color: string; width: number; points: ({ x: number; y: number } | [number, number])[]; erase?: boolean }

const MAX_STROKES = 80;
const MAX_POINTS = 48;
const MAX_TOTAL = 1600;

function perpendicular(p: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (!len) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len;
}

/** Ramer–Douglas–Peucker. */
export function simplify(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length <= 2) return points;
  let index = 0, max = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicular(points[i]!, points[0]!, points.at(-1)!);
    if (d > max) { max = d; index = i; }
  }
  if (max <= tolerance) return [points[0]!, points.at(-1)!];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Output points are normalized to 0..1000 integers (x, y interleaved) for compact JSON. */
export function displayStrokes(strokes: EditableStroke[], width: number, height: number) {
  const out: { c: string; w: number; p: number[] }[] = [];
  let total = 0;
  const scale = 1000 / Math.max(width, height, 1);
  for (const s of strokes.slice(-MAX_STROKES)) {
    if (s.erase) continue; // erasing is baked by drawing order on the editor; the widget omits eraser strokes
    const pts = s.points.map((p): [number, number] => (Array.isArray(p) ? [p[0], p[1]] : [p.x, p.y]));
    let reduced = simplify(pts, 1.5 / scale);
    if (reduced.length > MAX_POINTS) {
      const step = reduced.length / MAX_POINTS;
      reduced = Array.from({ length: MAX_POINTS }, (_, i) => reduced[Math.min(reduced.length - 1, Math.round(i * step))]!);
    }
    if (total + reduced.length > MAX_TOTAL) break;
    total += reduced.length;
    out.push({
      c: HEX.test(s.color) ? s.color.toUpperCase() : '#18243D',
      w: Math.max(1, Math.round(s.width * scale * 10) / 10),
      p: reduced.flatMap(([x, y]) => [Math.round(x * scale), Math.round(y * scale)]),
    });
  }
  return { strokes: out, aspect: Math.round((width / Math.max(height, 1)) * 1000) / 1000 };
}
