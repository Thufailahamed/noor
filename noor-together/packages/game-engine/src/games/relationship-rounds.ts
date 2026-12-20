import { z } from 'zod';
import { normalizeText, shuffle } from '../rng';
import { GameError, type GameDefinition, type GameInfo, type Pair } from '../types';

const roundConfig = z.object({ rounds: z.number().int().min(2).max(8).default(4) });
type Config = z.infer<typeof roundConfig>;
function parseConfig(raw: unknown): Config {
  const result = roundConfig.safeParse(raw ?? {});
  if (!result.success) throw new GameError('invalid_config', 'Choose between two and eight rounds');
  return result.data;
}
const info = (key: string, title: string, tagline: string): GameInfo => ({
  key, version: 1, title, tagline, category: 'conversation', modes: ['sync', 'async'],
  minPlayers: 2, maxPlayers: 2, estimatedMinutes: 5, cooperative: true, reward: { coins: 12, xp: 6 },
});

const likelyPrompts = [
  'Plan a surprise picnic', 'Remember a tiny detail from a conversation', 'Bring home a little gift',
  'Make up a silly nickname', 'Find a new cafe to try', 'Start a spontaneous dance',
  'Take the scenic route', 'Make a wonderful breakfast', 'Take the perfect sunset photo',
  'Suggest a game night', 'Pack snacks for a trip', 'Laugh at their own joke',
  'Create a beautiful playlist', 'Discover a secret reading nook', 'Water all the houseplants',
  'Organize a cozy movie evening',
];
const likelyAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('choose'), person: z.union([z.literal(0), z.literal(1), z.literal(2)]), round: z.number().int().min(0) }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0) }),
]);
interface LikelyState {
  players: Pair; prompts: string[]; index: number; picks: Record<string, number>[];
}
export const moreLikely: GameDefinition<LikelyState, z.infer<typeof likelyAction>, Config> = {
  info: info('more-likely', 'Who Is More Likely?', 'Choose who would do something sweet or silly, then reveal both votes.'),
  parseConfig, actionSchema: likelyAction,
  init: (players, config, seed) => ({ players, prompts: shuffle(likelyPrompts, seed).slice(0, config.rounds), index: 0, picks: Array.from({ length: config.rounds }, () => ({})) }),
  turn: () => null,
  validate(s, actor, action) {
    const picks = s.picks[s.index]!;
    if (action.round !== s.index) return 'That round is already over';
    if (action.type === 'choose') return picks[actor] !== undefined ? 'Your vote is already sealed' : null;
    return action.round !== s.index || !s.players.every(p => picks[p] !== undefined) ? 'Wait for both votes' : null;
  },
  apply(s, actor, action) {
    if (action.type === 'next') return { ...s, index: s.index + 1 };
    return { ...s, picks: s.picks.map((p, i) => i === s.index ? { ...p, [actor]: action.person } : p) };
  },
  isComplete: s => s.index === s.prompts.length,
  view(s, viewer) {
    const picks = s.picks[s.index] ?? {};
    const partner = s.players.find(p => p !== viewer)!;
    const revealed = s.players.every(p => picks[p] !== undefined);
    const label = (person: number | undefined) => person === undefined ? null : person === 2 ? 'Both of you' : s.players[person] === viewer ? 'You' : 'Your partner';
    return { prompt: s.prompts[s.index], index: s.index, total: s.prompts.length, yourPick: label(picks[viewer]), partnerPick: revealed ? label(picks[partner]) : null, revealed, youIndex: s.players.indexOf(viewer) };
  },
  outcome(s) {
    return { scores: Object.fromEntries(s.players.map(p => [p, s.prompts.length])), cooperative: true, rounds: s.prompts.length, highlights: ['You shared a little laughter', `${s.prompts.length} playful conversations completed.`] };
  },
};

const storyPrompts = [
  'On a quiet morning, the two of us discovered a mysterious little garden…',
  'We decided to take a train somewhere new, carrying only a picnic basket…',
  'A handwritten note arrived with a map of our favorite city…',
  'One rainy evening, the power went out and we lit a lantern…',
  'At the edge of the sea, a tiny cafe had a table reserved just for us…',
  'We opened a little bookshop with a very unusual first customer…',
];
const writeAction = z.object({ type: z.literal('write'), text: z.string().trim().min(3).max(240), round: z.number().int().min(0) });
interface StoryState { players: Pair; prompt: string; limit: number; entries: { author: string; text: string }[] }
export const ourStory: GameDefinition<StoryState, z.infer<typeof writeAction>, Config> = {
  info: info('our-story', 'Our Story', 'Write a little adventure together, one line at a time.'),
  parseConfig, actionSchema: writeAction,
  init: (players, config, seed) => ({ players, prompt: shuffle(storyPrompts, seed)[0]!, entries: [], limit: config.rounds * 2 }),
  turn: s => s.players[s.entries.length % 2]!,
  validate: (s, _, a) => a.round === s.entries.length ? null : 'The story has moved on',
  apply: (s, actor, a) => ({ ...s, entries: [...s.entries, { author: actor, text: a.text }] }),
  isComplete: s => s.entries.length >= s.limit,
  view: (s, viewer) => ({ prompt: s.prompt, total: s.limit, entries: s.entries.map(e => ({ text: e.text, mine: e.author === viewer })), yourTurn: s.players[s.entries.length % 2] === viewer }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.entries.filter(e => e.author === p).length])), cooperative: true, rounds: s.entries.length, highlights: [s.prompt, ...s.entries.map(e => e.text)] }),
};

const wordPrompts = ['Sunshine', 'Garden', 'Journey', 'Home', 'Ocean', 'Rain', 'Music', 'Tea', 'Moonlight', 'Books'];
const wordAction = z.object({ type: z.literal('word'), word: z.string().trim().min(1).max(32).regex(/^\p{L}+(?:[-' ]\p{L}+)*$/u), round: z.number().int().min(0) });
interface WordState { players: Pair; words: string[]; limit: number }
export const wordAssociation: GameDefinition<WordState, z.infer<typeof wordAction>, Config> = {
  info: info('word-association', 'Word Association', 'Build a little chain of ideas, with each word inspiring the next.'),
  parseConfig, actionSchema: wordAction,
  init: (players, config, seed) => ({ players, words: [shuffle(wordPrompts, seed)[0]!], limit: config.rounds * 2 }),
  turn: s => s.players[(s.words.length - 1) % 2]!,
  validate(s, _, a) {
    if (a.round !== s.words.length - 1) return 'The chain has moved on';
    return s.words.some(w => normalizeText(w) === normalizeText(a.word)) ? 'Choose a fresh word' : null;
  },
  apply: (s, _, a) => ({ ...s, words: [...s.words, a.word] }),
  isComplete: s => s.words.length > s.limit,
  view: (s, viewer) => ({ words: s.words, total: s.limit, yourTurn: s.players[(s.words.length - 1) % 2] === viewer }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, (s.words.length - 1) / 2])), cooperative: true, rounds: s.words.length - 1, highlights: [s.words.join(' → ')] }),
};

const answerPrompts = [
  'A cozy thing I would pack for a weekend away', 'A snack that always makes me smile', 'A place I would love to visit',
  'My perfect rainy-day activity', 'A color I would choose for our kitchen', 'Something that reminds me of childhood',
  'A hobby I would enjoy learning', 'A little gift that would brighten my day', 'A fruit I could eat every day',
  'Something I like about mornings', 'The kind of weather I enjoy', 'One thing I always take on a journey',
];
const answerAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('seal'), answer: z.string().trim().min(1).max(100), clue: z.string().trim().min(2).max(100), round: z.number().int().min(0) }),
  z.object({ type: z.literal('guess'), text: z.string().trim().min(1).max(100), round: z.number().int().min(0) }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0) }),
]);
interface AnswerRound { prompt: string; secret?: string; clue?: string; guess?: string }
interface AnswerState { players: Pair; rounds: AnswerRound[]; index: number }
export const guessAnswer: GameDefinition<AnswerState, z.infer<typeof answerAction>, Config> = {
  info: info('guess-answer', 'Guess My Answer', 'Leave a little clue, then see if your partner can find your answer.'),
  parseConfig, actionSchema: answerAction,
  init: (players, config, seed) => ({ players, rounds: shuffle(answerPrompts, seed).slice(0, config.rounds).map(prompt => ({ prompt })), index: 0 }),
  turn(s) {
    const r = s.rounds[s.index];
    if (!r || r.guess !== undefined) return null;
    return s.players[(s.index + (r.secret === undefined ? 0 : 1)) % 2]!;
  },
  validate(s, _, a) {
    const r = s.rounds[s.index]!;
    if (a.round !== s.index) return 'That round is already over';
    if (a.type === 'seal') {
      if (r.secret !== undefined) return 'An answer is already sealed';
      return normalizeText(a.answer) === normalizeText(a.clue) ? 'Give a clue without revealing your answer' : null;
    }
    if (a.type === 'guess') return r.secret === undefined || r.guess !== undefined ? 'This round cannot accept a guess' : null;
    return r.guess === undefined || a.round !== s.index ? 'Reveal this round first' : null;
  },
  apply(s, _, a) {
    if (a.type === 'next') return { ...s, index: s.index + 1 };
    return { ...s, rounds: s.rounds.map((r, i) => i !== s.index ? r : a.type === 'seal' ? { ...r, secret: a.answer, clue: a.clue } : { ...r, guess: a.text }) };
  },
  isComplete: s => s.index >= s.rounds.length,
  view(s, viewer) {
    const r = s.rounds[s.index];
    if (!r) return null;
    const subject = s.players[s.index % 2] === viewer;
    return { prompt: r.prompt, index: s.index, total: s.rounds.length, subject, clue: r.clue ?? null, secret: subject || r.guess !== undefined ? r.secret ?? null : null, guess: r.guess ?? null, sealed: r.secret !== undefined, revealed: r.guess !== undefined };
  },
  outcome(s) {
    const matches = s.rounds.filter(r => normalizeText(r.secret ?? '') === normalizeText(r.guess ?? '')).length;
    return { scores: Object.fromEntries(s.players.map(p => [p, matches])), cooperative: true, rounds: s.rounds.length, highlights: [`You found ${matches} answers exactly.`, 'Every clue is a chance to learn more about each other.'] };
  },
};
