/**
 * Generates database/seeds/intelligent_life.sql deterministically from the @noor-together/life
 * catalogs. Run: pnpm --filter @noor-together/life exec tsx ../../scripts/generate-intelligent-life-seed.mts
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  automationTemplates, automationTriggers, autopilotTemplates, celebrationTemplates, celebrationTypes,
  financialCalculatorDefinitions, intelligentLifeArtworkAssets, planningRoomV2Objects, planningTemplateCatalog,
  projectTemplates, unitDefinitions, ingredientDensities, PROJECT_TEMPLATE_PROVENANCE, PROJECT_TEMPLATE_LICENSE,
  PLANNING_TEMPLATE_PROVENANCE, PLANNING_TEMPLATE_LICENSE, movingHomeTemplate,
} from '../packages/life/src/index';

const here = dirname(fileURLToPath(import.meta.url));
const SEED_TIME = 1770000000000;

function sql(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  return `'${String(value).replace(/'/g, "''")}'`;
}
const lines: string[] = [];
const push = (s: string) => lines.push(s);

push('-- Phase 8.1 Intelligent Life deterministic seed. Original NOOR Together content only.');
push('-- Idempotent (ON CONFLICT). No personal, couple, financial or private rows are seeded.');
push(`-- Provenance: ${PLANNING_TEMPLATE_PROVENANCE}. License: ${PLANNING_TEMPLATE_LICENSE}.`);

// Automation triggers
for (const t of automationTriggers) {
  push(`INSERT INTO automation_triggers (key,event_type,category,title,description,config_schema,required_permission,owner_only_private,sensitive,status,version,provenance,license,created_at,updated_at) VALUES (${[
    sql(t.key), sql(t.eventType), sql(t.category), sql(t.title), sql(t.description), sql(JSON.stringify(t.configSchema)), sql(t.requiredPermission), t.ownerOnlyPrivate, t.sensitive, sql('published'), 1,
    sql('Original NOOR Together automation trigger registry'), sql('NOOR Together original work license v1'), SEED_TIME, SEED_TIME,
  ].join(',')}) ON CONFLICT(key) DO UPDATE SET event_type=excluded.event_type,category=excluded.category,title=excluded.title,description=excluded.description,config_schema=excluded.config_schema,required_permission=excluded.required_permission,owner_only_private=excluded.owner_only_private,sensitive=excluded.sensitive,updated_at=excluded.updated_at;`);
}

// Automation templates
for (const t of automationTemplates) {
  push(`INSERT INTO automation_templates (key,category,title,description,scope_suggestion,trigger_type,trigger_config,conditions,actions,execution_policy,art_key,status,version,provenance,license,created_at,updated_at) VALUES (${[
    sql(t.key), sql(t.category), sql(t.title), sql(t.description), sql(t.scopeSuggestion), sql(t.trigger.type), sql(JSON.stringify(t.trigger.config)), sql(t.conditions ? JSON.stringify(t.conditions) : null), sql(JSON.stringify(t.actions)), sql(JSON.stringify(t.executionPolicy)), sql(t.artKey), sql('published'), 1,
    sql('Original NOOR Together automation template'), sql('NOOR Together original work license v1'), SEED_TIME, SEED_TIME,
  ].join(',')}) ON CONFLICT(key) DO UPDATE SET category=excluded.category,title=excluded.title,description=excluded.description,scope_suggestion=excluded.scope_suggestion,trigger_type=excluded.trigger_type,trigger_config=excluded.trigger_config,conditions=excluded.conditions,actions=excluded.actions,execution_policy=excluded.execution_policy,art_key=excluded.art_key,updated_at=excluded.updated_at;`);
}

// Autopilot / household routine templates
for (const r of autopilotTemplates) {
  push(`INSERT INTO household_routine_templates (key,title,description,area,cadence,weekday,suggested_time,items,automation_template_keys,seasonal,status,version,provenance,license,created_at,updated_at) VALUES (${[
    sql(r.key), sql(r.title), sql(r.description), sql(r.area), sql(r.cadence), sql(r.weekday ?? null), sql(r.suggestedTime), sql(JSON.stringify(r.items)), sql(JSON.stringify(r.automationTemplateKeys)), sql(r.seasonal ?? null), sql('published'), 1,
    sql('Original NOOR Together household autopilot template'), sql('NOOR Together original work license v1'), SEED_TIME, SEED_TIME,
  ].join(',')}) ON CONFLICT(key) DO UPDATE SET title=excluded.title,description=excluded.description,area=excluded.area,cadence=excluded.cadence,weekday=excluded.weekday,suggested_time=excluded.suggested_time,items=excluded.items,automation_template_keys=excluded.automation_template_keys,seasonal=excluded.seasonal,updated_at=excluded.updated_at;`);
}

// Ingredient dictionary + unit conversions
const ingredientSeeds: Array<{ name: string; category: string; unit: string; density?: number; aliases?: string[] }> = [
  { name: 'Water', category: 'beverages', unit: 'ml', density: 1, aliases: ['water'] }, { name: 'Milk', category: 'dairy', unit: 'ml', density: 1.03, aliases: ['milk'] },
  { name: 'Olive oil', category: 'pantry', unit: 'ml', density: 0.915, aliases: ['olive oil', 'oil'] }, { name: 'Flour', category: 'pantry', unit: 'g', density: 0.53, aliases: ['flour', 'plain flour', 'wheat flour'] },
  { name: 'Sugar', category: 'pantry', unit: 'g', density: 0.85, aliases: ['sugar', 'white sugar'] }, { name: 'Honey', category: 'pantry', unit: 'g', density: 1.42, aliases: ['honey'] },
  { name: 'Rice', category: 'pantry', unit: 'g', aliases: ['rice', 'basmati rice'] }, { name: 'Lentils', category: 'pantry', unit: 'g', aliases: ['lentils', 'red lentils'] },
  { name: 'Chickpeas', category: 'pantry', unit: 'g', aliases: ['chickpeas', 'chickpea'] }, { name: 'Pasta', category: 'pantry', unit: 'g', aliases: ['pasta', 'spaghetti', 'penne'] },
  { name: 'Onion', category: 'vegetables', unit: 'piece', aliases: ['onion', 'onions'] }, { name: 'Tomato', category: 'vegetables', unit: 'piece', aliases: ['tomato', 'tomatoes'] },
  { name: 'Garlic', category: 'vegetables', unit: 'piece', aliases: ['garlic', 'garlic clove'] }, { name: 'Carrot', category: 'vegetables', unit: 'piece', aliases: ['carrot', 'carrots'] },
  { name: 'Potato', category: 'vegetables', unit: 'piece', aliases: ['potato', 'potatoes'] }, { name: 'Cucumber', category: 'vegetables', unit: 'piece', aliases: ['cucumber'] },
  { name: 'Spinach', category: 'vegetables', unit: 'g', aliases: ['spinach'] }, { name: 'Tomato sauce', category: 'pantry', unit: 'ml', density: 1.05, aliases: ['tomato sauce', 'passata'] },
  { name: 'Yoghurt', category: 'dairy', unit: 'g', density: 1.03, aliases: ['yoghurt', 'yogurt'] }, { name: 'Eggs', category: 'meat_seafood', unit: 'piece', aliases: ['egg', 'eggs'] },
  { name: 'Chicken', category: 'meat_seafood', unit: 'g', aliases: ['chicken', 'chicken breast'] }, { name: 'Fish', category: 'meat_seafood', unit: 'g', aliases: ['fish', 'salmon', 'white fish'] },
  { name: 'Dates', category: 'fruits', unit: 'g', aliases: ['dates', 'medjool dates'] }, { name: 'Bananas', category: 'fruits', unit: 'piece', aliases: ['banana', 'bananas'] },
  { name: 'Apples', category: 'fruits', unit: 'piece', aliases: ['apple', 'apples'] }, { name: 'Lemons', category: 'fruits', unit: 'piece', aliases: ['lemon', 'lemons'] },
  { name: 'Bread', category: 'bakery', unit: 'piece', aliases: ['bread', 'loaf'] }, { name: 'Oats', category: 'pantry', unit: 'g', aliases: ['oats', 'rolled oats'] },
  { name: 'Cumin', category: 'pantry', unit: 'tsp', aliases: ['cumin', 'ground cumin'] }, { name: 'Coriander', category: 'vegetables', unit: 'g', aliases: ['coriander', 'cilantro'] },
  { name: 'Mint', category: 'vegetables', unit: 'g', aliases: ['mint', 'fresh mint'] }, { name: 'Butter', category: 'dairy', unit: 'g', aliases: ['butter'] },
  { name: 'Cheese', category: 'dairy', unit: 'g', aliases: ['cheese', 'cheddar'] }, { name: 'Tahini', category: 'pantry', unit: 'g', aliases: ['tahini'] },
  { name: 'Almonds', category: 'pantry', unit: 'g', aliases: ['almonds', 'almond'] }, { name: 'Coconut milk', category: 'pantry', unit: 'ml', density: 0.98, aliases: ['coconut milk'] },
  { name: 'Salt', category: 'pantry', unit: 'tsp', aliases: ['salt'] }, { name: 'Black pepper', category: 'pantry', unit: 'tsp', aliases: ['pepper', 'black pepper'] },
  { name: 'Paprika', category: 'pantry', unit: 'tsp', aliases: ['paprika'] }, { name: 'Cinnamon', category: 'pantry', unit: 'tsp', aliases: ['cinnamon'] },
];
let iPos = 0;
for (const ing of ingredientSeeds) {
  const id = `ing:${ing.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  push(`INSERT INTO ingredient_dictionary (id,name,normalized_name,category,default_unit,density_g_per_ml,aliases,notes,status,provenance,license,created_at,updated_at) VALUES (${[
    sql(id), sql(ing.name), sql(ing.name.toLowerCase()), sql(ing.category), sql(ing.unit), sql(ing.density ?? null), sql(JSON.stringify(ing.aliases ?? [])), sql('Reference entry for deterministic grocery planning; verify packaging for allergens.'), sql('published'),
    sql('Original NOOR Together ingredient dictionary'), sql('NOOR Together original work license v1'), SEED_TIME, SEED_TIME,
  ].join(',')}) ON CONFLICT(id) DO UPDATE SET name=excluded.name,normalized_name=excluded.normalized_name,category=excluded.category,default_unit=excluded.default_unit,density_g_per_ml=excluded.density_g_per_ml,aliases=excluded.aliases,updated_at=excluded.updated_at;`);
  iPos++;
}
// Unit conversion metadata rows.
const conversionSeeds: Array<{ from: string; to: string; factor: string; dimension: string; ingredient?: string; note?: string }> = [
  { from: 'kg', to: 'g', factor: '1000', dimension: 'mass' }, { from: 'g', to: 'mg', factor: '1000', dimension: 'mass' },
  { from: 'l', to: 'ml', factor: '1000', dimension: 'volume' }, { from: 'tbsp', to: 'tsp', factor: '3', dimension: 'volume', note: '1 tbsp = 15 ml; 1 tsp = 5 ml' },
  { from: 'cup', to: 'ml', factor: '240', dimension: 'volume', note: 'Standard kitchen cup 240 ml; verify your own measures.' },
  { from: 'cup', to: 'tbsp', factor: '16', dimension: 'volume' }, { from: 'dozen', to: 'piece', factor: '12', dimension: 'count' },
  ...Object.entries(ingredientDensities).map(([name, density]) => ({ from: 'g', to: 'ml', factor: String(density), dimension: 'mass' as const, ingredient: name, note: 'Ingredient-specific density (g per ml) used only when density conversion is allowed.' })),
  ...['water', 'milk', 'olive oil', 'flour', 'sugar', 'honey', 'tomato sauce', 'yoghurt', 'yogurt'].map((name) => ({ from: 'ml', to: 'g', factor: String(ingredientDensities[name]!), dimension: 'volume' as const, ingredient: name, note: 'Reverse density conversion for the same ingredient.' })),
];
let cPos = 0;
for (const c of conversionSeeds) {
  const id = `conv:${c.from}:${c.to}:${c.ingredient ?? 'generic'}`;
  push(`INSERT INTO ingredient_unit_conversions (id,from_unit,to_unit,factor,dimension,ingredient_name,source,note,created_at) VALUES (${[
    sql(id), sql(c.from), sql(c.to), sql(c.factor), sql(c.dimension), sql(c.ingredient ?? null), sql('standard_kitchen_reference'), sql(c.note ?? null), SEED_TIME,
  ].join(',')}) ON CONFLICT(id) DO UPDATE SET factor=excluded.factor,dimension=excluded.dimension,source=excluded.source,note=excluded.note;`);
  cPos++;
}

// Calculator definitions
for (const def of financialCalculatorDefinitions) {
  push(`INSERT INTO financial_calculator_definitions (key,title,description,input_schema,status,version,provenance,license,updated_at) VALUES (${[
    sql(def.key), sql(def.title), sql(def.description), sql(JSON.stringify({ note: 'Educational calculator; inputs validated by the API.' })), sql('published'), 1, sql('Original NOOR Together educational calculator'), sql('NOOR Together original work license v1'), SEED_TIME,
  ].join(',')}) ON CONFLICT(key) DO UPDATE SET title=excluded.title,description=excluded.description,input_schema=excluded.input_schema,updated_at=excluded.updated_at;`);
}

// Project templates (moving + others)
for (const p of projectTemplates) {
  push(`INSERT INTO project_templates (key,category,title,description,cover_art_key,payload,version,status,provenance,license,created_at,updated_at) VALUES (${[
    sql(p.key), sql(p.category), sql(p.title), sql(p.description), sql(p.coverArtKey), sql(JSON.stringify(p)), p.version, sql('published'), sql(PROJECT_TEMPLATE_PROVENANCE), sql(PROJECT_TEMPLATE_LICENSE), SEED_TIME, SEED_TIME,
  ].join(',')}) ON CONFLICT(key) DO UPDATE SET category=excluded.category,title=excluded.title,description=excluded.description,cover_art_key=excluded.cover_art_key,payload=excluded.payload,version=excluded.version,updated_at=excluded.updated_at;`);
}

// Celebration templates
for (const c of celebrationTemplates) {
  push(`INSERT INTO celebration_templates (key,type,title,description,cover_art_key,payload,status,version,provenance,license,created_at,updated_at) VALUES (${[
    sql(c.key), sql(c.type), sql(c.title), sql(c.description), sql(c.coverArtKey), sql(JSON.stringify(c)), sql('published'), 1, sql('Original NOOR Together celebration template'), sql('NOOR Together original work license v1'), SEED_TIME, SEED_TIME,
  ].join(',')}) ON CONFLICT(key) DO UPDATE SET type=excluded.type,title=excluded.title,description=excluded.description,cover_art_key=excluded.cover_art_key,payload=excluded.payload,updated_at=excluded.updated_at;`);
}
// Ensure all celebration types appear in templates (custom covers extra types).
if (celebrationTemplates.length < celebrationTypes.length) throw new Error('Missing celebration type template');

// Planning templates + versions
const DEFAULT_MODULES = ['tasks', 'milestones', 'categories', 'checklists', 'automation', 'budget', 'reminders'];
for (const t of planningTemplateCatalog) {
  const payload = JSON.stringify({ key: t.key, category: t.category, title: t.title, description: t.description, coverArtKey: t.coverArtKey, durationDays: t.durationDays, projectTemplateKey: t.projectTemplateKey ?? null, notices: t.notices });
  const modules = JSON.stringify(t.modules);
  push(`INSERT INTO planning_templates (key,category,title,description,duration_days,cover_art_key,payload,modules,version,status,religious_guidance_review_required,provenance,license,created_at,updated_at) VALUES (${[
    sql(t.key), sql(t.category), sql(t.title), sql(t.description), t.durationDays, sql(t.coverArtKey), sql(payload), sql(modules), t.version, sql('published'), t.religiousGuidanceReviewRequired ? 1 : 0, sql(t.provenance), sql(t.license), SEED_TIME, SEED_TIME,
  ].join(',')}) ON CONFLICT(key) DO UPDATE SET category=excluded.category,title=excluded.title,description=excluded.description,duration_days=excluded.duration_days,cover_art_key=excluded.cover_art_key,payload=excluded.payload,modules=excluded.modules,version=excluded.version,religious_guidance_review_required=excluded.religious_guidance_review_required,updated_at=excluded.updated_at;`);
  push(`INSERT INTO planning_template_versions (id,template_key,version,payload,modules,note,created_by,created_at) VALUES (${[
    sql(`plan-ver:${t.key}:v${t.version}`), sql(t.key), t.version, sql(payload), sql(modules), sql('Initial published version'), sql(null), SEED_TIME,
  ].join(',')}) ON CONFLICT(template_key, version) DO UPDATE SET payload=excluded.payload,modules=excluded.modules;`);
}

// Phase 8.1 artwork metadata (390 original entries)
for (const a of intelligentLifeArtworkAssets()) {
  push(`INSERT INTO life_artwork_assets (id,category,slug,name,art_key,status,provenance,license,position,created_at,updated_at) VALUES (${[
    sql(a.id), sql(a.category), sql(a.slug), sql(a.name), sql(a.artKey), sql('published'), sql(a.provenance), sql(a.license), a.position, SEED_TIME, SEED_TIME,
  ].join(',')}) ON CONFLICT(id) DO UPDATE SET category=excluded.category,slug=excluded.slug,name=excluded.name,art_key=excluded.art_key,status='published',provenance=excluded.provenance,license=excluded.license,position=excluded.position,updated_at=excluded.updated_at;`);
}

// Planning Room 2.0 interactive objects in the existing home_object_actions registry.
let objPos = 500;
for (const o of planningRoomV2Objects) {
  push(`INSERT INTO home_object_actions (id,object_key,action_key,label,description,route,illustration_key,position,enabled) VALUES (${[
    sql(`life81-home-${o.actionKey}`), sql(o.objectKey), sql(o.actionKey), sql(o.title), sql(o.description), sql(o.route), sql(`room_objects:${o.key}`), objPos++, 1,
  ].join(',')}) ON CONFLICT(object_key, action_key) DO UPDATE SET label=excluded.label,description=excluded.description,route=excluded.route,illustration_key=excluded.illustration_key,position=excluded.position,enabled=1;`);
}

// Admin settings metadata (taxonomy/Palette snapshots for admin UI; no private data).
push(`INSERT INTO life_admin_settings (key,value,updated_by,updated_at) VALUES ('intelligent_life_palette',${sql(JSON.stringify({ deepTeal: '#286B68', sage: '#91B6A0', softMint: '#E5F3ED', warmIvory: '#FAF7EF', champagne: '#C5A46D', midnightNavy: '#23334D', softLavender: '#A69BCB', warmPeach: '#E9B39A' }))},NULL,${SEED_TIME}) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at;`);
push(`INSERT INTO life_admin_settings (key,value,updated_by,updated_at) VALUES ('intelligent_life_counts',${sql(JSON.stringify({ automationTemplates: automationTemplates.length, planningTemplates: planningTemplateCatalog.length, projectTemplates: projectTemplates.length, celebrationTemplates: celebrationTemplates.length, roomObjects: planningRoomV2Objects.length, artwork: intelligentLifeArtworkAssets().length }))},NULL,${SEED_TIME}) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at;`);

const out = resolve(here, '../database/seeds/intelligent_life.sql');
writeFileSync(out, `${lines.join('\n')}\n`);
console.log(`Wrote ${out} with ${lines.length} statements; ${automationTemplates.length} automation templates; ${planningTemplateCatalog.length} planning templates; ${intelligentLifeArtworkAssets().length} artwork entries; ${iPos} ingredients; ${cPos} conversions.`);
void unitDefinitions; void movingHomeTemplate; void DEFAULT_MODULES;
