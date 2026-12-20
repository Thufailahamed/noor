export type Mount = 'floor' | 'surface' | 'wall' | 'rug';
export type Action = 'play' | 'question' | 'lessons' | 'memories' | 'light' | 'info';
function piece(
  id: string,
  name: string,
  category: string,
  description: string,
  crop: [number, number, number, number],
  width: number,
  anchor: number,
  w: number,
  d: number,
  mount: Mount = 'floor',
  action: Action = 'info',
  rotate = false,
  support = 0,
) {
  return {
    id,
    name,
    category,
    description,
    crop,
    width,
    anchor,
    w,
    d,
    mount,
    action,
    support,
    rotations: rotate ? [0, 90] : [0],
    collection: 'Cozy Starter Home',
    rooms: ['living'],
    version: 1,
    image: 'hearth-v1.png',
    preview: 'hearth-v1.png',
    rarity: 'common',
    price: 0,
    entitlement: null,
    animation: action === 'light' ? 'glow' : 'none',
    ownership: 'starter',
  };
}
export const furniture = [
  piece(
    'sofa',
    'Olive linen',
    'Seating',
    'A deep sofa with embroidered cushions.',
    [10, 6, 437, 368],
    404,
    0.76,
    2,
    5,
    'floor',
    'play',
    true,
  ),
  piece(
    'table',
    'Marigold',
    'Tables',
    'Carved oak with flowers and candlelight.',
    [475, 0, 377, 375],
    231,
    0.78,
    2,
    2,
    'floor',
    'question',
  ),
  piece(
    'chair',
    'Cloud',
    'Seating',
    'Bouclé and a moss knit throw.',
    [910, 8, 344, 366],
    230,
    0.8,
    2,
    2,
    'floor',
    'info',
    true,
  ),
  piece(
    'shelf',
    'The library',
    'Storage',
    'An oak bookcase with trailing ivy.',
    [60, 374, 316, 489],
    240,
    0.88,
    1,
    3,
    'floor',
    'lessons',
    true,
    329,
  ),
  piece(
    'olive',
    'Courtyard olive',
    'Plants',
    'A little evergreen in hand-thrown clay.',
    [462, 380, 398, 461],
    232,
    0.92,
    2,
    2,
  ),
  piece(
    'lamp',
    'Halo',
    'Lighting',
    'A pleated shade on a brass stem.',
    [961, 390, 250, 444],
    149,
    0.9,
    1,
    1,
    'floor',
    'light',
    true,
  ),
  piece(
    'rug',
    'Rose garden',
    'Rugs',
    'Woven medallions and a fringed edge.',
    [0, 866, 502, 366],
    680,
    0.5,
    5,
    6,
    'rug',
    'info',
    true,
  ),
  piece(
    'frame',
    'Summer hills',
    'Wall art',
    'A gilt frame for the memories collection.',
    [510, 862, 317, 367],
    168,
    0.5,
    1,
    3,
    'wall',
    'memories',
  ),
  piece(
    'vase',
    'Peonies',
    'Flowers',
    'A painted vase for the top of the bookcase.',
    [876, 861, 362, 370],
    94,
    0.91,
    1,
    1,
    'surface',
  ),
];
export const themes = [
  'Cozy Starter Home',
  'Modern Luxury',
  'Arabian Courtyard',
  'Minimalist Japanese',
  'Cottage Garden',
  'Ramadan Nights',
  'Eid Celebration',
  'Anniversary Collection',
].map((name, i) => ({ name, available: i === 0 }));
export type Piece = (typeof furniture)[number];
export const asset = (key: string) => furniture.find((a) => a.id === key)!;
export interface Placement {
  id: string;
  key: string;
  x: number;
  y: number;
  rotation: number;
  on: boolean;
}
export const times = ['auto', 'morning', 'afternoon', 'golden', 'evening', 'night'] as const;
export const weather = ['clear', 'cloudy', 'rain'] as const;
export interface Layout {
  name: string;
  room: string;
  wall: 'cream' | 'sage' | 'rose';
  floor: 'oak' | 'walnut';
  time: (typeof times)[number];
  weather: (typeof weather)[number];
  items: Placement[];
  wishlist: string[];
}
export interface Salon extends Layout {
  revision: number;
  owned: { id: string; key: string }[];
}
export type SaveHome = { baseVersion: number; requestId: string; layout: Layout };
export const template: Layout = {
  name: 'Our sanctuary',
  room: 'Living room',
  wall: 'cream',
  floor: 'oak',
  time: 'auto',
  weather: 'clear',
  wishlist: [],
  items: [],
};
export const starter: Record<string, [number, number]> = {
  sofa: [0, 3],
  table: [4, 4],
  chair: [6, 1],
  shelf: [0, 0],
  olive: [8, 0],
  lamp: [0, 8],
  rug: [2, 2],
  frame: [0, 4],
};
export const project = (x: number, y: number) => ({ x: 627 + 60 * (x - y), y: 605 + 30 * (x + y) });
export const inverse = (x: number, y: number) => ({
  x: (y - 605) / 60 + (x - 627) / 120,
  y: (y - 605) / 60 - (x - 627) / 120,
});
export function footprint(p: Placement) {
  const { w, d } = asset(p.key);
  return p.rotation ? { w: d, d: w } : { w, d };
}
export function cells(p: Placement) {
  const { w, d } = footprint(p);
  return Array.from({ length: w * d }, (_, i) => ({ x: p.x + (i % w), y: p.y + Math.floor(i / w) }));
}
export function supportFor(p: Placement, items: Placement[]) {
  return items.find((q) => asset(q.key).support && cells(q).some((c) => c.x === p.x && c.y === p.y));
}
export function invalid(items: Placement[], owned: Salon['owned'], size = 10) {
  const used = new Set<string>(),
    taken = new Set<string>();
  for (const p of items) {
    const a = asset(p.key);
    if (!a || used.has(p.id) || !owned.some((o) => o.id === p.id && o.key === p.key)) return 'Choose an available item';
    used.add(p.id);
    if (!a.rotations.includes(p.rotation) || !Number.isInteger(p.x) || !Number.isInteger(p.y))
      return 'Invalid position';
    if (a.mount === 'wall' && p.x !== 0) return 'Use the left wall';
    for (const { x, y } of cells(p)) {
      if (x < 0 || y < 0 || x >= size || y >= size) return 'Outside the room';
      const k = [a.mount, x, y].join('/');
      if (taken.has(k)) return 'Space occupied';
      taken.add(k);
    }
  }
  for (const p of items)
    if (asset(p.key).mount === 'surface' && !supportFor(p, items)) return 'Place flowers on the bookcase';
}
export function bounds(p: Placement, items: Placement[]) {
  const a = asset(p.key),
    { w, d } = footprint(p),
    { x, y } = project(p.x + (a.mount === 'wall' ? 0 : w / 2), p.y + d / 2);
  const height = ((a.width * a.crop[3]) / a.crop[2]) * (a.mount === 'rug' ? 0.71 : 1);
  const lift =
    a.mount === 'wall' ? 344 : a.mount === 'surface' ? asset(supportFor(p, items)?.key ?? 'shelf').support : 0;
  return { left: x - a.width / 2, top: y - lift - height * a.anchor, width: a.width, height };
}
export function depth(p: Placement) {
  const { w, d } = footprint(p);
  return { wall: -50, rug: -25, floor: 0, surface: 25 }[asset(p.key).mount] + p.x + p.y + (w + d) / 2;
}
export function ordered(items: Placement[]) {
  return [...items].sort((a, b) => depth(a) - depth(b));
}
export function hit(items: Placement[], x: number, y: number) {
  return ordered(items)
    .reverse()
    .find((p) => {
      const b = bounds(p, items);
      return x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height;
    });
}
export function history<T>(past: T[], current: T, future: T[], change: T | 'undo' | 'redo') {
  if (change === 'undo' && past.length)
    return { past: past.slice(0, -1), current: past.at(-1)!, future: [current, ...future] };
  if (change === 'redo' && future.length)
    return { past: [...past, current], current: future[0]!, future: future.slice(1) };
  if (change === 'undo' || change === 'redo') return { past, current, future };
  return { past: [...past.slice(-39), current], current: change, future: [] as T[] };
}
