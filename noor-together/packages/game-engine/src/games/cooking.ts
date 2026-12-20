import { z } from 'zod';
import { GameError, type GameDefinition, type Pair } from '../types';

export const recipes = [
  { title: 'Breakfast Together', steps: ['Choose fruit', 'Toast bread', 'Arrange breakfast', 'Serve'] },
  { title: 'Homemade Pizza', steps: ['Roll dough', 'Spread sauce', 'Add toppings', 'Serve'] },
  { title: 'Fresh Fruit Bowl', steps: ['Choose berries', 'Slice fruit', 'Mix fruit', 'Decorate bowl'] },
  { title: 'Cozy Tea Time', steps: ['Choose tea', 'Prepare cups', 'Arrange biscuits', 'Serve'] },
  { title: 'Pasta Dinner', steps: ['Choose pasta', 'Prepare sauce', 'Mix ingredients', 'Plate'] },
  { title: 'Cupcake Decoration', steps: ['Choose cakes', 'Select frosting', 'Add decorations', 'Serve'] },
  { title: 'Family Dinner', steps: ['Choose vegetables', 'Arrange dishes', 'Set table', 'Serve'] },
  { title: 'Iftar Meal', steps: ['Arrange dates', 'Place water', 'Set table', 'Serve'] },
  { title: 'Eid Dessert Table', steps: ['Choose sweets', 'Arrange plates', 'Decorate table', 'Serve'] },
];
// Each recipe has three themed ingredient options. Both cooks can choose the
// decoration together by selecting different options on their respective turns.
export const ingredients = [
  ['Strawberries', 'Banana', 'Blueberries'], ['Mushrooms', 'Olives', 'Peppers'],
  ['Mango', 'Kiwi', 'Berries'], ['Mint', 'Jasmine', 'Lemon'],
  ['Basil', 'Tomatoes', 'Mushrooms'], ['Rose icing', 'Vanilla icing', 'Cocoa icing'],
  ['Carrots', 'Peas', 'Sweet peppers'], ['Dates', 'Apricots', 'Figs'],
  ['Pistachio', 'Almond', 'Rose petals'],
] as const;
const configSchema = z.object({ recipe: z.number().int().min(0).max(recipes.length - 1).default(0) });
const actionSchema = z.object({ type: z.literal('prepare'), step: z.number().int().min(0).max(3), choice: z.number().int().min(0).max(2) });
type Config = z.infer<typeof configSchema>;
interface State { players: Pair; recipe: number; progress: number; selections: number[] }
export const cooking: GameDefinition<State, z.infer<typeof actionSchema>, Config> = {
  info: { key: 'cooking-together', version: 1, title: 'Cooking Together', tagline: 'Take turns preparing a little virtual meal.', category: 'creative', modes: ['sync', 'async'], minPlayers: 2, maxPlayers: 2, estimatedMinutes: 4, cooperative: true, levels: recipes.map((level, id) => ({ id, title: level.title })), reward: { coins: 10, xp: 5 } },
  parseConfig(raw) {
    const result = configSchema.safeParse(raw ?? {});
    if (!result.success) throw new GameError('invalid_config', 'Choose a recipe');
    return result.data;
  },
  actionSchema,
  init: (players, config) => ({ players, recipe: config.recipe, progress: 0, selections: [] }),
  turn: s => s.players[s.progress % 2]!,
  validate: (s, _, a) => a.step === s.progress ? null : 'Complete the current kitchen task first',
  apply: (s, _, a) => ({ ...s, progress: s.progress + 1, selections: [...s.selections, a.choice] }),
  isComplete: s => s.progress === 4,
  view: (s, viewer) => ({
    recipe: recipes[s.recipe], progress: s.progress, selections: s.selections,
    options: s.progress === 0 ? ingredients[s.recipe] : s.progress === 1 ? ['Wooden bowl', 'Ceramic bowl', 'Copper bowl'] : s.progress === 2 ? ['Flower garnish', 'Herb garnish', 'Fruit garnish'] : ['Rose plate', 'Ocean plate', 'Golden plate'],
    yourTurn: s.players[s.progress % 2] === viewer,
  }),
  outcome: s => ({ scores: Object.fromEntries(s.players.map(p => [p, 2])), cooperative: true, rounds: 4, highlights: [`${recipes[s.recipe]!.title} is ready to share!`, `You selected ${ingredients[s.recipe]![s.selections[0]!]} together.`] }),
};
