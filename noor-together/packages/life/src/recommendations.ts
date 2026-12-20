/**
 * Deterministic personalized recommendation engine (Phase 8.1).
 * Uses only explicit preferences, authorized upcoming deadlines/events, active projects, routines,
 * seasonal context and previous feedback. Never analyses private relationship conversations,
 * financial amounts, religious practice or sensitive personal characteristics.
 */

export type RecommendationCategory = 'daily_planning' | 'household' | 'meal' | 'shopping' | 'finance_planning' | 'savings' | 'travel' | 'dates' | 'projects' | 'celebrations' | 'wellbeing' | 'ramadan' | 'learning_template';

export interface RecommendationPreference {
  /** Categories disabled entirely. */
  disabledCategories: RecommendationCategory[];
  /** Categories shown less often. */
  lessCategories: RecommendationCategory[];
  /** Items hidden permanently by key. */
  hiddenKeys: string[];
  /** Categories or keys boosted. */
  moreKeys: string[];
  explicitPriorities: string[];
  /** Optional seasonal opt-in. */
  seasonalEnabled: boolean;
  /** Reset timestamp marker; feedback recorded after this is kept. */
  updatedAt?: number;
}

export const defaultRecommendationPreference: RecommendationPreference = {
  disabledCategories: [], lessCategories: [], hiddenKeys: [], moreKeys: [], explicitPriorities: [], seasonalEnabled: true,
};

export interface RecommendationCandidate {
  key: string;
  category: RecommendationCategory;
  title: string;
  body: string;
  route: string;
  reason: string;
  /** Base score 0-100 from deterministic rule evaluation by the caller. */
  baseScore?: number;
  /** When the suggestion naturally expires. */
  expiresAt?: number | null;
  /** Optional explicit preference tags. */
  tags?: string[];
  seasonal?: boolean;
}

export interface RecommendationSignal {
  upcomingEventCount?: number;
  activeProjectTitles?: string[];
  pendingTaskCount?: number;
  overdueTaskCount?: number;
  mealPlanEmpty?: boolean;
  shoppingListActive?: boolean;
  hasSavingsGoals?: boolean;
  hasSharedBudget?: boolean;
  birthdayOrAnniversarySoon?: string | null;
  upcomingTripTitle?: string | null;
  householdRoutinesCount?: number;
  activeSeason?: 'ramadan' | 'eid' | null;
  frequentModules?: string[];
  pendingInboxCount?: number;
}

export interface RankedRecommendation extends RecommendationCandidate {
  score: number;
  whyShown: string;
  expiresAt: number | null;
  tags: string[];
}

export interface RecommendationResponse {
  generatedAt: number;
  items: RankedRecommendation[];
  preferences: RecommendationPreference;
  privacy: string;
}

function signalCandidates(signals: RecommendationSignal, now: number): RecommendationCandidate[] {
  const out: RecommendationCandidate[] = [];
  const dayMs = 86_400_000;
  if (signals.mealPlanEmpty) out.push({ key: 'meal-plan-week', category: 'meal', title: 'Plan a few gentle meals for the week', body: 'Use the meal recommendation engine to suggest recipes that fit your preferences and pantry.', route: '/future/meal-recommendations', reason: 'Your meal plan is empty for this week.', baseScore: 70, expiresAt: now + 2 * dayMs });
  if (signals.pendingInboxCount && signals.pendingInboxCount > 0) out.push({ key: 'inbox-clear', category: 'daily_planning', title: 'Review your Smart Inbox', body: `${signals.pendingInboxCount} item${signals.pendingInboxCount === 1 ? '' : 's'} need a quick decision.`, route: '/future/inbox', reason: 'You have pending inbox items.', baseScore: 68, expiresAt: now + 1 * dayMs });
  if (signals.upcomingEventCount && signals.upcomingEventCount > 0) out.push({ key: 'plan-week', category: 'daily_planning', title: 'Look at the week together', body: 'A short shared planning session can make the week feel lighter.', route: '/future/plan-together', reason: `${signals.upcomingEventCount} upcoming shared event${signals.upcomingEventCount === 1 ? '' : 's'} in the next 7 days.`, baseScore: 62, expiresAt: now + 3 * dayMs });
  if (signals.shoppingListActive) out.push({ key: 'shopping-preview', category: 'shopping', title: 'Preview the grocery list', body: 'Combine pantry, recipes and meal plans before your next shop.', route: '/future/grocery-assistant', reason: 'A shared shopping list is active.', baseScore: 55, expiresAt: now + 2 * dayMs });
  if (signals.birthdayOrAnniversarySoon) out.push({ key: 'celebration-prep', category: 'celebrations', title: 'A celebration is coming up', body: 'You may want to note a date idea, gift idea or simple plan.', route: '/future/celebrations', reason: signals.birthdayOrAnniversarySoon, baseScore: 75, expiresAt: now + 14 * dayMs });
  if (signals.upcomingTripTitle) out.push({ key: `trip-${signals.upcomingTripTitle.slice(0, 20)}`, category: 'travel', title: `Prepare for ${signals.upcomingTripTitle}`, body: 'Check packing lists, documents and your travel budget note.', route: '/future/travel', reason: 'An upcoming shared trip is on your calendar.', baseScore: 72, expiresAt: now + 14 * dayMs });
  if (signals.activeProjectTitles?.length) out.push({ key: 'project-next-step', category: 'projects', title: 'Choose one small next step for an active project', body: signals.activeProjectTitles.slice(0, 2).join(', '), route: '/future/projects', reason: `You have ${signals.activeProjectTitles.length} active shared project${signals.activeProjectTitles.length === 1 ? '' : 's'}.`, baseScore: 64, expiresAt: now + 3 * dayMs });
  if (signals.hasSharedBudget && signals.hasSavingsGoals) out.push({ key: 'financial-review', category: 'finance_planning', title: 'Try a quick cash flow check-in', body: 'Review the monthly forecast and your savings target date with the calculators.', route: '/future/financial-dashboard', reason: 'Shared budget and savings goals exist.', baseScore: 48, expiresAt: now + 7 * dayMs });
  if (signals.activeSeason === 'ramadan') out.push({ key: 'season-ramadan', category: 'ramadan', title: 'Prepare a calm Ramadan rhythm', body: 'Plan meals, groceries and rest without pressure.', route: '/future/autopilot', reason: 'You opted into seasonal suggestions and Ramadan season is active.', baseScore: 58, seasonal: true, expiresAt: now + 7 * dayMs });
  if (signals.activeSeason === 'eid') out.push({ key: 'season-eid', category: 'ramadan', title: 'Prepare for Eid visits and hosting', body: 'Use an Eid template if it fits your plans — skip anything that does not.', route: '/future/templates', reason: 'You opted into seasonal suggestions and Eid season is active.', baseScore: 54, seasonal: true, expiresAt: now + 7 * dayMs });
  if ((signals.householdRoutinesCount ?? 0) === 0) out.push({ key: 'autopilot-start', category: 'household', title: 'Set up one simple household rhythm', body: 'Choose just one routine to start — you can pause it anytime.', route: '/future/autopilot', reason: 'You have not created a household routine yet.', baseScore: 52, expiresAt: now + 14 * dayMs });
  if (signals.pendingTaskCount && signals.pendingTaskCount > 0) out.push({ key: 'schedule-tasks', category: 'daily_planning', title: 'Find gentle time for your open tasks', body: 'The scheduling engine can suggest flexible slots without moving fixed appointments.', route: '/future/planner', reason: `${signals.pendingTaskCount} open shared task${signals.pendingTaskCount === 1 ? '' : 's'}.`, baseScore: 60, expiresAt: now + dayMs });
  return out;
}

/**
 * Ranks candidates deterministically. Signal candidates are merged with caller candidates.
 * Feedback (disable, less, hide, more) adjusts or removes items.
 */
export function generateRecommendations(input: {
  now: number;
  preferences?: Partial<RecommendationPreference>;
  signals?: RecommendationSignal;
  extraCandidates?: RecommendationCandidate[];
  limit?: number;
}): RecommendationResponse {
  const prefs: RecommendationPreference = { ...defaultRecommendationPreference, ...input.preferences };
  const disabled = new Set(prefs.disabledCategories);
  const less = new Set(prefs.lessCategories);
  const hidden = new Set(prefs.hiddenKeys);
  const more = new Set(prefs.moreKeys);
  const seen = new Set<string>();
  const candidates: RecommendationCandidate[] = [...signalCandidates(input.signals ?? {}, input.now), ...(input.extraCandidates ?? [])];
  const ranked: RankedRecommendation[] = [];
  for (const c of candidates) {
    if (seen.has(c.key)) continue; seen.add(c.key);
    if (disabled.has(c.category) || hidden.has(c.key)) continue;
    if (c.seasonal && !prefs.seasonalEnabled) continue;
    if (c.expiresAt !== null && c.expiresAt !== undefined && c.expiresAt < input.now) continue;
    let score = c.baseScore ?? 50;
    if (less.has(c.category)) score -= 25;
    if (more.has(c.key) || prefs.explicitPriorities.includes(c.category)) score += 20;
    if (c.tags?.some((t) => more.has(t))) score += 10;
    if ((c.baseScore ?? 50) < 1 || score <= 0) continue;
    const clearlyMore = more.has(c.key) || prefs.explicitPriorities.includes(c.category);
    ranked.push({
      ...c, score: Math.max(1, Math.min(100, Math.round(score))),
      whyShown: `${c.reason}${clearlyMore ? ' You asked to see more suggestions like this.' : ''}${less.has(c.category) ? ' Shown less often because you asked for fewer suggestions in this category.' : ''}`,
      expiresAt: c.expiresAt ?? null, tags: c.tags ?? [],
    });
  }
  // Deterministic order: score desc, then key asc. Stable across devices.
  ranked.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  return {
    generatedAt: input.now, items: ranked.slice(0, Math.min(input.limit ?? 6, 20)), preferences: prefs,
    privacy: 'Recommendations use explicit preferences, authorized upcoming dates and project/task counts only. They never read private conversations, financial amounts, religious practice or sensitive personal traits.',
  };
}

export interface RecommendationFeedbackInput {
  targetType: 'item' | 'category';
  targetId: string;
  signal: 'more' | 'less' | 'hide' | 'disable_category' | 'reset';
}

/** Applies feedback immutably and returns the next preference state. */
export function applyRecommendationFeedback(current: RecommendationPreference, feedback: RecommendationFeedbackInput): RecommendationPreference {
  const next: RecommendationPreference = {
    disabledCategories: [...current.disabledCategories], lessCategories: [...current.lessCategories],
    hiddenKeys: [...current.hiddenKeys], moreKeys: [...current.moreKeys],
    explicitPriorities: [...current.explicitPriorities], seasonalEnabled: current.seasonalEnabled, updatedAt: Date.now(),
  };
  if (feedback.signal === 'reset') return { ...defaultRecommendationPreference, updatedAt: Date.now() };
  if (feedback.targetType === 'category') {
    const cat = feedback.targetId as RecommendationCategory;
    if (feedback.signal === 'disable_category') { if (!next.disabledCategories.includes(cat)) next.disabledCategories.push(cat); next.lessCategories = next.lessCategories.filter((c) => c !== cat); }
    else if (feedback.signal === 'less') { if (!next.lessCategories.includes(cat)) next.lessCategories.push(cat); next.explicitPriorities = next.explicitPriorities.filter((c) => c !== cat); }
    else if (feedback.signal === 'more') { if (!next.explicitPriorities.includes(cat)) next.explicitPriorities.push(cat); next.lessCategories = next.lessCategories.filter((c) => c !== cat); next.disabledCategories = next.disabledCategories.filter((c) => c !== cat); }
  } else {
    if (feedback.signal === 'hide') { if (!next.hiddenKeys.includes(feedback.targetId)) next.hiddenKeys.push(feedback.targetId); }
    else if (feedback.signal === 'more') { if (!next.moreKeys.includes(feedback.targetId)) next.moreKeys.push(feedback.targetId); next.hiddenKeys = next.hiddenKeys.filter((k) => k !== feedback.targetId); }
    else if (feedback.signal === 'less') { next.moreKeys = next.moreKeys.filter((k) => k !== feedback.targetId); }
  }
  // Bound preference lists for safety.
  next.disabledCategories = next.disabledCategories.slice(0, 30);
  next.lessCategories = next.lessCategories.slice(0, 30);
  next.hiddenKeys = next.hiddenKeys.slice(0, 200);
  next.moreKeys = next.moreKeys.slice(0, 100);
  next.explicitPriorities = next.explicitPriorities.slice(0, 30);
  return next;
}

/** Deterministic seasonal context from month/day (no religious practice inference). */
export function seasonalContextFor(month: number, day: number, opts: { ramadanDates?: Array<{ start: string; end: string }>; todayIso?: string } = {}): 'ramadan' | 'eid' | null {
  if (opts.ramadanDates && opts.todayIso) {
    for (const r of opts.ramadanDates) {
      if (opts.todayIso >= r.start && opts.todayIso <= r.end) return 'ramadan';
      const end = new Date(`${r.end}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 1);
      const eid = end.toISOString().slice(0, 10);
      if (opts.todayIso === eid) return 'eid';
    }
    return null;
  }
  // Generic northern-hemisphere seasonal hints only when caller has no calendar dates configured; no religious claims.
  if (month === 12 && day >= 20) return null;
  return null;
}
