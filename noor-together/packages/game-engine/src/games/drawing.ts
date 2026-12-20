import { z } from 'zod';
import { drawingPrompts } from '../content';
import { normalizeText, shuffle } from '../rng';
import { GameError, type GameDefinition, type Pair } from '../types';

/** Coordinates are integers 0–1000 in a square canvas, so any screen size renders the same drawing. */
export const LIMITS = { ptsPerBatch: 400, ptsPerStroke: 2000, strokesPerRound: 200, ptsPerRound: 6000, guesses: 10, palette: 12, maxHints: 3 } as const;

export interface Stroke { id: string; tool: 'pen' | 'brush' | 'eraser'; color: number; size: number; pts: number[] }
interface Round {
  prompt: string; aliases: string[]; drawer: string; guesser: string;
  strokes: Stroke[]; redo: Stroke[]; guesses: { text: string; ok: boolean }[]; hints: number;
  status: 'draw' | 'solved' | 'gaveup'; background?: 'paper' | 'cream' | 'blue' | 'rose';
}
export interface DrawingState { players: Pair; rounds: Round[]; current: number; done: boolean }
export interface DrawingConfig { rounds: number }

const coord = z.number().int().min(0).max(1000);
export const drawingAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('background'), background: z.enum(['paper','cream','blue','rose']), round: z.number().int().min(0) }),
  z.object({ type: z.literal('stroke'), round: z.number().int().min(0).optional(), id: z.string().regex(/^[\w-]{4,40}$/), tool: z.enum(['pen', 'brush', 'eraser']), color: z.number().int().min(0).max(LIMITS.palette - 1), size: z.number().int().min(1).max(5), pts: z.array(coord).min(2).max(LIMITS.ptsPerBatch).refine((p) => p.length % 2 === 0, 'Points come in x,y pairs') }),
  z.object({ type: z.literal('undo') }),
  z.object({ type: z.literal('redo') }),
  z.object({ type: z.literal('clear') }),
  z.object({ type: z.literal('hint') }),
  z.object({ type: z.literal('giveup') }),
  z.object({ type: z.literal('guess'), text: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal('accept'), guess: z.number().int().min(0) }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0) }),
]);
export type DrawingAction = z.infer<typeof drawingAction>;

const totalPts = (r: Round) => r.strokes.reduce((n, s) => n + s.pts.length, 0);
const matches = (r: Round, text: string) => [r.prompt, ...r.aliases].some((p) => normalizeText(p) === normalizeText(text));
/** Underscores for each letter, spaces kept. The first `hints` letters are revealed. */
export function mask(prompt: string, hints: number): string {
  let shown = 0;
  return [...prompt].map((ch) => {
    if (ch === ' ') return ' ';
    return shown++ < hints ? ch : '_';
  }).join('');
}
const solved = (s: DrawingState) => s.rounds.filter((r) => r.status === 'solved').length;

export const drawing: GameDefinition<DrawingState, DrawingAction, DrawingConfig> = {
  info: {
    key: 'drawing', version: 1, title: 'Drawing Challenge', tagline: 'One draws. One guesses. Swap and laugh.',
    category: 'creative', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 10, cooperative: true,
    reward: { coins: 25, xp: 12 },
  },
  parseConfig(raw) {
    const r = z.object({ rounds: z.number().int().min(2).max(8).default(4) }).safeParse(raw ?? {});
    if (!r.success) throw new GameError('invalid_config', 'Rounds must be between 2 and 8');
    return r.data;
  },
  actionSchema: drawingAction,
  init(players, config, seed) {
    const rounds = shuffle(drawingPrompts, seed).slice(0, config.rounds).map((p, i): Round => ({
      prompt: p.text, aliases: p.aliases ?? [], drawer: players[i % 2]!, guesser: players[(i + 1) % 2]!,
      strokes: [], redo: [], guesses: [], hints: 0, status: 'draw',
    }));
    return { players, rounds, current: 0, done: false };
  },
  turn: () => null,
  validate(s, actor, a) {
    const r = s.rounds[s.current];
    if (!r || s.done) return 'There is no active round';
    if (a.type === 'next') return r.status === 'draw' ? 'The round is not finished' : a.round !== s.current ? 'That round is already over' : null;
    if (r.status !== 'draw') return 'This round is finished';
    if ((a.type === 'stroke' || a.type === 'background') && a.round !== undefined && a.round !== s.current) return 'This drawing has moved on';
    if (a.type === 'guess') {
      if (actor !== r.guesser) return 'Only the guesser can guess';
      if (!r.strokes.length) return 'Wait for the first lines';
      return r.guesses.length >= LIMITS.guesses ? 'No guesses left. Ask for a hint or skip.' : null;
    }
    if (actor !== r.drawer) return 'Only the drawer can do that';
    if (a.type === 'background') return r.strokes.length ? 'Choose the canvas background before drawing' : null;
    if (a.type === 'stroke') {
      const last = r.strokes[r.strokes.length - 1];
      const cont = last?.id === a.id;
      if (!cont && r.strokes.some((x) => x.id === a.id)) return 'That stroke id was already used';
      if (!cont && r.strokes.length >= LIMITS.strokesPerRound) return 'The canvas is full. Clear it to keep drawing.';
      if (cont && (last.tool !== a.tool || last.color !== a.color || last.size !== a.size)) return 'A stroke cannot change style';
      if (cont && last.pts.length + a.pts.length > LIMITS.ptsPerStroke) return 'That stroke is too long';
      return totalPts(r) + a.pts.length > LIMITS.ptsPerRound ? 'The canvas is full. Clear it to keep drawing.' : null;
    }
    if (a.type === 'undo') return r.strokes.length ? null : 'Nothing to undo';
    if (a.type === 'redo') return r.redo.length ? null : 'Nothing to redo';
    if (a.type === 'hint') return r.hints >= Math.min(LIMITS.maxHints, r.prompt.replace(/ /g, '').length - 1) ? 'No more hints' : null;
    if (a.type === 'accept') return r.guesses[a.guess] && !r.guesses[a.guess]!.ok ? null : 'That guess cannot be accepted';
    return null;
  },
  apply(s, _actor, a) {
    const rounds = s.rounds.map((r) => ({ ...r }));
    const r = rounds[s.current]!;
    let { current, done } = s;
    switch (a.type) {
      case 'background': r.background = a.background; break;
      case 'stroke': {
        const last = r.strokes[r.strokes.length - 1];
        r.redo = [];
        r.strokes = last?.id === a.id
          ? [...r.strokes.slice(0, -1), { ...last, pts: [...last.pts, ...a.pts] }]
          : [...r.strokes, { id: a.id, tool: a.tool, color: a.color, size: a.size, pts: a.pts }];
        break;
      }
      case 'undo': r.redo = [...r.redo, r.strokes[r.strokes.length - 1]!]; r.strokes = r.strokes.slice(0, -1); break;
      case 'redo': r.strokes = [...r.strokes, r.redo[r.redo.length - 1]!]; r.redo = r.redo.slice(0, -1); break;
      case 'clear': r.strokes = []; r.redo = []; break;
      case 'hint': r.hints += 1; break;
      case 'giveup': r.status = 'gaveup'; break;
      case 'guess': { const ok = matches(r, a.text); r.guesses = [...r.guesses, { text: a.text, ok }]; if (ok) r.status = 'solved'; break; }
      case 'accept': r.guesses = r.guesses.map((g, i) => (i === a.guess ? { ...g, ok: true } : g)); r.status = 'solved'; break;
      case 'next': if (current + 1 >= rounds.length) done = true; else current += 1; break;
    }
    return { ...s, rounds, current, done };
  },
  isComplete: (s) => s.done,
  view(s, viewer) {
    const cut = s.done ? s.rounds.length : s.current + 1;
    const rounds = s.rounds.slice(0, cut).map((r, i) => {
      const isDrawer = viewer === r.drawer;
      const over = r.status !== 'draw';
      return {
        index: i, drawer: r.drawer, guesser: r.guesser, status: r.status, hints: r.hints, background: r.background ?? 'paper',
        // The word is withheld from the guesser until the round ends. Aliases never leave the server.
        prompt: isDrawer || over ? r.prompt : null,
        mask: isDrawer || over ? null : mask(r.prompt, r.hints),
        guesses: r.guesses,
        // Only the live round carries strokes; finished rounds are fetched on demand.
        strokes: i === s.current && !s.done ? r.strokes : [], canUndo: r.strokes.length > 0, canRedo: r.redo.length > 0,
      };
    });
    return { current: s.current, total: s.rounds.length, done: s.done, rounds, solved: solved(s), limits: LIMITS };
  },
  outcome(s) {
    const n = solved(s);
    return { scores: { [s.players[0]]: n, [s.players[1]]: n }, cooperative: true, rounds: s.rounds.length, highlights: [`${n} of ${s.rounds.length} drawings guessed`, 'Skipped rounds cost nothing.'] };
  },
};

/** Strokes of a finished round, for the saved-drawing gallery. Callers must check couple membership first. */
export function roundStrokes(s: DrawingState, round: number): Stroke[] | null {
  const r = s.rounds[round];
  return r && (r.status !== 'draw' || s.done) ? r.strokes : null;
}
