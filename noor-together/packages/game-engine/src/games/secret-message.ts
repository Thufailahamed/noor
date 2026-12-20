import { z } from 'zod';
import { mulberry32, normalizeText } from '../rng';
import { GameError, type GameDefinition, type Pair } from '../types';

const configSchema = z.object({});
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('write'), message: z.string().trim().min(4).max(100).regex(/^[a-zA-Z ,.?!'-]+$/), round: z.number().int().min(0).max(1) }),
  z.object({ type: z.literal('decode'), guess: z.string().trim().min(1).max(100), round: z.number().int().min(0).max(1) }),
  z.object({ type: z.literal('hint'), round: z.number().int().min(0).max(1) }),
  z.object({ type: z.literal('reveal'), round: z.number().int().min(0).max(1) }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0).max(1) }),
]);
interface Round { message?: string; shift: number; attempts: number; hint: boolean; solved: boolean; revealed: boolean }
interface State { players: Pair; index: number; rounds: Round[] }
const cipher = (message: string, shift: number) => message.replace(/[a-z]/gi, char => String.fromCharCode(65 + (char.toUpperCase().charCodeAt(0) - 65 + shift) % 26));
export const secretMessage: GameDefinition<State, z.infer<typeof action>, z.infer<typeof configSchema>> = {
  info: { key: 'secret-message', version: 1, title: 'Secret Message', tagline: 'Write an affectionate note and crack the letter-shift cipher together.', category: 'puzzle', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 5, cooperative: true, reward: { coins: 12, xp: 6 } },
  parseConfig(raw) {
    const result = configSchema.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Invalid secret message settings');
    return result.data;
  },
  actionSchema: action,
  init(players, _, seed) {
    const random = mulberry32(seed);
    return { players, index: 0, rounds: Array.from({ length: 2 }, () => ({ shift: 1 + Math.floor(random() * 5), attempts: 0, hint: false, solved: false, revealed: false })) };
  },
  turn(s) {
    const r = s.rounds[s.index];
    if (!r || r.revealed) return null;
    return s.players[(s.index + (r.message ? 1 : 0)) % 2]!;
  },
  validate(s, _, a) {
    const r = s.rounds[s.index]!;
    if (a.round !== s.index) return 'That round is already over';
    if (a.type === 'write') return r.message ? 'The message is already sealed' : !/[a-z]/i.test(a.message) ? 'Use at least one letter' : null;
    if (a.type === 'next') return a.round !== s.index || !r.revealed ? 'Reveal this note first' : null;
    if (!r.message || r.revealed) return 'This message cannot be decoded now';
    if (a.type === 'hint' && r.hint) return 'The hint is already open';
    if (a.type === 'decode' && r.attempts >= 12) return 'Use reveal to read the message';
    return null;
  },
  apply(s, _, a) {
    if (a.type === 'next') return { ...s, index: s.index + 1 };
    const rounds = s.rounds.map((r, i) => {
      if (i !== s.index) return r;
      if (a.type === 'write') return { ...r, message: a.message };
      if (a.type === 'hint') return { ...r, hint: true };
      if (a.type === 'reveal') return { ...r, revealed: true };
      const correct = normalizeText(a.guess) === normalizeText(r.message ?? '');
      return { ...r, attempts: r.attempts + 1, solved: correct, revealed: correct };
    });
    return { ...s, rounds };
  },
  isComplete: s => s.index === 2,
  view(s, viewer) {
    const r = s.rounds[s.index];
    if (!r) return null;
    const writer = s.players[s.index] === viewer;
    return { index: s.index, writer, encrypted: r.message ? cipher(r.message, r.shift) : null, message: writer || r.revealed ? r.message ?? null : null, attempts: r.attempts, shift: r.hint ? r.shift : null, revealed: r.revealed, solved: r.solved };
  },
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.rounds.filter(r => r.solved).length])), cooperative: true, rounds: 2, highlights: s.rounds.map(r => r.message!) }),
};
