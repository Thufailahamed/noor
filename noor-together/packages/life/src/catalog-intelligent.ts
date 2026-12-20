/**
 * Phase 8.1 Intelligent Life palette, artwork metadata library, planning room 2.0 objects and
 * unified search ranking. Original work — no third-party imagery or emoji primary artwork.
 */

import { automationTemplates } from './automation';
import { planningTemplateCatalog, planningTemplateCategories } from './templates';
import { projectTemplates } from './projects';
import { giftStatuses, giftOccasions } from './projects';

export const intelligentLifePalette = {
  deepTeal: '#286B68', sage: '#91B6A0', softMint: '#E5F3ED', warmIvory: '#FAF7EF',
  champagne: '#C5A46D', midnightNavy: '#23334D', softLavender: '#A69BCB', warmPeach: '#E9B39A',
} as const;

export const intelligentArtCategoryTargets = {
  automation: 30, daily_planning: 20, morning_briefing: 20, evening_review: 20, routine: 30,
  grocery_meal: 30, financial_scenario: 30, project: 30, moving_home: 20, renovation: 20,
  celebration: 30, gift: 20, room_objects: 30, template_cover: 30,
} as const;

export type IntelligentArtCategory = keyof typeof intelligentArtCategoryTargets;

const split = (s: string) => s.split('|').map((x) => x.trim()).filter(Boolean);

const intelligentArtNames: Record<IntelligentArtCategory, string[]> = {
  automation: split('Rule morning card|Trigger bell|Condition branches|Action garden path|Automation preview lens|Pause ribbon|Loop guard shield|Execution history scroll|Template library shelf|Confirmed action seal|Draft envelope|Workflow depth steps|Grocery generation spark|Trip packing rule|Bill reminder rule|Anniversary planning rule|Project milestone rule|Maintenance schedule rule|Pantry restock rule|Meal suggestion rule|Savings milestone rule|Family birthday rule|Weekend reset rule|Ramadan prep rule|Planet of rules orbit|Calm automation desk|Rule blueprint roll|Idempotent stamp|Permission key|Outbox stream'),
  daily_planning: split('Day timeline arc|Morning window|Fixed appointment pin|Flexible task card|Reserved focus block|Quiet break cup|Suggested slot glow|Evening wind-down|Weekly strip|Priorities ribbon|Flexible rearrange arrows|Family command center desk|Today together card|Upcoming celebration strip|Household needs note|Shared goal compass|Quick capture pen|Daily plan notebook|Schedule preview sheet|Gentle reschedule leaf'),
  morning_briefing: split('Sunrise window|Tea and briefing card|Morning schedule scroll|Reminder bell soft|Today meal tray|Shared activity ticket|Deadline lantern|Goal pebble jar|Reflection quote card|Calm notification envelope|Bedside planner|Morning light curtains|Weekend breakfast table|Notebook and pen|Weather-free window scene|Birds on sill|Morning stretch clock|Family calendar flip|Warm cup steam|Open shutters'),
  evening_review: split('Evening lamp glow|Unfinished task envelope|Tomorrow preview card|Household needs basket|Prep checklist board|Gentle moon window|Cushion and planner|Tea before bed|Closing notebook|Soft calendar peek|Reflection journal|Rescheduled task leaf|Calm bedtime shelf|Slippers by chair|Evening tea tray|Nightstand clock|Folded blanket|Quiet house silhouette|Star window|Goodnight lantern'),
  routine: split('Cleaning caddy|Laundry basket rhythm|Grocery tote routine|Batch cooking pots|Appliance check tag|Bill folder rhythm|Pet bowl routine|Plant watering can|Family visit calendar|Weekend reset tray|Vacation pause hammock|Seasonal wreath|Responsibility rotation wheel|Unassigned task pool|Accept task envelope|Availability calendar card|Temporary reassignment note|Household checklist clipboard|Morning routine tray|Evening routine tray|Weekly reset card|Monthly review ledger|Ramadan prep basket|Eid home tray|Balcony garden kit|Fridge check list|Pantry shelf labels|Bed linen stack|Recycling bins|Shared chore calendar'),
  grocery_meal: split('Ingredient dictionary jar|Measuring cups|Kitchen scale|Unit conversion cards|Serving adjust bowl|Pantry deduction shelf|Leftover container|Freezer labels|Weekly meal plan grid|Recipe card stack|Suhoor tray|Iftar date bowl|Batch cooking pot|Shopping list clipboard|Grocery budget envelope|Favourite recipes bookmark|Cuisine spice tin|Allergen note card|Variety calendar wheel|Market basket|Meal prep calendar|Soup pot|Fresh herbs|Flatbread board|Yoghurt bowl|Grain jar|Grocery receipt|Recipe swap arrows|Ingredient reuse path|Kitchen timer'),
  financial_scenario: split('Cash flow river|Forecast horizon bar|Scenario slider|Home move calculator|Vehicle plan card|Family holiday jar|Business seed pot|Education fund book|Hajj savings envelope|Umrah savings envelope|Emergency fund umbrella|Budget breakdown plates|Subscription stack|Bill calendar fan|Income expectation letter|Confirmed obligation pin|Planned expense envelope|Estimated income cloud|Balance line graph|Zero-return ruler|Goal completion flag|Compare scenarios scales|Affordability table|Renovation budget roll|Trip budget map|Debt schedule ladder|Reminder note|Financial insight telescope|Dismissed insight leaf|Household ledger book'),
  project: split('Moving boxes stack|Renovation blueprint|Wedding notebook|Celebration table|Travel journal|Education books|Business seed card|Hajj practical checklist|Umrah practical checklist|Home improvement toolbox|Project shelf|Milestone flag path|Dependency chain links|Project timeline strip|Budget link tag|Calendar link pin|Decision note card|Resource link ribbon|Project cover moving|Project cover renovation|Project cover wedding|Project cover celebration|Project cover travel|Project cover education|Project cover business|Project cover hajj|Project cover umrah|Project cover home|Project cover custom|Project archive box'),
  moving_home: split('Moving checklist scroll|Room based boxes|Utility setup plug|Address update postcard|Moving day kit|Property comparison board|Packing tape roll|Essential box|Keys handover|Movers truck note|Settling in plant|New door mat|Shelf liners|Labeled linen box|Kitchen first box|Bedroom setup kit|Home care note|Deposit folder|Meter reading card|Neighbourhood walk map'),
  renovation: split('Room inspiration board|Paint swatch fan|Tile samples|Material list ledger|Contractor notes pad|Renovation timeline|Before photo frame|After photo frame|Warranty folder|Snag list clipboard|Lighting plan sketch|Storage wishlist|Room measure tape|Planner desk renovation|Dust sheet|Safe work notice card|Budget envelope renovation|Fixture mood card|Quiet refresh corner|Finished room lamp'),
  celebration: split('Anniversary table|Nikah invitation card|Wedding aisle flowers|Eid lantern table|Iftar gathering table|Family reunion picnic|Birthday cake stand|Graduation keepsake|Gift table|Guest list notebook|Menu card fan|Decoration lanterns|Celebration photo strip|Memory film reel|Invitation envelope|Candle centrepiece|Tea and sweets tray|Fairy lights|Celebration banner|Keepsake box|Date night table|Surprise planning folder|Budget envelope celebration|Gift wrap station|Card writing desk|Hosting checklist|Guest towel basket|Fruit platter|Welcome mat|Celebration album'),
  gift: split('Gift idea notebook|Wrapped gift box|Gift tag|Recipient card|Occasion ribbon|Budget note|Product link card|Delivery note|Wrapping task list|Private surprise folder|Anniversary gift envelope|Birthday gift bag|Eid gift pouch|Thank you card|Handwritten message|Gift planning timeline|Saved idea jar|Gift status stamp|Gift planner desk|Thoughtful gift seed'),
  room_objects: split('Alarm clock|Animated wall calendar|Refrigerator|Pantry cabinet|Interactive planning desk|Savings jar|Travel globe|Gift box|Toolbox shelf|Dining table|Shared noticeboard|Floor lamp glow|Woven rug|Potted olive tree|Window bench|Tea tray|Planning bookshelf|Document cabinet|Shopping basket|Recipe collection shelf|Comfortable armchair|Round side table|Dream board easel|Travel map frame|Travel suitcase|Household basket|Seasonal decoration box|Writing desk drawer|Cushion|Family photo frame'),
  template_cover: split('Newlywed home template cover|Newlywed money template cover|Weekly reset template cover|Weekly laundry template cover|Monthly budget template cover|Savings check template cover|Moving home template cover|Minimal moving template cover|Renovation template cover|Kitchen refresh template cover|Travel template cover|Weekend trip template cover|Anniversary template cover|Homemade anniversary template cover|Ramadan preparation template cover|Ramadan kitchen template cover|Eid preparation template cover|Eid cards template cover|Hajj practical template cover|Hajj packing template cover|Umrah practical template cover|Umrah savings template cover|Business template cover|Business offer template cover|Education template cover|Study rhythm template cover|Annual planning template cover|Shared goals template cover|Celebration template cover|Family gathering template cover'),
};

export const INTELLIGENT_ART_PROVENANCE = 'Original NOOR Together procedural artwork (Intelligent Life 8.1)';
export const INTELLIGENT_ART_LICENSE = 'NOOR Together original work license v1 — owned by NOOR Together, no third-party imagery';

export interface IntelligentArtworkAsset {
  id: string; category: IntelligentArtCategory; slug: string; name: string; artKey: string;
  provenance: string; license: string; position: number;
}

/** Full Phase 8.1 artwork metadata inventory (390 entries, 14 categories). */
export function intelligentLifeArtworkAssets(): IntelligentArtworkAsset[] {
  const out: IntelligentArtworkAsset[] = [];
  let position = 1000;
  for (const [category, names] of Object.entries(intelligentArtNames) as [IntelligentArtCategory, string[]][]) {
    names.forEach((name, index) => {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      out.push({
        id: `life-art-81:${category}:${slug}`, category, slug, name, artKey: `8.1:${category}:${index}`,
        provenance: INTELLIGENT_ART_PROVENANCE, license: INTELLIGENT_ART_LICENSE, position: position++,
      });
    });
  }
  return out;
}

export const intelligentArtworkCounts: Record<IntelligentArtCategory, number> = Object.fromEntries(
  (Object.entries(intelligentArtNames) as [IntelligentArtCategory, string[]][]).map(([k, v]) => [k, v.length]),
) as Record<IntelligentArtCategory, number>;

/* ---------------------------------------------------------------- Planning Room 2.0 -------------------------- */

export interface PlanningRoomV2Object {
  key: string; title: string; description: string; objectKey: string; actionKey: string;
  route: string; category: 'essential' | 'planning' | 'savings' | 'travel' | 'celebration' | 'home' | 'decor';
  icon: string; positions: Array<{ x: number; y: number }>;
  /** Whether the object shows only a neutral summary (never private amounts/titles). */
  privateSafe: true;
  seasonal?: 'ramadan' | 'eid' | 'anniversary' | null;
}

export const planningRoomV2Objects: PlanningRoomV2Object[] = [
  { key: 'alarm-clock', title: 'Alarm clock', description: 'Opens Morning Briefing or Daily Planner.', objectKey: 'alarm_clock', actionKey: 'life81_alarm_clock', route: '/future/morning-briefing', category: 'essential', icon: 'alarm-outline', positions: [{ x: 0.16, y: 0.36 }, { x: 0.72, y: 0.32 }], privateSafe: true },
  { key: 'wall-calendar', title: 'Animated wall calendar', description: 'Opens authorized shared events.', objectKey: 'wall_calendar_v2', actionKey: 'life81_wall_calendar', route: '/future/calendar', category: 'planning', icon: 'calendar-outline', positions: [{ x: 0.42, y: 0.16 }, { x: 0.58, y: 0.18 }], privateSafe: true },
  { key: 'refrigerator', title: 'Refrigerator', description: 'Opens Meal Planner and Grocery Assistant.', objectKey: 'refrigerator', actionKey: 'life81_refrigerator', route: '/future/grocery-assistant', category: 'home', icon: 'snow-outline', positions: [{ x: 0.12, y: 0.58 }, { x: 0.78, y: 0.6 }], privateSafe: true },
  { key: 'pantry-cabinet', title: 'Pantry cabinet', description: 'Opens pantry management.', objectKey: 'pantry_cabinet', actionKey: 'life81_pantry_cabinet', route: '/future/pantry', category: 'home', icon: 'file-tray-stacked-outline', positions: [{ x: 0.24, y: 0.54 }, { x: 0.82, y: 0.44 }], privateSafe: true },
  { key: 'planning-desk', title: 'Interactive planning desk', description: 'Opens active projects and tasks.', objectKey: 'planning_desk_v2', actionKey: 'life81_planning_desk', route: '/future/projects', category: 'planning', icon: 'create-outline', positions: [{ x: 0.48, y: 0.58 }, { x: 0.52, y: 0.62 }], privateSafe: true },
  { key: 'savings-jar', title: 'Savings jar', description: 'Opens an explicitly selected shared savings goal.', objectKey: 'savings_jar', actionKey: 'life81_savings_jar', route: '/future/savings', category: 'savings', icon: 'trending-up-outline', positions: [{ x: 0.64, y: 0.5 }, { x: 0.32, y: 0.6 }], privateSafe: true },
  { key: 'travel-globe', title: 'Travel globe', description: 'Opens upcoming trips.', objectKey: 'travel_globe', actionKey: 'life81_travel_globe', route: '/future/travel', category: 'travel', icon: 'earth-outline', positions: [{ x: 0.72, y: 0.62 }, { x: 0.14, y: 0.42 }], privateSafe: true },
  { key: 'gift-box', title: 'Gift box', description: 'Opens authorized gift planning.', objectKey: 'gift_box', actionKey: 'life81_gift_box', route: '/future/gifts', category: 'celebration', icon: 'gift-outline', positions: [{ x: 0.3, y: 0.72 }, { x: 0.68, y: 0.74 }], privateSafe: true },
  { key: 'toolbox', title: 'Toolbox', description: 'Opens maintenance and renovation projects.', objectKey: 'toolbox_v2', actionKey: 'life81_toolbox', route: '/future/renovation', category: 'home', icon: 'construct-outline', positions: [{ x: 0.08, y: 0.76 }, { x: 0.86, y: 0.72 }], privateSafe: true },
  { key: 'dining-table', title: 'Dining table', description: 'Opens Weekly Life Review.', objectKey: 'dining_table', actionKey: 'life81_dining_table', route: '/future/weekly-review', category: 'planning', icon: 'reader-outline', positions: [{ x: 0.5, y: 0.78 }, { x: 0.44, y: 0.84 }], privateSafe: true },
  { key: 'noticeboard', title: 'Noticeboard', description: 'Displays selected shared reminders only.', objectKey: 'noticeboard_v2', actionKey: 'life81_noticeboard', route: '/future/reminders', category: 'planning', icon: 'pin-outline', positions: [{ x: 0.32, y: 0.22 }, { x: 0.7, y: 0.2 }], privateSafe: true },
  { key: 'bookshelf', title: 'Project bookshelf', description: 'Opens projects, templates and plans.', objectKey: 'project_bookshelf', actionKey: 'life81_bookshelf', route: '/future/templates', category: 'planning', icon: 'library-outline', positions: [{ x: 0.82, y: 0.24 }, { x: 0.18, y: 0.24 }], privateSafe: true },
  { key: 'document-cabinet', title: 'Document cabinet', description: 'Opens the private Document Vault.', objectKey: 'document_cabinet', actionKey: 'life81_document_cabinet', route: '/future/documents', category: 'home', icon: 'file-tray-full-outline', positions: [{ x: 0.76, y: 0.76 }, { x: 0.22, y: 0.82 }], privateSafe: true },
  { key: 'shopping-basket', title: 'Shopping basket', description: 'Opens the shared shopping list.', objectKey: 'shopping_basket', actionKey: 'life81_shopping_basket', route: '/future/shopping', category: 'home', icon: 'basket-outline', positions: [{ x: 0.58, y: 0.66 }, { x: 0.36, y: 0.68 }], privateSafe: true },
  { key: 'recipe-shelf', title: 'Recipe collection', description: 'Opens recipes and meal planning.', objectKey: 'recipe_shelf', actionKey: 'life81_recipe_shelf', route: '/future/meals', category: 'home', icon: 'restaurant-outline', positions: [{ x: 0.4, y: 0.46 }, { x: 0.6, y: 0.44 }], privateSafe: true },
  { key: 'dream-board', title: 'Dream board easel', description: 'Opens shared dream boards.', objectKey: 'dream_board_v2', actionKey: 'life81_dream_board', route: '/future/dreams', category: 'planning', icon: 'sparkles-outline', positions: [{ x: 0.66, y: 0.32 }, { x: 0.28, y: 0.32 }], privateSafe: true },
  { key: 'travel-map', title: 'Travel map frame', description: 'Opens travel plans.', objectKey: 'travel_map_v2', actionKey: 'life81_travel_map', route: '/future/travel', category: 'travel', icon: 'map-outline', positions: [{ x: 0.88, y: 0.36 }, { x: 0.1, y: 0.3 }], privateSafe: true },
  { key: 'armchair', title: 'Comfortable armchair', description: 'Opens Together Time planning sessions.', objectKey: 'armchair_v2', actionKey: 'life81_armchair', route: '/future/plan-together', category: 'decor', icon: 'heart-outline', positions: [{ x: 0.16, y: 0.84 }, { x: 0.8, y: 0.86 }], privateSafe: true },
  { key: 'floor-lamp', title: 'Ambient floor lamp', description: 'Cycles room lighting (no data displayed).', objectKey: 'floor_lamp_v2', actionKey: 'life81_floor_lamp', route: '/future/planning-room', category: 'decor', icon: 'bulb-outline', positions: [{ x: 0.08, y: 0.46 }, { x: 0.92, y: 0.5 }], privateSafe: true },
  { key: 'potted-olive', title: 'Potted olive tree', description: 'Decorative plant.', objectKey: 'potted_olive_v2', actionKey: 'life81_potted_olive', route: '/future/planning-room', category: 'decor', icon: 'leaf-outline', positions: [{ x: 0.9, y: 0.8 }, { x: 0.08, y: 0.64 }], privateSafe: true },
  { key: 'woven-rug', title: 'Woven rug', description: 'Decorative room rug.', objectKey: 'woven_rug_v2', actionKey: 'life81_woven_rug', route: '/future/planning-room', category: 'decor', icon: 'grid-outline', positions: [{ x: 0.5, y: 0.92 }, { x: 0.5, y: 0.94 }], privateSafe: true },
  { key: 'window-bench', title: 'Window bench', description: 'Decorative window seat.', objectKey: 'window_bench_v2', actionKey: 'life81_window_bench', route: '/future/planning-room', category: 'decor', icon: 'sunny-outline', positions: [{ x: 0.5, y: 0.3 }, { x: 0.5, y: 0.34 }], privateSafe: true },
  { key: 'tea-tray', title: 'Tea tray', description: 'Opens the Together Time session list.', objectKey: 'tea_tray_v2', actionKey: 'life81_tea_tray', route: '/future/plan-together', category: 'decor', icon: 'cafe-outline', positions: [{ x: 0.44, y: 0.9 }, { x: 0.56, y: 0.9 }], privateSafe: true },
  { key: 'side-table', title: 'Round side table', description: 'Decorative side table.', objectKey: 'round_side_table', actionKey: 'life81_side_table', route: '/future/planning-room', category: 'decor', icon: 'ellipse-outline', positions: [{ x: 0.78, y: 0.9 }, { x: 0.22, y: 0.9 }], privateSafe: true },
  { key: 'seasonal-lantern', title: 'Seasonal lantern', description: 'Shows a seasonal decoration only when enabled.', objectKey: 'seasonal_lantern', actionKey: 'life81_seasonal_lantern', route: '/future/planning-room', category: 'decor', icon: 'moon-outline', positions: [{ x: 0.36, y: 0.12 }, { x: 0.64, y: 0.12 }], privateSafe: true, seasonal: 'ramadan' },
  { key: 'celebration-garland', title: 'Celebration garland', description: 'Optional decoration shown before an enabled celebration.', objectKey: 'celebration_garland', actionKey: 'life81_celebration_garland', route: '/future/planning-room', category: 'decor', icon: 'sparkles-outline', positions: [{ x: 0.46, y: 0.08 }, { x: 0.54, y: 0.08 }], privateSafe: true, seasonal: 'anniversary' },
  { key: 'travel-suitcase', title: 'Travel suitcase', description: 'Optional decoration shown before a confirmed shared trip.', objectKey: 'travel_suitcase', actionKey: 'life81_travel_suitcase', route: '/future/travel', category: 'travel', icon: 'briefcase-outline', positions: [{ x: 0.3, y: 0.46 }, { x: 0.72, y: 0.46 }], privateSafe: true },
  { key: 'planning-notebook', title: 'Planning notebook', description: 'Optional decoration during an active project.', objectKey: 'planning_notebook', actionKey: 'life81_planning_notebook', route: '/future/projects', category: 'planning', icon: 'book-outline', positions: [{ x: 0.54, y: 0.56 }, { x: 0.46, y: 0.56 }], privateSafe: true },
  { key: 'grocery-basket', title: 'Grocery basket', description: 'Optional decoration when a shared shopping list is active.', objectKey: 'grocery_basket', actionKey: 'life81_grocery_basket', route: '/future/shopping', category: 'home', icon: 'basket-outline', positions: [{ x: 0.62, y: 0.8 }, { x: 0.38, y: 0.8 }], privateSafe: true },
  { key: 'meal-prep-pot', title: 'Meal preparation pot', description: 'Optional decoration when a meal is planned today.', objectKey: 'meal_prep_pot', actionKey: 'life81_meal_prep_pot', route: '/future/meals', category: 'home', icon: 'restaurant-outline', positions: [{ x: 0.52, y: 0.52 }, { x: 0.48, y: 0.52 }], privateSafe: true },
];

export const planningRoomV2DailyEffects = [
  { key: 'celebration_decor', title: 'Celebration decoration', trigger: 'An enabled celebration within 14 days', optional: true, privateSafe: true },
  { key: 'travel_suitcase', title: 'Travel suitcase', trigger: 'A confirmed shared trip within 14 days', optional: true, privateSafe: true },
  { key: 'shopping_basket', title: 'Grocery basket', trigger: 'A shared shopping list has unchecked items', optional: true, privateSafe: true },
  { key: 'meal_prep_scene', title: 'Meal preparation scene', trigger: 'A shared meal is planned for today', optional: true, privateSafe: true },
  { key: 'planning_notebook', title: 'Planning notebook', trigger: 'An active shared project exists', optional: true, privateSafe: true },
  { key: 'seasonal_decor', title: 'Seasonal decoration', trigger: 'User-enabled Ramadan or Eid decoration', optional: true, privateSafe: true },
] as const;

/** Original gift/occasion options exported for UI. */
export const giftOrganizerOptions = { statuses: giftStatuses, occasions: giftOccasions };

/* ---------------------------------------------------------------- Unified search ranking -------------------- */

export type SearchResourceType =
  | 'calendar_event' | 'task' | 'shopping_list' | 'recipe' | 'project' | 'goal' | 'trip'
  | 'inventory' | 'document' | 'financial_metadata' | 'planning_template' | 'automation_rule';

export interface SearchHit {
  type: SearchResourceType;
  id: string;
  title: string;
  subtitle?: string | null;
  route: string;
  updatedAt?: number | null;
  /** Optional visibility label (never content of private spouse records). */
  visibility?: 'private' | 'shared';
}

export interface RankedSearchHit extends SearchHit { score: number; }

/** Deterministic ranking: exact/starts-with/contains title match, recency, type boost and shared visibility. */
export function rankSearchResults(hits: SearchHit[], query: string, options: { types?: SearchResourceType[]; recentIds?: string[]; limit?: number } = {}): RankedSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const typeSet = options.types?.length ? new Set(options.types) : null;
  const recent = new Set(options.recentIds ?? []);
  const tokens = q.split(/\s+/).filter(Boolean);
  const typeBoost: Record<SearchResourceType, number> = {
    calendar_event: 8, task: 10, shopping_list: 6, recipe: 7, project: 12, goal: 7, trip: 8,
    inventory: 5, document: 9, financial_metadata: 4, planning_template: 6, automation_rule: 6,
  };
  const scored: RankedSearchHit[] = [];
  for (const hit of hits) {
    if (typeSet && !typeSet.has(hit.type)) continue;
    const title = hit.title.toLowerCase();
    const subtitle = (hit.subtitle ?? '').toLowerCase();
    if (!tokens.every((t) => title.includes(t) || subtitle.includes(t))) continue;
    let score = typeBoost[hit.type] ?? 5;
    if (title === q) score += 100;
    else if (title.startsWith(q)) score += 60;
    else if (title.includes(q)) score += 35;
    else score += 10;
    if (tokens.every((t) => title.includes(t))) score += 15;
    if (subtitle.includes(q)) score += 8;
    if (hit.visibility === 'shared') score += 3;
    if (recent.has(`${hit.type}:${hit.id}`) || recent.has(hit.id)) score += 6;
    if (hit.updatedAt) score += Math.min(8, Math.max(0, 8 - Math.floor((Date.now() - hit.updatedAt) / (7 * 86_400_000))));
    scored.push({ ...hit, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.type.localeCompare(b.type) || a.id.localeCompare(b.id)).slice(0, Math.min(options.limit ?? 40, 80));
}

/** Catalog summary counts for admin/tests. */
export function intelligentLifeCatalogCounts() {
  return {
    intelligentArtwork: intelligentLifeArtworkAssets().length,
    intelligentArtworkByCategory: intelligentArtworkCounts,
    automationTemplates: automationTemplates.length,
    planningTemplates: planningTemplateCatalog.length,
    planningTemplateCategories: planningTemplateCategories.length,
    roomV2Objects: planningRoomV2Objects.length,
    projectTemplates: projectTemplates.length,
  };
}

export const ourLifeV2PrivacySummary = {
  automation: 'Rules are owner-scoped by default. Shared rules act only on explicitly shared records and require both spouses’ permissions; spouse-private records never trigger or leak into actions.',
  surprises: 'Surprise gift and anniversary plans are private to their creator and excluded from shared dashboards, search, exports, notifications and realtime events.',
  calendar: 'Find Time Together and scheduling use authorized free/busy intervals only. Masked busy blocks never reveal titles, locations or categories.',
  finance: 'Forecasts, scenarios, insights and calculators run on the records you are authorized to see. Private spouse finances never enter shared forecasts.',
  notifications: 'Morning briefings and digests use neutral counts only; no financial amounts, document contents, religious practice or relationship notes appear in notification previews.',
  realtime: 'Realtime events carry ids and neutral statuses only; authorization is always re-applied on the following REST read.',
  admin: 'Administrators manage original templates, trigger/action registries, calculators, artwork and aggregate analytics only. Private household data is never accessible.',
};
