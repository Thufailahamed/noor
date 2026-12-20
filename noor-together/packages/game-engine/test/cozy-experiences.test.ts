import { describe, expect, it } from 'vitest';
import { dailyMini, dateRoulette, dreamHome, islamicTrivia, startSession, submit, viewOf, type GameDefinition, type GameSession } from '../src';
const players = ['a', 'b'] as const;
const fresh = <S, A, C>(game: GameDefinition<S, A, C>, config: unknown = {}) => startSession(game, { id: 's', players, mode: 'sync', config, seed: 42 });
function move<S, A, C>(game: GameDefinition<S, A, C>, session: GameSession<S>, actor: string, action: A) {
  const result = submit(game, session, actor, action);
  if (!result.ok) throw new Error(result.message);
  return result.session;
}
describe('cozy experiences and sourced trivia', () => {
  it('spins deterministically, respects a decline and requires both date votes', () => {
    let session = fresh(dateRoulette);
    session = move(dateRoulette, session, 'a', { type: 'spin', index: -1 });
    session = move(dateRoulette, session, 'b', { type: 'vote', index: 0, accept: false });
    expect(dateRoulette.isComplete(session.state)).toBe(false);
    session = move(dateRoulette, session, 'a', { type: 'spin', index: 0 });
    session = move(dateRoulette, session, 'a', { type: 'vote', index: 1, accept: true });
    session = move(dateRoulette, session, 'b', { type: 'vote', index: 1, accept: true });
    expect(dateRoulette.isComplete(session.state)).toBe(true);
  });
  it('checks room boundaries, collision, furniture budget and required pieces', () => {
    let session = fresh(dreamHome);
    expect(submit(dreamHome, session, 'a', { type: 'finish' }).ok).toBe(false);
    expect(submit(dreamHome, session, 'a', { type: 'place', item: 'sofa', x: 4, y: 0, rotated: false }).ok).toBe(false);
    session = move(dreamHome, session, 'a', { type: 'place', item: 'sofa', x: 0, y: 0, rotated: false });
    expect(submit(dreamHome, session, 'b', { type: 'place', item: 'lamp', x: 1, y: 0, rotated: false }).ok).toBe(false);
    session = move(dreamHome, session, 'b', { type: 'place', item: 'lamp', x: 2, y: 0, rotated: false });
    session = move(dreamHome, session, 'a', { type: 'place', item: 'shelf', x: 0, y: 1, rotated: true });
    session = move(dreamHome, session, 'b', { type: 'finish' });
    expect(dreamHome.isComplete(session.state)).toBe(true);
  });
  it('generates three valid odd-one-out boards and advances only after a correct choice', () => {
    let session = fresh(dailyMini);
    for (let round = 0; round < 3; round++) {
      const r = session.state.rounds[round]!;
      const actor = players[round % 2]!;
      expect(r.tiles.filter(t => t === r.tiles[r.target])).toHaveLength(1);
      session = move(dailyMini, session, actor, { type: 'pick', index: (r.target + 1) % 9, round });
      expect(session.state.index).toBe(round);
      session = move(dailyMini, session, actor, { type: 'pick', index: r.target, round });
    }
    expect(dailyMini.isComplete(session.state)).toBe(true);
    expect(session.state.errors).toBe(3);
  });
  it('reveals the sourced trivia answer only after both people answer', () => {
    let session = fresh(islamicTrivia, { rounds: 8 });
    for (let round = 0; round < 8; round++) {
      const r = session.state.rounds[round]!;
      expect(r.answers).toHaveLength(4);
      session = move(islamicTrivia, session, 'a', { type: 'answer', choice: r.answers.indexOf(r.correct), round });
      expect(viewOf(islamicTrivia, session, 'b')).toMatchObject({ correct: null, url: null, partner: null });
      session = move(islamicTrivia, session, 'b', { type: 'answer', choice: 0, round });
      expect(viewOf(islamicTrivia, session, 'b')).toMatchObject({ correct: r.correct, url: r.url });
      session = move(islamicTrivia, session, 'a', { type: 'next', round });
    }
    expect(islamicTrivia.isComplete(session.state)).toBe(true);
    expect(islamicTrivia.outcome(session.state).scores).toEqual({ a: 8, b: 8 });
  });
});
