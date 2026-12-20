/** Original Our Life catalogs, templates, artwork inventory metadata and privacy policy text. */

export const OUR_LIFE_ART_PROVENANCE = 'Original NOOR Together procedural artwork (Our Life)';
export const OUR_LIFE_ART_LICENSE = 'NOOR Together original work license v1 — owned by NOOR Together, no third-party imagery';

export type LifeArtCategory =
  | 'household' | 'shopping' | 'food' | 'finance' | 'savings' | 'dream' | 'travel'
  | 'date' | 'family' | 'maintenance' | 'room' | 'weekly_review';

const split = (s: string) => s.split('|').map((x) => x.trim()).filter(Boolean);

const artNames: Record<LifeArtCategory, string[]> = {
  household: split('Broom and dustpan|Folded linen stack|Laundry basket|Cooking pot|Grocery tote|Toolbox|Pet bowl|Watering can|Mail tray|Car keys|Bill folder|Vacuum cleaner|Mop bucket|Ironing board|Spice rack|Dish rack|Towel rail|Bedside lamp|Storage boxes|Notebook and pen|Plant mister|Sewing kit|First aid tin|Recycling bin|Table setting|Shelf baskets|Dust cloth|Window spray|Ladder|House number plaque'),
  shopping: split('Wicker basket|Canvas tote|Shopping cart|Paper bag|Produce bag|Bread bag|Milk bottle|Egg carton|Spice jar|Pantry tin|Soap bottle|Tissue pack|Fruit bowl|Price tag|Coupon folder|Market stall|Checkout counter|Refrigerator shelf|Freezer drawer|Spice scoop|Reusable cup|Bottle crate|Shopping list|Pencil|Scale|Delivery box|Gift bag|Ice pack|Cheese wedge|Herb pot'),
  food: split('Date oat bowl|Egg avocado toast|Lentil soup|Dates yoghurt cup|Chicken rice pot|Vegetable curry|Fruit platter|Cardamom tea|Harira soup|Spinach pastry|Rice pudding|Lemon mint cooler|Banana pancakes|Vegetable skewers|Chickpea salad|Date almond bites|Barley soup|Flatbread|Hummus plate|Shakshuka pan|Overnight oats|Cucumber salad|Stuffed peppers|Mixed grill|Fish with herbs|Pasta pomodoro|Vegetable stew|Saffron rice|Yoghurt dip|Pancake stack|Berry bowl|Avocado salad|Lentil dal|Roast chicken|Soup with bread|Stuffed dates|Herbal infusion|Coconut rice|Grilled corn|Watermelon slices|Date cake|Cheese board|Olive bowl|Honey toast|Mint lemonade|Spiced milk|Vermicelli soup|Falafel plate|Rice with vegetables|Tea and biscuits'),
  finance: split('Budget ledger|Coin jar|Bill calendar|Wallet|Receipt folder|Calculator|Piggy bank|Subscription list|Debt notebook|Expense envelope|Income planner|Receipt spike|Ledger book|Monthly folder|Card holder|Savings tin|Cash envelope|Spending chart|Budget binder|Coins stack|Payment checklist|Utility bill|Grocery receipt|Tax folder|Receipt scanner|Budget scales|Target gauge|Shared ledger|Report folder|Financial compass'),
  savings: split('Half-built home|Filled suitcase|Future garden|Road to horizon|Growing tree|Savings jar|House key|Study books|Starlit path|Mountain summit|Nesting basket|Lantern glow|Garden gate|Brick by brick|Train ticket|Airplane ticket|Umrah suitcase|Hajj bag|Family car|Education cap|Business storefront|Renovation paint|Wedding album|Emergency umbrella|Baby crib|Farm plot|Library shelf|Workshop bench|Travel map|Home blueprint'),
  dream: split('Future home board|Travel collage|Family hopes|Education vision|Career path|Business seed|Financial freedom|Personal growth|Pilgrimage dream|Community garden|Slow living|Custom dream|Reading corner|Kitchen vision|Balcony garden|Window seat|Workspace nook|Weekend cabin|Seaside morning|Old city walk|Mountain cabin|City lights|Family table|Creative studio|Bookshop dream|Orchard rows|Bicycle lane|Tea ritual|Letter writing desk|Sunrise terrace'),
  travel: split('Packed suitcase|Passport holder|Travel journal|Map fold|Train ticket|Boarding pass|Compass|Camera|Sun hat|Walking shoes|Daypack|Beach umbrella|Scarf|Prayer mat|Water bottle|Snack pouch|Train window|Airplane|Ferry deck|Hotel key|Villa door|Road trip car|Bike|Hiking trail|Mountain path|Old town arch|Harbour light|Desert dune|City tram|Picnic blanket'),
  date: split('Candlelit table|Picnic basket|Sunrise thermos|Board game shelf|Cooking aprons|Sketch pads|Book pair|Tea tray|Garden bench|Bicycle built for two|Movie blanket|Puzzle table|Stargazing mat|Coffee cups|Baking bowls|Letter paper|Camera walk|Pottery clay|Museum tickets|Plant pots|Virtual call screen|Shared playlist|Home spa towel|Dessert plates|Lantern walk|Library cards|Park swing|Bread oven|Slow breakfast|Anniversary flowers'),
  family: split('Family table|Photo frame|Gift box|Visit calendar|Family recipe card|Birthday cake|Wedding invitation|Thank you card|Family tree|Welcome mat|Guest towels|Tea set|Festival lantern|Gift wrap|Address book|Eid envelope|Family walk|Story book|Home movie night|Celebration banner'),
  maintenance: split('Toolbox|Wrench set|Paint roller|Screwdriver|Ladder|Air filter|Boiler gauge|Smoke alarm|Gutter rake|Garden shears|Lawn mower|Car jack|Tyre gauge|Plumbing wrench|Fuse box|Paint swatch|Caulk gun|Door hinge|Window seal|Service record'),
  room: split('Planning studio desk|Large wall calendar|Dream board easel|Travel map frame|Savings shelf|Comfortable armchair|Round side table|Warm floor lamp|Noticeboard|Bookshelf|Potted olive tree|Woven rug|Floor cushion|Desk lamp|Stationery tray|Globe|Travel trunk|Toolbox cabinet|Framed print|Window bench'),
  weekly_review: split('Weekly calendar spread|Three tea cups|Open planner|Checklist notepad|Pen pot|Folded menu cards|Grocery basket|Household clipboard|Budget envelope|Savings tracker|Dream postcard|Travel brochure|Date night ticket|Family note|Closing checklist|Cozy reading lamp|Shared journal|Weekly summary page|Fresh flowers|Sunday table'),
};

export interface LifeArtworkAsset {
  id: string;
  category: LifeArtCategory;
  slug: string;
  name: string;
  artKey: string;
  provenance: string;
  license: string;
  position: number;
}

/** Full artwork metadata inventory. Original procedural SVG renderers live in @noor-together/ui. */
export function lifeArtworkAssets(): LifeArtworkAsset[] {
  const out: LifeArtworkAsset[] = [];
  let position = 0;
  for (const [category, names] of Object.entries(artNames) as [LifeArtCategory, string[]][]) {
    names.forEach((name, i) => {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      out.push({
        id: `life-art:${category}:${slug}`,
        category, slug, name, artKey: `${category}:${i}`,
        provenance: OUR_LIFE_ART_PROVENANCE, license: OUR_LIFE_ART_LICENSE,
        position: position++,
      });
    });
  }
  return out;
}

export const artworkTargets: Record<LifeArtCategory, number> = {
  household: 30, shopping: 30, food: 50, finance: 30, savings: 30, dream: 30,
  travel: 30, date: 30, family: 20, maintenance: 20, room: 20, weekly_review: 20,
};

/* -------------------------------------------------------- Modules & design identity ---------------------------- */

export interface LifeModuleDefinition {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  icon: string;
  route: string;
  palette: { primary: string; soft: string; accent: string; ink: string };
  dashboardSection: boolean;
}

export const lifeModuleDefinitions: LifeModuleDefinition[] = [
  { id: 'calendar', title: 'Couple Calendar', eyebrow: 'Shared time', description: 'Shared and private calendars with respectful, optional sharing.', icon: 'calendar-outline', route: '/future/calendar', palette: { primary: '#6C7BEA', soft: '#ECEEFF', accent: '#8E8FE8', ink: '#1E2850' }, dashboardSection: true },
  { id: 'tasks', title: 'Shared Tasks', eyebrow: 'Together', description: 'Plan, assign by agreement and complete tasks at your pace.', icon: 'checkbox-outline', route: '/future/tasks', palette: { primary: '#286B68', soft: '#E5F3ED', accent: '#91B6A0', ink: '#263B40' }, dashboardSection: true },
  { id: 'household', title: 'Household', eyebrow: 'Home rhythm', description: 'Responsibilities, routines, inventory and maintenance without scores.', icon: 'home-outline', route: '/future/household', palette: { primary: '#8C6B45', soft: '#FAF7EF', accent: '#91B6A0', ink: '#3A3328' }, dashboardSection: true },
  { id: 'shopping', title: 'Shopping', eyebrow: 'Market ready', description: 'Real-time shared lists and a calm offline shopping mode.', icon: 'cart-outline', route: '/future/shopping', palette: { primary: '#286B68', soft: '#E5F3ED', accent: '#70B7B2', ink: '#263B40' }, dashboardSection: true },
  { id: 'meals', title: 'Meals & Recipes', eyebrow: 'Our table', description: 'Year-round meal planning, original recipes and cooking mode.', icon: 'restaurant-outline', route: '/future/meals', palette: { primary: '#B86B4B', soft: '#FBEDE4', accent: '#7C9A6D', ink: '#3D2B23' }, dashboardSection: true },
  { id: 'finances', title: 'Our Finances', eyebrow: 'Clarity', description: 'Private and shared budgets, expenses and reports you control.', icon: 'wallet-outline', route: '/future/finances', palette: { primary: '#1F6F5C', soft: '#E4F2ED', accent: '#27415F', ink: '#152B2A' }, dashboardSection: true },
  { id: 'savings', title: 'Savings Goals', eyebrow: 'Growing', description: 'Visual progress for the future you are building together.', icon: 'trending-up-outline', route: '/future/savings', palette: { primary: '#8A6A3B', soft: '#F8F1E3', accent: '#286B68', ink: '#33291B' }, dashboardSection: true },
  { id: 'dreams', title: 'Our Dreams', eyebrow: 'Imagine', description: 'Shared dream boards, life goals and a flexible roadmap.', icon: 'sparkles-outline', route: '/future/dreams', palette: { primary: '#8E6C8A', soft: '#F7EFF5', accent: '#C5A46D', ink: '#34283A' }, dashboardSection: true },
  { id: 'travel', title: 'Travel Planner', eyebrow: 'Journeys', description: 'Plan trips, itineraries, packing lists and travel budgets.', icon: 'airplane-outline', route: '/future/travel', palette: { primary: '#2F6F8F', soft: '#E8F2F7', accent: '#C1795A', ink: '#1F3240' }, dashboardSection: true },
  { id: 'dates', title: 'Date Planner', eyebrow: 'Make time', description: 'Discover, suggest and plan meaningful time together.', icon: 'heart-outline', route: '/future/dates', palette: { primary: '#B45E68', soft: '#FBECEE', accent: '#E08A73', ink: '#3C2529' }, dashboardSection: true },
  { id: 'documents', title: 'Important Documents', eyebrow: 'Keep safe', description: 'Private-by-default document metadata with explicit sharing and safe file types.', icon: 'document-lock-outline', route: '/future/documents', palette: { primary: '#4E5A68', soft: '#EEF1F4', accent: '#9BA7B4', ink: '#252D36' }, dashboardSection: true },
  { id: 'family', title: 'Family Organizer', eyebrow: 'Our people', description: 'Contacts, occasions, visits and thoughtful gift planning entered by you.', icon: 'people-outline', route: '/future/family', palette: { primary: '#8A6B55', soft: '#F7EFE8', accent: '#D4A373', ink: '#342A22' }, dashboardSection: true },
  { id: 'decisions', title: 'Decision Together', eyebrow: 'Choose well', description: 'Compare options calmly, share preferences and reveal a decision when ready.', icon: 'git-compare-outline', route: '/future/decisions', palette: { primary: '#3D6B8C', soft: '#EAF1F7', accent: '#91B6A0', ink: '#1F2E3D' }, dashboardSection: false },
  { id: 'review', title: 'Weekly Life Review', eyebrow: 'Sunday rhythm', description: 'A gentle shared planning session with optional Together Time.', icon: 'reader-outline', route: '/future/review', palette: { primary: '#286B68', soft: '#FAF7EF', accent: '#C5A46D', ink: '#263B40' }, dashboardSection: true },
  { id: 'reminders', title: 'Reminders', eyebrow: 'Gentle nudges', description: 'One unified reminder engine with quiet hours and snooze.', icon: 'notifications-outline', route: '/future/reminders', palette: { primary: '#4E5A68', soft: '#EEF1F4', accent: '#70B7B2', ink: '#252D36' }, dashboardSection: false },
  { id: 'room', title: 'Life Planning Room', eyebrow: 'Inside your home', description: 'A shared planning studio inside your virtual home.', icon: 'home-outline', route: '/future/planning-room', palette: { primary: '#286B68', soft: '#FAF7EF', accent: '#C5A46D', ink: '#263B40' }, dashboardSection: false },
];

/* -------------------------------------------------------- Household & routines -------------------------------- */

export interface RoutineTemplate {
  key: string;
  title: string;
  description: string;
  cadence: 'daily' | 'weekly' | 'monthly';
  suggestedTime: string;
  items: Array<{ title: string; category: string; minutes: number }>;
}

export const householdRoutineTemplates: RoutineTemplate[] = [
  {
    key: 'morning', title: 'Morning routine', description: 'A calm start before the day begins.', cadence: 'daily', suggestedTime: '07:00',
    items: [
      { title: 'Prepare breakfast', category: 'cooking', minutes: 20 },
      { title: "Organise the day's plans", category: 'family', minutes: 5 },
      { title: 'Review important appointments', category: 'administrative', minutes: 5 },
    ],
  },
  {
    key: 'evening', title: 'Evening routine', description: 'Prepare tomorrow and close the day gently.', cadence: 'daily', suggestedTime: '21:00',
    items: [
      { title: "Prepare tomorrow's essentials", category: 'family', minutes: 10 },
      { title: 'Review household needs', category: 'groceries', minutes: 5 },
      { title: 'Organise shared tasks', category: 'administrative', minutes: 5 },
    ],
  },
  {
    key: 'weekend', title: 'Weekend routine', description: 'A flexible shared reset for the home.', cadence: 'weekly', suggestedTime: '10:00',
    items: [
      { title: 'Grocery shopping', category: 'groceries', minutes: 60 },
      { title: 'Meal preparation', category: 'cooking', minutes: 60 },
      { title: 'Household organisation', category: 'cleaning', minutes: 45 },
      { title: 'Shared planning', category: 'family', minutes: 20 },
    ],
  },
  {
    key: 'monthly', title: 'Monthly routine', description: 'A light monthly check-in for the household.', cadence: 'monthly', suggestedTime: '11:00',
    items: [
      { title: 'Review household expenses', category: 'bills', minutes: 20 },
      { title: 'Check subscriptions', category: 'bills', minutes: 10 },
      { title: 'Review maintenance requirements', category: 'household_maintenance', minutes: 15 },
      { title: 'Plan upcoming events', category: 'family', minutes: 15 },
    ],
  },
];

export const householdCategories = [
  { key: 'cleaning', label: 'Cleaning' }, { key: 'laundry', label: 'Laundry' }, { key: 'cooking', label: 'Cooking' },
  { key: 'groceries', label: 'Groceries' }, { key: 'household_maintenance', label: 'Household maintenance' },
  { key: 'bills', label: 'Bills' }, { key: 'pet_care', label: 'Pet care' }, { key: 'gardening', label: 'Gardening' },
  { key: 'family', label: 'Family responsibilities' }, { key: 'vehicle_maintenance', label: 'Vehicle maintenance' },
  { key: 'administrative', label: 'Administrative tasks' },
];

export const householdTaskTemplates = [
  ['Wipe kitchen counters', 'cleaning', 'weekly'], ['Vacuum living room', 'cleaning', 'weekly'], ['Clean bathrooms', 'cleaning', 'weekly'],
  ['Take out recycling', 'cleaning', 'weekly'], ['Dust shelves', 'cleaning', 'weekly'], ['Mop floors', 'cleaning', 'weekly'],
  ['Wash bed linen', 'laundry', 'weekly'], ['Sort laundry', 'laundry', 'weekly'], ['Fold towels', 'laundry', 'weekly'],
  ['Plan weekly meals', 'cooking', 'weekly'], ['Cook dinner', 'cooking', 'daily'], ['Prep lunch boxes', 'cooking', 'daily'],
  ['Write shopping list', 'groceries', 'weekly'], ['Restock pantry staples', 'groceries', 'monthly'], ['Check fridge dates', 'groceries', 'weekly'],
  ['Replace air filter', 'household_maintenance', 'quarterly'], ['Test smoke alarm', 'household_maintenance', 'monthly'], ['Unclog drains', 'household_maintenance', 'quarterly'],
  ['Pay utility bills', 'bills', 'monthly'], ['Review subscriptions', 'bills', 'monthly'], ['Check rent transfer', 'bills', 'monthly'],
  ['Feed pet', 'pet_care', 'daily'], ['Clean pet bowls', 'pet_care', 'weekly'], ['Book vet check', 'pet_care', 'annual'],
  ['Water house plants', 'gardening', 'weekly'], ['Prune balcony plants', 'gardening', 'monthly'], ['Sweep balcony', 'gardening', 'weekly'],
  ['Call family', 'family', 'weekly'], ['Plan family visit', 'family', 'monthly'], ['Organise shared papers', 'administrative', 'monthly'],
] as const;

/* -------------------------------------------------------- Shopping templates ----------------------------------- */

export const shoppingTemplateSeeds = [
  { key: 'weekly-essentials', title: 'Weekly essentials', items: ['Milk', 'Eggs', 'Bread', 'Rice', 'Lentils', 'Tomatoes', 'Cucumbers', 'Onions', 'Garlic', 'Cooking oil', 'Fruit', 'Tea'] },
  { key: 'pantry-restock', title: 'Pantry restock', items: ['Flour', 'Sugar', 'Salt', 'Cumin', 'Turmeric', 'Cinnamon', 'Olive oil', 'Pasta', 'Chickpeas', 'Dates', 'Honey', 'Tea'] },
  { key: 'cleaning-day', title: 'Cleaning day', items: ['Detergent', 'Dish soap', 'Sponges', 'Paper towels', 'Bin bags', 'All-purpose cleaner', 'Tissues'] },
  { key: 'breakfast-week', title: 'Breakfast week', items: ['Oats', 'Bananas', 'Yoghurt', 'Eggs', 'Wholegrain bread', 'Avocados', 'Honey', 'Milk'] },
  { key: 'guest-ready', title: 'Guest ready', items: ['Tea', 'Coffee', 'Dates', 'Biscuits', 'Fruit juice', 'Paper cups', 'Tissues', 'Fresh flowers'] },
];

/* -------------------------------------------------------- Recipes seed ----------------------------------------- */

export interface SeedRecipe {
  key: string;
  title: string;
  description: string;
  meal: string;
  cuisine: string;
  prepMinutes: number; cookMinutes: number; servings: number;
  dietaryTags: string[]; allergens: string[];
  collections: string[];
  ingredients: Array<{ name: string; quantity: number; unit: string; note?: string }>;
  steps: string[];
  sourceAttribution: string;
}

const r = (
  key: string, title: string, description: string, meal: string, cuisine: string, prep: number, cook: number, servings: number,
  dietaryTags: string[], allergens: string[], collections: string[],
  ingredients: SeedRecipe['ingredients'], steps: string[],
): SeedRecipe => ({ key, title, description, meal, cuisine, prepMinutes: prep, cookMinutes: cook, servings, dietaryTags, allergens, collections, ingredients, steps, sourceAttribution: 'Original NOOR Together recipe — editorial kitchen content, not medical or nutritional advice' });

export const recipeCollections = [
  { key: 'quick-meals', title: 'Quick meals', description: 'Gentle weekday meals with short ingredient lists.' },
  { key: 'budget-friendly', title: 'Budget-friendly meals', description: 'Pantry-led dishes that stretch kindly.' },
  { key: 'family-meals', title: 'Family meals', description: 'Shareable dishes for the household table.' },
  { key: 'healthy-ideas', title: 'Healthy meal ideas', description: 'Simple balanced meals without health claims.' },
  { key: 'breakfast', title: 'Breakfast', description: 'Slow and quick mornings.' },
  { key: 'desserts', title: 'Desserts', description: 'Small sweet finishes.' },
  { key: 'ramadan', title: 'Ramadan meals', description: 'Suhoor and iftar ideas that sit alongside Ramadan Kitchen.' },
  { key: 'suhoor', title: 'Suhoor', description: 'Nourishing pre-dawn options.' },
  { key: 'iftar', title: 'Iftar', description: 'Warm dishes for opening the fast.' },
  { key: 'traditional-regional', title: 'Traditional regional meals', description: 'Home-style dishes from many kitchens, without assuming one cuisine.' },
];

export const seedRecipes: SeedRecipe[] = [
  r('olive-herb-eggs', 'Olive and herb eggs', 'Softly set eggs with olives, parsley and warm bread.', 'breakfast', 'Mediterranean', 5, 8, 2, ['vegetarian'], ['Egg', 'Gluten (bread)'], ['breakfast', 'quick-meals'],
    [{ name: 'Eggs', quantity: 4, unit: 'large' }, { name: 'Olives', quantity: 40, unit: 'g' }, { name: 'Parsley', quantity: 2, unit: 'tbsp' }, { name: 'Olive oil', quantity: 1, unit: 'tbsp' }, { name: 'Wholegrain bread', quantity: 4, unit: 'slices' }],
    ['Warm the olive oil in a non-stick pan.', 'Add olives and parsley for 30 seconds.', 'Pour in beaten eggs and stir gently until just set.', 'Serve with toasted bread.']),
  r('date-oat-bowl', 'Date and oat bowl', 'Creamy oats with chopped dates and walnuts.', 'breakfast', 'Universal', 5, 8, 2, ['vegetarian'], ['Gluten (oats)', 'Dairy', 'Tree nuts'], ['breakfast', 'quick-meals', 'healthy-ideas'],
    [{ name: 'Rolled oats', quantity: 100, unit: 'g' }, { name: 'Milk', quantity: 400, unit: 'ml' }, { name: 'Dates', quantity: 6, unit: 'whole' }, { name: 'Plain yoghurt', quantity: 100, unit: 'g' }, { name: 'Walnuts', quantity: 20, unit: 'g' }],
    ['Simmer oats and milk until creamy.', 'Stir in chopped dates and yoghurt.', 'Top with walnuts and serve warm.']),
  r('lentil-soup', 'Warm red lentil soup', 'A simple soup with cumin and lemon.', 'dinner', 'Middle Eastern', 10, 25, 4, ['vegan'], ['Celery (stock)'], ['budget-friendly', 'family-meals', 'ramadan', 'iftar'],
    [{ name: 'Red lentils', quantity: 200, unit: 'g' }, { name: 'Onion', quantity: 1, unit: 'whole' }, { name: 'Carrot', quantity: 1, unit: 'whole' }, { name: 'Cumin', quantity: 1, unit: 'tsp' }, { name: 'Vegetable stock', quantity: 1000, unit: 'ml' }, { name: 'Olive oil', quantity: 1, unit: 'tbsp' }, { name: 'Lemon', quantity: 1, unit: 'whole' }],
    ['Soften chopped onion and carrot in olive oil.', 'Add lentils, cumin and stock; simmer 20 minutes until tender.', 'Blend partly if desired, season and finish with lemon.']),
  r('chickpea-curry', 'Chickpea and spinach curry', 'A mild coconut curry with rice.', 'dinner', 'South Asian', 10, 25, 4, ['vegan'], ['Tree nuts (coconut)'], ['budget-friendly', 'family-meals'],
    [{ name: 'Cooked chickpeas', quantity: 400, unit: 'g' }, { name: 'Spinach', quantity: 200, unit: 'g' }, { name: 'Tomato', quantity: 3, unit: 'whole' }, { name: 'Onion', quantity: 1, unit: 'whole' }, { name: 'Coconut milk', quantity: 400, unit: 'ml' }, { name: 'Curry powder', quantity: 2, unit: 'tsp' }, { name: 'Basmati rice', quantity: 300, unit: 'g' }],
    ['Soften onion in a little oil.', 'Add tomatoes, curry powder and coconut milk; simmer 5 minutes.', 'Add chickpeas and spinach; cook until hot and wilted.', 'Serve with cooked rice.']),
  r('one-pot-chicken-rice', 'One-pot chicken and rice', 'Spiced rice with chicken thighs and carrots.', 'dinner', 'South Asian', 15, 35, 4, [], ['Celery (stock)'], ['family-meals', 'traditional-regional'],
    [{ name: 'Chicken thighs', quantity: 600, unit: 'g' }, { name: 'Basmati rice', quantity: 300, unit: 'g' }, { name: 'Onion', quantity: 1, unit: 'whole' }, { name: 'Carrot', quantity: 2, unit: 'whole' }, { name: 'Chicken stock', quantity: 600, unit: 'ml' }, { name: 'Cumin', quantity: 1, unit: 'tsp' }, { name: 'Coriander', quantity: 1, unit: 'tsp' }, { name: 'Turmeric', quantity: 1, unit: 'tsp' }],
    ['Brown chicken pieces in a deep pot.', 'Add onion and spices, then rice and stock.', 'Cover and cook until rice is tender and chicken reaches 75°C in the centre.']),
  r('hummus-vegetable-plate', 'Hummus and vegetable plate', 'A no-cook mezze plate for two.', 'lunch', 'Middle Eastern', 10, 0, 2, ['vegan'], ['Sesame (tahini)'], ['quick-meals', 'healthy-ideas'],
    [{ name: 'Cooked chickpeas', quantity: 250, unit: 'g' }, { name: 'Tahini', quantity: 2, unit: 'tbsp' }, { name: 'Lemon', quantity: 1, unit: 'whole' }, { name: 'Cucumber', quantity: 1, unit: 'whole' }, { name: 'Carrot', quantity: 2, unit: 'whole' }, { name: 'Flatbread', quantity: 2, unit: 'whole' }],
    ['Blend chickpeas, tahini and lemon juice with a splash of cold water.', 'Slice cucumber and carrot into sticks.', 'Serve hummus with vegetables and warm flatbread.']),
  r('tomato-pasta', 'Tomato and basil pasta', 'Pantry pasta with a gentle tomato sauce.', 'dinner', 'Italian', 5, 20, 2, ['vegan'], ['Gluten (pasta)'], ['quick-meals', 'budget-friendly'],
    [{ name: 'Pasta', quantity: 200, unit: 'g' }, { name: 'Tomato passata', quantity: 400, unit: 'g' }, { name: 'Onion', quantity: 1, unit: 'whole' }, { name: 'Garlic', quantity: 2, unit: 'clove' }, { name: 'Olive oil', quantity: 1, unit: 'tbsp' }, { name: 'Dried basil', quantity: 1, unit: 'tsp' }],
    ['Cook pasta in salted water until al dente.', 'Soften onion and garlic in olive oil, add passata and basil; simmer 10 minutes.', 'Toss pasta through the sauce and serve.']),
  r('roasted-vegetable-tray', 'Roasted vegetable tray', 'Seasonal vegetables roasted on one tray.', 'dinner', 'Universal', 10, 30, 4, ['vegan', 'gluten-free'], [], ['healthy-ideas', 'family-meals'],
    [{ name: 'Aubergine', quantity: 1, unit: 'whole' }, { name: 'Zucchini', quantity: 2, unit: 'whole' }, { name: 'Bell pepper', quantity: 2, unit: 'whole' }, { name: 'Cherry tomatoes', quantity: 250, unit: 'g' }, { name: 'Olive oil', quantity: 2, unit: 'tbsp' }, { name: 'Dried oregano', quantity: 1, unit: 'tsp' }],
    ['Heat oven to 200°C.', 'Cut vegetables into even chunks and toss with oil and oregano.', 'Roast 25–30 minutes until tender and lightly charred.']),
  r('overnight-oats', 'Overnight date oats', 'Prepare the night before for a calm morning.', 'breakfast', 'Universal', 5, 0, 2, ['vegetarian'], ['Gluten (oats)'], ['breakfast', 'quick-meals', 'suhoor'],
    [{ name: 'Rolled oats', quantity: 80, unit: 'g' }, { name: 'Milk', quantity: 250, unit: 'ml' }, { name: 'Dates', quantity: 4, unit: 'whole' }, { name: 'Cinnamon', quantity: 0.5, unit: 'tsp' }, { name: 'Pumpkin seeds', quantity: 20, unit: 'g' }],
    ['Mix oats, milk, chopped dates and cinnamon in a jar.', 'Cover and refrigerate overnight.', 'Top with pumpkin seeds before serving.']),
  r('shakshuka-pan', 'Simple shakshuka', 'Eggs poached in a spiced tomato sauce.', 'breakfast', 'North African', 10, 20, 2, ['vegetarian'], ['Egg'], ['breakfast', 'family-meals', 'traditional-regional'],
    [{ name: 'Eggs', quantity: 4, unit: 'large' }, { name: 'Tomato', quantity: 4, unit: 'whole' }, { name: 'Onion', quantity: 1, unit: 'whole' }, { name: 'Bell pepper', quantity: 1, unit: 'whole' }, { name: 'Cumin', quantity: 1, unit: 'tsp' }, { name: 'Paprika', quantity: 1, unit: 'tsp' }],
    ['Soften onion and pepper, add spices and chopped tomatoes; simmer 10 minutes.', 'Make wells and crack in the eggs.', 'Cover and cook until whites are set and yolks are cooked to preference (fully set for those who need it).']),
  r('rice-pudding', 'Cardamom rice pudding', 'A gentle milk pudding with pistachios.', 'dessert', 'Middle Eastern', 5, 30, 4, ['vegetarian'], ['Dairy', 'Tree nuts'], ['desserts', 'traditional-regional'],
    [{ name: 'Milk', quantity: 800, unit: 'ml' }, { name: 'Cooked short-grain rice', quantity: 200, unit: 'g' }, { name: 'Sugar', quantity: 40, unit: 'g' }, { name: 'Cardamom', quantity: 4, unit: 'pod' }, { name: 'Pistachios', quantity: 20, unit: 'g' }],
    ['Simmer milk with lightly crushed cardamom pods.', 'Add rice and sugar; cook gently until thick.', 'Chill and top with chopped pistachios.']),
  r('dates-yoghurt-cup', 'Dates and yoghurt cup', 'A no-cook iftar starter or snack.', 'snack', 'Universal', 5, 0, 2, ['vegetarian', 'gluten-free'], ['Dairy'], ['ramadan', 'iftar', 'quick-meals', 'suhoor'],
    [{ name: 'Dates', quantity: 4, unit: 'whole' }, { name: 'Plain yoghurt', quantity: 200, unit: 'g' }, { name: 'Cucumber', quantity: 0.5, unit: 'whole' }, { name: 'Mint', quantity: 4, unit: 'leaf' }],
    ['Spoon yoghurt into a cup.', 'Top with chopped dates, cucumber and mint.', 'Serve chilled.']),
  r('banana-pancakes', 'Banana oat pancakes', 'Small pancakes with banana and oats.', 'breakfast', 'Universal', 5, 15, 2, ['vegetarian'], ['Egg', 'Gluten (oats)'], ['breakfast', 'budget-friendly'],
    [{ name: 'Bananas', quantity: 2, unit: 'whole' }, { name: 'Eggs', quantity: 2, unit: 'large' }, { name: 'Rolled oats', quantity: 80, unit: 'g' }, { name: 'Cinnamon', quantity: 0.5, unit: 'tsp' }, { name: 'Cooking oil', quantity: 1, unit: 'tsp' }],
    ['Mash bananas and mix with eggs, oats and cinnamon.', 'Rest the batter for 5 minutes.', 'Cook small pancakes over medium heat until set and browned.']),
  r('mushroom-barley-soup', 'Mushroom and barley soup', 'A cosy soup with pearl barley.', 'lunch', 'Universal', 10, 35, 4, ['vegan'], ['Gluten (barley)'], ['budget-friendly', 'healthy-ideas'],
    [{ name: 'Pearl barley', quantity: 120, unit: 'g' }, { name: 'Mushrooms', quantity: 300, unit: 'g' }, { name: 'Carrot', quantity: 1, unit: 'whole' }, { name: 'Onion', quantity: 1, unit: 'whole' }, { name: 'Vegetable stock', quantity: 1000, unit: 'ml' }, { name: 'Parsley', quantity: 2, unit: 'tbsp' }],
    ['Soften onion and carrot in a little oil.', 'Add barley, mushrooms and stock.', 'Simmer until barley is tender; finish with parsley.']),
  r('lemon-mint-cooler', 'Lemon and mint cooler', 'A refreshing jug of lemon, mint and cold water.', 'snack', 'Universal', 5, 0, 4, ['vegan', 'gluten-free'], [], ['ramadan', 'iftar', 'budget-friendly', 'quick-meals'],
    [{ name: 'Lemons', quantity: 2, unit: 'whole' }, { name: 'Fresh mint', quantity: 10, unit: 'leaf' }, { name: 'Cold water', quantity: 1000, unit: 'ml' }, { name: 'Honey', quantity: 1, unit: 'tbsp' }],
    ['Slice lemons and lightly bruise mint.', 'Add to cold water with honey if desired.', 'Chill before serving.']),
  r('vegetable-skewers', 'Grilled vegetable skewers', 'Colourful skewers with flatbread.', 'dinner', 'Middle Eastern', 15, 15, 2, ['vegan'], ['Gluten (flatbread)'], ['healthy-ideas', 'quick-meals'],
    [{ name: 'Aubergine', quantity: 1, unit: 'whole' }, { name: 'Bell pepper', quantity: 1, unit: 'whole' }, { name: 'Cherry tomatoes', quantity: 150, unit: 'g' }, { name: 'Olive oil', quantity: 1, unit: 'tbsp' }, { name: 'Flatbread', quantity: 2, unit: 'whole' }],
    ['Cut vegetables into even chunks and thread onto skewers.', 'Brush with olive oil and grill or bake until tender.', 'Serve with warm flatbread.']),
  r('spinach-cheese-pastry', 'Spinach and cheese triangles', 'Simple baked pastries for sharing.', 'snack', 'Middle Eastern', 20, 20, 4, ['vegetarian'], ['Gluten', 'Dairy'], ['ramadan', 'iftar', 'family-meals'],
    [{ name: 'Filo pastry', quantity: 200, unit: 'g' }, { name: 'Spinach', quantity: 250, unit: 'g' }, { name: 'White cheese', quantity: 150, unit: 'g' }, { name: 'Onion', quantity: 1, unit: 'whole' }, { name: 'Olive oil', quantity: 1, unit: 'tbsp' }],
    ['Cook onion and spinach until dry; cool and mix with cheese.', 'Fill pastry triangles and place on a lined tray.', 'Bake at 200°C until golden and piping hot.']),
  r('date-almond-bites', 'Date and almond bites', 'No-bake bites with dates and ground almonds.', 'dessert', 'Universal', 15, 0, 4, ['vegan', 'gluten-free'], ['Tree nuts'], ['desserts', 'healthy-ideas', 'ramadan'],
    [{ name: 'Medjool dates', quantity: 200, unit: 'g' }, { name: 'Ground almonds', quantity: 100, unit: 'g' }, { name: 'Cocoa powder', quantity: 1, unit: 'tbsp' }, { name: 'Sesame seeds', quantity: 20, unit: 'g' }],
    ['Blend dates and almonds to a sticky paste.', 'Roll into small balls and coat in sesame seeds.', 'Chill for 20 minutes.']),
  r('fish-herb-tray', 'Herb baked fish', 'White fish baked with lemon and herbs.', 'dinner', 'Mediterranean', 10, 20, 2, ['gluten-free'], ['Fish'], ['healthy-ideas', 'quick-meals'],
    [{ name: 'White fish fillets', quantity: 2, unit: 'whole' }, { name: 'Lemon', quantity: 1, unit: 'whole' }, { name: 'Parsley', quantity: 2, unit: 'tbsp' }, { name: 'Olive oil', quantity: 1, unit: 'tbsp' }, { name: 'Potatoes', quantity: 400, unit: 'g' }],
    ['Heat oven to 200°C and slice potatoes thinly.', 'Place fish on a lined tray with potatoes, lemon and herbs.', 'Bake 18–20 minutes until fish flakes and is cooked through.']),
  r('fruit-platter', 'Fresh fruit platter', 'A light platter for any time of day.', 'snack', 'Universal', 10, 0, 4, ['vegan', 'gluten-free'], [], ['healthy-ideas', 'ramadan', 'iftar'],
    [{ name: 'Watermelon', quantity: 400, unit: 'g' }, { name: 'Grapes', quantity: 200, unit: 'g' }, { name: 'Orange', quantity: 2, unit: 'whole' }, { name: 'Apple', quantity: 2, unit: 'whole' }, { name: 'Lemon juice', quantity: 1, unit: 'tbsp' }],
    ['Wash and cut fruit into bite-sized pieces.', 'Arrange on a platter and toss apple with lemon juice.', 'Serve chilled.']),
  r('harissa-veg-stew', 'Spiced vegetable stew', 'A warming stew with chickpeas and carrots.', 'dinner', 'North African', 10, 30, 4, ['vegan'], [], ['budget-friendly', 'family-meals', 'traditional-regional'],
    [{ name: 'Cooked chickpeas', quantity: 300, unit: 'g' }, { name: 'Carrot', quantity: 2, unit: 'whole' }, { name: 'Potato', quantity: 2, unit: 'whole' }, { name: 'Tomato passata', quantity: 400, unit: 'g' }, { name: 'Cumin', quantity: 1, unit: 'tsp' }, { name: 'Coriander', quantity: 1, unit: 'tsp' }],
    ['Soften chopped vegetables in a little oil.', 'Add passata, spices and a splash of water; simmer 20 minutes.', 'Stir in chickpeas and cook until hot throughout.']),
  r('cheese-herb-flatbread', 'Cheese and herb flatbread', 'A quick toasted flatbread for tea time.', 'snack', 'Middle Eastern', 5, 10, 2, ['vegetarian'], ['Gluten', 'Dairy'], ['quick-meals', 'budget-friendly'],
    [{ name: 'Flatbread', quantity: 2, unit: 'whole' }, { name: 'White cheese', quantity: 100, unit: 'g' }, { name: 'Parsley', quantity: 2, unit: 'tbsp' }, { name: 'Olive oil', quantity: 1, unit: 'tsp' }],
    ['Heat oven to 180°C.', 'Top flatbread with cheese and parsley, drizzle with oil.', 'Bake until cheese melts and edges crisp.']),
  r('herbal-tea', 'Cardamom tea', 'Warm tea with cardamom and milk.', 'snack', 'South Asian', 2, 5, 2, ['vegetarian'], ['Dairy'], ['ramadan', 'suhoor', 'iftar', 'traditional-regional'],
    [{ name: 'Black tea', quantity: 1, unit: 'tsp' }, { name: 'Milk', quantity: 200, unit: 'ml' }, { name: 'Cardamom', quantity: 3, unit: 'pod' }, { name: 'Water', quantity: 200, unit: 'ml' }],
    ['Simmer water with crushed cardamom and tea.', 'Add milk and heat gently without boiling over.', 'Strain and serve warm.']),
];

/* -------------------------------------------------------- Packing templates ------------------------------------ */

export interface PackingTemplateSeed {
  key: string; title: string; description: string; category: string;
  items: Array<{ name: string; category: string; quantity: number; note?: string; assignment?: 'shared' | 'individual' }>;
}

export const packingTemplateSeeds: PackingTemplateSeed[] = [
  {
    key: 'weekend-trip', title: 'Weekend trip', description: 'Two nights away with the essentials.', category: 'general',
    items: [
      { name: 'Underwear', category: 'clothing', quantity: 3 }, { name: 'T-shirts', category: 'clothing', quantity: 2 },
      { name: 'Comfortable shoes', category: 'clothing', quantity: 1 }, { name: 'Toothbrush and toothpaste', category: 'personal_care', quantity: 1 },
      { name: 'Phone charger', category: 'electronics', quantity: 1 }, { name: 'ID or passport', category: 'travel_documents', quantity: 1 },
      { name: 'Reusable water bottle', category: 'outdoor', quantity: 1, assignment: 'shared' },
    ],
  },
  {
    key: 'international-travel', title: 'International travel', description: 'Documents, adapters and comfort for longer journeys.', category: 'travel',
    items: [
      { name: 'Passport', category: 'travel_documents', quantity: 1 }, { name: 'Visa documents (check official requirements)', category: 'travel_documents', quantity: 1 },
      { name: 'Travel insurance details', category: 'travel_documents', quantity: 1 }, { name: 'Universal power adapter', category: 'electronics', quantity: 1 },
      { name: 'Chargers and cables', category: 'electronics', quantity: 1 }, { name: 'Clothing for each day', category: 'clothing', quantity: 1 },
      { name: 'Light jacket', category: 'clothing', quantity: 1 }, { name: 'Personal medication (as advised by your clinician)', category: 'medication', quantity: 1 },
      { name: 'Travel-size toiletries', category: 'personal_care', quantity: 1 }, { name: 'Copies of booking references', category: 'travel_documents', quantity: 1 },
    ],
  },
  {
    key: 'beach-holiday', title: 'Beach holiday', description: 'Sun, sand and slow evenings.', category: 'travel',
    items: [
      { name: 'Sun hat', category: 'clothing', quantity: 1 }, { name: 'Sunscreen', category: 'personal_care', quantity: 1 },
      { name: 'Swimwear', category: 'clothing', quantity: 2 }, { name: 'Light cover-up', category: 'clothing', quantity: 1 },
      { name: 'Sandals', category: 'clothing', quantity: 1 }, { name: 'Beach towel', category: 'outdoor', quantity: 1, assignment: 'shared' },
      { name: 'Sunglasses', category: 'personal_care', quantity: 1 }, { name: 'Waterproof bag', category: 'electronics', quantity: 1 },
    ],
  },
  {
    key: 'family-trip', title: 'Family trip', description: 'Flexible checklist for travelling with family.', category: 'family',
    items: [
      { name: 'Snacks for the journey', category: 'children', quantity: 1, assignment: 'shared' }, { name: 'Wet wipes', category: 'personal_care', quantity: 1 },
      { name: 'Change of clothes for children', category: 'children', quantity: 2 }, { name: 'Comfort item or toy', category: 'children', quantity: 1 },
      { name: 'First aid basics', category: 'medication', quantity: 1, assignment: 'shared' }, { name: 'Travel documents for everyone', category: 'travel_documents', quantity: 1 },
      { name: 'Reusable cups', category: 'outdoor', quantity: 2 },
    ],
  },
  {
    key: 'umrah', title: 'Umrah packing template', description: 'User-editable packing checklist. Verify current guidance with official sources and your travel provider.', category: 'religious',
    items: [
      { name: 'Passport and visa documents', category: 'travel_documents', quantity: 1, note: 'Check official requirements' },
      { name: 'Ihram clothing or modest comfortable clothing', category: 'religious_items', quantity: 2, note: 'Follow current official guidance' },
      { name: 'Prayer mat', category: 'religious_items', quantity: 1 },
      { name: 'Small dua or dhikr booklet', category: 'religious_items', quantity: 1 },
      { name: 'Comfortable walking sandals', category: 'clothing', quantity: 1 },
      { name: 'Unscented toiletries', category: 'personal_care', quantity: 1, note: 'Confirm current ihram guidance' },
      { name: 'Personal medication with prescription copy', category: 'medication', quantity: 1, note: 'Ask your clinician' },
      { name: 'Refillable water bottle', category: 'outdoor', quantity: 1 },
      { name: 'Small bag for stones and essentials', category: 'outdoor', quantity: 1 },
    ],
  },
  {
    key: 'hajj', title: 'Hajj packing template', description: 'Editable checklist only. Requirements change; confirm with official Hajj authorities and your group.', category: 'religious',
    items: [
      { name: 'Passport and Hajj visa documents', category: 'travel_documents', quantity: 1, note: 'Verify with official authorities' },
      { name: 'Ihram clothing', category: 'religious_items', quantity: 2 },
      { name: 'Unscented soap and toiletries', category: 'personal_care', quantity: 1 },
      { name: 'Comfortable walking shoes', category: 'clothing', quantity: 1 },
      { name: 'Light sun umbrella', category: 'outdoor', quantity: 1 },
      { name: 'Electrolyte sachets (if advised by your clinician)', category: 'medication', quantity: 1 },
      { name: 'Personal medication and prescriptions', category: 'medication', quantity: 1 },
      { name: 'Prayer mat', category: 'religious_items', quantity: 1 },
      { name: 'Group contact card and emergency contacts', category: 'travel_documents', quantity: 1 },
      { name: 'Drawstring pouch for essentials', category: 'outdoor', quantity: 1 },
    ],
  },
  {
    key: 'business-travel', title: 'Business travel', description: 'Work trip essentials.', category: 'business',
    items: [
      { name: 'Laptop and charger', category: 'electronics', quantity: 1 }, { name: 'Work identification', category: 'travel_documents', quantity: 1 },
      { name: 'Smart casual outfit', category: 'clothing', quantity: 2 }, { name: 'Notebook and pen', category: 'electronics', quantity: 1 },
      { name: 'Presentation clicker', category: 'electronics', quantity: 1 }, { name: 'Travel adapter', category: 'electronics', quantity: 1 },
      { name: 'Toiletry kit', category: 'personal_care', quantity: 1 },
    ],
  },
];

/* -------------------------------------------------------- Date collections ------------------------------------- */

export interface DateCollectionSeed {
  key: string; title: string; description: string; category: string; coverKey: string; setting: 'indoor' | 'outdoor' | 'either'; longDistance: boolean;
  ideas: Array<{ title: string; description: string; durationMinutes: number; costCategory: 'free' | 'low' | 'moderate'; preparation: string }>;
}

export const dateCollectionSeeds: DateCollectionSeed[] = [
  {
    key: 'peaceful-evening-home', title: 'A peaceful evening at home', description: 'Slow, quiet time with no pressure to be productive.', category: 'at_home', coverKey: 'date:candlelit-table', setting: 'indoor', longDistance: false,
    ideas: [
      { title: 'Tea and no screens', description: 'Make a pot of tea and sit together with the phones in another room.', durationMinutes: 45, costCategory: 'free', preparation: 'Choose a tea; put phones away.' },
      { title: 'Cook a simple shared dinner', description: 'Split two easy tasks and eat at the table.', durationMinutes: 75, costCategory: 'low', preparation: 'Pick one recipe from the library.' },
      { title: 'Read aloud to each other', description: 'Take turns reading a chapter or a few pages.', durationMinutes: 30, costCategory: 'free', preparation: 'Pick a book you both like.' },
    ],
  },
  {
    key: 'weekend-adventure', title: 'A weekend adventure', description: 'A small outing with room to wander.', category: 'weekend', coverKey: 'date:road-trip-car', setting: 'outdoor', longDistance: false,
    ideas: [
      { title: 'Neighbourhood discovery walk', description: 'Choose a nearby area and walk without a strict plan.', durationMinutes: 90, costCategory: 'free', preparation: 'Check weather and wear comfortable shoes.' },
      { title: 'Market morning', description: 'Browse a farmers market and pick one treat to share.', durationMinutes: 120, costCategory: 'low', preparation: 'Bring a reusable bag.' },
      { title: 'Small town day trip', description: 'Pick a town within an hour and explore its streets and café.', durationMinutes: 300, costCategory: 'moderate', preparation: 'Check transport and opening times yourself.' },
    ],
  },
  {
    key: 'creative-afternoon', title: 'A creative afternoon', description: 'Make something imperfect together.', category: 'creative', coverKey: 'date:sketch-pads', setting: 'indoor', longDistance: false,
    ideas: [
      { title: 'Draw each other badly', description: 'Set a ten-minute timer and sketch portraits; laugh gently.', durationMinutes: 30, costCategory: 'free', preparation: 'Paper and pens.' },
      { title: 'Build a dream board collage', description: 'Cut or arrange images for one corner of your dream board.', durationMinutes: 60, costCategory: 'free', preparation: 'Open Our Dreams.' },
      { title: 'Write a six-word story', description: 'Each write a six-word story about your week.', durationMinutes: 20, costCategory: 'free', preparation: 'Two pieces of paper.' },
    ],
  },
  {
    key: 'meaningful-conversation', title: 'A meaningful conversation', description: 'A calm check-in without trying to fix everything.', category: 'meaningful', coverKey: 'date:three-tea-cups', setting: 'either', longDistance: true,
    ideas: [
      { title: 'Three good things', description: 'Share three small good things from the week.', durationMinutes: 20, costCategory: 'free', preparation: 'Find a quiet seat or call.' },
      { title: 'One thing I appreciate', description: 'Tell each other one specific thing you appreciated this week.', durationMinutes: 15, costCategory: 'free', preparation: '' },
      { title: 'Dreams check-in', description: 'Ask what each of you is looking forward to in the next year.', durationMinutes: 30, costCategory: 'free', preparation: '' },
    ],
  },
  {
    key: 'cooking-night', title: 'A cooking night', description: 'Choose one recipe and make it side by side.', category: 'cooking', coverKey: 'date:cooking-aprons', setting: 'indoor', longDistance: false,
    ideas: [
      { title: 'Make flatbread from scratch', description: 'Simple dough, shared rolling and warm bread.', durationMinutes: 75, costCategory: 'low', preparation: 'Check ingredients in the pantry.' },
      { title: 'Breakfast for dinner', description: 'Pancakes or shakshuka served in the evening.', durationMinutes: 45, costCategory: 'low', preparation: 'Pick a recipe from the library.' },
      { title: 'Dessert-only date', description: 'Make one small dessert together and share it.', durationMinutes: 50, costCategory: 'low', preparation: 'Add missing items to shopping list.' },
    ],
  },
  {
    key: 'budget-friendly-outing', title: 'A budget-friendly outing', description: 'Thoughtful time that costs little or nothing.', category: 'budget', coverKey: 'date:picnic-basket', setting: 'outdoor', longDistance: false,
    ideas: [
      { title: 'Sunset picnic', description: 'Bring a flask and a simple snack to a local green space.', durationMinutes: 90, costCategory: 'free', preparation: 'Check sunset time and weather.' },
      { title: 'Library date', description: 'Pick a book for each other and read side by side.', durationMinutes: 60, costCategory: 'free', preparation: 'Check library opening hours.' },
      { title: 'Home café', description: 'Make coffee at home and write a tiny menu together.', durationMinutes: 40, costCategory: 'free', preparation: 'Use what is in the pantry.' },
    ],
  },
  {
    key: 'sunrise-experience', title: 'A sunrise experience', description: 'An early, gentle start for a slow day.', category: 'outdoor', coverKey: 'date:sunrise-thermos', setting: 'outdoor', longDistance: false,
    ideas: [
      { title: 'Sunrise walk', description: 'Walk to a nearby viewpoint or park for sunrise.', durationMinutes: 75, costCategory: 'free', preparation: 'Check sunrise time and dress warmly.' },
      { title: 'Balcony breakfast', description: 'Eat breakfast outside before the day begins.', durationMinutes: 45, costCategory: 'low', preparation: 'Prep fruit or tea the night before.' },
      { title: 'Morning drive with a flask', description: 'Take tea in a flask to a quiet spot.', durationMinutes: 60, costCategory: 'low', preparation: 'Fill a flask and check road conditions.' },
    ],
  },
  {
    key: 'long-distance-virtual-date', title: 'A long-distance virtual date', description: 'Presence across distance.', category: 'long_distance', coverKey: 'date:virtual-call-screen', setting: 'indoor', longDistance: true,
    ideas: [
      { title: 'Cook the same meal on video', description: 'Choose one recipe and eat together over a call.', durationMinutes: 60, costCategory: 'low', preparation: 'Share the recipe and shopping items.' },
      { title: 'Virtual tea and postcards', description: 'Share tea while writing each other a short postcard.', durationMinutes: 30, costCategory: 'free', preparation: 'Have postcards ready.' },
      { title: 'Stream a shared playlist', description: 'Take turns choosing songs and tell each other why.', durationMinutes: 45, costCategory: 'free', preparation: 'Create a shared playlist.' },
    ],
  },
  {
    key: 'anniversary-celebration', title: 'An anniversary celebration', description: 'Mark the day in a way that feels like you.', category: 'anniversary', coverKey: 'date:anniversary-flowers', setting: 'either', longDistance: true,
    ideas: [
      { title: 'Read your story aloud', description: 'Look back at Our Story and share favourite entries.', durationMinutes: 40, costCategory: 'free', preparation: 'Open Our Memories timeline.' },
      { title: 'Home dinner with a handwritten menu', description: 'Cook a favourite meal and write a simple menu.', durationMinutes: 120, costCategory: 'low', preparation: 'Plan the menu and shopping list.' },
      { title: 'Make a keepsake card', description: 'Create a small card in Creative Studio.', durationMinutes: 45, costCategory: 'free', preparation: 'Open Creative Studio.' },
    ],
  },
  {
    key: 'technology-free-evening', title: 'A technology-free evening', description: 'A calm evening with notifications paused.', category: 'at_home', coverKey: 'date:lantern-walk', setting: 'indoor', longDistance: false,
    ideas: [
      { title: 'Board game hour', description: 'Play one game from your shelf.', durationMinutes: 60, costCategory: 'free', preparation: 'Pick a game.' },
      { title: 'Evening walk without phones', description: 'Leave phones at home and take a slow walk.', durationMinutes: 40, costCategory: 'free', preparation: 'Tell each other where you are going if needed for safety.' },
      { title: 'Puzzle and music', description: 'Do a puzzle together with an album playing.', durationMinutes: 60, costCategory: 'free', preparation: 'Choose music.' },
    ],
  },
  {
    key: 'shared-learning', title: 'A shared learning experience', description: 'Learn one small thing side by side.', category: 'meaningful', coverKey: 'date:library-cards', setting: 'either', longDistance: true,
    ideas: [
      { title: 'Learn ten phrases together', description: 'Pick a language and practise ten useful phrases.', durationMinutes: 30, costCategory: 'free', preparation: 'Choose a phrase list.' },
      { title: 'Watch a short documentary', description: 'Watch and discuss one thing you learned.', durationMinutes: 60, costCategory: 'free', preparation: 'Agree on a topic.' },
      { title: 'Read one chapter separately and discuss', description: 'Read a chapter then talk about it over tea.', durationMinutes: 75, costCategory: 'free', preparation: 'Pick a book.' },
    ],
  },
  {
    key: 'garden-afternoon', title: 'A garden afternoon', description: 'Green time at home or nearby.', category: 'outdoor', coverKey: 'date:plant-pots', setting: 'outdoor', longDistance: false,
    ideas: [
      { title: 'Repot a houseplant', description: 'Give one plant fresh soil and a tidy spot.', durationMinutes: 40, costCategory: 'low', preparation: 'Check if soil and a pot are needed.' },
      { title: 'Start a herb pot', description: 'Plant mint or parsley on a windowsill.', durationMinutes: 30, costCategory: 'low', preparation: 'Add soil and seeds to shopping list if needed.' },
      { title: 'Garden bench reading', description: 'Sit outside with tea and a book each.', durationMinutes: 45, costCategory: 'free', preparation: 'Make tea.' },
    ],
  },
];

/* -------------------------------------------------------- Travel & maintenance -------------------------------- */

export const travelPackingCategories = ['clothing', 'personal_care', 'electronics', 'travel_documents', 'medication', 'children', 'religious_items', 'outdoor', 'custom'] as const;

export const tripBudgetCategories = [
  { key: 'transportation', label: 'Transportation' }, { key: 'accommodation', label: 'Accommodation' },
  { key: 'food', label: 'Food' }, { key: 'activities', label: 'Activities' }, { key: 'shopping', label: 'Shopping' },
  { key: 'emergency', label: 'Emergency allowance' }, { key: 'other', label: 'Other' },
];

export const maintenanceTemplates = [
  { key: 'ac-service', title: 'Air conditioner service', category: 'hvac', recurrence: 'semi_annual', estimatedCostMinor: 12000 },
  { key: 'boiler-service', title: 'Boiler service', category: 'plumbing', recurrence: 'annual', estimatedCostMinor: 15000 },
  { key: 'smoke-alarm', title: 'Smoke alarm test', category: 'electrical', recurrence: 'monthly', estimatedCostMinor: 0 },
  { key: 'gutter-clean', title: 'Gutter clean', category: 'home_repair', recurrence: 'semi_annual', estimatedCostMinor: 8000 },
  { key: 'car-service', title: 'Vehicle service', category: 'vehicle', recurrence: 'annual', estimatedCostMinor: 25000 },
  { key: 'oil-change', title: 'Vehicle oil check', category: 'vehicle', recurrence: 'semi_annual', estimatedCostMinor: 6000 },
  { key: 'water-filter', title: 'Water filter replacement', category: 'appliance', recurrence: 'semi_annual', estimatedCostMinor: 5000 },
  { key: 'washing-machine', title: 'Washing machine clean', category: 'appliance', recurrence: 'quarterly', estimatedCostMinor: 2000 },
  { key: 'fridge-coil', title: 'Fridge coils dusting', category: 'appliance', recurrence: 'semi_annual', estimatedCostMinor: 0 },
  { key: 'garden-prune', title: 'Garden pruning', category: 'gardening', recurrence: 'seasonal', estimatedCostMinor: 7000 },
  { key: 'drain-check', title: 'Drain check', category: 'plumbing', recurrence: 'annual', estimatedCostMinor: 9000 },
  { key: 'electrical-check', title: 'Electrical safety check', category: 'electrical', recurrence: 'annual', estimatedCostMinor: 11000 },
];

export const familyPlanningTemplates = [
  { key: 'new-home', title: 'Moving into a new home', description: 'Address change, utilities, packing and first-week essentials.', items: ['Confirm move-in date and keys', 'Create moving budget', 'Book or arrange transport', 'Change address for mail and documents', 'Arrange utilities and internet', 'Pack an essentials box', 'Plan cleaning and handover'] },
  { key: 'relocation', title: 'Relocation', description: 'A flexible relocation checklist for a new city or country.', items: ['Research official residency requirements', 'Check moving budget and currency', 'List documents to renew or transfer', 'Plan temporary accommodation', 'Find healthcare and schools if relevant', 'Arrange transport for belongings', 'Prepare a settling-in checklist'] },
  { key: 'family-travel', title: 'Family travel', description: 'Plan documents, packing and a gentle itinerary.', items: ['Check official entry requirements', 'Create shared packing lists', 'Plan travel budget', 'Save booking references', 'Agree on rest days', 'Share emergency contacts'] },
  { key: 'education-planning', title: 'Education planning', description: 'Organise study or course plans and savings.', items: ['Define the learning goal', 'List application deadlines', 'Review costs and funding options', 'Create an education savings goal', 'Break study into weekly tasks'] },
  { key: 'family-preparation', title: 'Preparing for family life changes', description: 'An optional checklist for couples planning children or caregiving. Not medical guidance.', items: ['Review household budget changes', 'Plan flexible responsibilities', 'Identify support networks', 'Review home safety basics', 'Create a shared savings goal', 'Agree on rest and check-in time'] },
  { key: 'budget-change', title: 'Household budgeting changes', description: 'Adjust shared and personal budgets together.', items: ['Review last month expenses', 'Agree shared budget categories', 'Review recurring bills', 'Update savings contributions', 'Choose what stays private'] },
  { key: 'caregiving', title: 'Caregiving responsibilities', description: 'Coordinate visits, medication reminders and support with dignity and privacy.', items: ['List consented care responsibilities', 'Share emergency contacts where authorized', 'Plan visit schedule', 'Keep private records separate', 'Review support needs monthly'] },
  { key: 'custom-transition', title: 'Custom life transition', description: 'Start with a blank checklist for your own change.', items: ['Describe the change in your own words', 'List first three next steps', 'Add reminders', 'Review together weekly'] },
];

/* -------------------------------------------------------- Weekly review ---------------------------------------- */

export const weeklyReviewSections = [
  { key: 'events', title: 'Upcoming events', description: 'Review shared calendar events for next week.', optional: true },
  { key: 'responsibilities', title: 'Household responsibilities', description: 'Look at shared responsibilities and routines kindly.', optional: true },
  { key: 'meals', title: 'Plan meals', description: 'Choose a few meals and add missing groceries.', optional: true },
  { key: 'shopping', title: 'Shopping needs', description: 'Review the shared shopping list and pantry.', optional: true },
  { key: 'expenses', title: 'Upcoming shared expenses', description: 'Only shared financial items you both chose to share.', optional: true },
  { key: 'goals', title: 'Shared goals', description: 'Check in on shared goals and milestones.', optional: true },
  { key: 'time', title: 'Time together', description: 'Suggest a date or quiet moment for next week.', optional: true },
  { key: 'priorities', title: "Next week's priorities", description: 'Agree on a short, realistic list.', optional: true },
] as const;

export const lifeDashboardSections = [
  { key: 'schedule', title: "Today's shared schedule", module: 'calendar' },
  { key: 'appointments', title: 'Upcoming appointments', module: 'calendar' },
  { key: 'reminders', title: 'Important reminders', module: 'reminders' },
  { key: 'responsibilities', title: 'Household responsibilities', module: 'household' },
  { key: 'shopping', title: 'Shopping list preview', module: 'shopping' },
  { key: 'meal', title: "Today's meal plan", module: 'meals' },
  { key: 'date', title: 'Upcoming date plans', module: 'dates' },
  { key: 'savings', title: 'Savings goal highlights', module: 'savings' },
  { key: 'goals', title: 'Shared future goals', module: 'dreams' },
  { key: 'trips', title: 'Upcoming trips', module: 'travel' },
  { key: 'family', title: 'Important family events', module: 'family' },
  { key: 'weekly-review', title: 'Weekly planning shortcut', module: 'review' },
] as const;

/* -------------------------------------------------------- Dream board & goal templates ------------------------- */

export const dreamBoardTemplates = [
  { key: 'future-home', title: 'Future home', category: 'future_home', description: 'A calm board for the home you imagine.', palette: ['#286B68', '#FAF7EF', '#C5A46D'], layout: 'editorial_grid', coverKey: 'dream:future-home-board' },
  { key: 'travel-dreams', title: 'Travel dreams', category: 'travel', description: 'Places, journeys and slow mornings.', palette: ['#2F6F8F', '#E8F2F7', '#C1795A'], layout: 'masonry', coverKey: 'dream:travel-collage' },
  { key: 'family-hopes', title: 'Family hopes', category: 'family', description: 'Values and hopes for your family life.', palette: ['#8A6B55', '#F7EFE8', '#D4A373'], layout: 'editorial_grid', coverKey: 'dream:family-hopes' },
  { key: 'education', title: 'Education and growth', category: 'education', description: 'Courses, books and skills to explore.', palette: ['#4E5A68', '#EEF1F4', '#C5A46D'], layout: 'list_plus_images', coverKey: 'dream:education-vision' },
  { key: 'business', title: 'Business seed', category: 'business', description: 'Ideas, first customers and gentle steps.', palette: ['#1F6F5C', '#E4F2ED', '#C5A46D'], layout: 'masonry', coverKey: 'dream:business-seed' },
  { key: 'financial-freedom', title: 'Financial freedom', category: 'financial_independence', description: 'What steadiness means to you both.', palette: ['#8A6A3B', '#F8F1E3', '#286B68'], layout: 'editorial_grid', coverKey: 'dream:financial-freedom' },
  { key: 'pilgrimage', title: 'Hajj and Umrah', category: 'hajj_umrah', description: 'A practical and meaningful pilgrimage board with no merit claims.', palette: ['#25463C', '#FAF7EF', '#C5A46D'], layout: 'editorial_grid', coverKey: 'dream:pilgrimage-dream' },
  { key: 'slow-living', title: 'Slow living', category: 'lifestyle', description: 'Rituals, corners and seasons you want to welcome.', palette: ['#91B6A0', '#FAF7EF', '#C1795A'], layout: 'masonry', coverKey: 'dream:slow-living' },
];

export const savingsGoalSkins = [
  { key: 'house', title: 'A miniature house', description: 'Walls and a roof appear as you manually record progress.', illustrationKey: 'savings:half-built-home' },
  { key: 'suitcase', title: 'A travel suitcase', description: 'Decorative travel items fill the case as progress grows.', illustrationKey: 'savings:filled-suitcase' },
  { key: 'garden', title: 'A future garden', description: 'Flowers and paths grow with each recorded contribution.', illustrationKey: 'savings:future-garden' },
  { key: 'road', title: 'A road to the horizon', description: 'A gentle path marker moves toward the destination.', illustrationKey: 'savings:road-to-horizon' },
  { key: 'tree', title: 'A growing tree', description: 'Leaves appear as savings are recorded.', illustrationKey: 'savings:growing-tree' },
  { key: 'jar', title: 'A savings jar', description: 'A simple jar that fills with decorative tokens.', illustrationKey: 'savings:savings-jar' },
  { key: 'umrah', title: 'A pilgrimage fund', description: 'A suitcase and prayer mat represent practical planning only.', illustrationKey: 'savings:umrah-suitcase' },
  { key: 'hajj', title: 'A Hajj fund', description: 'Practical travel preparation only; no religious merit is implied.', illustrationKey: 'savings:hajj-bag' },
  { key: 'car', title: 'A family vehicle', description: 'A small car illustration fills in as savings are recorded.', illustrationKey: 'savings:family-car' },
  { key: 'education', title: 'Education fund', description: 'Books and a graduation cap reflect recorded progress.', illustrationKey: 'savings:education-cap' },
  { key: 'business', title: 'Business dream', description: 'A shopfront comes together brick by brick.', illustrationKey: 'savings:business-storefront' },
  { key: 'emergency', title: 'Emergency umbrella', description: 'A steady umbrella represents a rainy-day fund.', illustrationKey: 'savings:emergency-umbrella' },
];

export const budgetCategoryTemplates = [
  { key: 'housing', label: 'Housing' }, { key: 'groceries', label: 'Groceries' }, { key: 'utilities', label: 'Utilities' },
  { key: 'transportation', label: 'Transportation' }, { key: 'healthcare', label: 'Healthcare' }, { key: 'education', label: 'Education' },
  { key: 'dining', label: 'Dining' }, { key: 'entertainment', label: 'Entertainment' }, { key: 'travel', label: 'Travel' },
  { key: 'family', label: 'Family' }, { key: 'gifts', label: 'Gifts' }, { key: 'charity', label: 'Charity' },
  { key: 'subscriptions', label: 'Subscriptions' }, { key: 'household_purchases', label: 'Household purchases' }, { key: 'other', label: 'Other' },
];

export const expenseCategories = budgetCategoryTemplates;

export const decisionCriteriaTemplates = [
  { key: 'cost', label: 'Cost' }, { key: 'location', label: 'Location' }, { key: 'time', label: 'Time required' },
  { key: 'comfort', label: 'Comfort' }, { key: 'future', label: 'Fit with our future' }, { key: 'values', label: 'Values' },
];

/* -------------------------------------------------------- Planning room ---------------------------------------- */

export interface PlanningRoomObject {
  key: string;
  title: string;
  description: string;
  route: string;
  objectKey: string;
  actionKey: string;
  icon: string;
  position: number;
}

export const planningRoomObjects: PlanningRoomObject[] = [
  { key: 'large-calendar', title: 'Large wall calendar', description: 'Open the shared calendar.', route: '/future/calendar', objectKey: 'wall_calendar', actionKey: 'life_calendar', icon: 'calendar-outline', position: 0 },
  { key: 'planning-desk', title: 'Planning desk', description: 'Tasks, goals and decisions.', route: '/future/tasks', objectKey: 'planning_desk', actionKey: 'life_tasks', icon: 'create-outline', position: 1 },
  { key: 'dream-board', title: 'Dream board', description: 'Shared visual future planning.', route: '/future/dreams', objectKey: 'dream_board', actionKey: 'life_dreams', icon: 'sparkles-outline', position: 2 },
  { key: 'travel-map', title: 'Travel map', description: 'Open the travel planner.', route: '/future/travel', objectKey: 'travel_map', actionKey: 'life_travel', icon: 'map-outline', position: 3 },
  { key: 'noticeboard', title: 'Household noticeboard', description: 'Selected shared reminders only.', route: '/future/reminders', objectKey: 'noticeboard', actionKey: 'life_reminders', icon: 'pin-outline', position: 4 },
  { key: 'savings-shelf', title: 'Savings shelf', description: 'Explicitly selected shared savings goal.', route: '/future/savings', objectKey: 'savings_shelf', actionKey: 'life_savings', icon: 'trending-up-outline', position: 5 },
  { key: 'bookshelf', title: 'Planning bookshelf', description: 'Authorized documents and planning resources.', route: '/future/documents', objectKey: 'planning_bookshelf', actionKey: 'life_documents', icon: 'book-outline', position: 6 },
  { key: 'travel-trunk', title: 'Travel trunk', description: 'Trips, packing and itineraries.', route: '/future/travel', objectKey: 'travel_trunk', actionKey: 'life_travel_trunk', icon: 'briefcase-outline', position: 7 },
  { key: 'toolbox-cabinet', title: 'Toolbox cabinet', description: 'Home maintenance and inventory.', route: '/future/maintenance', objectKey: 'toolbox', actionKey: 'life_maintenance', icon: 'construct-outline', position: 8 },
  { key: 'armchair', title: 'Comfortable armchair', description: 'Weekly Life Review.', route: '/future/review', objectKey: 'armchair', actionKey: 'life_review', icon: 'reader-outline', position: 9 },
  { key: 'round-table', title: 'Round table', description: 'Decision Together.', route: '/future/decisions', objectKey: 'round_table', actionKey: 'life_decisions', icon: 'git-compare-outline', position: 10 },
  { key: 'tea-tray', title: 'Tea tray', description: 'Date planner.', route: '/future/dates', objectKey: 'tea_tray', actionKey: 'life_dates', icon: 'heart-outline', position: 11 },
  { key: 'floor-lamp', title: 'Warm floor lamp', description: 'Personalize the room lighting.', route: '/future/planning-room', objectKey: 'floor_lamp', actionKey: 'life_room_light', icon: 'bulb-outline', position: 12 },
  { key: 'potted-olive', title: 'Potted olive tree', description: 'Decorative object for the planning room.', route: '/future/planning-room', objectKey: 'potted_olive', actionKey: 'life_room_plant', icon: 'leaf-outline', position: 13 },
  { key: 'woven-rug', title: 'Woven rug', description: 'Decorative object for the planning room.', route: '/future/planning-room', objectKey: 'woven_rug', actionKey: 'life_room_rug', icon: 'grid-outline', position: 14 },
  { key: 'globe', title: 'Globe', description: 'Travel inspiration.', route: '/future/travel', objectKey: 'globe', actionKey: 'life_globe', icon: 'earth-outline', position: 15 },
  { key: 'stationery-tray', title: 'Stationery tray', description: 'Shared task quick capture.', route: '/future/tasks', objectKey: 'stationery_tray', actionKey: 'life_stationery', icon: 'pencil-outline', position: 16 },
  { key: 'weekend-cushion', title: 'Weekend cushion', description: 'Date planner ideas.', route: '/future/dates', objectKey: 'weekend_cushion', actionKey: 'life_dates_cushion', icon: 'sunny-outline', position: 17 },
  { key: 'framed-print', title: 'Framed print', description: 'Our shared memories timeline.', route: '/connect/timeline', objectKey: 'framed_print', actionKey: 'life_memories', icon: 'image-outline', position: 18 },
  { key: 'window-bench', title: 'Window bench', description: 'Monthly Life Review.', route: '/future/review', objectKey: 'window_bench', actionKey: 'life_monthly_review', icon: 'moon-outline', position: 19 },
];

/* -------------------------------------------------------- Planning templates (admin catalog) -------------------- */

export const planningTemplates = [
  ...householdRoutineTemplates.map((x) => ({ key: `routine:${x.key}`, category: 'routine', title: x.title, description: x.description })),
  ...packingTemplateSeeds.map((x) => ({ key: `packing:${x.key}`, category: 'packing', title: x.title, description: x.description })),
  ...dateCollectionSeeds.map((x) => ({ key: `date:${x.key}`, category: 'date_collection', title: x.title, description: x.description })),
  ...dreamBoardTemplates.map((x) => ({ key: `dream:${x.key}`, category: 'dream_board', title: x.title, description: x.description })),
  ...familyPlanningTemplates.map((x) => ({ key: `family:${x.key}`, category: 'family_planning', title: x.title, description: x.description })),
  ...maintenanceTemplates.slice(0, 4).map((x) => ({ key: `maintenance:${x.key}`, category: 'maintenance', title: x.title, description: `Suggested cadence: ${x.recurrence}` })),
  { key: 'review:weekly', category: 'weekly_review', title: 'Weekly Life Review', description: 'Eight optional sections for a gentle shared planning session.' },
].slice(0, 30);

export const ourLifePrivacySummary = {
  defaultVisibility: 'Private unless you explicitly share.',
  financialDefaults: 'Income, personal savings, individual debts, bank balances and private transactions are never automatically shared or aggregated for the spouse.',
  calendarDefaults: 'Personal, work, medical and sensitive events stay private unless explicitly shared by calendar, category or availability-only rule.',
  documents: 'Document metadata is private by default; sharing can be revoked. High-risk identity document uploads are disabled.',
  realtime: 'Realtime events carry ids and neutral statuses only; authorized REST reads apply visibility.',
  notifications: 'Lock-screen previews are neutral by default.',
  admin: 'Administrators manage templates and aggregate counts only; private couple records are never exposed.',
  analytics: 'Aggregate events only; never financial amounts, descriptions, calendar titles, document contents or addresses.',
};

/** Template catalog count sanity helper used by admin/tests. */
export function ourLifeTemplateCounts() {
  return {
    artwork: lifeArtworkAssets().length,
    artworkTargetsTotal: Object.values(artworkTargets).reduce((a, b) => a + b, 0),
    routines: householdRoutineTemplates.length,
    householdTaskTemplates: householdTaskTemplates.length,
    shoppingTemplates: shoppingTemplateSeeds.length,
    recipes: seedRecipes.length,
    recipeCollections: recipeCollections.length,
    packingTemplates: packingTemplateSeeds.length,
    dateCollections: dateCollectionSeeds.length,
    maintenanceTemplates: maintenanceTemplates.length,
    familyPlanningTemplates: familyPlanningTemplates.length,
    planningRoomObjects: planningRoomObjects.length,
    planningTemplates: planningTemplates.length,
  };
}
