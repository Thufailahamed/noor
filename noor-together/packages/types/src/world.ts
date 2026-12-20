import { asset, cells, type Placement } from './hearth';
export const dayMs = 86400000;
export const economy = {
  version: 2,
  gift: 20,
  welcome: 500,
  daily: 15,
  badge: 50,
  xp: 20,
  level: 100,
  ribbon: 100,
};
export const milestones = {
  'Welcome Home': ['Start your shared world', 'home-outline'],
  'First Pet': ['Confirm an adoption', 'paw-outline'],
  'Our First Garden': ['Plant a flower', 'leaf-outline'],
  'First Keepsake': ['Include a note with a plant', 'heart-outline'],
  'Garden in Bloom': ['Pick a flower', 'flower-outline'],
  'Four Seasons': ['Collect four kinds of flowers', 'sunny-outline'],
  'Full House': ['Welcome four companions', 'albums-outline'],
} as const;
export const activities = ['play', 'water', 'brush'] as const;
export const care = ['greet', 'pet', 'feed', 'drink', 'play', 'brush', 'treat', 'sleep'] as const;
export const personalities = {
  Playful: ['rug', 3],
  Curious: ['shelf', 5],
  Calm: ['chair', 9],
  Affectionate: ['sofa', 6],
  Sleepy: ['sofa', 13],
  Adventurous: ['olive', 2],
} as const;
export type Nature = keyof typeof personalities;
export const companions = {
  snow: { species: 'White Persian', toy: 'silk ribbon', food: 'salmon', pace: 480 },
  maple: { species: 'Ginger tabby', toy: 'yarn ball', food: 'chicken', pace: 400 },
  mist: { species: 'British Shorthair', toy: 'feather', food: 'tuna', pace: 540 },
  honey: { species: 'Holland Lop', toy: 'willow ring', food: 'hay', pace: 420 },
} as const;
export type Species = keyof typeof companions;
export const flowers = {
  Rose: { row: 3, days: 4 },
  Lavender: { row: 0, days: 5 },
  Sunflower: { row: 1, days: 6 },
  Tulip: { row: 2, days: 3 },
} as const;
export type Flower = keyof typeof flowers;
export type WorldAction =
  | { kind: 'tailor'; silk: Silk }
  | { kind: 'displayGift'; id: string }
  | { kind: 'position'; id: string; tile: number }
  | { kind: 'gift'; flower: Flower; message: string }
  | { kind: 'openGift' | 'feature'; id: string }
  | { kind: 'portrait'; frame: number }
  | { kind: 'visit'; id: string }
  | { kind: 'propose'; species: Species; name: string; nature: Nature }
  | { kind: 'plant'; flower: Flower; name: string; note: string; date: string }
  | { kind: 'water' | 'pot' | 'move' | 'harvest'; id: string }
  | { kind: (typeof care)[number] | 'confirm' | 'cancel' | 'buy' | 'wear' | 'restSpot' };
export type Command = { requestId: string; revision: number; action: WorldAction };
type Proposal = { species: Species; name: string; nature: Nature; actor: string };
export type Plant = {
  flower: Flower;
  id: string;
  name: string;
  note: string;
  date: string;
  planted: number;
  water: number;
  last?: number;
  wateredBy?: string[];
  tile?: number;
  jade: boolean;
  inside: boolean;
  flowers: number;
};
export type Pet = Proposal & {
  id: string;
  born: number;
  silk?: Silk;
  portraits?: { silk?: Silk; at: number; frame: number; ribbon: boolean }[];
  ribbon: boolean;
  spot: string;
  habits?: Partial<Record<'sofa' | 'chair', number>>;
  actions: Partial<Record<(typeof care)[number], number>>;
};
export type World = {
  displayedGift?: string;
  silks?: Silk[];
  gifts?: {
    id: string;
    sender: string;
    recipient: string;
    flower: Flower;
    message: string;
    at: number;
    opened?: number;
  }[];
  featured?: string;
  resting?: Pet[];
  events?: string[];
  seasons?: Record<string, number>;
  revision: number;
  now: number;
  proposal?: Proposal;
  pet?: Pet;
  owned: boolean;
  plants: Plant[];
  badges: Record<string, number>;
  today: Record<string, string[]>;
  day: number;
  log: { kind: string; actor: string; at: number }[];
};
export function growth(p: Plant, now: number) {
  const age = (now - p.planted) / dayMs + p.water * 0.25;
  return age >= flowers[p.flower].days ? 3 : age >= flowers[p.flower].days / 2 ? 2 : age >= 0.25 ? 1 : 0;
}
export const ageStage = (born: number, now: number) =>
  now - born >= 30 * dayMs ? 'Adult' : now - born >= 7 * dayMs ? 'Growing' : 'Young';
export const levelFor = (xp: number) => 1 + Math.floor(xp / economy.level);
export const point = (n: number) => ({ x: n % 10, y: Math.floor(n / 10) });
export const tile = (p: { x: number; y: number }) => p.x + p.y * 10;
export function neighbors(n: number) {
  return [n + 1, n - 1, n + 10, n - 10].filter((m) => m >= 0 && m < 100 && Math.abs((m % 10) - (n % 10)) <= 1);
}
export function openTiles(items: Placement[]) {
  const blocked = new Set(
    items
      .filter((p) => asset(p.key).mount === 'floor')
      .flatMap(cells)
      .map(tile),
  );
  return Array.from({ length: 100 }, (_, i) => 99 - i).filter((i) => !blocked.has(i));
}
// Uniform edge costs, at most 100 visits. Return steps excluding the start.
export function path(open: number[], start: number, end: number) {
  const allowed = new Set(open),
    queue = [start],
    parent = new Map([[start, start]]);
  if (!allowed.has(start)) return [];
  for (const n of queue) {
    if (n === end) {
      const steps: number[] = [];
      for (let m = n; m !== start; m = parent.get(m)!) steps.unshift(m);
      return steps;
    }
    for (const m of neighbors(n))
      if (allowed.has(m) && !parent.has(m)) {
        parent.set(m, n);
        queue.push(m);
      }
  }
  return [];
}
export function wander(items: Placement[], open: number[], start: number, nature: Nature, rest?: string) {
  const target = items.find((p) => p.key === (rest || personalities[nature][0]));
  const anchors = target
    ? cells(target)
        .map(tile)
        .flatMap(neighbors)
        .filter((n) => open.includes(n))
    : [];
  const pool = anchors.length && (rest || Math.random() < 0.55) ? anchors : open;
  return path(open, start, pool[Math.floor(Math.random() * pool.length)] ?? start);
}

// Destinations are always floor cells. No climbing onto books or other surfaces.
export function anchors(items: Placement[], open: number[], key: string) {
  const spots = items.filter((p) => p.key === key).flatMap((p) => cells(p).map(tile));
  return [...new Set(key === 'rug' ? spots : spots.flatMap(neighbors))].filter((n) => open.includes(n));
}
export function outing(
  items: Placement[],
  open: number[],
  start: number,
  pet: Pet,
  previous: number | undefined,
  guest?: number,
  request?: number | 'sleep',
  random = Math.random,
) {
  const [favorite, wait] = personalities[pet.nature];
  const nap = request === 'sleep' || (request === undefined && random() < wait / 22);
  const social = !nap && guest !== undefined && random() < (pet.nature === 'Affectionate' ? 0.8 : 0.25);
  const familiar =
    pet.habits?.chair || pet.habits?.sofa
      ? (pet.habits.chair ?? 0) > (pet.habits.sofa ?? 0)
        ? 'chair'
        : 'sofa'
      : undefined;
  const restingPlace = request === 'sleep' || !familiar || random() > 0.65 ? pet.spot : familiar;
  const targets =
    typeof request === 'number'
      ? [request]
      : social
        ? neighbors(guest!)
        : nap || random() < 0.6
          ? anchors(items, open, nap ? restingPlace : favorite)
          : [];
  const candidates = (pool: number[]) =>
    pool.filter((n) => open.includes(n) && n !== start && (request !== undefined || n !== previous));
  const choose = (pool: number[]) => {
    const pick = candidates(pool);
    const offset = Math.floor(random() * pick.length);
    for (let i = 0; i < pick.length; i++) {
      const goal = pick[(i + offset) % pick.length]!;
      const steps = path(open, start, goal);
      if (steps.length) return steps;
    }
    return [];
  };
  let steps = targets.includes(start) && nap ? [] : choose(targets);
  if (!steps.length && !targets.includes(start) && typeof request !== 'number') steps = choose(open);
  return { steps, pose: nap ? 10 : social || typeof request === 'number' ? 9 : 8, wait: wait * 1000 };
}
export function gait(from: number, to: number, phase: number) {
  const a = point(from),
    b = point(to);
  return { frame: (b.x + b.y < a.x + a.y ? 4 : 0) + (phase % 4), flip: b.x - b.y < a.x - a.y };
}

// Preferences survive rearrangements. Occupied tiles fall back to the closest open cell.
export function arrangePlants(world: World, open: number[]) {
  const free = [...open];
  const roses = world.plants
    .filter((p) => p.inside)
    .sort((a, b) => Number(b.id === world.featured) - Number(a.id === world.featured))
    .slice(0, Math.max(0, free.length - 1));
  const pots = roses.map((p) => {
    const target = point(p.id === world.featured ? 99 : (p.tile ?? 99));
    const distance = (n: number) => Math.abs(point(n).x - target.x) + Math.abs(point(n).y - target.y);
    const best = free.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    free.splice(free.indexOf(best), 1);
    return best;
  });
  return { free, roses, pots };
}

// Intent and arrival are separate so crossing walkers cannot swap through each other.
export class Occupancy {
  private held = new Map<string, number[]>();
  free(id: string, floor: number[]) {
    const blocked = new Set<number>();
    for (const [owner, tiles] of this.held) if (id !== owner) for (const n of tiles) blocked.add(n);
    return floor.filter((n) => !blocked.has(n));
  }
  companion(id: string) {
    for (const [owner, tiles] of this.held) if (owner !== id) return tiles[0];
  }
  claim(id: string, from: number, to = from) {
    if (!this.free(id, [from]).length || !this.free(id, [to]).length) return false;
    this.held.set(id, [from, to]);
    return true;
  }
  release(id: string) {
    this.held.delete(id);
  }
}
export const silks = {
  Rose: { price: 100, level: 1, color: '#c24666', edge: '#ffc5cf' },
  Lake: { price: 125, level: 2, color: '#3274ab', edge: '#b4e2ff' },
  Sage: { price: 175, level: 3, color: '#347862', edge: '#c8efd4' },
  Honey: { price: 250, level: 5, color: '#bd7226', edge: '#ffe1a2' },
  Iris: { price: 350, level: 7, color: '#8254ae', edge: '#ebceff' },
} as const;
export type Silk = keyof typeof silks;

// Pairs of frame and hold time in milliseconds. Frames 12–27 use snow-care-v1.
export function careClip(species: Species, kind: string): readonly (readonly [number, number])[] {
  if (species === 'snow') {
    if (kind === 'wake')
      return [
        [20, 230],
        [21, 370],
        [22, 540],
        [23, 640],
        [8, 280],
      ];
    if (kind === 'brush')
      return [
        [16, 260],
        [17, 300],
        [18, 310],
        [17, 230],
        [18, 280],
        [19, 470],
      ];
    if (kind === 'drink')
      return [
        [24, 300],
        [25, 220],
        [26, 210],
        [25, 200],
        [26, 250],
        [27, 540],
      ];
    if (kind === 'play' || kind === 'greet')
      return [
        [12, 200],
        [13, 130],
        [14, 310],
        [15, 230],
        [14, 240],
        [13, 140],
        [9, 350],
      ];
  }
  if (kind === 'wake')
    return [
      [9, 350],
      [8, 300],
    ];
  if (kind === 'sleep') return [[10, 2100]];
  return [[kind === 'feed' || kind === 'treat' ? 11 : 9, 1550]];
}

export const routines = { Casual: [2, 1], Regular: [5, 2], Active: [7, 3] } as const;
// Start after adoption, a commemorative planting and the base ribbon purchase.
// Reserve the next card before buying a color. Each shade can be bought only once.
export function simulateWorld(days: number, profile: keyof typeof routines, collect = false) {
  const [daysPerWeek, tasks] = routines[profile];
  let coins = economy.welcome + 3 * economy.badge - economy.ribbon,
    xp = 4 * economy.xp;
  const colors = new Set(['Rose']);
  for (let day = 0; day < days; day++) {
    if (day % 7 < daysPerWeek) {
      const count = Math.min(tasks, activities.length);
      coins += count * economy.daily;
      xp += count * economy.xp;
    }
    if (day % 7 === 6) coins -= economy.gift;
    if (collect)
      for (const [key, item] of Object.entries(silks)) {
        if (!colors.has(key) && levelFor(xp) >= item.level && coins >= item.price + economy.gift) {
          coins -= item.price;
          colors.add(key);
        }
      }
  }
  return { coins, level: levelFor(xp), colors: colors.size };
}
