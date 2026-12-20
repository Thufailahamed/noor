/**
 * Original launch content. Small on purpose: the Phase 5 targets (400 / 400 prompts) need editorial
 * production and review. Every item here is neutral, non-sensitive and written for this app.
 */
export interface KnowMeQuestion { id: string; category: 'lifestyle' | 'food' | 'travel' | 'fun'; prompt: string; choices: string[]; discussion?: string }
export interface Scenario { id: string; category: 'lifestyle' | 'food' | 'travel' | 'home'; a: string; b: string; discussion?: string }

// "prompt" is phrased from the answerer's view: the subject answers about themselves, the other guesses.
export const knowMeQuestions: KnowMeQuestion[] = [
  { id: 'km-weekend', category: 'lifestyle', prompt: 'What is my ideal weekend?', choices: ['A slow day at home', 'A day trip somewhere new', 'Time with family or friends', 'A project I enjoy'], discussion: 'What would make our next weekend feel like this?' },
  { id: 'km-relax', category: 'lifestyle', prompt: 'What is my favorite way to relax?', choices: ['Reading', 'A walk outside', 'Watching something', 'Creating something'] },
  { id: 'km-food-first', category: 'food', prompt: 'Which food would I choose first at a feast?', choices: ['Something savory', 'Something fresh', 'Something sweet', 'Something warm and comforting'] },
  { id: 'km-destination', category: 'travel', prompt: 'Which destination would I most like to visit?', choices: ['Mountains', 'A quiet coastline', 'A historic city', 'A countryside village'], discussion: 'What would we pack first?' },
  { id: 'km-gift', category: 'lifestyle', prompt: 'What is my favorite kind of gift?', choices: ['Something handmade', 'Something useful', 'A shared experience', 'A thoughtful note'] },
  { id: 'km-laugh', category: 'fun', prompt: 'What usually makes me laugh?', choices: ['Silly wordplay', 'Funny stories', 'Animals', 'Unexpected moments'] },
  { id: 'km-morning', category: 'lifestyle', prompt: 'How do I like mornings to start?', choices: ['Quietly, with a warm drink', 'With a quick walk', 'With breakfast together', 'Slowly, no plans'] },
  { id: 'km-dessert', category: 'food', prompt: 'Which dessert would I pick?', choices: ['Something fruity', 'Something chocolatey', 'Something creamy', 'No dessert, tea instead'] },
  { id: 'km-season', category: 'fun', prompt: 'Which season do I enjoy most?', choices: ['Spring', 'Summer', 'Autumn', 'Winter'] },
  { id: 'km-trip', category: 'travel', prompt: 'How do I like to travel?', choices: ['With a detailed plan', 'With a rough idea', 'Completely spontaneous', 'Slowly, staying in one place'] },
  { id: 'km-hobby', category: 'fun', prompt: 'Which new hobby would I try?', choices: ['Gardening', 'Drawing or painting', 'Cooking something new', 'Learning a craft'] },
  { id: 'km-home', category: 'lifestyle', prompt: 'What matters most to me in a room?', choices: ['Soft lighting', 'Lots of plants', 'Plenty of space', 'A comfortable seat'] },
];

export const wouldYouRatherScenarios: Scenario[] = [
  { id: 'wyr-mountain', category: 'travel', a: 'A weekend in the mountains', b: 'A weekend beside the ocean', discussion: 'What would we do first?' },
  { id: 'wyr-dinner', category: 'food', a: 'Cook dinner together at home', b: 'Explore a new restaurant' },
  { id: 'wyr-home', category: 'home', a: 'A peaceful countryside home', b: 'A modern city apartment' },
  { id: 'wyr-gift', category: 'lifestyle', a: 'Receive a thoughtful letter', b: 'Receive a surprise gift' },
  { id: 'wyr-morning', category: 'lifestyle', a: 'An early quiet morning', b: 'A slow late morning' },
  { id: 'wyr-garden', category: 'home', a: 'A garden full of flowers', b: 'A garden full of fruit trees' },
  { id: 'wyr-trip', category: 'travel', a: 'A long road trip with stops', b: 'A short flight to somewhere far' },
  { id: 'wyr-snack', category: 'food', a: 'A sweet snack', b: 'A savory snack' },
  { id: 'wyr-evening', category: 'lifestyle', a: 'A calm evening at home', b: 'An evening stroll outside' },
  { id: 'wyr-season', category: 'lifestyle', a: 'Cozy rainy days', b: 'Bright sunny days' },
  { id: 'wyr-reading', category: 'home', a: 'A reading nook by the window', b: 'A big table for projects' },
  { id: 'wyr-breakfast', category: 'food', a: 'A big breakfast', b: 'A big dinner' },
];

export const memorySymbols = ['lamp', 'sofa', 'rug', 'vase', 'clock', 'shelf', 'plant', 'cushion', 'mirror', 'curtain', 'candle', 'frame', 'teapot', 'basket', 'lantern', 'bowl'] as const;

/** Drawing prompts: concrete, neutral, drawable in under a minute. `aliases` are extra accepted guesses. */
export interface DrawPrompt { id: string; text: string; aliases?: string[] }
export const drawingPrompts: DrawPrompt[] = [
  { id: 'dr-teapot', text: 'teapot', aliases: ['tea pot', 'kettle'] },
  { id: 'dr-lantern', text: 'lantern', aliases: ['lamp'] },
  { id: 'dr-garden', text: 'garden', aliases: ['flower garden'] },
  { id: 'dr-bridge', text: 'bridge' },
  { id: 'dr-sunrise', text: 'sunrise', aliases: ['sunset', 'sun'] },
  { id: 'dr-bookshelf', text: 'bookshelf', aliases: ['bookcase', 'books'] },
  { id: 'dr-balloon', text: 'balloon' },
  { id: 'dr-bicycle', text: 'bicycle', aliases: ['bike'] },
  { id: 'dr-cat', text: 'cat', aliases: ['kitten'] },
  { id: 'dr-umbrella', text: 'umbrella' },
  { id: 'dr-mountain', text: 'mountain', aliases: ['mountains'] },
  { id: 'dr-cupcake', text: 'cupcake', aliases: ['cake'] },
  { id: 'dr-window', text: 'window' },
  { id: 'dr-boat', text: 'boat', aliases: ['ship', 'sailboat'] },
  { id: 'dr-rainbow', text: 'rainbow' },
  { id: 'dr-sofa', text: 'sofa', aliases: ['couch'] },
  { id: 'dr-tree-house', text: 'tree house', aliases: ['treehouse'] },
  { id: 'dr-candle', text: 'candle' },
  { id: 'dr-suitcase', text: 'suitcase', aliases: ['luggage'] },
  { id: 'dr-butterfly', text: 'butterfly' },
  { id: 'dr-picnic', text: 'picnic' },
  { id: 'dr-clock', text: 'clock' },
  { id: 'dr-moon', text: 'crescent moon', aliases: ['moon'] },
  { id: 'dr-fountain', text: 'fountain' },
];
