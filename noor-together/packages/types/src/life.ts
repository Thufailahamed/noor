/** Phase 8 Our Life DTOs. All IDs are server-generated; amounts are integer minor units. */

export interface LifePalette { primary: string; soft: string; accent: string; ink: string }

export interface LifeDashboardSection {
  key: string;
  title: string;
  hidden: boolean;
  count?: number;
}

export interface LifeDashboardDto {
  greeting: string;
  localDate: string;
  timeZone: string;
  compact: boolean;
  sections: LifeDashboardSection[];
  schedule: Array<{ id: string; title: string | null; masked: boolean; startAt: number; endAt: number | null; allDay: boolean; location: string | null; category: string | null; visibility: string }>;
  appointments: Array<{ id: string; title: string | null; masked: boolean; startAt: number; location: string | null }>;
  reminders: Array<{ id: string; title: string; dueAt: number; category: string }>;
  responsibilities: Array<{ id: string; title: string; category: string; nextDueDate: string | null; assignedTo: string | null }>;
  shopping: { listId: string | null; listName: string | null; remainingCount: number; items: Array<{ id: string; name: string; category: string; quantity: number | null; unit: string | null }> };
  meal: { meal: string; title: string; recipeId: string | null; servings: number } | null;
  datePlan: { id: string; title: string; plannedFor: string | null; status: string } | null;
  savings: Array<{ id: string; name: string; targetMinor: number; savedMinor: number; currency: string; illustrationKey: string }>;
  goals: Array<{ id: string; title: string; horizon: string; progress: number; targetDate: string | null }>;
  trips: Array<{ id: string; title: string; destination: string | null; startDate: string | null; endDate: string | null }>;
  familyEvents: Array<{ id: string; title: string; occasionDate: string; occasionType: string }>;
  weeklyReview: { available: boolean; periodStart: string; periodEnd: string };
}

export interface LifeCalendarDto {
  id: string;
  ownerId: string;
  name: string;
  color: string;
  kind: string;
  defaultSharing: 'none' | 'availability' | 'details' | 'categories';
  sharedCategories: string[];
  timeZone: string;
  isDefault: boolean;
  sharing?: { level: string; sharedCategories: string[]; revoked: boolean } | null;
  createdAt: number;
  updatedAt: number;
}

export interface LifeEventDto {
  id: string;
  calendarId: string | null;
  ownerId: string | null;
  title: string | null;
  description: string | null;
  startAt: number;
  endAt: number | null;
  allDay: boolean;
  timeZone: string;
  location: string | null;
  category: string | null;
  customCategory: string | null;
  color: string | null;
  visibility: 'private' | 'shared' | 'availability' | 'busy';
  masked: boolean;
  recurrence: { frequency: 'daily' | 'weekly' | 'monthly' | 'yearly'; interval: number; weekdays?: number[]; count?: number | null; until?: number | null } | null;
  source: string;
  externalUid: string | null;
  relatedTaskId: string | null;
  relatedTripId: string | null;
  status: string;
  participants: Array<{ userId: string; status: string }>;
  attachments: Array<{ id: string; mediaId: string; label: string | null }>;
  occurrenceStart?: number;
  occurrenceEnd?: number | null;
  recurrenceInstance?: number;
  version: number;
  createdAt: number;
  updatedAt: number;
}

export interface LifeEventResponseDto {
  event: LifeEventDto;
  participants: Array<{ userId: string; status: string }>;
}

export interface LifeIcsImportResultDto {
  imported: number;
  skipped: number;
  eventIds: string[];
}

export interface LifeExternalConnectionDto {
  id: string;
  provider: string;
  accountLabel: string | null;
  status: string;
  readOnly: boolean;
  scopes: string[];
  lastSyncAt: number | null;
  lastError: string | null;
  createdAt: number;
  revokedAt: number | null;
}

export interface LifeTaskDto {
  id: string;
  title: string;
  description: string | null;
  notes: string | null;
  scope: 'personal' | 'shared';
  visibility: 'private' | 'shared';
  category: string;
  priority: 'low' | 'normal' | 'high';
  status: 'open' | 'in_progress' | 'done' | 'cancelled';
  assigneeId: string | null;
  createdBy: string | null;
  dueDate: string | null;
  dueAt: number | null;
  reminderAt: number | null;
  listId: string | null;
  recurrence: unknown;
  parentTaskId: string | null;
  doneAt: number | null;
  completedBy: string | null;
  completedAt: number | null;
  position: number;
  version: number;
  checklist: Array<{ id: string; title: string; done: boolean; position: number }>;
  pendingAssignment: { id: string; toUserId: string; status: string; note: string | null } | null;
  commentsCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface LifeTaskAssignmentDto {
  id: string;
  taskId: string;
  fromUserId: string | null;
  toUserId: string;
  status: string;
  note: string | null;
  respondedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface LifeTaskListDto { id: string; name: string; kind: string; color: string; position: number; openCount?: number }

export interface LifeResponsibilityDto {
  id: string;
  title: string;
  category: string;
  notes: string | null;
  cadence: string;
  intervalDays: number | null;
  weekdays: number[];
  assignedTo: string | null;
  rotationMode: string;
  rotationUsers: string[];
  rotationIndex: number;
  nextDueDate: string | null;
  lastCompletedAt: number | null;
  lastCompletedBy: string | null;
  reminderEnabled: boolean;
  reminderTime: string | null;
  pausedUntil: string | null;
  status: string;
  estimatedMinutes: number | null;
  version: number;
  createdAt: number;
  updatedAt: number;
}

export interface LifeResponsibilityCompletionDto { id: string; responsibilityId: string; completedBy: string | null; dueDate: string | null; completedAt: number; note: string | null }

export interface LifeRoutineDto {
  id: string;
  templateKey: string | null;
  title: string;
  description: string | null;
  cadence: string;
  timeOfDay: string | null;
  active: boolean;
  items: Array<{ id: string; title: string; category: string; minutes: number | null; position: number }>;
  completedOn?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface LifeShoppingListDto {
  id: string;
  name: string;
  kind: 'shared' | 'personal';
  color: string;
  storeName: string | null;
  status: string;
  ownerId?: string | null;
  itemCount: number;
  remainingCount: number;
  estimatedTotalMinor: number | null;
  currency: string | null;
  version: number;
  updatedAt: number;
}

export interface LifeShoppingItemDto {
  id: string;
  listId: string;
  name: string;
  category: string;
  categoryManual: boolean;
  quantity: number | null;
  unit: string | null;
  estimatedPriceMinor: number | null;
  actualPriceMinor: number | null;
  currency: string | null;
  notes: string | null;
  photoMediaId: string | null;
  storeName: string | null;
  favorite: boolean;
  checked: boolean;
  checkedAt: number | null;
  checkedBy: string | null;
  position: number;
  source: string;
  version: number;
  updatedAt: number;
}

export interface LifeShoppingListDetailDto extends LifeShoppingListDto {
  items: LifeShoppingItemDto[];
  storeOptions: string[];
  recent: Array<{ name: string; category: string; lastPriceMinor: number | null; currency: string | null }>;
}

export interface LifeShoppingCategoryDto { key: string; label: string; color: string; icon: string }

export interface LifeShoppingTemplateDto { id: string; key: string | null; title: string; description: string | null; itemCount: number; items?: Array<{ name: string; category: string; quantity: number | null; unit: string | null }> }

export interface LifePantryItemDto {
  id: string; name: string; quantity: number | null; unit: string | null; category: string; expiresOn: string | null;
  storageLocation: string | null; purchasedOn: string | null; minimumQuantity: number | null; notes: string | null; version: number; updatedAt: number;
}

export interface LifeRecipeIngredientDto { name: string; quantity: number | null; unit: string | null; note: string | null; category: string | null }
export interface LifeRecipeDto {
  id: string; key: string | null; title: string; description: string | null; coverArtKey: string | null;
  prepMinutes: number; cookMinutes: number; servings: number; cuisine: string | null; mealSlots: string[];
  dietaryTags: string[]; allergens: string[]; sourceAttribution: string | null; visibility: string; userCreated: boolean;
  favorite: boolean; collections: string[]; ingredients?: LifeRecipeIngredientDto[]; steps?: Array<{ position: number; instruction: string; timerSeconds: number | null }>;
}
export interface LifeRecipeCollectionDto { key: string; title: string; description: string; coverKey: string | null; count: number }
export interface LifeMealPlanEntryDto {
  id: string; day: string; meal: string; customMeal: string | null; title: string; notes: string | null;
  recipeId: string | null; servings: number; assignedTo: string | null; guestCount: number;
  leftoverPlan: string | null; prepTasks: Array<{ id: string; label: string; done: boolean }>; status: string;
  preparedAt: number | null; leftoverOfId: string | null; version: number; createdAt: number; updatedAt: number;
}

export interface LifeFinancialPreferencesDto { displayCurrency: string; reportingCurrency: string; locale: string; hideAmounts: boolean }
export interface LifeAccountDto { id: string; name: string; kind: string; currency: string; openingBalanceMinor: number; visibility: string; archived: boolean; updatedAt: number }
export interface LifeTransactionDto {
  id: string; kind: string; amountMinor: number; currency: string; occurredOn: string; category: string; description: string;
  paidByUserId: string | null; paymentMethodLabel: string | null; visibility: 'private' | 'shared'; receiptMediaId: string | null;
  budgetId: string | null; tripId: string | null; calendarEventId: string | null; status: string; splitMode: string | null;
  allocations: Array<{ userId: string; shareMinor: number; mode: string; percentageBp: number | null }>;
  exchangeRateSnapshot: LifeRateSnapshotDto | null; note: string | null; mine: boolean; version: number; createdAt: number; updatedAt: number;
}
export interface LifeRateSnapshotDto { id: string; baseCurrency: string; quoteCurrency: string; rateNumerator: number; rateDenominator: number; rate: string; source: string; provider: string | null; effectiveAt: number; capturedAt: number }
export interface LifeBudgetCategoryDto { category: string; plannedMinor: number; actualMinor: number; rolloverMinor: number; remainingMinor: number; utilizationBasisPoints: number | null; overBudget: boolean }
export interface LifeBudgetDto {
  id: string; name: string; periodType: string; periodStart: string; periodEnd: string; currency: string; visibility: string;
  rollover: boolean; alertEnabled: boolean; plannedMinor: number; actualMinor: number; remainingMinor: number; categories: LifeBudgetCategoryDto[];
  version: number; createdAt: number; updatedAt: number;
}
export interface LifeRecurringExpenseDto {
  id: string; title: string; amountMinor: number; currency: string; frequency: string; customDays: number | null; nextDueDate: string;
  category: string; visibility: string; reminderEnabled: boolean; responsibleUserId: string | null; notes: string | null; status: string;
  lastPaidOn: string | null; estimatedMonthlyMinor: number; estimatedAnnualMinor: number; dueSoon?: boolean; overdue?: boolean; version: number; updatedAt: number;
}
export interface LifeSavingsGoalDto {
  id: string; goalId: string | null; name: string; targetMinor: number; savedMinor: number; currency: string; targetDate: string | null;
  plannedMonthlyMinor: number | null; illustrationKey: string; visibility: 'private' | 'shared'; status: string; notes: string | null;
  ownerId: string | null; mine: boolean; progressBasisPoints: number; contributions: LifeSavingsContributionDto[]; version: number; createdAt: number; updatedAt: number;
}
export interface LifeSavingsContributionDto { id: string; amountMinor: number; currency: string; contributedOn: string; note: string | null; userId: string | null; createdAt: number }
export interface LifeSavingsProjectionDto {
  targetMinor: number; currentMinor: number; monthlyContributionMinor: number;
  assumption: { monthlyReturnBasisPoints: number; label: string };
  monthsToTarget: number | null; estimatedCompletionDate: string | null; monthsUntilTargetDate: number | null;
  requiredMonthlyContributionMinor: number | null; projectedAtTargetDateMinor: number | null; onTrackAtTargetDate: boolean | null; formula: string[];
}
export interface LifeObligationDto {
  id: string; name: string; originalAmountMinor: number; remainingAmountMinor: number; currency: string; paymentSchedule: string | null;
  nextDueDate: string | null; notes: string | null; visibility: 'private' | 'shared'; status: string; mine: boolean; payments: Array<{ id: string; amountMinor: number; paidOn: string; note: string | null }>; version: number; updatedAt: number;
}
export interface LifeFinanceOverviewDto {
  preferences: LifeFinancialPreferencesDto;
  privateCount: number; sharedCount: number;
  monthly: { incomeMinor: number; expenseMinor: number; sharedExpenseMinor: number; currency: string; otherCurrencies: string[]; excludedTransactionCount: number };
  budgets: LifeBudgetDto[];
  savingsGoals: LifeSavingsGoalDto[];
  recurring: LifeRecurringExpenseDto[];
  categories: Array<{ category: string; amountMinor: number; percentBasisPoints: number }>;
  upcomingBills: LifeRecurringExpenseDto[];
  privacyNotice: string;
}

export interface LifeGoalDto {
  id: string; title: string; description: string | null; kind: string; scope: 'personal' | 'shared'; visibility: 'private' | 'shared';
  horizon: string; category: string; status: string; targetDate: string | null; progress: number; illustrationKey: string | null;
  relatedSavingsGoalId: string | null; ownerId: string | null; mine: boolean; milestones: LifeMilestoneDto[];
  checklist: Array<{ id: string; title: string; done: boolean; position: number }>;
  updates: Array<{ id: string; body: string; progress: number | null; createdAt: number }>;
  version: number; createdAt: number; updatedAt: number;
}
export interface LifeMilestoneDto { id: string; title: string; description: string | null; dueDate: string | null; position: number; doneAt: number | null; completedBy: string | null }

export interface LifeDreamBoardDto {
  id: string; title: string; description: string | null; category: string; visibility: 'private' | 'shared'; coverKey: string | null;
  templateKey: string | null; document: Record<string, unknown>; elements: LifeDreamElementDto[]; ownerId: string | null; mine: boolean;
  version: number; createdAt: number; updatedAt: number;
}
export interface LifeDreamElementDto {
  id: string; kind: string; title: string | null; body: string | null; mediaId: string | null; savingsGoalId: string | null; lifeGoalId: string | null;
  x: number; y: number; width: number; height: number; rotation: number; zIndex: number; style: Record<string, unknown>;
}
export interface LifeDreamTemplateDto { key: string; title: string; category: string; description: string; palette: string[]; layout: string; coverKey: string }

export interface LifeRoadmapEntryDto {
  id: string; title: string; description: string | null; horizon: string; startOn: string | null; targetOn: string | null;
  category: string; status: string; relatedGoalId: string | null; illustrationKey: string | null; position: number;
  visibility: string; version: number; createdAt: number; updatedAt: number;
}

export interface LifeTripPackingItemDto { id: string; listId: string; name: string; category: string; quantity: number; note: string | null; assignedTo: string | null; packed: boolean; position: number }
export interface LifeTripPackingListDto { id: string; title: string; kind: string; ownerId: string | null; templateKey: string | null; items: LifeTripPackingItemDto[] }
export interface LifeTripDto {
  id: string; title: string; destination: string | null; startDate: string | null; endDate: string | null; travelers: string[];
  estimatedBudgetMinor: number | null; currency: string; transportationNotes: string | null; accommodationNotes: string | null;
  coverArtKey: string | null; emergencyContacts: Array<{ name: string; note?: string; contact?: string }>; notes: string | null; status: string;
  visibility: string; members: Array<{ userId: string; status: string; role: string }>;
  itinerary: Array<{ id: string; dayDate: string; startTime: string | null; endTime: string | null; title: string; description: string | null; location: string | null; activityType: string; transportationNotes: string | null; durationMinutes: number | null; estimatedCostMinor: number | null; currency: string | null; mealPlan: string | null; reservationReferenceId: string | null; position: number }>;
  packingLists: LifeTripPackingListDto[];
  reservations: Array<{ id: string; label: string; kind: string; reference?: string }>;
  savedPlaces: Array<{ id: string; name: string; notes: string | null; addressLabel: string | null; link: string | null }>;
  budgetItems: Array<{ id: string; category: string; estimatedMinor: number; currency: string }>;
  actualSpendMinor: number | null;
  version: number; createdAt: number; updatedAt: number;
}
export interface LifePackingTemplateDto { key: string; title: string; description: string; category: string; items: Array<{ name: string; category: string; quantity: number; note: string | null; assignment: string }> }

export interface LifeInventoryItemDto {
  id: string; name: string; category: string; photoMediaId: string | null; purchaseDate: string | null; purchasePriceMinor: number | null;
  currency: string | null; warrantyExpiresOn: string | null; serialNumber?: string | null; receiptMediaId?: string | null; maintenanceNotes: string | null;
  locationLabel: string | null; ownership: string; visibility: 'private' | 'shared'; mine: boolean; version: number; updatedAt: number;
}
export interface LifeMaintenanceDto {
  id: string; title: string; category: string; description: string | null; inventoryId: string | null; lastServiceDate: string | null;
  nextServiceDate: string | null; recurrence: string | null; estimatedCostMinor: number | null; currency: string | null;
  serviceProviderNotes: string | null; ownerId: string | null; reminderEnabled: boolean; status: string;
  records: Array<{ id: string; servicedOn: string; costMinor: number | null; currency: string | null; provider: string | null; notes: string | null }>; version: number; updatedAt: number;
}
export interface LifeVaultDocumentDto {
  id: string; title: string; category: string; description: string | null; mediaId: string | null; fileName: string | null; mime: string | null;
  sizeBytes: number | null; expiresOn: string | null; renewalReminderEnabled: boolean; renewalReminderDays: number;
  visibility: 'private' | 'shared'; status: string; mine: boolean; version: number; createdAt: number; updatedAt: number;
}

export interface LifeFamilyContactDto { id: string; name: string; relationship: string | null; contactNote: string | null; birthDate: string | null; anniversaryDate: string | null; notes: string | null; visibility: string; version: number; updatedAt: number }
export interface LifeFamilyOccasionDto { id: string; contactId: string | null; title: string; occasionType: string; occasionDate: string; yearly: boolean; notes: string | null; reminderEnabled: boolean; visibility: string; version: number; updatedAt: number }
export interface LifeFamilyVisitDto { id: string; contactId: string | null; title: string; plannedOn: string | null; locationLabel: string | null; notes: string | null; status: string }
export interface LifeFamilyGiftDto { id: string; contactId: string | null; occasionId: string | null; title: string; description: string | null; estimatedCostMinor: number | null; currency: string | null; status: string; notes: string | null }
export interface LifeFamilyPlanDto { id: string; templateKey: string | null; title: string; visibility: string; items: Array<{ id: string; title: string; done: boolean; position: number; notes: string | null }>; version: number; updatedAt: number }
export interface LifeFamilyPlanningTemplateDto { key: string; title: string; description: string; items: string[] }

export interface LifeDecisionOptionDto { id: string; title: string; description: string | null; link: string | null; photoMediaId: string | null; estimatedCostMinor: number | null; currency: string | null; advantages: string | null; disadvantages: string | null; position: number }
export interface LifeDecisionCriterionDto { id: string; name: string; weight: number; position: number }
export interface LifeDecisionResponseDto { userId: string; optionId: string | null; scores: Record<string, number>; preferenceNote: string | null; revealed: boolean }
export interface LifeDecisionDto {
  id: string; title: string; description: string | null; category: string; status: string; votingMode: string; finalOptionId: string | null;
  finalNotes: string | null; options: LifeDecisionOptionDto[]; criteria: LifeDecisionCriterionDto[];
  responses: LifeDecisionResponseDto[]; myResponse: { optionId: string | null; scores: Record<string, number>; preferenceNote: string | null } | null;
  bothResponded: boolean; partnerResponded: boolean; weightedScores: Record<string, number> | null;
  comments: Array<{ id: string; authorId: string; body: string; createdAt: number }>;
  version: number; createdAt: number; updatedAt: number;
}

export interface LifeReviewItemDto { id: string; sectionKey: string; title: string; body: string | null; decision: string | null; includedShared: boolean; done: boolean; position: number }
export interface LifeReviewSessionDto {
  id: string; kind: 'weekly' | 'monthly'; periodStart: string; periodEnd: string; status: string; currentSection: string | null;
  notes: string | null; summary: Record<string, unknown>; items: LifeReviewItemDto[]; version: number; createdAt: number; updatedAt: number; completedAt: number | null;
}

export interface LifeReminderDto {
  id: string; title: string; body: string | null; category: string; sourceType: string | null; sourceId: string | null; kind: string;
  dueAt: number; timeZone: string; recurrence: unknown; snoozedUntil: number | null; status: string; nextTriggerAt: number | null; version: number; updatedAt: number;
}
export interface LifeReminderPreferenceDto { category: string; enabled: boolean; quietStart: number | null; quietEnd: number | null }
export interface LifeActivityItemDto { id: string; kind: string; title: string; route: string | null; sourceType: string | null; sourceId: string | null; status: string; metadata: Record<string, unknown>; createdAt: number; actorId: string | null }
export interface LifeDashboardPreferencesDto { hiddenSections: string[]; sectionOrder: string[]; compactMode: boolean }

export interface LifeTaxonomyDto { shoppingCategories: Array<{ key: string; label: string }>; mealSlots: string[]; eventCategories: string[]; currencies: string[]; recurrenceFrequencies: string[] }
