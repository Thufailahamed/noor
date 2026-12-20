import { z } from 'zod';
import { shuffle } from '../rng';
import { GameError, type GameDefinition, type Pair } from '../types';

const questions = [
  { prompt: 'Which insect is named in the guidance about building homes in trees and mountains?', answers: ['Bee', 'Butterfly', 'Cricket', 'Firefly'], correct: 'Bee', reference: 'An-Nahl 16:68', url: 'https://quran.com/16/68' },
  { prompt: 'Which fruit is mentioned in the account of Maryam and the palm tree?', answers: ['Dates', 'Figs', 'Grapes', 'Pears'], correct: 'Dates', reference: 'Maryam 19:25', url: 'https://quran.com/19/25' },
  { prompt: 'Which insect warns its colony about Sulayman’s approaching army?', answers: ['Ant', 'Bee', 'Moth', 'Locust'], correct: 'Ant', reference: 'An-Naml 27:18', url: 'https://quran.com/27/18' },
  { prompt: 'Which fruit is mentioned alongside the olive at the opening of At-Tin?', answers: ['Fig', 'Orange', 'Pomegranate', 'Apricot'], correct: 'Fig', reference: 'At-Tin 95:1', url: 'https://quran.com/95/1' },
  { prompt: 'Which animal is mentioned at the opening of Al-Fil?', answers: ['Elephant', 'Horse', 'Camel', 'Lion'], correct: 'Elephant', reference: 'Al-Fil 105:1', url: 'https://quran.com/105/1' },
  { prompt: 'Which heavenly body has its phases described in Ya-Sin?', answers: ['Moon', 'Sun', 'Mars', 'Venus'], correct: 'Moon', reference: 'Ya-Sin 36:39', url: 'https://quran.com/36/39' },
  { prompt: 'What two things are described as coming from the waters in Ar-Rahman?', answers: ['Pearls and coral', 'Gold and silver', 'Sand and clay', 'Shells and salt'], correct: 'Pearls and coral', reference: 'Ar-Rahman 55:22', url: 'https://quran.com/55/22' },
  { prompt: 'What kind of place gives Surah Al-Kahf its name?', answers: ['Cave', 'Garden', 'Valley', 'Island'], correct: 'Cave', reference: 'Al-Kahf 18:9', url: 'https://quran.com/18/9' },
];
const config = z.object({ rounds: z.number().int().min(2).max(8).default(4) });
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('answer'), choice: z.number().int().min(0).max(3), round: z.number().int().min(0) }),
  z.object({ type: z.literal('next'), round: z.number().int().min(0) }),
]);
type Round = typeof questions[number] & { picks: Record<string, number> };
interface State { players: Pair; rounds: Round[]; index: number }
export const islamicTrivia: GameDefinition<State, z.infer<typeof action>, z.infer<typeof config>> = {
  info: { key: 'islamic-trivia', version: 1, title: 'Islamic Trivia', tagline: 'Explore small moments of Quranic knowledge together, with verse references.', category: 'knowledge', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 5, cooperative: true, reward: { coins: 10, xp: 5 } },
  parseConfig(raw) {
    const result = config.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose 2–8 questions');
    return result.data;
  },
  actionSchema: action,
  init: (players, c, seed) => ({ players, index: 0, rounds: shuffle(questions, seed).slice(0, c.rounds).map((q, i) => ({ ...q, answers: shuffle(q.answers, seed + i + 17), picks: {} })) }),
  turn: () => null,
  validate(s, actor, a) {
    const r = s.rounds[s.index]!;
    if (a.round !== s.index) return 'This question has moved on';
    if (a.type === 'answer') return r.picks[actor] !== undefined ? 'You already answered' : null;
    return s.players.every(p => r.picks[p] !== undefined) ? null : 'Wait for both answers';
  },
  apply(s, actor, a) {
    if (a.type === 'next') return { ...s, index: s.index + 1 };
    return { ...s, rounds: s.rounds.map((r, i) => i === s.index ? { ...r, picks: { ...r.picks, [actor]: a.choice } } : r) };
  },
  isComplete: s => s.index === s.rounds.length,
  view(s, viewer) {
    const r = s.rounds[s.index];
    if (!r) return null;
    const other = s.players.find(p => p !== viewer)!;
    const revealed = s.players.every(p => r.picks[p] !== undefined);
    return { index: s.index, total: s.rounds.length, prompt: r.prompt, answers: r.answers, yours: r.picks[viewer] ?? null, partner: revealed ? r.picks[other] : null, revealed, correct: revealed ? r.correct : null, reference: revealed ? r.reference : null, url: revealed ? r.url : null };
  },
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.rounds.length])), cooperative: true, rounds: s.rounds.length, highlights: [`You explored ${s.rounds.length} verse references together.`, 'Continue reading and learning at your own pace.'] }),
};
