import { z } from 'zod';
import { GameError, type GameDefinition, type Pair } from '../types';

export type Piece = 0 | 1 | 2;
export const WIDTH = 7;
export const HEIGHT = 6;
export function winningLine(board: Piece[], index: number): number[] {
  const piece = board[index];
  if (!piece) return [];
  const x = index % WIDTH, y = Math.floor(index / WIDTH);
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
    const line = [index];
    for (const sign of [-1, 1]) {
      for (let n = 1; n < 4; n++) {
        const col = x + dx * n * sign, row = y + dy * n * sign;
        if (col < 0 || col >= WIDTH || row < 0 || row >= HEIGHT || board[row * WIDTH + col] !== piece) break;
        line.push(row * WIDTH + col);
      }
    }
    if (line.length >= 4) return line;
  }
  return [];
}
export function landing(board: Piece[], column: number): number {
  for (let row = HEIGHT - 1; row >= 0; row--) if (board[row * WIDTH + column] === 0) return row * WIDTH + column;
  return -1;
}
const configSchema = z.object({ theme: z.enum(['wood', 'ocean', 'blossom', 'garden', 'moonlight', 'gold']).default('wood') });
const actionSchema = z.object({ type: z.literal('drop'), column: z.number().int().min(0).max(6) });
type Config = z.infer<typeof configSchema>;
interface State { players: Pair; board: Piece[]; next: 0 | 1; line: number[]; theme: Config['theme']; moves: number }
export const connectFour: GameDefinition<State, z.infer<typeof actionSchema>, Config> = {
  info: { key: 'connect-four', version: 1, title: 'Connect Four', tagline: 'Drop four matching pieces in a row.', category: 'quick', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 5, cooperative: false, reward: { coins: 15, xp: 8 } },
  parseConfig(raw) {
    const result = configSchema.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose a board theme');
    return result.data;
  },
  actionSchema,
  init: (players, config) => ({ players, board: Array<Piece>(42).fill(0), next: 0, line: [], theme: config.theme, moves: 0 }),
  turn: s => s.players[s.next],
  validate: (s, _, a) => landing(s.board, a.column) < 0 ? 'That column is full' : null,
  apply(s, _, a) {
    const board = [...s.board];
    const index = landing(board, a.column);
    board[index] = s.next === 0 ? 1 : 2;
    return { ...s, board, next: s.next === 0 ? 1 : 0, moves: s.moves + 1, line: winningLine(board, index) };
  },
  isComplete: s => s.line.length > 0 || s.moves === 42,
  view: (s, viewer) => ({ board: s.board, line: s.line, theme: s.theme, moves: s.moves, yourTurn: s.players[s.next] === viewer, yourPiece: s.players[0] === viewer ? 1 : 2 }),
  outcome(s) {
    const winner = s.line.length ? s.players[s.next === 0 ? 1 : 0] : null;
    return { scores: Object.fromEntries(s.players.map(p => [p, p === winner ? 1 : 0])), cooperative: false, rounds: 1, highlights: [winner ? 'Four in a row!' : 'The board is full. A draw!'] };
  },
};
