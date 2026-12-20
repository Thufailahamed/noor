/** Our Finances: private by default, integer minor units, exact allocations, budgets, recurring bills, savings, obligations and reports. */
import {
  addRecurringPeriod, amountToDecimalString, computeAllocation, convertWithSnapshot, currencySpec, estimateRecurring, makeRateSnapshot,
  projectSavings, summarizeBudget, type ExchangeRateSnapshot,
} from '@noor-together/life';
import {
  lifeAccountSchema, lifeBudgetCategorySchema, lifeBudgetCreateSchema, lifeBudgetUpdateSchema, lifeExchangeRateSchema,
  lifeFinanceReportQuerySchema, lifeFinancialPreferencesSchema, lifeObligationCreateSchema, lifeObligationPaymentSchema,
  lifeObligationUpdateSchema, lifeRecurringCreateSchema, lifeRecurringPaySchema, lifeRecurringUpdateSchema,
  lifeSavingsContributionSchema, lifeSavingsGoalCreateSchema, lifeSavingsGoalUpdateSchema, lifeSavingsProjectionSchema,
  lifeSettlementSchema, lifeTransactionCreateSchema, lifeTransactionQuerySchema, lifeTransactionUpdateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { addActivity, decimalRate, ensureFinancePrefs, findSyncReceipt, parseJson, todayFor, writeSyncReceipt } from '../lib/life';
import { emitLifeEvent } from '../lib/intelligent-life';
import { register } from '../lib/router';

interface TxRow {
  id: string; couple_id: string; owner_id: string; created_by: string | null; kind: string; amount_minor: number; currency: string;
  occurred_on: string; category: string; description: string; paid_by_user_id: string | null; payment_method_label: string | null;
  visibility: string; receipt_media_id: string | null; account_id: string | null; budget_id: string | null; trip_id: string | null;
  calendar_event_id: string | null; household_item_id: string | null; exchange_rate_snapshot_id: string | null; note: string | null;
  void_of_id: string | null; status: string; split_mode: string | null; created_at: number; updated_at: number; deleted_at: number | null;
  version: number; client_mutation_id: string | null;
}

interface RateRow {
  id: string; base_currency: string; quote_currency: string; rate_numerator: number; rate_denominator: number; source: string;
  provider: string | null; effective_at: number; captured_at: number; note: string | null;
}

function rateDto(r: RateRow) {
  return {
    id: r.id, baseCurrency: r.base_currency, quoteCurrency: r.quote_currency, rateNumerator: r.rate_numerator,
    rateDenominator: r.rate_denominator, rate: decimalRate(r.rate_numerator, r.rate_denominator), source: r.source,
    provider: r.provider, effectiveAt: r.effective_at, capturedAt: r.captured_at,
  };
}

async function rateRow(env: Env, id: string | null): Promise<RateRow | null> {
  if (!id) return null;
  return first<RateRow>(env, 'SELECT * FROM exchange_rate_snapshots WHERE id=?', id);
}

async function transactionDto(env: Env, row: TxRow, userId: string) {
  const [allocations, rate] = await Promise.all([
    all<{ user_id: string; share_minor: number; mode: string; percentage_bp: number | null }>(env, 'SELECT user_id,share_minor,mode,percentage_bp FROM expense_allocations WHERE transaction_id=? ORDER BY user_id', row.id),
    rateRow(env, row.exchange_rate_snapshot_id),
  ]);
  return {
    id: row.id, kind: row.kind, amountMinor: row.amount_minor, currency: row.currency, occurredOn: row.occurred_on,
    category: row.category, description: row.description, paidByUserId: row.paid_by_user_id, paymentMethodLabel: row.payment_method_label,
    visibility: row.visibility, receiptMediaId: row.receipt_media_id, budgetId: row.budget_id, tripId: row.trip_id,
    calendarEventId: row.calendar_event_id, status: row.status, splitMode: row.split_mode,
    allocations: allocations.map((a) => ({ userId: a.user_id, shareMinor: a.share_minor, mode: a.mode, percentageBp: a.percentage_bp })),
    exchangeRateSnapshot: rate ? rateDto(rate) : null, note: row.note, mine: row.owner_id === userId,
    version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

function taxAccess(row: TxRow, userId: string): boolean {
  return row.visibility === 'shared' || row.owner_id === userId;
}

function allocationInputFor(modeInput: { mode: 'equal' | 'percentage' | 'custom' | 'income'; percentages?: number[]; amounts?: number[]; participantIds?: string[] } | undefined, signedTotal: number, userId: string, partnerId: string | null) {
  const members = partnerId ? [userId, partnerId] : [userId];
  const participants = modeInput?.participantIds ?? members;
  if (new Set(participants).size !== participants.length) throw new ApiError(400, 'validation_failed', 'Allocation participants must be unique');
  if (participants.some((p) => !members.includes(p))) throw new ApiError(400, 'validation_failed', 'Allocation participants must be members of your couple space');
  if (!modeInput) return { mode: 'equal' as const, participantIds: participants, shares: computeAllocation(signedTotal, { mode: 'equal', participantCount: participants.length }) };
  if (modeInput.mode === 'income') throw new ApiError(400, 'income_basis_unavailable', 'Income-based splitting requires both spouses to voluntarily provide income information; use equal, percentage or custom allocation.');
  const shares = computeAllocation(signedTotal, {
    mode: modeInput.mode, participantCount: participants.length, percentages: modeInput.percentages, amounts: modeInput.amounts,
  });
  return { mode: modeInput.mode, participantIds: participants, shares };
}

function signedTotalFor(kind: string, amountMinor: number): number {
  return kind === 'refund' ? -amountMinor : amountMinor;
}

export async function createTransactionCore(env: Env, ctx: { userId: string; partnerId: string | null; coupleId: string }, input: z.infer<typeof lifeTransactionCreateSchema>) {
  const { userId, partnerId, coupleId } = ctx;
  if (input.clientMutationId) {
    const dup = await first<TxRow>(env, 'SELECT * FROM financial_transactions WHERE couple_id=? AND client_mutation_id=?', coupleId, input.clientMutationId);
    if (dup) return { transaction: await transactionDto(env, dup, userId), duplicate: true };
  }
  const prefs = await ensureFinancePrefs(env, userId);
  const kind = input.kind ?? 'expense';
  const currency = currencySpec(input.currency ?? prefs.displayCurrency).code;
  const visibility = input.visibility ?? 'private';
  if (input.paidByUserId && input.paidByUserId !== userId && input.paidByUserId !== partnerId) throw new ApiError(400, 'validation_failed', 'That payer is not in your couple space');
  if (input.receiptMediaId) {
    const media = await first<{ owner_id: string }>(env, 'SELECT owner_id FROM media_assets WHERE id=? AND couple_id=?', input.receiptMediaId, coupleId);
    if (!media || media.owner_id !== userId) throw new ApiError(400, 'invalid_media', 'That receipt is not your private media');
  }
  if (input.budgetId) {
    const budget = await first<{ id: string }>(env, 'SELECT id FROM budgets WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility=\'shared\' OR owner_id=?)', input.budgetId, coupleId, userId);
    if (!budget) throw new ApiError(400, 'validation_failed', 'That budget is not available');
  }
  if (input.tripId) {
    const trip = await first<{ id: string }>(env, 'SELECT id FROM trips WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.tripId, coupleId);
    if (!trip) throw new ApiError(400, 'validation_failed', 'That trip is not available');
  }
  if (input.calendarEventId) {
    const event = await first<{ id: string }>(env, 'SELECT id FROM calendar_events WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.calendarEventId, coupleId);
    if (!event) throw new ApiError(400, 'validation_failed', 'That calendar event is not available');
  }
  const rateSnapshotId: string | null = input.exchangeRateSnapshotId ?? null;
  let rateSnapshotRow: RateRow | null = null;
  if (rateSnapshotId) {
    rateSnapshotRow = await first<RateRow>(env, 'SELECT * FROM exchange_rate_snapshots WHERE id=? AND (couple_id=? OR couple_id IS NULL)', rateSnapshotId, coupleId);
    if (!rateSnapshotRow) throw new ApiError(400, 'validation_failed', 'That exchange rate snapshot is not available');
  }
  const signed = signedTotalFor(kind, input.amountMinor);
  const split = visibility === 'shared'
    ? allocationInputFor(input.allocation, signed, userId, partnerId)
    : { mode: 'equal' as const, participantIds: [userId], shares: [signed] };
  const now = Date.now(); const id = uid();
  const occurredOn = input.occurredOn ?? (await todayFor(env, userId, now)).date;
  await run(env, `INSERT INTO financial_transactions (id,couple_id,owner_id,created_by,kind,amount_minor,currency,occurred_on,category,description,paid_by_user_id,payment_method_label,visibility,receipt_media_id,account_id,budget_id,trip_id,calendar_event_id,household_item_id,exchange_rate_snapshot_id,note,status,split_mode,created_at,updated_at,version,client_mutation_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'posted',?,?,?,1,?)`,
    id, coupleId, userId, userId, kind, input.amountMinor, currency, occurredOn, input.category ?? 'other', input.description,
    input.paidByUserId ?? userId, input.paymentMethodLabel ?? null, visibility, input.receiptMediaId ?? null, input.accountId ?? null,
    input.budgetId ?? null, input.tripId ?? null, input.calendarEventId ?? null, input.householdItemId ?? null, rateSnapshotId,
    input.note ?? null, split.mode, now, now, input.clientMutationId ?? null);
  for (let i = 0; i < split.participantIds.length; i++) {
    const participant = split.participantIds[i]!;
    const bp = input.allocation?.mode === 'percentage' && input.allocation.percentages ? input.allocation.percentages[i] ?? null : null;
    await run(env, 'INSERT INTO expense_allocations (id,transaction_id,couple_id,user_id,share_minor,mode,percentage_bp,note,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      uid(), id, coupleId, participant, split.shares[i]!, split.mode, bp, null, now);
  }
  if (input.tripId) await run(env, 'INSERT OR IGNORE INTO trip_expense_links (id,trip_id,couple_id,transaction_id,budget_category,created_at) VALUES (?,?,?,?,?,?)', uid(), input.tripId, coupleId, id, input.category ?? 'other', now);
  await run(env, 'INSERT INTO financial_audit_log (id,couple_id,transaction_id,actor_id,action,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?,?)',
    uid(), coupleId, id, userId, 'create', null, JSON.stringify({ amountMinor: input.amountMinor, currency, kind, visibility, occurredOn }), now);
  if (visibility === 'shared') await publish(env, coupleId, 'expense.shared.created', userId, { transactionId: id });
  if (visibility === 'shared') {
    await emitLifeEvent(env, { type: 'expense.shared.recorded', coupleId, aggregateType: 'financial_transaction', aggregateId: id, actorId: userId, ownerId: userId, scope: 'shared', visibility: 'shared',
      payload: { transactionId: id, amountMinor: Math.abs(input.amountMinor), currency, category: input.category ?? 'other', occurredOn, budgetId: input.budgetId ?? null } });
  }
  await track(env, 'life_finance_transaction_created', userId, coupleId);
  const row = await first<TxRow>(env, 'SELECT * FROM financial_transactions WHERE id=?', id);
  void rateSnapshotRow;
  return { transaction: await transactionDto(env, row!, userId), duplicate: false };
}

interface BudgetRow {
  id: string; couple_id: string; owner_id: string | null; name: string; period_type: string; period_start: string; period_end: string;
  currency: string; visibility: string; rollover: number; alert_enabled: number; created_by: string | null; deleted_at: number | null;
  created_at: number; updated_at: number; version: number;
}

async function budgetActualByCategory(env: Env, coupleId: string, budget: BudgetRow, userId: string): Promise<Record<string, number>> {
  // Shared budgets only ever aggregate explicitly shared transactions. Personal budgets use the owner's visible transactions.
  const sharedOnly = budget.visibility === 'shared';
  // A budget only ever aggregates transactions in its own currency; other currencies are never summed in.
  const rows = sharedOnly
    ? await all<{ category: string; kind: string; amount_minor: number }>(env, "SELECT category,kind,amount_minor FROM financial_transactions WHERE couple_id=? AND deleted_at IS NULL AND status='posted' AND visibility='shared' AND currency=? AND occurred_on>=? AND occurred_on<=?", coupleId, budget.currency, budget.period_start, budget.period_end)
    : await all<{ category: string; kind: string; amount_minor: number }>(env, "SELECT category,kind,amount_minor FROM financial_transactions WHERE couple_id=? AND deleted_at IS NULL AND status='posted' AND (visibility='shared' OR owner_id=?) AND currency=? AND occurred_on>=? AND occurred_on<=?", coupleId, userId, budget.currency, budget.period_start, budget.period_end);
  const out: Record<string, number> = {};
  for (const r of rows) {
    if (r.kind === 'income') continue;
    const delta = r.kind === 'refund' ? -r.amount_minor : r.amount_minor;
    out[r.category] = (out[r.category] ?? 0) + delta;
  }
  return out;
}

async function budgetDto(env: Env, budget: BudgetRow, userId: string, options: { withRollover?: boolean } = {}) {
  const lines = await all<{ category: string; planned_minor: number; rollover_minor: number }>(env, 'SELECT category,planned_minor,rollover_minor FROM budget_categories WHERE budget_id=? ORDER BY category', budget.id);
  const actuals = await budgetActualByCategory(env, budget.couple_id, budget, userId);
  let previousRemaining: Record<string, number> = {};
  if (budget.rollover && options.withRollover !== false) {
    const prev = await first<BudgetRow>(env, 'SELECT * FROM budgets WHERE couple_id=? AND deleted_at IS NULL AND name=? AND visibility=? AND owner_id IS ? AND period_end<? ORDER BY period_end DESC LIMIT 1', budget.couple_id, budget.name, budget.visibility, budget.owner_id, budget.period_start);
    if (prev) {
      const prevDto = await budgetDto(env, prev, userId, { withRollover: false });
      previousRemaining = Object.fromEntries(prevDto.categories.map((c) => [c.category, c.remainingMinor]));
    }
  }
  const categories = lines.map((line) => ({
    category: line.category, plannedMinor: line.planned_minor, actualMinor: actuals[line.category] ?? 0,
    rolloverMinor: line.rollover_minor + (budget.rollover ? (previousRemaining[line.category] ?? 0) : 0),
  }));
  const summary = summarizeBudget(categories, { rollover: Boolean(budget.rollover) });
  const validCategories = new Set(lines.map((l) => l.category));
  for (const [category, actual] of Object.entries(actuals)) {
    if (!validCategories.has(category)) {
      summary.categories.push({ category, plannedMinor: 0, actualMinor: actual, rolloverMinor: 0, remainingMinor: -actual, utilizationBasisPoints: null, overBudget: actual > 0 });
      summary.actualMinor += actual;
      summary.remainingMinor = summary.plannedMinor + summary.rolloverAppliedMinor - summary.actualMinor;
    }
  }
  return {
    id: budget.id, name: budget.name, periodType: budget.period_type, periodStart: budget.period_start, periodEnd: budget.period_end,
    currency: budget.currency, visibility: budget.visibility, rollover: Boolean(budget.rollover), alertEnabled: Boolean(budget.alert_enabled),
    plannedMinor: summary.plannedMinor, actualMinor: summary.actualMinor, remainingMinor: summary.remainingMinor,
    categories: summary.categories, version: budget.version, createdAt: budget.created_at, updatedAt: budget.updated_at,
  };
}

function recurringDto(r: Record<string, unknown>, today: string) {
  const estimate = estimateRecurring(r.amount_minor as number, r.frequency as Parameters<typeof estimateRecurring>[1], (r.custom_days as number | null) ?? undefined);
  const next = r.next_due_date as string;
  return {
    id: r.id, title: r.title, amountMinor: r.amount_minor, currency: r.currency, frequency: r.frequency, customDays: r.custom_days,
    nextDueDate: next, category: r.category, visibility: r.visibility, reminderEnabled: Boolean(r.reminder_enabled),
    responsibleUserId: r.responsible_user_id, notes: r.notes, status: r.status, lastPaidOn: r.last_paid_on,
    estimatedMonthlyMinor: estimate.monthlyMinor, estimatedAnnualMinor: estimate.annualMinor,
    dueSoon: r.status === 'active' && next >= today && next <= addDays(today, 7), overdue: r.status === 'active' && next < today,
    version: r.version, updatedAt: r.updated_at,
  };
}

async function savingsGoalDto(env: Env, row: Record<string, unknown>, userId: string) {
  const contributions = await all<{ id: string; amount_minor: number; currency: string; contributed_on: string; note: string | null; user_id: string | null; created_at: number }>(env,
    'SELECT id,amount_minor,currency,contributed_on,note,user_id,created_at FROM savings_contributions WHERE goal_id=? AND reversed_at IS NULL ORDER BY contributed_on DESC, created_at DESC LIMIT 200', row.id);
  const target = row.target_minor as number; const saved = row.saved_minor as number;
  return {
    id: row.id, goalId: row.goal_id, name: (row.name as string | null) ?? 'Savings goal', targetMinor: target, savedMinor: saved,
    currency: row.currency, targetDate: row.target_date, plannedMonthlyMinor: row.planned_monthly_minor,
    illustrationKey: (row.illustration_key as string) || 'jar', visibility: row.visibility, status: row.status, notes: row.notes,
    ownerId: row.owner_id, mine: row.owner_id === userId,
    progressBasisPoints: target > 0 ? Math.max(0, Math.round((saved * 10_000) / target)) : 0,
    contributions: contributions.map((c) => ({ id: c.id, amountMinor: c.amount_minor, currency: c.currency, contributedOn: c.contributed_on, note: c.note, userId: c.user_id, createdAt: c.created_at })),
    version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function loadSavingsGoal(env: Env, id: string, coupleId: string, userId: string) {
  const row = await first<Record<string, unknown>>(env, "SELECT * FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", id, coupleId, userId);
  if (!row) throw notFound();
  return row;
}

export function lifeFinanceRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Preferences & overview ------ */
  register(app, { method: 'get', path: '/life/finances/preferences', summary: 'Your display, reporting currency and number formatting preferences', auth: 'user' }, requireUser, async (c) => c.json(await ensureFinancePrefs(c.env, c.get('userId'))));

  register(app, { method: 'patch', path: '/life/finances/preferences', summary: 'Update your own financial display currency preferences', auth: 'user', body: lifeFinancialPreferencesSchema }, requireUser, async (c) => {
    const input = await readBody(c, lifeFinancialPreferencesSchema);
    const current = await ensureFinancePrefs(c.env, c.get('userId'));
    await run(c.env, `INSERT INTO life_financial_preferences (user_id,display_currency,reporting_currency,locale,hide_amounts,updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET display_currency=excluded.display_currency, reporting_currency=excluded.reporting_currency, locale=excluded.locale, hide_amounts=excluded.hide_amounts, updated_at=excluded.updated_at`,
      c.get('userId'), input.displayCurrency ?? current.displayCurrency, input.reportingCurrency ?? current.reportingCurrency,
      input.locale ?? current.locale, input.hideAmounts === undefined ? (current.hideAmounts ? 1 : 0) : input.hideAmounts ? 1 : 0, Date.now());
    return c.json(await ensureFinancePrefs(c.env, c.get('userId')));
  });

  register(app, { method: 'get', path: '/life/finances/overview', summary: 'Private-by-default financial overview with monthly summary, budgets, recurring bills and savings highlights', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const q = validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional(), tripId: z.string().max(80).optional() }), c.req.query());
    const prefs = await ensureFinancePrefs(env, userId);
    const { date: today } = await todayFor(env, userId);
    const month = q.month ?? today.slice(0, 7);
    const [y, m] = month.split('-').map(Number) as [number, number];
    const start = `${month}-01`;
    const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const txs = await all<TxRow>(env, "SELECT * FROM financial_transactions WHERE couple_id=? AND deleted_at IS NULL AND status='posted' AND (visibility='shared' OR owner_id=?) AND occurred_on>=? AND occurred_on<=?", coupleId, userId, start, end);
    // Totals are for the display currency only. Other currencies are reported as excluded, never summed in.
    const displayTxs = txs.filter((t) => t.currency === prefs.displayCurrency);
    const otherCurrencies = [...new Set(txs.filter((t) => t.currency !== prefs.displayCurrency).map((t) => t.currency))].sort();
    let income = 0; let expense = 0; let sharedExpense = 0;
    const cats: Record<string, number> = {};
    for (const t of displayTxs) {
      if (t.kind === 'income') income += t.amount_minor;
      else if (t.kind === 'refund') { expense -= t.amount_minor; cats[t.category] = (cats[t.category] ?? 0) - t.amount_minor; }
      else { expense += t.amount_minor; cats[t.category] = (cats[t.category] ?? 0) + t.amount_minor; if (t.visibility === 'shared') sharedExpense += t.amount_minor; }
    }
    const totalCat = Object.values(cats).reduce((a, b) => a + b, 0);
    const budgetRows = await all<BudgetRow>(env, "SELECT * FROM budgets WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) AND period_start<=? AND period_end>=? ORDER BY period_start DESC", coupleId, userId, end, start);
    const savingsRows = await all<Record<string, unknown>>(env, "SELECT * FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) AND status IN ('active','achieved') ORDER BY updated_at DESC LIMIT 10", coupleId, userId);
    const recurringRows = await all<Record<string, unknown>>(env, "SELECT * FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY next_due_date LIMIT 100", coupleId, userId);
    const privateCount = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM financial_transactions WHERE couple_id=? AND owner_id=? AND visibility='private' AND deleted_at IS NULL", coupleId, userId);
    const sharedCount = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM financial_transactions WHERE couple_id=? AND visibility='shared' AND deleted_at IS NULL", coupleId);
    return c.json({
      preferences: prefs, privateCount: privateCount?.n ?? 0, sharedCount: sharedCount?.n ?? 0,
      month, monthly: { incomeMinor: income, expenseMinor: Math.max(0, expense), sharedExpenseMinor: sharedExpense, currency: prefs.displayCurrency, otherCurrencies, excludedTransactionCount: txs.length - displayTxs.length },
      budgets: await Promise.all(budgetRows.map((b) => budgetDto(env, b, userId))),
      savingsGoals: await Promise.all(savingsRows.map((r) => savingsGoalDto(env, r, userId))),
      recurring: recurringRows.map((r) => recurringDto(r, today)),
      categories: Object.entries(cats).filter(([, amount]) => amount !== 0).sort((a, b) => b[1] - a[1]).map(([category, amountMinor]) => ({ category, amountMinor, percentBasisPoints: totalCat > 0 ? Math.round((amountMinor * 10_000) / totalCat) : 0 })),
      upcomingBills: recurringRows.filter((r) => r.status === 'active' && (r.next_due_date as string) <= addDays(today, 30)).slice(0, 8).map((r) => recurringDto(r, today)),
      privacyNotice: 'Personal income, transactions, accounts, savings and debts stay private unless you explicitly share them. Shared totals never include your spouse\'s private records.',
    });
  });

  /* ---------------------------------------------------------------- Accounts ------ */
  register(app, { method: 'get', path: '/life/finances/accounts', summary: 'Manual financial accounts you own or that are explicitly shared', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM financial_accounts WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY archived, created_at", c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind, currency: r.currency, openingBalanceMinor: r.opening_balance_minor, visibility: r.visibility, archived: Boolean(r.archived), updatedAt: r.updated_at })) });
  });

  register(app, { method: 'post', path: '/life/finances/accounts', summary: 'Create a manual account (not connected to any bank)', auth: 'couple', body: lifeAccountSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeAccountSchema);
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO financial_accounts (id,couple_id,owner_id,name,kind,currency,opening_balance_minor,visibility,archived,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,0,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.name, input.kind ?? 'cash', input.currency ?? (await ensureFinancePrefs(c.env, c.get('userId'))).displayCurrency, input.openingBalanceMinor ?? 0, input.visibility ?? 'private', now, now);
    return c.json({ id, name: input.name, kind: input.kind ?? 'cash', currency: input.currency ?? 'USD', openingBalanceMinor: input.openingBalanceMinor ?? 0, visibility: input.visibility ?? 'private', archived: false, updatedAt: now }, 201);
  });

  register(app, { method: 'patch', path: '/life/finances/accounts/:id', summary: 'Edit your manual account', auth: 'couple', body: lifeAccountSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeAccountSchema.partial());
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM financial_accounts WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE financial_accounts SET name=?, kind=?, currency=?, opening_balance_minor=?, visibility=?, updated_at=? WHERE id=?',
      input.name ?? row.name, input.kind ?? row.kind, input.currency ?? row.currency, input.openingBalanceMinor ?? row.opening_balance_minor, input.visibility ?? row.visibility, Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Transactions ------ */
  register(app, { method: 'get', path: '/life/finances/transactions', summary: 'List authorized transactions. Private transactions of your spouse are never returned.', auth: 'couple', body: undefined }, requireUser, requireCouple(), async (c) => {
    const q = validate(lifeTransactionQuerySchema, c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(visibility='shared' OR owner_id=?)"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.visibility === 'private') { where.push("visibility='private'"); }
    else if (q.visibility === 'shared') { where.push("visibility='shared'"); }
    if (q.from) { where.push('occurred_on>=?'); args.push(q.from); }
    if (q.to) { where.push('occurred_on<=?'); args.push(q.to); }
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.kind) { where.push('kind=?'); args.push(q.kind); }
    if (q.budgetId) { where.push('budget_id=?'); args.push(q.budgetId); }
    if (q.tripId) { where.push('trip_id=?'); args.push(q.tripId); }
    if (q.q) { where.push('(description LIKE ? OR COALESCE(note,\'\') LIKE ? OR category LIKE ?)'); args.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`); }
    const offset = q.cursor ?? 0;
    const rows = await all<TxRow>(c.env, `SELECT * FROM financial_transactions WHERE ${where.join(' AND ')} ORDER BY occurred_on DESC, created_at DESC LIMIT ? OFFSET ?`, ...args, q.limit, offset);
    const total = await first<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM financial_transactions WHERE ${where.join(' AND ')}`, ...args);
    return c.json({ items: await Promise.all(rows.map((r) => transactionDto(c.env, r, c.get('userId')))), nextCursor: offset + rows.length < (total?.n ?? 0) && rows.length === q.limit ? String(offset + rows.length) : null, total: total?.n ?? 0 });
  });

  register(app, { method: 'post', path: '/life/finances/transactions', summary: 'Record a private or explicitly shared income, expense, refund or adjustment with exact integer arithmetic', auth: 'couple', body: lifeTransactionCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTransactionCreateSchema);
    const result = await createTransactionCore(c.env, { userId: c.get('userId'), partnerId: c.get('partnerId'), coupleId: c.get('coupleId') }, input);
    return c.json(result, result.duplicate ? 200 : 201);
  });

  register(app, { method: 'get', path: '/life/finances/transactions/:id', summary: 'One authorized transaction with allocation breakdown and rate snapshot', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<TxRow>(c.env, 'SELECT * FROM financial_transactions WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || !taxAccess(row, c.get('userId'))) throw notFound();
    return c.json({ transaction: await transactionDto(c.env, row, c.get('userId')) });
  });

  register(app, { method: 'patch', path: '/life/finances/transactions/:id', summary: 'Edit a transaction with version checking and audit history', auth: 'couple', body: lifeTransactionUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTransactionUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await first<TxRow>(env, 'SELECT * FROM financial_transactions WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row || !taxAccess(row, userId)) throw notFound();
    if (row.visibility === 'private' && row.owner_id !== userId) throw notFound();
    if (row.visibility === 'shared' && row.owner_id !== userId && input.visibility === 'private') throw new ApiError(403, 'forbidden', 'Only the owner can make a shared record private again');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This transaction changed on another device');
    const kind = input.kind ?? row.kind;
    const amount = input.amountMinor ?? row.amount_minor;
    const visibility = input.visibility ?? row.visibility;
    // Relabelling currency without conversion silently corrupts the amount's meaning. Forbid it.
    if (input.currency !== undefined && input.currency !== row.currency) throw new ApiError(400, 'validation_failed', 'Currency cannot be changed on an existing transaction. Record a new transaction in the other currency instead.');
    const currency = input.currency ?? row.currency;
    const now = Date.now();
    let allocationUpdate: { mode: string; participants: string[]; shares: number[]; percentages?: number[] } | null = null;
    if (input.allocation || amount !== row.amount_minor || kind !== row.kind) {
      const signed = signedTotalFor(kind, amount);
      const split = allocationInputFor(input.allocation ?? (row.split_mode && ['equal', 'percentage', 'custom'].includes(row.split_mode) ? { mode: row.split_mode as 'equal' | 'percentage' | 'custom' } : undefined), signed, row.owner_id, c.get('partnerId'));
      const oldAllocations = await all<{ user_id: string; percentage_bp: number | null }>(env, 'SELECT user_id,percentage_bp FROM expense_allocations WHERE transaction_id=? ORDER BY user_id', id);
      let percentages: number[] | undefined;
      if ((input.allocation?.mode ?? row.split_mode) === 'percentage' && oldAllocations.every((a) => a.percentage_bp !== null) && oldAllocations.length === split.participantIds.length) {
        // Preserve stored percentages when the amount changes and no new percentages were supplied.
        const sameSet = oldAllocations.every((a) => split.participantIds.includes(a.user_id));
        if (sameSet && !input.allocation?.percentages) percentages = oldAllocations.map((a) => a.percentage_bp!);
      }
      if (visibility === 'shared') {
        const recomputed = percentages ? computeAllocation(signed, { mode: 'percentage', participantCount: split.participantIds.length, percentages }) : split.shares;
        allocationUpdate = { mode: split.mode, participants: split.participantIds, shares: recomputed, percentages };
      } else {
        allocationUpdate = { mode: split.mode, participants: [row.owner_id], shares: [signed] };
      }
    }
    await run(env, `UPDATE financial_transactions SET kind=?, amount_minor=?, currency=?, occurred_on=?, category=?, description=?, paid_by_user_id=?, payment_method_label=?, visibility=?, receipt_media_id=?, account_id=?, budget_id=?, trip_id=?, calendar_event_id=?, household_item_id=?, exchange_rate_snapshot_id=?, note=?, split_mode=?, updated_at=?, version=version+1 WHERE id=?`,
      kind, amount, currency, input.occurredOn ?? row.occurred_on, input.category ?? row.category, input.description ?? row.description,
      input.paidByUserId !== undefined ? input.paidByUserId : row.paid_by_user_id, input.paymentMethodLabel !== undefined ? input.paymentMethodLabel : row.payment_method_label,
      visibility, input.receiptMediaId !== undefined ? input.receiptMediaId : row.receipt_media_id, input.accountId !== undefined ? input.accountId : row.account_id,
      input.budgetId !== undefined ? input.budgetId : row.budget_id, input.tripId !== undefined ? input.tripId : row.trip_id,
      input.calendarEventId !== undefined ? input.calendarEventId : row.calendar_event_id, input.householdItemId !== undefined ? input.householdItemId : row.household_item_id,
      input.exchangeRateSnapshotId !== undefined ? input.exchangeRateSnapshotId : row.exchange_rate_snapshot_id,
      input.note !== undefined ? input.note : row.note, allocationUpdate?.mode ?? row.split_mode, now, id);
    if (allocationUpdate) {
      await run(env, 'DELETE FROM expense_allocations WHERE transaction_id=?', id);
      for (let i = 0; i < allocationUpdate.participants.length; i++) {
        await run(env, 'INSERT INTO expense_allocations (id,transaction_id,couple_id,user_id,share_minor,mode,percentage_bp,note,created_at) VALUES (?,?,?,?,?,?,?,NULL,?)',
          uid(), id, c.get('coupleId'), allocationUpdate.participants[i]!, allocationUpdate.shares[i]!, allocationUpdate.mode, allocationUpdate.percentages?.[i] ?? null, now);
      }
    }
    await run(env, 'INSERT INTO financial_audit_log (id,couple_id,transaction_id,actor_id,action,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?,?)',
      uid(), c.get('coupleId'), id, userId, 'update', JSON.stringify({ amountMinor: row.amount_minor, currency: row.currency, kind: row.kind, visibility: row.visibility }), JSON.stringify({ amountMinor: amount, currency, kind, visibility }), now);
    if (visibility === 'shared' || row.visibility === 'shared') await publish(env, c.get('coupleId'), 'budget.updated', userId, { transactionId: id });
    const fresh = await first<TxRow>(env, 'SELECT * FROM financial_transactions WHERE id=?', id);
    return c.json({ transaction: await transactionDto(env, fresh!, userId) });
  });

  register(app, { method: 'delete', path: '/life/finances/transactions/:id', summary: 'Delete an owned transaction and keep an audit trail (shared records require ownership)', auth: 'couple', body: z.object({ confirm: z.literal('DELETE') }) }, requireUser, requireCouple(), async (c) => {
    await readBody(c, z.object({ confirm: z.literal('DELETE') }));
    const env = c.env; const id = c.req.param('id')!; const userId = c.get('userId');
    const row = await first<TxRow>(env, 'SELECT * FROM financial_transactions WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row || !taxAccess(row, userId)) throw notFound();
    if (row.visibility === 'shared' && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can delete a shared record. You can record an adjustment instead.');
    const now = Date.now();
    await run(env, "UPDATE financial_transactions SET deleted_at=?, status='voided', updated_at=?, version=version+1 WHERE id=?", now, now, id);
    await run(env, 'INSERT INTO financial_audit_log (id,couple_id,transaction_id,actor_id,action,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?,?)',
      uid(), c.get('coupleId'), id, userId, 'delete', JSON.stringify({ amountMinor: row.amount_minor, description: row.description, visibility: row.visibility }), null, now);
    if (row.visibility === 'shared') await publish(env, c.get('coupleId'), 'budget.updated', userId, { transactionId: id, deleted: true });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Settlements ------ */
  register(app, { method: 'get', path: '/life/finances/settlements', summary: 'Voluntary settlement records (not payments and not enforceable debts)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM expense_settlements WHERE couple_id=? ORDER BY occurred_on DESC, created_at DESC LIMIT 100', c.get('coupleId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, fromUserId: r.from_user_id, toUserId: r.to_user_id, transactionId: r.transaction_id, amountMinor: r.amount_minor, currency: r.currency, occurredOn: r.occurred_on, note: r.note, createdAt: r.created_at })) });
  });

  register(app, { method: 'post', path: '/life/finances/settlements', summary: 'Record a voluntary settlement between spouses. No money is moved.', auth: 'couple', body: lifeSettlementSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeSettlementSchema);
    const members = [c.get('userId'), c.get('partnerId')].filter(Boolean) as string[];
    if (!members.includes(input.fromUserId) || !members.includes(input.toUserId) || input.fromUserId === input.toUserId) throw new ApiError(400, 'validation_failed', 'Settlement must be between you and your spouse');
    if (input.transactionId) {
      const tx = await first<{ id: string; visibility: string; currency: string }>(c.env, 'SELECT id,visibility,currency FROM financial_transactions WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.transactionId, c.get('coupleId'));
      if (!tx || tx.visibility !== 'shared') throw new ApiError(400, 'validation_failed', 'You can only link a shared transaction');
      if (tx.currency !== (input.currency ?? tx.currency)) throw new ApiError(400, 'validation_failed', 'Currency must match the linked transaction');
    }
    const id = uid(); const now = Date.now();
    const occurredOn = input.occurredOn ?? (await todayFor(c.env, c.get('userId'))).date;
    await run(c.env, 'INSERT INTO expense_settlements (id,couple_id,from_user_id,to_user_id,transaction_id,amount_minor,currency,occurred_on,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), input.fromUserId, input.toUserId, input.transactionId ?? null, input.amountMinor, input.currency ?? (await ensureFinancePrefs(c.env, c.get('userId'))).displayCurrency, occurredOn, input.note ?? null, c.get('userId'), now);
    return c.json({ id, fromUserId: input.fromUserId, toUserId: input.toUserId, transactionId: input.transactionId ?? null, amountMinor: input.amountMinor, currency: input.currency ?? 'USD', occurredOn, note: input.note ?? null, createdAt: now }, 201);
  });

  /* ---------------------------------------------------------------- Budgets ------ */
  register(app, { method: 'get', path: '/life/budgets', summary: 'Monthly and custom budgets with authorized planned vs actual summaries', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ from: z.string().max(10).optional(), to: z.string().max(10).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(visibility='shared' OR owner_id=?)"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.from) { where.push('period_end>=?'); args.push(q.from); }
    if (q.to) { where.push('period_start<=?'); args.push(q.to); }
    const rows = await all<BudgetRow>(c.env, `SELECT * FROM budgets WHERE ${where.join(' AND ')} ORDER BY period_start DESC, created_at DESC LIMIT 100`, ...args);
    return c.json({ items: await Promise.all(rows.map((r) => budgetDto(c.env, r, c.get('userId')))) });
  });

  register(app, { method: 'post', path: '/life/budgets', summary: 'Create a shared household or personal budget with planned categories', auth: 'couple', body: lifeBudgetCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeBudgetCreateSchema);
    const env = c.env; const userId = c.get('userId'); const now = Date.now(); const id = uid();
    const visibility = input.visibility ?? 'shared';
    await run(env, `INSERT INTO budgets (id,couple_id,owner_id,name,period_type,period_start,period_end,currency,visibility,rollover,alert_enabled,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, c.get('coupleId'), userId, input.name, input.periodType ?? 'monthly', input.periodStart, input.periodEnd,
      input.currency ?? (await ensureFinancePrefs(env, userId)).displayCurrency, visibility, input.rollover ? 1 : 0, input.alertEnabled === false ? 0 : 1, userId, now, now);
    for (const line of input.categories ?? []) {
      await run(env, 'INSERT INTO budget_categories (id,budget_id,couple_id,category,planned_minor,rollover_minor,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
        uid(), id, c.get('coupleId'), line.category, line.plannedMinor, line.rolloverMinor ?? 0, now, now);
    }
    const row = (await first<BudgetRow>(env, 'SELECT * FROM budgets WHERE id=?', id))!;
    if (visibility === 'shared') await publish(env, c.get('coupleId'), 'budget.updated', userId, { budgetId: id });
    return c.json(await budgetDto(env, row, userId), 201);
  });

  register(app, { method: 'get', path: '/life/budgets/:id', summary: 'Budget detail with category breakdown and clear calculations', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<BudgetRow>(c.env, "SELECT * FROM budgets WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    return c.json(await budgetDto(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/life/budgets/:id', summary: 'Edit budget settings (owner or shared budget member)', auth: 'couple', body: lifeBudgetUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeBudgetUpdateSchema);
    const row = await first<BudgetRow>(c.env, "SELECT * FROM budgets WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This budget changed on another device');
    if (input.currency !== undefined && input.currency !== row.currency) throw new ApiError(400, 'validation_failed', 'Currency cannot be changed on an existing budget. Create a new budget in the other currency instead.');
    await run(c.env, 'UPDATE budgets SET name=?, period_start=?, period_end=?, currency=?, rollover=?, alert_enabled=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? row.name, input.periodStart ?? row.period_start, input.periodEnd ?? row.period_end, input.currency ?? row.currency,
      input.rollover === undefined ? row.rollover : input.rollover ? 1 : 0, input.alertEnabled === undefined ? row.alert_enabled : input.alertEnabled ? 1 : 0, Date.now(), row.id);
    if (row.visibility === 'shared') await publish(c.env, c.get('coupleId'), 'budget.updated', c.get('userId'), { budgetId: row.id });
    const fresh = (await first<BudgetRow>(c.env, 'SELECT * FROM budgets WHERE id=?', row.id))!;
    return c.json(await budgetDto(c.env, fresh, c.get('userId')));
  });

  register(app, { method: 'put', path: '/life/budgets/:id/categories/:category', summary: 'Set a planned category amount on a budget', auth: 'couple', body: lifeBudgetCategorySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeBudgetCategorySchema);
    const row = await first<BudgetRow>(c.env, "SELECT * FROM budgets WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (input.category !== c.req.param('category')) throw new ApiError(400, 'validation_failed', 'Category in the path and body must match');
    const now = Date.now();
    await run(c.env, `INSERT INTO budget_categories (id,budget_id,couple_id,category,planned_minor,rollover_minor,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(budget_id,category) DO UPDATE SET planned_minor=excluded.planned_minor, rollover_minor=excluded.rollover_minor, updated_at=excluded.updated_at`,
      uid(), row.id, c.get('coupleId'), input.category, input.plannedMinor, input.rolloverMinor ?? 0, now, now);
    await run(c.env, 'UPDATE budgets SET updated_at=?, version=version+1 WHERE id=?', now, row.id);
    if (row.visibility === 'shared') await publish(c.env, c.get('coupleId'), 'budget.updated', c.get('userId'), { budgetId: row.id });
    const fresh = (await first<BudgetRow>(c.env, 'SELECT * FROM budgets WHERE id=?', row.id))!;
    return c.json(await budgetDto(c.env, fresh, c.get('userId')));
  });

  register(app, { method: 'delete', path: '/life/budgets/:id', summary: 'Archive a budget you own', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ owner_id: string }>(c.env, 'SELECT owner_id FROM budgets WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the budget owner can delete it');
    await run(c.env, 'UPDATE budgets SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Recurring bills & subscriptions ------ */
  register(app, { method: 'get', path: '/life/recurring', summary: 'Recurring bills and subscriptions with monthly/annual estimates. Never auto-marks bills paid.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY next_due_date LIMIT 200", c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => recurringDto(r, today)), notice: 'Estimated costs are projections from the entered amount and frequency. A bill is only paid after you confirm it.' });
  });

  register(app, { method: 'post', path: '/life/recurring', summary: 'Create a recurring bill or subscription', auth: 'couple', body: lifeRecurringCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRecurringCreateSchema);
    const frequency = input.frequency ?? 'monthly';
    if (frequency === 'custom_days' && !input.customDays) throw new ApiError(400, 'validation_failed', 'Enter a custom interval in days');
    if (input.responsibleUserId && input.responsibleUserId !== c.get('userId') && input.responsibleUserId !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO recurring_expenses (id,couple_id,owner_id,title,amount_minor,currency,frequency,custom_days,next_due_date,category,visibility,reminder_enabled,responsible_user_id,notes,status,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?)`,
      id, c.get('coupleId'), c.get('userId'), input.title, input.amountMinor, input.currency ?? (await ensureFinancePrefs(c.env, c.get('userId'))).displayCurrency,
      frequency, input.customDays ?? null, input.nextDueDate, input.category ?? 'other', input.visibility ?? 'private', input.reminderEnabled === false ? 0 : 1,
      input.responsibleUserId ?? null, input.notes ?? null, c.get('userId'), now, now);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM recurring_expenses WHERE id=?', id);
    const { date: today } = await todayFor(c.env, c.get('userId'));
    if (row!.visibility === 'shared') await publish(c.env, c.get('coupleId'), 'recurring.expense.updated', c.get('userId'), { recurringId: id });
    return c.json(recurringDto(row!, today), 201);
  });

  register(app, { method: 'patch', path: '/life/recurring/:id', summary: 'Edit, pause or archive a recurring expense', auth: 'couple', body: lifeRecurringUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRecurringUpdateSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, "SELECT * FROM recurring_expenses WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can edit this recurring expense');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This recurring expense changed on another device');
    await run(c.env, `UPDATE recurring_expenses SET title=?, amount_minor=?, currency=?, frequency=?, custom_days=?, next_due_date=?, category=?, visibility=?, reminder_enabled=?, responsible_user_id=?, notes=?, status=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.amountMinor ?? row.amount_minor, input.currency ?? row.currency, input.frequency ?? row.frequency,
      input.customDays !== undefined ? input.customDays : row.custom_days, input.nextDueDate ?? row.next_due_date, input.category ?? row.category,
      input.visibility ?? row.visibility, input.reminderEnabled === undefined ? row.reminder_enabled : input.reminderEnabled ? 1 : 0,
      input.responsibleUserId !== undefined ? input.responsibleUserId : row.responsible_user_id, input.notes !== undefined ? input.notes : row.notes,
      input.status ?? row.status, Date.now(), id);
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM recurring_expenses WHERE id=?', id);
    const { date: today } = await todayFor(c.env, c.get('userId'));
    if (fresh!.visibility === 'shared' || row.visibility === 'shared') await publish(c.env, c.get('coupleId'), 'recurring.expense.updated', c.get('userId'), { recurringId: id });
    return c.json(recurringDto(fresh!, today));
  });

  register(app, { method: 'post', path: '/life/recurring/:id/pay', summary: 'Manually confirm a bill payment. Duplicate confirmations for the same due date are rejected unless idempotent.', auth: 'couple', body: lifeRecurringPaySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRecurringPaySchema);
    const env = c.env; const id = c.req.param('id')!; const userId = c.get('userId');
    const row = await first<Record<string, unknown>>(env, "SELECT * FROM recurring_expenses WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", id, c.get('coupleId'), userId);
    if (!row) throw notFound();
    if (input.clientMutationId) {
      const receipt = await findSyncReceipt(env, c.get('coupleId'), input.clientMutationId);
      if (receipt) {
        const payment = await first<Record<string, unknown>>(env, 'SELECT * FROM recurring_expense_payments WHERE id=?', receipt.entity_id);
        if (payment) return c.json({ payment: mapRecurringPayment(payment), recurring: recurringDto((await first<Record<string, unknown>>(env, 'SELECT * FROM recurring_expenses WHERE id=?', id))!, (await todayFor(env, userId)).date), duplicate: true }, 200);
      }
    }
    const dueDate = input.dueDate ?? (row.next_due_date as string);
    const existing = await first<{ id: string }>(env, 'SELECT id FROM recurring_expense_payments WHERE recurring_id=? AND due_date=?', id, dueDate);
    if (existing) throw new ApiError(409, 'already_paid', 'This due date is already recorded as paid');
    const { date: today } = await todayFor(env, userId);
    const paidOn = input.paidOn ?? today;
    const amount = input.amountMinor ?? (row.amount_minor as number);
    const currency = row.currency as string;
    const paymentId = uid(); const now = Date.now();
    let transactionId: string | null = null;
    if (input.createTransaction) {
      const created = await createTransactionCore(env, { userId, partnerId: c.get('partnerId'), coupleId: c.get('coupleId') }, {
        kind: 'expense', amountMinor: amount, currency: currency as never, occurredOn: paidOn, category: row.category as string,
        description: row.title as string, paidByUserId: userId, visibility: row.visibility === 'shared' ? 'shared' : 'private',
        note: `Recurring payment confirmed for ${dueDate}`, clientMutationId: input.clientMutationId ? `${input.clientMutationId}-tx` : undefined,
      });
      transactionId = created.transaction.id;
    }
    await run(env, 'INSERT INTO recurring_expense_payments (id,recurring_id,couple_id,due_date,paid_on,amount_minor,currency,paid_by,transaction_id,note,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      paymentId, id, c.get('coupleId'), dueDate, paidOn, amount, currency, userId, transactionId, input.note ?? null, now);
    const nextDue = addRecurringPeriod(dueDate, row.frequency as Parameters<typeof addRecurringPeriod>[1], 1, (row.custom_days as number | null) ?? undefined);
    await run(env, 'UPDATE recurring_expenses SET next_due_date=?, last_paid_on=?, last_paid_by=?, updated_at=?, version=version+1 WHERE id=?', nextDue, paidOn, userId, now, id);
    if (input.clientMutationId) await writeSyncReceipt(env, c.get('coupleId'), userId, input.clientMutationId, 'recurring_payment', paymentId, 'created');
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM recurring_expenses WHERE id=?', id);
    if (fresh!.visibility === 'shared') await publish(env, c.get('coupleId'), 'recurring.expense.updated', userId, { recurringId: id, paid: true });
    const payment = await first<Record<string, unknown>>(env, 'SELECT * FROM recurring_expense_payments WHERE id=?', paymentId);
    return c.json({ payment: mapRecurringPayment(payment!), recurring: recurringDto(fresh!, today), transactionId, duplicate: false }, 201);
  });

  /* ---------------------------------------------------------------- Savings goals ------ */
  register(app, { method: 'get', path: '/life/savings-goals', summary: 'Private and explicitly shared savings goals with contribution history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY status='achieved', updated_at DESC LIMIT 100", c.get('coupleId'), c.get('userId'));
    return c.json({ items: await Promise.all(rows.map((r) => savingsGoalDto(c.env, r, c.get('userId')))), notice: 'Savings progress reflects only amounts you manually record. NOOR Together does not hold, transfer or invest money.' });
  });

  register(app, { method: 'post', path: '/life/savings-goals', summary: 'Create a savings goal with a visual skin, currency, target and optional planned monthly contribution', auth: 'couple', body: lifeSavingsGoalCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeSavingsGoalCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const currency = input.currency ?? (await ensureFinancePrefs(env, userId)).displayCurrency;
    const now = Date.now(); const goalId = uid(); const id = uid();
    const visibility = input.visibility ?? 'shared';
    const { date: today } = await todayFor(env, userId, now);
    await run(env, `INSERT INTO shared_goals (id,couple_id,title,kind,due_date,status,created_at,updated_at,description,scope,owner_id,visibility,horizon,category,target_date,progress,illustration_key,created_by,version)
      VALUES (?,?,?,'savings',?,'active',?,?,?,?,?,?, 'medium_term','savings',?,0,?,?,1)`,
      goalId, coupleId, input.name, input.targetDate ?? null, now, now, input.description ?? null, visibility === 'shared' ? 'shared' : 'personal', userId, visibility,
      input.targetDate ?? null, input.illustrationKey ?? 'jar', userId);
    await run(env, `INSERT INTO savings_goals (id,couple_id,goal_id,currency,target_minor,saved_minor,created_at,updated_at,name,illustration_key,visibility,owner_id,planned_monthly_minor,notes,target_date,status,created_by,version)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,1)`,
      id, coupleId, goalId, currency, input.targetMinor, input.currentMinor ?? 0, now, now, input.name, input.illustrationKey ?? 'jar', visibility, userId,
      input.plannedMonthlyMinor ?? null, input.notes ?? null, input.targetDate ?? null, userId);
    if ((input.currentMinor ?? 0) > 0) {
      await run(env, 'INSERT INTO savings_contributions (id,goal_id,couple_id,user_id,amount_minor,currency,contributed_on,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
        uid(), id, coupleId, userId, input.currentMinor, currency, today, 'Opening recorded savings', userId, now);
    }
    if (visibility === 'shared') await publish(env, coupleId, 'savings.goal.updated', userId, { goalId: id });
    const row = await loadSavingsGoal(env, id, coupleId, userId);
    await track(env, 'life_savings_goal_created', userId, coupleId);
    return c.json(await savingsGoalDto(env, row, userId), 201);
  });

  register(app, { method: 'get', path: '/life/savings-goals/:id', summary: 'One savings goal with contributions and milestones', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadSavingsGoal(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await savingsGoalDto(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/life/savings-goals/:id', summary: 'Edit a savings goal you can access', auth: 'couple', body: lifeSavingsGoalUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeSavingsGoalUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadSavingsGoal(env, id, c.get('coupleId'), userId);
    if (row.owner_id !== userId && row.visibility !== 'shared') throw new ApiError(403, 'forbidden', 'Only the owner can edit a private goal');
    if (row.owner_id !== userId && input.visibility !== undefined && input.visibility !== 'shared') throw new ApiError(403, 'forbidden', 'Only the owner can change visibility');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This savings goal changed on another device');
    if (input.currency !== undefined && input.currency !== row.currency) throw new ApiError(400, 'validation_failed', 'Currency cannot be changed on an existing savings goal. Create a new goal in the other currency instead.');
    const now = Date.now();
    await run(env, 'UPDATE savings_goals SET name=?, illustration_key=?, visibility=?, planned_monthly_minor=?, notes=?, target_date=?, currency=?, target_minor=?, status=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? row.name, input.illustrationKey ?? row.illustration_key, input.visibility ?? row.visibility,
      input.plannedMonthlyMinor !== undefined ? input.plannedMonthlyMinor : row.planned_monthly_minor,
      input.notes !== undefined ? input.notes : row.notes, input.targetDate !== undefined ? input.targetDate : row.target_date,
      input.currency ?? row.currency, input.targetMinor ?? row.target_minor, input.status ?? row.status, now, id);
    if (row.goal_id) await run(env, 'UPDATE shared_goals SET title=?, description=COALESCE(?,description), due_date=?, visibility=?, scope=?, target_date=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? row.name, input.description ?? null, input.targetDate !== undefined ? input.targetDate : row.target_date,
      input.visibility ?? row.visibility, (input.visibility ?? row.visibility) === 'shared' ? 'shared' : 'personal',
      input.targetDate !== undefined ? input.targetDate : row.target_date, now, row.goal_id);
    const fresh = await loadSavingsGoal(env, id, c.get('coupleId'), userId);
    if (fresh.visibility === 'shared' || row.visibility === 'shared') await publish(env, c.get('coupleId'), 'savings.goal.updated', userId, { goalId: id });
    return c.json(await savingsGoalDto(env, fresh, userId));
  });

  register(app, { method: 'post', path: '/life/savings-goals/:id/contributions', summary: 'Record a manual savings contribution (positive or negative adjustment). No money moves.', auth: 'couple', body: lifeSavingsContributionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeSavingsContributionSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadSavingsGoal(env, id, c.get('coupleId'), userId);
    if (input.clientMutationId) {
      const receipt = await findSyncReceipt(env, c.get('coupleId'), input.clientMutationId);
      if (receipt) return c.json({ goal: await savingsGoalDto(env, row, userId), duplicate: true }, 200);
    }
    const currency = input.currency ?? (row.currency as string);
    if (currency !== row.currency) throw new ApiError(400, 'validation_failed', 'Contributions must use the goal currency. Change the goal currency or record a converted amount with an exchange rate snapshot.');
    const currentSaved = row.saved_minor as number;
    const nextSaved = currentSaved + input.amountMinor;
    if (nextSaved < 0) throw new ApiError(400, 'validation_failed', 'This adjustment would make recorded savings negative');
    const { date: today } = await todayFor(env, userId);
    const now = Date.now(); const contributionId = uid();
    const status = nextSaved >= (row.target_minor as number) ? 'achieved' : (row.status === 'achieved' ? 'active' : row.status as string);
    await run(env, 'INSERT INTO savings_contributions (id,goal_id,couple_id,user_id,amount_minor,currency,contributed_on,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      contributionId, id, c.get('coupleId'), userId, input.amountMinor, currency, input.contributedOn ?? today, input.note ?? null, userId, now);
    await run(env, 'UPDATE savings_goals SET saved_minor=?, status=?, updated_at=?, version=version+1 WHERE id=?', nextSaved, status, now, id);
    if (row.goal_id) {
      const progress = Math.max(0, Math.min(100, Math.round((nextSaved * 100) / (row.target_minor as number))));
      await run(env, 'UPDATE shared_goals SET progress=?, status=CASE WHEN ?=\'achieved\' THEN \'done\' WHEN status=\'done\' THEN \'active\' ELSE status END, updated_at=? WHERE id=?', progress, status, now, row.goal_id);
    }
    if (input.clientMutationId) await writeSyncReceipt(env, c.get('coupleId'), userId, input.clientMutationId, 'savings_contribution', contributionId, 'created');
    if (row.visibility === 'shared') {
      await publish(env, c.get('coupleId'), 'savings.goal.updated', userId, { goalId: id });
      const goalOwner = row.owner_id as string | null;
      if (input.amountMinor > 0) await addActivity(env, { coupleId: c.get('coupleId'), recipientId: goalOwner === userId ? c.get('partnerId') : goalOwner, actorId: userId, kind: 'savings_goal_contribution', title: 'Savings goal contribution recorded', route: '/future/savings', sourceType: 'savings_goal', sourceId: id });
      const targetMinor = row.target_minor as number;
      await emitLifeEvent(env, { type: 'savings.contribution.recorded', coupleId: c.get('coupleId'), aggregateType: 'savings_goal', aggregateId: id, actorId: userId, ownerId: userId, scope: 'shared', visibility: 'shared',
        payload: { goalId: id, goalName: (row.name as string | null) ?? 'Savings goal', amountMinor: input.amountMinor, currency, savedMinor: nextSaved, targetMinor, progressBasisPoints: targetMinor > 0 ? Math.round((nextSaved * 10_000) / targetMinor) : 0 } });
    }
    const fresh = await loadSavingsGoal(env, id, c.get('coupleId'), userId);
    return c.json({ goal: await savingsGoalDto(env, fresh, userId), contributionId }, 201);
  });

  register(app, { method: 'post', path: '/life/savings/projection', summary: 'Deterministic savings projection calculator (zero-return default, explicit assumptions and formulas)', auth: 'couple', body: lifeSavingsProjectionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeSavingsProjectionSchema);
    let targetMinor = input.targetMinor;
    let currentMinor = input.currentMinor;
    let monthly = input.monthlyContributionMinor;
    let targetDate = input.targetDate;
    if (input.goalId) {
      const row = await loadSavingsGoal(c.env, input.goalId, c.get('coupleId'), c.get('userId'));
      targetMinor ??= row.target_minor as number;
      currentMinor ??= row.saved_minor as number;
      monthly ??= (row.planned_monthly_minor as number | null) ?? 0;
      if (targetDate === undefined) targetDate = row.target_date as string | null;
    }
    if (targetMinor === undefined || currentMinor === undefined || monthly === undefined) throw new ApiError(400, 'validation_failed', 'Provide target, current savings and monthly contribution, or select a goal');
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const make = (monthlyContributionMinor: number) => projectSavings({
      targetMinor: targetMinor!, currentMinor: currentMinor!, monthlyContributionMinor, monthlyReturnBasisPoints: input.monthlyReturnBasisPoints ?? 0,
      targetDate: targetDate ?? null, fromDate: today,
    });
    const primary = make(monthly);
    const scenarios = (input.scenarioMonthlyContributions ?? []).map((contribution) => ({ monthlyContributionMinor: contribution, result: make(contribution) }));
    return c.json({
      ...primary,
      scenarios,
      disclaimer: 'Projections are deterministic estimates from amounts you enter. Default return is zero. Any entered return is a hypothetical assumption, not a guarantee, financial advice or recommendation of any product.',
    });
  });

  /* ---------------------------------------------------------------- Debt / obligations organizer ------ */
  register(app, { method: 'get', path: '/life/obligations', summary: 'Optional private debt organizer. Private obligations stay invisible to your spouse.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM financial_obligations WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY status, COALESCE(next_due_date,'9999-12-31')", c.get('coupleId'), c.get('userId'));
    const items = [];
    for (const r of rows) {
      const payments = await all<{ id: string; amount_minor: number; paid_on: string; note: string | null }>(c.env, 'SELECT id,amount_minor,paid_on,note FROM obligation_payments WHERE obligation_id=? ORDER BY paid_on DESC LIMIT 100', r.id);
      items.push({ id: r.id, name: r.name, originalAmountMinor: r.original_amount_minor, remainingAmountMinor: r.remaining_amount_minor, currency: r.currency, paymentSchedule: r.payment_schedule, nextDueDate: r.next_due_date, notes: r.notes, visibility: r.visibility, status: r.status, mine: r.owner_id === c.get('userId'), payments: payments.map((p) => ({ id: p.id, amountMinor: p.amount_minor, paidOn: p.paid_on, note: p.note })), version: r.version, updatedAt: r.updated_at });
    }
    return c.json({ items, notice: 'This organizer records obligations you enter. It does not lend, refinance, collect, report or rate debts.' });
  });

  register(app, { method: 'post', path: '/life/obligations', summary: 'Create a private or explicitly shared obligation record', auth: 'couple', body: lifeObligationCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeObligationCreateSchema);
    if (input.remainingAmountMinor > input.originalAmountMinor) throw new ApiError(400, 'validation_failed', 'Remaining amount cannot exceed the original amount');
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO financial_obligations (id,couple_id,owner_id,name,original_amount_minor,remaining_amount_minor,currency,payment_schedule,next_due_date,notes,visibility,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.name, input.originalAmountMinor, input.remainingAmountMinor, input.currency ?? (await ensureFinancePrefs(c.env, c.get('userId'))).displayCurrency, input.paymentSchedule ?? null, input.nextDueDate ?? null, input.notes ?? null, input.visibility ?? 'private', 'active', now, now);
    return c.json({ id, name: input.name, originalAmountMinor: input.originalAmountMinor, remainingAmountMinor: input.remainingAmountMinor, currency: input.currency ?? 'USD', paymentSchedule: input.paymentSchedule ?? null, nextDueDate: input.nextDueDate ?? null, notes: input.notes ?? null, visibility: input.visibility ?? 'private', status: 'active', mine: true, payments: [], version: 1, updatedAt: now }, 201);
  });

  register(app, { method: 'patch', path: '/life/obligations/:id', summary: 'Edit your obligation record', auth: 'couple', body: lifeObligationUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeObligationUpdateSchema);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM financial_obligations WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This obligation changed on another device');
    await run(c.env, 'UPDATE financial_obligations SET name=?, original_amount_minor=?, remaining_amount_minor=?, currency=?, payment_schedule=?, next_due_date=?, notes=?, visibility=?, status=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? row.name, input.originalAmountMinor ?? row.original_amount_minor, input.remainingAmountMinor ?? row.remaining_amount_minor,
      input.currency ?? row.currency, input.paymentSchedule !== undefined ? input.paymentSchedule : row.payment_schedule,
      input.nextDueDate !== undefined ? input.nextDueDate : row.next_due_date, input.notes !== undefined ? input.notes : row.notes,
      input.visibility ?? row.visibility, input.status ?? row.status, Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/obligations/:id/payments', summary: 'Record a manual repayment against an obligation', auth: 'couple', body: lifeObligationPaymentSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeObligationPaymentSchema);
    const row = await first<{ id: string; remaining_amount_minor: number; visibility: string; owner_id: string }>(c.env, 'SELECT id,remaining_amount_minor,visibility,owner_id FROM financial_obligations WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || (row.visibility === 'private' && row.owner_id !== c.get('userId'))) throw notFound();
    if (row.visibility === 'shared' && row.owner_id !== c.get('userId') && row.visibility !== 'shared') throw notFound();
    if (input.amountMinor > row.remaining_amount_minor) throw new ApiError(400, 'validation_failed', 'Payment cannot exceed the remaining amount');
    const next = row.remaining_amount_minor - input.amountMinor;
    const now = Date.now();
    const { date: today } = await todayFor(c.env, c.get('userId'));
    await run(c.env, 'INSERT INTO obligation_payments (id,obligation_id,couple_id,amount_minor,paid_on,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)',
      uid(), row.id, c.get('coupleId'), input.amountMinor, input.paidOn ?? today, input.note ?? null, c.get('userId'), now);
    await run(c.env, 'UPDATE financial_obligations SET remaining_amount_minor=?, status=CASE WHEN ?=0 THEN \'settled\' ELSE \'active\' END, updated_at=?, version=version+1 WHERE id=?', next, next, now, row.id);
    return c.json({ obligationId: row.id, remainingAmountMinor: next, status: next === 0 ? 'settled' : 'active' });
  });

  register(app, { method: 'delete', path: '/life/obligations/:id', summary: 'Delete your own obligation record', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'UPDATE financial_obligations SET deleted_at=?, updated_at=? WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', Date.now(), Date.now(), c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Exchange rate snapshots ------ */
  register(app, { method: 'get', path: '/life/exchange-rates', summary: 'Stored historical exchange rate snapshots (user-entered or provider-captured)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<RateRow>(c.env, 'SELECT * FROM exchange_rate_snapshots WHERE couple_id=? OR couple_id IS NULL ORDER BY captured_at DESC LIMIT 200', c.get('coupleId'));
    return c.json({ items: rows.map(rateDto) });
  });

  register(app, { method: 'post', path: '/life/exchange-rates', summary: 'Store an exact rational exchange-rate snapshot with source and timestamps', auth: 'couple', body: lifeExchangeRateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeExchangeRateSchema);
    const snap = makeRateSnapshot({ baseCurrency: input.baseCurrency, quoteCurrency: input.quoteCurrency, rate: input.rate, source: input.source ?? 'user_entered', provider: input.provider ?? undefined, effectiveAt: input.effectiveAt ?? Date.now(), capturedAt: Date.now(), note: input.note ?? null });
    const id = uid();
    await run(c.env, 'INSERT INTO exchange_rate_snapshots (id,couple_id,owner_id,base_currency,quote_currency,rate_numerator,rate_denominator,source,provider,effective_at,captured_at,note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), snap.baseCurrency, snap.quoteCurrency, snap.rateNumerator, snap.rateDenominator, snap.source, snap.provider ?? null, snap.effectiveAt, snap.capturedAt, snap.note ?? null);
    const row = await first<RateRow>(c.env, 'SELECT * FROM exchange_rate_snapshots WHERE id=?', id);
    return c.json(rateDto(row!), 201);
  });

  register(app, { method: 'post', path: '/life/exchange-rates/convert', summary: 'Convert an amount using a specific stored historical snapshot (never a live rate)', auth: 'user', body: z.object({ amountMinor: z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000), snapshotId: z.string().trim().min(1).max(80) }) }, requireUser, async (c) => {
    const input = await readBody(c, z.object({ amountMinor: z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000), snapshotId: z.string().trim().min(1).max(80) }));
    const row = await first<RateRow>(c.env, 'SELECT * FROM exchange_rate_snapshots WHERE id=?', input.snapshotId);
    if (!row) throw notFound();
    const snapshot: ExchangeRateSnapshot = { id: row.id, baseCurrency: row.base_currency, quoteCurrency: row.quote_currency, rateNumerator: row.rate_numerator, rateDenominator: row.rate_denominator, source: row.source as ExchangeRateSnapshot['source'], provider: row.provider, effectiveAt: row.effective_at, capturedAt: row.captured_at };
    const result = convertWithSnapshot(input.amountMinor, row.base_currency, row.quote_currency, snapshot);
    return c.json({ ...result, formatted: amountToDecimalString(result.minor, result.currency) });
  });

  /* ---------------------------------------------------------------- Reports & CSV export ------ */
  register(app, { method: 'get', path: '/life/finances/reports', summary: 'Authorized financial report and CSV export. Shared reports exclude private records unless explicitly requested.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(lifeFinanceReportQuerySchema, c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const prefs = await ensureFinancePrefs(env, userId);
    const { date: today } = await todayFor(env, userId);
    let from = q.from; let to = q.to;
    if (q.year) { from = `${q.year}-01-01`; to = `${q.year}-12-31`; }
    from ??= `${today.slice(0, 7)}-01`;
    to ??= new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).toISOString().slice(0, 10);
    if (to < from) throw new ApiError(400, 'validation_failed', 'The report end date must be after the start date');
    if (Date.parse(to) - Date.parse(from) > 2 * 366 * 86_400_000) throw new ApiError(400, 'range_too_large', 'Reports are limited to two years');
    const reportingCurrency = q.currency ?? prefs.reportingCurrency;
    const includePrivate = q.includePrivate === '1';
    const where = ['couple_id=?', 'deleted_at IS NULL', "status='posted'"];
    const args: unknown[] = [coupleId];
    if (includePrivate) where.push("(visibility='shared' OR owner_id=?)"), args.push(userId);
    else where.push("visibility='shared'");
    if (q.tripId) { where.push('trip_id=?'); args.push(q.tripId); }
    where.push('occurred_on>=?'); where.push('occurred_on<=?'); args.push(from, to);
    const rows = await all<TxRow>(env, `SELECT * FROM financial_transactions WHERE ${where.join(' AND ')} ORDER BY occurred_on, created_at LIMIT 2000`, ...args);
    const rateRows = await all<RateRow>(env, 'SELECT * FROM exchange_rate_snapshots WHERE couple_id=? OR couple_id IS NULL', coupleId);
    const rateMap = new Map(rateRows.map((r) => [r.id, r]));
    let missingRates = 0;
    const converted = rows.map((row) => {
      let reportingMinor: number | null = null;
      let rateId: string | null = null;
      if (row.currency === reportingCurrency) { reportingMinor = row.amount_minor; }
      else if (row.exchange_rate_snapshot_id && rateMap.has(row.exchange_rate_snapshot_id)) {
        const snapRow = rateMap.get(row.exchange_rate_snapshot_id)!;
        const snapshot: ExchangeRateSnapshot = { id: snapRow.id, baseCurrency: snapRow.base_currency, quoteCurrency: snapRow.quote_currency, rateNumerator: snapRow.rate_numerator, rateDenominator: snapRow.rate_denominator, source: snapRow.source as ExchangeRateSnapshot['source'], provider: snapRow.provider, effectiveAt: snapRow.effective_at, capturedAt: snapRow.captured_at };
        try { reportingMinor = convertWithSnapshot(row.amount_minor, row.currency, reportingCurrency, snapshot).minor; rateId = snapRow.id; } catch { missingRates++; }
      } else missingRates++;
      const signedForSummary = row.kind === 'refund' ? -row.amount_minor : row.amount_minor;
      return { ...row, reportingMinor, signedReportingMinor: reportingMinor === null ? null : (row.kind === 'refund' ? -reportingMinor : reportingMinor), rateId, signedAmount: signedForSummary };
    });
    const sharedRows = converted.filter((r) => r.visibility === 'shared');
    const privateRows = converted.filter((r) => r.visibility === 'private');
    const summarize = (list: typeof converted) => {
      let income = 0; let expense = 0;
      for (const r of list) {
        if (r.kind === 'income') income += r.reportingMinor ?? 0;
        else expense += r.signedReportingMinor ?? 0;
      }
      return { incomeMinor: income, expenseMinor: expense, netMinor: income - expense, transactionCount: list.length, missingRates: list.filter((r) => r.reportingMinor === null).length };
    };
    const makeBreakdown = (list: typeof converted) => {
      const map: Record<string, number> = {};
      for (const r of list) { if (r.kind === 'income') continue; map[r.category] = (map[r.category] ?? 0) + (r.signedReportingMinor ?? 0); }
      const total = Object.values(map).reduce((a, b) => a + Math.abs(b), 0);
      return Object.entries(map).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([category, amountMinor]) => ({ category, amountMinor, percentBasisPoints: total > 0 ? Math.round((Math.abs(amountMinor) * 10_000) / total) : 0 }));
    };
    const monthlyMap: Record<string, { incomeMinor: number; expenseMinor: number }> = {};
    for (const r of converted) {
      const month = r.occurred_on.slice(0, 7);
      const bucket = (monthlyMap[month] ??= { incomeMinor: 0, expenseMinor: 0 });
      if (r.kind === 'income') bucket.incomeMinor += r.reportingMinor ?? 0; else bucket.expenseMinor += r.signedReportingMinor ?? 0;
    }
    const savingsRows = await all<Record<string, unknown>>(env, "SELECT * FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", coupleId, userId);
    const savingsGoals = await Promise.all(savingsRows.filter((r) => includePrivate || r.visibility === 'shared').map((r) => savingsGoalDto(env, r, userId)));
    const recurringRows = await all<Record<string, unknown>>(env, "SELECT * FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", coupleId, userId);
    const recurringVisible = recurringRows.filter((r) => includePrivate || r.visibility === 'shared').map((r) => recurringDto(r, today));
    const report = {
      from, to, reportingCurrency, includePrivate, generatedAt: Date.now(),
      shared: summarize(sharedRows), personal: includePrivate ? summarize(privateRows) : null,
      sharedCount: sharedRows.length, personalCount: includePrivate ? privateRows.length : 0,
      missingRates,
      sharedCategories: makeBreakdown(sharedRows), personalCategories: includePrivate ? makeBreakdown(privateRows) : null,
      monthly: Object.entries(monthlyMap).sort((a, b) => a[0].localeCompare(b[0])).map(([month, v]) => ({ month, ...v })),
      savingsGoals: savingsGoals.map((g) => ({ id: g.id, name: g.name, targetMinor: g.targetMinor, savedMinor: g.savedMinor, currency: g.currency, progressBasisPoints: g.progressBasisPoints, visibility: g.visibility })),
      recurring: recurringVisible.map((r) => ({ id: r.id, title: r.title, amountMinor: r.amountMinor, currency: r.currency, frequency: r.frequency, estimatedMonthlyMinor: r.estimatedMonthlyMinor, estimatedAnnualMinor: r.estimatedAnnualMinor, visibility: r.visibility, nextDueDate: r.nextDueDate })),
      householdPurchases: converted.filter((r) => r.category === 'household_purchases' && r.visibility === 'shared').map((r) => ({ id: r.id, occurredOn: r.occurred_on, description: r.description, amountMinor: r.amount_minor, currency: r.currency })),
      tripExpenses: q.tripId ? converted.map((r) => ({ id: r.id, occurredOn: r.occurred_on, description: r.description, category: r.category, amountMinor: r.amount_minor, currency: r.currency, reportingMinor: r.reportingMinor, visibility: r.visibility })) : undefined,
      privacyNotice: includePrivate ? 'Includes your own private records plus shared records. Your spouse\'s private records are never included.' : 'Shared records only. Add includePrivate=1 to include your own private records.',
    };
    if (q.format === 'csv') {
      const header = ['date', 'kind', 'description', 'category', 'visibility', 'amount_minor', 'currency', 'reporting_amount_minor', 'reporting_currency', 'rate_snapshot_id'];
      const esc = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""').replaceAll('\n', ' ')}"`;
      const lines = [header.join(',')];
      for (const r of converted) lines.push([r.occurred_on, r.kind, r.description, r.category, r.visibility, r.amount_minor, r.currency, r.reportingMinor ?? '', r.reportingMinor === null ? '' : reportingCurrency, r.rateId ?? ''].map(esc).join(','));
      return c.body(lines.join('\r\n'), 200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="noor-finances-${from}-to-${to}.csv"`, 'cache-control': 'private, no-store' });
    }
    return c.json(report);
  });
}

function mapRecurringPayment(r: Record<string, unknown>) {
  return { id: r.id, recurringId: r.recurring_id, dueDate: r.due_date, paidOn: r.paid_on, amountMinor: r.amount_minor, currency: r.currency, paidBy: r.paid_by, transactionId: r.transaction_id, note: r.note, createdAt: r.created_at };
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
