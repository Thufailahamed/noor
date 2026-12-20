import { describe, expect, it } from 'vitest';
import { connectFour, miniGolf, cooking, courses, distance, simulateShot, startSession, submit, winningLine, type Piece } from '../src';
const input = { id: 'test', players: ['a', 'b'] as const, mode: 'async' as const, config: {}, seed: 1 };
describe('phase 5.1 rules', () => {
  it('validates turns and resolves a vertical Connect Four win', () => {
    let session = startSession(connectFour, input);
    expect(submit(connectFour, session, 'b', { type: 'drop', column: 0 })).toMatchObject({ ok: false, code: 'not_your_turn' });
    for (const [i, column] of [0, 1, 0, 1, 0, 1, 0].entries()) {
      const result = submit(connectFour, session, input.players[i % 2]!, { type: 'drop', column });
      if (!result.ok) throw new Error(result.message);
      session = result.session;
    }
    expect(connectFour.isComplete(session.state)).toBe(true);
    expect(connectFour.outcome(session.state).scores).toEqual({ a: 1, b: 0 });
  });
  it('recognizes horizontal and both diagonal directions without wrapping rows', () => {
    for (const positions of [[0, 1, 2, 3], [0, 8, 16, 24], [3, 9, 15, 21]]) {
      const board = Array<Piece>(42).fill(0);
      for (const p of positions) board[p] = 1;
      expect(winningLine(board, positions[0]!)).toHaveLength(4);
    }
    const board = Array<Piece>(42).fill(0);
    for (const p of [5, 6, 7, 8]) board[p] = 1;
    expect(winningLine(board, 6)).toEqual([]);
  });
  it('simulates bounded deterministic golf shots using validated inputs', () => {
    for (const course of courses) {
      const shot = simulateShot(course.start, -90, 60, course);
      expect(shot).toEqual(simulateShot(course.start, -90, 60, course));
      expect(shot.path.every(p => p.x >= 3 && p.x <= 97 && p.y >= 3 && p.y <= 157)).toBe(true);
    }
    const session = startSession(miniGolf, input);
    expect(submit(miniGolf, session, 'a', { type: 'shot', angle: 0, power: 101 })).toMatchObject({ ok: false });
  });
  it('finds a legal route to the hole on every initial course', () => {
    for (const course of courses) {
      let positions = [course.start];
      const visited = new Set<string>();
      let solved = false;
      for (let depth = 0; depth < 5 && !solved; depth++) {
        const candidates: typeof positions = [];
        for (const position of positions) {
          for (let angle = -180; angle < 180 && !solved; angle += 15) {
            for (let power = 10; power <= 100; power += 10) {
              const shot = simulateShot(position, angle, power, course);
              if (shot.holed) { solved = true; break; }
              const key = [Math.round(shot.position.x / 3), Math.round(shot.position.y / 3)].join(',');
              if (!visited.has(key)) {
                visited.add(key);
                candidates.push(shot.position);
              }
            }
          }
          if (solved) break;
        }
        positions = candidates.sort((a, b) => distance(a, course.hole) - distance(b, course.hole)).slice(0, 35);
      }
      expect(solved, course.title).toBe(true);
    }
  });
  it('requires alternating recipe tasks and rejects skipping ahead', () => {
    let session = startSession(cooking, input);
    expect(submit(cooking, session, 'a', { type: 'prepare', step: 2, choice: 0 })).toMatchObject({ ok: false });
    for (let step = 0; step < 4; step++) {
      const result = submit(cooking, session, input.players[step % 2]!, { type: 'prepare', step, choice: step % 3 });
      if (!result.ok) throw new Error(result.message);
      session = result.session;
    }
    expect(cooking.isComplete(session.state)).toBe(true);
  });
});
