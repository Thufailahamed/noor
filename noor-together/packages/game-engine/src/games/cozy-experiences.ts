import { z } from 'zod';
import { shuffle } from '../rng';
import { GameError, type GameDefinition, type GameInfo, type Pair } from '../types';

const makeInfo = (key: string, title: string, tagline: string, category: GameInfo['category']): GameInfo => ({
  key, version: 1, title, tagline, category, modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 5, cooperative: true, reward: { coins: 10, xp: 5 },
});
const empty = z.object({});
type Empty = z.infer<typeof empty>;
function emptyConfig(raw: unknown): Empty {
  const result = empty.safeParse(raw ?? {});
  if (!result.success) throw new GameError('invalid_config', 'Invalid settings');
  return result.data;
}
const dateIdeas = [
  { title: 'Sunset tea', detail: 'Make a favorite drink and spend a quiet moment outdoors.', symbol: '☕' },
  { title: 'Memory lane', detail: 'Choose three photos and share the stories behind them.', symbol: '▧' },
  { title: 'Little picnic', detail: 'Pack a few favorite snacks and find a peaceful spot.', symbol: '✿' },
  { title: 'Our reading nook', detail: 'Pick a short story and read a little together.', symbol: '▤' },
  { title: 'Kitchen date', detail: 'Choose a favorite meal and prepare it together.', symbol: '♨' },
  { title: 'Moonlight stroll', detail: 'Take a gentle walk somewhere familiar.', symbol: '☾' },
  { title: 'Creative hour', detail: 'Draw or paint something for one another.', symbol: '✎' },
  { title: 'Garden escape', detail: 'Explore a garden or dream up one of your own.', symbol: '❋' },
  { title: 'Favorite soundtrack', detail: 'Build a playlist of songs or sounds you both enjoy.', symbol: '♫' },
  { title: 'Cozy game night', detail: 'Choose two games, a warm drink and a comfy blanket.', symbol: '✦' },
  { title: 'Dream weekend', detail: 'Plan an imaginary weekend trip together.', symbol: '☀' },
  { title: 'Little kindness', detail: 'Think of one small act of care to do together.', symbol: '♡' },
];
const dateAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('spin'), index: z.number().int().min(-1) }),
  z.object({ type: z.literal('vote'), index: z.number().int().min(0), accept: z.boolean() }),
]);
interface DateState { players: Pair; options: number[]; index: number; votes: Record<string, boolean>; done: boolean }
export const dateRoulette: GameDefinition<DateState, z.infer<typeof dateAction>, Empty> = {
  info: makeInfo('date-roulette', 'Date Roulette', 'Let chance pick a cozy date idea and decide together.', 'quick'),
  parseConfig: emptyConfig, actionSchema: dateAction,
  init: (players, _, seed) => ({ players, options: shuffle(dateIdeas.map((_, i) => i), seed), index: -1, votes: {}, done: false }),
  turn: () => null,
  validate(s, actor, a) {
    if (a.index !== s.index) return 'A different idea is showing now';
    if (a.type === 'spin') return s.index !== -1 && !Object.values(s.votes).includes(false) ? 'Vote on this idea before spinning again' : s.index + 1 >= s.options.length ? 'You have explored all ideas. Start a rematch to see more.' : null;
    return s.index < 0 || s.votes[actor] !== undefined || Object.values(s.votes).includes(false) ? 'Spin for a fresh idea' : null;
  },
  apply(s, actor, a) {
    if (a.type === 'spin') return { ...s, index: s.index + 1, votes: {} };
    const votes = { ...s.votes, [actor]: a.accept };
    return { ...s, votes, done: s.players.every(p => votes[p] === true) || (s.index === s.options.length - 1 && Object.values(votes).includes(false)) };
  },
  isComplete: s => s.done,
  view: (s, viewer) => ({ idea: dateIdeas[s.options[s.index]!] ?? null, index: s.index, declined: Object.values(s.votes).includes(false), yourVote: s.votes[viewer] ?? null, total: s.options.length, partnerVoted: s.players.some(p => p !== viewer && s.votes[p] !== undefined) }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.players.every(w => s.votes[w] === true) ? 1 : 0])), cooperative: true, rounds: s.index + 1, highlights: s.players.every(p => s.votes[p] === true) ? [dateIdeas[s.options[s.index]!]!.title, dateIdeas[s.options[s.index]!]!.detail] : ['You explored ideas together. Take your time choosing a date.'] }),
};

const furniture = [
  { id: 'sofa', label: 'Loveseat', width: 2, height: 1, cost: 25, symbol: '▰', color: '#CE9B83' },
  { id: 'rug', label: 'Woven rug', width: 2, height: 1, cost: 16, symbol: '▧', color: '#B7B296' },
  { id: 'plant', label: 'Olive plant', width: 1, height: 1, cost: 12, symbol: '❋', color: '#8DAA78' },
  { id: 'lamp', label: 'Reading lamp', width: 1, height: 1, cost: 14, symbol: '✦', color: '#E0BE77' },
  { id: 'shelf', label: 'Bookshelf', width: 2, height: 1, cost: 24, symbol: '▤', color: '#C39D78' },
  { id: 'table', label: 'Coffee table', width: 1, height: 1, cost: 19, symbol: '◈', color: '#A99177' },
  { id: 'fountain', label: 'Ceramic fountain', width: 2, height: 2, cost: 37, symbol: '❂', color: '#87BCC4' },
  { id: 'flowers', label: 'Rose basket', width: 1, height: 1, cost: 10, symbol: '✿', color: '#D795AB' },
];
const roomChallenges = [
  { title: 'Quiet reading room', required: ['sofa', 'lamp', 'shelf'], budget: 100 },
  { title: 'Rainy-day living room', required: ['sofa', 'rug', 'table'], budget: 100 },
  { title: 'Anniversary garden', required: ['plant', 'flowers', 'fountain'], budget: 90 },
  { title: 'Arabian courtyard', required: ['fountain', 'plant', 'rug'], budget: 100 },
];
const roomConfig = z.object({ challenge: z.number().int().min(0).max(roomChallenges.length - 1).default(0) });
type RoomConfig = z.infer<typeof roomConfig>;
const roomAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('place'), item: z.string().max(20), x: z.number().int().min(0).max(4), y: z.number().int().min(0).max(4), rotated: z.boolean() }),
  z.object({ type: z.literal('remove'), item: z.string().max(20) }),
  z.object({ type: z.literal('finish') }),
]);
interface Placement { item: string; x: number; y: number; rotated: boolean }
interface RoomState { players: Pair; challenge: number; placements: Placement[]; done: boolean }
function cells(p: Placement) {
  const item = furniture.find(f => f.id === p.item)!;
  const width = p.rotated ? item.height : item.width, height = p.rotated ? item.width : item.height;
  return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => ({ x: p.x + x, y: p.y + y }))).flat();
}
const spent = (placements: Placement[]) => placements.reduce((sum, p) => sum + furniture.find(f => f.id === p.item)!.cost, 0);
export const dreamHome: GameDefinition<RoomState, z.infer<typeof roomAction>, RoomConfig> = {
  info: { ...makeInfo('dream-home', 'Dream Home Challenge', 'Design a cozy room together within your furniture budget.', 'creative'), levels: roomChallenges.map((c, id) => ({ id, title: c.title })) },
  parseConfig(raw) {
    const result = roomConfig.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose a room challenge');
    return result.data;
  },
  actionSchema: roomAction,
  init: (players, config) => ({ players, challenge: config.challenge, placements: [], done: false }),
  turn: () => null,
  validate(s, _, a) {
    const challenge = roomChallenges[s.challenge]!;
    if (a.type === 'finish') return challenge.required.every(id => s.placements.some(p => p.item === id)) ? null : 'Place every required item first';
    if (a.type === 'remove') return s.placements.some(p => p.item === a.item) ? null : 'That item is not in the room';
    const item = furniture.find(f => f.id === a.item);
    if (!item) return 'That furniture does not exist';
    const others = s.placements.filter(p => p.item !== a.item);
    if (spent(others) + item.cost > challenge.budget) return 'That would exceed the room budget';
    const occupied = others.flatMap(cells);
    return cells(a).some(c => c.x >= 5 || c.y >= 5 || occupied.some(o => o.x === c.x && o.y === c.y)) ? 'Choose a clear spot inside the room' : null;
  },
  apply(s, _, a) {
    if (a.type === 'finish') return { ...s, done: true };
    const others = s.placements.filter(p => p.item !== a.item);
    return { ...s, placements: a.type === 'remove' ? others : [...others, { item: a.item, x: a.x, y: a.y, rotated: a.rotated }] };
  },
  isComplete: s => s.done,
  view: s => ({ challenge: roomChallenges[s.challenge], furniture, placements: s.placements, spent: spent(s.placements) }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.placements.length])), cooperative: true, rounds: 1, highlights: [`${roomChallenges[s.challenge]!.title} is decorated!`, `${s.placements.length} furniture pieces · ${spent(s.placements)} virtual coins used`] }),
};

const miniAction = z.object({ type: z.literal('pick'), index: z.number().int().min(0).max(8), round: z.number().int().min(0).max(2) });
const miniSymbols = ['sun','moon','heart','leaf','star','flower','gem','shell','lantern'];
interface MiniRound { tiles: string[]; target: number }
interface MiniState { players: Pair; rounds: MiniRound[]; index: number; errors: number; done: boolean }
export const dailyMini: GameDefinition<MiniState, z.infer<typeof miniAction>, Empty> = {
  info: makeInfo('daily-mini', 'Daily Mini Games', 'Cooperate on three quick odd-one-out symbol puzzles.', 'quick'),
  parseConfig: emptyConfig, actionSchema: miniAction,
  init(players, _, seed) {
    const rounds = Array.from({ length: 3 }, (_, i) => {
      const [base, odd] = shuffle(miniSymbols, seed + i)!;
      const tiles = shuffle([...Array<string>(8).fill(base!), odd!], seed ^ (i + 71));
      return { tiles, target: tiles.indexOf(odd!) };
    });
    return { players, rounds, index: 0, errors: 0, done: false };
  },
  turn: s => s.players[s.index % 2]!,
  validate: (s, _, a) => a.round === s.index ? null : 'That puzzle has moved on',
  apply(s, _, a) {
    if (a.index !== s.rounds[s.index]!.target) return { ...s, errors: s.errors + 1 };
    return { ...s, index: s.index + 1, done: s.index === 2 };
  },
  isComplete: s => s.done,
  view: (s, viewer) => ({ tiles: s.rounds[s.index]?.tiles ?? [], index: s.index, errors: s.errors, yourTurn: s.players[s.index % 2] === viewer }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, 3])), cooperative: true, rounds: 3, highlights: [`All three puzzles solved, with ${s.errors} extra tries.`] }),
};
