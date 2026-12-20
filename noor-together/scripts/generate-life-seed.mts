// Deterministic generator for database/seeds/our_life.sql. Run: pnpm tsx noor-together/scripts/generate-life-seed.mts
import { writeFileSync } from 'node:fs';
import { URL } from 'node:url';
import {
  OUR_LIFE_ART_LICENSE, OUR_LIFE_ART_PROVENANCE, budgetCategoryTemplates, dateCollectionSeeds, dreamBoardTemplates,
  familyPlanningTemplates, householdCategories, householdRoutineTemplates, householdTaskTemplates, lifeArtworkAssets,
  lifeModuleDefinitions, maintenanceTemplates, packingTemplateSeeds, planningRoomObjects, planningTemplates, productDictionaryEntries,
  recipeCollections, savingsGoalSkins, seedRecipes, shoppingCategories, shoppingCategoryKeys, shoppingTemplateSeeds, weeklyReviewSections,
} from '../packages/life/src/index.ts';

const out: string[] = [];
const q = (value: string | number | null | undefined) => (value === null || value === undefined ? 'NULL' : typeof value === 'number' ? String(value) : `'${String(value).replaceAll("'", "''")}'`);
const json = (value: unknown) => q(JSON.stringify(value));
const now = 1_770_000_000_000;
const ins = (table: string, columns: string[], values: Array<string | number | null>, conflict = 'OR IGNORE') => {
  out.push(`INSERT ${conflict} INTO ${table} (${columns.join(',')}) VALUES (${values.map((v) => (typeof v === 'string' && v.startsWith('RAW:') ? v.slice(4) : q(v))).join(',')});`);
};

out.push('-- Phase 8 Our Life seed. Deterministic, idempotent, original NOOR content only. No personal/couple rows are seeded.');
out.push(`-- Provenance: ${OUR_LIFE_ART_PROVENANCE}. License: ${OUR_LIFE_ART_LICENSE}`);

/* Shopping categories & product dictionary */
shoppingCategoryKeys.forEach((key, i) => {
  const c = shoppingCategories[key];
  out.push(`INSERT INTO shopping_categories (key,label,color,icon,position) VALUES (${q(key)},${q(c.label)},${q(c.color)},${q(c.icon)},${i}) ON CONFLICT(key) DO UPDATE SET label=excluded.label,color=excluded.color,icon=excluded.icon,position=excluded.position;`);
});
for (const entry of productDictionaryEntries()) {
  out.push(`INSERT INTO product_dictionary (id,term,category,position) VALUES (${q(entry.id)},${q(entry.term)},${q(entry.category)},${entry.position}) ON CONFLICT(id) DO UPDATE SET term=excluded.term,category=excluded.category,position=excluded.position;`);
}

/* Shopping templates */
shoppingTemplateSeeds.forEach((tpl, ti) => {
  const tid = `tpl:${tpl.key}`;
  out.push(`INSERT INTO shopping_templates (id,couple_id,key,title,description,created_at,updated_at) VALUES (${q(tid)},NULL,${q(tpl.key)},${q(tpl.title)},${q('A reusable NOOR Together shopping template.')},${now},${now}) ON CONFLICT(id) DO UPDATE SET title=excluded.title,updated_at=excluded.updated_at;`);
  tpl.items.forEach((name, i) => {
    const cat = productDictionaryEntries().find((d) => d.term === name.toLowerCase())?.category ?? 'other';
    out.push(`INSERT OR IGNORE INTO shopping_template_items (id,template_id,name,category,position) VALUES (${q(`${tid}:${i}`)},${q(tid)},${q(name)},${q(cat)},${i});`);
  });
});

/* Expense categories */
budgetCategoryTemplates.forEach((c, i) => {
  out.push(`INSERT INTO expense_categories (id,couple_id,key,label,position,created_at) VALUES (${q(`expense-cat:${c.key}`)},NULL,${q(c.key)},${q(c.label)},${i},${now}) ON CONFLICT(id) DO UPDATE SET label=excluded.label,position=excluded.position;`);
});
householdCategories.forEach((c, i) => {
  out.push(`INSERT INTO life_household_categories (id,couple_id,key,label,position,created_at) VALUES (${q(`household-cat:${c.key}`)},NULL,${q(c.key)},${q(c.label)},${i},${now}) ON CONFLICT(id) DO UPDATE SET label=excluded.label,position=excluded.position;`);
});
const taskCats = ['general', 'home', 'family', 'finance', 'travel', 'planning', 'personal'];
taskCats.forEach((key, i) => {
  out.push(`INSERT INTO task_categories (id,couple_id,key,name,position,created_at) VALUES (${q(`task-cat:${key}`)},NULL,${q(key)},${q(key[0]!.toUpperCase() + key.slice(1))},${i},${now}) ON CONFLICT(id) DO UPDATE SET name=excluded.name;`);
});

/* Recipes */
recipeCollections.forEach((c, i) => {
  out.push(`INSERT INTO recipe_collections (key,title,description,cover_key,position) VALUES (${q(c.key)},${q(c.title)},${q(c.description)},${q(`food:${c.key}`)},${i}) ON CONFLICT(key) DO UPDATE SET title=excluded.title,description=excluded.description,position=excluded.position;`);
});
let recipePosition = 0;
for (const recipe of seedRecipes) {
  const id = `recipe:${recipe.key}`;
  out.push(`INSERT INTO recipes (id,couple_id,owner_id,key,title,description,cover_art_key,prep_minutes,cook_minutes,servings,cuisine,meal_slots,dietary_tags,allergens,source_attribution,visibility,status,version,created_at,updated_at) VALUES (${q(id)},NULL,NULL,${q(recipe.key)},${q(recipe.title)},${q(recipe.description)},${q(`food:${recipe.key}`)},${recipe.prepMinutes},${recipe.cookMinutes},${recipe.servings},${q(recipe.cuisine)},${json([recipe.meal])},${json(recipe.dietaryTags)},${json(recipe.allergens)},${q(recipe.sourceAttribution)},'system','published',1,${now},${now}) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,updated_at=excluded.updated_at;`);
  // Idempotent children: delete/reinsert seeded rows in generator output only for these deterministic ids.
  out.push(`DELETE FROM recipe_ingredients WHERE recipe_id=${q(id)};`);
  recipe.ingredients.forEach((ing, i) => {
    out.push(`INSERT INTO recipe_ingredients (id,recipe_id,name,quantity_milli,unit,note,category,position) VALUES (${q(`${id}:ing:${i}`)},${q(id)},${q(ing.name)},${Math.round(ing.quantity * 1000)},${q(ing.unit)},${q(ing.note ?? null)},NULL,${i});`);
  });
  out.push(`DELETE FROM recipe_steps WHERE recipe_id=${q(id)};`);
  recipe.steps.forEach((step, i) => {
    out.push(`INSERT INTO recipe_steps (id,recipe_id,position,instruction,timer_seconds) VALUES (${q(`${id}:step:${i}`)},${q(id)},${i},${q(step)},NULL);`);
  });
  for (const col of recipe.collections) {
    out.push(`INSERT OR IGNORE INTO recipe_collection_items (collection_key,recipe_id,position) VALUES (${q(col)},${q(id)},${recipePosition++});`);
  }
}

/* Date collections + new curated ideas added to existing date_ideas catalog */
let dateIdeaPosition = 5000;
for (const [ci, col] of dateCollectionSeeds.entries()) {
  out.push(`INSERT INTO life_date_collections (key,title,description,category,cover_key,setting,long_distance,position) VALUES (${q(col.key)},${q(col.title)},${q(col.description)},${q(col.category)},${q(col.coverKey)},${q(col.setting)},${col.longDistance ? 1 : 0},${ci}) ON CONFLICT(key) DO UPDATE SET title=excluded.title,description=excluded.description,cover_key=excluded.cover_key,position=excluded.position;`);
  col.ideas.forEach((idea, ii) => {
    const ideaId = `life-date:${col.key}:${ii}`;
    // Our Life curated collections live in the same date_ideas store, marked in_review so the legacy
    // Phase 4.1 catalog stays exactly at its 165 published ideas while Our Life collections read these rows.
    out.push(`INSERT INTO date_ideas (id,category,title,description,duration_minutes,cost_category,preparation,setting,long_distance,illustration_key,position,status,review_status,created_at,updated_at) VALUES (${q(ideaId)},${q(col.category)},${q(idea.title)},${q(idea.description)},${idea.durationMinutes},${q(idea.costCategory)},${q(idea.preparation)},${q(col.setting)},${col.longDistance ? 1 : 0},${q(col.coverKey)},${dateIdeaPosition++},'in_review','approved',${now},${now}) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,duration_minutes=excluded.duration_minutes,preparation=excluded.preparation,illustration_key=excluded.illustration_key,status='in_review',review_status='approved',updated_at=excluded.updated_at;`);
    out.push(`INSERT OR IGNORE INTO life_date_collection_items (collection_key,idea_id,position) VALUES (${q(col.key)},${q(ideaId)},${ii});`);
  });
}

/* Packing templates */
packingTemplateSeeds.forEach((tpl, ti) => {
  out.push(`INSERT INTO packing_templates (key,title,description,category,status,version,provenance,license,position) VALUES (${q(tpl.key)},${q(tpl.title)},${q(tpl.description)},${q(tpl.category)},'published',1,${q(OUR_LIFE_ART_PROVENANCE)},${q(OUR_LIFE_ART_LICENSE)},${ti}) ON CONFLICT(key) DO UPDATE SET title=excluded.title,description=excluded.description,category=excluded.category,position=excluded.position;`);
  out.push(`DELETE FROM packing_template_items WHERE template_key=${q(tpl.key)};`);
  tpl.items.forEach((item, ii) => {
    out.push(`INSERT INTO packing_template_items (id,template_key,name,category,quantity,note,assignment,position) VALUES (${q(`packing:${tpl.key}:${ii}`)},${q(tpl.key)},${q(item.name)},${q(item.category)},${item.quantity},${q(item.note ?? null)},${q(item.assignment ?? 'individual')},${ii});`);
  });
});

/* Dream board templates */
dreamBoardTemplates.forEach((tpl, i) => {
  out.push(`INSERT INTO dream_board_templates (key,title,category,description,palette,layout,cover_key,payload,status,version,provenance,license,position) VALUES (${q(tpl.key)},${q(tpl.title)},${q(tpl.category)},${q(tpl.description)},${json(tpl.palette)},${q(tpl.layout)},${q(tpl.coverKey)},${json({ elements: [] })},'published',1,${q(OUR_LIFE_ART_PROVENANCE)},${q(OUR_LIFE_ART_LICENSE)},${i}) ON CONFLICT(key) DO UPDATE SET title=excluded.title,description=excluded.description,palette=excluded.palette,layout=excluded.layout,cover_key=excluded.cover_key,position=excluded.position;`);
});

/* Family planning templates */
familyPlanningTemplates.forEach((tpl, i) => {
  out.push(`INSERT INTO family_planning_templates (key,title,description,items,status,version,provenance,license,position) VALUES (${q(tpl.key)},${q(tpl.title)},${q(tpl.description)},${json(tpl.items)},'published',1,${q(OUR_LIFE_ART_PROVENANCE)},${q(OUR_LIFE_ART_LICENSE)},${i}) ON CONFLICT(key) DO UPDATE SET title=excluded.title,description=excluded.description,items=excluded.items,position=excluded.position;`);
});

/* Weekly review, routine, maintenance and task templates in life_templates */
const templateMap = new Map<string, { category: string; title: string; description: string; payload: unknown }>();
for (const tpl of planningTemplates) templateMap.set(tpl.key, { category: tpl.category, title: tpl.title, description: tpl.description, payload: {} });
for (const r of householdRoutineTemplates) templateMap.set(`routine:${r.key}`, { category: 'routine', title: r.title, description: r.description, payload: r });
for (const [title, category, cadence] of householdTaskTemplates) templateMap.set(`household-task:${String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, { category: 'household_task', title: String(title), description: `Suggested cadence: ${String(cadence)}`, payload: { category, cadence } });
for (const m of maintenanceTemplates) templateMap.set(`maintenance:${m.key}`, { category: 'maintenance', title: m.title, description: `Suggested cadence: ${m.recurrence}`, payload: m });
for (const [i, [key, value]] of [...templateMap.entries()].entries()) {
  out.push(`INSERT INTO life_templates (key,category,title,description,payload,status,version,provenance,license,created_at,updated_at) VALUES (${q(key)},${q(value.category)},${q(value.title)},${q(value.description)},${json(value.payload)},'published',1,${q(OUR_LIFE_ART_PROVENANCE)},${q(OUR_LIFE_ART_LICENSE)},${now},${now}) ON CONFLICT(key) DO UPDATE SET category=excluded.category,title=excluded.title,description=excluded.description,payload=excluded.payload,updated_at=excluded.updated_at;`);
  void i;
}
out.push(`INSERT INTO weekly_review_templates (key,title,description,sections,status,version,provenance,license) VALUES ('weekly','Weekly Life Review','A gentle shared planning session with eight optional sections.',${json(weeklyReviewSections)},'published',1,${q(OUR_LIFE_ART_PROVENANCE)},${q(OUR_LIFE_ART_LICENSE)}) ON CONFLICT(key) DO UPDATE SET title=excluded.title,description=excluded.description,sections=excluded.sections;`);

/* Artwork metadata */
for (const asset of lifeArtworkAssets()) {
  out.push(`INSERT INTO life_artwork_assets (id,category,slug,name,art_key,status,provenance,license,position,created_at,updated_at) VALUES (${q(asset.id)},${q(asset.category)},${q(asset.slug)},${q(asset.name)},${q(asset.artKey)},'published',${q(asset.provenance)},${q(asset.license)},${asset.position},${now},${now}) ON CONFLICT(id) DO UPDATE SET category=excluded.category,slug=excluded.slug,name=excluded.name,art_key=excluded.art_key,provenance=excluded.provenance,license=excluded.license,position=excluded.position,updated_at=excluded.updated_at;`);
}

/* Virtual home & planning room interactions */
const homeActions: Array<{ object_key: string; action_key: string; label: string; description: string; route: string; illustration_key: string }> = [
  { object_key: 'wall_calendar', action_key: 'life_calendar', label: 'Open our calendar', description: 'Shared and private time, respectfully shared.', route: '/future/calendar', illustration_key: 'calendar' },
  { object_key: 'refrigerator', action_key: 'life_meals_shopping', label: 'Kitchen hub', description: 'Meal planning, shopping lists and pantry.', route: '/future/meals', illustration_key: 'food' },
  { object_key: 'kitchen_counter', action_key: 'life_recipes', label: 'Recipes & cooking', description: 'Browse recipes and start cooking mode.', route: '/future/recipes', illustration_key: 'food' },
  { object_key: 'writing_desk', action_key: 'life_tasks_goals', label: 'Tasks, goals & decisions', description: 'Plan shared tasks, dreams and choices.', route: '/future/tasks', illustration_key: 'planning' },
  { object_key: 'savings_jar', action_key: 'life_savings', label: 'Shared savings goal', description: 'Open an explicitly selected shared savings goal.', route: '/future/savings', illustration_key: 'savings' },
  { object_key: 'bookshelf', action_key: 'life_documents', label: 'Authorized documents', description: 'Important documents shared with you.', route: '/future/documents', illustration_key: 'documents' },
  { object_key: 'travel_suitcase', action_key: 'life_travel', label: 'Travel planning', description: 'Trips, itineraries and packing lists.', route: '/future/travel', illustration_key: 'travel' },
  { object_key: 'dining_table', action_key: 'life_weekly_review', label: 'Weekly Life Review', description: 'A gentle shared planning session.', route: '/future/review', illustration_key: 'review' },
  { object_key: 'noticeboard', action_key: 'life_noticeboard', label: 'Shared reminders', description: 'Selected shared reminders only.', route: '/future/reminders', illustration_key: 'reminder' },
  { object_key: 'dream_board', action_key: 'life_dream_board', label: 'Dream board', description: 'Our shared visual future planning.', route: '/future/dreams', illustration_key: 'dream' },
  { object_key: 'toolbox', action_key: 'life_maintenance', label: 'Home maintenance', description: 'Service history, reminders and inventory.', route: '/future/maintenance', illustration_key: 'maintenance' },
];
homeActions.forEach((a, i) => {
  out.push(`INSERT INTO home_object_actions (id,object_key,action_key,label,description,route,illustration_key,position,enabled) VALUES (${q(`life-home-${a.action_key}`)},${q(a.object_key)},${q(a.action_key)},${q(a.label)},${q(a.description)},${q(a.route)},${q(a.illustration_key)},${400 + i},1) ON CONFLICT(object_key,action_key) DO UPDATE SET label=excluded.label,description=excluded.description,route=excluded.route,illustration_key=excluded.illustration_key,position=excluded.position,enabled=1;`);
});
for (const obj of planningRoomObjects) {
  out.push(`INSERT INTO home_object_actions (id,object_key,action_key,label,description,route,illustration_key,position,enabled) VALUES (${q(`life-room-${obj.actionKey}`)},${q(obj.objectKey)},${q(obj.actionKey)},${q(obj.title)},${q(obj.description)},${q(obj.route)},${q(`room:${obj.key}`)},${420 + obj.position},1) ON CONFLICT(object_key,action_key) DO UPDATE SET label=excluded.label,description=excluded.description,route=excluded.route,illustration_key=excluded.illustration_key,position=excluded.position,enabled=1;`);
}

/* Savings illustration keys and module metadata recorded in admin settings */
out.push(`INSERT INTO life_admin_settings (key,value,updated_at) VALUES ('savings_skins',${json(savingsGoalSkins)},${now}) ON CONFLICT(key) DO UPDATE SET value=excluded.value;`);
out.push(`INSERT INTO life_admin_settings (key,value,updated_at) VALUES ('life_modules',${json(lifeModuleDefinitions.map(({ id, title, route, palette }) => ({ id, title, route, palette })))},${now}) ON CONFLICT(key) DO UPDATE SET value=excluded.value;`);
out.push(`INSERT INTO life_admin_settings (key,value,updated_at) VALUES ('savings_goal_illustrations',${json(savingsGoalSkins.map((s) => s.illustrationKey))},${now}) ON CONFLICT(key) DO UPDATE SET value=excluded.value;`);

const target = new URL('../database/seeds/our_life.sql', import.meta.url);
writeFileSync(target, `${out.join('\n')}\n`);
console.log(`Wrote ${out.length} statements to ${target.pathname}`);
