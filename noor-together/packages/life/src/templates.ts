/**
 * Life Template Marketplace foundation and reusable application engine (Phase 8.1).
 * 15 categories, versioned structured definitions, preview before applying, selective modules,
 * date shifting, ownership/sharing configuration and automation rules that stay disabled until
 * explicitly reviewed and enabled. Never overwrites existing user records.
 */

import { automationTemplateByKey, type AutomationTemplate } from './automation';
import { projectTemplates, type ProjectTemplate } from './projects';

export const planningTemplateCategories = [
  'newlywed_household_setup', 'weekly_household_organization', 'monthly_financial_planning', 'moving_home', 'renovation',
  'travel', 'anniversary', 'ramadan_preparation', 'eid_preparation', 'hajj_preparation', 'umrah_preparation',
  'starting_business', 'education_planning', 'annual_goal_planning', 'family_celebrations',
] as const;
export type PlanningTemplateCategory = (typeof planningTemplateCategories)[number];

export const planningTemplateCategoryLabels: Record<PlanningTemplateCategory, string> = {
  newlywed_household_setup: 'Newlywed household setup', weekly_household_organization: 'Weekly household organization',
  monthly_financial_planning: 'Monthly financial planning', moving_home: 'Moving home', renovation: 'Renovation',
  travel: 'Travel', anniversary: 'Anniversary', ramadan_preparation: 'Ramadan preparation', eid_preparation: 'Eid preparation',
  hajj_preparation: 'Hajj preparation', umrah_preparation: 'Umrah preparation', starting_business: 'Starting a business',
  education_planning: 'Education planning', annual_goal_planning: 'Annual goal planning', family_celebrations: 'Family celebrations',
};

export interface PlanningTemplateTaskDef { title: string; category?: string; priority?: 'low' | 'normal' | 'high'; dueOffsetDays?: number; stage?: string; estimatedMinutes?: number }
export interface PlanningTemplateMilestoneDef { title: string; dueOffsetDays?: number }
export interface PlanningTemplateReminderDef { title: string; offsetDays: number; timeOfDay?: string; category?: string }
export interface PlanningTemplateBudgetDef { currency: string; categories: Array<{ category: string; suggestedMinor: number }>; note?: string }

export interface PlanningTemplate {
  key: string;
  category: PlanningTemplateCategory;
  title: string;
  description: string;
  version: number;
  provenance: string;
  license: string;
  coverArtKey: string;
  durationDays: number;
  modules: {
    tasks: PlanningTemplateTaskDef[];
    milestones: PlanningTemplateMilestoneDef[];
    categories: string[];
    checklists: Array<{ title: string; items: string[] }>;
    /** References to automation template keys. NEVER enabled automatically. */
    automationRuleKeys: string[];
    suggestedBudget: PlanningTemplateBudgetDef | null;
    reminderSchedule: PlanningTemplateReminderDef[];
  };
  notices: string[];
  religiousGuidanceReviewRequired?: boolean;
  projectTemplateKey?: string;
}

export const PLANNING_TEMPLATE_PROVENANCE = 'Original NOOR Together planning template';
export const PLANNING_TEMPLATE_LICENSE = 'NOOR Together original work license v1 — owned by NOOR Together';

const DEFAULT_TEMPLATE_NOTICES = ['Included automation rules are added paused; review and enable them yourself.', 'Applying a template never overwrites your existing tasks, budgets or calendars.'];

function pt(input: Omit<PlanningTemplate, 'version' | 'provenance' | 'license' | 'notices'> & { notices?: string[] }): PlanningTemplate {
  return {
    version: 1, provenance: PLANNING_TEMPLATE_PROVENANCE, license: PLANNING_TEMPLATE_LICENSE,
    ...input,
    notices: [...DEFAULT_TEMPLATE_NOTICES, ...(input.notices ?? [])],
  };
}

/** 30 original structured planning templates covering all 15 categories. */
export const planningTemplateCatalog: PlanningTemplate[] = [
  // Newlywed household setup (2)
  pt({ key: 'newlywed-home-basics', category: 'newlywed_household_setup', title: 'First home foundations', description: 'Set up shared household rhythms, documents and essentials calmly.', coverArtKey: 'template:newlywed-home', durationDays: 30, modules: {
    tasks: [{ title: 'Agree shared household rhythms', category: 'family', dueOffsetDays: 2 }, { title: 'Create a shared shopping list', category: 'groceries', dueOffsetDays: 3 }, { title: 'List important household documents', category: 'administrative', dueOffsetDays: 7 }, { title: 'Set up shared reminders for bills', category: 'bills', dueOffsetDays: 10 }, { title: 'Plan a simple weekly meal rhythm', category: 'cooking', dueOffsetDays: 14 }],
    milestones: [{ title: 'Household basics set up', dueOffsetDays: 14 }, { title: 'First month rhythm reviewed', dueOffsetDays: 30 }],
    categories: ['household', 'admin', 'groceries'], checklists: [{ title: 'Home essentials starter', items: ['Basic tools', 'First aid basics', 'Cleaning caddy', 'Spare keys plan', 'Important contacts note'] }],
    automationRuleKeys: ['household-weekly-reset', 'finance-monthly-budget-review'], suggestedBudget: { currency: 'USD', categories: [{ category: 'household_setup', suggestedMinor: 30000 }, { category: 'groceries', suggestedMinor: 40000 }, { category: 'buffer', suggestedMinor: 10000 }] }, reminderSchedule: [{ title: 'Review our household rhythm', offsetDays: 7, timeOfDay: '19:00', category: 'household' }],
  } }),
  pt({ key: 'newlywed-shared-finances', category: 'newlywed_household_setup', title: 'Shared money conversation', description: 'A gentle structure to agree shared and personal money habits without pressure.', coverArtKey: 'template:newlywed-money', durationDays: 14, modules: {
    tasks: [{ title: 'Decide which expenses you both want to share', category: 'bills', dueOffsetDays: 2 }, { title: 'Create a first shared monthly budget', category: 'bills', dueOffsetDays: 5 }, { title: 'Note savings goals you share', category: 'family', dueOffsetDays: 8 }, { title: 'Agree how you will record shared expenses', category: 'bills', dueOffsetDays: 10 }],
    milestones: [{ title: 'Shared budget created', dueOffsetDays: 7 }, { title: 'First savings goal set', dueOffsetDays: 14 }],
    categories: ['bills', 'family'], checklists: [{ title: 'Money conversation starter', items: ['What feels easy to share?', 'What would you each prefer to keep private?', 'Which upcoming bills are shared?', 'One savings hope for this year'] }],
    automationRuleKeys: ['finance-monthly-budget-review', 'savings-monthly-review'], suggestedBudget: { currency: 'USD', categories: [{ category: 'shared_budget_placeholder', suggestedMinor: 0 }], note: 'Adjust or skip; no real amounts are assumed.' }, reminderSchedule: [{ title: 'Review our shared budget notes', offsetDays: 5, timeOfDay: '19:30', category: 'bill' }],
  } }),
  // Weekly household organization (2)
  pt({ key: 'weekly-household-reset', category: 'weekly_household_organization', title: 'Weekly household reset', description: 'A repeatable weekly rhythm for cleaning, groceries and planning.', coverArtKey: 'template:weekly-reset', durationDays: 7, modules: {
    tasks: [{ title: 'Tidy shared rooms', category: 'cleaning', dueOffsetDays: 1 }, { title: 'Review and update shopping list', category: 'groceries', dueOffsetDays: 2 }, { title: 'Plan meals for the week', category: 'cooking', dueOffsetDays: 3 }, { title: 'Weekly life review together', category: 'family', dueOffsetDays: 5 }],
    milestones: [{ title: 'Weekly reset complete', dueOffsetDays: 6 }],
    categories: ['cleaning', 'groceries', 'cooking'], checklists: [{ title: 'Reset checklist', items: ['Clear surfaces', 'Sort laundry', 'Check fridge dates', 'Take out recycling'] }],
    automationRuleKeys: ['household-weekly-reset', 'shopping-weekly-list', 'meal-sunday-prep'], suggestedBudget: null, reminderSchedule: [{ title: 'Start the weekly reset', offsetDays: 0, timeOfDay: '09:30', category: 'household' }],
  } }),
  pt({ key: 'weekly-laundry-meals', category: 'weekly_household_organization', title: 'Laundry and meal rhythm', description: 'Simple weekly routines for laundry and batch cooking.', coverArtKey: 'template:weekly-laundry', durationDays: 7, modules: {
    tasks: [{ title: 'Laundry day', category: 'laundry', dueOffsetDays: 1 }, { title: 'Batch cook base meal components', category: 'cooking', dueOffsetDays: 3 }, { title: 'Label leftovers and freezer portions', category: 'cooking', dueOffsetDays: 3 }],
    milestones: [{ title: 'Weekly rhythm done', dueOffsetDays: 5 }],
    categories: ['laundry', 'cooking'], checklists: [{ title: 'Laundry routine', items: ['Sort colours', 'Wash first load', 'Air delicates', 'Fold towels'] }],
    automationRuleKeys: ['household-laundry-routine'], suggestedBudget: null, reminderSchedule: [{ title: 'Laundry day reminder', offsetDays: 1, timeOfDay: '08:30', category: 'household' }],
  } }),
  // Monthly financial planning (2)
  pt({ key: 'monthly-budget-review-template', category: 'monthly_financial_planning', title: 'Monthly shared budget review', description: 'A neutral monthly review of shared budget categories and upcoming bills.', coverArtKey: 'template:monthly-budget', durationDays: 30, modules: {
    tasks: [{ title: 'Review shared budget categories', category: 'bills', dueOffsetDays: 2 }, { title: 'Check upcoming shared bills', category: 'bills', dueOffsetDays: 3 }, { title: 'Update savings goal notes', category: 'bills', dueOffsetDays: 5 }, { title: 'Note any planned large expenses', category: 'bills', dueOffsetDays: 7 }],
    milestones: [{ title: 'Monthly shared review complete', dueOffsetDays: 7 }],
    categories: ['bills'], checklists: [{ title: 'Review prompts', items: ['What changed this month?', 'Any bill due next month?', 'Any planned expense to save for?', 'One savings goal to check'] }],
    automationRuleKeys: ['finance-monthly-budget-review', 'savings-monthly-review'], suggestedBudget: { currency: 'USD', categories: [{ category: 'planned_review_buffer', suggestedMinor: 0 }], note: 'No amounts are assumed; adjust to your real plan.' }, reminderSchedule: [{ title: 'Monthly budget review', offsetDays: 1, timeOfDay: '19:00', category: 'bill' }],
  } }),
  pt({ key: 'annual-savings-check', category: 'monthly_financial_planning', title: 'Savings health check', description: 'Check savings goals and emergency fund progress with a neutral calculator.', coverArtKey: 'template:savings-check', durationDays: 14, modules: {
    tasks: [{ title: 'Review shared savings goals', category: 'bills', dueOffsetDays: 2 }, { title: 'Use the emergency fund calculator', category: 'bills', dueOffsetDays: 4 }, { title: 'Review upcoming planned expenses', category: 'bills', dueOffsetDays: 6 }],
    milestones: [{ title: 'Savings check complete', dueOffsetDays: 7 }],
    categories: ['bills'], checklists: [{ title: 'Savings check', items: ['List shared goals', 'Check target dates', 'Check emergency fund months', 'Adjust planned contributions'] }],
    automationRuleKeys: ['savings-monthly-review'], suggestedBudget: null, reminderSchedule: [{ title: 'Savings check reminder', offsetDays: 2, timeOfDay: '19:00', category: 'savings' }],
  } }),
  // Moving home (2)
  pt({ key: 'moving-home-template', category: 'moving_home', title: 'Moving Home full plan', description: 'The 12-stage moving plan as a reusable template.', coverArtKey: 'template:moving-home', durationDays: 40, projectTemplateKey: 'moving-home-default', modules: {
    tasks: projectTemplates.find((p) => p.key === 'moving-home-default')!.tasks.map((t) => ({ title: t.title, category: t.category, priority: t.priority, dueOffsetDays: t.dueOffsetDays, stage: t.stage })),
    milestones: projectTemplates.find((p) => p.key === 'moving-home-default')!.milestones.map((m) => ({ title: m.title, dueOffsetDays: m.dueOffsetDays })),
    categories: ['packing', 'documents', 'utilities', 'finance'], checklists: projectTemplates.find((p) => p.key === 'moving-home-default')!.checklists,
    automationRuleKeys: ['household-weekly-reset'], suggestedBudget: { currency: 'USD', categories: [{ category: 'movers_and_transport', suggestedMinor: 0 }, { category: 'packing_supplies', suggestedMinor: 0 }, { category: 'contingency', suggestedMinor: 0 }], note: 'Enter amounts that match your local market. This is not a quotation.' }, reminderSchedule: [{ title: 'Review moving checklist', offsetDays: 7, timeOfDay: '18:00', category: 'task' }, { title: 'Confirm utilities and transport', offsetDays: 21, timeOfDay: '10:00', category: 'task' }],
  }, notices: ['No property listings, movers or bookings are provided. Legal requirements vary by location; check locally.'] }),
  pt({ key: 'moving-minimal-checklist', category: 'moving_home', title: 'Minimal moving checklist', description: 'A lighter moving plan for small households.', coverArtKey: 'template:moving-minimal', durationDays: 20, projectTemplateKey: 'moving-home-default', modules: {
    tasks: [{ title: 'Set move date and budget', category: 'planning', dueOffsetDays: 1 }, { title: 'Book transport', category: 'logistics', dueOffsetDays: 5 }, { title: 'Pack room by room', category: 'packing', dueOffsetDays: 10 }, { title: 'Update address', category: 'admin', dueOffsetDays: 14 }, { title: 'Unpack essentials first', category: 'unpacking', dueOffsetDays: 20 }],
    milestones: [{ title: 'Moved in', dueOffsetDays: 20 }], categories: ['packing', 'admin'],
    checklists: [{ title: 'Moving-day kit', items: ['Chargers', 'Snacks', 'Towels', 'Keys'] }],
    automationRuleKeys: [], suggestedBudget: null, reminderSchedule: [{ title: 'Packing check-in', offsetDays: 7, timeOfDay: '18:00', category: 'task' }],
  } }),
  // Renovation (2)
  pt({ key: 'renovation-template', category: 'renovation', title: 'Room renovation plan', description: 'Room selection, inspiration, budget, materials and contractor notes.', coverArtKey: 'template:renovation', durationDays: 40, projectTemplateKey: 'renovation-default', modules: {
    tasks: projectTemplates.find((p) => p.key === 'renovation-default')!.tasks.map((t) => ({ title: t.title, category: t.category, priority: t.priority, dueOffsetDays: t.dueOffsetDays, stage: t.stage })),
    milestones: projectTemplates.find((p) => p.key === 'renovation-default')!.milestones.map((m) => ({ title: m.title, dueOffsetDays: m.dueOffsetDays })),
    categories: ['materials', 'finance', 'creative'], checklists: projectTemplates.find((p) => p.key === 'renovation-default')!.checklists,
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'materials', suggestedMinor: 0 }, { category: 'labour', suggestedMinor: 0 }, { category: 'contingency', suggestedMinor: 0 }], note: 'Planning numbers only, not a contractor quotation.' }, reminderSchedule: [{ title: 'Review renovation plan', offsetDays: 7, timeOfDay: '18:30', category: 'household' }],
  }, notices: ['Estimates are not professional quotations. Do not attempt structural, electrical or plumbing work without qualified professionals.'] }),
  pt({ key: 'renovation-kitchen-refresh', category: 'renovation', title: 'Kitchen refresh', description: 'A lighter refresh plan for storage, paint and fixtures you choose.', coverArtKey: 'template:renovation-kitchen', durationDays: 21, projectTemplateKey: 'renovation-default', modules: {
    tasks: [{ title: 'List kitchen pain points and wishes', category: 'planning', dueOffsetDays: 1 }, { title: 'Create an inspiration board', category: 'creative', dueOffsetDays: 3 }, { title: 'Set a refresh budget', category: 'finance', dueOffsetDays: 5 }, { title: 'Plan safe help for any electrical or plumbing work', category: 'contractor', dueOffsetDays: 7 }, { title: 'Schedule work days', category: 'planning', dueOffsetDays: 10 }, { title: 'Photograph before and after', category: 'documentation', dueOffsetDays: 21 }],
    milestones: [{ title: 'Kitchen refresh planned', dueOffsetDays: 7 }, { title: 'Refresh complete', dueOffsetDays: 21 }],
    categories: ['materials', 'finance', 'creative'], checklists: [{ title: 'Safe planning', items: ['Never open gas or electrical fittings yourself', 'Keep pathways clear', 'Protect surfaces', 'Store receipts'] }],
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'materials', suggestedMinor: 0 }, { category: 'labour_fees', suggestedMinor: 0 }, { category: 'contingency', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Check kitchen refresh budget', offsetDays: 5, timeOfDay: '19:00', category: 'household' }],
  } }),
  // Travel (2)
  pt({ key: 'travel-template', category: 'travel', title: 'Journey preparation', description: 'Prepare documents, packing, itinerary and budget for a trip.', coverArtKey: 'template:travel', durationDays: 30, modules: {
    tasks: projectTemplates.find((p) => p.key === 'travel-planning')!.tasks.map((t) => ({ title: t.title, category: t.category, dueOffsetDays: t.dueOffsetDays })),
    milestones: projectTemplates.find((p) => p.key === 'travel-planning')!.milestones.map((m) => ({ title: m.title, dueOffsetDays: m.dueOffsetDays })),
    categories: ['planning', 'packing', 'finance'], checklists: projectTemplates.find((p) => p.key === 'travel-planning')!.checklists,
    automationRuleKeys: ['travel-trip-packing'], suggestedBudget: { currency: 'USD', categories: [{ category: 'transport', suggestedMinor: 0 }, { category: 'accommodation', suggestedMinor: 0 }, { category: 'food', suggestedMinor: 0 }, { category: 'activities', suggestedMinor: 0 }, { category: 'buffer', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Travel document check', offsetDays: 14, timeOfDay: '10:00', category: 'travel' }, { title: 'Packing check', offsetDays: 28, timeOfDay: '18:00', category: 'travel' }],
  } }),
  pt({ key: 'travel-weekend', category: 'travel', title: 'Weekend getaway', description: 'A short trip plan with light packing and a budget estimate.', coverArtKey: 'template:travel-weekend', durationDays: 7, modules: {
    tasks: [{ title: 'Choose destination and dates', category: 'planning', dueOffsetDays: 1 }, { title: 'Set a small trip budget', category: 'finance', dueOffsetDays: 2 }, { title: 'Make a short packing list', category: 'packing', dueOffsetDays: 4 }, { title: 'Plan one relaxed activity', category: 'planning', dueOffsetDays: 4 }],
    milestones: [{ title: 'Weekend plan ready', dueOffsetDays: 5 }], categories: ['planning', 'packing'],
    checklists: [{ title: 'Weekend bag', items: ['Clothes for two days', 'Toiletries', 'Chargers', 'Snacks and water'] }],
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'transport', suggestedMinor: 0 }, { category: 'stay', suggestedMinor: 0 }, { category: 'food', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Pack for the weekend', offsetDays: 5, timeOfDay: '18:00', category: 'travel' }],
  } }),
  // Anniversary (2)
  pt({ key: 'anniversary-plan-template', category: 'anniversary', title: 'Anniversary planning', description: 'A thoughtful anniversary preparation timeline. Supports private surprise planning.', coverArtKey: 'template:anniversary', durationDays: 30, modules: {
    tasks: [{ title: 'Save a few date ideas', category: 'family', dueOffsetDays: 3 }, { title: 'Choose a simple plan or surprise', category: 'family', dueOffsetDays: 10 }, { title: 'Note gift ideas', category: 'family', dueOffsetDays: 12 }, { title: 'Write a note or make a card', category: 'creative', dueOffsetDays: 20 }, { title: 'Prepare a memory film or album', category: 'creative', dueOffsetDays: 24 }],
    milestones: [{ title: 'Anniversary plan chosen', dueOffsetDays: 14 }, { title: 'Keepsake ready', dueOffsetDays: 28 }],
    categories: ['family', 'creative'], checklists: [{ title: 'Anniversary ideas', items: ['Quiet dinner at home', 'Tea and dessert', 'A walk somewhere calm', 'Memory film evening'] }],
    automationRuleKeys: ['celebration-anniversary-plan'], suggestedBudget: { currency: 'USD', categories: [{ category: 'celebration', suggestedMinor: 0 }, { category: 'gift', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Anniversary preparation check-in', offsetDays: 14, timeOfDay: '19:00', category: 'family' }],
  }, notices: ['Surprise plans are private by default and excluded from shared notifications, dashboards, search and realtime events. No gifts are purchased automatically.'] }),
  pt({ key: 'anniversary-homemade', category: 'anniversary', title: 'Homemade anniversary evening', description: 'A low-cost, warm evening at home with simple preparations.', coverArtKey: 'template:anniversary-homemade', durationDays: 7, modules: {
    tasks: [{ title: 'Choose a favourite simple meal', category: 'cooking', dueOffsetDays: 1 }, { title: 'Write a short note', category: 'creative', dueOffsetDays: 3 }, { title: 'Gather photos for a memory display', category: 'creative', dueOffsetDays: 4 }, { title: 'Set the table simply', category: 'family', dueOffsetDays: 6 }],
    milestones: [{ title: 'Evening ready', dueOffsetDays: 6 }], categories: ['cooking', 'creative'],
    checklists: [{ title: 'Evening prep', items: ['Menu', 'Music or playlist', 'Note or card', 'Simple table setting'] }],
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'food', suggestedMinor: 0 }, { category: 'decor', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Prepare the anniversary evening', offsetDays: 2, timeOfDay: '18:00', category: 'family' }],
  } }),
  // Ramadan preparation (2)
  pt({ key: 'ramadan-preparation-template', category: 'ramadan_preparation', title: 'Ramadan household preparation', description: 'Practical meal, grocery, home and planning preparation for Ramadan.', coverArtKey: 'template:ramadan', durationDays: 21, modules: {
    tasks: [{ title: 'Review Ramadan meal preferences', category: 'cooking', dueOffsetDays: 2 }, { title: 'Plan a simple weekly iftar and suhoor rhythm', category: 'cooking', dueOffsetDays: 4 }, { title: 'Check pantry staples and groceries', category: 'groceries', dueOffsetDays: 6 }, { title: 'Prepare a calm home reset plan', category: 'cleaning', dueOffsetDays: 10 }, { title: 'Review our together-time plan', category: 'family', dueOffsetDays: 12 }],
    milestones: [{ title: 'Meal and grocery plan ready', dueOffsetDays: 8 }, { title: 'Home and planning ready', dueOffsetDays: 18 }],
    categories: ['cooking', 'groceries', 'cleaning', 'family'], checklists: [{ title: 'Ramadan grocery prep', items: ['Dates', 'Soup basics', 'Whole grains', 'Fruit', 'Yoghurt or milk', 'Freezer labels'] }],
    automationRuleKeys: ['ramadan-meal-plan', 'ramadan-grocery-prep', 'ramadan-iftar-prep', 'ramadan-suhoor-grocery'], suggestedBudget: { currency: 'USD', categories: [{ category: 'groceries', suggestedMinor: 0 }, { category: 'home', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Review Ramadan preparation', offsetDays: 7, timeOfDay: '14:00', category: 'meal' }],
  }, notices: ['Practical planning only. NOOR Together does not provide religious rulings or replace qualified religious guidance.'] }),
  pt({ key: 'ramadan-kitchen-prep', category: 'ramadan_preparation', title: 'Ramadan kitchen preparation', description: 'A focused kitchen and meal-preparation plan for suhoor and iftar.', coverArtKey: 'template:ramadan-kitchen', durationDays: 14, modules: {
    tasks: [{ title: 'List freezer-friendly iftar components', category: 'cooking', dueOffsetDays: 2 }, { title: 'Plan two batch-cooking days', category: 'cooking', dueOffsetDays: 3 }, { title: 'Generate a grocery list from recipes', category: 'groceries', dueOffsetDays: 5 }, { title: 'Label and store leftovers', category: 'cooking', dueOffsetDays: 7 }],
    milestones: [{ title: 'Kitchen prep done', dueOffsetDays: 10 }], categories: ['cooking', 'groceries'],
    checklists: [{ title: 'Batch-cook prompts', items: ['Soups', 'Whole grains', 'Stuffed vegetables', 'Labelled freezer boxes', 'Safe cooling before fridge'] }],
    automationRuleKeys: ['ramadan-meal-plan', 'ramadan-iftar-prep'], suggestedBudget: { currency: 'USD', categories: [{ category: 'groceries', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Batch-cook day', offsetDays: 3, timeOfDay: '10:00', category: 'meal' }],
  }, notices: ['Follow safe food handling and storage guidance; NOOR Together does not verify food safety.'] }),
  // Eid preparation (2)
  pt({ key: 'eid-preparation-template', category: 'eid_preparation', title: 'Eid home and gathering preparation', description: 'Practical preparation for hosting or visiting on Eid.', coverArtKey: 'template:eid', durationDays: 14, modules: {
    tasks: [{ title: 'Agree hosting or visiting plan', category: 'family', dueOffsetDays: 2 }, { title: 'Plan a simple menu', category: 'cooking', dueOffsetDays: 4 }, { title: 'Prepare a guest space checklist', category: 'cleaning', dueOffsetDays: 7 }, { title: 'Note gift ideas and greeting cards', category: 'family', dueOffsetDays: 8 }, { title: 'Review groceries for the gathering', category: 'groceries', dueOffsetDays: 10 }],
    milestones: [{ title: 'Eid plan ready', dueOffsetDays: 10 }], categories: ['family', 'cooking', 'cleaning'],
    checklists: [{ title: 'Eid hosting', items: ['Guest times', 'Menu', 'Serving dishes', 'Wrapped gifts', 'House reset'] }],
    automationRuleKeys: ['ramadan-eid-household', 'ramadan-eid-gifts'], suggestedBudget: { currency: 'USD', categories: [{ category: 'food', suggestedMinor: 0 }, { category: 'gifts', suggestedMinor: 0 }, { category: 'decor', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Eid preparation check', offsetDays: 7, timeOfDay: '11:00', category: 'family' }],
  }, notices: ['No assumptions are made about specific cultural practices; adapt freely.'] }),
  pt({ key: 'eid-greeting-cards', category: 'eid_preparation', title: 'Eid cards and gifts', description: 'A short plan for making greeting cards and preparing gift ideas.', coverArtKey: 'template:eid-cards', durationDays: 7, modules: {
    tasks: [{ title: 'Design an Eid card in Creative Studio', category: 'creative', dueOffsetDays: 2 }, { title: 'List recipients manually', category: 'family', dueOffsetDays: 3 }, { title: 'Record gift ideas and budget', category: 'family', dueOffsetDays: 4 }, { title: 'Plan wrapping tasks', category: 'family', dueOffsetDays: 6 }],
    milestones: [{ title: 'Cards and gifts ready', dueOffsetDays: 6 }], categories: ['creative', 'family'],
    checklists: [{ title: 'Gift preparation', items: ['Gift list', 'Wrapping supplies', 'Personal messages', 'Delivery notes'] }],
    automationRuleKeys: ['ramadan-eid-gifts'], suggestedBudget: { currency: 'USD', categories: [{ category: 'gifts', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Wrap gifts and finish cards', offsetDays: 5, timeOfDay: '18:00', category: 'family' }],
  } }),
  // Hajj preparation (2)
  pt({ key: 'hajj-practical-template', category: 'hajj_preparation', title: 'Hajj practical preparation', description: 'Practical documents, budget, packing and home plans. Religious guidance requires qualified review.', coverArtKey: 'template:hajj', durationDays: 45, projectTemplateKey: 'hajj-preparation', modules: {
    tasks: projectTemplates.find((p) => p.key === 'hajj-preparation')!.tasks.map((t) => ({ title: t.title, category: t.category, dueOffsetDays: t.dueOffsetDays })),
    milestones: projectTemplates.find((p) => p.key === 'hajj-preparation')!.milestones.map((m) => ({ title: m.title, dueOffsetDays: m.dueOffsetDays })),
    categories: ['documents', 'finance', 'travel', 'packing'], checklists: projectTemplates.find((p) => p.key === 'hajj-preparation')!.checklists,
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'travel', suggestedMinor: 0 }, { category: 'accommodation', suggestedMinor: 0 }, { category: 'essentials', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Review practical Hajj preparation', offsetDays: 14, timeOfDay: '10:00', category: 'travel' }],
  }, religiousGuidanceReviewRequired: true, notices: ['Practical planning only. NOOR Together does not provide religious rulings or ritual guidance. Consult qualified scholars and official pilgrimage authorities. No bookings are made.'] }),
  pt({ key: 'hajj-packing-home', category: 'hajj_preparation', title: 'Hajj packing and home care', description: 'Packing, home care and emergency contact planning only.', coverArtKey: 'template:hajj-packing', durationDays: 21, projectTemplateKey: 'hajj-preparation', modules: {
    tasks: [{ title: 'Prepare a simple packing list', category: 'packing', dueOffsetDays: 3 }, { title: 'Write emergency contacts for your travel folder', category: 'documents', dueOffsetDays: 5 }, { title: 'Plan home care while away', category: 'household', dueOffsetDays: 7 }, { title: 'Check official health requirements', category: 'health', dueOffsetDays: 10 }],
    milestones: [{ title: 'Packing and home plan ready', dueOffsetDays: 14 }], categories: ['packing', 'household'],
    checklists: [{ title: 'Practical essentials', items: ['Documents folder', 'Simple clothes', 'Unscented toiletries if needed', 'Medication plan with doctor', 'Home keys plan'] }],
    automationRuleKeys: [], suggestedBudget: null, reminderSchedule: [{ title: 'Packing progress check', offsetDays: 7, timeOfDay: '18:00', category: 'travel' }],
  }, religiousGuidanceReviewRequired: true, notices: ['Practical planning only. Consult qualified scholars and official authorities for religious rulings and requirements.'] }),
  // Umrah preparation (2)
  pt({ key: 'umrah-practical-template', category: 'umrah_preparation', title: 'Umrah practical preparation', description: 'Documents, budget, travel notes and packing for an Umrah journey.', coverArtKey: 'template:umrah', durationDays: 30, projectTemplateKey: 'umrah-preparation', modules: {
    tasks: projectTemplates.find((p) => p.key === 'umrah-preparation')!.tasks.map((t) => ({ title: t.title, category: t.category, dueOffsetDays: t.dueOffsetDays })),
    milestones: projectTemplates.find((p) => p.key === 'umrah-preparation')!.milestones.map((m) => ({ title: m.title, dueOffsetDays: m.dueOffsetDays })),
    categories: ['documents', 'finance', 'travel'], checklists: projectTemplates.find((p) => p.key === 'umrah-preparation')!.checklists,
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'travel', suggestedMinor: 0 }, { category: 'accommodation', suggestedMinor: 0 }, { category: 'essentials', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Practical Umrah prep review', offsetDays: 10, timeOfDay: '10:00', category: 'travel' }],
  }, religiousGuidanceReviewRequired: true, notices: ['Practical planning only. NOOR Together does not provide religious rulings or ritual guidance. Consult qualified scholars and official pilgrimage authorities.'] }),
  pt({ key: 'umrah-savings-goal', category: 'umrah_preparation', title: 'Umrah savings and packing', description: 'Set a practical savings target and packing checklist.', coverArtKey: 'template:umrah-savings', durationDays: 21, projectTemplateKey: 'umrah-preparation', modules: {
    tasks: [{ title: 'Create an Umrah savings goal', category: 'bills', dueOffsetDays: 2 }, { title: 'List practical packing items', category: 'packing', dueOffsetDays: 5 }, { title: 'Record emergency contacts', category: 'documents', dueOffsetDays: 7 }, { title: 'Plan home care while away', category: 'household', dueOffsetDays: 10 }],
    milestones: [{ title: 'Savings and packing plan ready', dueOffsetDays: 14 }], categories: ['bills', 'packing'],
    checklists: [{ title: 'Practical checklist', items: ['Savings target', 'Packing list', 'Documents folder', 'Home care plan'] }],
    automationRuleKeys: ['savings-monthly-review'], suggestedBudget: { currency: 'USD', categories: [{ category: 'umrah_savings', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Review Umrah savings', offsetDays: 7, timeOfDay: '19:00', category: 'savings' }],
  }, religiousGuidanceReviewRequired: true, notices: ['Practical planning only; religious guidance requires qualified review.'] }),
  // Starting business (2)
  pt({ key: 'business-launch-template', category: 'starting_business', title: 'Business idea validation', description: 'A careful plan to test a business idea before spending much.', coverArtKey: 'template:business', durationDays: 30, projectTemplateKey: 'business-dream', modules: {
    tasks: projectTemplates.find((p) => p.key === 'business-dream')!.tasks.map((t) => ({ title: t.title, category: t.category, dueOffsetDays: t.dueOffsetDays })),
    milestones: projectTemplates.find((p) => p.key === 'business-dream')!.milestones.map((m) => ({ title: m.title, dueOffsetDays: m.dueOffsetDays })),
    categories: ['planning', 'finance', 'research'], checklists: projectTemplates.find((p) => p.key === 'business-dream')!.checklists,
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'setup', suggestedMinor: 0 }, { category: 'tools', suggestedMinor: 0 }, { category: 'contingency', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Business plan check-in', offsetDays: 14, timeOfDay: '19:00', category: 'task' }],
  }, notices: ['No legal, tax or investment advice; no payments or investments are made.'] }),
  pt({ key: 'business-first-offer', category: 'starting_business', title: 'First small offer', description: 'Shape a simple first offer and a budget-conscious way to test it.', coverArtKey: 'template:business-offer', durationDays: 14, modules: {
    tasks: [{ title: 'Write one sentence describing your offer', category: 'planning', dueOffsetDays: 1 }, { title: 'Estimate your costs per customer', category: 'finance', dueOffsetDays: 3 }, { title: 'Create a simple feedback form', category: 'research', dueOffsetDays: 5 }, { title: 'Test with five people', category: 'validation', dueOffsetDays: 10 }],
    milestones: [{ title: 'First offer tested', dueOffsetDays: 12 }], categories: ['planning', 'finance'],
    checklists: [{ title: 'Offer checklist', items: ['Clear price', 'What is included', 'How to contact you', 'How you will track costs'] }],
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'marketing', suggestedMinor: 0 }, { category: 'tools', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Review first offer feedback', offsetDays: 10, timeOfDay: '19:00', category: 'task' }],
  } }),
  // Education (2)
  pt({ key: 'education-plan-template', category: 'education_planning', title: 'Course or study plan', description: 'Plan a course, degree or self-study goal together.', coverArtKey: 'template:education', durationDays: 30, projectTemplateKey: 'education-planning', modules: {
    tasks: projectTemplates.find((p) => p.key === 'education-planning')!.tasks.map((t) => ({ title: t.title, category: t.category, dueOffsetDays: t.dueOffsetDays })),
    milestones: projectTemplates.find((p) => p.key === 'education-planning')!.milestones.map((m) => ({ title: m.title, dueOffsetDays: m.dueOffsetDays })),
    categories: ['planning', 'finance', 'documents'], checklists: projectTemplates.find((p) => p.key === 'education-planning')!.checklists,
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'tuition', suggestedMinor: 0 }, { category: 'materials', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Study plan check-in', offsetDays: 14, timeOfDay: '19:00', category: 'task' }],
  } }),
  pt({ key: 'education-study-rhythm', category: 'education_planning', title: 'Weekly study rhythm', description: 'Reserve study blocks and a simple weekly review.', coverArtKey: 'template:education-rhythm', durationDays: 7, modules: {
    tasks: [{ title: 'Reserve two study blocks', category: 'planning', dueOffsetDays: 1 }, { title: 'Prepare study materials', category: 'planning', dueOffsetDays: 2 }, { title: 'Weekly study review', category: 'planning', dueOffsetDays: 6 }],
    milestones: [{ title: 'Study week complete', dueOffsetDays: 6 }], categories: ['planning'],
    checklists: [{ title: 'Study block', items: ['Phone away', 'One clear goal', 'Notes summary', 'Next step written'] }],
    automationRuleKeys: [], suggestedBudget: null, reminderSchedule: [{ title: 'Study block reminder', offsetDays: 1, timeOfDay: '18:00', category: 'task' }],
  } }),
  // Annual goal planning (2)
  pt({ key: 'annual-planning-template', category: 'annual_goal_planning', title: 'Our year ahead', description: 'Create an annual life planning book with selected goals, roadmap and dreams.', coverArtKey: 'template:annual', durationDays: 30, modules: {
    tasks: [{ title: 'Review some memories from this year', category: 'family', dueOffsetDays: 2 }, { title: 'Choose three shared goals for the year', category: 'family', dueOffsetDays: 5 }, { title: 'Plan major expenses to prepare for', category: 'bills', dueOffsetDays: 8 }, { title: 'Add travel aspirations to the roadmap', category: 'family', dueOffsetDays: 10 }, { title: 'Create a new dream board', category: 'creative', dueOffsetDays: 14 }],
    milestones: [{ title: 'Year ahead plan ready', dueOffsetDays: 14 }], categories: ['family', 'bills', 'creative'],
    checklists: [{ title: 'Annual planning prompts', items: ['What mattered most this year?', 'What would you like more of?', 'Which goal is shared?', 'What is one small first step?'] }],
    automationRuleKeys: ['savings-monthly-review', 'daily-planner-sunday-week'], suggestedBudget: { currency: 'USD', categories: [{ category: 'annual_major_expenses', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Monthly year-ahead check-in', offsetDays: 30, timeOfDay: '19:00', category: 'review' }],
  } }),
  pt({ key: 'annual-relationship-goals', category: 'annual_goal_planning', title: 'Shared goals and dates', description: 'Choose shared goals, regular dates and gentle check-ins for the year.', coverArtKey: 'template:annual-goals', durationDays: 21, modules: {
    tasks: [{ title: 'Choose a goal to share', category: 'family', dueOffsetDays: 2 }, { title: 'Plan a monthly date rhythm', category: 'family', dueOffsetDays: 5 }, { title: 'Set a together-time ritual', category: 'family', dueOffsetDays: 8 }, { title: 'Review our dream board', category: 'creative', dueOffsetDays: 12 }],
    milestones: [{ title: 'Shared goals chosen', dueOffsetDays: 10 }], categories: ['family', 'creative'],
    checklists: [{ title: 'Goal prompts', items: ['One thing to try together', 'One place to visit', 'One skill to learn', 'One habit to build gently'] }],
    automationRuleKeys: ['daily-planner-sunday-week', 'celebration-anniversary-plan'], suggestedBudget: null, reminderSchedule: [{ title: 'Monthly shared goal check-in', offsetDays: 21, timeOfDay: '19:00', category: 'review' }],
  } }),
  // Family celebrations (2)
  pt({ key: 'family-celebration-template', category: 'family_celebrations', title: 'Family celebration plan', description: 'A flexible plan for a gathering, birthday or milestone.', coverArtKey: 'template:celebration', durationDays: 28, projectTemplateKey: 'family-celebration', modules: {
    tasks: projectTemplates.find((p) => p.key === 'family-celebration')!.tasks.map((t) => ({ title: t.title, category: t.category, dueOffsetDays: t.dueOffsetDays })),
    milestones: projectTemplates.find((p) => p.key === 'family-celebration')!.milestones.map((m) => ({ title: m.title, dueOffsetDays: m.dueOffsetDays })),
    categories: ['planning', 'guests', 'menu', 'finance'], checklists: projectTemplates.find((p) => p.key === 'family-celebration')!.checklists,
    automationRuleKeys: ['celebration-anniversary-plan'], suggestedBudget: { currency: 'USD', categories: [{ category: 'food', suggestedMinor: 0 }, { category: 'decor', suggestedMinor: 0 }, { category: 'gifts', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Celebration prep check', offsetDays: 14, timeOfDay: '18:00', category: 'family' }],
  } }),
  pt({ key: 'family-gathering-light', category: 'family_celebrations', title: 'Simple family gathering', description: 'A light plan for a relaxed visit or meal.', coverArtKey: 'template:gathering', durationDays: 10, modules: {
    tasks: [{ title: 'Agree date and guests', category: 'planning', dueOffsetDays: 1 }, { title: 'Plan simple food', category: 'cooking', dueOffsetDays: 3 }, { title: 'Prepare guest space', category: 'cleaning', dueOffsetDays: 6 }, { title: 'Note gift or thank-you ideas', category: 'family', dueOffsetDays: 7 }],
    milestones: [{ title: 'Gathering ready', dueOffsetDays: 8 }], categories: ['planning', 'cooking', 'cleaning'],
    checklists: [{ title: 'Simple hosting', items: ['Guest times', 'Refreshments', 'Seating', 'Tidy plan'] }],
    automationRuleKeys: [], suggestedBudget: { currency: 'USD', categories: [{ category: 'food', suggestedMinor: 0 }] }, reminderSchedule: [{ title: 'Gathering preparation', offsetDays: 3, timeOfDay: '18:00', category: 'family' }],
  } }),
];

export const planningTemplateByKey: Record<string, PlanningTemplate> = Object.fromEntries(planningTemplateCatalog.map((t) => [t.key, t]));

export function planningTemplateCounts(): Record<PlanningTemplateCategory, number> {
  const counts = Object.fromEntries(planningTemplateCategories.map((c) => [c, 0])) as Record<PlanningTemplateCategory, number>;
  for (const t of planningTemplateCatalog) counts[t.category] += 1;
  return counts;
}

/* ---------------------------------------------------------------- Application engine ------------------------- */

export interface TemplateApplicationOptions {
  startDate: string;
  targetDate?: string | null;
  selectedModules?: Array<'tasks' | 'milestones' | 'categories' | 'checklists' | 'automation' | 'budget' | 'reminders'>;
  ownership?: 'shared' | 'personal';
  sharing?: 'shared' | 'private';
  timeZone?: string;
  enableAutomationRuleKeys?: string[];
  customize?: { title?: string; taskTitles?: Record<number, string>; budgetCategories?: Array<{ category: string; suggestedMinor: number }> };
}

export interface TemplateApplicationPlan {
  templateKey: string; templateVersion: number; title: string; category: PlanningTemplateCategory;
  startDate: string; targetDate: string | null; ownership: 'shared' | 'personal'; sharing: 'shared' | 'private';
  tasks: Array<{ title: string; category: string; priority: 'low' | 'normal' | 'high'; dueDate: string; stage: string | null; estimatedMinutes: number | null }>;
  milestones: Array<{ title: string; dueDate: string }>;
  categories: string[];
  checklists: Array<{ title: string; items: string[] }>;
  automationRules: Array<{ templateKey: string; title: string; enabled: boolean; requiresReview: true }>;
  budget: PlanningTemplateBudgetDef | null;
  reminders: Array<{ title: string; dueDate: string; timeOfDay: string; category: string }>;
  notices: string[];
  undoPlan: { supported: true; note: string };
}

function shiftIso(start: string, days: number): string {
  const [y, m, d] = start.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Previews/applies a template into concrete records. Never mutates the DB or overwrites existing records. */
export function buildTemplateApplication(template: PlanningTemplate, options: TemplateApplicationOptions): TemplateApplicationPlan {
  const modules = new Set(options.selectedModules ?? ['tasks', 'milestones', 'categories', 'checklists', 'automation', 'budget', 'reminders']);
  if (options.targetDate && options.targetDate < options.startDate) throw new Error('Target date must be on or after the start date');
  let scale = 1;
  if (options.targetDate) {
    const [sy, sm, sd] = options.startDate.split('-').map(Number) as [number, number, number];
    const [ty, tm, td] = options.targetDate.split('-').map(Number) as [number, number, number];
    const actual = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
    scale = Math.min(Math.max(actual / Math.max(template.durationDays, 1), 0.1), 6);
  }
  const enableKeys = new Set(options.enableAutomationRuleKeys ?? []);
  // Validate that every automation rule reference exists.
  const automationRules = modules.has('automation') ? template.modules.automationRuleKeys.map((key) => {
    const tpl: AutomationTemplate | undefined = automationTemplateByKey[key];
    if (!tpl) throw new Error(`Unknown automation template reference: ${key}`);
    const enabled = enableKeys.has(key);
    return { templateKey: key, title: tpl.title, enabled, requiresReview: true as const };
  }) : [];
  const ownership = options.ownership ?? 'shared';
  const sharing = options.sharing ?? (ownership === 'personal' ? 'private' : 'shared');
  return {
    templateKey: template.key, templateVersion: template.version,
    title: options.customize?.title?.trim() || template.title,
    category: template.category, startDate: options.startDate, targetDate: options.targetDate ?? null,
    ownership, sharing,
    tasks: modules.has('tasks') ? template.modules.tasks.map((t, index) => ({
      title: options.customize?.taskTitles?.[index]?.trim() || t.title,
      category: t.category ?? 'life', priority: t.priority ?? 'normal',
      dueDate: shiftIso(options.startDate, Math.round((t.dueOffsetDays ?? index) * scale)),
      stage: t.stage ?? null, estimatedMinutes: t.estimatedMinutes ?? null,
    })) : [],
    milestones: modules.has('milestones') ? template.modules.milestones.map((m, index) => ({
      title: m.title, dueDate: shiftIso(options.startDate, Math.round((m.dueOffsetDays ?? (index + 1) * 5) * scale)),
    })) : [],
    categories: modules.has('categories') ? template.modules.categories : [],
    checklists: modules.has('checklists') ? template.modules.checklists : [],
    automationRules,
    budget: modules.has('budget') && template.modules.suggestedBudget ? (options.customize?.budgetCategories ? { ...template.modules.suggestedBudget, categories: options.customize.budgetCategories } : template.modules.suggestedBudget) : null,
    reminders: modules.has('reminders') ? template.modules.reminderSchedule.map((r) => ({
      title: r.title, dueDate: shiftIso(options.startDate, Math.round(r.offsetDays * scale)),
      timeOfDay: r.timeOfDay ?? '09:00', category: r.category ?? 'task',
    })) : [],
    notices: [...template.notices, sharing === 'shared' ? 'Shared template creates a shared project/task set visible to both spouses.' : 'Personal template stays private to you.'],
    undoPlan: { supported: true, note: 'Applying creates new records tagged with this application id. Undo archives/deletes only those created records after confirmation and never touches existing records.' },
  };
}

/** Stable dedupe key preventing duplicate template application unless user forces it. */
export function templateApplicationDedupeKey(templateKey: string, version: number, scopeKey: string): string {
  return `${templateKey}:v${version}:${scopeKey}`;
}
