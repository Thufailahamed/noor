import { z } from 'zod';
import { knowMeQuestions } from '../content';
import { normalizeText, shuffle } from '../rng';
import { GameError, type GameDefinition, type GameOutcome, type Pair } from '../types';

type Answer = { choice: number } | { text: string };
interface Round {
  id: string; prompt: string; choices: string[]; discussion?: string;
  subject: string; guesser: string;
  answer?: Answer; guess?: Answer; confirmed?: boolean; ackedAt?: true;
}
export interface KnowMeState { players: Pair; rounds: Round[]; current: number; allowCustom: boolean; done: boolean }
export interface KnowMeConfig { rounds: number; allowCustom: boolean; categories: string[] }

const body = { choice: z.number().int().min(0).max(7).optional(), text: z.string().trim().min(1).max(120).optional() };
const oneOf = (v: { choice?: number | undefined; text?: string | undefined }) => (v.choice === undefined) !== (v.text === undefined);
export const knowMeAction = z.union([
  z.object({ type: z.literal('answer'), ...body }).refine(oneOf, 'Send either a choice or text'),
  z.object({ type: z.literal('guess'), ...body }).refine(oneOf, 'Send either a choice or text'),
  z.object({ type: z.literal('confirm'), match: z.boolean() }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0) }),
]);
export type KnowMeAction = z.infer<typeof knowMeAction>;

const toAnswer = (a: { choice?: number | undefined; text?: string | undefined }): Answer => (a.choice !== undefined ? { choice: a.choice } : { text: a.text! });

export type Phase = 'answer' | 'guess' | 'confirm' | 'reveal';
const autoMatch = (a: Answer, g: Answer) => ('choice' in a && 'choice' in g ? a.choice === g.choice : 'text' in a && 'text' in g ? normalizeText(a.text) === normalizeText(g.text) : false);
export function phaseOf(r: Round): Phase {
  if (!r.answer) return 'answer';
  if (!r.guess) return 'guess';
  if (!autoMatch(r.answer, r.guess) && (('text' in r.answer) || ('text' in r.guess)) && r.confirmed === undefined) return 'confirm';
  return 'reveal';
}
export const isCorrect = (r: Round) => !!r.answer && !!r.guess && (r.confirmed ?? autoMatch(r.answer, r.guess));

export const knowMe: GameDefinition<KnowMeState, KnowMeAction, KnowMeConfig> = {
  info: {
    key: 'know-me', version: 1, title: 'How Well Do You Know Me?', tagline: 'One answers privately. One predicts. Then you reveal.',
    category: 'conversation', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 8, cooperative: false,
    reward: { coins: 20, xp: 10 },
  },
  parseConfig(raw) {
    const r = z.object({ rounds: z.number().int().min(2).max(12).default(6), allowCustom: z.boolean().default(true), categories: z.array(z.enum(['lifestyle', 'food', 'travel', 'fun'])).max(4).default([]) }).safeParse(raw ?? {});
    if (!r.success) throw new GameError('invalid_config', 'Rounds must be between 2 and 12');
    return r.data;
  },
  actionSchema: knowMeAction,
  init(players, config, seed) {
    const pool = knowMeQuestions.filter((q) => !config.categories.length || config.categories.includes(q.category));
    const picked = shuffle(pool, seed).slice(0, Math.min(config.rounds, pool.length));
    const rounds: Round[] = picked.map((q, i) => ({ id: q.id, prompt: q.prompt, choices: q.choices, ...(q.discussion ? { discussion: q.discussion } : null), subject: players[i % 2]!, guesser: players[(i + 1) % 2]! }));
    return { players, rounds, current: 0, allowCustom: config.allowCustom, done: false };
  },
  turn(s) {
    const r = s.rounds[s.current];
    if (!r || s.done) return null;
    const p = phaseOf(r);
    return p === 'answer' ? r.subject : p === 'guess' ? r.guesser : p === 'confirm' ? r.subject : null;
  },
  validate(s, actor, a) {
    const r = s.rounds[s.current];
    if (!r) return 'There is no active round';
    const p = phaseOf(r);
    if (a.type === 'next') return p !== 'reveal' ? 'The round is not finished' : a.round !== s.current ? 'That round is already over' : null;
    if (a.type === 'confirm') return p === 'confirm' ? null : 'Nothing to confirm yet';
    if (a.type !== p) return `This round is waiting for a ${p}`;
    if (a.choice !== undefined && a.choice >= r.choices.length) return 'That choice does not exist';
    if (a.text !== undefined && !s.allowCustom) return 'Custom answers are turned off';
    return actor === (a.type === 'answer' ? r.subject : r.guesser) ? null : 'It is not your turn';
  },
  apply(s, _actor, a) {
    const rounds = s.rounds.map((r) => ({ ...r }));
    const r = rounds[s.current]!;
    let current = s.current;
    let done = s.done;
    if (a.type === 'answer') r.answer = toAnswer(a);
    else if (a.type === 'guess') r.guess = toAnswer(a);
    else if (a.type === 'confirm') r.confirmed = a.match;
    else { r.ackedAt = true; if (current + 1 >= rounds.length) done = true; else current += 1; }
    return { ...s, rounds, current, done };
  },
  isComplete: (s) => s.done,
  view(s, viewer) {
    const cut = s.done ? s.rounds.length : s.current + 1;
    const rounds = s.rounds.slice(0, cut).map((r, i) => {
      const p = phaseOf(r);
      const revealed = p === 'confirm' || p === 'reveal';
      const isSubject = viewer === r.subject;
      return {
        index: i, prompt: r.prompt, choices: r.choices, subject: r.subject, guesser: r.guesser, phase: p, discussion: p === 'reveal' ? r.discussion ?? null : null,
        // The subject sees their own answer; the guesser only after the guess is in. The guess is hidden from the subject until then too.
        answer: r.answer && (isSubject || revealed) ? r.answer : null,
        answered: !!r.answer,
        guess: r.guess && (revealed || viewer === r.guesser) ? r.guess : null,
        correct: p === 'reveal' ? isCorrect(r) : null,
      };
    });
    return { current: s.current, total: s.rounds.length, done: s.done, allowCustom: s.allowCustom, rounds, scores: scoresOf(s) };
  },
  outcome(s): GameOutcome {
    const scores = scoresOf(s);
    const total = s.rounds.length;
    return { scores, cooperative: false, rounds: total, highlights: [`${s.rounds.filter(isCorrect).length} of ${total} guesses matched`, 'Scores describe this game only.'] };
  },
};

function scoresOf(s: KnowMeState): Record<string, number> {
  const scores: Record<string, number> = { [s.players[0]]: 0, [s.players[1]]: 0 };
  for (const r of s.rounds) if (isCorrect(r)) scores[r.guesser]! += 1;
  return scores;
}
