import { z } from 'zod';
import { memoryCollections } from '../memory-collections';
import { shuffle } from '../rng';
import { GameError, type GameDefinition, type Pair } from '../types';

export interface MemoryState {
  players: Pair; variant: 'turns' | 'coop'; cards: string[]; matched: boolean[]; up: number[]; mismatch: boolean;
  turn: string; collection?: number; moveLimit?: number; moves: number; found: Record<string, number>;
}
export interface MemoryConfig { size: '4x4' | '4x6'; variant: 'turns' | 'coop'; collection: number; challenge: boolean }

export const memoryAction = z.object({ type: z.literal('flip'), index: z.number().int().min(0).max(23) });
export type MemoryAction = z.infer<typeof memoryAction>;

export const memoryMatch: GameDefinition<MemoryState, MemoryAction, MemoryConfig> = {
  info: {
    key: 'memory-match', version: 1, title: 'Memory Match', tagline: 'Flip, remember, and find every pair.',
    category: 'puzzle', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 6, cooperative: false,
    reward: { coins: 20, xp: 10 }, levels: memoryCollections.map((c,id)=>({id,title:c.title})),
  },
  parseConfig(raw) {
    const r = z.object({ size: z.enum(['4x4', '4x6']).default('4x4'), variant: z.enum(['turns', 'coop']).default('turns'), collection: z.number().int().min(0).max(memoryCollections.length-1).default(0), challenge: z.boolean().default(false) }).safeParse(raw ?? {});
    if (!r.success) throw new GameError('invalid_config', 'Choose a 4x4 or 4x6 board, played in turns or together');
    return r.data;
  },
  actionSchema: memoryAction,
  init(players, config, seed) {
    const pairs = config.size === '4x4' ? 8 : 12;
    const symbols = shuffle(memoryCollections[config.collection]!.symbols, seed).slice(0, pairs);
    const cards = shuffle([...symbols, ...symbols], seed ^ 0x9e3779b9);
    return { players, collection: config.collection, ...(config.challenge ? {moveLimit: pairs * 3} : {}), variant: config.variant, cards, matched: cards.map(() => false), up: [], mismatch: false, turn: players[0], moves: 0, found: { [players[0]]: 0, [players[1]]: 0 } };
  },
  turn: (s) => (s.variant === 'coop' || s.matched.every(Boolean) ? null : s.turn),
  validate(s, _actor, a) {
    if (a.index >= s.cards.length) return 'That card is not on the board';
    if (s.matched[a.index]) return 'That pair is already found';
    return !s.mismatch && s.up.includes(a.index) ? 'That card is already face up' : null;
  },
  apply(s, actor, a) {
    // A shown mismatch is turned back down by the next flip, whoever makes it.
    let up = s.mismatch ? [] : [...s.up];
    up.push(a.index);
    if (up.length < 2) return { ...s, up, mismatch: false };
    const [x, y] = up as [number, number];
    const moves = s.moves + 1;
    if (s.cards[x] === s.cards[y]) {
      const matched = s.matched.map((m, i) => m || i === x || i === y);
      return { ...s, matched, up: [], mismatch: false, moves, found: { ...s.found, [actor]: (s.found[actor] ?? 0) + 1 } };
    }
    const next = s.variant === 'turns' ? s.players.find((p) => p !== actor)! : s.turn;
    up = [x, y];
    return { ...s, up, mismatch: true, moves, turn: next };
  },
  isComplete: (s) => s.matched.every(Boolean) || (s.moveLimit !== undefined && s.moves >= s.moveLimit),
  view(s, viewer) {
    // Unflipped card values never leave the server.
    const board = s.cards.map((c, i) => (s.matched[i] || s.up.includes(i) ? c : null));
    return { collection: memoryCollections[s.collection ?? 0]!.title, board, matched: s.matched, up: s.up, mismatch: s.mismatch, columns: 4, moves: s.moves, moveLimit: s.moveLimit ?? null, found: s.found, variant: s.variant, yourTurn: s.variant === 'coop' || s.turn === viewer, pairsLeft: s.matched.filter((m) => !m).length / 2 };
  },
  outcome(s) {
    return { scores: { ...s.found }, cooperative: s.variant === 'coop', rounds: s.cards.length / 2, highlights: [s.matched.every(Boolean) ? `All ${s.cards.length / 2} pairs found in ${s.moves} moves` : `${s.matched.filter(Boolean).length / 2} of ${s.cards.length / 2} pairs found · move challenge finished`] };
  },
};
