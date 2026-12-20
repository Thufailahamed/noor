import { describe, expect, it } from 'vitest';
import { getGame, listGames, memoryMatch, rewardFor, startSession, submit, viewOf, GameError, normalizeText, type GameSession } from '../src';

const A = 'user-a';
const B = 'user-b';
const players = [A, B] as const;

function play<S>(session: GameSession<S>, actor: string, action: unknown) {
  const res = submit(getGame(session.gameKey)!, session as GameSession<unknown>, actor, action);
  if (!res.ok) throw new Error(`${res.code}: ${res.message}`);
  return res.session as GameSession<S>;
}

describe('registry and runtime', () => {
  it('lists the implemented games with only supported modes', () => {
    expect(listGames().map((g) => g.key)).toEqual(['know-me', 'would-you-rather', 'memory-match', 'drawing', 'connect-four', 'mini-golf', 'cooking-together', 'more-likely', 'guess-answer', 'our-story', 'word-association', 'secret-message', 'bingo', 'puzzle', 'tic-tac-toe', 'date-roulette', 'dream-home', 'daily-mini', 'islamic-trivia', 'cozy-bowling', 'word-builder', 'match-together', 'garden-together', 'treasure-hunt', 'escape-room', 'cozy-cafe', 'build-together']);
    expect(() => startSession(getGame('know-me')!, { id: 's', players, mode: 'local' as never, config: {}, seed: 1 })).toThrow(GameError);
  });
  it('rejects identical players and bad config', () => {
    expect(() => startSession(getGame('know-me')!, { id: 's', players: [A, A], mode: 'async', config: {}, seed: 1 })).toThrow(/two different/);
    expect(() => startSession(getGame('know-me')!, { id: 's', players, mode: 'async', config: { rounds: 99 }, seed: 1 })).toThrow(/Rounds/);
  });
  it('same seed gives the same game, different seed a different one', () => {
    const make = (seed: number) => startSession(memoryMatch, { id: 's', players, mode: 'sync', config: {}, seed }).state.cards.join();
    expect(make(7)).toBe(make(7));
    expect(make(7)).not.toBe(make(8));
  });
  it('normalizes text', () => expect(normalizeText('  Café!  ')).toBe('cafe'));
  it('refuses strangers and malformed actions', () => {
    const s = startSession(getGame('know-me')!, { id: 's', players, mode: 'async', config: { rounds: 2 }, seed: 3 });
    const def = getGame('know-me')!;
    expect(submit(def, s, 'stranger', { type: 'answer', choice: 0 })).toMatchObject({ ok: false, code: 'not_a_player' });
    expect(submit(def, s, A, { type: 'answer', choice: 0, text: 'both' })).toMatchObject({ ok: false, code: 'invalid_action' });
    expect(submit(def, s, A, { type: 'launch' })).toMatchObject({ ok: false, code: 'invalid_action' });
    expect(() => viewOf(def, s, 'stranger')).toThrow(GameError);
  });
});

describe('know-me', () => {
  const fresh = (config: unknown = { rounds: 2 }) => startSession(getGame('know-me')!, { id: 's', players, mode: 'async', config, seed: 11 });

  it('enforces answer → guess order and hides the answer until the guess is in', () => {
    let s = fresh();
    const subject = s.state.rounds[0].subject as string;
    const guesser = subject === A ? B : A;
    expect(submit(getGame('know-me')!, s, guesser, { type: 'guess', choice: 0 })).toMatchObject({ ok: false, code: 'not_your_turn' });
    s = play(s, subject, { type: 'answer', choice: 1 });
    const guesserView = viewOf(getGame('know-me')!, s, guesser) as { rounds: { answer: unknown; answered: boolean }[] };
    expect(guesserView.rounds[0]!.answer).toBeNull();
    expect(guesserView.rounds[0]!.answered).toBe(true);
    expect(JSON.stringify(guesserView)).not.toContain('"choice":1');
    s = play(s, guesser, { type: 'guess', choice: 1 });
    const after = viewOf(getGame('know-me')!, s, guesser) as { rounds: { answer: unknown; correct: boolean }[]; scores: Record<string, number> };
    expect(after.rounds[0]!.answer).toEqual({ choice: 1 });
    expect(after.rounds[0]!.correct).toBe(true);
    expect(after.scores[guesser]).toBe(1);
  });

  it('keeps unplayed rounds out of the view', () => {
    const v = viewOf(getGame('know-me')!, fresh({ rounds: 5 }), A) as { rounds: unknown[]; total: number };
    expect(v.rounds).toHaveLength(1);
    expect(v.total).toBe(5);
  });

  it('alternates roles, completes, and ignores duplicate next', () => {
    let s = fresh();
    const subjects: string[] = [];
    for (let r = 0; r < 2; r++) {
      const round = s.state.rounds[r];
      subjects.push(round.subject);
      s = play(s, round.subject, { type: 'answer', choice: 0 });
      s = play(s, round.guesser, { type: 'guess', choice: 2 });
      s = play(s, A, { type: 'next', round: r });
      if (r === 0) expect(submit(getGame('know-me')!, s, B, { type: 'next', round: 0 })).toMatchObject({ ok: false, code: 'illegal_action' });
    }
    expect(subjects[0]).not.toBe(subjects[1]);
    const res = submit(getGame('know-me')!, s, A, { type: 'next', round: 1 });
    expect(res).toMatchObject({ ok: false, code: 'game_over' });
    expect(getGame('know-me')!.isComplete(s.state)).toBe(true);
    expect(getGame('know-me')!.outcome(s.state)).toMatchObject({ cooperative: false, rounds: 2, scores: { [A]: 0, [B]: 0 } });
  });

  it('matches custom text after normalization and asks the subject to confirm near-misses', () => {
    let s = fresh();
    const r = s.state.rounds[0];
    s = play(s, r.subject, { type: 'answer', text: 'Café au lait' });
    s = play(s, r.guesser, { type: 'guess', text: 'cafe au lait!' });
    expect((viewOf(getGame('know-me')!, s, r.guesser) as { rounds: { correct: boolean }[] }).rounds[0]!.correct).toBe(true);

    let t = fresh();
    const q = t.state.rounds[0];
    t = play(t, q.subject, { type: 'answer', text: 'a quiet beach' });
    t = play(t, q.guesser, { type: 'guess', text: 'the seaside' });
    expect(submit(getGame('know-me')!, t, q.guesser, { type: 'confirm', match: true })).toMatchObject({ ok: false, code: 'not_your_turn' });
    t = play(t, q.subject, { type: 'confirm', match: true });
    expect((viewOf(getGame('know-me')!, t, q.subject) as { scores: Record<string, number> }).scores[q.guesser]).toBe(1);
  });

  it('can disable custom answers', () => {
    const s = fresh({ rounds: 2, allowCustom: false });
    expect(submit(getGame('know-me')!, s, s.state.rounds[0].subject, { type: 'answer', text: 'x' })).toMatchObject({ ok: false, code: 'illegal_action' });
  });
});

describe('would-you-rather', () => {
  const def = getGame('would-you-rather')!;
  const fresh = () => startSession(def, { id: 's', players, mode: 'sync', config: { rounds: 2, custom: [{ a: 'Tea', b: 'Coffee' }] }, seed: 5 });

  it('reveals only after both choose, in any order', () => {
    let s = fresh();
    s = play(s, B, { type: 'pick', side: 'b' });
    const view = viewOf(def, s, A) as { rounds: { partnerAnswered: boolean; partnerPick: unknown; revealed: boolean }[] };
    expect(view.rounds[0]).toMatchObject({ partnerAnswered: true, partnerPick: null, revealed: false });
    expect(submit(def, s, B, { type: 'pick', side: 'a' })).toMatchObject({ ok: false, code: 'illegal_action' });
    expect(submit(def, s, B, { type: 'next', round: 0 })).toMatchObject({ ok: false });
    s = play(s, A, { type: 'pick', side: 'a' });
    const open = viewOf(def, s, A) as { rounds: { partnerPick: string; matched: boolean }[] };
    expect(open.rounds[0]).toMatchObject({ partnerPick: 'b', matched: false });
  });

  it('puts custom scenarios first, counts matches as a shared tally and completes', () => {
    let s = fresh();
    expect(s.state.rounds[0]).toMatchObject({ a: 'Tea', b: 'Coffee' });
    for (let r = 0; r < 2; r++) {
      s = play(s, A, { type: 'pick', side: 'a' });
      s = play(s, B, { type: 'pick', side: r === 0 ? 'a' : 'b' });
      s = play(s, B, { type: 'next', round: r });
    }
    expect(def.isComplete(s.state)).toBe(true);
    expect(def.outcome(s.state)).toMatchObject({ scores: { [A]: 1, [B]: 1 }, cooperative: true });
  });

  it('rejects unsafe custom scenarios', () => {
    expect(() => startSession(def, { id: 's', players, mode: 'sync', config: { custom: [{ a: '', b: 'x' }] }, seed: 1 })).toThrow(GameError);
    expect(() => startSession(def, { id: 's', players, mode: 'sync', config: { custom: [{ a: 'x'.repeat(141), b: 'x' }] }, seed: 1 })).toThrow(GameError);
  });
});

describe('memory-match', () => {
  const find = (cards: string[]) => {
    const pairs: [number, number][] = [];
    const seen = new Map<string, number>();
    cards.forEach((c, i) => (seen.has(c) ? pairs.push([seen.get(c)!, i]) : seen.set(c, i)));
    return pairs;
  };

  it('never exposes unflipped cards', () => {
    const s = startSession(memoryMatch, { id: 's', players, mode: 'sync', config: {}, seed: 1 });
    const v = viewOf(memoryMatch, s, A) as { board: (string | null)[] };
    expect(v.board.every((c) => c === null)).toBe(true);
    expect(JSON.stringify(v)).not.toContain(s.state.cards[0]!);
  });

  it('in turns: a miss passes the turn, a match keeps it, and the board completes', () => {
    let s = startSession(memoryMatch, { id: 's', players, mode: 'sync', config: { size: '4x4' }, seed: 2 });
    const pairs = find(s.state.cards);
    expect(pairs).toHaveLength(8);
    const missA = pairs[0]![0], missB = pairs[1]![0];
    s = play(s, A, { type: 'flip', index: missA });
    s = play(s, A, { type: 'flip', index: missB });
    expect(s.state.mismatch).toBe(true);
    expect(submit(memoryMatch, s, A, { type: 'flip', index: 0 })).toMatchObject({ ok: false, code: 'not_your_turn' });
    const shown = viewOf(memoryMatch, s, B) as { board: (string | null)[] };
    expect(shown.board.filter(Boolean)).toHaveLength(2);
    s = play(s, B, { type: 'flip', index: pairs[0]![0] });
    expect(s.state.up).toEqual([pairs[0]![0]]);
    s = play(s, B, { type: 'flip', index: pairs[0]![1] });
    expect(s.state.found[B]).toBe(1);
    expect(memoryMatch.turn(s.state)).toBe(B);
    for (const [x, y] of pairs.slice(1)) {
      s = play(s, B, { type: 'flip', index: x });
      s = play(s, B, { type: 'flip', index: y });
    }
    expect(memoryMatch.isComplete(s.state)).toBe(true);
    expect(memoryMatch.outcome(s.state)).toMatchObject({ cooperative: false, scores: { [B]: 8, [A]: 0 } });
    expect(submit(memoryMatch, s, A, { type: 'flip', index: 0 })).toMatchObject({ ok: false, code: 'game_over' });
  });

  it('coop lets either player flip and builds a 4x6 board', () => {
    let s = startSession(memoryMatch, { id: 's', players, mode: 'sync', config: { size: '4x6', variant: 'coop' }, seed: 9 });
    expect(s.state.cards).toHaveLength(24);
    const [x, y] = find(s.state.cards)[0]!;
    s = play(s, A, { type: 'flip', index: x });
    s = play(s, B, { type: 'flip', index: y });
    expect(s.state.found).toEqual({ [A]: 0, [B]: 1 });
    expect(submit(memoryMatch, s, A, { type: 'flip', index: x })).toMatchObject({ ok: false, code: 'illegal_action' });
    expect(submit(memoryMatch, s, A, { type: 'flip', index: 24 })).toMatchObject({ ok: false });
  });
});

describe('rewards', () => {
  const info = getGame('know-me')!.info;
  const outcome = { scores: {}, cooperative: false, rounds: 1, highlights: [] };
  it('grants the configured amount regardless of score, and stops at the daily limit', () => {
    expect(rewardFor(info, outcome, 0)).toEqual({ coins: 20, xp: 10, reason: 'completed' });
    expect(rewardFor(info, outcome, 0, { coins: 12 })).toMatchObject({ coins: 12 });
    expect(rewardFor(info, outcome, 5)).toEqual({ coins: 0, xp: 0, reason: 'daily_limit' });
  });
});

describe('drawing', () => {
  const def = getGame('drawing')!;
  const fresh = (rounds = 2) => startSession(def, { id: 's', players, mode: 'sync', config: { rounds }, seed: 4 });
  const stroke = (id: string, pts = [10, 10, 20, 20]) => ({ type: 'stroke', id, tool: 'pen', color: 1, size: 2, pts });
  type V = { rounds: { prompt: string | null; mask: string | null; strokes: unknown[]; guesses: { ok: boolean }[]; status: string }[]; solved: number };

  it('hides the word from the guesser and shows a hint mask', () => {
    let s = fresh();
    const r = s.state.rounds[0];
    const word = r.prompt as string;
    const gv = viewOf(def, s, r.guesser) as V;
    expect(gv.rounds[0]!.prompt).toBeNull();
    expect(gv.rounds[0]!.mask).toBe(word.replace(/[^ ]/g, '_'));
    expect(JSON.stringify(gv)).not.toContain(word);
    expect((viewOf(def, s, r.drawer) as V).rounds[0]!.prompt).toBe(word);
    s = play(s, r.drawer, { type: 'hint' });
    expect((viewOf(def, s, r.guesser) as V).rounds[0]!.mask!.startsWith(word[0]!)).toBe(true);
  });

  it('enforces roles, needs a drawing before guessing, and limits input', () => {
    let s = fresh();
    const r = s.state.rounds[0];
    expect(submit(def, s, r.guesser, stroke('s-001'))).toMatchObject({ ok: false, code: 'illegal_action' });
    expect(submit(def, s, r.guesser, { type: 'guess', text: 'x' })).toMatchObject({ ok: false, code: 'illegal_action' });
    expect(submit(def, s, r.drawer, { type: 'guess', text: 'x' })).toMatchObject({ ok: false });
    expect(submit(def, s, r.drawer, stroke('s-001', [1, 2, 3]))).toMatchObject({ ok: false, code: 'invalid_action' });
    expect(submit(def, s, r.drawer, stroke('s-001', [1, 2000]))).toMatchObject({ ok: false, code: 'invalid_action' });
    expect(submit(def, s, r.drawer, stroke('s-001', Array(402).fill(5)))).toMatchObject({ ok: false, code: 'invalid_action' });
    s = play(s, r.drawer, stroke('s-001'));
    expect(submit(def, s, r.drawer, { ...stroke('s-001'), color: 3 })).toMatchObject({ ok: false, code: 'illegal_action' });
    s = play(s, r.drawer, stroke('s-001', [30, 30]));
    expect(s.state.rounds[0].strokes).toHaveLength(1);
    expect(s.state.rounds[0].strokes[0].pts).toEqual([10, 10, 20, 20, 30, 30]);
    s = play(s, r.drawer, stroke('s-002'));
    expect(submit(def, s, r.drawer, stroke('s-001'))).toMatchObject({ ok: false });
  });

  it('caps points per round and lets clear free space', () => {
    let s = fresh();
    const r = s.state.rounds[0];
    for (let i = 0; i < 15; i++) s = play(s, r.drawer, stroke(`big-${i}`, Array(400).fill(7)));
    expect(submit(def, s, r.drawer, stroke('big-x', Array(400).fill(7)))).toMatchObject({ ok: false, code: 'illegal_action' });
    s = play(s, r.drawer, { type: 'clear' });
    play(s, r.drawer, stroke('big-x', Array(400).fill(7)));
  });

  it('undo and redo, and a new stroke drops the redo stack', () => {
    let s = fresh();
    const r = s.state.rounds[0];
    s = play(s, r.drawer, stroke('a-0001'));
    s = play(s, r.drawer, stroke('b-0001'));
    s = play(s, r.drawer, { type: 'undo' });
    expect((viewOf(def, s, r.drawer) as V).rounds[0]!.strokes).toHaveLength(1);
    s = play(s, r.drawer, { type: 'redo' });
    expect((viewOf(def, s, r.guesser) as V).rounds[0]!.strokes).toHaveLength(2);
    s = play(s, r.drawer, { type: 'undo' });
    s = play(s, r.drawer, stroke('c-0001'));
    expect(submit(def, s, r.drawer, { type: 'redo' })).toMatchObject({ ok: false, code: 'illegal_action' });
  });

  it('accepts normalized and aliased guesses, supports manual accept, and giving up is free', () => {
    let s = fresh();
    let r = s.state.rounds[0];
    s = play(s, r.drawer, stroke('a-0001'));
    s = play(s, r.guesser, { type: 'guess', text: 'definitely wrong zzz' });
    expect((viewOf(def, s, r.drawer) as V).rounds[0]!.status).toBe('draw');
    s = play(s, r.drawer, { type: 'accept', guess: 0 });
    expect((viewOf(def, s, r.guesser) as V).rounds[0]).toMatchObject({ status: 'solved', prompt: r.prompt });
    s = play(s, A, { type: 'next', round: 0 });
    r = s.state.rounds[1];
    expect(r.drawer).not.toBe(s.state.rounds[0].drawer);
    s = play(s, r.drawer, stroke('z-0001'));
    s = play(s, r.drawer, { type: 'giveup' });
    s = play(s, B, { type: 'next', round: 1 });
    expect(def.isComplete(s.state)).toBe(true);
    expect(def.outcome(s.state)).toMatchObject({ cooperative: true, scores: { [A]: 1, [B]: 1 } });
  });

  it('matches case, accents and aliases', () => {
    let s = startSession(def, { id: 's', players, mode: 'async', config: { rounds: 2 }, seed: 1 });
    const r = s.state.rounds[0];
    s = play(s, r.drawer, stroke('a-0001'));
    s = play(s, r.guesser, { type: 'guess', text: `  ${String(r.prompt).toUpperCase()}! ` });
    expect(s.state.rounds[0].status).toBe('solved');
  });
});

describe('illustrated memory collections',()=>{
  it('generates 12 distinct playable collections with 12 pairs and hides unrevealed cards',()=>{
    const seen=new Set<string>();
    for(let collection=0;collection<12;collection++){
      const s=startSession(memoryMatch,{id:'s',players,mode:'sync',config:{size:'4x6',collection},seed:99});
      expect(s.state.cards).toHaveLength(24);
      expect(new Set(s.state.cards).size).toBe(12);
      const view=viewOf(memoryMatch,s,A) as {board:(string|null)[];collection:string};
      expect(view.board.every(c=>c===null)).toBe(true);
      seen.add(view.collection);
    }
    expect(seen.size).toBe(12);
  });
});

it('ends a move-limited memory challenge without claiming unsolved pairs were found', () => {
  const session = startSession(memoryMatch, { id:'challenge', players, mode:'sync', config:{challenge:true}, seed:4 });
  const limit = session.state.moveLimit!;
  const unfinished = { ...session.state, moves: limit };
  expect(memoryMatch.isComplete(unfinished)).toBe(true);
  expect(memoryMatch.outcome(unfinished).highlights[0]).toContain('0 of 8 pairs found');
  expect(memoryMatch.isComplete({...unfinished, moves:limit-1})).toBe(false);
});
