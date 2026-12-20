import {
  bounds,
  footprint,
  history,
  hit,
  invalid,
  inverse,
  ordered,
  project,
  starter,
  type Placement,
} from '@noor-together/types';
import { expect, it } from 'vitest';
const item = (key: string, x = 0, y = 0): Placement => ({ id: key, key, x, y, rotation: 0, on: true });
const room = Object.entries(starter).map(([key, [x, y]]) => item(key, x, y));
it('inverts the full grid including half-cell anchors', () => {
  for (let x = 0; x <= 10; x += 0.5)
    for (let y = 0; y <= 10; y += 0.5) {
      const p = project(x, y);
      expect(inverse(p.x, p.y)).toEqual({ x, y });
    }
});
it('checks rotated extents, collisions and identity', () => {
  expect(invalid(room, room)).toBeUndefined();
  const sofa = { ...item('sofa', 6), rotation: 90 };
  expect(footprint(sofa)).toEqual({ w: 5, d: 2 });
  expect(invalid([sofa], room)).toMatch(/Outside/);
  expect(invalid([item('table'), item('sofa')], room)).toMatch(/occupied/);
  expect(invalid([item('table'), item('table', 4)], room)).toMatch(/available/);
  expect(invalid([item('lamp', 1.5)], room)).toMatch(/Invalid/);
});
it('requires supporting furniture and wall anchors', () => {
  const vase = item('vase');
  expect(invalid([...room, vase], [...room, vase])).toBeUndefined();
  expect(invalid([vase], [vase])).toMatch(/bookcase/);
  expect(invalid([item('frame', 1)], room)).toMatch(/wall/);
});
it('selects furniture over floor coverings', () => {
  const items = [item('table'), item('rug')];
  expect(ordered(items)[0]!.key).toBe('rug');
  const b = bounds(items[0]!, items);
  expect(hit(items, b.left + 50, b.top + 100)?.key).toBe('table');
  expect(hit(items, 0, 0)).toBeUndefined();
});
it('discards redo when a new edit branches', () => {
  const u = history([1], 2, [], 'undo');
  expect(history(u.past, u.current, u.future, 'redo').current).toBe(2);
  expect(history(u.past, u.current, u.future, 3).future).toEqual([]);
});

import { path, openTiles, neighbors, dayMs, growth, ageStage, levelFor, type Plant } from '@noor-together/types';
it('routes to every reachable salon cell without crossing furniture or wrapping rows', () => {
  const open = openTiles(room);
  expect(open).not.toContain(44);
  expect(neighbors(9)).not.toContain(10);
  expect(path([0, 2], 0, 2)).toEqual([]);
  for (const goal of open) {
    const steps = path(open, 99, goal);
    let prev = 99;
    for (const n of steps) {
      expect(open).toContain(n);
      expect(neighbors(prev)).toContain(n);
      prev = n;
    }
    expect(prev).toBe(goal);
  }
});
it('advances from the authoritative clock and keeps flowers after long absences', () => {
  const rose: Plant = {
    flower: 'Rose',
    id: '1',
    planted: 0,
    water: 0,
    flowers: 0,
    inside: true,
    jade: false,
    name: 'June',
    date: '2026-06-01',
    note: '',
  };
  expect([0, 0.25, 2, 4, 900].map((d) => growth(rose, d * dayMs))).toEqual([0, 1, 2, 3, 3]);
  expect(growth({ ...rose, water: 1 }, 0)).toBe(1);
  expect([0, 7, 30].map((d) => ageStage(0, d * dayMs))).toEqual(['Young', 'Growing', 'Adult']);
  expect(levelFor(100)).toBe(2);
});
it('applies a separate blooming time to every flower', () => {
  for (const [flower, days] of [
    ['Rose', 4],
    ['Lavender', 5],
    ['Sunflower', 6],
    ['Tulip', 3],
  ] as const) {
    const p: Plant = {
      flower,
      id: '1',
      planted: 0,
      water: 0,
      flowers: 0,
      inside: true,
      jade: false,
      name: 'June',
      date: '2026-06-01',
      note: '',
    };
    expect(growth(p, days * dayMs - 1)).toBe(2);
    expect(growth(p, days * dayMs)).toBe(3);
  }
});

import { gait, anchors, outing, type Pet } from '@noor-together/types';
it('maps four projected directions to mirrored front and rear cycles', () => {
  expect([56, 65, 54, 45].map((n) => gait(55, n, 7))).toEqual([
    { frame: 3, flip: false },
    { frame: 3, flip: true },
    { frame: 7, flip: true },
    { frame: 7, flip: false },
  ]);
});
it('reserves a guest tile, seeks reachable resting edges and replans after moving a chair', () => {
  const pet: Pet = {
    nature: 'Sleepy',
    species: 'snow',
    name: 'Snow',
    id: '1',
    born: 0,
    actor: 'a',
    ribbon: false,
    spot: 'chair',
    actions: {},
  };
  for (const items of [[item('chair', 4, 4)], [item('chair', 1, 2)]]) {
    const open = openTiles(items).filter((n) => n !== 98);
    const nap = outing(items, open, 99, pet, undefined, 98, 'sleep', () => 0);
    expect(nap.pose).toBe(10);
    expect(anchors(items, open, 'chair')).toContain(nap.steps.at(-1));
    expect(nap.steps).not.toContain(98);
    expect(outing(items, open, 99, pet, undefined, 98, 98).steps).toEqual([]);
  }
  expect(outing([], [0, 2, 3], 0, pet, undefined).steps).toEqual([]);
});
import { arrangePlants, type World } from '@noor-together/types';
it('retains the requested planter position through furniture conflicts and reserves space for the pet', () => {
  const world = { plants: ['a', 'b', 'c'].map((id) => ({ id, inside: true, tile: 19 })), featured: 'b' } as World;
  const result = arrangePlants(world, [99, 18, 24]);
  expect(result.pots).toEqual([99, 18]);
  expect(result.roses[0]?.id).toBe('b');
  expect(result.free).toEqual([24]);
  expect(arrangePlants(world, [99, 19, 18, 24]).pots).toEqual([99, 19, 18]);
});
import { Occupancy } from '@noor-together/types';
it('reserves both ends of a moving step and frees them on cancellation', () => {
  const occupancy = new Occupancy();
  expect(occupancy.claim('snow', 31, 32)).toBe(true);
  expect(occupancy.claim('maple', 33, 32)).toBe(false);
  expect(occupancy.claim('maple', 32, 31)).toBe(false);
  expect(occupancy.free('snow', [31, 32])).toEqual([31, 32]);
  expect(occupancy.claim('snow', 32)).toBe(true);
  expect(occupancy.free('maple', [31, 32])).toEqual([31]);
  occupancy.release('snow');
  expect(occupancy.claim('maple', 33, 32)).toBe(true);
});
import { careClip, simulateWorld, routines } from '@noor-together/types';
it('plays only available poses and resolves a Persian wake into sitting', () => {
  expect(careClip('snow', 'wake').map((entry) => entry[0])).toEqual([20, 21, 22, 23, 8]);
  for (const name of ['greet', 'drink', 'wake', 'brush', 'feed', 'pet', 'play', 'sleep']) {
    for (const species of ['snow', 'honey', 'mist', 'maple'] as const) {
      for (const [n, ms] of careClip(species, name)) {
        expect(ms).toBeGreaterThan(0);
        expect(n).toBeLessThan(species === 'snow' ? 28 : 12);
      }
    }
  }
});
it('keeps the starter home affordable for every modeled routine', () => {
  for (const name of Object.keys(routines) as (keyof typeof routines)[]) {
    for (let d = 1; d <= 180; d++) {
      const basic = simulateWorld(d, name),
        all = simulateWorld(d, name, true);
      expect(all.coins).toBeGreaterThanOrEqual(0);
      expect(all.level).toBe(basic.level);
      expect(all.colors).toBeLessThanOrEqual(5);
    }
  }
});
