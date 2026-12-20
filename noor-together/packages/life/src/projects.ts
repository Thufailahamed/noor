/**
 * Life Projects, relocation/renovation/celebration catalogs and dependency planning (Phase 8.1).
 * Pure data and deterministic graph helpers; database rows are created by the API only when
 * the user applies or customizes a project/template.
 */

export const projectCategories = ['moving_home', 'home_renovation', 'wedding_preparation', 'family_celebration', 'travel', 'education', 'starting_business', 'hajj_preparation', 'umrah_preparation', 'household_improvement', 'custom'] as const;
export type ProjectCategory = (typeof projectCategories)[number];

export const projectCategoryMeta: Record<ProjectCategory, { label: string; coverArtKey: string; description: string }> = {
  moving_home: { label: 'Moving home', coverArtKey: 'project:moving-home', description: 'Plan a move from first budget through unpacking.' },
  home_renovation: { label: 'Home renovation', coverArtKey: 'project:renovation', description: 'Rooms, materials, contractors, milestones and before/after memories.' },
  wedding_preparation: { label: 'Wedding preparation', coverArtKey: 'project:wedding', description: 'Calm preparation checklist for a wedding or nikah celebration.' },
  family_celebration: { label: 'Family celebration', coverArtKey: 'project:celebration', description: 'Gatherings, guests, menu, gifts and thoughtful hosting.' },
  travel: { label: 'Travel', coverArtKey: 'project:travel', description: 'Plan a journey with tasks, documents and budget lines.' },
  education: { label: 'Education', coverArtKey: 'project:education', description: 'Study plans, applications and learning milestones.' },
  starting_business: { label: 'Starting a business', coverArtKey: 'project:business', description: 'Early planning tasks and milestones for a small venture.' },
  hajj_preparation: { label: 'Hajj preparation', coverArtKey: 'project:hajj', description: 'Practical planning checklist. Religious guidance requires qualified review and official sources.' },
  umrah_preparation: { label: 'Umrah preparation', coverArtKey: 'project:umrah', description: 'Practical travel planning. Religious guidance requires qualified review and official sources.' },
  household_improvement: { label: 'Household improvement', coverArtKey: 'project:home-improvement', description: 'Small home improvements with budget and maintenance follow-up.' },
  custom: { label: 'Custom project', coverArtKey: 'project:custom', description: 'A flexible shared project you design yourself.' },
};

export interface ProjectTemplateTask {
  key: string;
  title: string;
  category: string;
  stage?: string;
  priority?: 'low' | 'normal' | 'high';
  estimatedMinutes?: number;
  dueOffsetDays?: number;
  dependsOn?: string[];
  assigneeSuggestion?: 'either' | 'shared';
}

export interface ProjectTemplateMilestone {
  key: string;
  title: string;
  dueOffsetDays?: number;
  dependsOn?: string[];
}

export interface ProjectTemplate {
  key: string;
  category: ProjectCategory;
  title: string;
  description: string;
  coverArtKey: string;
  version: number;
  provenance: string;
  license: string;
  stages?: string[];
  tasks: ProjectTemplateTask[];
  milestones: ProjectTemplateMilestone[];
  budgetCategories: Array<{ category: string; suggestedBasisPoints: number; note?: string }>;
  checklists: Array<{ title: string; items: string[] }>;
  resourceHints?: string[];
  notices?: string[];
  religiousGuidanceReviewRequired?: boolean;
}

export const MOVING_HOME_STAGES = ['Initial planning', 'Budget preparation', 'Property search notes', 'Property comparison', 'Document preparation', 'Packing', 'Transportation arrangements', 'Utility setup', 'Address update checklist', 'Moving day', 'Unpacking', 'Household setup'] as const;

export const PROJECT_TEMPLATE_PROVENANCE = 'Original NOOR Together life project template';
export const PROJECT_TEMPLATE_LICENSE = 'NOOR Together original work license v1';

function moveTask(key: string, title: string, stage: string, dueOffsetDays: number, category: string, dependsOn?: string[], priority: 'low' | 'normal' | 'high' = 'normal', estimatedMinutes?: number): ProjectTemplateTask {
  return { key, title, stage, dueOffsetDays, category, dependsOn, priority, estimatedMinutes };
}

export const movingHomeTemplate: ProjectTemplate = {
  key: 'moving-home-default', category: 'moving_home', title: 'Moving Home Assistant', description: 'A 12-stage move plan with budget, room-based packing, documents, utilities and address updates. Edit every task and date freely.', coverArtKey: 'project:moving-home', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
  stages: [...MOVING_HOME_STAGES],
  tasks: [
    moveTask('move-plan', 'Agree target move date and must-haves', 'Initial planning', 0, 'planning', undefined, 'high', 30),
    moveTask('move-budget', 'Create the moving budget', 'Budget preparation', 3, 'finance', ['move-plan'], 'high', 45),
    moveTask('move-search', 'Save property search notes and criteria', 'Property search notes', 5, 'search', ['move-plan'], 'normal', 30),
    moveTask('move-compare', 'Compare shortlisted properties', 'Property comparison', 10, 'search', ['move-search'], 'normal', 45),
    moveTask('move-docs', 'Gather tenancy or purchase documents', 'Document preparation', 14, 'documents', ['move-budget'], 'high', 45),
    moveTask('move-insurance', 'Arrange home contents insurance quotes', 'Document preparation', 18, 'finance', ['move-docs'], 'normal', 30),
    moveTask('move-utilities-book', 'Book internet and utility transfers', 'Utility setup', 21, 'utilities', ['move-plan'], 'high', 30),
    moveTask('move-packing-plan', 'Create room-by-room packing plan', 'Packing', 21, 'packing', ['move-plan'], 'normal', 40),
    moveTask('move-declutter', 'Declutter one room at a time', 'Packing', 24, 'packing', ['move-packing-plan'], 'normal', 180),
    moveTask('move-pack-essential-box', 'Pack moving-day essentials box', 'Packing', 27, 'packing', ['move-packing-plan'], 'high', 30),
    moveTask('move-book-transport', 'Confirm movers or transport arrangements', 'Transportation arrangements', 25, 'logistics', ['move-plan'], 'high', 45),
    moveTask('move-parking', 'Check parking and access at both addresses', 'Transportation arrangements', 28, 'logistics', ['move-book-transport'], 'normal', 20),
    moveTask('move-address-list', 'Update address with banks, schools and services', 'Address update checklist', 28, 'admin', ['move-plan'], 'normal', 40),
    moveTask('move-cleaning', 'Arrange end-of-tenancy or deep clean', 'Moving day', 30, 'cleaning', ['move-declutter'], 'normal', 20),
    moveTask('move-day-kit', 'Prepare moving-day snack and charger kit', 'Moving day', 30, 'logistics', ['move-pack-essential-box'], 'low', 15),
    moveTask('move-unpack-kitchen', 'Unpack and set up kitchen basics', 'Unpacking', 32, 'unpacking', ['move-pack-essential-box'], 'normal', 90),
    moveTask('move-unpack-bedrooms', 'Set up bedrooms and linens', 'Unpacking', 33, 'unpacking', ['move-unpack-kitchen'], 'normal', 60),
    moveTask('move-register-locks', 'Check locks, alarms and emergency contacts', 'Household setup', 35, 'safety', ['move-unpack-bedrooms'], 'high', 30),
    moveTask('move-update-inventory', 'Update household inventory and warranty records', 'Household setup', 40, 'admin', ['move-unpack-kitchen'], 'low', 30),
  ],
  milestones: [
    { key: 'move-ms-plan', title: 'Move plan and budget agreed', dueOffsetDays: 5 },
    { key: 'move-ms-property', title: 'Property chosen', dueOffsetDays: 12, dependsOn: ['move-ms-plan'] },
    { key: 'move-ms-utilities', title: 'Utilities and transport booked', dueOffsetDays: 25, dependsOn: ['move-ms-property'] },
    { key: 'move-ms-moved', title: 'Moved in', dueOffsetDays: 30, dependsOn: ['move-ms-utilities'] },
    { key: 'move-ms-settled', title: 'Household set up', dueOffsetDays: 40, dependsOn: ['move-ms-moved'] },
  ],
  budgetCategories: [
    { category: 'movers_and_transport', suggestedBasisPoints: 2500 }, { category: 'rent_and_deposit', suggestedBasisPoints: 3500 },
    { category: 'packing_supplies', suggestedBasisPoints: 800 }, { category: 'cleaning', suggestedBasisPoints: 700 },
    { category: 'utilities_and_internet', suggestedBasisPoints: 800 }, { category: 'furniture_and_setup', suggestedBasisPoints: 1200 },
    { category: 'contingency', suggestedBasisPoints: 500 },
  ],
  checklists: [
    { title: 'Room-based packing list', items: ['Kitchen: wrap fragile dishes first', 'Bedrooms: label linen by room', 'Bathroom: keep first-night toiletries separate', 'Living room: pack books and decor in small boxes', 'Documents: keep a clearly labelled folder'] },
    { title: 'Moving-day essentials', items: ['Phone chargers', 'Water and simple snacks', 'Medication you use', 'Toilet paper and towels', 'Keys and access details'] },
    { title: 'Address update list', items: ['Bank and cards', 'Employer or school', 'Doctor and dentist', 'Subscription deliveries', 'Family and friends'] },
  ],
  resourceHints: ['Create a moving budget', 'Save property comparison notes to Decisions', 'Store quotes in the Document Vault', 'Add moving day to the shared calendar'],
  notices: ['No property listings or service bookings are provided. Service provider notes are entered manually.', 'This is a practical planning checklist, not legal or tenancy advice. Check local requirements yourself.'],
};

export const projectTemplates: ProjectTemplate[] = [
  movingHomeTemplate,
  {
    key: 'renovation-default', category: 'home_renovation', title: 'Home Renovation Planner', description: 'Plan one room or several rooms with inspiration, materials, contractor notes, costs and before/after memories.', coverArtKey: 'project:renovation', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    stages: ['Vision and scope', 'Room measurements', 'Inspiration board', 'Budget', 'Materials list', 'Contractor quotes', 'Scheduling', 'Work in progress', 'Snag list', 'After photos and warranty'],
    tasks: [
      { key: 'ren-scope', title: 'Agree scope and rooms for this renovation', category: 'planning', stage: 'Vision and scope', priority: 'high', dueOffsetDays: 2, estimatedMinutes: 30 },
      { key: 'ren-measure', title: 'Record room measurements and notes', category: 'planning', stage: 'Room measurements', dueOffsetDays: 5, dependsOn: ['ren-scope'], estimatedMinutes: 40 },
      { key: 'ren-inspiration', title: 'Create an inspiration board in Our Dreams', category: 'creative', stage: 'Inspiration board', dueOffsetDays: 7, dependsOn: ['ren-scope'], estimatedMinutes: 30 },
      { key: 'ren-budget', title: 'Set renovation budget with contingency', category: 'finance', stage: 'Budget', dueOffsetDays: 8, dependsOn: ['ren-measure'], priority: 'high', estimatedMinutes: 45 },
      { key: 'ren-materials', title: 'Build materials list and compare options', category: 'materials', stage: 'Materials list', dueOffsetDays: 14, dependsOn: ['ren-measure'], estimatedMinutes: 60 },
      { key: 'ren-quotes', title: 'Collect contractor notes and written quotes', category: 'contractor', stage: 'Contractor quotes', dueOffsetDays: 18, dependsOn: ['ren-materials'], priority: 'high', estimatedMinutes: 60 },
      { key: 'ren-schedule', title: 'Agree work dates and access arrangements', category: 'planning', stage: 'Scheduling', dueOffsetDays: 21, dependsOn: ['ren-quotes'], estimatedMinutes: 30 },
      { key: 'ren-before', title: 'Take before photographs and store receipts', category: 'documentation', stage: 'Work in progress', dueOffsetDays: 22, dependsOn: ['ren-schedule'], estimatedMinutes: 20 },
      { key: 'ren-snag', title: 'Walk through and record snag list', category: 'quality', stage: 'Snag list', dueOffsetDays: 35, dependsOn: ['ren-schedule'], estimatedMinutes: 30 },
      { key: 'ren-after', title: 'Take after photos and file warranty documents', category: 'documentation', stage: 'After photos and warranty', dueOffsetDays: 40, dependsOn: ['ren-snag'], estimatedMinutes: 30 },
    ],
    milestones: [
      { key: 'ren-ms-plan', title: 'Scope and budget agreed', dueOffsetDays: 8 },
      { key: 'ren-ms-quotes', title: 'Contractor and materials chosen', dueOffsetDays: 18, dependsOn: ['ren-ms-plan'] },
      { key: 'ren-ms-work', title: 'Renovation work completed', dueOffsetDays: 35, dependsOn: ['ren-ms-quotes'] },
      { key: 'ren-ms-done', title: 'Snag list resolved and warranty filed', dueOffsetDays: 40, dependsOn: ['ren-ms-work'] },
    ],
    budgetCategories: [{ category: 'materials', suggestedBasisPoints: 3500 }, { category: 'labour', suggestedBasisPoints: 3500 }, { category: 'design_and_permits', suggestedBasisPoints: 800 }, { category: 'furniture_and_finish', suggestedBasisPoints: 1200 }, { category: 'contingency', suggestedBasisPoints: 1000 }],
    checklists: [{ title: 'Contractor conversation notes', items: ['Scope and exclusions confirmed', 'Timeline and start date', 'Payment schedule', 'Warranty and handover', 'Who arranges materials', 'Waste removal'] }, { title: 'Room inspiration prompts', items: ['Lighting feel', 'Colour palette', 'Storage needs', 'Durable materials', 'Items to keep'] }],
    resourceHints: ['Link a renovation budget', 'Create a room inspiration board', 'Store contracts and warranty documents'],
    notices: ['Estimates are planning numbers, not professional quotations.', 'Do not attempt structural, electrical or plumbing work without qualified professionals and local permits.'],
  },
  {
    key: 'wedding-preparation', category: 'wedding_preparation', title: 'Wedding Preparation', description: 'A calm plan for a wedding or nikah celebration — guests, budget, documents and details you choose.', coverArtKey: 'project:wedding', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    tasks: [
      { key: 'wed-date', title: 'Agree preferred date and venue style', category: 'planning', dueOffsetDays: 3, priority: 'high' },
      { key: 'wed-budget', title: 'Set celebration budget and guest estimate', category: 'finance', dueOffsetDays: 7, dependsOn: ['wed-date'] },
      { key: 'wed-guests', title: 'Start manual guest list', category: 'guests', dueOffsetDays: 14, dependsOn: ['wed-date'] },
      { key: 'wed-docs', title: 'List documents to prepare and check requirements', category: 'documents', dueOffsetDays: 21 },
      { key: 'wed-menu', title: 'Discuss menu preferences', category: 'menu', dueOffsetDays: 28, dependsOn: ['wed-budget'] },
      { key: 'wed-invitations', title: 'Design invitations in Creative Studio', category: 'creative', dueOffsetDays: 35, dependsOn: ['wed-guests'] },
      { key: 'wed-day-plan', title: 'Write simple day-of timeline', category: 'planning', dueOffsetDays: 45, dependsOn: ['wed-menu', 'wed-invitations'] },
    ],
    milestones: [{ key: 'wed-ms-plan', title: 'Date and budget agreed', dueOffsetDays: 7 }, { key: 'wed-ms-guests', title: 'Guest list ready', dueOffsetDays: 21 }, { key: 'wed-ms-ready', title: 'Celebration plan complete', dueOffsetDays: 45 }],
    budgetCategories: [{ category: 'venue', suggestedBasisPoints: 3500 }, { category: 'food', suggestedBasisPoints: 3000 }, { category: 'attire', suggestedBasisPoints: 1500 }, { category: 'photography', suggestedBasisPoints: 1000 }, { category: 'decor', suggestedBasisPoints: 700 }, { category: 'contingency', suggestedBasisPoints: 300 }],
    checklists: [{ title: 'Personal preparation checklist', items: ['Documents folder', 'Budget tracker', 'Guest contacts (manual only)', 'Invitation wording', 'Day-of essentials bag'] }],
    notices: ['Do not assume specific cultural or religious practices; add only what reflects your own choices.'],
  },
  {
    key: 'family-celebration', category: 'family_celebration', title: 'Family Celebration Planner', description: 'Plan an anniversary, birthday, gathering, reunion or personal milestone.', coverArtKey: 'project:celebration', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    tasks: [
      { key: 'cel-theme', title: 'Choose a theme and mood', category: 'planning', dueOffsetDays: 2 },
      { key: 'cel-date', title: 'Confirm date, time and location', category: 'planning', dueOffsetDays: 4, dependsOn: ['cel-theme'] },
      { key: 'cel-guests', title: 'Add guest list manually', category: 'guests', dueOffsetDays: 10, dependsOn: ['cel-date'] },
      { key: 'cel-budget', title: 'Set celebration budget', category: 'finance', dueOffsetDays: 10, dependsOn: ['cel-theme'], priority: 'high' },
      { key: 'cel-menu', title: 'Plan menu and drinks', category: 'menu', dueOffsetDays: 18, dependsOn: ['cel-budget'] },
      { key: 'cel-shopping', title: 'Generate celebration shopping list', category: 'shopping', dueOffsetDays: 21, dependsOn: ['cel-menu'] },
      { key: 'cel-gifts', title: 'Record gift ideas for honourees', category: 'gifts', dueOffsetDays: 21 },
      { key: 'cel-invite', title: 'Design invitation in Creative Studio', category: 'creative', dueOffsetDays: 25, dependsOn: ['cel-date'] },
    ],
    milestones: [{ key: 'cel-ms-plan', title: 'Plan and budget agreed', dueOffsetDays: 10 }, { key: 'cel-ms-ready', title: 'Celebration ready', dueOffsetDays: 28 }],
    budgetCategories: [{ category: 'food', suggestedBasisPoints: 4000 }, { category: 'decor', suggestedBasisPoints: 1500 }, { category: 'gifts', suggestedBasisPoints: 2000 }, { category: 'activities', suggestedBasisPoints: 1500 }, { category: 'contingency', suggestedBasisPoints: 1000 }],
    checklists: [{ title: 'Hosting checklist', items: ['Seating and tableware', 'Guest dietary notes (only what they shared)', 'Serving order', 'Tidying plan', 'Photo moment'] }],
    notices: ['Invitations are created in NOOR Together and never sent externally.'],
  },
  {
    key: 'travel-planning', category: 'travel', title: 'Travel Planning', description: 'Prepare for a journey with documents, packing, itinerary and budget.', coverArtKey: 'project:travel', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    tasks: [
      { key: 'trav-dates', title: 'Agree travel dates and destination', category: 'planning', dueOffsetDays: 3 },
      { key: 'trav-budget', title: 'Set travel budget and savings target', category: 'finance', dueOffsetDays: 10, dependsOn: ['trav-dates'] },
      { key: 'trav-docs', title: 'Check passport and document validity', category: 'documents', dueOffsetDays: 14 },
      { key: 'trav-bookings', title: 'Record reservation references manually', category: 'logistics', dueOffsetDays: 21, dependsOn: ['trav-dates'] },
      { key: 'trav-itinerary', title: 'Draft day-by-day itinerary', category: 'planning', dueOffsetDays: 28, dependsOn: ['trav-bookings'] },
      { key: 'trav-packing', title: 'Complete shared and personal packing lists', category: 'packing', dueOffsetDays: 30, dependsOn: ['trav-itinerary'] },
      { key: 'trav-home', title: 'Arrange home care while away', category: 'household', dueOffsetDays: 33, dependsOn: ['trav-dates'] },
    ],
    milestones: [{ key: 'trav-ms-plan', title: 'Destination and budget set', dueOffsetDays: 10 }, { key: 'trav-ms-ready', title: 'Itinerary and packing ready', dueOffsetDays: 33 }],
    budgetCategories: [{ category: 'transport', suggestedBasisPoints: 3000 }, { category: 'accommodation', suggestedBasisPoints: 3500 }, { category: 'food', suggestedBasisPoints: 1500 }, { category: 'activities', suggestedBasisPoints: 1200 }, { category: 'buffer', suggestedBasisPoints: 800 }],
    checklists: [{ title: 'Before you leave', items: ['Share itinerary with a trusted contact', 'Pause deliveries', 'Unplug small appliances', 'Pack medications', 'Download offline maps'] }],
    notices: ['No bookings, property listings or live exchange rates are provided.'],
  },
  {
    key: 'education-planning', category: 'education', title: 'Education Planning', description: 'Organize a course, degree or study goal for one of you.', coverArtKey: 'project:education', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    tasks: [
      { key: 'edu-goal', title: 'Write the learning goal and why it matters', category: 'planning', dueOffsetDays: 2 },
      { key: 'edu-research', title: 'Shortlist courses or study routes', category: 'research', dueOffsetDays: 7, dependsOn: ['edu-goal'] },
      { key: 'edu-cost', title: 'Estimate tuition, materials and time', category: 'finance', dueOffsetDays: 10, dependsOn: ['edu-research'] },
      { key: 'edu-docs', title: 'Prepare application documents', category: 'documents', dueOffsetDays: 14, dependsOn: ['edu-research'] },
      { key: 'edu-schedule', title: 'Reserve weekly study time blocks', category: 'planning', dueOffsetDays: 17, dependsOn: ['edu-goal'] },
      { key: 'edu-start', title: 'Begin first module or unit', category: 'study', dueOffsetDays: 21, dependsOn: ['edu-schedule', 'edu-docs'] },
    ],
    milestones: [{ key: 'edu-ms-plan', title: 'Course and budget chosen', dueOffsetDays: 12 }, { key: 'edu-ms-start', title: 'Study started', dueOffsetDays: 21 }],
    budgetCategories: [{ category: 'tuition', suggestedBasisPoints: 7000 }, { category: 'materials', suggestedBasisPoints: 1500 }, { category: 'travel_or_equipment', suggestedBasisPoints: 1000 }, { category: 'buffer', suggestedBasisPoints: 500 }],
    checklists: [{ title: 'Study space setup', items: ['Quiet corner or desk', 'Required books or notes', 'Weekly calendar blocks', 'Progress notebook'] }],
  },
  {
    key: 'business-dream', category: 'starting_business', title: 'Starting a Business', description: 'Early-stage planning for a small household business idea.', coverArtKey: 'project:business', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    tasks: [
      { key: 'biz-idea', title: 'Describe the idea and who it helps', category: 'planning', dueOffsetDays: 3 },
      { key: 'biz-research', title: 'Note competitors and customer questions', category: 'research', dueOffsetDays: 10, dependsOn: ['biz-idea'] },
      { key: 'biz-costs', title: 'List start-up costs and monthly expenses', category: 'finance', dueOffsetDays: 14, dependsOn: ['biz-idea'], priority: 'high' },
      { key: 'biz-legal', title: 'Note registrations or licences to verify locally', category: 'compliance', dueOffsetDays: 17 },
      { key: 'biz-brand', title: 'Sketch a simple brand and first offer', category: 'creative', dueOffsetDays: 21, dependsOn: ['biz-research'] },
      { key: 'biz-test', title: 'Run a small low-cost test with one customer', category: 'validation', dueOffsetDays: 30, dependsOn: ['biz-costs', 'biz-brand'] },
    ],
    milestones: [{ key: 'biz-ms-plan', title: 'Idea and costs reviewed', dueOffsetDays: 14 }, { key: 'biz-ms-test', title: 'First small test completed', dueOffsetDays: 30 }],
    budgetCategories: [{ category: 'setup', suggestedBasisPoints: 3500 }, { category: 'tools_and_software', suggestedBasisPoints: 1500 }, { category: 'marketing', suggestedBasisPoints: 1500 }, { category: 'working_capital', suggestedBasisPoints: 3000 }, { category: 'contingency', suggestedBasisPoints: 500 }],
    checklists: [{ title: 'Before spending money', items: ['Talk to five potential customers', 'Check total cash needed for three months', 'Keep personal and business records separate', 'Verify local rules with official sources'] }],
    notices: ['NOOR Together does not provide legal, tax or investment advice and never moves or invests money.'],
  },
  {
    key: 'hajj-preparation', category: 'hajj_preparation', title: 'Hajj Preparation (practical)', description: 'A practical preparation checklist only. For rituals and religious rulings, consult qualified scholars and official authorities.', coverArtKey: 'project:hajj', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    tasks: [
      { key: 'hajj-docs', title: 'Check passport, permits and official requirements', category: 'documents', dueOffsetDays: 7 },
      { key: 'hajj-budget', title: 'Create practical Hajj savings and budget plan', category: 'finance', dueOffsetDays: 14, dependsOn: ['hajj-docs'] },
      { key: 'hajj-travel', title: 'Record travel and accommodation notes', category: 'travel', dueOffsetDays: 21 },
      { key: 'hajj-packing', title: 'Prepare packing checklist', category: 'packing', dueOffsetDays: 28, dependsOn: ['hajj-travel'] },
      { key: 'hajj-medical', title: 'Check vaccinations and health requirements via official sources', category: 'health', dueOffsetDays: 30 },
      { key: 'hajj-home', title: 'Arrange home and family responsibilities while away', category: 'household', dueOffsetDays: 35 },
    ],
    milestones: [{ key: 'hajj-ms-plan', title: 'Practical plan and budget ready', dueOffsetDays: 21 }, { key: 'hajj-ms-ready', title: 'Documents and packing ready', dueOffsetDays: 35 }],
    budgetCategories: [{ category: 'travel', suggestedBasisPoints: 3500 }, { category: 'accommodation', suggestedBasisPoints: 3500 }, { category: 'food', suggestedBasisPoints: 1500 }, { category: 'essentials', suggestedBasisPoints: 1000 }, { category: 'buffer', suggestedBasisPoints: 500 }],
    checklists: [{ title: 'Practical preparation', items: ['Official documents folder', 'Emergency contacts written down', 'Medication plan with a doctor', 'Simple packing list', 'Home care plan'] }],
    notices: ['This template contains practical planning tasks only. It does not provide religious rulings or ritual guidance; consult qualified scholars and official pilgrimage authorities.'],
    religiousGuidanceReviewRequired: true,
  },
  {
    key: 'umrah-preparation', category: 'umrah_preparation', title: 'Umrah Preparation (practical)', description: 'A practical preparation checklist only. For rituals and religious rulings, consult qualified scholars and official authorities.', coverArtKey: 'project:umrah', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    tasks: [
      { key: 'umrah-docs', title: 'Check passport, visa and official travel requirements', category: 'documents', dueOffsetDays: 5 },
      { key: 'umrah-budget', title: 'Set a practical Umrah budget', category: 'finance', dueOffsetDays: 10, dependsOn: ['umrah-docs'] },
      { key: 'umrah-travel', title: 'Record flight and stay notes manually', category: 'travel', dueOffsetDays: 14 },
      { key: 'umrah-packing', title: 'Prepare packing checklist', category: 'packing', dueOffsetDays: 18, dependsOn: ['umrah-travel'] },
      { key: 'umrah-home', title: 'Arrange home care while away', category: 'household', dueOffsetDays: 21 },
    ],
    milestones: [{ key: 'umrah-ms-plan', title: 'Practical plan and budget ready', dueOffsetDays: 12 }, { key: 'umrah-ms-ready', title: 'Packing ready', dueOffsetDays: 21 }],
    budgetCategories: [{ category: 'travel', suggestedBasisPoints: 3500 }, { category: 'accommodation', suggestedBasisPoints: 3500 }, { category: 'food', suggestedBasisPoints: 1500 }, { category: 'essentials', suggestedBasisPoints: 1000 }, { category: 'buffer', suggestedBasisPoints: 500 }],
    checklists: [{ title: 'Practical preparation', items: ['Official documents folder', 'Emergency contacts', 'Packing list', 'Home care plan'] }],
    notices: ['This template contains practical planning tasks only. It does not provide religious rulings or ritual guidance; consult qualified scholars and official pilgrimage authorities.'],
    religiousGuidanceReviewRequired: true,
  },
  {
    key: 'household-improvement', category: 'household_improvement', title: 'Household Improvement', description: 'Small home upgrades with budget, tasks and maintenance follow-up.', coverArtKey: 'project:home-improvement', version: 1, provenance: PROJECT_TEMPLATE_PROVENANCE, license: PROJECT_TEMPLATE_LICENSE,
    tasks: [
      { key: 'home-list', title: 'List improvements that would help daily life', category: 'planning', dueOffsetDays: 2 },
      { key: 'home-priority', title: 'Choose one improvement to start', category: 'planning', dueOffsetDays: 4, dependsOn: ['home-list'] },
      { key: 'home-budget', title: 'Estimate budget and compare options', category: 'finance', dueOffsetDays: 7, dependsOn: ['home-priority'] },
      { key: 'home-schedule', title: 'Plan a weekend for the work', category: 'planning', dueOffsetDays: 10, dependsOn: ['home-budget'] },
      { key: 'home-maintenance', title: 'Add follow-up maintenance reminder', category: 'maintenance', dueOffsetDays: 12, dependsOn: ['home-schedule'] },
    ],
    milestones: [{ key: 'home-ms-plan', title: 'Improvement and budget chosen', dueOffsetDays: 7 }, { key: 'home-ms-done', title: 'Improvement completed', dueOffsetDays: 14 }],
    budgetCategories: [{ category: 'materials', suggestedBasisPoints: 5000 }, { category: 'tools', suggestedBasisPoints: 2000 }, { category: 'help_or_labour', suggestedBasisPoints: 2000 }, { category: 'contingency', suggestedBasisPoints: 1000 }],
    checklists: [{ title: 'Before starting', items: ['Measure twice', 'Check what you already own', 'Plan safe disposal', 'Ask for help with anything electrical or structural'] }],
  },
];

export const projectTemplateByKey: Record<string, ProjectTemplate> = Object.fromEntries(projectTemplates.map((t) => [t.key, t]));

/** Dependency graph utilities. Inputs reference task keys/ids. */
export interface DependencyNode { id: string; dependsOn?: string[]; [key: string]: unknown }

/** Returns nodes involved in at least one cycle (empty when acyclic). */
export function detectDependencyCycles(nodes: DependencyNode[]): string[] {
  const ids = new Set(nodes.map((n) => n.id));
  const adjacency = new Map<string, string[]>();
  for (const n of nodes) adjacency.set(n.id, (n.dependsOn ?? []).filter((d) => ids.has(d)));
  const state = new Map<string, 0 | 1 | 2>(); // 0 unvisited, 1 visiting, 2 done
  const stack: string[] = [];
  const cycleNodes = new Set<string>();
  const visit = (id: string): boolean => {
    state.set(id, 1); stack.push(id);
    for (const dep of adjacency.get(id) ?? []) {
      if (state.get(dep) === 1) {
        const idx = stack.indexOf(dep);
        for (let i = idx; i < stack.length; i++) cycleNodes.add(stack[i]!);
        return true;
      }
      if (state.get(dep) !== 2 && visit(dep)) {
        // Continue to find all cycle nodes but keep marking.
      }
    }
    stack.pop(); state.set(id, 2);
    return false;
  };
  for (const n of nodes) if (!state.get(n.id)) visit(n.id);
  return [...cycleNodes].sort();
}

/** Topological ordering with deterministic tie-break by id; returns cycle info when cyclic. */
export function topologicalOrder(nodes: DependencyNode[]): { ok: boolean; order: string[]; cycles: string[] } {
  const cycles = detectDependencyCycles(nodes);
  if (cycles.length) return { ok: false, order: [], cycles };
  const ids = new Set(nodes.map((n) => n.id));
  const remaining = new Map<string, Set<string>>();
  for (const n of nodes) remaining.set(n.id, new Set((n.dependsOn ?? []).filter((d) => ids.has(d))));
  const order: string[] = [];
  while (remaining.size) {
    const ready = [...remaining.entries()].filter(([, deps]) => deps.size === 0).map(([id]) => id).sort();
    if (!ready.length) return { ok: false, order, cycles: [...remaining.keys()].sort() };
    const next = ready[0]!;
    order.push(next); remaining.delete(next);
    for (const deps of remaining.values()) deps.delete(next);
  }
  return { ok: true, order, cycles: [] };
}

export interface ProjectProgressInput {
  tasks: Array<{ status: string; dueDate?: string | null; stage?: string | null }>;
  milestones: Array<{ status?: string; done?: boolean; dueDate?: string | null }>;
}

/** Neutral project progress. Milestones count 40%, tasks 60%. No failure interpretation for missed dates. */
export function computeProjectProgress(input: ProjectProgressInput): { progressBasisPoints: number; taskPercent: number | null; milestonePercent: number | null; completedTasks: number; totalTasks: number; completedMilestones: number; totalMilestones: number; overdueTasks: number; nextDueDate: string | null } {
  const tasks = input.tasks; const milestones = input.milestones;
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const completedMilestones = milestones.filter((m) => m.done || m.status === 'done').length;
  const taskRatio = tasks.length ? completedTasks / tasks.length : null;
  const milestoneRatio = milestones.length ? completedMilestones / milestones.length : null;
  let progress: number;
  if (taskRatio !== null && milestoneRatio !== null) progress = Math.round(taskRatio * 6000 + milestoneRatio * 4000);
  else if (taskRatio !== null) progress = Math.round(taskRatio * 10_000);
  else if (milestoneRatio !== null) progress = Math.round(milestoneRatio * 10_000);
  else progress = 0;
  const today = new Date().toISOString().slice(0, 10);
  const overdueTasks = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < today).length;
  const pendingDates = [...tasks.filter((t) => t.status !== 'done' && t.dueDate).map((t) => t.dueDate!), ...milestones.filter((m) => !(m.done || m.status === 'done') && m.dueDate).map((m) => m.dueDate!)].sort();
  return {
    progressBasisPoints: Math.min(10_000, Math.max(0, progress)), taskPercent: taskRatio === null ? null : Math.round(taskRatio * 100),
    milestonePercent: milestoneRatio === null ? null : Math.round(milestoneRatio * 100),
    completedTasks, totalTasks: tasks.length, completedMilestones, totalMilestones: milestones.length,
    overdueTasks, nextDueDate: pendingDates[0] ?? null,
  };
}

export interface AppliedProjectPlan {
  templateKey: string; version: number; title: string; startDate: string; targetDate: string | null;
  tasks: Array<{ templateKey: string; title: string; category: string; stage: string | null; priority: 'low' | 'normal' | 'high'; estimatedMinutes: number | null; dueDate: string | null; dependsOn: string[] }>;
  milestones: Array<{ templateKey: string; title: string; dueDate: string | null; dependsOn: string[] }>;
  budgetCategories: ProjectTemplate['budgetCategories'];
  checklists: ProjectTemplate['checklists'];
  notices: string[];
}

function shiftDate(startDate: string, offsetDays: number): string {
  const [y, m, d] = startDate.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + offsetDays)).toISOString().slice(0, 10);
}

/** Applies a project template to a custom start date and optional target date (scales offsets to fit). */
export function buildProjectFromTemplate(template: ProjectTemplate, input: { startDate: string; targetDate?: string | null; selectedModules?: Array<'tasks' | 'milestones' | 'budget' | 'checklists'> }): AppliedProjectPlan {
  const modules = new Set(input.selectedModules ?? ['tasks', 'milestones', 'budget', 'checklists']);
  let scale = 1;
  if (input.targetDate) {
    const spanDefault = Math.max(...template.tasks.map((t) => t.dueOffsetDays ?? 0), ...template.milestones.map((m) => m.dueOffsetDays ?? 0), 1);
    const [sy, sm, sd] = input.startDate.split('-').map(Number) as [number, number, number];
    const [ty, tm, td] = input.targetDate.split('-').map(Number) as [number, number, number];
    const actual = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
    if (actual < 0) throw new Error('Target date must be on or after the start date');
    scale = Math.min(Math.max(actual / spanDefault, 0.1), 5);
  }
  const due = (offset?: number) => offset === undefined ? null : shiftDate(input.startDate, Math.round(offset * scale));
  return {
    templateKey: template.key, version: template.version, title: template.title, startDate: input.startDate, targetDate: input.targetDate ?? null,
    tasks: modules.has('tasks') ? template.tasks.map((t) => ({
      templateKey: t.key, title: t.title, category: t.category, stage: t.stage ?? null, priority: t.priority ?? 'normal',
      estimatedMinutes: t.estimatedMinutes ?? null, dueDate: due(t.dueOffsetDays), dependsOn: t.dependsOn ?? [],
    })) : [],
    milestones: modules.has('milestones') ? template.milestones.map((m) => ({ templateKey: m.key, title: m.title, dueDate: due(m.dueOffsetDays), dependsOn: m.dependsOn ?? [] })) : [],
    budgetCategories: modules.has('budget') ? template.budgetCategories : [],
    checklists: modules.has('checklists') ? template.checklists : [],
    notices: template.notices ?? [],
  };
}

/* ---------------------------------------------------------------- Celebrations ------------------------------- */

export const celebrationTypes = ['anniversary', 'nikah', 'wedding', 'eid', 'iftar', 'family_reunion', 'birthday', 'personal_milestone', 'custom'] as const;
export type CelebrationType = (typeof celebrationTypes)[number];

export interface CelebrationTemplate {
  key: string; type: CelebrationType; title: string; description: string; coverArtKey: string;
  theme: { mood: string; palette: string[] };
  suggestedTasks: string[];
  menuIdeas: string[];
  shoppingItems: string[];
  giftIdeas: string[];
  decorationIdeas: string[];
  checklist: string[];
  original: true;
}

export const celebrationTemplates: CelebrationTemplate[] = [
  { key: 'celebration-anniversary', type: 'anniversary', title: 'Anniversary evening', description: 'A warm, flexible plan for marking another year together.', coverArtKey: 'celebration:anniversary', theme: { mood: 'Warm and intimate', palette: ['#D45D8C', '#C5A46D', '#FAF7EF'] }, suggestedTasks: ['Choose a quiet evening', 'Plan a simple menu', 'Write a short note to each other', 'Choose a small meaningful gift'], menuIdeas: ['Home-cooked favourite', 'Tea and dessert'], shoppingItems: ['Fresh flowers', 'Dessert ingredients'], giftIdeas: ['Handwritten letter', 'Memory film', 'Small shared experience'], decorationIdeas: ['Candles', 'Photo strip of favourite memories'], checklist: ['Book or clear the evening', 'Arrange a simple surprise if wanted', 'Prepare a memory album link'], original: true },
  { key: 'celebration-nikah', type: 'nikah', title: 'Nikah celebration', description: 'A calm plan you can adapt to your own family and cultural choices.', coverArtKey: 'celebration:nikah', theme: { mood: 'Soft and celebratory', palette: ['#A69BCB', '#C5A46D', '#FFF8FB'] }, suggestedTasks: ['Agree date and guest count', 'Plan budget and menu', 'Design invitation in Creative Studio', 'Prepare documents folder'], menuIdeas: ['Family favourite dishes', 'Tea and sweets'], shoppingItems: ['Serving ware if needed', 'Decorations'], giftIdeas: ['Keepsake album', 'Engraved keepsake'], decorationIdeas: ['Soft lighting', 'Simple floral arrangement'], checklist: ['Guest list (manual)', 'Menu', 'Invitation design', 'Day-of schedule'], original: true },
  { key: 'celebration-wedding', type: 'wedding', title: 'Wedding celebration', description: 'Wider celebration planning with budget and guest care.', coverArtKey: 'celebration:wedding', theme: { mood: 'Elegant and joyful', palette: ['#B74472', '#FAF7EF', '#91B6A0'] }, suggestedTasks: ['Confirm guest estimate', 'Agree menu', 'Plan music and photos', 'Organize day-of essentials'], menuIdeas: ['Shared family dishes', 'Dessert table'], shoppingItems: ['Table settings', 'Guests favours if wanted'], giftIdeas: ['Memory book', 'Framed letter'], decorationIdeas: ['Florals', 'Entrance lights'], checklist: ['Venue notes', 'Timeline', 'Guest transport notes', 'Photo list'], original: true },
  { key: 'celebration-eid', type: 'eid', title: 'Eid gathering', description: 'A joyful home gathering without assumed customs.', coverArtKey: 'celebration:eid', theme: { mood: 'Bright and welcoming', palette: ['#286B68', '#C5A46D', '#FAF7EF'] }, suggestedTasks: ['Agree hosting or visiting plan', 'Plan menu', 'Prepare home or table', 'Note gift ideas for children and family'], menuIdeas: ['Family recipes', 'Dates and tea', 'Festive sweets'], shoppingItems: ['Dates', 'Tea', 'Serving napkins'], giftIdeas: ['Simple wrapped treats', 'Eid greeting card'], decorationIdeas: ['Lanterns', 'Fresh flowers'], checklist: ['Guest times', 'Menu', 'Gift wrapping', 'House reset before guests'], original: true },
  { key: 'celebration-iftar', type: 'iftar', title: 'Iftar gathering', description: 'Host an iftar with a calm preparation checklist.', coverArtKey: 'celebration:iftar', theme: { mood: 'Peaceful and generous', palette: ['#286B68', '#E5F3ED', '#C5A46D'] }, suggestedTasks: ['Confirm guest count', 'Plan iftar menu', 'Check tableware', 'Prepare shopping list'], menuIdeas: ['Dates and water', 'Soup', 'Simple main', 'Fruit platter'], shoppingItems: ['Dates', 'Soup ingredients', 'Fruit'], giftIdeas: ['Small date boxes for guests'], decorationIdeas: ['Warm table lamp', 'Simple cloth runner'], checklist: ['Guest count', 'Menu', 'Serving times', 'Takeaway containers if needed'], original: true },
  { key: 'celebration-family-reunion', type: 'family_reunion', title: 'Family reunion', description: 'Gather family for a relaxed shared meal or afternoon.', coverArtKey: 'celebration:reunion', theme: { mood: 'Relaxed and warm', palette: ['#E9B39A', '#91B6A0', '#FAF7EF'] }, suggestedTasks: ['Choose date and location', 'Share a simple food sign-up', 'Plan activities for children', 'Arrange seating'], menuIdeas: ['Potluck dishes', 'Picnic platter'], shoppingItems: ['Paper cups', 'Snacks', 'Cool drinks'], giftIdeas: ['Family photo print', 'Thank-you note'], decorationIdeas: ['Outdoor mat', 'Simple banner'], checklist: ['Location details', 'Food list', 'Seating', 'Clean-up plan'], original: true },
  { key: 'celebration-birthday', type: 'birthday', title: 'Birthday celebration', description: 'A cheerful plan for a family birthday.', coverArtKey: 'celebration:birthday', theme: { mood: 'Playful and cosy', palette: ['#E9B39A', '#A69BCB', '#C5A46D'] }, suggestedTasks: ['Choose a theme', 'Plan cake and menu', 'Note gift ideas', 'Plan a small surprise'], menuIdeas: ['Birthday cake', 'Favourite meal'], shoppingItems: ['Candles', 'Cake ingredients'], giftIdeas: ['Book', 'Hobby starter kit', 'Handmade card'], decorationIdeas: ['Simple banner', 'Fairy lights'], checklist: ['Guest list', 'Cake', 'Gift', 'Camera ready'], original: true },
  { key: 'celebration-milestone', type: 'personal_milestone', title: 'Personal milestone', description: 'Mark a graduation, new home, new job or personal achievement.', coverArtKey: 'celebration:milestone', theme: { mood: 'Proud and reflective', palette: ['#23334D', '#C5A46D', '#FAF7EF'] }, suggestedTasks: ['Choose how to mark the moment', 'Pick a meaningful keepsake', 'Plan a small gathering or quiet dinner'], menuIdeas: ['Favourite takeaway or home meal'], shoppingItems: ['Card', 'Small keepsake'], giftIdeas: ['Memory film', 'Framed photo', 'Experience together'], decorationIdeas: ['Photo display', 'Written toast'], checklist: ['Who to invite', 'Keepsake', 'Photos', 'Thank-you notes'], original: true },
  { key: 'celebration-custom', type: 'custom', title: 'Custom celebration', description: 'Start from a blank, flexible celebration plan.', coverArtKey: 'celebration:custom', theme: { mood: 'Yours to design', palette: ['#286B68', '#D45D8C', '#FAF7EF'] }, suggestedTasks: ['Describe what you are celebrating', 'Choose date and time'], menuIdeas: [], shoppingItems: [], giftIdeas: [], decorationIdeas: [], checklist: [], original: true },
];

export const giftStatuses = ['idea', 'considered', 'purchased', 'wrapped', 'given'] as const;
export const giftOccasions = ['anniversary', 'birthday', 'eid', 'wedding', 'graduation', 'thank_you', 'just_because', 'custom'] as const;

/** Anniversary planning timeline helper: suggests preparation beats relative to the date. */
export function anniversaryPreparationPlan(daysUntil: number, opts: { shared: boolean; surprise: boolean }): {
  stage: string; suggestions: Array<{ key: string; title: string; detail: string }>; privacyNote: string;
} {
  const suggestions: Array<{ key: string; title: string; detail: string }> = [];
  if (daysUntil > 30) suggestions.push({ key: 'idea', title: 'Save a few date and gift ideas', detail: 'No rush — collect thoughts privately or together.' });
  if (daysUntil <= 30 && daysUntil > 14) suggestions.push({ key: 'choose', title: 'Choose how you would like to mark the day', detail: 'A quiet dinner, a day out, or a simple tea together all count.' });
  if (daysUntil <= 14 && daysUntil > 3) suggestions.push({ key: 'reserve', title: 'Make any reservations yourself', detail: 'NOOR Together does not book or purchase anything; add notes manually after you arrange it.' });
  if (daysUntil <= 7) suggestions.push({ key: 'prepare', title: 'Prepare a note, card or memory film', detail: 'Creative Studio can help make a card or memory film.' });
  if (daysUntil <= 1) suggestions.push({ key: 'day', title: 'Keep the day gentle', detail: 'Re-read your plan, share the timeline if it is a joint plan, and enjoy the day.' });
  return {
    stage: daysUntil > 30 ? 'Early ideas' : daysUntil > 14 ? 'Planning' : daysUntil > 3 ? 'Confirming' : daysUntil > 1 ? 'Final touches' : 'Almost here',
    suggestions,
    privacyNote: opts.surprise
      ? 'Surprise plans are private to you. They are never included in shared dashboards, notifications, search results, calendar exports or realtime events.'
      : 'Shared plans are visible to both of you and can be edited together.',
  };
}
