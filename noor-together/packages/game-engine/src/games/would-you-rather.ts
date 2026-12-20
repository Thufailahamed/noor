import { z } from 'zod';
import { wouldYouRatherScenarios } from '../content';
import { shuffle } from '../rng';
import { GameError, type GameDefinition, type Pair } from '../types';

interface Round { id: string; a: string; b: string; discussion?: string; picks: Record<string, 'a' | 'b'>; acked?: true }
export interface WyrState { players: Pair; rounds: Round[]; current: number; done: boolean }
export interface WyrConfig { rounds: number; custom: { a: string; b: string }[] }

export const wyrAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pick'), side: z.enum(['a', 'b']) }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0) }),
]);
export type WyrAction = z.infer<typeof wyrAction>;

const revealed = (r: Round, players: Pair) => players.every((p) => r.picks[p]);
const matched = (r: Round, players: Pair) => revealed(r, players) && r.picks[players[0]] === r.picks[players[1]];

export const wouldYouRather: GameDefinition<WyrState, WyrAction, WyrConfig> = {
  info: {
    key: 'would-you-rather', version: 1, title: 'Would You Rather?', tagline: 'Two choices. Pick separately. Reveal together.',
    category: 'conversation', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 5, cooperative: true,
    reward: { coins: 15, xp: 8 },
  },
  parseConfig(raw) {
    const text = z.string().trim().min(1).max(140);
    const r = z.object({ rounds: z.number().int().min(2).max(12).default(6), custom: z.array(z.object({ a: text, b: text })).max(10).default([]) }).safeParse(raw ?? {});
    if (!r.success) throw new GameError('invalid_config', 'Rounds must be 2–12 and custom scenarios need two short options');
    return r.data;
  },
  actionSchema: wyrAction,
  init(players, config, seed) {
    const custom = config.custom.map((c, i) => ({ id: `custom-${i}`, a: c.a, b: c.b }));
    const rest = shuffle(wouldYouRatherScenarios, seed).map((s) => ({ id: s.id, a: s.a, b: s.b, ...(s.discussion ? { discussion: s.discussion } : null) }));
    const rounds = [...custom, ...rest].slice(0, config.rounds).map((r) => ({ ...r, picks: {} }));
    return { players, rounds, current: 0, done: false };
  },
  turn: () => null,
  validate(s, actor, a) {
    const r = s.rounds[s.current];
    if (!r) return 'There is no active round';
    if (a.type === 'pick') return r.picks[actor] ? 'You already chose' : null;
    return !revealed(r, s.players) ? 'Wait for both choices' : a.round !== s.current ? 'That round is already over' : null;
  },
  apply(s, actor, a) {
    const rounds = s.rounds.map((r) => ({ ...r, picks: { ...r.picks } }));
    const r = rounds[s.current]!;
    if (a.type === 'pick') return { ...s, rounds: (r.picks[actor] = a.side, rounds) };
    return s.current + 1 >= rounds.length ? { ...s, rounds, done: true } : { ...s, rounds, current: s.current + 1 };
  },
  isComplete: (s) => s.done,
  view(s, viewer) {
    const cut = s.done ? s.rounds.length : s.current + 1;
    const other = s.players.find((p) => p !== viewer)!;
    const rounds = s.rounds.slice(0, cut).map((r, i) => {
      const open = revealed(r, s.players);
      return { index: i, a: r.a, b: r.b, discussion: open ? r.discussion ?? null : null, revealed: open, yourPick: r.picks[viewer] ?? null, partnerAnswered: !!r.picks[other], partnerPick: open ? r.picks[other] ?? null : null, matched: open ? matched(r, s.players) : null };
    });
    return { current: s.current, total: s.rounds.length, done: s.done, rounds, matches: s.rounds.filter((r) => matched(r, s.players)).length };
  },
  outcome(s) {
    const matches = s.rounds.filter((r) => matched(r, s.players)).length;
    // Shared tally: choosing differently is never a worse outcome.
    return { scores: { [s.players[0]]: matches, [s.players[1]]: matches }, cooperative: true, rounds: s.rounds.length, highlights: [`You chose the same option in ${matches} of ${s.rounds.length} rounds`, 'Different choices make good conversation.'] };
  },
};
