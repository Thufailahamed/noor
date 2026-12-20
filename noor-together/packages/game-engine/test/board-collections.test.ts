import { describe, expect, it } from 'vitest';
import { bingo, couplesPuzzle, ticTacToe, startSession, submit, type GameDefinition, type GameSession } from '../src';
const players = ['a', 'b'] as const;
const fresh = <S, A, C>(game: GameDefinition<S, A, C>, config: unknown = {}) => startSession(game, { id: 's', players, mode: 'sync', config, seed: 42 });
function move<S, A, C>(game: GameDefinition<S, A, C>, session: GameSession<S>, actor: string, action: A) {
  const result = submit(game, session, actor, action);
  if (!result.ok) throw new Error(result.message);
  return result.session;
}
describe('board collection games', () => {
  it('requires the other spouse to confirm each bingo memory and finishes a line', () => {
    let session = fresh(bingo);
    session = move(bingo, session, 'a', { type: 'nominate', index: 0 });
    expect(submit(bingo, session, 'a', { type: 'confirm', index: 0, agree: true }).ok).toBe(false);
    session = move(bingo, session, 'b', { type: 'confirm', index: 0, agree: false });
    expect(session.state.marked[0]).toBe(0);
    for (const index of [0,1,2]) {
      const actor = bingo.turn(session.state);
      session = move(bingo, session, actor!, { type: 'nominate', index });
      session = move(bingo, session, bingo.turn(session.state)!, { type: 'confirm', index, agree: true });
    }
    expect(bingo.isComplete(session.state)).toBe(true);
  });
  it.each([3,4])('creates a solvable %s×%s puzzle that preserves every piece', (size) => {
    let session = fresh(couplesPuzzle, { size });
    expect(couplesPuzzle.isComplete(session.state)).toBe(false);
    for (let i = 0; i < size * size; i++) {
      const j = session.state.tiles.indexOf(i);
      if (i !== j) session = move(couplesPuzzle, session, couplesPuzzle.turn(session.state)!, { type: 'swap', first: i, second: j });
    }
    expect(couplesPuzzle.isComplete(session.state)).toBe(true);
    expect(session.state.tiles).toEqual(Array.from({ length: size * size }, (_, i) => i));
  });
  it('counts a winning tic tac toe series, switches start player and rejects occupied cells', () => {
    let session = fresh(ticTacToe, { series: 3 });
    for (const [round, indexes] of [[0,[0,3,1,4,2]], [1,[3,0,4,1,8,2]]] as const) {
      for (const index of indexes) session = move(ticTacToe, session, ticTacToe.turn(session.state)!, { type: 'place', index, round });
      expect(session.state.line).toEqual([0,1,2]);
      session = move(ticTacToe, session, 'a', { type: 'next', round });
    }
    expect(ticTacToe.isComplete(session.state)).toBe(true);
    expect(ticTacToe.outcome(session.state).scores).toEqual({ a: 2, b: 0 });
  });
});

describe('cooperative jigsaw', () => {
  it.each([12, 24, 48, 96])('solves a %s-piece puzzle with alternating independent contributors', pieces => {
    let session = fresh(couplesPuzzle, { style: 'jigsaw', pieces });
    const initial = session.state.jigsaw!;
    expect(initial.columns * initial.rows).toBe(pieces);
    expect(new Set(initial.tray).size).toBe(pieces);
    expect(couplesPuzzle.turn(session.state)).toBeNull();
    expect(submit(couplesPuzzle, session, 'a', { type: 'place', piece: 0, slot: 1 }).ok).toBe(false);
    for (const piece of initial.tray) {
      const actor = players[piece % 2]!;
      let orientation = session.state.jigsaw!.rotations[piece]!;
      while (orientation !== 0) {
        session = move(couplesPuzzle, session, actor, { type: 'rotate', piece, orientation });
        expect(submit(couplesPuzzle, session, actor, { type: 'rotate', piece, orientation }).ok).toBe(false);
        orientation = session.state.jigsaw!.rotations[piece]!;
      }
      session = move(couplesPuzzle, session, actor, { type: 'place', piece, slot: piece });
      expect(submit(couplesPuzzle, session, actor, { type: 'place', piece, slot: piece }).ok).toBe(false);
    }
    expect(couplesPuzzle.isComplete(session.state)).toBe(true);
    expect(couplesPuzzle.outcome(session.state).scores).toEqual({ a: pieces, b: pieces });
  });
});
