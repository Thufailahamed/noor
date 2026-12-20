import { z } from 'zod';
import { shuffle } from '../rng';
import { GameError, type GameDefinition, type Pair } from '../types';

/** ENABLE public-domain English words filtered to each supported letter rack. */
const racks = [
  { letters: 'GARDEN', words: 'age aged ager and ane anger are dag dang danger dare darn dean dear den drag dreg ear earn egad end eng era erg ern gad gae gaed gaen gan gander gane gar garden gear ged gen gnar grad grade gran grand nae nag nard near nerd rad rag rage raged ran rand rang range ranged read red redan reg regna rend' },
  { letters: 'FLOWER', words: 'elf fer few flew floe flow flower foe for fore fowl fowler fro froe frow lore low lowe lower ole ore orle owe owl ref reflow roe role rolf row rowel woe wolf wolfer wore' },
  { letters: 'PLANET', words: 'ale alp alt ane ant ante ape apt ate eat elan eta etna lane lap lat late laten lea lean leant leap leapt lent lept lepta let nae nap nape neap neat net pal pale palet pan pane panel pant pat pate paten pea peal pean peat pelt pen penal pent pet petal plan plane planet plant plat plate platen plea pleat plena tae tael tale tan tap tape tea teal tel tela ten tepa tepal' },
  { letters: 'SPRING', words: 'gin gins gip gips girn girns grin grins grip grips ins nip nips pig pigs pin ping pings pins pirn pirns pis prig prigs psi rig rigs rin ring rings rins rip rips sign sin sing sip sir snip spin sprig spring sri' },
  { letters: 'ORANGE', words: 'aeon aero age ager ago agon agone ane anger are argon ear earn ego eng eon era erg ergo ern gae gaen gan gane gar gear gen genoa genro gnar goa goer gone goner gor gore gran groan nae nag near nog nor oar ogre onager one ora orang orange ore organ rag rage ran rang range reg regna roan roe' },
  { letters: 'CANDLE', words: 'ace aced acne acned ale alec and ane cad cade can candle cane caned cel clad clade clan clean dace dal dale dance deal dean decal del den elan eland eld end lac lace laced lad lade laden lance lanced land lane lea lead lean led lend nae naled' },
  { letters: 'BLOOMS', words: 'bloom blooms bolo bolos boo boom booms boos bos bosom lob lobo lobos lobs loo loom looms loos mob mobs mol mols moo mool mools moos mos obol obols oms osmol slob sob sol solo' },
  { letters: 'COAST', words: 'act acts ascot cast cat cats coast coat coats cos cost costa cot cots oast oat oats oca ocas sac sat scat scot sot stoa taco tacos tao taos tas' },
];
function canBuild(word: string, letters: string) {
  const pool = [...letters.toLowerCase()];
  return [...word].every(letter => {
    const index = pool.indexOf(letter);
    if (index < 0) return false;
    pool.splice(index, 1);
    return true;
  });
}
export function englishWords(letters: string): string[] {
  const rack = racks.find(r => r.letters === letters);
  return rack ? [...new Set(rack.words.split(' ').filter(w => w.length >= 3 && canBuild(w, letters)))].sort() : [];
}
const config = z.object({ target: z.union([z.literal(4), z.literal(6), z.literal(8)]).default(6) });
type Config = z.infer<typeof config>;
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('word'), value: z.string().trim().toLowerCase().regex(/^[a-z]{3,6}$/), turn: z.number().int().min(0) }),
  z.object({ type: z.literal('hint'), turn: z.number().int().min(0) }),
]);
interface State { players: Pair; letters: string; tiles: string[]; target: number; found: { word: string; author: string; score: number }[]; next: 0 | 1; hint: string | null }
export const wordBuilder: GameDefinition<State, z.infer<typeof action>, Config> = {
  info: { key: 'word-builder', version: 1, title: 'Word Builder', tagline: 'Find English words together from handcrafted letter racks.', category: 'puzzle', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 7, cooperative: true, reward: { coins: 14, xp: 7 } },
  parseConfig(raw) {
    const result = config.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose a word target');
    return result.data;
  },
  actionSchema: action,
  init(players, c, seed) {
    const rack = shuffle(racks, seed)[0]!;
    return { players, letters: rack.letters, tiles: shuffle([...rack.letters], seed ^ 37), target: Math.min(c.target, englishWords(rack.letters).length), found: [], next: 0, hint: null };
  },
  turn: s => s.players[s.next],
  validate(s, _, a) {
    if (a.turn !== s.found.length) return 'The word board has moved on';
    if (a.type === 'hint') return s.hint ? 'A hint is already visible' : null;
    if (s.found.some(w => w.word === a.value)) return 'You already found that word';
    return englishWords(s.letters).includes(a.value) ? null : 'That word is not in this rack’s English word list';
  },
  apply(s, actor, a) {
    if (a.type === 'hint') {
      const word = englishWords(s.letters).find(w => !s.found.some(f => f.word === w))!;
      return { ...s, hint: `${word[0]!.toUpperCase()}${'·'.repeat(word.length - 1)}` };
    }
    return { ...s, found: [...s.found, { word: a.value, author: actor, score: (a.value.length - 2) * 10 }], next: s.next === 0 ? 1 : 0, hint: null };
  },
  isComplete: s => s.found.length >= s.target,
  view: (s, viewer) => ({ tiles: s.tiles, target: s.target, found: s.found.map(f => ({ word: f.word, score: f.score, mine: f.author === viewer })), hint: s.hint, yourTurn: s.players[s.next] === viewer }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, s.found.filter(f => f.author === p).reduce((total, f) => total + f.score, 0)])), cooperative: true, rounds: s.found.length, highlights: [`You found ${s.found.length} words together.`, s.found.map(f => f.word.toUpperCase()).join(' · ')] }),
};
