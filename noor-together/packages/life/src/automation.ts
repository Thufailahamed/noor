/**
 * Life Automation Studio engine (Phase 8.1).
 *
 * A versioned WHEN / IF / THEN rule model with a strict trigger registry, bounded condition AST,
 * allow-listed safe actions, explicit permission scopes, confirmation requirements, execution
 * limits and loop prevention. Users can never run arbitrary code. See docs/AUTOMATION_RULE_FORMAT.md.
 */

import { domainEventByType, domainEventTypes, isOwnerScopedTrigger, MAX_WORKFLOW_DEPTH, type DomainEvent, type DomainEventType } from './events';

export const AUTOMATION_RULE_VERSION = 1 as const;

export type AutomationScope = 'personal' | 'shared';
export type AutomationPermission = 'read:own' | 'read:shared' | 'write:own_tasks' | 'write:own_reminders' | 'write:shared_tasks' | 'write:shopping_list' | 'write:calendar_draft' | 'write:project' | 'write:meal_suggestion' | 'write:financial_draft' | 'write:activity_inbox';

export const automationPermissions: Array<{ key: AutomationPermission; label: string; description: string; sensitive: boolean }> = [
  { key: 'read:own', label: 'Read your own events', description: 'Triggers based on records you own (including private ones).', sensitive: false },
  { key: 'read:shared', label: 'Read explicitly shared records', description: 'Triggers based on records you both explicitly share.', sensitive: false },
  { key: 'write:own_tasks', label: 'Create your own tasks', description: 'Adds tasks to your personal scope.', sensitive: false },
  { key: 'write:own_reminders', label: 'Create reminders for yourself', description: 'Adds private reminders.', sensitive: false },
  { key: 'write:shared_tasks', label: 'Add shared tasks / checklists', description: 'Adds shared planning tasks or checklists. Assigning a task to your spouse always asks them first.', sensitive: true },
  { key: 'write:shopping_list', label: 'Add shopping items', description: 'Adds items to an authorized shared shopping list.', sensitive: false },
  { key: 'write:calendar_draft', label: 'Create calendar drafts', description: 'Creates a draft/tentative event for you to confirm. Never alters confirmed shared appointments.', sensitive: true },
  { key: 'write:project', label: 'Update authorized project milestones', description: 'Suggests or records milestone changes on projects you both share.', sensitive: true },
  { key: 'write:meal_suggestion', label: 'Generate meal or planning suggestions', description: 'Adds suggestions to your activity inbox; never overwrites your meal plan.', sensitive: false },
  { key: 'write:financial_draft', label: 'Create financial drafts', description: 'Creates draft recurring expenses or planning summaries. Never records real transactions without confirmation.', sensitive: true },
  { key: 'write:activity_inbox', label: 'Add to activity inbox', description: 'Adds a calm actionable suggestion or summary.', sensitive: false },
];

export const automationPermissionByKey: Record<string, (typeof automationPermissions)[number]> = Object.fromEntries(automationPermissions.map((p) => [p.key, p]));

export type TriggerCategory = 'scheduled' | 'task' | 'calendar' | 'meal' | 'shopping' | 'pantry' | 'finance' | 'savings' | 'goal' | 'travel' | 'document' | 'household' | 'maintenance' | 'project' | 'celebration';

export interface AutomationTriggerDefinition {
  key: string;
  /** Domain event type emitted by modules. */
  eventType: DomainEventType;
  category: TriggerCategory;
  title: string;
  description: string;
  /** Config keys allowed for this trigger (e.g. schedule cadence, offset). */
  configSchema: Array<{ key: string; type: 'number' | 'string' | 'boolean' | 'day_of_week'; label: string; min?: number; max?: number; optional?: boolean }>;
  requiredPermission: AutomationPermission;
  /** True when this trigger can use private records of the owner only. */
  ownerOnlyPrivate: boolean;
  sensitive: boolean;
}

/** Trigger registry. There is deliberately no trigger for spouse activity, private messages or location monitoring. */
export const automationTriggers: AutomationTriggerDefinition[] = [
  { key: 'scheduled_datetime', eventType: 'schedule.datetime', category: 'scheduled', title: 'On a chosen date & time', description: 'Runs once at a date and time you set (evaluated from the outbox scheduler).', configSchema: [{ key: 'scheduledFor', type: 'string', label: 'ISO date-time' }], requiredPermission: 'read:own', ownerOnlyPrivate: true, sensitive: false },
  { key: 'recurring_schedule', eventType: 'schedule.recurring', category: 'scheduled', title: 'On a recurring schedule', description: 'Daily, weekly or monthly cadence at a chosen local time.', configSchema: [{ key: 'cadence', type: 'string', label: 'daily | weekly | monthly' }, { key: 'timeOfDay', type: 'string', label: 'HH:MM' }, { key: 'weekday', type: 'day_of_week', label: 'Weekday (weekly)', optional: true }, { key: 'dayOfMonth', type: 'number', label: 'Day of month (monthly)', min: 1, max: 28, optional: true }], requiredPermission: 'read:own', ownerOnlyPrivate: true, sensitive: false },
  { key: 'task_created', eventType: 'task.created', category: 'task', title: 'When a task is created', description: 'Fires for your tasks or explicitly shared tasks.', configSchema: [{ key: 'category', type: 'string', label: 'Category filter (optional)', optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'task_completed', eventType: 'task.completed', category: 'task', title: 'When a task is completed', description: 'Fires for your tasks or shared tasks when marked done.', configSchema: [{ key: 'category', type: 'string', label: 'Category filter (optional)', optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'calendar_event_approaching', eventType: 'calendar.event.approaching', category: 'calendar', title: 'When a calendar event is approaching', description: 'Uses authorized events only; masked spouse availability never carries titles.', configSchema: [{ key: 'minutesBefore', type: 'number', label: 'Minutes before', min: 5, max: 20160, optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'meal_plan_updated', eventType: 'meal.plan.updated', category: 'meal', title: 'When the meal plan is updated', description: 'A shared meal is added or changed.', configSchema: [{ key: 'mealSlot', type: 'string', label: 'Meal slot (optional)', optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'shopping_item_completed', eventType: 'shopping.item.completed', category: 'shopping', title: 'When a shopping item is checked off', description: 'A shared shopping list item is completed.', configSchema: [{ key: 'listId', type: 'string', label: 'List filter (optional)', optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'pantry_quantity_updated', eventType: 'pantry.quantity.updated', category: 'pantry', title: 'When a pantry quantity is updated', description: 'A pantry item you manage is consumed or becomes low.', configSchema: [{ key: 'belowMinimumOnly', type: 'boolean', label: 'Only when at/below minimum', optional: true }], requiredPermission: 'read:own', ownerOnlyPrivate: true, sensitive: false },
  { key: 'bill_due_approaching', eventType: 'bill.due.approaching', category: 'finance', title: 'When a shared bill is due soon', description: 'Shared recurring bills only; private bills never fire shared rules.', configSchema: [{ key: 'daysBefore', type: 'number', label: 'Days before due date', min: 0, max: 30, optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: true },
  { key: 'shared_expense_recorded', eventType: 'expense.shared.recorded', category: 'finance', title: 'When a shared expense is recorded', description: 'An explicitly shared transaction is added. Private transactions never trigger rules.', configSchema: [{ key: 'category', type: 'string', label: 'Category (optional)', optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: true },
  { key: 'savings_contribution_recorded', eventType: 'savings.contribution.recorded', category: 'savings', title: 'When a savings contribution is recorded', description: 'A manual contribution on an explicitly shared savings goal.', configSchema: [{ key: 'milestonePercent', type: 'number', label: 'At least % progress', min: 1, max: 100, optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: true },
  { key: 'goal_milestone_completed', eventType: 'goal.milestone.completed', category: 'goal', title: 'When a goal milestone is completed', description: 'A milestone on a shared life goal is marked done.', configSchema: [], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'trip_confirmed', eventType: 'trip.confirmed', category: 'travel', title: 'When a trip is confirmed', description: 'A shared trip is confirmed by you both.', configSchema: [], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'document_expiration_approaching', eventType: 'document.expiration.approaching', category: 'document', title: 'When a document expiration approaches', description: 'A document you own is nearing its tracked expiry date.', configSchema: [{ key: 'daysBefore', type: 'number', label: 'Days before expiry', min: 1, max: 180, optional: true }], requiredPermission: 'read:own', ownerOnlyPrivate: true, sensitive: false },
  { key: 'household_item_added', eventType: 'household.item.added', category: 'household', title: 'When a household item is added', description: 'You add an appliance or item to household inventory.', configSchema: [{ key: 'category', type: 'string', label: 'Category (optional)', optional: true }], requiredPermission: 'read:own', ownerOnlyPrivate: true, sensitive: false },
  { key: 'maintenance_date_approaching', eventType: 'maintenance.date.approaching', category: 'maintenance', title: 'When a maintenance date approaches', description: 'A maintenance schedule you track is coming up.', configSchema: [{ key: 'daysBefore', type: 'number', label: 'Days before service', min: 1, max: 90, optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'project_milestone_updated', eventType: 'project.milestone.updated', category: 'project', title: 'When a project milestone is updated', description: 'A milestone in a shared life project changes status.', configSchema: [{ key: 'projectId', type: 'string', label: 'Project (optional)', optional: true }, { key: 'status', type: 'string', label: 'Status (optional)', optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
  { key: 'celebration_approaching', eventType: 'celebration.approaching', category: 'celebration', title: 'When a celebration approaches', description: 'A shared celebration is coming up.', configSchema: [{ key: 'daysBefore', type: 'number', label: 'Days before', min: 1, max: 180, optional: true }, { key: 'type', type: 'string', label: 'Celebration type (optional)', optional: true }], requiredPermission: 'read:shared', ownerOnlyPrivate: false, sensitive: false },
];

export const automationTriggerByKey: Record<string, AutomationTriggerDefinition> = Object.fromEntries(automationTriggers.map((t) => [t.key, t]));
export const automationTriggerByEvent: Record<string, AutomationTriggerDefinition> = Object.fromEntries(automationTriggers.map((t) => [t.eventType, t]));

/** Actions allowed in rules. No payments, purchases, bookings, external messages or deletes. */
export type AutomationActionType =
  | 'create_task' | 'create_draft_event' | 'create_reminder' | 'add_shopping_item' | 'create_checklist'
  | 'update_project_milestone' | 'generate_meal_plan_suggestion' | 'generate_planning_summary'
  | 'add_to_activity_inbox' | 'suggest_shared_activity' | 'create_draft_recurring_expense' | 'open_planning_workflow';

export interface AutomationActionDefinition {
  type: AutomationActionType;
  title: string;
  description: string;
  requiredPermission: AutomationPermission;
  /** Static confirmation requirement for sensitive actions. */
  requiresConfirmation: boolean;
  reversible: boolean;
  reversibleNote?: string;
  configFields: Array<{ key: string; type: 'string' | 'number' | 'boolean' | 'string[]'; label: string; optional?: boolean; maxLength?: number }>;
}

export const automationActions: AutomationActionDefinition[] = [
  { type: 'create_task', title: 'Create a task', description: 'Adds a task. Asking your spouse to take it creates an assignment request they can accept or decline.', requiredPermission: 'write:shared_tasks', requiresConfirmation: false, reversible: true, configFields: [{ key: 'title', type: 'string', label: 'Task title', maxLength: 160 }, { key: 'category', type: 'string', label: 'Category', optional: true }, { key: 'priority', type: 'string', label: 'low | normal | high', optional: true }, { key: 'dueInDays', type: 'number', label: 'Due in days', optional: true }, { key: 'assignTo', type: 'string', label: 'none | partner_request', optional: true }] },
  { type: 'create_draft_event', title: 'Create a draft calendar event', description: 'Creates an unconfirmed draft event owned by you. Never changes a confirmed shared appointment.', requiredPermission: 'write:calendar_draft', requiresConfirmation: true, reversible: true, configFields: [{ key: 'title', type: 'string', label: 'Event title', maxLength: 160 }, { key: 'startsInDays', type: 'number', label: 'Starts in days', optional: true }, { key: 'timeOfDay', type: 'string', label: 'HH:MM local', optional: true }, { key: 'durationMinutes', type: 'number', label: 'Duration (minutes)', optional: true }, { key: 'category', type: 'string', label: 'Category', optional: true }] },
  { type: 'create_reminder', title: 'Create a reminder', description: 'Adds a private reminder to your own reminder list.', requiredPermission: 'write:own_reminders', requiresConfirmation: false, reversible: true, configFields: [{ key: 'title', type: 'string', label: 'Reminder title', maxLength: 160 }, { key: 'body', type: 'string', label: 'Body', optional: true, maxLength: 500 }, { key: 'category', type: 'string', label: 'Category', optional: true }, { key: 'offsetDays', type: 'number', label: 'In how many days', optional: true }, { key: 'timeOfDay', type: 'string', label: 'HH:MM local', optional: true }] },
  { type: 'add_shopping_item', title: 'Add a shopping item', description: 'Adds an item to an authorized shared shopping list with duplicate prevention.', requiredPermission: 'write:shopping_list', requiresConfirmation: false, reversible: true, configFields: [{ key: 'name', type: 'string', label: 'Item name', maxLength: 160 }, { key: 'quantity', type: 'number', label: 'Quantity', optional: true }, { key: 'unit', type: 'string', label: 'Unit', optional: true }] },
  { type: 'create_checklist', title: 'Create a checklist', description: 'Adds a shared checklist as a task with subtasks.', requiredPermission: 'write:shared_tasks', requiresConfirmation: false, reversible: true, configFields: [{ key: 'title', type: 'string', label: 'Checklist title', maxLength: 160 }, { key: 'items', type: 'string[]', label: 'Checklist items' }] },
  { type: 'update_project_milestone', title: 'Update an authorized project milestone', description: 'Marks a milestone ready or creates a follow-up milestone in a shared project you both belong to.', requiredPermission: 'write:project', requiresConfirmation: true, reversible: true, configFields: [{ key: 'projectId', type: 'string', label: 'Project id (or current project)', optional: true }, { key: 'title', type: 'string', label: 'New milestone title (create mode)', optional: true }, { key: 'mode', type: 'string', label: 'create | mark_ready', optional: true }] },
  { type: 'generate_meal_plan_suggestion', title: 'Generate a meal plan suggestion', description: 'Creates a suggestion in your inbox; never overwrites or books your meal plan.', requiredPermission: 'write:meal_suggestion', requiresConfirmation: false, reversible: true, configFields: [{ key: 'days', type: 'number', label: 'Days', optional: true }] },
  { type: 'generate_planning_summary', title: 'Generate a planning summary', description: 'Adds a calm summary link to your activity inbox.', requiredPermission: 'write:activity_inbox', requiresConfirmation: false, reversible: true, configFields: [{ key: 'scope', type: 'string', label: 'daily | weekly | monthly', optional: true }] },
  { type: 'add_to_activity_inbox', title: 'Add to activity inbox', description: 'Adds a neutral actionable item to your inbox.', requiredPermission: 'write:activity_inbox', requiresConfirmation: false, reversible: true, configFields: [{ key: 'title', type: 'string', label: 'Title', maxLength: 160 }, { key: 'body', type: 'string', label: 'Body', optional: true, maxLength: 500 }, { key: 'route', type: 'string', label: 'App route', optional: true }] },
  { type: 'suggest_shared_activity', title: 'Suggest a shared activity', description: 'Suggests an activity to your spouse through Together Time or the activity inbox. Nothing is booked.', requiredPermission: 'write:activity_inbox', requiresConfirmation: false, reversible: true, configFields: [{ key: 'title', type: 'string', label: 'Activity title', maxLength: 160 }, { key: 'durationMinutes', type: 'number', label: 'Duration', optional: true }, { key: 'withinDays', type: 'number', label: 'Within days', optional: true }] },
  { type: 'create_draft_recurring_expense', title: 'Create a draft recurring expense', description: 'Creates a draft bill for your review; it is not active until you confirm it.', requiredPermission: 'write:financial_draft', requiresConfirmation: true, reversible: true, reversibleNote: 'Draft recurring expenses can be deleted before activation; activated bills must be archived manually.', configFields: [{ key: 'title', type: 'string', label: 'Bill title', maxLength: 140 }, { key: 'amountMinor', type: 'number', label: 'Amount (minor units)' }, { key: 'currency', type: 'string', label: 'Currency', optional: true }, { key: 'frequency', type: 'string', label: 'Frequency', optional: true }, { key: 'dueInDays', type: 'number', label: 'Due in days', optional: true }] },
  { type: 'open_planning_workflow', title: 'Open a planning workflow', description: 'Adds a shortcut card to your inbox for an existing planning workflow.', requiredPermission: 'write:activity_inbox', requiresConfirmation: false, reversible: true, configFields: [{ key: 'workflow', type: 'string', label: 'weekly_review | meal_plan | budget_review | trip_plan | ramadan_prep' }, { key: 'route', type: 'string', label: 'Route', optional: true }] },
];

export const automationActionByType: Record<string, AutomationActionDefinition> = Object.fromEntries(automationActions.map((a) => [a.type, a]));

/* ---------------------------------------------------------------- Condition model --------------------------- */

export type ConditionOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in' | 'contains' | 'exists';
export interface ConditionLeaf { field: string; operator: ConditionOperator; value?: unknown }
export interface ConditionGroup { op: 'and' | 'or'; items: Array<ConditionGroup | ConditionLeaf> }

export interface ConditionFieldDefinition { field: string; type: 'string' | 'number' | 'boolean' | 'day_of_week' | 'time_range'; label: string; description?: string; values?: string[]; nullable?: boolean }

export const conditionOperators: ConditionOperator[] = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'contains', 'exists'];

/** Flat allow-list of context fields a user may reference, by trigger event type. */
export const conditionFieldsByEvent: Record<string, ConditionFieldDefinition[]> = {
  '*': [
    { field: 'dayOfWeek', type: 'day_of_week', label: 'Day of week', description: '0 Sunday … 6 Saturday (in rule time zone).' },
    { field: 'localHour', type: 'number', label: 'Local hour', description: '0–23 in the rule time zone.' },
    { field: 'sharedVisibility', type: 'boolean', label: 'Shared record', description: 'True when the underlying record is explicitly shared.' },
    { field: 'relatedRecordExists', type: 'boolean', label: 'Existing related record', description: 'True when an authorized related record exists.' },
  ],
  'task.created': [
    { field: 'category', type: 'string', label: 'Category' }, { field: 'priority', type: 'string', label: 'Priority', values: ['low', 'normal', 'high'] },
    { field: 'scope', type: 'string', label: 'Scope', values: ['personal', 'shared'] }, { field: 'title', type: 'string', label: 'Title (contains)' },
  ],
  'task.completed': [
    { field: 'category', type: 'string', label: 'Category' }, { field: 'remainingOpenCount', type: 'number', label: 'Remaining open tasks' },
    { field: 'completedBy', type: 'string', label: 'Completed by (self or partner)' }, { field: 'title', type: 'string', label: 'Title (contains)' },
  ],
  'meal.plan.updated': [
    { field: 'meal', type: 'string', label: 'Meal slot', values: ['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar', 'custom'] },
    { field: 'dayOfWeek', type: 'day_of_week', label: 'Day of week' }, { field: 'title', type: 'string', label: 'Meal title (contains)' },
    { field: 'visibility', type: 'string', label: 'Visibility', values: ['private', 'shared'] }, { field: 'ingredientCount', type: 'number', label: 'Ingredient count' },
  ],
  'calendar.event.approaching': [
    { field: 'category', type: 'string', label: 'Calendar category' }, { field: 'visibility', type: 'string', label: 'Visibility', values: ['private', 'shared'] },
    { field: 'minutesUntil', type: 'number', label: 'Minutes until start' }, { field: 'masked', type: 'boolean', label: 'Masked availability block' },
    { field: 'participantCount', type: 'number', label: 'Participant count' }, { field: 'title', type: 'string', label: 'Event title (contains)' },
  ],
  'shopping.item.completed': [
    { field: 'category', type: 'string', label: 'Category' }, { field: 'listId', type: 'string', label: 'Shopping list' }, { field: 'remainingCount', type: 'number', label: 'Remaining items' },
  ],
  'pantry.quantity.updated': [
    { field: 'category', type: 'string', label: 'Category' }, { field: 'isLow', type: 'boolean', label: 'At or below minimum' }, { field: 'quantity', type: 'number', label: 'Remaining quantity' },
  ],
  'bill.due.approaching': [
    { field: 'category', type: 'string', label: 'Bill category' }, { field: 'amountMinor', type: 'number', label: 'Amount (minor units)' },
    { field: 'daysUntil', type: 'number', label: 'Days until due' }, { field: 'currency', type: 'string', label: 'Currency' },
  ],
  'expense.shared.recorded': [
    { field: 'category', type: 'string', label: 'Expense category' }, { field: 'amountMinor', type: 'number', label: 'Amount (minor units)' },
    { field: 'currency', type: 'string', label: 'Currency' }, { field: 'budgetId', type: 'string', label: 'Linked budget' },
  ],
  'savings.contribution.recorded': [
    { field: 'goalId', type: 'string', label: 'Savings goal' }, { field: 'progressBasisPoints', type: 'number', label: 'Progress (basis points)' },
    { field: 'amountMinor', type: 'number', label: 'Contribution (minor units)' }, { field: 'currency', type: 'string', label: 'Currency' },
  ],
  'goal.milestone.completed': [{ field: 'goalId', type: 'string', label: 'Goal' }, { field: 'progress', type: 'number', label: 'Goal progress (%)' }],
  'trip.confirmed': [{ field: 'destination', type: 'string', label: 'Destination (contains)' }, { field: 'startDate', type: 'string', label: 'Start date' }],
  'document.expiration.approaching': [{ field: 'category', type: 'string', label: 'Document category' }, { field: 'daysUntil', type: 'number', label: 'Days until expiry' }],
  'household.item.added': [{ field: 'category', type: 'string', label: 'Inventory category' }, { field: 'name', type: 'string', label: 'Item name (contains)' }],
  'maintenance.date.approaching': [{ field: 'category', type: 'string', label: 'Maintenance category' }, { field: 'daysUntil', type: 'number', label: 'Days until service' }],
  'project.milestone.updated': [{ field: 'projectId', type: 'string', label: 'Project' }, { field: 'status', type: 'string', label: 'Status', values: ['pending', 'in_progress', 'done', 'blocked'] }, { field: 'progress', type: 'number', label: 'Progress (%)' }],
  'celebration.approaching': [{ field: 'type', type: 'string', label: 'Celebration type' }, { field: 'daysUntil', type: 'number', label: 'Days until celebration' }],
  'schedule.datetime': [], 'schedule.recurring': [],
};

/* ---------------------------------------------------------------- Rule definition -------------------------- */

export interface TriggerSpec { type: string; config: Record<string, unknown> }
export interface ActionSpec { type: AutomationActionType; config: Record<string, unknown>; requiresConfirmation?: boolean }

export interface ExecutionPolicy {
  maxRunsPerDay: number;
  maxActionsPerRun: number;
  maxWorkflowDepth: number;
  cooldownMinutes?: number;
  retryLimit: number;
  requiresConfirmation: 'auto' | 'sensitive' | 'all';
  idempotencyWindowHours?: number;
}

export const defaultExecutionPolicy: ExecutionPolicy = {
  maxRunsPerDay: 20, maxActionsPerRun: 4, maxWorkflowDepth: MAX_WORKFLOW_DEPTH, retryLimit: 2, requiresConfirmation: 'sensitive', cooldownMinutes: 0, idempotencyWindowHours: 24,
};

export interface AutomationRuleDefinition {
  id: string;
  ownerId: string;
  scope: AutomationScope;
  name: string;
  description?: string | null;
  trigger: TriggerSpec;
  conditions: ConditionGroup | null;
  actions: ActionSpec[];
  executionPolicy: ExecutionPolicy;
  timeZone: string;
  enabled: boolean;
  confirmationRequired: boolean;
  version: number;
  templateKey?: string | null;
  createdAt: number;
  updatedAt: number;
}

export const AUTOMATION_LIMITS = {
  maxConditions: 20,
  maxConditionDepth: 3,
  maxActions: 8,
  maxActionsPerRunCap: 8,
  maxRunsPerDayCap: 200,
  maxRetryLimit: 3,
  maxTitleLength: 160,
} as const;

export interface RuleValidationResult { valid: boolean; errors: string[]; warnings: string[]; requiredPermissions: AutomationPermission[]; requiresConfirmation: boolean }

function walkConditions(group: ConditionGroup, depth: number, leaves: ConditionLeaf[], errors: string[]): void {
  if (depth > AUTOMATION_LIMITS.maxConditionDepth) { errors.push(`Conditions are nested deeper than ${AUTOMATION_LIMITS.maxConditionDepth} levels`); return; }
  if (!group || (group.op !== 'and' && group.op !== 'or')) { errors.push('Condition group op must be and/or'); return; }
  if (!Array.isArray(group.items)) { errors.push('Condition group items must be an array'); return; }
  for (const item of group.items) {
    if ('op' in item && 'items' in item) walkConditions(item, depth + 1, leaves, errors);
    else {
      const leaf = item as ConditionLeaf;
      leaves.push(leaf);
      if (typeof leaf.field !== 'string' || !leaf.field.trim()) errors.push('Condition field is required');
      if (!conditionOperators.includes(leaf.operator)) errors.push(`Unsupported condition operator: ${String(leaf.operator)}`);
      if (leaf.operator === 'in' || leaf.operator === 'not_in') {
        if (!Array.isArray(leaf.value) || leaf.value.length > 20) errors.push('in/not_in conditions need an array of at most 20 values');
      }
      if (leaf.operator !== 'exists' && leaf.value === undefined) errors.push('Condition value is required for this operator');
    }
  }
}

function collectLeaves(group: ConditionGroup | null): ConditionLeaf[] {
  if (!group) return [];
  const out: ConditionLeaf[] = [];
  const walk = (g: ConditionGroup) => { for (const i of g.items) { if ('op' in i && 'items' in i) walk(i); else out.push(i as ConditionLeaf); } };
  walk(group);
  return out;
}

/** Full deterministic rule validation. Also returns required permissions and confirmation flags. */
export function validateAutomationRule(rule: Pick<AutomationRuleDefinition, 'trigger' | 'conditions' | 'actions' | 'executionPolicy' | 'timeZone' | 'scope'>, options: { ownerOnlyPrivateAllowed?: boolean } = {}): RuleValidationResult {
  const errors: string[] = []; const warnings: string[] = [];
  const permissions = new Set<AutomationPermission>();
  const triggerDef = automationTriggers.find((t) => t.key === rule.trigger?.type);
  if (!triggerDef) errors.push(`Unknown trigger: ${String(rule.trigger?.type)}`);
  if (triggerDef) {
    permissions.add(triggerDef.requiredPermission);
    if (triggerDef.requiredPermission === 'read:shared' && rule.scope === 'personal') warnings.push('This trigger reacts only to records explicitly shared with you.');
    if (triggerDef.sensitive) warnings.push('This trigger involves financial or sensitive shared records. Only records explicitly shared are used.');
    if (triggerDef.ownerOnlyPrivate && rule.scope === 'shared' && options.ownerOnlyPrivateAllowed === false) errors.push('Owner-only trigger cannot be used by a shared rule');
    const config = rule.trigger.config ?? {};
    for (const key of Object.keys(config)) {
      const field = triggerDef.configSchema.find((f) => f.key === key);
      if (!field) { errors.push(`Unknown trigger config "${key}"`); continue; }
      const value = config[key];
      if (value === undefined || value === null) { if (!field.optional) errors.push(`Trigger config "${key}" is required`); continue; }
      if (field.type === 'number') {
        if (typeof value !== 'number' || !Number.isFinite(value)) errors.push(`Trigger config "${key}" must be a number`);
        else { if (field.min !== undefined && value < field.min) errors.push(`Trigger config "${key}" is below the minimum`); if (field.max !== undefined && value > field.max) errors.push(`Trigger config "${key}" is above the maximum`); }
      } else if (field.type === 'boolean') { if (typeof value !== 'boolean') errors.push(`Trigger config "${key}" must be true or false`); }
      else if (field.type === 'day_of_week') { if (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 6) errors.push('Weekday must be 0–6'); }
      else if (typeof value !== 'string' || String(value).length > 200) errors.push(`Trigger config "${key}" must be text under 200 characters`);
    }
    for (const field of triggerDef.configSchema) {
      if (!field.optional && (config[field.key] === undefined || config[field.key] === null)) errors.push(`Trigger config "${field.key}" is required`);
    }
    if (rule.trigger.type === 'recurring_schedule' && config.cadence && !['daily', 'weekly', 'monthly'].includes(String(config.cadence))) errors.push('Recurring cadence must be daily, weekly or monthly');
    if (config.timeOfDay !== undefined && !/^\d{2}:\d{2}$/.test(String(config.timeOfDay))) errors.push('timeOfDay must use HH:MM');
    if (rule.trigger.type === 'scheduled_datetime' && config.scheduledFor !== undefined && Number.isNaN(Date.parse(String(config.scheduledFor)))) errors.push('scheduledFor must be an ISO date-time');
  }
  try { new Intl.DateTimeFormat('en-US', { timeZone: rule.timeZone }); } catch { errors.push('Unknown time zone'); }

  // Conditions bounded and restricted to allow-listed fields for the trigger.
  let leafCount = 0;
  if (rule.conditions) {
    const leaves: ConditionLeaf[] = [];
    walkConditions(rule.conditions, 1, leaves, errors);
    leafCount = leaves.length;
    if (leafCount > AUTOMATION_LIMITS.maxConditions) errors.push(`A rule may use at most ${AUTOMATION_LIMITS.maxConditions} conditions`);
    const allowed = new Set([...(conditionFieldsByEvent['*'] ?? []), ...(conditionFieldsByEvent[triggerDef?.eventType ?? ''] ?? [])].map((f) => f.field));
    for (const leaf of leaves) {
      if (!allowed.has(leaf.field)) errors.push(`Condition field "${leaf.field}" is not available for this trigger`);
      // Prevent private-field probing: only allow fields registered for this event.
    }
  }

  if (!Array.isArray(rule.actions) || rule.actions.length === 0) errors.push('Add at least one action');
  if (rule.actions.length > AUTOMATION_LIMITS.maxActions) errors.push(`A rule may have at most ${AUTOMATION_LIMITS.maxActions} actions`);
  let anySensitive = false;
  for (const action of rule.actions ?? []) {
    const def = automationActionByType[action.type];
    if (!def) { errors.push(`Unknown action: ${String(action.type)}`); continue; }
    permissions.add(def.requiredPermission);
    if (def.requiresConfirmation) anySensitive = true;
    if (action.requiresConfirmation) anySensitive = true;
    const config = action.config ?? {};
    for (const field of def.configFields) {
      const value = config[field.key];
      if ((value === undefined || value === null || value === '') && !field.optional) errors.push(`Action ${def.title}: "${field.label}" is required`);
      if (value === undefined || value === null) continue;
      if (field.type === 'string' && (typeof value !== 'string' || value.length > (field.maxLength ?? 500))) errors.push(`Action ${def.title}: "${field.label}" must be text under ${field.maxLength ?? 500} characters`);
      if (field.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) errors.push(`Action ${def.title}: "${field.label}" must be a number`);
      if (field.type === 'boolean' && typeof value !== 'boolean') errors.push(`Action ${def.title}: "${field.label}" must be true or false`);
      if (field.type === 'string[]' && (!Array.isArray(value) || value.some((v) => typeof v !== 'string') || value.length > 30)) errors.push(`Action ${def.title}: "${field.label}" must be a list of at most 30 texts`);
    }
    if (action.type === 'create_task' && config.assignTo && !['none', 'partner_request'].includes(String(config.assignTo))) errors.push('Task assignment may only be none or partner_request (your spouse must accept)');
    if (action.type === 'create_checklist' && Array.isArray(config.items) && config.items.length > 30) errors.push('Checklist may have at most 30 items');
    if (action.type === 'create_draft_recurring_expense' && (typeof config.amountMinor !== 'number' || config.amountMinor <= 0 || !Number.isSafeInteger(config.amountMinor))) errors.push('Draft recurring expense needs a positive integer minor-unit amount');
  }

  const policy = rule.executionPolicy;
  if (!policy) errors.push('Execution policy is required');
  else {
    if (!Number.isInteger(policy.maxRunsPerDay) || policy.maxRunsPerDay < 1 || policy.maxRunsPerDay > AUTOMATION_LIMITS.maxRunsPerDayCap) errors.push(`maxRunsPerDay must be between 1 and ${AUTOMATION_LIMITS.maxRunsPerDayCap}`);
    if (!Number.isInteger(policy.maxActionsPerRun) || policy.maxActionsPerRun < 1 || policy.maxActionsPerRun > AUTOMATION_LIMITS.maxActionsPerRunCap) errors.push(`maxActionsPerRun must be between 1 and ${AUTOMATION_LIMITS.maxActionsPerRunCap}`);
    if (!Number.isInteger(policy.maxWorkflowDepth) || policy.maxWorkflowDepth < 1 || policy.maxWorkflowDepth > MAX_WORKFLOW_DEPTH) errors.push(`maxWorkflowDepth must be between 1 and ${MAX_WORKFLOW_DEPTH}`);
    if (!Number.isInteger(policy.retryLimit) || policy.retryLimit < 0 || policy.retryLimit > AUTOMATION_LIMITS.maxRetryLimit) errors.push(`retryLimit must be between 0 and ${AUTOMATION_LIMITS.maxRetryLimit}`);
    if (!['auto', 'sensitive', 'all'].includes(policy.requiresConfirmation)) errors.push('requiresConfirmation must be auto, sensitive or all');
    if ((policy.maxActionsPerRun ?? 0) > (rule.actions?.length ?? 0) && policy.maxActionsPerRun > AUTOMATION_LIMITS.maxActionsPerRunCap) errors.push('Execution limit is invalid');
  }
  if (rule.scope === 'shared' && triggerDef && isOwnerScopedTrigger(triggerDef.eventType) && !permissions.has('read:own')) errors.push('Shared rules need explicit permissions');
  const requiresConfirmation = policy?.requiresConfirmation === 'all' || (policy?.requiresConfirmation === 'sensitive' && anySensitive);
  return { valid: errors.length === 0, errors, warnings, requiredPermissions: [...permissions], requiresConfirmation };
}

/* ---------------------------------------------------------------- Evaluation --------------------------------- */

export interface EvaluationContext {
  /** Flat context object built by the API from the event payload plus computed fields. */
  fields: Record<string, unknown>;
  /** Explicit user preference values (e.g. quiet hours, preferred day) referenced as preference.* only if registered. */
  preferences?: Record<string, unknown>;
  /** Whether a related authorized record exists, referenced as relatedRecord.exists. */
  relatedRecordExists?: boolean;
  enabled: boolean;
  runsToday: number;
  workflowDepth: number;
  chainRuleIds: string[];
  lastRunAt?: number | null;
  now: number;
}

export interface ConditionEvaluation { passed: boolean; explanations: string[] }

function valueForField(field: string, ctx: EvaluationContext): unknown {
  if (field === 'sharedVisibility') return ctx.fields.sharedVisibility ?? ctx.fields.visibility === 'shared';
  if (field.startsWith('preference.')) return ctx.preferences?.[field.slice('preference.'.length)];
  if (field === 'relatedRecord.exists' || field === 'relatedRecordExists') return Boolean(ctx.relatedRecordExists);
  if (field in ctx.fields) return ctx.fields[field];
  return undefined;
}

function evaluateLeaf(leaf: ConditionLeaf, ctx: EvaluationContext): { passed: boolean; explanation: string } {
  const actual = valueForField(leaf.field, ctx);
  const expected = leaf.value;
  let passed = false;
  switch (leaf.operator) {
    case 'exists': passed = expected === false ? actual === undefined || actual === null : actual !== undefined && actual !== null; break;
    case 'eq': passed = actual === expected; break;
    case 'neq': passed = actual !== expected; break;
    case 'gt': passed = typeof actual === 'number' && typeof expected === 'number' && actual > expected; break;
    case 'gte': passed = typeof actual === 'number' && typeof expected === 'number' && actual >= expected; break;
    case 'lt': passed = typeof actual === 'number' && typeof expected === 'number' && actual < expected; break;
    case 'lte': passed = typeof actual === 'number' && typeof expected === 'number' && actual <= expected; break;
    case 'in': passed = Array.isArray(expected) && expected.includes(actual as never); break;
    case 'not_in': passed = Array.isArray(expected) && !expected.includes(actual as never); break;
    case 'contains': passed = typeof actual === 'string' && typeof expected === 'string' && actual.toLowerCase().includes(expected.toLowerCase()); break;
  }
  const label = leaf.operator === 'exists' ? `${leaf.field} ${expected === false ? 'is missing' : 'exists'}` : `${leaf.field} ${leaf.operator} ${JSON.stringify(expected)}`;
  return { passed, explanation: `${label}: ${passed ? 'met' : `not met (value: ${JSON.stringify(actual ?? null)})`}` };
}

/** Evaluates bounded AND/OR conditions with path explanation for previews and execution history. */
export function evaluateConditions(group: ConditionGroup | null | undefined, ctx: EvaluationContext): ConditionEvaluation {
  if (!group) return { passed: true, explanations: [] };
  const explanations: string[] = [];
  const evalGroup = (g: ConditionGroup): boolean => {
    let result = g.op === 'and';
    const subNotes: string[] = [];
    for (const item of g.items) {
      if ('op' in item && 'items' in item) {
        const sub = evalGroup(item);
        subNotes.push(`(${sub ? 'met' : 'not met'})`);
        if (g.op === 'and') result = result && sub; else result = result || sub;
      } else {
        const leaf = evaluateLeaf(item as ConditionLeaf, ctx);
        explanations.push(leaf.explanation);
        subNotes.push(leaf.passed ? 'met' : 'not met');
        if (g.op === 'and') result = result && leaf.passed; else result = result || leaf.passed;
      }
    }
    return result;
  };
  const passed = evalGroup(group);
  explanations.unshift(`Conditions (${group.op.toUpperCase()}) ${passed ? 'satisfied' : 'not satisfied'}: ${explanations.join('; ')}`);
  return { passed, explanations };
}

export interface PlannedAction { type: AutomationActionType; config: Record<string, unknown>; requiresConfirmation: boolean; permission: AutomationPermission; reversible: boolean }

export interface RuleEvaluation {
  matched: boolean;
  actions: PlannedAction[];
  reason: string;
  explanations: string[];
  skippedReason?: 'disabled' | 'trigger_mismatch' | 'condition_not_met' | 'daily_limit' | 'cooldown' | 'depth_limit' | 'loop_detected' | 'revoked_permission' | 'rule_inactive';
}

/** Checks trigger config filters (e.g. category, meal slot) against event payload. */
export function triggerConfigMatches(trigger: TriggerSpec, event: DomainEvent): boolean {
  const def = automationTriggers.find((t) => t.key === trigger.type);
  if (!def || def.eventType !== event.type) return false;
  const cfg = trigger.config ?? {};
  const payload = event.payload ?? {};
  if (trigger.type === 'task_created' || trigger.type === 'task_completed') {
    if (cfg.category && String(payload.category ?? '') !== String(cfg.category)) return false;
  }
  if (trigger.type === 'meal_plan_updated' && cfg.mealSlot && String(payload.meal ?? '') !== String(cfg.mealSlot)) return false;
  if (trigger.type === 'shopping_item_completed' && cfg.listId && String(payload.listId ?? '') !== String(cfg.listId)) return false;
  if (trigger.type === 'household_item_added' && cfg.category && String(payload.category ?? '') !== String(cfg.category)) return false;
  if (trigger.type === 'pantry_quantity_updated' && cfg.belowMinimumOnly === true && payload.isLow !== true) return false;
  if (trigger.type === 'bill_due_approaching' && typeof cfg.daysBefore === 'number' && typeof payload.daysUntil === 'number' && payload.daysUntil > cfg.daysBefore) return false;
  if (trigger.type === 'shared_expense_recorded' && cfg.category && String(payload.category ?? '') !== String(cfg.category)) return false;
  if (trigger.type === 'savings_contribution_recorded' && typeof cfg.milestonePercent === 'number' && typeof payload.progressBasisPoints === 'number' && payload.progressBasisPoints < cfg.milestonePercent * 100) return false;
  if (trigger.type === 'project_milestone_updated') {
    if (cfg.projectId && String(payload.projectId ?? '') !== String(cfg.projectId)) return false;
    if (cfg.status && String(payload.status ?? '') !== String(cfg.status)) return false;
  }
  if (trigger.type === 'celebration_approaching' && cfg.type && String(payload.type ?? '') !== String(cfg.type)) return false;
  if (trigger.type === 'celebration_approaching' && typeof cfg.daysBefore === 'number' && typeof payload.daysUntil === 'number' && payload.daysUntil > cfg.daysBefore) return false;
  if (trigger.type === 'calendar_event_approaching' && typeof cfg.minutesBefore === 'number' && typeof payload.minutesUntil === 'number' && payload.minutesUntil > cfg.minutesBefore) return false;
  if (trigger.type === 'document_expiration_approaching' && typeof cfg.daysBefore === 'number' && typeof payload.daysUntil === 'number' && payload.daysUntil > cfg.daysBefore) return false;
  if (trigger.type === 'maintenance_date_approaching' && typeof cfg.daysBefore === 'number' && typeof payload.daysUntil === 'number' && payload.daysUntil > cfg.daysBefore) return false;
  return true;
}

export interface EvaluateRuleContext extends EvaluationContext {
  /** Permissions the owner currently grants the rule (persisted automation_permissions). */
  grantedPermissions?: string[];
  /** Whether the rule's owner is still an active member of the couple. */
  ownerActive?: boolean;
}

/** Evaluates one rule against one event, producing planned actions or a skip reason. */
export function evaluateAutomationRule(rule: AutomationRuleDefinition, event: DomainEvent, ctx: EvaluateRuleContext): RuleEvaluation {
  if (!rule.enabled) return { matched: false, actions: [], reason: 'Rule is paused', explanations: [], skippedReason: 'disabled' };
  if (ctx.ownerActive === false) return { matched: false, actions: [], reason: 'Rule owner is no longer an active couple member', explanations: [], skippedReason: 'revoked_permission' };
  const triggerDef = automationTriggerByEvent[event.type];
  if (!triggerDef || triggerDef.key !== rule.trigger.type) return { matched: false, actions: [], reason: 'Event does not match this rule trigger', explanations: [], skippedReason: 'trigger_mismatch' };
  if (!triggerConfigMatches(rule.trigger, event)) return { matched: false, actions: [], reason: 'Event did not match trigger filters', explanations: [], skippedReason: 'trigger_mismatch' };
  // Permission revocation at execution time.
  if (ctx.grantedPermissions) {
    const validation = validateAutomationRule(rule);
    const missing = validation.requiredPermissions.filter((p) => !ctx.grantedPermissions!.includes(p));
    if (missing.length) return { matched: false, actions: [], reason: `Required permission revoked: ${missing.join(', ')}`, explanations: [], skippedReason: 'revoked_permission' };
  }
  // Loop and depth protection.
  if (ctx.chainRuleIds.includes(rule.id)) return { matched: false, actions: [], reason: 'Loop prevented: this rule already ran in this workflow chain', explanations: [], skippedReason: 'loop_detected' };
  if (event.depth >= rule.executionPolicy.maxWorkflowDepth || ctx.workflowDepth >= rule.executionPolicy.maxWorkflowDepth) {
    return { matched: false, actions: [], reason: `Workflow depth limit (${rule.executionPolicy.maxWorkflowDepth}) reached`, explanations: [], skippedReason: 'depth_limit' };
  }
  if (rule.scope === 'shared' && event.visibility === 'private' && event.ownerId !== rule.ownerId) {
    return { matched: false, actions: [], reason: 'Private records of your spouse cannot trigger shared rules', explanations: [], skippedReason: 'revoked_permission' };
  }
  if (ctx.runsToday >= rule.executionPolicy.maxRunsPerDay) return { matched: false, actions: [], reason: 'Daily execution limit reached', explanations: [], skippedReason: 'daily_limit' };
  if ((rule.executionPolicy.cooldownMinutes ?? 0) > 0 && ctx.lastRunAt && ctx.now - ctx.lastRunAt < rule.executionPolicy.cooldownMinutes! * 60_000) {
    return { matched: false, actions: [], reason: 'Rule is in its cooldown window', explanations: [], skippedReason: 'cooldown' };
  }
  const conditions = evaluateConditions(rule.conditions, ctx);
  if (!conditions.passed) return { matched: false, actions: [], reason: 'Conditions not met', explanations: conditions.explanations, skippedReason: 'condition_not_met' };
  const mode = rule.executionPolicy.requiresConfirmation;
  const actions: PlannedAction[] = rule.actions.slice(0, rule.executionPolicy.maxActionsPerRun).map((a) => {
    const def = automationActionByType[a.type]!;
    const assignToPartner = a.type === 'create_task' && a.config?.assignTo === 'partner_request';
    const requiresConfirmation = mode === 'all' || Boolean(a.requiresConfirmation) || assignToPartner || (mode === 'sensitive' && def.requiresConfirmation);
    return { type: a.type, config: a.config, requiresConfirmation, permission: def.requiredPermission, reversible: def.reversible };
  });
  return { matched: true, actions, reason: 'Rule matched', explanations: conditions.explanations };
}

/** Human-readable description used by Studio preview, accessibility and execution history. */
export function describeAutomationRule(rule: Pick<AutomationRuleDefinition, 'trigger' | 'conditions' | 'actions' | 'scope' | 'timeZone'>): string {
  const trigger = automationTriggers.find((t) => t.key === rule.trigger.type);
  const when = trigger ? trigger.title : rule.trigger.type;
  const cfgParts = Object.entries(rule.trigger.config ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}=${String(v)}`);
  const condText = rule.conditions ? describeConditions(rule.conditions) : '';
  const actionText = rule.actions.map((a) => automationActionByType[a.type]?.title ?? a.type).join(', then ');
  return `WHEN ${when}${cfgParts.length ? ` (${cfgParts.join(', ')})` : ''}${condText ? ` — IF ${condText}` : ''} — THEN ${actionText || 'no actions'}. Scope: ${rule.scope}; time zone: ${rule.timeZone}.`;
}

function describeConditions(group: ConditionGroup): string {
  return group.items.map((item) => {
    if ('op' in item && 'items' in item) return `(${describeConditions(item)})`;
    const leaf = item as ConditionLeaf;
    if (leaf.operator === 'exists') return `${leaf.field} ${leaf.value === false ? 'is missing' : 'exists'}`;
    if (leaf.operator === 'in' || leaf.operator === 'not_in') return `${leaf.field} ${leaf.operator === 'in' ? 'is one of' : 'is not one of'} ${Array.isArray(leaf.value) ? leaf.value.join(', ') : String(leaf.value)}`;
    const opText: Record<string, string> = { eq: 'is', neq: 'is not', gt: 'is greater than', gte: 'is at least', lt: 'is less than', lte: 'is at most', contains: 'contains' };
    return `${leaf.field} ${opText[leaf.operator] ?? leaf.operator} ${String(leaf.value)}`;
  }).join(group.op === 'and' ? ' and ' : ' or ');
}

/** Simulation result for previews/tests — never executes real actions. */
export interface AutomationSimulationResult {
  ruleId: string;
  sampleEventType: DomainEventType;
  wouldMatch: boolean;
  reason: string;
  explanations: string[];
  plannedActions: PlannedAction[];
  affectedRecords: string[];
  requiredPermissions: AutomationPermission[];
  requiresSpouseApproval: boolean;
  requiresConfirmation: boolean;
  humanReadable: string;
  simulated: true;
}

export function simulateAutomationRule(rule: AutomationRuleDefinition, sampleEvent: DomainEvent, ctx: Partial<EvaluateRuleContext> = {}): AutomationSimulationResult {
  const evaluation = evaluateAutomationRule(rule, sampleEvent, {
    fields: { ...(sampleEvent.payload ?? {}), sharedVisibility: sampleEvent.visibility === 'shared' }, enabled: rule.enabled,
    runsToday: 0, workflowDepth: sampleEvent.depth, chainRuleIds: sampleEvent.causationChain, now: sampleEvent.occurredAt,
    grantedPermissions: automationPermissionKeysFor(rule), ownerActive: true, ...ctx,
  });
  const validation = validateAutomationRule(rule);
  const affected = evaluation.actions.flatMap((a) => {
    switch (a.type) {
      case 'create_task': return ['tasks'];
      case 'create_draft_event': return ['calendar_draft'];
      case 'create_reminder': return ['reminders'];
      case 'add_shopping_item': return ['shopping_list'];
      case 'create_checklist': return ['tasks', 'checklist_items'];
      case 'update_project_milestone': return ['life_projects', 'project_milestones'];
      case 'generate_meal_plan_suggestion': return ['activity_inbox'];
      case 'generate_planning_summary': return ['activity_inbox'];
      case 'add_to_activity_inbox': return ['activity_inbox'];
      case 'suggest_shared_activity': return ['activity_inbox'];
      case 'create_draft_recurring_expense': return ['recurring_expense_draft'];
      case 'open_planning_workflow': return ['activity_inbox'];
    }
  });
  return {
    ruleId: rule.id, sampleEventType: sampleEvent.type, wouldMatch: evaluation.matched, reason: evaluation.reason,
    explanations: evaluation.explanations, plannedActions: evaluation.actions,
    affectedRecords: Array.from(new Set(affected)), requiredPermissions: validation.requiredPermissions,
    requiresSpouseApproval: rule.scope === 'shared' && evaluation.actions.some((a) => a.type === 'create_draft_recurring_expense' || a.type === 'update_project_milestone' || a.config.assignTo === 'partner_request'),
    requiresConfirmation: evaluation.actions.some((a) => a.requiresConfirmation) || rule.executionPolicy.requiresConfirmation !== 'auto',
    humanReadable: describeAutomationRule(rule) + (evaluation.matched ? ' Preview: would run now.' : ` Preview: would not run (${evaluation.reason}).`),
    simulated: true,
  };
}

export function automationPermissionKeysFor(rule: AutomationRuleDefinition): AutomationPermission[] {
  return validateAutomationRule(rule).requiredPermissions;
}

/* ---------------------------------------------------------------- Template library -------------------------- */

export type AutomationTemplateCategory = 'daily_planning' | 'household' | 'shopping' | 'meal_planning' | 'finances' | 'savings' | 'travel' | 'celebrations' | 'home_maintenance' | 'family' | 'shared_projects' | 'ramadan';

export interface AutomationTemplate {
  key: string;
  title: string;
  description: string;
  category: AutomationTemplateCategory;
  scopeSuggestion: AutomationScope;
  trigger: TriggerSpec;
  conditions: ConditionGroup | null;
  actions: ActionSpec[];
  executionPolicy: Partial<ExecutionPolicy>;
  artKey: string;
  original: true;
}

const T = (key: string, title: string, description: string, category: AutomationTemplateCategory, scopeSuggestion: AutomationScope, trigger: TriggerSpec, conditions: ConditionGroup | null, actions: ActionSpec[], policy: Partial<ExecutionPolicy> = {}): AutomationTemplate => ({
  key, title, description, category, scopeSuggestion, trigger, conditions, actions,
  executionPolicy: { ...defaultExecutionPolicy, maxRunsPerDay: 10, maxActionsPerRun: 3, ...policy }, artKey: `automation:${category}`, original: true,
});

const and = (...items: ConditionLeaf[]): ConditionGroup | null => items.length ? { op: 'and', items } : null;

/** 54 original automation templates across 12 categories. Distinct triggers, conditions and actions. */
export const automationTemplates: AutomationTemplate[] = [
  // Daily planning (5)
  T('daily-planner-morning', 'Morning planning nudge', 'Adds a private reminder each morning to open your daily planner.', 'daily_planning', 'personal', { type: 'recurring_schedule', config: { cadence: 'daily', timeOfDay: '07:00' } }, null, [{ type: 'create_reminder', config: { title: 'Open today’s planner', category: 'calendar', offsetDays: 0, timeOfDay: '07:05' } }]),
  T('daily-planner-evening-review', 'Evening review invitation', 'Invites you to a gentle evening review each night.', 'daily_planning', 'personal', { type: 'recurring_schedule', config: { cadence: 'daily', timeOfDay: '21:00' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Evening review is ready', route: '/future/evening-review' } }]),
  T('daily-planner-sunday-week', 'Sunday weekly planning reminder', 'Sunday morning reminder to plan the week together.', 'daily_planning', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 0, timeOfDay: '10:00' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Plan our week together', route: '/future/plan-together' } }, { type: 'open_planning_workflow', config: { workflow: 'weekly_review', route: '/future/review' } }], { maxRunsPerDay: 2, maxActionsPerRun: 2 }),
  T('daily-planner-priority-focus', 'Highlight high-priority tasks', 'When a high-priority shared task is created, remind you to make room for it.', 'daily_planning', 'shared', { type: 'task.created', config: {} }, and({ field: 'priority', operator: 'eq', value: 'high' }), [{ type: 'create_reminder', config: { title: 'High-priority task added', category: 'task', offsetDays: 0, timeOfDay: '09:00' } }]),
  T('daily-planner-unfinished-carry', 'Gentle unfinished-task review', 'When a task is completed with others still open, suggest a daily planner check-in.', 'daily_planning', 'shared', { type: 'task.completed', config: {} }, and({ field: 'remainingOpenCount', operator: 'gte', value: 5 }), [{ type: 'add_to_activity_inbox', config: { title: 'A few tasks remain — plan them calmly', route: '/future/planner' } }]),
  // Household (5)
  T('household-weekly-reset', 'Weekly household reset', 'Saturday reminder to run the shared weekly household reset checklist.', 'household', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 6, timeOfDay: '09:00' } }, null, [{ type: 'create_checklist', config: { title: 'Weekly household reset', items: ['Tidy shared rooms', 'Clear surfaces', 'Sort laundry', 'Check pantry basics', 'Review fridge leftovers'] } }]),
  T('household-vacuum-reminder', 'Fortnightly deep clean reminder', 'Reminds you when a cleaning task is completed to schedule the next deep clean.', 'household', 'shared', { type: 'task.completed', config: { category: 'cleaning' } }, null, [{ type: 'create_reminder', config: { title: 'Plan the next deep clean', category: 'household', offsetDays: 7 } }]),
  T('household-plant-watering', 'Plant care reminder', 'When a gardening task completes, creates the next watering reminder.', 'household', 'shared', { type: 'task.completed', config: { category: 'gardening' } }, null, [{ type: 'create_reminder', config: { title: 'Check plants for watering', category: 'household', offsetDays: 3, timeOfDay: '08:00' } }]),
  T('household-low-pantry-staples', 'Pantry low-stock restock', 'When pantry quantity drops to the minimum, adds a reminder to restock.', 'household', 'personal', { type: 'pantry_quantity_updated', config: { belowMinimumOnly: true } }, null, [{ type: 'create_reminder', config: { title: 'Restock a low pantry staple', category: 'shopping', offsetDays: 1 } }]),
  T('household-laundry-routine', 'Laundry day checklist', 'Every Tuesday creates a light laundry checklist.', 'household', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 2, timeOfDay: '08:30' } }, null, [{ type: 'create_checklist', config: { title: 'Laundry day', items: ['Sort colours and whites', 'Run first load', 'Air dry delicates', 'Fold and put away towels'] } }]),
  // Shopping (5)
  T('shopping-weekly-list', 'Weekly grocery list start', 'Friday morning reminder to review the shared grocery list.', 'shopping', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 5, timeOfDay: '17:00' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Review the grocery list for the week', route: '/future/shopping' } }]),
  T('shopping-add-staples-after-shop', 'Restock staples after shopping', 'When a staple item is checked off, suggests adding the next staple.', 'shopping', 'shared', { type: 'shopping_item_completed', config: {} }, and({ field: 'category', operator: 'eq', value: 'pantry' }), [{ type: 'add_to_activity_inbox', config: { title: 'Check pantry staples for next shop', route: '/future/grocery-assistant' } }]),
  T('shopping-check-fridge', 'Check fridge before shopping', 'When an item in dairy is checked off, adds a reminder to check fridge dates.', 'shopping', 'shared', { type: 'shopping_item_completed', config: {} }, and({ field: 'category', operator: 'eq', value: 'dairy' }, { field: 'remainingCount', operator: 'lte', value: 3 }), [{ type: 'create_reminder', config: { title: 'Check fridge dates before next shop', category: 'shopping', offsetDays: 0, timeOfDay: '18:00' } }]),
  T('shopping-load-sunday-list', 'Sunday market list', 'Sunday morning adds a reusable market checklist reminder.', 'shopping', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 0, timeOfDay: '08:00' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Sunday market planning', route: '/future/shopping' } }]),
  T('shopping-monthly-household-supplies', 'Monthly household supplies check', 'Monthly reminder to add cleaning supplies to the list.', 'shopping', 'shared', { type: 'recurring_schedule', config: { cadence: 'monthly', dayOfMonth: 1, timeOfDay: '10:00' } }, null, [{ type: 'add_shopping_item', config: { name: 'Household cleaning supplies', quantity: 1, unit: 'set' } }]),
  // Meal planning (5)
  T('meal-sunday-prep', 'Sunday meal preparation', 'Sunday morning suggests planning weekly meals and prep.', 'meal_planning', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 0, timeOfDay: '11:00' } }, null, [{ type: 'generate_meal_plan_suggestion', config: { days: 7 } }]),
  T('meal-plan-grocery-prompt', 'Meal plan to grocery prompt', 'When a shared dinner is added, suggests checking ingredients for the grocery list.', 'meal_planning', 'shared', { type: 'meal_plan_updated', config: { mealSlot: 'dinner' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Generate groceries from the updated meal plan', route: '/future/grocery-assistant' } }]),
  T('meal-iftar-prep-reminder', 'Iftar preparation reminder', 'When an iftar is planned, adds a reminder 2 hours before a usual evening time.', 'meal_planning', 'shared', { type: 'meal_plan_updated', config: { mealSlot: 'iftar' } }, null, [{ type: 'create_reminder', config: { title: 'Start iftar preparation', category: 'meal', offsetDays: 0, timeOfDay: '16:00' } }]),
  T('meal-suhoor-plan', 'Suhoor planning nudge', 'When a suhoor is added, remind you to prepare a simple make-ahead option.', 'meal_planning', 'shared', { type: 'meal_plan_updated', config: { mealSlot: 'suhoor' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Plan a make-ahead suhoor', route: '/future/meals' } }]),
  T('meal-weekly-recipe-variety', 'Friday new recipe suggestion', 'Suggests a new recipe idea before the weekend.', 'meal_planning', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 5, timeOfDay: '12:00' } }, null, [{ type: 'generate_meal_plan_suggestion', config: { days: 3 } }, { type: 'add_to_activity_inbox', config: { title: 'Weekend meal ideas', route: '/future/meals' } }], { maxActionsPerRun: 2 }),
  // Finances (5)
  T('finance-bill-reminder', 'Shared bill due reminder', 'When a shared bill is due within 3 days, prepares a private reminder.', 'finances', 'shared', { type: 'bill_due_approaching', config: { daysBefore: 3 } }, and({ field: 'sharedVisibility', operator: 'eq', value: true }), [{ type: 'create_reminder', config: { title: 'Shared bill due soon', category: 'bill', offsetDays: 0, timeOfDay: '09:00' } }]),
  T('finance-monthly-budget-review', 'Monthly household budget review', 'Invites you both to a monthly budget review on the last morning of planning.', 'finances', 'shared', { type: 'recurring_schedule', config: { cadence: 'monthly', dayOfMonth: 1, timeOfDay: '10:00' } }, null, [{ type: 'open_planning_workflow', config: { workflow: 'budget_review', route: '/future/budget-review' } }]),
  T('finance-grocery-threshold-note', 'Large grocery expense note', 'When a shared grocery expense passes the threshold, adds a neutral inbox note to check the budget.', 'finances', 'shared', { type: 'expense.shared.recorded', config: { category: 'groceries' } }, and({ field: 'amountMinor', operator: 'gte', value: 50000 }), [{ type: 'add_to_activity_inbox', config: { title: 'Review grocery budget after a larger shop', route: '/future/finances' } }]),
  T('finance-weekly-receipts', 'Weekly receipt tidy', 'Saturday reminder to record any paper receipts.', 'finances', 'personal', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 6, timeOfDay: '18:00' } }, null, [{ type: 'create_reminder', config: { title: 'Record any pending receipts privately', category: 'bill', offsetDays: 0, timeOfDay: '18:30' } }]),
  T('finance-daily-living-summary', 'Daily living expense summary', 'Each evening adds a quiet reminder to review the day’s shared spending.', 'finances', 'shared', { type: 'recurring_schedule', config: { cadence: 'daily', timeOfDay: '20:30' } }, null, [{ type: 'generate_planning_summary', config: { scope: 'daily' } }]),
  // Savings (4)
  T('savings-milestone-quarter', 'Savings 25% celebration suggestion', 'When a shared savings contribution reaches 25%, suggests a small moment of appreciation.', 'savings', 'shared', { type: 'savings_contribution_recorded', config: { milestonePercent: 25 } }, null, [{ type: 'suggest_shared_activity', config: { title: 'Celebrate a savings milestone with tea', durationMinutes: 30, withinDays: 7 } }]),
  T('savings-monthly-review', 'End-of-month savings review', 'Monthly reminder to review savings goals together.', 'savings', 'shared', { type: 'recurring_schedule', config: { cadence: 'monthly', dayOfMonth: 28, timeOfDay: '19:00' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Review our savings goals', route: '/future/savings' } }]),
  T('savings-halfway-note', 'Savings halfway note', 'When a shared savings goal reaches half, adds an encouraging neutral update.', 'savings', 'shared', { type: 'savings_contribution_recorded', config: { milestonePercent: 50 } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'A shared savings goal reached halfway', route: '/future/savings' } }]),
  T('savings-goal-complete-reflection', 'Goal milestone to roadmap update', 'When a milestone completes on a goal, reminds you to review the roadmap.', 'savings', 'shared', { type: 'goal_milestone_completed', config: {} }, null, [{ type: 'create_reminder', config: { title: 'Review our future roadmap after a milestone', category: 'savings', offsetDays: 2, timeOfDay: '10:00' } }]),
  // Travel (4)
  T('travel-trip-packing', 'Trip confirmed packing checklist', 'When a trip is confirmed, creates a shared packing checklist.', 'travel', 'shared', { type: 'trip_confirmed', config: {} }, null, [{ type: 'create_checklist', config: { title: 'Packing checklist', items: ['Check passports or IDs', 'Pack chargers and adapters', 'Prepare travel documents', 'Pack daily essentials', 'Arrange home care while away'] } }]),
  T('travel-budget-draft', 'Trip budget draft', 'When a trip is confirmed, creates a draft recurring expense for travel savings.', 'travel', 'shared', { type: 'trip_confirmed', config: {} }, null, [{ type: 'create_draft_recurring_expense', config: { title: 'Trip savings contribution', amountMinor: 50000, currency: 'USD', frequency: 'monthly', dueInDays: 1 } }]),
  T('travel-week-before-checklist', 'Week-before travel checklist', 'When a trip is confirmed, adds a reminder to plan the packing week.', 'travel', 'shared', { type: 'trip_confirmed', config: {} }, null, [{ type: 'create_task', config: { title: 'Confirm travel documents and bookings', category: 'travel', priority: 'high', dueInDays: 3 } }]),
  T('travel-anniversary-destination', 'Travel inspiration prompt', 'Monthly prompt to save a travel idea without booking anything.', 'travel', 'shared', { type: 'recurring_schedule', config: { cadence: 'monthly', dayOfMonth: 15, timeOfDay: '19:30' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Add a travel idea to Our Dreams', route: '/future/travel' } }]),
  // Celebrations (5)
  T('celebration-anniversary-plan', 'Anniversary planning reminder', 'When an anniversary approaches, reminds you to plan something thoughtful.', 'celebrations', 'shared', { type: 'celebration_approaching', config: { daysBefore: 30, type: 'anniversary' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Plan our anniversary', route: '/future/anniversaries' } }, { type: 'suggest_shared_activity', config: { title: 'Anniversary planning tea', durationMinutes: 45, withinDays: 7 } }], { maxActionsPerRun: 2 }),
  T('celebration-birthday-gift', 'Family birthday gift nudge', 'When a birthday approaches, reminds you to note a gift idea.', 'celebrations', 'shared', { type: 'celebration_approaching', config: { daysBefore: 14, type: 'birthday' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Note a gift idea for an upcoming birthday', route: '/future/gifts' } }]),
  T('celebration-eid-menu', 'Eid menu planning', 'When an Eid celebration approaches, suggests planning the menu.', 'celebrations', 'shared', { type: 'celebration_approaching', config: { daysBefore: 21, type: 'eid' } }, null, [{ type: 'generate_meal_plan_suggestion', config: { days: 1 } }]),
  T('celebration-iftar-gathering', 'Iftar gathering checklist', 'When an iftar gathering approaches, creates a hosting checklist.', 'celebrations', 'shared', { type: 'celebration_approaching', config: { daysBefore: 10, type: 'iftar' } }, null, [{ type: 'create_checklist', config: { title: 'Iftar gathering preparation', items: ['Confirm guest count', 'Plan the menu', 'Check seating and tableware', 'Prepare a shopping list', 'Plan serving times'] } }]),
  T('celebration-family-reunion', 'Family reunion prep', 'When a family reunion approaches, creates a shared preparation task.', 'celebrations', 'shared', { type: 'celebration_approaching', config: { daysBefore: 21, type: 'family_reunion' } }, null, [{ type: 'create_task', config: { title: 'Confirm family reunion details and bring-list', category: 'family', dueInDays: 7 } }]),
  // Home maintenance (5)
  T('maintenance-warranty-reminder', 'Appliance warranty reminder', 'When a household item with a warranty is added, creates a warranty review reminder.', 'home_maintenance', 'personal', { type: 'household_item_added', config: {} }, and({ field: 'warrantyExpiresOn', operator: 'exists', value: true }), [{ type: 'create_reminder', config: { title: 'Review appliance warranty documents', category: 'maintenance', offsetDays: 7 } }]),
  T('maintenance-appliance-schedule', 'New appliance maintenance suggestion', 'When an appliance is added, suggests a maintenance schedule.', 'home_maintenance', 'personal', { type: 'household_item_added', config: {} }, and({ field: 'category', operator: 'in', value: ['appliance', 'electronics', 'hvac'] }), [{ type: 'add_to_activity_inbox', config: { title: 'Consider a maintenance schedule for the new appliance', route: '/future/maintenance' } }]),
  T('maintenance-due-reminder', 'Maintenance due reminder', 'When maintenance is within 5 days, adds a private reminder.', 'home_maintenance', 'shared', { type: 'maintenance_date_approaching', config: { daysBefore: 5 } }, null, [{ type: 'create_reminder', config: { title: 'Home maintenance coming up', category: 'maintenance', offsetDays: 0, timeOfDay: '09:00' } }]),
  T('maintenance-quarterly-hvac', 'Seasonal air filter check', 'Quarterly reminder to check air filters.', 'home_maintenance', 'shared', { type: 'recurring_schedule', config: { cadence: 'monthly', dayOfMonth: 1, timeOfDay: '10:00' } }, null, [{ type: 'create_task', config: { title: 'Check air filters', category: 'household_maintenance', priority: 'normal', dueInDays: 5 } }]),
  T('maintenance-annual-fire-safety', 'Annual safety check reminder', 'Yearly-styled monthly reminder to test smoke alarms safely.', 'home_maintenance', 'shared', { type: 'recurring_schedule', config: { cadence: 'monthly', dayOfMonth: 1, timeOfDay: '12:00' } }, null, [{ type: 'create_reminder', config: { title: 'Check smoke alarm test date', category: 'maintenance', offsetDays: 0, timeOfDay: '12:00' } }]),
  // Family (4)
  T('family-visit-prep', 'Family visit checklist', 'When a visit task is created, prepares a small hosting checklist.', 'family', 'shared', { type: 'task.created', config: { category: 'family' } }, null, [{ type: 'create_checklist', config: { title: 'Family visit preparation', items: ['Confirm arrival time', 'Prepare guest space', 'Plan simple refreshments', 'Note any dietary needs'] } }]),
  T('family-gratitude-weekly', 'Weekly family call reminder', 'Sunday reminder to call or check in with family.', 'family', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 0, timeOfDay: '17:30' } }, null, [{ type: 'create_reminder', config: { title: 'Check in with family', category: 'family', offsetDays: 0, timeOfDay: '18:00' } }]),
  T('family-occasion-monthly', 'Monthly family dates review', 'Monthly reminder to look at upcoming family dates.', 'family', 'shared', { type: 'recurring_schedule', config: { cadence: 'monthly', dayOfMonth: 25, timeOfDay: '19:00' } }, null, [{ type: 'generate_planning_summary', config: { scope: 'monthly' } }]),
  T('family-document-expiry', 'Document renewal reminder', 'When a tracked document approaches expiry, adds a personal reminder.', 'family', 'personal', { type: 'document_expiration_approaching', config: { daysBefore: 30 } }, null, [{ type: 'create_reminder', config: { title: 'Review document renewal', category: 'document', offsetDays: 0, timeOfDay: '10:00' } }]),
  // Shared projects (4)
  T('project-milestone-progress', 'Milestone completion summary', 'When a project milestone completes, suggests updating your project overview.', 'shared_projects', 'shared', { type: 'project_milestone_updated', config: { status: 'done' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'A project milestone is complete — review next steps', route: '/future/projects' } }]),
  T('project-weekly-checkin', 'Weekly project check-in', 'Weekly reminder to review active shared projects.', 'shared_projects', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 1, timeOfDay: '19:00' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Review active projects together', route: '/future/projects' } }]),
  T('project-milestone-next-task', 'Follow-up task for a milestone', 'When a milestone completes, creates a follow-up shared task.', 'shared_projects', 'shared', { type: 'project_milestone_updated', config: { status: 'done' } }, null, [{ type: 'create_task', config: { title: 'Agree the next project milestone', category: 'project', dueInDays: 7 } }]),
  T('project-start-checklist', 'New project kickoff checklist', 'When the first milestone completes, prepares a calm project review checklist.', 'shared_projects', 'shared', { type: 'project_milestone_updated', config: {} }, and({ field: 'progress', operator: 'gte', value: 1 }), [{ type: 'create_checklist', config: { title: 'Project check-in', items: ['Review current milestone', 'Check budget notes', 'List any blockers', 'Plan the next small step'] } }]),
  // Ramadan (7)
  T('ramadan-meal-plan', 'Ramadan weekly meal plan', 'Weekly suggestion to plan suhoor and iftar meals.', 'ramadan', 'shared', { type: 'recurring_schedule', config: { cadence: 'weekly', weekday: 0, timeOfDay: '14:00' } }, null, [{ type: 'generate_meal_plan_suggestion', config: { days: 7 } }]),
  T('ramadan-grocery-prep', 'Ramadan grocery preparation', 'When iftar is planned, prompts generating a grocery list.', 'ramadan', 'shared', { type: 'meal_plan_updated', config: { mealSlot: 'iftar' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Review Ramadan groceries', route: '/future/grocery-assistant' } }]),
  T('ramadan-iftar-prep', 'Ramadan iftar prep reminder', 'Adds a preparation reminder when an iftar meal is planned.', 'ramadan', 'shared', { type: 'meal_plan_updated', config: { mealSlot: 'iftar' } }, null, [{ type: 'create_task', config: { title: 'Prepare iftar components', category: 'cooking', dueInDays: 0 } }], { maxRunsPerDay: 3 }),
  T('ramadan-suhoor-grocery', 'Suhoor staples reminder', 'When suhoor is added, reminds you to check breakfast staples.', 'ramadan', 'shared', { type: 'meal_plan_updated', config: { mealSlot: 'suhoor' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Check suhoor staples in the pantry', route: '/future/pantry' } }]),
  T('ramadan-eid-gifts', 'Eid gift planning', 'When an Eid celebration is approaching, suggests noting gift ideas.', 'ramadan', 'shared', { type: 'celebration_approaching', config: { daysBefore: 21, type: 'eid' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Note Eid gift ideas', route: '/future/gifts' } }]),
  T('ramadan-eid-household', 'Eid home preparation checklist', 'When an Eid celebration is approaching, creates a home preparation checklist.', 'ramadan', 'shared', { type: 'celebration_approaching', config: { daysBefore: 10, type: 'eid' } }, null, [{ type: 'create_checklist', config: { title: 'Eid home preparation', items: ['Plan cleaning days', 'Prepare guest space', 'Check serving dishes', 'Plan the menu', 'Confirm visit times'] } }]),
  T('ramadan-zakat-charity-review', 'Ramadan charity planning review', 'Monthly reminder during preparation season to review your shared charity plan.', 'ramadan', 'shared', { type: 'recurring_schedule', config: { cadence: 'monthly', dayOfMonth: 20, timeOfDay: '20:00' } }, null, [{ type: 'add_to_activity_inbox', config: { title: 'Review our charity planning notes', route: '/future/review' } }]),
];

export const automationTemplateByKey: Record<string, AutomationTemplate> = Object.fromEntries(automationTemplates.map((t) => [t.key, t]));
export const automationTemplateCategories: AutomationTemplateCategory[] = ['daily_planning', 'household', 'shopping', 'meal_planning', 'finances', 'savings', 'travel', 'celebrations', 'home_maintenance', 'family', 'shared_projects', 'ramadan'];

/** Turns a template into an owner-specific editable rule definition (always disabled until user enables). */
export function instantiateAutomationTemplate(template: AutomationTemplate, input: { id: string; ownerId: string; timeZone: string; scope?: AutomationScope }): AutomationRuleDefinition {
  const now = Date.now();
  return {
    id: input.id, ownerId: input.ownerId, scope: input.scope ?? template.scopeSuggestion, name: template.title,
    description: template.description, trigger: template.trigger, conditions: template.conditions, actions: template.actions,
    executionPolicy: { ...defaultExecutionPolicy, ...template.executionPolicy }, timeZone: input.timeZone,
    enabled: false, confirmationRequired: false, version: 1, templateKey: template.key, createdAt: now, updatedAt: now,
  };
}

/** Home Autopilot routine templates (Phase 8.1). Reuses household routines plus extended autopilot areas. */
export interface AutopilotTemplate {
  key: string; title: string; description: string; area: 'cleaning' | 'laundry' | 'groceries' | 'meal_prep' | 'maintenance' | 'bills' | 'pet_care' | 'garden' | 'family_visits' | 'weekend';
  cadence: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'seasonal';
  weekday?: number; suggestedTime: string;
  items: Array<{ title: string; category: string; minutes: number }>;
  automationTemplateKeys: string[];
  seasonal?: 'ramadan' | 'eid' | 'summer' | 'winter' | null;
}

export const autopilotTemplates: AutopilotTemplate[] = [
  { key: 'autopilot-cleaning-weekly', title: 'Weekly home reset', description: 'A shared weekly cleaning rhythm with flexible days.', area: 'cleaning', cadence: 'weekly', weekday: 6, suggestedTime: '09:30', items: [{ title: 'Tidy shared spaces', category: 'cleaning', minutes: 20 }, { title: 'Clean kitchen surfaces', category: 'cleaning', minutes: 20 }, { title: 'Vacuum main rooms', category: 'cleaning', minutes: 25 }], automationTemplateKeys: ['household-weekly-reset'], seasonal: null },
  { key: 'autopilot-laundry', title: 'Laundry rhythm', description: 'Twice-weekly laundry slots that can rotate between you.', area: 'laundry', cadence: 'weekly', weekday: 2, suggestedTime: '08:30', items: [{ title: 'Sort laundry', category: 'laundry', minutes: 10 }, { title: 'Run wash load', category: 'laundry', minutes: 15 }, { title: 'Fold and store', category: 'laundry', minutes: 20 }], automationTemplateKeys: ['household-laundry-routine'], seasonal: null },
  { key: 'autopilot-groceries', title: 'Weekly grocery rhythm', description: 'List review, shopping and putting away.', area: 'groceries', cadence: 'weekly', weekday: 5, suggestedTime: '17:00', items: [{ title: 'Review shared shopping list', category: 'groceries', minutes: 15 }, { title: 'Shop or order groceries', category: 'groceries', minutes: 60 }, { title: 'Put away and update pantry', category: 'groceries', minutes: 20 }], automationTemplateKeys: ['shopping-weekly-list'], seasonal: null },
  { key: 'autopilot-meal-prep', title: 'Weekend meal preparation', description: 'Batch-cook and prep shared meals for the week.', area: 'meal_prep', cadence: 'weekly', weekday: 0, suggestedTime: '11:00', items: [{ title: 'Choose recipes for the week', category: 'cooking', minutes: 15 }, { title: 'Batch cook base ingredients', category: 'cooking', minutes: 60 }, { title: 'Label leftovers and freezer items', category: 'cooking', minutes: 15 }], automationTemplateKeys: ['meal-sunday-prep'], seasonal: null },
  { key: 'autopilot-maintenance-monthly', title: 'Monthly home maintenance check', description: 'A light monthly walk-through of home maintenance.', area: 'maintenance', cadence: 'monthly', suggestedTime: '10:00', items: [{ title: 'Review maintenance schedule', category: 'household_maintenance', minutes: 15 }, { title: 'Test safety devices', category: 'household_maintenance', minutes: 10 }, { title: 'Check filters and batteries', category: 'household_maintenance', minutes: 15 }], automationTemplateKeys: ['maintenance-quarterly-hvac'], seasonal: null },
  { key: 'autopilot-bills-monthly', title: 'Monthly bill and budget check', description: 'Review shared bills and budget categories.', area: 'bills', cadence: 'monthly', suggestedTime: '19:00', items: [{ title: 'Review upcoming shared bills', category: 'bills', minutes: 15 }, { title: 'Check shared budget categories', category: 'bills', minutes: 20 }, { title: 'Record any planned expenses', category: 'bills', minutes: 10 }], automationTemplateKeys: ['finance-monthly-budget-review'], seasonal: null },
  { key: 'autopilot-pet-care', title: 'Pet care routine', description: 'Daily and weekly pet care reminders (no medical advice).', area: 'pet_care', cadence: 'daily', suggestedTime: '08:00', items: [{ title: 'Fresh water and food', category: 'pet_care', minutes: 10 }, { title: 'Clean bowls', category: 'pet_care', minutes: 5 }], automationTemplateKeys: [], seasonal: null },
  { key: 'autopilot-garden', title: 'Balcony and garden care', description: 'Weekly watering and seasonal pruning.', area: 'garden', cadence: 'weekly', weekday: 4, suggestedTime: '08:00', items: [{ title: 'Water plants', category: 'gardening', minutes: 15 }, { title: 'Check leaves and soil', category: 'gardening', minutes: 10 }], automationTemplateKeys: ['household-plant-watering'], seasonal: null },
  { key: 'autopilot-family-visits', title: 'Family visits rhythm', description: 'Monthly planning reminder for family visits and calls.', area: 'family_visits', cadence: 'monthly', suggestedTime: '18:00', items: [{ title: 'Review upcoming family dates', category: 'family', minutes: 10 }, { title: 'Plan a visit or call', category: 'family', minutes: 15 }], automationTemplateKeys: ['family-gratitude-weekly'], seasonal: null },
  { key: 'autopilot-weekend', title: 'Weekend planning rhythm', description: 'A flexible Friday/Saturday reset and together time.', area: 'weekend', cadence: 'weekly', weekday: 5, suggestedTime: '18:30', items: [{ title: 'Plan weekend meals', category: 'cooking', minutes: 15 }, { title: 'Choose a shared activity', category: 'family', minutes: 10 }, { title: 'Review next week’s calendar', category: 'family', minutes: 15 }], automationTemplateKeys: ['daily-planner-sunday-week'], seasonal: null },
  { key: 'autopilot-ramadan-prep', title: 'Ramadan preparation rhythm', description: 'Seasonal preparation for Ramadan groceries, meals and home.', area: 'meal_prep', cadence: 'seasonal', suggestedTime: '14:00', items: [{ title: 'Review Ramadan meal plan', category: 'cooking', minutes: 20 }, { title: 'Check pantry and grocery needs', category: 'groceries', minutes: 20 }, { title: 'Prepare a calm home plan', category: 'cleaning', minutes: 20 }], automationTemplateKeys: ['ramadan-meal-plan', 'ramadan-grocery-prep'], seasonal: 'ramadan' },
  { key: 'autopilot-eid-home', title: 'Eid home preparation', description: 'Seasonal hosting and home preparation without assuming specific customs.', area: 'weekend', cadence: 'seasonal', suggestedTime: '11:00', items: [{ title: 'Plan hosting or visits', category: 'family', minutes: 20 }, { title: 'Review menu and groceries', category: 'cooking', minutes: 20 }, { title: 'Prepare guest space', category: 'cleaning', minutes: 30 }], automationTemplateKeys: ['ramadan-eid-household'], seasonal: 'eid' },
];

export const automationTemplateCounts = (): Record<AutomationTemplateCategory, number> => {
  const counts = Object.fromEntries(automationTemplateCategories.map((c) => [c, 0])) as Record<AutomationTemplateCategory, number>;
  for (const t of automationTemplates) counts[t.category] += 1;
  return counts;
};

export { domainEventTypes, domainEventByType };
