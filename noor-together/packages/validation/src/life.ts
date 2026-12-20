/** Phase 8 Our Life request validation. Amounts are integer minor units; dates are YYYY-MM-DD. */
import { z } from 'zod';

export const lifeCurrencies = ['USD', 'AED', 'SAR', 'GBP', 'EUR', 'LKR', 'INR', 'PKR', 'MYR', 'IDR', 'CAD', 'AUD', 'SGD'] as const;
export const lifeCurrency = z.enum(lifeCurrencies);
export const lifeId = z.string().trim().min(1).max(80);
export const lifeMinor = z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000);
export const lifeDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const lifeTimeZone = z.string().trim().min(1).max(64);
export const lifeVisibility = z.enum(['private', 'shared']);
export const lifeClientMutation = z.string().trim().min(4).max(80).regex(/^[a-zA-Z0-9._:-]+$/);

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const positiveMinor = z.number().int().min(1).max(1_000_000_000_000);

/* Calendar */
export const lifeCalendarCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  kind: z.enum(['personal', 'shared', 'household', 'work', 'family']).optional(),
  defaultSharing: z.enum(['none', 'availability', 'details', 'categories']).optional(),
  sharedCategories: z.array(z.string().trim().max(40)).max(20).optional(),
  timeZone: lifeTimeZone.optional(),
  isDefault: z.boolean().optional(),
});
export const lifeCalendarUpdateSchema = lifeCalendarCreateSchema.partial();
export const lifeCalendarShareSchema = z.object({
  level: z.enum(['none', 'availability', 'details', 'categories']),
  sharedCategories: z.array(z.string().trim().max(40)).max(20).optional(),
});
const lifeEventBaseSchema = z.object({
  calendarId: lifeId.optional(),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000).nullable().optional(),
  startAt: z.number().int().min(0),
  endAt: z.number().int().min(0).nullable().optional(),
  allDay: z.boolean().optional(),
  timeZone: lifeTimeZone.optional(),
  location: optionalText(300),
  category: z.string().trim().min(1).max(40).optional(),
  customCategory: optionalText(60),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional(),
  visibility: z.enum(['private', 'shared', 'availability']).optional(),
  recurrence: z.object({
    frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
    interval: z.number().int().min(1).max(52).optional(),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    count: z.number().int().min(1).max(750).nullable().optional(),
    until: z.number().int().min(0).nullable().optional(),
  }).nullable().optional(),
  reminders: z.array(z.number().int().min(0).max(10080)).max(5).optional(),
  attachments: z.array(lifeId).max(10).optional(),
  invitePartner: z.boolean().optional(),
  relatedTaskId: lifeId.nullable().optional(),
  relatedTripId: lifeId.nullable().optional(),
  clientMutationId: lifeClientMutation.optional(),
});
export const lifeEventCreateSchema = lifeEventBaseSchema.refine((v) => v.endAt === undefined || v.endAt === null || v.endAt >= v.startAt, { message: 'End must be after start', path: ['endAt'] });
export const lifeEventUpdateSchema = lifeEventBaseSchema.partial().refine((v) => v.endAt === undefined || v.endAt === null || v.startAt === undefined || v.endAt >= v.startAt, { message: 'End must be after start', path: ['endAt'] });
export const lifeEventQuerySchema = z.object({
  from: z.coerce.number().int().min(0),
  to: z.coerce.number().int().min(0),
  calendarId: lifeId.optional(),
  includeMasked: z.enum(['1', '0']).optional(),
});
export const lifeEventRespondSchema = z.object({ response: z.enum(['accepted', 'declined', 'tentative']) });
export const lifeIcsImportSchema = z.object({
  ics: z.string().min(10).max(2_000_000),
  calendarId: lifeId.optional(),
  visibility: z.enum(['private', 'shared']).optional(),
  category: z.string().trim().max(40).optional(),
  skipDuplicates: z.boolean().optional(),
});
export const lifeIcsExportQuerySchema = z.object({ from: z.coerce.number().int().min(0).optional(), to: z.coerce.number().int().min(0).optional(), calendarId: lifeId.optional() });
export const lifeExternalConnectionSchema = z.object({
  provider: z.enum(['apple', 'google', 'outlook', 'device', 'ics']),
  accountLabel: z.string().trim().max(120).nullable().optional(),
  readOnly: z.boolean().optional(),
});

/* Tasks & household */
export const lifeTaskCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: optionalText(2000),
  notes: optionalText(4000),
  scope: z.enum(['personal', 'shared']).optional(),
  visibility: lifeVisibility.optional(),
  category: z.string().trim().min(1).max(40).optional(),
  priority: z.enum(['low', 'normal', 'high']).optional(),
  assigneeId: lifeId.nullable().optional(),
  dueDate: lifeDay.nullable().optional(),
  dueAt: z.number().int().min(0).nullable().optional(),
  reminderAt: z.number().int().min(0).nullable().optional(),
  listId: lifeId.nullable().optional(),
  recurrence: z.object({ frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']), interval: z.number().int().min(1).max(52).optional(), weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(), count: z.number().int().min(1).max(500).nullable().optional() }).nullable().optional(),
  parentTaskId: lifeId.nullable().optional(),
  position: z.number().int().min(0).max(10000).optional(),
  checklist: z.array(z.string().trim().min(1).max(200)).max(50).optional(),
  clientMutationId: lifeClientMutation.optional(),
});
export const lifeTaskUpdateSchema = lifeTaskCreateSchema.partial().extend({
  status: z.enum(['open', 'in_progress', 'done', 'cancelled']).optional(),
  baseVersion: z.number().int().min(0).optional(),
});
export const lifeTaskQuerySchema = z.object({
  view: z.enum(['today', 'upcoming', 'all', 'completed', 'board']).optional(),
  category: z.string().trim().max(40).optional(),
  assigneeId: lifeId.optional(),
  scope: z.enum(['personal', 'shared']).optional(),
  listId: lifeId.optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.coerce.number().int().min(0).optional(),
});
export const lifeTaskAssignmentSchema = z.object({ toUserId: lifeId, note: optionalText(500), requestOnly: z.boolean().optional() });
export const lifeTaskAssignmentRespondSchema = z.object({ response: z.enum(['accepted', 'declined']), suggestedUserId: lifeId.optional(), note: optionalText(500) });
export const lifeTaskSubtaskSchema = z.object({ title: z.string().trim().min(1).max(200), position: z.number().int().min(0).max(1000).optional() });
export const lifeTaskSubtaskUpdateSchema = z.object({ title: z.string().trim().min(1).max(200).optional(), done: z.boolean().optional(), position: z.number().int().min(0).max(1000).optional() });
export const lifeTaskCommentSchema = z.object({ body: z.string().trim().min(1).max(2000) });
export const lifeTaskListSchema = z.object({ name: z.string().trim().min(1).max(80), kind: z.enum(['shared', 'personal']).optional(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(), position: z.number().int().min(0).max(1000).optional() });
export const lifeHouseholdCategorySchema = z.object({ key: z.string().trim().min(1).max(40).regex(/^[a-z0-9_]+$/), label: z.string().trim().min(1).max(60) });

export const lifeResponsibilityCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(40).optional(),
  notes: optionalText(2000),
  cadence: z.enum(['daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'semi_annual', 'annual', 'custom_days']).optional(),
  intervalDays: z.number().int().min(1).max(3660).nullable().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  assignedTo: lifeId.nullable().optional(),
  rotationMode: z.enum(['none', 'alternate', 'custom']).optional(),
  rotationUsers: z.array(lifeId).max(4).optional(),
  nextDueDate: lifeDay.nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  reminderEnabled: z.boolean().optional(),
  reminderTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
});
export const lifeResponsibilityUpdateSchema = lifeResponsibilityCreateSchema.partial().extend({
  status: z.enum(['active', 'paused', 'archived']).optional(),
  pausedUntil: lifeDay.nullable().optional(),
  baseVersion: z.number().int().min(0).optional(),
});
export const lifeResponsibilityCompleteSchema = z.object({ dueDate: lifeDay.optional(), note: optionalText(500), completedAt: z.number().int().min(0).optional() });
export const lifeRoutineCreateSchema = z.object({
  templateKey: z.string().trim().max(60).nullable().optional(),
  title: z.string().trim().min(1).max(120),
  description: optionalText(1000),
  cadence: z.enum(['daily', 'weekly', 'monthly']).optional(),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  items: z.array(z.object({ title: z.string().trim().min(1).max(160), category: z.string().trim().max(40).optional(), minutes: z.number().int().min(0).max(1440).nullable().optional() })).max(40).optional(),
});
export const lifeRoutineUpdateSchema = lifeRoutineCreateSchema.partial().extend({ active: z.boolean().optional() });
export const lifeRoutineCompleteSchema = z.object({ localDate: lifeDay.optional(), itemIds: z.array(lifeId).max(40).optional(), notes: optionalText(1000) });

export const lifeInventoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(40).optional(),
  photoMediaId: lifeId.nullable().optional(),
  purchaseDate: lifeDay.nullable().optional(),
  purchasePriceMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  currency: lifeCurrency.nullable().optional(),
  warrantyExpiresOn: lifeDay.nullable().optional(),
  serialNumber: z.string().trim().max(200).nullable().optional(),
  receiptMediaId: lifeId.nullable().optional(),
  maintenanceNotes: optionalText(3000),
  locationLabel: optionalText(120),
  ownership: z.enum(['shared', 'owner', 'other']).optional(),
  visibility: lifeVisibility.optional(),
});
export const lifeInventoryUpdateSchema = lifeInventoryCreateSchema.partial().extend({ baseVersion: z.number().int().min(0).optional() });
export const lifeMaintenanceCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(40).optional(),
  description: optionalText(3000),
  inventoryId: lifeId.nullable().optional(),
  lastServiceDate: lifeDay.nullable().optional(),
  nextServiceDate: lifeDay.nullable().optional(),
  recurrence: z.string().trim().max(40).nullable().optional(),
  estimatedCostMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  currency: lifeCurrency.nullable().optional(),
  serviceProviderNotes: optionalText(2000),
  ownerId: lifeId.nullable().optional(),
  reminderEnabled: z.boolean().optional(),
});
export const lifeMaintenanceUpdateSchema = lifeMaintenanceCreateSchema.partial().extend({ status: z.enum(['active', 'paused', 'archived']).optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeServiceRecordSchema = z.object({
  servicedOn: lifeDay,
  costMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  currency: lifeCurrency.nullable().optional(),
  provider: optionalText(160),
  notes: optionalText(2000),
  receiptMediaId: lifeId.nullable().optional(),
  updateLastService: z.boolean().optional(),
});

/* Shopping & pantry */
export const lifeShoppingListCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  kind: z.enum(['shared', 'personal']).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  storeName: optionalText(120),
  templateKey: z.string().trim().max(60).optional(),
});
export const lifeShoppingListUpdateSchema = lifeShoppingListCreateSchema.partial().extend({ status: z.enum(['active', 'archived', 'template']).optional() });
export const lifeShoppingItemCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.number().min(0).max(100000).nullable().optional(),
  unit: optionalText(30),
  category: z.string().trim().max(40).optional(),
  estimatedPriceMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  actualPriceMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  currency: lifeCurrency.nullable().optional(),
  notes: optionalText(1000),
  photoMediaId: lifeId.nullable().optional(),
  storeName: optionalText(120),
  favorite: z.boolean().optional(),
  source: z.enum(['manual', 'recipe', 'pantry', 'template', 'import']).optional(),
  sourceRef: optionalText(120),
  clientMutationId: lifeClientMutation.optional(),
});
export const lifeShoppingItemUpdateSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  quantity: z.number().min(0).max(100000).nullable().optional(),
  unit: optionalText(30),
  category: z.string().trim().max(40).optional(),
  categoryManual: z.boolean().optional(),
  estimatedPriceMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  actualPriceMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  currency: lifeCurrency.nullable().optional(),
  notes: optionalText(1000),
  photoMediaId: lifeId.nullable().optional(),
  storeName: optionalText(120),
  favorite: z.boolean().optional(),
  checked: z.boolean().optional(),
  position: z.number().int().min(0).max(100000).optional(),
  baseVersion: z.number().int().min(0).optional(),
  clientMutationId: lifeClientMutation.optional(),
});
export const lifeShoppingItemBulkSchema = z.object({
  items: z.array(lifeShoppingItemCreateSchema).min(1).max(100),
  source: z.enum(['manual', 'recipe', 'pantry', 'template', 'import']).optional(),
});
export const lifeShoppingTemplateCreateSchema = z.object({ title: z.string().trim().min(1).max(100), description: optionalText(500), fromListId: lifeId.optional(), items: z.array(lifeShoppingItemCreateSchema).max(100).optional() });
export const lifeShoppingTemplateApplySchema = z.object({ templateId: lifeId, merge: z.boolean().optional() });
export const lifePantryItemCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.number().min(0).max(100000).nullable().optional(),
  unit: optionalText(30),
  category: z.string().trim().max(40).optional(),
  expiresOn: lifeDay.nullable().optional(),
  storageLocation: optionalText(80),
  purchasedOn: lifeDay.nullable().optional(),
  minimumQuantity: z.number().min(0).max(100000).nullable().optional(),
  notes: optionalText(1000),
});
export const lifePantryItemUpdateSchema = lifePantryItemCreateSchema.partial().extend({ baseVersion: z.number().int().min(0).optional() });
export const lifePantryConsumeSchema = z.object({ amount: z.number().min(0).max(100000).optional(), confirmQuantity: z.number().min(0).max(100000).optional() });

/* Meals */
export const lifeRecipeIngredientSchema = z.object({ name: z.string().trim().min(1).max(160), quantity: z.number().min(0).max(100000).nullable().optional(), unit: optionalText(30), note: optionalText(200), category: optionalText(40) });
export const lifeRecipeCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: optionalText(1000),
  coverArtKey: optionalText(80),
  prepMinutes: z.number().int().min(0).max(1440).optional(),
  cookMinutes: z.number().int().min(0).max(2880).optional(),
  servings: z.number().int().min(1).max(100).optional(),
  cuisine: optionalText(80),
  mealSlots: z.array(z.string().trim().max(30)).max(12).optional(),
  dietaryTags: z.array(z.string().trim().max(40)).max(20).optional(),
  allergens: z.array(z.string().trim().max(60)).max(30).optional(),
  visibility: z.enum(['couple', 'private']).optional(),
  collections: z.array(z.string().trim().max(40)).max(20).optional(),
  ingredients: z.array(lifeRecipeIngredientSchema).min(1).max(80),
  steps: z.array(z.object({ instruction: z.string().trim().min(1).max(1000), timerSeconds: z.number().int().min(0).max(86400).nullable().optional() })).min(1).max(60),
});
export const lifeRecipeUpdateSchema = lifeRecipeCreateSchema.partial();
export const lifeMealPlanEntryCreateSchema = z.object({
  day: lifeDay,
  meal: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar', 'custom']),
  customMeal: optionalText(40),
  title: z.string().trim().min(1).max(160),
  notes: optionalText(1500),
  recipeId: lifeId.nullable().optional(),
  servings: z.number().int().min(1).max(50).optional(),
  assignedTo: lifeId.nullable().optional(),
  guestCount: z.number().int().min(0).max(100).optional(),
  leftoverPlan: optionalText(500),
  prepTasks: z.array(z.string().trim().min(1).max(200)).max(30).optional(),
  status: z.enum(['planned', 'prepared', 'skipped']).optional(),
  leftOverOfId: lifeId.nullable().optional(),
  visibility: lifeVisibility.optional(),
  clientMutationId: lifeClientMutation.optional(),
});
export const lifeMealPlanEntryUpdateSchema = lifeMealPlanEntryCreateSchema.partial().extend({ prepTasks: z.union([z.array(z.object({ id: lifeId, label: z.string().trim().min(1).max(200), done: z.boolean() })).max(30), z.array(z.string().trim().min(1).max(200)).max(30)]).optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeMealPlanQuerySchema = z.object({ from: lifeDay.optional(), to: lifeDay.optional(), day: lifeDay.optional() });
export const lifeMealGenerateShoppingSchema = z.object({ from: lifeDay, to: lifeDay, listId: lifeId.optional(), title: optionalText(100) });
export const lifeCookSessionSchema = z.object({ servings: z.number().int().min(1).max(100).optional(), markPrepared: z.boolean().optional(), mealEntryId: lifeId.optional() });

/* Finances */
export const lifeFinancialPreferencesSchema = z.object({ displayCurrency: lifeCurrency.optional(), reportingCurrency: lifeCurrency.optional(), locale: z.string().trim().min(2).max(20).optional(), hideAmounts: z.boolean().optional() });
export const lifeAccountSchema = z.object({ name: z.string().trim().min(1).max(100), kind: z.enum(['cash', 'wallet', 'savings_pot', 'other']).optional(), currency: lifeCurrency.optional(), openingBalanceMinor: lifeMinor.optional(), visibility: lifeVisibility.optional() });
export const lifeAllocationSchema = z.object({
  mode: z.enum(['equal', 'percentage', 'custom', 'income']),
  percentages: z.array(z.number().int().min(0).max(10000)).max(10).optional(),
  amounts: z.array(z.number().int()).max(10).optional(),
  participantIds: z.array(lifeId).min(1).max(10).optional(),
});
export const lifeTransactionCreateSchema = z.object({
  kind: z.enum(['expense', 'income', 'refund', 'adjustment']).optional(),
  amountMinor: z.number().int().min(0).max(1_000_000_000_000),
  currency: lifeCurrency.optional(),
  occurredOn: lifeDay.optional(),
  category: z.string().trim().min(1).max(40).optional(),
  description: z.string().trim().min(1).max(300),
  paidByUserId: lifeId.nullable().optional(),
  paymentMethodLabel: optionalText(80),
  visibility: z.enum(['private', 'shared']).optional(),
  receiptMediaId: lifeId.nullable().optional(),
  accountId: lifeId.nullable().optional(),
  budgetId: lifeId.nullable().optional(),
  tripId: lifeId.nullable().optional(),
  calendarEventId: lifeId.nullable().optional(),
  householdItemId: lifeId.nullable().optional(),
  note: optionalText(1500),
  allocation: lifeAllocationSchema.optional(),
  exchangeRateSnapshotId: lifeId.nullable().optional(),
  clientMutationId: lifeClientMutation.optional(),
});
export const lifeTransactionUpdateSchema = lifeTransactionCreateSchema.partial().extend({ baseVersion: z.number().int().min(0).optional() });
export const lifeTransactionQuerySchema = z.object({
  from: lifeDay.optional(), to: lifeDay.optional(), category: z.string().trim().max(40).optional(),
  visibility: z.enum(['private', 'shared', 'all']).optional(), kind: z.string().trim().max(20).optional(),
  q: z.string().trim().max(100).optional(), budgetId: lifeId.optional(), tripId: lifeId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.coerce.number().int().min(0).optional(),
});
export const lifeSettlementSchema = z.object({ fromUserId: lifeId, toUserId: lifeId, transactionId: lifeId.nullable().optional(), amountMinor: positiveMinor, currency: lifeCurrency.optional(), occurredOn: lifeDay.optional(), note: optionalText(500) });
export const lifeBudgetCreateSchema = z.object({
  name: z.string().trim().min(1).max(100), periodType: z.enum(['monthly', 'custom']).optional(), periodStart: lifeDay, periodEnd: lifeDay,
  currency: lifeCurrency.optional(), visibility: z.enum(['personal', 'shared']).optional(), rollover: z.boolean().optional(), alertEnabled: z.boolean().optional(),
  categories: z.array(z.object({ category: z.string().trim().min(1).max(40), plannedMinor: z.number().int().min(0).max(1_000_000_000_000), rolloverMinor: z.number().int().optional() })).max(60).optional(),
}).refine((v) => v.periodEnd >= v.periodStart, { message: 'Period end must be after start', path: ['periodEnd'] });
export const lifeBudgetUpdateSchema = z.object({ name: z.string().trim().min(1).max(100).optional(), periodStart: lifeDay.optional(), periodEnd: lifeDay.optional(), currency: lifeCurrency.optional(), rollover: z.boolean().optional(), alertEnabled: z.boolean().optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeBudgetCategorySchema = z.object({ category: z.string().trim().min(1).max(40), plannedMinor: z.number().int().min(0).max(1_000_000_000_000), rolloverMinor: z.number().int().optional() });
export const lifeRecurringCreateSchema = z.object({
  title: z.string().trim().min(1).max(140), amountMinor: positiveMinor, currency: lifeCurrency.optional(),
  frequency: z.enum(['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'annual', 'custom_days']).optional(),
  customDays: z.number().int().min(1).max(3660).nullable().optional(), nextDueDate: lifeDay, category: z.string().trim().min(1).max(40).optional(),
  visibility: lifeVisibility.optional(), reminderEnabled: z.boolean().optional(), responsibleUserId: lifeId.nullable().optional(), notes: optionalText(1000),
});
export const lifeRecurringUpdateSchema = lifeRecurringCreateSchema.partial().extend({ status: z.enum(['active', 'paused', 'archived']).optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeRecurringPaySchema = z.object({ dueDate: lifeDay.optional(), paidOn: lifeDay.optional(), amountMinor: z.number().int().min(1).max(1_000_000_000_000).optional(), note: optionalText(500), createTransaction: z.boolean().optional(), clientMutationId: lifeClientMutation.optional() });
export const lifeSavingsGoalCreateSchema = z.object({
  name: z.string().trim().min(1).max(120), description: optionalText(1000), targetMinor: positiveMinor, currency: lifeCurrency.optional(),
  currentMinor: z.number().int().min(0).max(1_000_000_000_000).optional(), targetDate: lifeDay.nullable().optional(),
  plannedMonthlyMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  illustrationKey: z.string().trim().max(80).optional(), visibility: lifeVisibility.optional(), notes: optionalText(1500),
});
export const lifeSavingsGoalUpdateSchema = lifeSavingsGoalCreateSchema.partial().extend({ status: z.enum(['active', 'achieved', 'paused', 'archived']).optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeSavingsContributionSchema = z.object({ amountMinor: z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000), currency: lifeCurrency.optional(), contributedOn: lifeDay.optional(), note: optionalText(500), clientMutationId: lifeClientMutation.optional() });
export const lifeSavingsProjectionSchema = z.object({ goalId: lifeId.optional(), targetMinor: positiveMinor.optional(), currentMinor: z.number().int().min(0).optional(), monthlyContributionMinor: z.number().int().min(0).max(1_000_000_000_000).optional(), monthlyReturnBasisPoints: z.number().int().min(0).max(2000).optional(), targetDate: lifeDay.nullable().optional(), scenarioMonthlyContributions: z.array(z.number().int().min(0).max(1_000_000_000_000)).max(5).optional() });
export const lifeObligationCreateSchema = z.object({
  name: z.string().trim().min(1).max(140), originalAmountMinor: positiveMinor, remainingAmountMinor: z.number().int().min(0).max(1_000_000_000_000),
  currency: lifeCurrency.optional(), paymentSchedule: optionalText(120), nextDueDate: lifeDay.nullable().optional(), notes: optionalText(1500), visibility: lifeVisibility.optional(),
});
export const lifeObligationUpdateSchema = lifeObligationCreateSchema.partial().extend({ status: z.enum(['active', 'settled', 'paused']).optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeObligationPaymentSchema = z.object({ amountMinor: positiveMinor, paidOn: lifeDay.optional(), note: optionalText(500) });
export const lifeExchangeRateSchema = z.object({ baseCurrency: lifeCurrency, quoteCurrency: lifeCurrency, rate: z.string().trim().regex(/^\d+(\.\d{1,10})?$/), source: z.enum(['user_entered', 'licensed_provider', 'manual_reference']).optional(), provider: optionalText(80), effectiveAt: z.number().int().min(0).optional(), note: optionalText(300) }).refine((v) => v.baseCurrency !== v.quoteCurrency, { message: 'Choose two different currencies', path: ['quoteCurrency'] });
export const lifeFinanceReportQuerySchema = z.object({ from: lifeDay.optional(), to: lifeDay.optional(), currency: lifeCurrency.optional(), format: z.enum(['json', 'csv']).optional(), includePrivate: z.enum(['1']).optional(), tripId: lifeId.optional(), year: z.coerce.number().int().min(2000).max(2200).optional() });

/* Future planning */
export const lifeGoalCreateSchema = z.object({
  title: z.string().trim().min(1).max(160), description: optionalText(2000), scope: z.enum(['personal', 'shared']).optional(), visibility: lifeVisibility.optional(),
  horizon: z.enum(['short_term', 'medium_term', 'long_term']).optional(), category: z.string().trim().min(1).max(40).optional(), targetDate: lifeDay.nullable().optional(),
  illustrationKey: optionalText(80), relatedSavingsGoalId: lifeId.nullable().optional(), milestones: z.array(z.object({ title: z.string().trim().min(1).max(160), description: optionalText(500), dueDate: lifeDay.nullable().optional() })).max(40).optional(),
  checklist: z.array(z.string().trim().min(1).max(200)).max(40).optional(),
});
export const lifeGoalUpdateSchema = lifeGoalCreateSchema.partial().extend({ status: z.enum(['active', 'done', 'archived', 'paused']).optional(), progress: z.number().int().min(0).max(100).optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeGoalMilestoneCreateSchema = z.object({ title: z.string().trim().min(1).max(160), description: optionalText(500), dueDate: lifeDay.nullable().optional() });
export const lifeGoalMilestoneUpdateSchema = z.object({ title: z.string().trim().min(1).max(160).optional(), description: optionalText(500), dueDate: lifeDay.nullable().optional(), done: z.boolean().optional() });
export const lifeGoalChecklistSchema = z.object({ title: z.string().trim().min(1).max(200), done: z.boolean().optional() });
export const lifeGoalUpdatePostSchema = z.object({ body: z.string().trim().min(1).max(2000), progress: z.number().int().min(0).max(100).optional() });
export const lifeGoalLinkSchema = z.object({ kind: z.enum(['task', 'savings_goal', 'document', 'calendar_event', 'trip']), targetId: lifeId });

export const lifeDreamBoardCreateSchema = z.object({
  title: z.string().trim().min(1).max(120), description: optionalText(1000), category: z.string().trim().min(1).max(40).optional(),
  visibility: lifeVisibility.optional(), coverKey: optionalText(80), templateKey: optionalText(80), document: z.record(z.string(), z.unknown()).optional(),
  elements: z.array(z.object({ kind: z.enum(['text', 'image', 'illustration', 'sticker', 'goal', 'savings', 'milestone', 'shape']), title: optionalText(200), body: optionalText(1000), mediaId: lifeId.nullable().optional(), savingsGoalId: lifeId.nullable().optional(), lifeGoalId: lifeId.nullable().optional(), x: z.number().min(0).max(2), y: z.number().min(0).max(2), width: z.number().min(0.02).max(2), height: z.number().min(0.02).max(2), rotation: z.number().min(-360).max(360).optional(), zIndex: z.number().int().min(0).max(1000).optional(), style: z.record(z.string(), z.unknown()).optional() })).max(80).optional(),
});
export const lifeDreamBoardUpdateSchema = lifeDreamBoardCreateSchema.partial().extend({ baseVersion: z.number().int().min(0).optional() });
export const lifeDreamElementSchema = z.object({ kind: z.enum(['text', 'image', 'illustration', 'sticker', 'goal', 'savings', 'milestone', 'shape']).optional(), title: optionalText(200), body: optionalText(1000), mediaId: lifeId.nullable().optional(), savingsGoalId: lifeId.nullable().optional(), lifeGoalId: lifeId.nullable().optional(), x: z.number().min(0).max(2).optional(), y: z.number().min(0).max(2).optional(), width: z.number().min(0.02).max(2).optional(), height: z.number().min(0.02).max(2).optional(), rotation: z.number().min(-360).max(360).optional(), zIndex: z.number().int().min(0).max(1000).optional(), style: z.record(z.string(), z.unknown()).optional() });
export const lifeRoadmapEntrySchema = z.object({ title: z.string().trim().min(1).max(160), description: optionalText(2000), horizon: z.enum(['next_month', 'three_months', 'next_year', 'three_years', 'five_years', 'ten_years', 'custom']).optional(), startOn: lifeDay.nullable().optional(), targetOn: lifeDay.nullable().optional(), category: z.string().trim().min(1).max(40).optional(), status: z.enum(['planned', 'in_progress', 'achieved', 'paused', 'abandoned']).optional(), relatedGoalId: lifeId.nullable().optional(), illustrationKey: optionalText(80), position: z.number().int().min(0).max(10000).optional(), visibility: lifeVisibility.optional() });

/* Dates */
export const lifeDatePlanCreateSchema = z.object({ ideaId: lifeId, note: optionalText(1000), plannedFor: z.string().max(40).nullable().optional(), estimatedBudgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(), location: optionalText(200), collectionKey: optionalText(60), tasks: z.array(z.string().trim().min(1).max(200)).max(30).optional() });
export const lifeDatePlanUpdateSchema = z.object({ plannedFor: z.string().max(40).nullable().optional(), estimatedBudgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(), location: optionalText(200), note: optionalText(1000), baseVersion: z.number().int().min(0).optional() });
export const lifeDatePlanRespondSchema = z.object({ response: z.enum(['accepted', 'declined']) });
export const lifeDatePlanTaskSchema = z.object({ title: z.string().trim().min(1).max(200), done: z.boolean().optional() });

/* Travel */
const lifeTripBaseSchema = z.object({
  title: z.string().trim().min(1).max(140), destination: optionalText(160), startDate: lifeDay.nullable().optional(), endDate: lifeDay.nullable().optional(),
  travelers: z.array(z.string().trim().min(1).max(80)).max(20).optional(), estimatedBudgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  currency: lifeCurrency.optional(), transportationNotes: optionalText(3000), accommodationNotes: optionalText(3000), coverArtKey: optionalText(80),
  emergencyContacts: z.array(z.object({ name: z.string().trim().min(1).max(100), note: optionalText(100), contact: optionalText(120) })).max(10).optional(),
  notes: optionalText(3000), visibility: lifeVisibility.optional(), templateKey: z.string().trim().max(60).optional(),
});
export const lifeTripCreateSchema = lifeTripBaseSchema.refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { message: 'Return date must be after departure', path: ['endDate'] });
export const lifeTripUpdateSchema = lifeTripBaseSchema.partial().extend({ status: z.enum(['planning', 'confirmed_by_user', 'completed', 'cancelled']).optional(), baseVersion: z.number().int().min(0).optional() }).refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { message: 'Return date must be after departure', path: ['endDate'] });
export const lifeTripMemberSchema = z.object({ userId: lifeId });
export const lifeTripMemberRespondSchema = z.object({ response: z.enum(['accepted', 'declined']) });
export const lifeItineraryItemSchema = z.object({ dayDate: lifeDay, startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(), endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(), title: z.string().trim().min(1).max(160), description: optionalText(2000), location: optionalText(250), activityType: z.string().trim().max(40).optional(), transportationNotes: optionalText(1000), durationMinutes: z.number().int().min(0).max(10080).nullable().optional(), estimatedCostMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(), mealPlan: optionalText(300), reservationReferenceId: lifeId.nullable().optional(), attachments: z.array(lifeId).max(10).optional(), addToCalendar: z.boolean().optional(), position: z.number().int().min(0).max(10000).optional() });
export const lifeItineraryItemUpdateSchema = lifeItineraryItemSchema.partial().extend({ baseVersion: z.number().int().min(0).optional() });
export const lifeItineraryReorderSchema = z.object({ dayDate: lifeDay, itemIds: z.array(lifeId).min(1).max(100) });
export const lifePackingListCreateSchema = z.object({ title: z.string().trim().min(1).max(100), kind: z.enum(['shared', 'individual']).optional(), templateKey: z.string().trim().max(60).optional() });
export const lifePackingFromTemplateSchema = z.object({ templateKey: z.string().trim().min(1).max(60), title: optionalText(100), kind: z.enum(['shared', 'individual']).optional() });
export const lifePackingItemSchema = z.object({ name: z.string().trim().min(1).max(140), category: z.string().trim().max(40).optional(), quantity: z.number().int().min(1).max(999).optional(), note: optionalText(300), assignedTo: lifeId.nullable().optional() });
export const lifePackingItemUpdateSchema = lifePackingItemSchema.partial().extend({ packed: z.boolean().optional() });
export const lifeReservationSchema = z.object({ label: z.string().trim().min(1).max(140), reference: z.string().trim().min(1).max(300), kind: z.string().trim().max(40).optional(), notes: optionalText(1000) });
export const lifeSavedPlaceSchema = z.object({ name: z.string().trim().min(1).max(140), notes: optionalText(1000), addressLabel: optionalText(250), link: optionalText(500) });
export const lifeTripBudgetItemSchema = z.object({ category: z.string().trim().min(1).max(40), estimatedMinor: z.number().int().min(0).max(1_000_000_000_000), currency: lifeCurrency.optional(), notes: optionalText(500) });

/* Documents, family, decisions, reviews, reminders */
export const lifeVaultDocumentCreateSchema = z.object({ title: z.string().trim().min(1).max(160), category: z.enum(['marriage_certificate', 'travel_document', 'insurance', 'rental_agreement', 'warranty', 'education', 'receipt', 'property', 'other']), description: optionalText(2000), mediaId: lifeId.nullable().optional(), fileName: optionalText(200), mime: optionalText(100), sizeBytes: z.number().int().min(0).max(25_000_000).nullable().optional(), expiresOn: lifeDay.nullable().optional(), renewalReminderEnabled: z.boolean().optional(), renewalReminderDays: z.number().int().min(1).max(365).optional(), visibility: lifeVisibility.optional() });
export const lifeVaultDocumentUpdateSchema = lifeVaultDocumentCreateSchema.partial().extend({ visibility: lifeVisibility.optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeVaultShareSchema = z.object({ visibility: z.enum(['private', 'shared']) });

export const lifeFamilyContactSchema = z.object({ name: z.string().trim().min(1).max(120), relationship: optionalText(80), contactNote: optionalText(300), birthDate: lifeDay.nullable().optional(), anniversaryDate: lifeDay.nullable().optional(), notes: optionalText(2000), visibility: lifeVisibility.optional() });
export const lifeFamilyOccasionSchema = z.object({ contactId: lifeId.nullable().optional(), title: z.string().trim().min(1).max(160), occasionType: z.enum(['birthday', 'anniversary', 'visit', 'gathering', 'gift', 'other']).optional(), occasionDate: lifeDay, yearly: z.boolean().optional(), notes: optionalText(1500), reminderEnabled: z.boolean().optional(), visibility: lifeVisibility.optional() });
export const lifeFamilyVisitSchema = z.object({ contactId: lifeId.nullable().optional(), title: z.string().trim().min(1).max(160), plannedOn: lifeDay.nullable().optional(), locationLabel: optionalText(200), notes: optionalText(1500), status: z.enum(['planned', 'done', 'cancelled']).optional() });
export const lifeFamilyGiftSchema = z.object({ contactId: lifeId.nullable().optional(), occasionId: lifeId.nullable().optional(), title: z.string().trim().min(1).max(160), description: optionalText(1000), estimatedCostMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(), status: z.enum(['idea', 'bought', 'wrapped', 'given']).optional(), notes: optionalText(1000), visibility: lifeVisibility.optional() });
export const lifeFamilyPlanSchema = z.object({ templateKey: optionalText(60), title: z.string().trim().min(1).max(160), visibility: lifeVisibility.optional(), items: z.array(z.string().trim().min(1).max(300)).max(60).optional() });
export const lifeFamilyPlanItemSchema = z.object({ title: z.string().trim().min(1).max(300).optional(), done: z.boolean().optional(), notes: optionalText(1000), position: z.number().int().min(0).max(1000).optional() });

export const lifeDecisionCreateSchema = z.object({ title: z.string().trim().min(1).max(200), description: optionalText(3000), category: optionalText(60), votingMode: z.enum(['open', 'private_until_both']).optional(), options: z.array(z.object({ title: z.string().trim().min(1).max(160), description: optionalText(1500), link: optionalText(500), photoMediaId: lifeId.nullable().optional(), estimatedCostMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(), advantages: optionalText(1500), disadvantages: optionalText(1500) })).max(20).optional(), criteria: z.array(z.object({ name: z.string().trim().min(1).max(80), weight: z.number().int().min(1).max(10).optional() })).max(20).optional() });
export const lifeDecisionUpdateSchema = z.object({ title: z.string().trim().min(1).max(200).optional(), description: optionalText(3000), category: optionalText(60), status: z.enum(['open', 'revealed', 'decided', 'archived']).optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeDecisionOptionSchema = z.object({ title: z.string().trim().min(1).max(160), description: optionalText(1500), link: optionalText(500), photoMediaId: lifeId.nullable().optional(), estimatedCostMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(), advantages: optionalText(1500), disadvantages: optionalText(1500), position: z.number().int().min(0).max(1000).optional() });
export const lifeDecisionCriterionSchema = z.object({ name: z.string().trim().min(1).max(80), weight: z.number().int().min(1).max(10).optional(), position: z.number().int().min(0).max(1000).optional() });
export const lifeDecisionRespondSchema = z.object({ optionId: lifeId.nullable().optional(), scores: z.record(z.string(), z.number().min(0).max(10)).optional(), preferenceNote: optionalText(2000), reveal: z.boolean().optional() });
export const lifeDecisionFinalizeSchema = z.object({ optionId: lifeId, notes: optionalText(2000) });

export const lifeReviewCreateSchema = z.object({ kind: z.enum(['weekly', 'monthly']).optional(), periodStart: lifeDay.optional(), notes: optionalText(2000), togetherSessionId: lifeId.nullable().optional() });
export const lifeReviewUpdateSchema = z.object({ status: z.enum(['planned', 'in_progress', 'completed', 'cancelled']).optional(), currentSection: optionalText(40), notes: optionalText(2000), summary: z.record(z.string(), z.unknown()).optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeReviewItemSchema = z.object({ sectionKey: z.string().trim().min(1).max(40), title: z.string().trim().min(1).max(200), body: optionalText(2000), decision: optionalText(1000), includedShared: z.boolean().optional(), done: z.boolean().optional(), position: z.number().int().min(0).max(1000).optional() });
export const lifeReviewItemUpdateSchema = lifeReviewItemSchema.partial();
export const lifeReviewCompleteSchema = z.object({ notes: optionalText(3000) });

export const lifeReminderCreateSchema = z.object({ title: z.string().trim().min(1).max(160), body: optionalText(1000), category: z.enum(['calendar', 'task', 'household', 'shopping', 'meal', 'bill', 'savings', 'maintenance', 'document', 'travel', 'date', 'family', 'review']), sourceType: optionalText(40), sourceId: optionalText(80), kind: z.enum(['one_time', 'recurring']).optional(), dueAt: z.number().int().min(0), timeZone: lifeTimeZone.optional(), recurrence: z.object({ frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']), interval: z.number().int().min(1).max(52).optional(), weekdays: z.array(z.number().int().min(0).max(6)).optional(), count: z.number().int().min(1).max(500).nullable().optional() }).nullable().optional() });
export const lifeReminderUpdateSchema = lifeReminderCreateSchema.partial().extend({ status: z.enum(['active', 'paused', 'dismissed', 'completed', 'cancelled']).optional(), snoozedUntil: z.number().int().min(0).nullable().optional(), baseVersion: z.number().int().min(0).optional() });
export const lifeReminderActionSchema = z.object({ action: z.enum(['snooze', 'dismiss', 'complete', 'pause', 'resume']), minutes: z.number().int().min(1).max(10080).optional() });
export const lifeReminderPreferenceSchema = z.object({ category: z.string().trim().min(1).max(40), enabled: z.boolean(), quietStart: z.number().int().min(0).max(1439).nullable().optional(), quietEnd: z.number().int().min(0).max(1439).nullable().optional() });
export const lifeDashboardPreferencesSchema = z.object({ hiddenSections: z.array(z.string().trim().max(40)).max(30).optional(), sectionOrder: z.array(z.string().trim().max(40)).max(30).optional(), compactMode: z.boolean().optional() });
export const lifeActivityRespondSchema = z.object({ action: z.enum(['open', 'read', 'accepted', 'declined', 'archived']) });

/* Offline sync queue */
export const lifeSyncMutationSchema = z.object({
  clientMutationId: lifeClientMutation,
  entity: z.enum(['shopping_item', 'task', 'meal_plan_entry', 'financial_transaction', 'savings_contribution', 'planner_time_block', 'project_task']),
  op: z.enum(['create', 'update', 'delete', 'complete']),
  entityId: lifeId.optional(),
  payload: z.record(z.string(), z.unknown()),
  baseVersion: z.number().int().min(0).nullable().optional(),
});
export const lifeSyncPushSchema = z.object({ mutations: z.array(lifeSyncMutationSchema).min(1).max(50) });

/* Admin */
export const lifeAdminTemplateSchema = z.object({ key: z.string().trim().min(1).max(100).regex(/^[a-z0-9:_-]+$/), category: z.string().trim().min(1).max(60), title: z.string().trim().min(1).max(160), description: z.string().trim().max(2000), payload: z.record(z.string(), z.unknown()).optional(), status: z.enum(['draft', 'in_review', 'published', 'archived']).optional(), provenance: z.string().trim().min(1).max(300), license: z.string().trim().min(1).max(300) });
export const lifeAdminStatusSchema = z.object({ status: z.enum(['draft', 'in_review', 'published', 'archived']), note: optionalText(300) });
export const lifeAdminRollbackSchema = z.object({ version: z.number().int().min(1) });
export const lifeAdminAssetSchema = z.object({ id: lifeId, category: z.string().trim().min(1).max(40), slug: z.string().trim().min(1).max(80), name: z.string().trim().min(1).max(160), artKey: z.string().trim().min(1).max(80), status: z.enum(['draft', 'published', 'archived']).optional(), provenance: z.string().trim().min(1).max(300), license: z.string().trim().min(1).max(300) });

/* ================================================================================================================
 * Phase 8.1 — Intelligent Life validation
 * ============================================================================================================== */
const localTime = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM');
const localWindowSchema = z.object({ start: localTime, end: localTime });
const weekdayMapSchema = z.record(z.string().regex(/^[0-6]$/), z.array(localWindowSchema).max(8)).optional();

export const lifePlannerPreferencesSchema = z.object({
  timeZone: lifeTimeZone.optional(),
  workingHours: weekdayMapSchema,
  planningHours: z.array(localWindowSchema).min(1).max(8).optional(),
  quietHours: z.array(localWindowSchema).max(4).optional(),
  minimumNoticeMinutes: z.number().int().min(0).max(10080).optional(),
  maxContinuousMinutes: z.number().int().min(15).max(720).optional(),
  breakMinutes: z.number().int().min(0).max(120).optional(),
  travelBufferMinutes: z.number().int().min(0).max(240).optional(),
  maxFlexibleMinutesPerDay: z.number().int().min(0).max(1440).optional(),
  hideOptionalSuggestions: z.boolean().optional(),
});
export const lifePlannerGenerateSchema = z.object({ date: lifeDay, includeFixed: z.boolean().optional() });
export const lifePlannerAcceptSchema = z.object({ date: lifeDay });
export const lifePlannerBlockCreateSchema = z.object({
  planDate: lifeDay, title: z.string().trim().min(1).max(160), startAt: z.number().int().min(0), endAt: z.number().int().min(0),
  blockType: z.enum(['task', 'break', 'focus', 'reserved', 'meal', 'routine', 'reminder', 'custom']).optional(),
  taskId: lifeId.nullable().optional(), flexible: z.boolean().optional(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  notes: optionalText(1000),
}).refine((v) => v.endAt > v.startAt, { message: 'End must be after start', path: ['endAt'] });
export const lifePlannerBlockUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(), startAt: z.number().int().min(0).optional(), endAt: z.number().int().min(0).optional(),
  blockType: z.enum(['task', 'break', 'focus', 'reserved', 'meal', 'routine', 'reminder', 'custom']).optional(),
  flexible: z.boolean().optional(), status: z.enum(['planned', 'done', 'cancelled']).optional(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  notes: optionalText(1000), baseVersion: z.number().int().min(0).optional(), confirmFixedMove: z.boolean().optional(),
});
export const lifePlannerReorderSchema = z.object({ date: lifeDay, sourceId: lifeId, direction: z.enum(['earlier', 'later']) });

export const lifeAvailabilityPreferencesSchema = z.object({
  activityType: z.string().trim().min(1).max(60).optional(), durationMinutes: z.number().int().min(15).max(720).optional(),
  preferredDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  preferredTimeOfDay: z.enum(['any', 'morning', 'afternoon', 'evening', 'night']).optional(),
  minimumNoticeMinutes: z.number().int().min(0).max(10080).optional(), shareAvailability: z.boolean().optional(),
  workingHours: weekdayMapSchema, planningHours: z.array(localWindowSchema).min(1).max(8).optional(),
  quietHours: z.array(localWindowSchema).max(4).optional(), timeZone: lifeTimeZone.optional(),
});
export const lifeFindTimeSchema = z.object({
  from: z.number().int().min(0), to: z.number().int().min(0), durationMinutes: z.number().int().min(15).max(720),
  timeOfDay: z.enum(['any', 'morning', 'afternoon', 'evening', 'night']).optional(),
  minimumNoticeMinutes: z.number().int().min(0).max(10080).optional(),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  activityType: optionalText(60), maxSuggestions: z.number().int().min(1).max(10).optional(),
});
export const lifeSuggestionRespondSchema = z.object({
  action: z.enum(['propose', 'accept', 'decline', 'counter']),
  slotStart: z.number().int().min(0).optional(), message: optionalText(500),
});

export const lifeBriefingPreferencesSchema = z.object({
  kind: z.enum(['morning', 'evening']).optional(), enabled: z.boolean().optional(), deliveryTime: localTime.optional(),
  timeZone: lifeTimeZone.optional(), sections: z.array(z.enum(['schedule', 'reminders', 'household', 'meal', 'sharedActivities', 'deadlines', 'goals', 'reflection'])).max(8).optional(),
  includeReflection: z.boolean().optional(), notify: z.boolean().optional(),
});
export const lifeEveningReflectSchema = z.object({ date: lifeDay, reflection: z.string().trim().max(2000) });
export const lifeEveningRescheduleSchema = z.object({ taskId: lifeId, toDate: lifeDay.optional(), toStartAt: z.number().int().min(0).optional() });

export const lifeQuickCaptureParseSchema = z.object({ text: z.string().trim().min(1).max(1000) });
export const lifeQuickCaptureExecuteSchema = z.object({
  text: z.string().trim().min(1).max(1000).optional(), entryId: lifeId.optional(), confirmed: z.boolean().optional(),
  overrideKind: z.enum(['task', 'calendar_event', 'shopping_items', 'expense', 'reminder', 'note', 'meal_plan', 'goal', 'savings_goal', 'project_item']).optional(),
  overrideFields: z.record(z.string(), z.unknown()).optional(),
}).refine((v) => Boolean(v.text || v.entryId), { message: 'Provide text or an entryId', path: ['text'] });

/* Automation */
export const automationConditionsSchema: z.ZodType<unknown> = z.lazy(() => z.object({
  op: z.enum(['and', 'or']),
  items: z.array(z.union([automationConditionsSchema, z.object({ field: z.string().trim().min(1).max(80), operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'contains', 'exists']), value: z.unknown().optional() })])).max(30),
}));
const automationTriggerSpecSchema = z.object({ type: z.string().trim().min(1).max(80), config: z.record(z.string(), z.unknown()).optional() });
const automationActionSpecSchema = z.object({ type: z.enum(['create_task', 'create_draft_event', 'create_reminder', 'add_shopping_item', 'create_checklist', 'update_project_milestone', 'generate_meal_plan_suggestion', 'generate_planning_summary', 'add_to_activity_inbox', 'suggest_shared_activity', 'create_draft_recurring_expense', 'open_planning_workflow']), config: z.record(z.string(), z.unknown()).optional(), requiresConfirmation: z.boolean().optional() });
export const automationExecutionPolicySchema = z.object({
  maxRunsPerDay: z.number().int().min(1).max(200).optional(), maxActionsPerRun: z.number().int().min(1).max(8).optional(),
  maxWorkflowDepth: z.number().int().min(1).max(3).optional(), cooldownMinutes: z.number().int().min(0).max(10080).optional(),
  retryLimit: z.number().int().min(0).max(3).optional(), requiresConfirmation: z.enum(['auto', 'sensitive', 'all']).optional(),
  idempotencyWindowHours: z.number().int().min(1).max(720).optional(),
});
export const automationRuleCreateSchema = z.object({
  name: z.string().trim().min(1).max(160), description: optionalText(1000), scope: z.enum(['personal', 'shared']).optional(),
  trigger: automationTriggerSpecSchema, conditions: automationConditionsSchema.optional().nullable(), actions: z.array(automationActionSpecSchema).min(1).max(8),
  executionPolicy: automationExecutionPolicySchema.optional(), timeZone: lifeTimeZone.optional(), enabled: z.boolean().optional(),
  templateKey: optionalText(100),
});
export const automationRuleUpdateSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(), description: optionalText(1000), scope: z.enum(['personal', 'shared']).optional(),
  trigger: automationTriggerSpecSchema.optional(), conditions: automationConditionsSchema.optional().nullable(),
  actions: z.array(automationActionSpecSchema).min(1).max(8).optional(), executionPolicy: automationExecutionPolicySchema.optional(),
  timeZone: lifeTimeZone.optional(), enabled: z.boolean().optional(), baseVersion: z.number().int().min(0).optional(),
});
export const automationSimulateSchema = z.object({
  sampleEventType: z.string().trim().max(80).optional(), samplePayload: z.record(z.string(), z.unknown()).optional(),
  sampleScope: z.enum(['personal', 'shared']).optional(), sampleVisibility: z.enum(['private', 'shared']).optional(),
});
export const automationOperationSchema = z.object({ baseVersion: z.number().int().min(0).optional() });
export const automationProcessSchema = z.object({ now: z.number().int().min(0).optional(), limit: z.number().int().min(1).max(100).optional() });

/* Autopilot / responsibilities */
export const autopilotCreateSchema = z.object({
  templateKey: optionalText(80), title: z.string().trim().min(1).max(140).optional(), description: optionalText(1000),
  area: z.enum(['cleaning', 'laundry', 'groceries', 'meal_prep', 'maintenance', 'bills', 'pet_care', 'garden', 'family_visits', 'weekend']).optional(),
  cadence: z.enum(['daily', 'weekly', 'biweekly', 'monthly', 'seasonal']).optional(), weekday: z.number().int().min(0).max(6).nullable().optional(),
  timeOfDay: localTime.optional(), nextRunDate: lifeDay.nullable().optional(), items: z.array(z.object({ title: z.string().trim().min(1).max(160), category: z.string().trim().max(40).optional(), minutes: z.number().int().min(0).max(1440).optional() })).max(30).optional(),
  rotationEnabled: z.boolean().optional(), rotationUsers: z.array(lifeId).max(4).optional(), seasonal: z.enum(['ramadan', 'eid', 'summer', 'winter']).nullable().optional(),
  automationTemplateKeys: z.array(z.string().trim().max(80)).max(12).optional(),
});
export const autopilotUpdateSchema = autopilotCreateSchema.partial().extend({
  status: z.enum(['active', 'paused', 'vacation', 'archived']).optional(), pausedUntil: lifeDay.nullable().optional(),
  nextRunDate: lifeDay.nullable().optional(), baseVersion: z.number().int().min(0).optional(),
});
export const responsibilityOfferSchema = z.object({ toUserId: lifeId, note: optionalText(500) });
export const responsibilityPoolRespondSchema = z.object({ response: z.enum(['accepted', 'declined']), note: optionalText(500) });
export const responsibilityAvailabilitySchema = z.object({ startsAt: z.number().int().min(0), endsAt: z.number().int().min(0), note: optionalText(500) })
  .refine((v) => v.endsAt > v.startsAt, { message: 'End must be after start', path: ['endsAt'] });

/* Grocery / meals */
export const lifeGroceryGenerateSchema = z.object({
  from: lifeDay, to: lifeDay, listId: lifeId.optional(), pantryConfirmedIds: z.array(lifeId).max(100).optional(),
  includePantrySuggestions: z.boolean().optional(), currency: lifeCurrency.optional(),
});
export const lifeMealPreferencesSchema = z.object({
  cuisines: z.array(z.string().trim().max(60)).max(20).optional(), dietary: z.array(z.string().trim().max(40)).max(20).optional(),
  allergies: z.array(z.string().trim().max(60)).max(30).optional(), maxPrepMinutes: z.number().int().min(5).max(600).nullable().optional(),
  maxCostPerServingMinor: z.number().int().min(0).max(1_000_000_000).nullable().optional(), servings: z.number().int().min(1).max(50).optional(),
  pantryPriority: z.boolean().optional(), strictDietary: z.boolean().optional(), ramadanMode: z.boolean().optional(),
  varietyWindowDays: z.number().int().min(0).max(60).optional(), slotPreferences: z.array(z.string().trim().max(30)).max(10).optional(),
});
export const lifeMealRecommendSchema = z.object({
  weekStart: lifeDay.optional(), days: z.number().int().min(1).max(14).optional(), seed: z.number().int().min(0).max(1_000_000).optional(),
  excludeRecipeIds: z.array(lifeId).max(100).optional(), preferencesOverride: lifeMealPreferencesSchema.optional(),
});
export const lifeMealAcceptSchema = z.object({
  runId: lifeId, suggestions: z.array(z.object({ day: lifeDay, meal: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar', 'custom']), recipeId: lifeId, servings: z.number().int().min(1).max(50).optional() })).min(1).max(42),
});
export const lifeMealReplaceSchema = z.object({
  day: lifeDay, slot: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar', 'custom']), replaceRecipeId: lifeId.nullable().optional(),
  currentSuggestions: z.array(z.object({ day: z.string(), meal: z.string(), recipeId: lifeId.nullable(), title: z.string(), reasons: z.array(z.string()), score: z.number(), warnings: z.array(z.string()) })).max(42),
});
export const lifeLeftoverCreateSchema = z.object({
  mealEntryId: lifeId.nullable().optional(), title: z.string().trim().min(1).max(160), quantity: z.number().min(0).max(100000).nullable().optional(),
  unit: optionalText(30), storedOn: lifeDay.optional(), storageLocation: z.enum(['fridge', 'freezer', 'pantry', 'other']).optional(),
  useBy: lifeDay.nullable().optional(), notes: optionalText(1000), visibility: lifeVisibility.optional(),
});
export const lifeLeftoverUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(), quantity: z.number().min(0).max(100000).nullable().optional(), unit: optionalText(30),
  storageLocation: z.enum(['fridge', 'freezer', 'pantry', 'other']).optional(), isFrozen: z.boolean().optional(), useBy: lifeDay.nullable().optional(),
  notes: optionalText(1000), status: z.enum(['available', 'used', 'discarded', 'frozen']).optional(), visibility: lifeVisibility.optional(),
});

/* Financial planning */
export const lifeForecastRequestSchema = z.object({
  startDate: lifeDay.optional(), horizonDays: z.number().int().min(1).max(730).optional(),
  horizon: z.enum(['30d', '90d', '6m', '12m']).optional(), openingBalanceMinor: lifeMinor.optional(),
  currency: lifeCurrency.optional(), includePrivateOwn: z.boolean().optional(),
  expectedIncomes: z.array(z.object({ id: z.string().max(80).optional(), label: z.string().trim().min(1).max(140), amountMinor: z.number().int().min(0).max(1_000_000_000_000), date: lifeDay, certainty: z.enum(['planned', 'estimated', 'confirmed']).optional() })).max(50).optional(),
  plannedExpenses: z.array(z.object({ id: z.string().max(80).optional(), label: z.string().trim().min(1).max(140), amountMinor: z.number().int().min(0).max(1_000_000_000_000), date: lifeDay, certainty: z.enum(['planned', 'confirmed']).optional() })).max(50).optional(),
  assumptions: z.array(z.string().trim().max(300)).max(10).optional(),
});
export const lifeScenarioAssumptionsSchema = z.object({
  initialSavingsMinor: z.number().int().min(0).max(1_000_000_000_000), monthlyIncomeMinor: z.number().int().min(0).max(1_000_000_000_000),
  monthlyExpensesMinor: z.number().int().min(0).max(1_000_000_000_000), monthlyContributionsMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  annualReturnBasisPoints: z.number().int().min(0).max(3000).optional(), horizonMonths: z.number().int().min(1).max(240).optional(),
  oneTimeEvents: z.array(z.object({ monthIndex: z.number().int().min(0).max(239), label: z.string().trim().max(120), amountMinor: z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000) })).max(30).optional(),
  goals: z.array(z.object({ name: z.string().trim().max(120), targetMinor: z.number().int().min(1).max(1_000_000_000_000), targetMonth: z.number().int().min(0).max(240).nullable().optional() })).max(15).optional(),
});
export const lifeScenarioCreateSchema = z.object({
  name: z.string().trim().min(1).max(140), description: optionalText(1500), visibility: lifeVisibility.optional(), currency: lifeCurrency.optional(),
  horizonMonths: z.number().int().min(1).max(240).optional(), baseScenarioId: lifeId.nullable().optional(), assumptions: lifeScenarioAssumptionsSchema,
});
export const lifeScenarioUpdateSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(), description: optionalText(1500), visibility: lifeVisibility.optional(),
  horizonMonths: z.number().int().min(1).max(240).optional(), assumptions: lifeScenarioAssumptionsSchema.partial().optional(),
  baseVersion: z.number().int().min(0).optional(),
});
export const lifeScenarioSimulateSchema = z.object({ overrides: lifeScenarioAssumptionsSchema.partial().optional() });
export const lifeScenarioCompareSchema = z.object({
  baseScenarioId: lifeId.optional(), base: z.object({ name: z.string().trim().max(100).optional(), assumptions: lifeScenarioAssumptionsSchema }).optional(),
  scenarioIds: z.array(lifeId).min(1).max(6).optional(), scenarios: z.array(z.object({ name: z.string().trim().max(100).optional(), assumptions: lifeScenarioAssumptionsSchema })).min(1).max(6).optional(),
}).refine((v) => (v.baseScenarioId && v.scenarioIds?.length) || (v.base && v.scenarios?.length), { message: 'Provide a base and at least one scenario to compare', path: ['scenarios'] });
export const lifeInsightPreferencesSchema = z.object({ disabledCategories: z.array(z.string().trim().max(60)).max(20).optional() });
export const lifeCalculatorPresetSchema = z.object({ calculatorKey: z.string().trim().min(1).max(60), name: z.string().trim().min(1).max(100), inputs: z.record(z.string(), z.unknown()), visibility: lifeVisibility.optional() });
export const lifeSavingsVisualSchema = z.object({ environmentKey: z.enum(['future_home', 'travel_together', 'dream_garden', 'education_journey', 'business_dream']).optional(), visibility: lifeVisibility.optional(), milestoneConfig: z.record(z.string(), z.unknown()).optional() });

/* Projects */
const lifeProjectBaseSchema = z.object({
  title: z.string().trim().min(1).max(180), description: optionalText(4000), category: z.enum(['moving_home', 'home_renovation', 'wedding_preparation', 'family_celebration', 'travel', 'education', 'starting_business', 'hajj_preparation', 'umrah_preparation', 'household_improvement', 'custom']).optional(),
  coverArtKey: optionalText(100), startDate: lifeDay.nullable().optional(), targetDate: lifeDay.nullable().optional(),
  visibility: lifeVisibility.optional(), estimatedBudgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(),
});
export const lifeProjectCreateSchema = lifeProjectBaseSchema.refine((v) => !v.startDate || !v.targetDate || v.targetDate >= v.startDate, { message: 'Target date must be after start date', path: ['targetDate'] });
export const lifeProjectUpdateSchema = lifeProjectBaseSchema.partial().extend({
  status: z.enum(['active', 'paused', 'completed', 'archived']).optional(), baseVersion: z.number().int().min(0).optional(),
}).refine((v) => !v.startDate || !v.targetDate || v.targetDate >= v.startDate, { message: 'Target date must be after start date', path: ['targetDate'] });
export const lifeProjectFromTemplateSchema = z.object({
  templateKey: z.string().trim().min(1).max(100), title: optionalText(180), startDate: lifeDay, targetDate: lifeDay.nullable().optional(),
  selectedModules: z.array(z.enum(['tasks', 'milestones', 'budget', 'checklists'])).max(4).optional(), visibility: lifeVisibility.optional(),
  ownership: z.enum(['shared', 'personal']).optional(), estimatedBudgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(),
});
export const lifeProjectTaskCreateSchema = z.object({
  title: z.string().trim().min(1).max(200), description: optionalText(3000), category: z.string().trim().max(40).optional(), stage: optionalText(80),
  priority: z.enum(['low', 'normal', 'high']).optional(), milestoneId: lifeId.nullable().optional(), assigneeId: lifeId.nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(10000).nullable().optional(), dueDate: lifeDay.nullable().optional(),
  dependsOnTaskIds: z.array(lifeId).max(20).optional(), position: z.number().int().min(0).max(10000).optional(),
});
export const lifeProjectTaskUpdateSchema = lifeProjectTaskCreateSchema.partial().extend({
  status: z.enum(['todo', 'in_progress', 'blocked', 'done', 'cancelled']).optional(), baseVersion: z.number().int().min(0).optional(),
});
export const lifeProjectMilestoneCreateSchema = z.object({
  title: z.string().trim().min(1).max(200), description: optionalText(2000), dueDate: lifeDay.nullable().optional(),
  dependsOnMilestoneIds: z.array(lifeId).max(20).optional(), position: z.number().int().min(0).max(1000).optional(),
});
export const lifeProjectMilestoneUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(), description: optionalText(2000), dueDate: lifeDay.nullable().optional(),
  status: z.enum(['pending', 'in_progress', 'done', 'blocked']).optional(), baseVersion: z.number().int().min(0).optional(),
});
export const lifeProjectDependencySchema = z.object({ dependsOnTaskId: lifeId.optional(), dependsOnMilestoneId: lifeId.optional() });
export const lifeProjectBudgetLinkSchema = z.object({
  budgetId: lifeId.nullable().optional(), budgetCategory: optionalText(60), allocatedMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  currency: lifeCurrency.nullable().optional(), note: optionalText(500),
});
export const lifeProjectResourceSchema = z.object({
  resourceType: z.enum(['calendar_event', 'task', 'document', 'trip', 'decision', 'savings_goal', 'celebration', 'dream_board', 'financial_transaction', 'note', 'recipe']),
  resourceId: lifeId, label: optionalText(200),
});
export const lifeProjectNoteSchema = z.object({ body: z.string().trim().min(1).max(4000), visibility: lifeVisibility.optional() });

/* Celebrations and gifts */
export const lifeCelebrationCreateSchema = z.object({
  title: z.string().trim().min(1).max(180), type: z.enum(['anniversary', 'nikah', 'wedding', 'eid', 'iftar', 'family_reunion', 'birthday', 'personal_milestone', 'custom']).optional(),
  theme: optionalText(300), eventDate: lifeDay.nullable().optional(), startTime: localTime.nullable().optional(), endTime: localTime.nullable().optional(),
  timeZone: lifeTimeZone.optional(), locationLabel: optionalText(200), menuNotes: optionalText(3000), decorationNotes: optionalText(3000),
  invitationNotes: optionalText(3000), budgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(),
  visibility: lifeVisibility.optional(), surprise: z.boolean().optional(), templateKey: optionalText(100), notes: optionalText(4000),
});
export const lifeCelebrationUpdateSchema = lifeCelebrationCreateSchema.partial().extend({
  status: z.enum(['planning', 'confirmed', 'completed', 'cancelled']).optional(), baseVersion: z.number().int().min(0).optional(),
});
export const lifeCelebrationFromTemplateSchema = z.object({
  templateKey: z.string().trim().min(1).max(100), title: optionalText(180), eventDate: lifeDay.nullable().optional(),
  budgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(),
  surprise: z.boolean().optional(), visibility: lifeVisibility.optional(),
});
export const lifeCelebrationTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(), stage: optionalText(80), category: z.string().trim().max(40).optional(),
  dueDate: lifeDay.nullable().optional(), status: z.enum(['open', 'done', 'cancelled']).optional(), assigneeId: lifeId.nullable().optional(),
  position: z.number().int().min(0).max(1000).optional(),
});
export const lifeCelebrationGuestSchema = z.object({
  name: z.string().trim().min(1).max(140), relationship: optionalText(80), contactNote: optionalText(200), rsvp: z.enum(['invited', 'accepted', 'declined', 'tentative']).optional(),
  dietaryNote: optionalText(300), plusOnes: z.number().int().min(0).max(20).optional(), notes: optionalText(1000),
});
export const lifeAnniversaryCreateSchema = z.object({
  title: z.string().trim().min(1).max(180), anniversaryDate: lifeDay.nullable().optional(), celebrationId: lifeId.nullable().optional(),
  visibility: lifeVisibility.optional(), surprise: z.boolean().optional(), privateNotes: optionalText(3000), reservationNotes: optionalText(2000),
  surpriseNotes: optionalText(3000), countdownEnabled: z.boolean().optional(), reminderDaysBefore: z.number().int().min(1).max(365).optional(),
});
export const lifeAnniversaryUpdateSchema = lifeAnniversaryCreateSchema.partial();
export const lifeGiftCreateSchema = z.object({
  recipientKind: z.enum(['partner', 'family', 'friend', 'other']).optional(), recipientLabel: optionalText(140), recipientContactId: lifeId.nullable().optional(),
  celebrationId: lifeId.nullable().optional(), occasion: z.enum(['anniversary', 'birthday', 'eid', 'wedding', 'graduation', 'thank_you', 'just_because', 'custom']).optional(),
  title: z.string().trim().min(1).max(180), description: optionalText(2000), productUrl: optionalText(500),
  estimatedBudgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(),
  purchaseStatus: z.enum(['idea', 'considered', 'purchased', 'wrapped', 'given']).optional(), purchasePriceMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  deliveryNotes: optionalText(1000), wrappingTask: optionalText(300), wrappingDone: z.boolean().optional(), personalMessage: optionalText(1000),
  visibility: lifeVisibility.optional(), surprise: z.boolean().optional(), notes: optionalText(1000),
});
export const lifeGiftUpdateSchema = lifeGiftCreateSchema.partial();
export const lifeGiftPlanSchema = z.object({
  giftIdeaId: lifeId.optional(), celebrationId: lifeId.nullable().optional(), plannedDate: lifeDay.nullable().optional(),
  budgetMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(), currency: lifeCurrency.nullable().optional(),
  status: z.enum(['planned', 'prepared', 'purchased', 'wrapped', 'given', 'cancelled']).optional(), wrappingNotes: optionalText(1000),
  deliveryNotes: optionalText(1000), reminderAt: z.number().int().min(0).nullable().optional(), visibility: lifeVisibility.optional(), surprise: z.boolean().optional(),
});
export const lifeEmergencyContactSchema = z.object({
  name: z.string().trim().min(1).max(140), relationship: optionalText(80), contactNote: optionalText(200), priority: z.number().int().min(0).max(99).optional(),
  notes: optionalText(1000), visibility: lifeVisibility.optional(),
});
export const lifeEmergencyRecordSchema = z.object({
  kind: z.enum(['service_provider', 'household_contact', 'insurance_reference', 'instruction', 'document_location', 'other']).optional(),
  title: z.string().trim().min(1).max(180), providerName: optionalText(140), referenceNote: optionalText(200), contactNote: optionalText(200),
  addressNote: optionalText(300), documentLocation: optionalText(200), instructions: optionalText(2000), visibility: lifeVisibility.optional(),
  offlineAvailable: z.boolean().optional(), sortOrder: z.number().int().min(0).max(1000).optional(),
});

/* Platform */
export const lifeResourceRelationshipSchema = z.object({
  sourceType: z.enum(['calendar_event', 'task', 'project', 'budget', 'expense', 'savings_goal', 'dream_board', 'trip', 'meal_plan', 'shopping_list', 'inventory_item', 'maintenance', 'celebration', 'decision', 'memory', 'document', 'recipe', 'goal', 'anniversary', 'gift']),
  sourceId: lifeId, targetType: z.enum(['calendar_event', 'task', 'project', 'budget', 'expense', 'savings_goal', 'dream_board', 'trip', 'meal_plan', 'shopping_list', 'inventory_item', 'maintenance', 'celebration', 'decision', 'memory', 'document', 'recipe', 'goal', 'anniversary', 'gift']),
  targetId: lifeId, relationshipType: z.string().trim().min(1).max(40).optional(),
});
export const lifeTemplateApplySchema = z.object({
  startDate: lifeDay, targetDate: lifeDay.nullable().optional(),
  selectedModules: z.array(z.enum(['tasks', 'milestones', 'categories', 'checklists', 'automation', 'budget', 'reminders'])).max(7).optional(),
  ownership: z.enum(['shared', 'personal']).optional(), sharing: z.enum(['shared', 'private']).optional(),
  customize: z.object({ title: z.string().trim().max(180).optional(), taskTitles: z.record(z.string(), z.string().trim().max(200)).optional(), budgetCategories: z.array(z.object({ category: z.string().trim().max(60), suggestedMinor: z.number().int().min(0).max(1_000_000_000_000) })).max(30).optional() }).optional(),
  enableAutomationRuleKeys: z.array(z.string().trim().max(100)).max(12).optional(), allowReapply: z.boolean().optional(),
}).refine((v) => !v.targetDate || v.targetDate >= v.startDate, { message: 'Target date must be after start date', path: ['targetDate'] });
export const lifeRecommendationPreferencesSchema = z.object({
  disabledCategories: z.array(z.string().trim().max(60)).max(30).optional(), lessCategories: z.array(z.string().trim().max(60)).max(30).optional(),
  explicitPriorities: z.array(z.string().trim().max(60)).max(30).optional(), seasonalEnabled: z.boolean().optional(),
});
export const lifeRecommendationFeedbackSchema = z.object({
  targetType: z.enum(['item', 'category']).optional(), targetId: z.string().trim().min(1).max(120), signal: z.enum(['more', 'less', 'hide', 'disable_category', 'reset']),
});
export const lifeInboxActionSchema = z.object({ action: z.enum(['accept', 'decline', 'complete', 'snooze', 'dismiss', 'open', 'read', 'archive', 'review']), minutes: z.number().int().min(1).max(10080).optional() });
export const lifeDigestPreferencesSchema = z.object({
  dailyEnabled: z.boolean().optional(), dailyTime: localTime.optional(), weeklyEnabled: z.boolean().optional(),
  weeklyDay: z.number().int().min(0).max(6).optional(), weeklyTime: localTime.optional(), timeZone: lifeTimeZone.optional(),
  categories: z.array(z.string().trim().max(40)).max(20).optional(), includePlanning: z.boolean().optional(),
});
export const lifePlanningSessionCreateSchema = z.object({
  sessionType: z.enum(['plan_our_week', 'plan_our_meals', 'review_shared_budget', 'plan_a_trip', 'discuss_shared_decision', 'organize_a_celebration', 'review_a_project', 'build_dream_board', 'prepare_for_ramadan']),
  title: optionalText(180), topic: optionalText(500),
});
export const lifePlanningSessionActionSchema = z.object({
  action: z.enum(['next', 'previous', 'skip', 'pause', 'resume', 'update', 'complete']).optional(),
  baseVersion: z.number().int().min(0).optional(), sharedState: z.record(z.string(), z.unknown()).optional(),
  summary: optionalText(3000), response: z.enum(['accepted', 'declined']).optional(),
});
export const lifePlanningRoomSchema = z.object({
  lighting: z.enum(['warm', 'soft', 'bright', 'evening']).optional(), theme: z.enum(['ivory', 'teal', 'blush', 'navy']).optional(),
  objectLayout: z.record(z.string(), z.unknown()).optional(), enabledEffects: z.array(z.string().trim().max(60)).max(20).optional(),
});
export const lifeWeeklyReviewPreferencesSchema = z.object({
  sectionOrder: z.array(z.enum(['events', 'household', 'meals', 'shopping', 'budget', 'bills', 'projects', 'goals', 'dates', 'reflection'])).max(10).optional(),
  includedSections: z.array(z.enum(['events', 'household', 'meals', 'shopping', 'budget', 'bills', 'projects', 'goals', 'dates', 'reflection'])).max(10).optional(),
  includeReflection: z.boolean().optional(),
});
export const lifeAnnualPlanningSchema = z.object({
  year: z.number().int().min(2000).max(2200), title: z.string().trim().max(180).optional(),
  selected: z.record(z.string(), z.array(z.record(z.string(), z.unknown())).max(40)).optional(),
  include: z.array(z.enum(['memories', 'goals', 'milestones', 'roadmap', 'majorExpenses', 'travel', 'home', 'projects', 'dreamBoard'])).max(9).optional(),
});
