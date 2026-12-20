/**
 * Fetches the Phase 2 photography set (Pexels License) and produces optimized
 * WebP assets for the mobile app and the shared assets directory.
 *
 * Usage: node scripts/fetch-phase2-assets.mjs
 * Re-runs are idempotent. Set USE_LOCAL_ORIGINALS=1 to read from /tmp/sf-originals.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const mobileImages = join(root, 'apps', 'mobile', 'assets', 'images');
const originalsDir = '/tmp/sf-originals';
const useLocal = process.env.USE_LOCAL_ORIGINALS === '1';

const ASSETS = [
  // Fitness
  { key: 'fitness.hero', group: 'fitness/heroes', out: 'full-body-strength', pexels: 30284373, title: 'Man lifting weights in black gym attire', author: 'Foad Shariyati', w: 900, h: 1120 },
  { key: 'fitness.today', group: 'fitness/heroes', out: 'todays-workout', pexels: 30932855, title: 'Trail Runner in Mountainous Landscape', author: 'Alin Serban', w: 1200, h: 720 },
  { key: 'fitness.paywall', group: 'fitness/heroes', out: 'woman-hijab-strength', pexels: 7690850, title: 'Woman in Black Hijab Lifting Dumbbells', author: 'cottonbro studio', w: 900, h: 1120 },
  { key: 'workout.upper', group: 'fitness/strength', out: 'upper-body-power', pexels: 13916678, title: 'Man Doing Push-ups at the Gym', author: 'Arne Bogaerts', w: 720, h: 480 },
  { key: 'workout.lower', group: 'fitness/strength', out: 'lower-body-strength', pexels: 31849595, title: 'Athletic Man Lifting Dumbbell in Gym', author: 'Foad Shariyati', w: 720, h: 480 },
  { key: 'workout.core', group: 'fitness/strength', out: 'core-builder', pexels: 15144758, title: 'Man Doing a Push Up in a Gym', author: 'Krzysztof Biernat', w: 720, h: 480 },
  { key: 'workout.mobility', group: 'fitness/mobility', out: 'mobility-flow', pexels: 7670095, title: 'Woman Stretching on Yoga Mat', author: 'Polina Tankilevitch', w: 720, h: 480 },
  { key: 'workout.cardio', group: 'fitness/cardio', out: 'trail-runner', pexels: 33944102, title: 'Young Man Trail Running in Mountain Landscape', author: 'Stephen Leonardi', w: 720, h: 480 },
  { key: 'workout.home', group: 'fitness/home', out: 'home-workout', pexels: 8770666, title: 'Woman in Hijab during Workout with Dumbbells', author: 'Gustavo Fring', w: 720, h: 480 },
  { key: 'workout.women', group: 'fitness/women', out: 'core-plank', pexels: 4162487, title: 'Woman Doing a Plank', author: 'Ivan S', w: 720, h: 480 },
  // Nutrition
  { key: 'food.chicken_biryani', group: 'nutrition/lunch', out: 'chicken-biryani', pexels: 12737817, title: 'Top View of a Chicken Biryani Dish', author: 'dhiraj jain', w: 900, h: 900 },
  { key: 'food.chicken_mandi', group: 'nutrition/lunch', out: 'chicken-mandi', pexels: 12737656, title: 'Biryani Rice in a Bowl', author: 'dhiraj jain', w: 900, h: 900 },
  { key: 'food.rice_curry', group: 'nutrition/regional', out: 'spiced-rice-bowl', pexels: 29631417, title: 'Delicious Spicy Tandoori Chicken Biryani Bowl', author: 'Kunal Lakhotia', w: 900, h: 900 },
  { key: 'food.oats_dates', group: 'nutrition/breakfast', out: 'oats-dates', pexels: 7167847, title: 'Close-Up Shot of a Bowl of Delicious Oatmeal', author: 'eat kubba', w: 900, h: 900 },
  { key: 'food.greek_yogurt', group: 'nutrition/breakfast', out: 'greek-yogurt', pexels: 29516115, title: 'Delicious Greek Yogurt with Fresh Fruits and Honey', author: 'Enisa Halidi', w: 900, h: 900 },
  { key: 'food.eggs_avocado', group: 'nutrition/breakfast', out: 'eggs-avocado', pexels: 7936674, title: 'Avocado Toast Topped with Boiled Eggs', author: 'Nicola Barts', w: 900, h: 900 },
  { key: 'food.dates', group: 'nutrition/snacks', out: 'dates-bowl', pexels: 40209706, title: 'Bowl of Fresh Medjool Dates on Wooden Surface', author: 'Jahra Tasfia Reza', w: 900, h: 900 },
  { key: 'food.fruit_bowl', group: 'nutrition/snacks', out: 'fruit-bowl', pexels: 1546896, title: 'Assorted Fruits on Bowl', author: 'Josh Sorenson', w: 900, h: 900 },
  { key: 'food.grilled_salmon', group: 'nutrition/dinner', out: 'grilled-salmon', pexels: 30674445, title: 'Delicious Salmon with Rice and Vegetables', author: 'Oleksandr Plakhota', w: 900, h: 900 },
  { key: 'food.grilled_chicken', group: 'nutrition/dinner', out: 'grilled-chicken', pexels: 1247677, title: 'Grilled Chicken with Vegetables', author: 'Valeria Boltneva', w: 900, h: 900 },
  { key: 'food.chicken_salad', group: 'nutrition/dinner', out: 'chicken-salad', pexels: 27969809, title: 'A bowl of salad with chicken, vegetables and dressing', author: 'Valeria Boltneva', w: 900, h: 900 },
  { key: 'food.chicken_shawarma', group: 'nutrition/regional', out: 'chicken-shawarma', pexels: 28897047, title: 'Delicious Shawarma Wraps with Fresh Ingredients', author: 'Ahmed Kh. Jami', w: 900, h: 900 },
];

async function loadOriginal(item) {
  const local = join(originalsDir, `${item.pexels}.jpg`);
  if (useLocal && existsSync(local)) return readFileSync(local);
  const url = `https://images.pexels.com/photos/${item.pexels}/pexels-photo-${item.pexels}.jpeg?auto=compress&cs=tinysrgb&w=1600`;
  const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (SunnahFit asset build)' } });
  if (!response.ok) throw new Error(`Failed to fetch ${item.pexels}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

const manifest = [];
for (const item of ASSETS) {
  const rootDir = join(root, 'assets', item.group);
  const mobileDir = join(mobileImages, item.group.replace('nutrition/', 'food/'));
  mkdirSync(rootDir, { recursive: true });
  mkdirSync(mobileDir, { recursive: true });
  const buffer = await loadOriginal(item);
  const pipeline = sharp(buffer).rotate().resize(item.w, item.h, { fit: 'cover', position: 'attention', withoutEnlargement: false }).webp({ quality: 80, effort: 5 });
  const rootOut = join(rootDir, `${item.out}.webp`);
  const mobileOut = join(mobileDir, `${item.out}.webp`);
  await pipeline.clone().toFile(rootOut);
  await pipeline.clone().toFile(mobileOut);
  const meta = await sharp(rootOut).metadata();
  manifest.push({
    key: item.key,
    file: `assets/${item.group}/${item.out}.webp`,
    mobileFile: `apps/mobile/assets/images/${item.group.replace('nutrition/', 'food/')}/${item.out}.webp`,
    width: meta.width,
    height: meta.height,
    format: 'webp',
    bytes: (await import('node:fs')).statSync(rootOut).size,
    source: {
      provider: 'Pexels',
      id: item.pexels,
      title: item.title,
      author: item.author,
      page: `https://www.pexels.com/photo/${item.pexels}/`,
      imageUrl: `https://images.pexels.com/photos/${item.pexels}/pexels-photo-${item.pexels}.jpeg`,
      license: 'Pexels License (free for commercial and non-commercial use, modification permitted, attribution not required)',
      licenseUrl: 'https://www.pexels.com/license/',
    },
    usage: 'Decorative UI photography. Individuals depicted are models and do not endorse Sunnah Fit. Nutrition values are demonstration estimates independent of the photographs.',
  });
  console.log(`processed ${item.key} -> ${item.w}x${item.h} webp`);
}

writeFileSync(
  join(root, 'assets', 'ASSET_MANIFEST.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), photographyLicense: 'Pexels License', assets: manifest }, null, 2),
);

const credits = [
  '# Photography credits',
  '',
  'All photographs below are downloaded locally (never hotlinked) and optimized to WebP. They are used under the [Pexels License](https://www.pexels.com/license/): free to use and modify, including commercially; attribution is not required but is recorded here as a courtesy.',
  '',
  'The people shown are models and do not endorse Sunnah Fit. Nutrition values shown in the app are demonstration estimates independent of the photographs.',
  '',
  '| Local asset | Title | Photographer | Source |',
  '| --- | --- | --- | --- |',
  ...manifest.map((m) => `| \`${m.file}\` | ${m.source.title} | ${m.source.author} | [Pexels #${m.source.id}](${m.source.page}) |`),
  '',
  'Brand symbols, illustrations, UI graphics and icons are original Sunnah Fit / SynapX work.',
  '',
].join('\n');
writeFileSync(join(root, 'assets', 'PHOTO_CREDITS.md'), credits);
console.log(`done: ${manifest.length} assets`);
