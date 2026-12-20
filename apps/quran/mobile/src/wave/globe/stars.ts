export interface Star {
  x: number;
  y: number;
  size: number;
  opacity: number;
}

/** A still, repeatable star field. Plain views, so it costs nothing after the first frame. */
export function starField(width: number, height: number, density: number): Star[] {
  const count = Math.min(90, Math.round(((width * height) / 3800) * density));
  let seed = 20_231;
  const next = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  return Array.from({ length: count }, () => {
    const bright = next() ** 4;
    return { x: next() * width, y: next() * height, size: 1.2 + bright * 1.7, opacity: 0.34 + bright * 0.62 };
  });
}
