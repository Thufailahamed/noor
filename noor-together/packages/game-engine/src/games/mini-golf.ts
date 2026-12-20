import { z } from 'zod';
import { GameError, type GameDefinition, type Pair } from '../types';
import { simulateShot, type Course, type Point } from '../physics';

export const courses: Course[] = [
  { title: 'Cozy Garden', start: { x: 50, y: 140 }, hole: { x: 50, y: 20 }, obstacles: [] },
  { title: 'Arabian Courtyard', start: { x: 20, y: 145 }, hole: { x: 80, y: 20 }, obstacles: [{ x: 38, y: 55, width: 24, height: 48 }] },
  { title: 'Flower Valley', start: { x: 75, y: 140 }, hole: { x: 25, y: 20 }, obstacles: [{ x: 0, y: 76, width: 55, height: 12 }] },
  { title: 'Forest Retreat', start: { x: 25, y: 142 }, hole: { x: 75, y: 18 }, obstacles: [{ x: 48, y: 80, width: 52, height: 12 }] },
  { title: 'Moonlight Garden', start: { x: 50, y: 142 }, hole: { x: 50, y: 18 }, obstacles: [{ x: 28, y: 68, width: 44, height: 24 }] },
  { title: 'Beachside Escape', start: { x: 15, y: 142 }, hole: { x: 85, y: 18 }, obstacles: [{ x: 30, y: 38, width: 10, height: 80 }] },
  { title: 'Miniature Village', start: { x: 50, y: 142 }, hole: { x: 50, y: 18 }, obstacles: [{ x: 0, y: 55, width: 35, height: 45 }, { x: 65, y: 55, width: 35, height: 45 }] },
  { title: 'Mountain Garden', start: { x: 75, y: 142 }, hole: { x: 25, y: 18 }, obstacles: [{ x: 30, y: 65, width: 40, height: 10 }] },
  { title: 'Olive Grove', start: { x: 20, y: 142 }, hole: { x: 80, y: 18 }, obstacles: [{ x: 0, y: 90, width: 45, height: 10 }, { x: 55, y: 50, width: 45, height: 10 }] },
  { title: 'Anniversary Garden', start: { x: 50, y: 142 }, hole: { x: 50, y: 18 }, obstacles: [{ x: 15, y: 60, width: 13, height: 36 }, { x: 72, y: 60, width: 13, height: 36 }] },
];
const configSchema = z.object({ course: z.number().int().min(0).max(courses.length - 1).default(0) });
const actionSchema = z.object({ type: z.literal('shot'), angle: z.number().min(-180).max(180), power: z.number().min(5).max(100) });
type Config = z.infer<typeof configSchema>;
interface State { players: Pair; course: number; position: Point; path: Point[]; next: 0 | 1; strokes: number; holed: boolean }
export const miniGolf: GameDefinition<State, z.infer<typeof actionSchema>, Config> = {
  info: { key: 'mini-golf', version: 1, title: 'Mini Golf Together', tagline: 'Guide one shared ball around a garden course.', category: 'puzzle', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 8, cooperative: true, levels: courses.map((level, id) => ({ id, title: level.title })), reward: { coins: 15, xp: 8 } },
  parseConfig(raw) {
    const result = configSchema.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose a course');
    return result.data;
  },
  actionSchema,
  init: (players, config) => ({ players, course: config.course, position: courses[config.course]!.start, path: [], next: 0, strokes: 0, holed: false }),
  turn: s => s.players[s.next],
  validate: () => null,
  apply(s, _, a) {
    return { ...s, ...simulateShot(s.position, a.angle, a.power, courses[s.course]!), next: s.next === 0 ? 1 : 0, strokes: s.strokes + 1 };
  },
  isComplete: s => s.holed,
  view: (s, viewer) => ({ course: courses[s.course], position: s.position, path: s.path, strokes: s.strokes, yourTurn: s.players[s.next] === viewer }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.strokes])), cooperative: true, rounds: 1, highlights: [`You finished together in ${s.strokes} strokes.`] }),
};
