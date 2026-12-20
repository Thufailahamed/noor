import { z } from 'zod';
import { GameError, type GameDefinition, type Pair } from '../types';

const config = z.object({ frames: z.union([z.literal(3), z.literal(5), z.literal(10)]).default(5), scoring: z.enum(['arcade', 'standard']).default('arcade') });
type Config = z.infer<typeof config>;
const action = z.object({ type: z.literal('roll'), aim: z.number().min(-1).max(1), power: z.number().min(10).max(100), spin: z.number().min(-1).max(1), roll: z.number().int().min(0) });
export const pinPositions = [
  { x: 0, y: 0 }, { x: -0.21, y: 0.18 }, { x: 0.21, y: 0.18 },
  { x: -0.42, y: 0.36 }, { x: 0, y: 0.36 }, { x: 0.42, y: 0.36 },
  { x: -0.63, y: 0.54 }, { x: -0.21, y: 0.54 }, { x: 0.21, y: 0.54 }, { x: 0.63, y: 0.54 },
];
export function bowlShot(pins: boolean[], aim: number, power: number, spin: number) {
  const impact = aim + spin * 0.22;
  if (Math.abs(impact) > 0.9) return [...pins];
  const knocked = new Set<number>();
  const radius = 0.14 + 0.0016 * power;
  for (const [i, pin] of pinPositions.entries()) {
    if (pins[i] && Math.abs(pin.x - impact - spin * pin.y * 0.18) <= radius) knocked.add(i);
  }
  // The initial impact transfers momentum diagonally toward the back of the rack.
  const queue = [...knocked];
  for (let i = 0; i < queue.length; i++) {
    const origin = pinPositions[queue[i]!]!;
    for (const [j, pin] of pinPositions.entries()) {
      if (!pins[j] || knocked.has(j) || pin.y <= origin.y) continue;
      if (Math.hypot(pin.x - origin.x, pin.y - origin.y) <= 0.21 + power * 0.0016) {
        knocked.add(j); queue.push(j);
      }
    }
  }
  return pins.map((standing, i) => standing && !knocked.has(i));
}
type Scorecard = [number[][], number[][]];
export function tenPinScore(frames: number[][], count: number): number {
  return frames.reduce((total, rolls, index) => {
    if (!rolls.length) return total;
    if (index === count - 1) return total + rolls.reduce((sum, pins) => sum + pins, 0);
    const following = frames.slice(index + 1).flat();
    if (rolls[0] === 10) return total + 10 + following.slice(0, 2).reduce((sum, pins) => sum + pins, 0);
    const pins = (rolls[0] ?? 0) + (rolls[1] ?? 0);
    return total + pins + (pins === 10 ? following[0] ?? 0 : 0);
  }, 0);
}
const fullRack = () => Array<boolean>(10).fill(true);
interface State { scoring?: Config['scoring']; scorecard?: Scorecard; players: Pair; frames: number; frame: number; next: 0 | 1; pins: boolean[]; attempt: number; scores: [number,number]; roll: number; last: number; done: boolean }
export const cozyBowling: GameDefinition<State, z.infer<typeof action>, Config> = {
  info: { key: 'cozy-bowling', version: 1, title: 'Cozy Bowling', tagline: 'Take turns rolling down a cozy lane and knocking down pins.', category: 'quick', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 7, cooperative: false, reward: { coins: 14, xp: 7 } },
  parseConfig(raw) {
    const result = config.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose 3, 5 or 10 frames');
    return result.data;
  },
  actionSchema: action,
  init: (players, c) => ({ players, frames: c.frames, scoring: c.scoring, scorecard: [[], []], frame: 0, next: 0, pins: Array<boolean>(10).fill(true), attempt: 0, scores: [0,0], roll: 0, last: 0, done: false }),
  turn: s => s.players[s.next],
  validate: (s, _, a) => a.roll === s.roll ? null : 'The lane has moved on',
  apply(s, _, a) {
    const pins = bowlShot(s.pins, a.aim, a.power, a.spin);
    const last = s.pins.filter(Boolean).length - pins.filter(Boolean).length;
    if (s.scoring === 'standard') {
      const scorecard: Scorecard = [s.scorecard![0].map(rolls => [...rolls]), s.scorecard![1].map(rolls => [...rolls])];
      const rolls = scorecard[s.next][s.frame] ?? (scorecard[s.next][s.frame] = []);
      rolls.push(last);
      const scores: [number, number] = [tenPinScore(scorecard[0], s.frames), tenPinScore(scorecard[1], s.frames)];
      const finalFrame = s.frame === s.frames - 1;
      const bonus = rolls[0] === 10 || (rolls[0] ?? 0) + (rolls[1] ?? 0) === 10;
      const end = finalFrame
        ? rolls.length >= 3 || (rolls.length === 2 && !bonus)
        : rolls.length >= 2 || rolls[0] === 10;
      if (!end) {
        return { ...s, scorecard, scores, pins: pins.some(Boolean) ? pins : fullRack(), last, roll: s.roll + 1, attempt: rolls.length };
      }
      const frame = s.frame + (s.next === 1 ? 1 : 0);
      return { ...s, scorecard, scores, pins: fullRack(), last, roll: s.roll + 1, attempt: 0, frame, next: s.next === 0 ? 1 : 0, done: frame === s.frames };
    }
    const scores: [number,number] = [...s.scores];
    scores[s.next] += last;
    const end = s.attempt === 1 || !pins.some(Boolean);
    if (!end) return { ...s, pins, scores, last, roll: s.roll + 1, attempt: 1 };
    const frame = s.frame + (s.next === 1 ? 1 : 0);
    return { ...s, pins: Array<boolean>(10).fill(true), scores, last, roll: s.roll + 1, attempt: 0, frame, next: s.next === 0 ? 1 : 0, done: frame === s.frames };
  },
  isComplete: s => s.done,
  view: (s, viewer) => ({ frames: s.frames, scoring: s.scoring ?? 'arcade', scorecard: s.scorecard ?? null, frame: s.frame, pins: s.pins, attempt: s.attempt, scores: s.scores, roll: s.roll, last: s.last, yourTurn: s.players[s.next] === viewer, you: s.players.indexOf(viewer) }),
  outcome: s => ({ scores: { [s.players[0]]: s.scores[0], [s.players[1]]: s.scores[1] }, cooperative: false, rounds: s.frames, highlights: s.scoring === 'standard' ? [`${s.scores[0]} – ${s.scores[1]} points.`, 'Ten-pin scoring with strike, spare and final-frame bonuses.'] : [`${s.scores[0] + s.scores[1]} pins knocked down together.`, 'Arcade scoring: one point for each pin, two balls at most per frame.'] }),
};
