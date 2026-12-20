import { z } from 'zod';
import { shuffle } from '../rng';
import { GameError, type GameDefinition, type GameInfo, type Pair } from '../types';

const info = (key: string, title: string, tagline: string, cooperative: boolean): GameInfo => ({
  key, version: 1, title, tagline, category: 'puzzle', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2,
  estimatedMinutes: 5, cooperative, reward: { coins: 12, xp: 6 },
});
const emptyConfig = z.object({});
type EmptyConfig = z.infer<typeof emptyConfig>;
function parseEmpty(raw: unknown): EmptyConfig {
  const r = emptyConfig.safeParse(raw ?? {});
  if (!r.success) throw new GameError('invalid_config', 'Invalid game settings');
  return r.data;
}
const bingoPrompts = [
  'Shared a cup of tea', 'Watched a sunset', 'Made each other laugh', 'Cooked something together',
  'Visited a new park', 'Sent a kind message', 'Planned a day out', 'Read together', 'Gave a thoughtful gift',
  'Took a long walk', 'Tried a new snack', 'Looked through old photos', 'Talked about a dream',
  'Enjoyed a quiet morning', 'Helped with a little task', 'Made a playlist', 'Played a board game',
  'Shared a favorite story', 'Celebrated something small', 'Made a picnic', 'Tried a new hobby',
  'Decorated a corner', 'Watched a favorite movie', 'Discovered a lovely cafe',
];
const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export function completedLines(board: number[]) { return lines.filter(line => line.every(i => board[i] !== 0)); }
const bingoAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('nominate'), index: z.number().int().min(0).max(8) }),
  z.object({ type: z.literal('confirm'), index: z.number().int().min(0).max(8), agree: z.boolean() }),
]);
interface BingoState { players: Pair; prompts: string[]; marked: number[]; next: 0 | 1; pending: number | null }
export const bingo: GameDefinition<BingoState, z.infer<typeof bingoAction>, EmptyConfig> = {
  info: info('bingo', 'Relationship Bingo', 'Find shared moments and confirm a line of memories together.', true),
  parseConfig: parseEmpty, actionSchema: bingoAction,
  init: (players, _, seed) => ({ players, prompts: shuffle(bingoPrompts, seed).slice(0, 9), marked: Array<number>(9).fill(0), next: 0, pending: null }),
  turn: s => s.players[s.next],
  validate(s, _, a) {
    if (a.type === 'nominate') return s.pending !== null || s.marked[a.index] ? 'Choose an unconfirmed square' : null;
    return s.pending !== a.index ? 'Choose the nominated square' : null;
  },
  apply(s, _, a) {
    const next = s.next === 0 ? 1 : 0;
    if (a.type === 'nominate') return { ...s, pending: a.index, next };
    const marked = [...s.marked];
    if (a.agree) marked[a.index] = 1;
    return { ...s, marked, pending: null, next: s.next };
  },
  isComplete: s => completedLines(s.marked).length > 0,
  view: (s, viewer) => ({ prompts: s.prompts, marked: s.marked, pending: s.pending, yourTurn: s.players[s.next] === viewer, lines: completedLines(s.marked) }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.marked.reduce((a, b) => a + b, 0)])), cooperative: true, rounds: 1, highlights: ['Bingo! You found a line of shared memories.'] }),
};

const puzzleConfig = z.object({
  size: z.union([z.literal(3), z.literal(4)]).default(3),
  style: z.enum(['swap', 'jigsaw']).default('swap'),
  pieces: z.union([z.literal(12), z.literal(24), z.literal(48), z.literal(96)]).default(12),
});
type PuzzleConfig = z.infer<typeof puzzleConfig>;
const puzzleIndex = z.number().int().min(0).max(95);
const puzzleAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('swap'), first: puzzleIndex, second: puzzleIndex }),
  z.object({ type: z.literal('rotate'), piece: puzzleIndex, orientation: z.number().int().min(0).max(3) }),
  z.object({ type: z.literal('place'), piece: puzzleIndex, slot: puzzleIndex }),
]);
interface Jigsaw { columns: number; rows: number; tray: number[]; rotations: number[]; placed: boolean[] }
interface PuzzleState { players: Pair; size: number; tiles: number[]; next: 0 | 1; moves: number; image: number; jigsaw?: Jigsaw }
const dimensions = { 12: [4,3], 24: [6,4], 48: [8,6], 96: [12,8] } as const;
export const couplesPuzzle: GameDefinition<PuzzleState, z.infer<typeof puzzleAction>, PuzzleConfig> = {
  info: info('puzzle', 'Couples Puzzle', 'Reassemble a colorful illustration, piece by piece.', true),
  parseConfig(raw) {
    const result = puzzleConfig.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose a puzzle size and style');
    return result.data;
  },
  init(players, config, seed) {
    const state: PuzzleState = { players, size: config.size, tiles: [], next: 0, moves: 0, image: seed % 3 };
    if (config.style === 'jigsaw') {
      const [columns, rows] = dimensions[config.pieces];
      const tray = shuffle(Array.from({ length: config.pieces }, (_, i) => i), seed);
      const rotations = shuffle(tray, seed ^ 0x9e3779b9).map(value => value % 4);
      return { ...state, jigsaw: { columns, rows, tray, rotations, placed: Array<boolean>(config.pieces).fill(false) } };
    }
    const tiles = shuffle(Array.from({ length: config.size ** 2 }, (_, i) => i), seed);
    if (tiles.every((v, i) => v === i)) [tiles[0], tiles[1]] = [tiles[1]!, tiles[0]!];
    return { ...state, tiles };
  },
  actionSchema: puzzleAction,
  turn: s => s.jigsaw ? null : s.players[s.next],
  validate(s, _, a) {
    if (!s.jigsaw) {
      if (a.type !== 'swap') return 'This is a swap puzzle';
      return a.first === a.second || a.first >= s.tiles.length || a.second >= s.tiles.length ? 'Select two different tiles' : null;
    }
    if (a.type === 'swap') return 'Choose a piece from the tray';
    const j = s.jigsaw;
    if (a.piece >= j.placed.length || j.placed[a.piece]) return 'That piece is already placed or unavailable';
    if (a.type === 'rotate') return j.rotations[a.piece] !== a.orientation ? 'Your partner has rotated this piece. Try again.' : null;
    if (a.slot !== a.piece || j.rotations[a.piece] !== 0) return 'This piece does not snap into that position yet';
    return null;
  },
  apply(s, _, a) {
    if (a.type === 'swap') {
      const tiles = [...s.tiles];
      [tiles[a.first], tiles[a.second]] = [tiles[a.second]!, tiles[a.first]!];
      return { ...s, tiles, next: s.next === 0 ? 1 : 0, moves: s.moves + 1 };
    }
    const jigsaw = s.jigsaw!;
    if (a.type === 'rotate') {
      const rotations = [...jigsaw.rotations];
      rotations[a.piece] = (rotations[a.piece]! + 1) % 4;
      return { ...s, jigsaw: { ...jigsaw, rotations } };
    }
    const placed = [...jigsaw.placed];
    placed[a.piece] = true;
    return { ...s, moves: s.moves + 1, jigsaw: { ...jigsaw, placed } };
  },
  isComplete: s => s.jigsaw ? s.jigsaw.placed.every(Boolean) : s.tiles.every((v, i) => v === i),
  view: (s, viewer) => ({ ...s, players: undefined, yourTurn: !!s.jigsaw || s.players[s.next] === viewer }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.jigsaw?.placed.length ?? s.tiles.length])), cooperative: true, rounds: 1, highlights: [s.jigsaw ? `Together you placed all ${s.moves} jigsaw pieces!` : `Picture complete in ${s.moves} swaps!`] }),
};

const tttConfig = z.object({ series: z.union([z.literal(1),z.literal(3),z.literal(5)]).default(3), theme: z.enum(['bloom','moon','classic']).default('bloom') });
type TttConfig = z.infer<typeof tttConfig>;
const tttAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('place'), index: z.number().int().min(0).max(8), round: z.number().int().min(0) }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0) }),
]);
interface TttState { players: Pair; theme: TttConfig['theme']; series: number; round: number; board: number[]; next: 0 | 1; line: number[]; wins: [number,number]; draws: number; finished: boolean }
const tttWin = (board: number[]) => lines.find(line => board[line[0]!] && line.every(i => board[i] === board[line[0]!])) ?? [];
const roundOver = (state: TttState) => state.line.length > 0 || state.board.every(Boolean);
export const ticTacToe: GameDefinition<TttState, z.infer<typeof tttAction>, TttConfig> = {
  info: info('tic-tac-toe', 'Tic-Tac-Toe', 'Make a row of three across a friendly best-of series.', false),
  parseConfig(raw) {
    const result = tttConfig.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose a series and theme');
    return result.data;
  },
  actionSchema: tttAction,
  init: (players, config) => ({ players, theme: config.theme, series: config.series, round: 0, board: Array<number>(9).fill(0), next: 0, line: [], wins: [0,0], draws: 0, finished: false }),
  turn: s => roundOver(s) ? null : s.players[s.next],
  validate(s, _, a) {
    if (a.round !== s.round) return 'That round is over';
    if (a.type === 'next') return roundOver(s) ? null : 'Finish this round first';
    return roundOver(s) || s.board[a.index] !== 0 ? 'Choose an empty square' : null;
  },
  apply(s, _, a) {
    if (a.type === 'next') {
      const majority = Math.floor(s.series / 2) + 1;
      if (s.round + 1 >= s.series || s.wins.some(w => w >= majority)) return { ...s, finished: true };
      return { ...s, round: s.round + 1, board: Array<number>(9).fill(0), next: s.round % 2 === 0 ? 1 : 0, line: [] };
    }
    const board = [...s.board]; board[a.index] = s.next + 1;
    const line = tttWin(board);
    const wins: [number,number] = [...s.wins];
    if (line.length) wins[s.next]++;
    return { ...s, board, line, wins, draws: s.draws + (!line.length && board.every(Boolean) ? 1 : 0), next: s.next === 0 ? 1 : 0 };
  },
  isComplete: s => s.finished,
  view: (s, viewer) => ({ board: s.board, line: s.line, theme: s.theme, wins: s.wins, draws: s.draws, series: s.series, round: s.round, over: roundOver(s), yourPiece: s.players.indexOf(viewer) + 1, yourTurn: !roundOver(s) && s.players[s.next] === viewer }),
  outcome: s => ({ scores: { [s.players[0]]: s.wins[0], [s.players[1]]: s.wins[1] }, cooperative: false, rounds: s.round + 1, highlights: [s.wins[0] === s.wins[1] ? 'An even match!' : 'A friendly series completed!', `${s.draws} drawn rounds`] }),
};
