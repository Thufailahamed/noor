/** Phase 8.1 — Advanced financial dashboard, deterministic cash-flow forecasting, insights, Future Simulator, calculators and savings visual environments. */
import {
  buildCashFlowForecast, buildFinancialInsights, compareFinancialScenarios, financialCalculatorDefinitions, filterDismissedInsights,
  formatMinor, runFinancialCalculator, simulateFinancialScenario, addDaysIso, addMonthsIso, type FinancialCalculatorKey,
  type FinancialScenarioInput, type ForecastCertainty, type ForecastRecurringLine,
} from '@noor-together/life';
import {
  lifeCalculatorPresetSchema, lifeForecastRequestSchema, lifeInsightPreferencesSchema, lifeScenarioCompareSchema,
  lifeScenarioCreateSchema, lifeScenarioSimulateSchema, lifeScenarioUpdateSchema, lifeSavingsVisualSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { ensureFinancePrefs, parseJson, todayFor } from '../lib/life';
import { register } from '../lib/router';

interface TxRow {
  id: string; couple_id: string; owner_id: string; kind: string; amount_minor: number; currency: string; occurred_on: string;
  category: string; description: string; visibility: string; budget_id: string | null; created_at: number;
}
interface BudgetRow {
  id: string; couple_id: string; owner_id: string | null; name: string; period_type: string; period_start: string; period_end: string;
  currency: string; visibility: string; rollover: number; alert_enabled: number; version: number;
}
interface ScenarioRow {
  id: string; couple_id: string; owner_id: string | null; name: string; description: string | null; visibility: string; currency: string;
  base_scenario_id: string | null; horizon_months: number; status: string; version: number; created_at: number; updated_at: number;
}

function txSigned(t: { kind: string; amount_minor: number }): number {
  if (t.kind === 'expense') return -Math.abs(t.amount_minor);
  if (t.kind === 'refund') return Math.abs(t.amount_minor);
  if (t.kind === 'income') return Math.abs(t.amount_minor);
  return t.amount_minor;
}

function expenseDelta(t: { kind: string; amount_minor: number }): number {
  if (t.kind === 'income') return 0;
  if (t.kind === 'refund') return -t.amount_minor;
  return t.amount_minor;
}

async function visibleTransactions(env: Env, coupleId: string, userId: string, from: string, to: string): Promise<TxRow[]> {
  return all<TxRow>(env, "SELECT id,couple_id,owner_id,kind,amount_minor,currency,occurred_on,category,description,visibility,budget_id,created_at FROM financial_transactions WHERE couple_id=? AND deleted_at IS NULL AND status='posted' AND (visibility='shared' OR owner_id=?) AND occurred_on>=? AND occurred_on<=? ORDER BY occurred_on, created_at", coupleId, userId, from, to);
}

async function budgetLines(env: Env, budget: BudgetRow, userId: string): Promise<Array<{ category: string; plannedMinor: number; actualMinor: number }>> {
  const lines = await all<{ category: string; planned_minor: number; rollover_minor: number }>(env, 'SELECT category,planned_minor,rollover_minor FROM budget_categories WHERE budget_id=? ORDER BY category', budget.id);
  const rows = budget.visibility === 'shared'
    ? await all<TxRow>(env, "SELECT id,couple_id,owner_id,kind,amount_minor,currency,occurred_on,category,description,visibility,budget_id,created_at FROM financial_transactions WHERE couple_id=? AND deleted_at IS NULL AND status='posted' AND visibility='shared' AND currency=? AND occurred_on>=? AND occurred_on<=?", budget.couple_id, budget.currency, budget.period_start, budget.period_end)
    : await all<TxRow>(env, "SELECT id,couple_id,owner_id,kind,amount_minor,currency,occurred_on,category,description,visibility,budget_id,created_at FROM financial_transactions WHERE couple_id=? AND deleted_at IS NULL AND status='posted' AND (visibility='shared' OR owner_id=?) AND currency=? AND occurred_on>=? AND occurred_on<=?", budget.couple_id, userId, budget.currency, budget.period_start, budget.period_end);
  const actuals: Record<string, number> = {};
  for (const r of rows) {
    if (r.kind === 'income') continue;
    const delta = expenseDelta(r); actuals[r.category] = (actuals[r.category] ?? 0) + delta;
  }
  return lines.map((l) => ({ category: l.category, plannedMinor: l.planned_minor + (budget.rollover ? l.rollover_minor : 0), actualMinor: actuals[l.category] ?? 0 }));
}

function scenarioAssumptionsDto(row: Record<string, unknown> | null) {
  const r = row ?? {};
  return {
    initialSavingsMinor: Number(r.initial_savings_minor ?? 0), monthlyIncomeMinor: Number(r.monthly_income_minor ?? 0),
    monthlyExpensesMinor: Number(r.monthly_expenses_minor ?? 0), monthlyContributionsMinor: Number(r.monthly_contributions_minor ?? 0),
    annualReturnBasisPoints: Number(r.annual_return_basis_points ?? 0),
    oneTimeEvents: parseJson<Array<{ monthIndex: number; label: string; amountMinor: number }>>(r.one_time_events as string, []),
    goals: parseJson<Array<{ name: string; targetMinor: number; targetMonth?: number | null }>>(r.goals as string, []),
    notes: r.notes ?? null,
  };
}

function scenarioInput(assumptions: ReturnType<typeof scenarioAssumptionsDto>, horizonMonths: number): FinancialScenarioInput {
  return {
    initialSavingsMinor: assumptions.initialSavingsMinor, monthlyIncomeMinor: assumptions.monthlyIncomeMinor,
    monthlyExpensesMinor: assumptions.monthlyExpensesMinor, monthlyContributionsMinor: assumptions.monthlyContributionsMinor,
    annualReturnBasisPoints: assumptions.annualReturnBasisPoints, horizonMonths,
    oneTimeEvents: assumptions.oneTimeEvents, goals: assumptions.goals,
  };
}

async function scenarioDto(env: Env, row: ScenarioRow, startDate: string) {
  const assumptionsRow = await first<Record<string, unknown>>(env, 'SELECT * FROM financial_scenario_assumptions WHERE scenario_id=?', row.id);
  const assumptions = scenarioAssumptionsDto(assumptionsRow);
  const result = simulateFinancialScenario(scenarioInput(assumptions, row.horizon_months), startDate);
  return {
    id: row.id, ownerId: row.owner_id, name: row.name, description: row.description, visibility: row.visibility, currency: row.currency,
    baseScenarioId: row.base_scenario_id, horizonMonths: row.horizon_months, status: row.status, version: row.version,
    assumptions, result, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function loadScenario(env: Env, id: string, coupleId: string, userId: string): Promise<ScenarioRow> {
  const row = await first<ScenarioRow>(env, "SELECT * FROM financial_scenarios WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", id, coupleId, userId);
  if (!row) throw notFound();
  return row;
}

const visualEnvironments: Record<string, { key: string; title: string; description: string; stages: Array<{ atBasisPoints: number; label: string; artKey: string }> }> = {
  future_home: { key: 'future_home', title: 'Future Home', description: 'A miniature home develops through recorded savings milestones.', stages: [{ atBasisPoints: 0, label: 'Empty plot and plan', artKey: 'savings:0' }, { atBasisPoints: 2500, label: 'Foundations', artKey: 'savings:1' }, { atBasisPoints: 5000, label: 'Walls and roof frame', artKey: 'savings:2' }, { atBasisPoints: 7500, label: 'Windows and garden path', artKey: 'savings:3' }, { atBasisPoints: 10000, label: 'Welcoming finished home', artKey: 'savings:0' }] },
  travel_together: { key: 'travel_together', title: 'Travel Together', description: 'A travel scene gradually unlocks decorative visual elements.', stages: [{ atBasisPoints: 0, label: 'Map and notebook', artKey: 'travel:0' }, { atBasisPoints: 2500, label: 'Packed suitcase', artKey: 'travel:1' }, { atBasisPoints: 5000, label: 'Tickets and passport holder', artKey: 'travel:2' }, { atBasisPoints: 7500, label: 'Airport horizon', artKey: 'travel:3' }, { atBasisPoints: 10000, label: 'Arrival landmark', artKey: 'travel:4' }] },
  dream_garden: { key: 'dream_garden', title: 'Dream Garden', description: 'A beautiful garden grows as recorded progress increases.', stages: [{ atBasisPoints: 0, label: 'Seeds and watering can', artKey: 'dream:0' }, { atBasisPoints: 2500, label: 'First sprouts', artKey: 'dream:1' }, { atBasisPoints: 5000, label: 'Flowering beds', artKey: 'dream:2' }, { atBasisPoints: 7500, label: 'Garden bench and lanterns', artKey: 'dream:3' }, { atBasisPoints: 10000, label: 'Full bloom garden', artKey: 'dream:4' }] },
  education_journey: { key: 'education_journey', title: 'Education Journey', description: 'A miniature study environment evolves as recorded savings increase.', stages: [{ atBasisPoints: 0, label: 'Desk and notebook', artKey: 'dream:0' }, { atBasisPoints: 2500, label: 'Shelf of books', artKey: 'dream:1' }, { atBasisPoints: 5000, label: 'Study lamp and notes', artKey: 'dream:2' }, { atBasisPoints: 7500, label: 'Library corner', artKey: 'dream:3' }, { atBasisPoints: 10000, label: 'Graduation shelf', artKey: 'dream:4' }] },
  business_dream: { key: 'business_dream', title: 'Business Dream', description: 'A customizable miniature workspace represents your recorded target.', stages: [{ atBasisPoints: 0, label: 'Idea notebook', artKey: 'finance:0' }, { atBasisPoints: 2500, label: 'First desk', artKey: 'finance:1' }, { atBasisPoints: 5000, label: 'Workshop shelf', artKey: 'finance:2' }, { atBasisPoints: 7500, label: 'Storefront sign', artKey: 'finance:3' }, { atBasisPoints: 10000, label: 'Thriving workspace', artKey: 'finance:4' }] },
};

export function lifeFinancePlusRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Dashboard ------ */
  register(app, { method: 'get', path: '/life/finances/dashboard', summary: 'Advanced financial dashboard: monthly and annual overview, cash flow, upcoming bills, budgets, savings and goals with only authorized records', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ period: z.enum(['month', 'year', 'custom']).optional(), month: z.string().regex(/^\d{4}-\d{2}$/).optional(), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), budgetId: z.string().max(80).optional() }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const prefs = await ensureFinancePrefs(env, userId);
    const { date: today } = await todayFor(env, userId);
    const period = q.period ?? 'month';
    let from = q.from; let to = q.to;
    if (period === 'month' && (!from || !to)) {
      const month = q.month ?? today.slice(0, 7);
      const [y, m] = month.split('-').map(Number) as [number, number];
      from = `${month}-01`; to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    } else if (period === 'year' && (!from || !to)) {
      from = `${today.slice(0, 4)}-01-01`; to = `${today.slice(0, 4)}-12-31`;
    }
    from ??= today.slice(0, 8) + '01'; to ??= today;
    if (to < from) throw new ApiError(400, 'validation_failed', 'The end date must be after the start date');
    const rangeDays = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
    if (rangeDays > 732) throw new ApiError(400, 'range_too_large', 'Choose a period of up to two years');
    const allTxs = await visibleTransactions(env, coupleId, userId, from, to);
    // Dashboard totals are for the display currency only; other currencies are excluded and reported.
    const txs = allTxs.filter((t) => t.currency === prefs.displayCurrency);
    const otherCurrencies = [...new Set(allTxs.filter((t) => t.currency !== prefs.displayCurrency).map((t) => t.currency))].sort();
    let income = 0; let expense = 0; let sharedExpense = 0;
    const cats: Record<string, number> = {};
    const byDay = new Map<string, { incomeMinor: number; expenseMinor: number }>();
    for (const t of txs) {
      const day = byDay.get(t.occurred_on) ?? { incomeMinor: 0, expenseMinor: 0 };
      if (t.kind === 'income') { income += Math.abs(t.amount_minor); day.incomeMinor += Math.abs(t.amount_minor); }
      else if (t.kind === 'refund') { expense -= Math.abs(t.amount_minor); day.expenseMinor -= Math.abs(t.amount_minor); cats[t.category] = (cats[t.category] ?? 0) - Math.abs(t.amount_minor); }
      else { expense += t.amount_minor; day.expenseMinor += t.amount_minor; cats[t.category] = (cats[t.category] ?? 0) + t.amount_minor; if (t.visibility === 'shared') sharedExpense += t.amount_minor; }
      byDay.set(t.occurred_on, day);
    }
    const totalCat = Object.values(cats).reduce((a, b) => a + b, 0);
    const cashflow: Array<{ date: string; incomeMinor: number; expenseMinor: number; netMinor: number; cumulativeMinor: number }> = [];
    let cumulative = 0; let cursor = from;
    const dailyLimit = rangeDays <= 62;
    if (dailyLimit) {
      for (let i = 0; i <= rangeDays; i++) {
        const d = byDay.get(cursor) ?? { incomeMinor: 0, expenseMinor: 0 };
        cumulative += d.incomeMinor - d.expenseMinor;
        cashflow.push({ date: cursor, ...d, netMinor: d.incomeMinor - d.expenseMinor, cumulativeMinor: cumulative });
        cursor = addDaysIso(cursor, 1);
      }
    } else {
      const byMonth = new Map<string, { incomeMinor: number; expenseMinor: number }>();
      for (const [date, v] of byDay) { const key = date.slice(0, 7); const cur = byMonth.get(key) ?? { incomeMinor: 0, expenseMinor: 0 }; cur.incomeMinor += v.incomeMinor; cur.expenseMinor += v.expenseMinor; byMonth.set(key, cur); }
      let m = from.slice(0, 7); const endM = to.slice(0, 7);
      while (m <= endM) {
        const d = byMonth.get(m) ?? { incomeMinor: 0, expenseMinor: 0 };
        cumulative += d.incomeMinor - d.expenseMinor;
        cashflow.push({ date: m, ...d, netMinor: d.incomeMinor - d.expenseMinor, cumulativeMinor: cumulative });
        m = addMonthsIso(`${m}-01`, 1).slice(0, 7);
      }
    }
    const [budgetRows, recurringRows, savingsRows, goalRows, accountRows] = await Promise.all([
      all<BudgetRow>(env, "SELECT * FROM budgets WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) AND period_start<=? AND period_end>=? ORDER BY period_start DESC LIMIT 20", coupleId, userId, to, from),
      all<Record<string, unknown>>(env, "SELECT * FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND (visibility='shared' OR owner_id=?) ORDER BY next_due_date LIMIT 60", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT * FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) AND status IN ('active','achieved') ORDER BY updated_at DESC LIMIT 20", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,horizon,progress,target_date,visibility FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) AND status='active' ORDER BY sort_order, updated_at DESC LIMIT 20", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,name,kind,currency,opening_balance_minor,visibility FROM financial_accounts WHERE couple_id=? AND deleted_at IS NULL AND archived=0 AND (visibility='shared' OR owner_id=?) ORDER BY created_at", coupleId, userId),
    ]);
    const budgets = [];
    for (const b of budgetRows) {
      const lines = await budgetLines(env, b, userId);
      const planned = lines.reduce((a, l) => a + l.plannedMinor, 0); const actual = lines.reduce((a, l) => a + l.actualMinor, 0);
      budgets.push({ id: b.id, name: b.name, periodStart: b.period_start, periodEnd: b.period_end, currency: b.currency, visibility: b.visibility, plannedMinor: planned, actualMinor: actual, remainingMinor: planned - actual, utilizationBasisPoints: planned > 0 ? Math.round((actual * 10_000) / planned) : null, categories: lines.map((l) => ({ ...l, remainingMinor: l.plannedMinor - l.actualMinor, overBudget: l.actualMinor > l.plannedMinor })) });
    }
    const annualStart = `${today.slice(0, 4)}-01-01`; const annualEnd = `${today.slice(0, 4)}-12-31`;
    const annualTxs = (await visibleTransactions(env, coupleId, userId, annualStart, annualEnd)).filter((t) => t.currency === prefs.displayCurrency);
    const annualByMonth: Record<string, { incomeMinor: number; expenseMinor: number }> = {};
    for (const t of annualTxs) {
      const key = t.occurred_on.slice(0, 7); const cur = annualByMonth[key] ?? { incomeMinor: 0, expenseMinor: 0 };
      if (t.kind === 'income') cur.incomeMinor += Math.abs(t.amount_minor); else if (t.kind === 'refund') cur.expenseMinor -= Math.abs(t.amount_minor); else cur.expenseMinor += t.amount_minor;
      annualByMonth[key] = cur;
    }
    return c.json({
      period, from, to, currency: prefs.displayCurrency, hideAmounts: prefs.hideAmounts, locale: prefs.locale,
      summary: { incomeMinor: income, expenseMinor: Math.max(0, expense), netMinor: income - expense, sharedExpenseMinor: sharedExpense, transactionCount: txs.length, excludedTransactionCount: allTxs.length - txs.length, otherCurrencies },
      cashflow, byCategory: Object.entries(cats).filter(([, amount]) => amount !== 0).sort((a, b) => b[1] - a[1]).map(([category, amountMinor]) => ({ category, amountMinor, shareBasisPoints: totalCat > 0 ? Math.round((amountMinor * 10_000) / totalCat) : 0 })),
      budgets,
      upcomingBills: recurringRows.filter((b) => (b.next_due_date as string) >= today && (b.next_due_date as string) <= addDaysIso(today, 30)).map((b) => ({ id: b.id, title: b.title, amountMinor: b.amount_minor, currency: b.currency, dueDate: b.next_due_date, category: b.category, visibility: b.visibility, frequency: b.frequency })),
      savingsGoals: savingsRows.map((s) => ({ id: s.id, name: s.name ?? 'Savings goal', targetMinor: s.target_minor, savedMinor: s.saved_minor, currency: s.currency, targetDate: s.target_date, status: s.status, visibility: s.visibility, progressBasisPoints: Number(s.target_minor) > 0 ? Math.round((Number(s.saved_minor) * 10_000) / Number(s.target_minor)) : 0 })),
      goals: goalRows.map((g) => ({ id: g.id, title: g.title, horizon: g.horizon, progress: g.progress, targetDate: g.target_date, visibility: g.visibility })),
      accounts: accountRows.map((a) => ({ id: a.id, name: a.name, kind: a.kind, currency: a.currency, openingBalanceMinor: a.opening_balance_minor, visibility: a.visibility })),
      annualOverview: { year: Number(today.slice(0, 4)), months: Object.entries(annualByMonth).sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, ...v, netMinor: v.incomeMinor - v.expenseMinor })) },
      definitionsNote: 'Recorded transactions only. Shared summaries never include your spouse’s private records. Manual accounts are not connected to any bank.',
      privacyNotice: 'Only transactions, budgets, bills, savings and accounts you own or that are explicitly shared are included.',
    });
  });

  /* ---------------------------------------------------------------- Cash flow forecast ------ */
  register(app, { method: 'post', path: '/life/finances/forecast', summary: 'Deterministic 30/90/180/365-day cash flow forecast from authorized records and explicit assumptions', auth: 'couple', body: lifeForecastRequestSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeForecastRequestSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const prefs = await ensureFinancePrefs(env, userId);
    const { date: today } = await todayFor(env, userId);
    const startDate = input.startDate ?? today;
    const horizonDays = input.horizonDays ?? (input.horizon === '90d' ? 90 : input.horizon === '6m' ? 182 : input.horizon === '12m' ? 365 : 30);
    const endDate = addDaysIso(startDate, horizonDays - 1);
    const currency = input.currency ?? prefs.reportingCurrency;
    const accounts = await all<{ opening_balance_minor: number; currency: string }>(env, "SELECT opening_balance_minor,currency FROM financial_accounts WHERE couple_id=? AND deleted_at IS NULL AND archived=0 AND currency=? AND (visibility='shared' OR owner_id=?)", coupleId, currency, userId);
    const openingBalanceMinor = input.openingBalanceMinor ?? accounts.reduce((a, b) => a + b.opening_balance_minor, 0);
    const txRows = await visibleTransactions(env, coupleId, userId, startDate, endDate);
    const matchingTx = txRows.filter((t) => t.currency === currency);
    const excludedCurrencyRecords = txRows.length - matchingTx.length;
    const recurringRows = await all<Record<string, unknown>>(env, "SELECT id,title,amount_minor,currency,frequency,custom_days,next_due_date,category,visibility FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND currency=? AND (visibility='shared' OR owner_id=?)", coupleId, currency, userId);
    const savingsRows = await all<Record<string, unknown>>(env, "SELECT id,name,currency,planned_monthly_minor,target_date,visibility FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND currency=? AND (visibility='shared' OR owner_id=?) AND planned_monthly_minor IS NOT NULL AND planned_monthly_minor>0", coupleId, currency, userId);
    const recurringBills: ForecastRecurringLine[] = recurringRows.map((r) => ({
      id: String(r.id), label: String(r.title), amountMinor: Number(r.amount_minor), category: String(r.category ?? 'other'),
      frequency: String(r.frequency) as ForecastRecurringLine['frequency'], customDays: (r.custom_days as number | null) ?? null,
      nextDueDate: String(r.next_due_date), certainty: 'confirmed',
    }));
    const nextMonthFirst = addMonthsIso(`${startDate.slice(0, 7)}-01`, 1);
    const plannedSavingsContributions: ForecastRecurringLine[] = savingsRows.map((r) => ({
      id: String(r.id), label: `Planned savings: ${String(r.name ?? 'Goal')}`, amountMinor: Number(r.planned_monthly_minor),
      frequency: 'monthly', nextDueDate: nextMonthFirst, certainty: 'planned', category: 'savings',
    }));
    const expectedIncomes = (input.expectedIncomes ?? []).map((e, i) => ({ id: e.id ?? `income-${i}`, label: e.label, amountMinor: e.amountMinor, date: e.date, certainty: (e.certainty ?? 'estimated') as ForecastCertainty, category: 'expected_income' }));
    const plannedExpenses = (input.plannedExpenses ?? []).map((e, i) => ({ id: e.id ?? `expense-${i}`, label: e.label, amountMinor: -Math.abs(e.amountMinor), date: e.date, certainty: (e.certainty ?? 'planned') as ForecastCertainty, category: 'planned_expense' }));
    const forecast = buildCashFlowForecast({
      startDate, horizonDays, openingBalanceMinor,
      recordedTransactions: matchingTx.map((t) => ({ id: t.id, label: t.description, amountMinor: txSigned(t), occurredOn: t.occurred_on, category: t.category })),
      expectedIncomes, recurringBills, plannedExpenses, plannedSavingsContributions,
      assumptions: [
        `Opening balance ${input.openingBalanceMinor !== undefined ? 'was entered by you' : 'is the sum of your manual account opening balances'}.`,
        ...(excludedCurrencyRecords > 0 ? [`${excludedCurrencyRecords} record(s) in other currencies were excluded; convert them with a stored exchange-rate snapshot first.`] : []),
        ...(input.assumptions ?? []),
      ],
    });
    forecast.currency = currency;
    const snapshotId = uid(); const now = Date.now();
    const fingerprint = JSON.stringify({ startDate, horizonDays, currency, openingBalanceMinor, txCount: matchingTx.length, recurring: recurringRows.length, expectedIncomes: expectedIncomes.length, plannedExpenses: plannedExpenses.length, savings: savingsRows.length });
    await run(env, `INSERT INTO financial_forecast_snapshots (id,couple_id,owner_id,visibility,currency,start_date,horizon_days,opening_balance_minor,inputs_fingerprint,forecast,lowest_balance_minor,ending_projected_minor,created_at)
      VALUES (?,?,?,'private',?,?,?,?,?,?,?,?,?)`, snapshotId, coupleId, userId, currency, startDate, horizonDays, openingBalanceMinor, fingerprint, JSON.stringify(forecast), forecast.lowestProjectedBalanceMinor, forecast.endingBalances.projectedMinor, now);
    return c.json({ snapshotId, currency, forecast, excludedCurrencyRecords, disclaimer: forecast.disclaimer, assumptions: forecast.assumptions, distinction: { recorded: 'Actual transactions you already recorded', confirmed: 'Recurring bills/obligations you entered (not paid automatically)', planned: 'Planned expenses and savings contributions', estimated: 'Expected future income — never assumed received' } }, 201);
  });

  register(app, { method: 'get', path: '/life/finances/forecast/snapshots', summary: 'Your saved private forecast snapshots', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT id,currency,start_date,horizon_days,opening_balance_minor,lowest_balance_minor,ending_projected_minor,created_at FROM financial_forecast_snapshots WHERE couple_id=? AND owner_id=? ORDER BY created_at DESC LIMIT 20', c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows });
  });

  /* ---------------------------------------------------------------- Insights ------ */
  register(app, { method: 'get', path: '/life/finances/insights', summary: 'Transparent rule-based financial insights with visible calculations and dismissal controls', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const prefs = await ensureFinancePrefs(env, userId);
    const { date: today } = await todayFor(env, userId);
    const asOfDate = q.asOfDate ?? today;
    const budgetsRows = await all<BudgetRow>(env, "SELECT * FROM budgets WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) AND period_end>=? ORDER BY period_start LIMIT 10", coupleId, userId, asOfDate);
    const budgets = [];
    for (const b of budgetsRows) budgets.push({ id: b.id, name: b.name, periodStart: b.period_start, periodEnd: b.period_end, categories: await budgetLines(env, b, userId) });
    const recurringRows = (await all<Record<string, unknown>>(env, "SELECT id,title,amount_minor,next_due_date,category,currency FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND (visibility='shared' OR owner_id=?) ORDER BY next_due_date LIMIT 60", coupleId, userId)).filter((r) => r.currency === prefs.displayCurrency);
    const bills = recurringRows.map((r) => ({
      id: String(r.id), title: String(r.title), amountMinor: Number(r.amount_minor), nextDueDate: String(r.next_due_date),
      kind: String(r.category) === 'subscriptions' ? 'subscription' as const : 'bill' as const,
    }));
    const savingsRows = (await all<Record<string, unknown>>(env, "SELECT id,name,target_minor,saved_minor,target_date,planned_monthly_minor,currency FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND (visibility='shared' OR owner_id=?)", coupleId, userId)).filter((s) => s.currency === prefs.displayCurrency);
    const savingsGoals = savingsRows.map((s) => ({ id: String(s.id), name: String(s.name ?? 'Savings goal'), targetMinor: Number(s.target_minor), currentMinor: Number(s.saved_minor), targetDate: (s.target_date as string | null) ?? null, plannedMonthlyMinor: (s.planned_monthly_minor as number | null) ?? null }));
    const startMonth = addMonthsIso(`${asOfDate.slice(0, 7)}-01`, -5).slice(0, 7);
    const spendRows = (await visibleTransactions(env, coupleId, userId, `${startMonth}-01`, addDaysIso(`${asOfDate.slice(0, 7)}-01`, 40))).filter((t) => t.currency === prefs.displayCurrency);
    const spendByMonth: Record<string, number> = {};
    for (const t of spendRows) {
      if (t.occurred_on > asOfDate) continue;
      const key = t.occurred_on.slice(0, 7);
      if (t.kind !== 'income') spendByMonth[key] = (spendByMonth[key] ?? 0) + expenseDelta(t);
    }
    const monthlySpending = Object.entries(spendByMonth).sort(([a], [b]) => a.localeCompare(b)).map(([month, totalMinor]) => ({ month, totalMinor }));
    const computed = buildFinancialInsights({ asOfDate, currency: prefs.displayCurrency, budgets, bills, savingsGoals, monthlySpending });
    const prefsRow = await first<{ disabled_categories: string }>(c.env, 'SELECT disabled_categories FROM financial_insight_preferences WHERE user_id=?', userId);
    const disabledCategories = parseJson<string[]>(prefsRow?.disabled_categories, []);
    const dismissedRows = await all<{ insight_key: string; as_of_date: string }>(c.env, "SELECT insight_key,as_of_date FROM financial_insights WHERE user_id=? AND status='dismissed' AND as_of_date>=?", userId, addDaysIso(asOfDate, -30));
    const dismissedKeys = new Set(dismissedRows.map((r) => r.insight_key));
    const now = Date.now();
    for (const insight of computed) {
      if (disabledCategories.includes(insight.category)) continue;
      await run(env, `INSERT OR IGNORE INTO financial_insights (id,couple_id,user_id,insight_key,category,as_of_date,payload,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'active',?,?)`,
        uid(), coupleId, userId, insight.key, insight.category, asOfDate, JSON.stringify(insight), now, now);
    }
    const visible = filterDismissedInsights(computed, { dismissedKeys: [...dismissedKeys], disabledCategories });
    return c.json({ asOfDate, currency: prefs.displayCurrency, items: visible, disabledCategories, dismissedCount: computed.length - visible.length, notice: 'Insights are transparent deterministic rules built from your recorded data. They are not scores or financial advice.', disclaimer: 'No financial health score, investment recommendation or judgement about your spending is produced.' });
  });

  register(app, { method: 'post', path: '/life/finances/insights/dismiss', summary: 'Dismiss an insight key for your account', auth: 'couple', body: z.object({ insightKey: z.string().trim().min(1).max(200), asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), category: z.string().trim().max(60).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ insightKey: z.string().trim().min(1).max(200), asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), category: z.string().trim().max(60).optional() }));
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const asOfDate = input.asOfDate ?? today; const now = Date.now();
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM financial_insights WHERE user_id=? AND insight_key=? AND as_of_date=?', c.get('userId'), input.insightKey, asOfDate);
    if (existing) await run(c.env, "UPDATE financial_insights SET status='dismissed', dismissed_at=?, updated_at=? WHERE id=?", now, now, existing.id);
    else await run(c.env, "INSERT INTO financial_insights (id,couple_id,user_id,insight_key,category,as_of_date,payload,status,dismissed_at,created_at,updated_at) VALUES (?,?,?,?,?,?,'{}','dismissed',?,?,?)", uid(), c.get('coupleId'), c.get('userId'), input.insightKey, input.category ?? 'other', asOfDate, now, now, now);
    return c.json({ insightKey: input.insightKey, asOfDate, status: 'dismissed' });
  });

  register(app, { method: 'get', path: '/life/finances/insight-preferences', summary: 'Insight categories you disabled', auth: 'user' }, requireUser, async (c) => {
    const row = await first<{ disabled_categories: string }>(c.env, 'SELECT disabled_categories FROM financial_insight_preferences WHERE user_id=?', c.get('userId'));
    return c.json({ disabledCategories: parseJson<string[]>(row?.disabled_categories, []) });
  });

  register(app, { method: 'put', path: '/life/finances/insight-preferences', summary: 'Enable or disable insight categories', auth: 'user', body: lifeInsightPreferencesSchema }, requireUser, async (c) => {
    const input = await readBody(c, lifeInsightPreferencesSchema);
    const existing = await first<{ disabled_categories: string }>(c.env, 'SELECT disabled_categories FROM financial_insight_preferences WHERE user_id=?', c.get('userId'));
    const disabled = input.disabledCategories ?? parseJson<string[]>(existing?.disabled_categories, []);
    await run(c.env, `INSERT INTO financial_insight_preferences (user_id,disabled_categories,updated_at) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET disabled_categories=excluded.disabled_categories, updated_at=excluded.updated_at`, c.get('userId'), JSON.stringify(disabled.slice(0, 20)), Date.now());
    return c.json({ disabledCategories: disabled.slice(0, 20) });
  });

  /* ---------------------------------------------------------------- Scenarios & Future Simulator ------ */
  register(app, { method: 'get', path: '/life/finances/scenarios', summary: 'Private and explicitly shared hypothetical financial scenarios', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.enum(['active', 'archived']).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(visibility='shared' OR owner_id=?)"]; const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const rows = await all<ScenarioRow>(c.env, `SELECT * FROM financial_scenarios WHERE ${where.join(' AND ')} ORDER BY updated_at DESC LIMIT 100`, ...args);
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const items = [];
    for (const row of rows) items.push(await scenarioDto(c.env, row, today));
    return c.json({ items, disclaimer: 'Scenarios are illustrative only. Default return is zero. No products are recommended and no outcomes are guaranteed.' });
  });

  register(app, { method: 'post', path: '/life/finances/scenarios', summary: 'Create a hypothetical financial scenario (e.g. moving home, vehicle, savings, Hajj/Umrah, education)', auth: 'couple', body: lifeScenarioCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeScenarioCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const visibility = input.visibility ?? 'private';
    if (input.baseScenarioId) await loadScenario(env, input.baseScenarioId, coupleId, userId);
    const id = uid(); const now = Date.now(); const horizon = input.horizonMonths ?? 12;
    await run(env, `INSERT INTO financial_scenarios (id,couple_id,owner_id,name,description,visibility,currency,base_scenario_id,horizon_months,status,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,'active',1,?,?)`, id, coupleId, userId, input.name, input.description ?? null, visibility, input.currency ?? 'USD', input.baseScenarioId ?? null, horizon, now, now);
    await run(env, `INSERT INTO financial_scenario_assumptions (id,scenario_id,couple_id,initial_savings_minor,monthly_income_minor,monthly_expenses_minor,monthly_contributions_minor,annual_return_basis_points,one_time_events,goals,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`, uid(), id, coupleId, input.assumptions.initialSavingsMinor, input.assumptions.monthlyIncomeMinor,
      input.assumptions.monthlyExpensesMinor, input.assumptions.monthlyContributionsMinor ?? 0, input.assumptions.annualReturnBasisPoints ?? 0,
      JSON.stringify(input.assumptions.oneTimeEvents ?? []), JSON.stringify(input.assumptions.goals ?? []), now);
    if (visibility === 'shared') await publish(env, coupleId, 'financial.summary.updated', userId, { scenarioId: id });
    const row = await loadScenario(env, id, coupleId, userId);
    const { date: today } = await todayFor(env, userId);
    return c.json(await scenarioDto(env, row, today), 201);
  });

  register(app, { method: 'post', path: '/life/finances/scenarios/compare', summary: 'Compare two or more hypothetical scenarios deterministically', auth: 'couple', body: lifeScenarioCompareSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeScenarioCompareSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const { date: today } = await todayFor(env, userId);
    let baseResult; let baseName;
    if (input.baseScenarioId) {
      const row = await loadScenario(env, input.baseScenarioId, coupleId, userId);
      const a = scenarioAssumptionsDto(await first<Record<string, unknown>>(env, 'SELECT * FROM financial_scenario_assumptions WHERE scenario_id=?', row.id));
      baseName = row.name; baseResult = simulateFinancialScenario(scenarioInput(a, row.horizon_months), today);
    } else {
      baseName = input.base!.name ?? 'Base';
      baseResult = simulateFinancialScenario(scenarioInput({ ...input.base!.assumptions, monthlyContributionsMinor: input.base!.assumptions.monthlyContributionsMinor ?? 0, annualReturnBasisPoints: input.base!.assumptions.annualReturnBasisPoints ?? 0, oneTimeEvents: input.base!.assumptions.oneTimeEvents ?? [], goals: input.base!.assumptions.goals ?? [], notes: null }, input.base!.assumptions.horizonMonths ?? 12), today);
    }
    const named: Array<{ name: string; result: typeof baseResult }> = [];
    if (input.scenarioIds?.length) {
      for (const [index, id] of input.scenarioIds.entries()) {
        const row = await loadScenario(env, id, coupleId, userId);
        const a = scenarioAssumptionsDto(await first<Record<string, unknown>>(env, 'SELECT * FROM financial_scenario_assumptions WHERE scenario_id=?', row.id));
        named.push({ name: row.name, result: simulateFinancialScenario(scenarioInput(a, row.horizon_months), today) });
        void index;
      }
    }
    for (const [index, scenario] of (input.scenarios ?? []).entries()) {
      named.push({ name: scenario.name ?? `Scenario ${index + 1}`, result: simulateFinancialScenario(scenarioInput({ ...scenario.assumptions, monthlyContributionsMinor: scenario.assumptions.monthlyContributionsMinor ?? 0, annualReturnBasisPoints: scenario.assumptions.annualReturnBasisPoints ?? 0, oneTimeEvents: scenario.assumptions.oneTimeEvents ?? [], goals: scenario.assumptions.goals ?? [], notes: null }, scenario.assumptions.horizonMonths ?? 12), today) });
    }
    const comparison = compareFinancialScenarios(baseName, baseResult, named);
    return c.json({ comparison, baseResult, scenarios: named, currencyNote: 'All amounts use the same currency assumption entered for each scenario.', disclaimer: comparison.disclaimer });
  });

  register(app, { method: 'get', path: '/life/finances/scenarios/:id', summary: 'One authorized scenario with deterministic simulation', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadScenario(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const { date: today } = await todayFor(c.env, c.get('userId'));
    return c.json(await scenarioDto(c.env, row, today));
  });

  register(app, { method: 'patch', path: '/life/finances/scenarios/:id', summary: 'Edit a scenario you own', auth: 'couple', body: lifeScenarioUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeScenarioUpdateSchema);
    const env = c.env; const userId = c.get('userId');
    const row = await loadScenario(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the scenario owner can edit it');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This scenario changed on another device');
    const now = Date.now();
    await run(env, 'UPDATE financial_scenarios SET name=?, description=?, visibility=?, horizon_months=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? row.name, input.description !== undefined ? input.description : row.description, input.visibility ?? row.visibility, input.horizonMonths ?? row.horizon_months, now, row.id);
    if (input.assumptions) {
      const existing = await first<Record<string, unknown>>(env, 'SELECT * FROM financial_scenario_assumptions WHERE scenario_id=?', row.id);
      const current = scenarioAssumptionsDto(existing);
      const a = { ...current, ...input.assumptions };
      if (existing) await run(env, 'UPDATE financial_scenario_assumptions SET initial_savings_minor=?, monthly_income_minor=?, monthly_expenses_minor=?, monthly_contributions_minor=?, annual_return_basis_points=?, one_time_events=?, goals=?, updated_at=? WHERE scenario_id=?',
        a.initialSavingsMinor, a.monthlyIncomeMinor, a.monthlyExpensesMinor, a.monthlyContributionsMinor ?? 0, a.annualReturnBasisPoints ?? 0, JSON.stringify(a.oneTimeEvents ?? []), JSON.stringify(a.goals ?? []), now, row.id);
      else await run(env, 'INSERT INTO financial_scenario_assumptions (id,scenario_id,couple_id,initial_savings_minor,monthly_income_minor,monthly_expenses_minor,monthly_contributions_minor,annual_return_basis_points,one_time_events,goals,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        uid(), row.id, row.couple_id, a.initialSavingsMinor, a.monthlyIncomeMinor, a.monthlyExpensesMinor, a.monthlyContributionsMinor ?? 0, a.annualReturnBasisPoints ?? 0, JSON.stringify(a.oneTimeEvents ?? []), JSON.stringify(a.goals ?? []), now);
    }
    if ((input.visibility ?? row.visibility) === 'shared') await publish(env, row.couple_id, 'financial.summary.updated', userId, { scenarioId: row.id });
    const fresh = await loadScenario(env, row.id, row.couple_id, userId);
    const { date: today } = await todayFor(env, userId);
    return c.json(await scenarioDto(env, fresh, today));
  });

  register(app, { method: 'delete', path: '/life/finances/scenarios/:id', summary: 'Archive a scenario you own', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadScenario(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the scenario owner can delete it');
    await run(c.env, "UPDATE financial_scenarios SET deleted_at=?, status='archived', updated_at=?, version=version+1 WHERE id=?", Date.now(), Date.now(), row.id);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/finances/scenarios/:id/simulate', summary: 'Preview scenario adjustments without saving them', auth: 'couple', body: lifeScenarioSimulateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeScenarioSimulateSchema);
    const env = c.env; const row = await loadScenario(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const stored = scenarioAssumptionsDto(await first<Record<string, unknown>>(env, 'SELECT * FROM financial_scenario_assumptions WHERE scenario_id=?', row.id));
    const merged = { ...stored, ...(input.overrides ?? {}) };
    const { date: today } = await todayFor(env, c.get('userId'));
    const result = simulateFinancialScenario(scenarioInput(merged, input.overrides?.horizonMonths ?? row.horizon_months), today);
    return c.json({ scenarioId: row.id, assumptions: merged, result, saved: false, disclaimer: result.disclaimer });
  });

  /* ---------------------------------------------------------------- Calculators ------ */
  register(app, { method: 'get', path: '/life/finances/calculators', summary: 'Supported educational household financial calculators with saved presets', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT key,title,description,input_schema,status,version FROM financial_calculator_definitions WHERE status='published' ORDER BY key");
    const presets = await all<Record<string, unknown>>(c.env, "SELECT id,calculator_key,name,inputs,visibility,created_at,updated_at FROM financial_calculator_presets WHERE couple_id=? AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 50", c.get('coupleId'), c.get('userId'));
    return c.json({
      items: rows.map((r) => ({ key: r.key, title: r.title, description: r.description, inputSchema: parseJson(r.input_schema as string, {}), version: r.version })),
      presets: presets.map((p) => ({ id: p.id, calculatorKey: p.calculator_key, name: p.name, inputs: parseJson(p.inputs as string, {}), visibility: p.visibility, createdAt: p.created_at, updatedAt: p.updated_at })),
      notice: 'All calculators are educational planning estimates only. They are not financial, legal or tax advice and do not offer credit or investments.',
      supported: financialCalculatorDefinitions.map((d) => d.key),
    });
  });

  register(app, { method: 'post', path: '/life/finances/calculators/:key/run', summary: 'Run an educational financial calculator with visible formulas and assumptions', auth: 'user', body: z.record(z.string(), z.unknown()) }, requireUser, async (c) => {
    const key = c.req.param('key')!;
    if (!financialCalculatorDefinitions.some((d) => d.key === key)) throw new ApiError(404, 'calculator_not_found', 'Unknown calculator');
    const input = await readBody(c, z.record(z.string(), z.unknown()));
    try {
      const result = runFinancialCalculator(key as FinancialCalculatorKey, input);
      return c.json({ calculatorKey: key, ...result });
    } catch (error) {
      throw new ApiError(400, 'validation_failed', error instanceof Error ? error.message : 'Invalid calculator inputs');
    }
  });

  register(app, { method: 'post', path: '/life/finances/calculator-presets', summary: 'Save a calculator scenario (private by default)', auth: 'couple', body: lifeCalculatorPresetSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCalculatorPresetSchema);
    if (!financialCalculatorDefinitions.some((d) => d.key === input.calculatorKey)) throw new ApiError(400, 'validation_failed', 'Unknown calculator');
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO financial_calculator_presets (id,couple_id,owner_id,calculator_key,name,inputs,visibility,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?)`, id, c.get('coupleId'), c.get('userId'), input.calculatorKey, input.name, JSON.stringify(input.inputs), input.visibility ?? 'private', now, now);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM financial_calculator_presets WHERE id=?', id);
    return c.json({ id, calculatorKey: row!.calculator_key, name: row!.name, inputs: input.inputs, visibility: row!.visibility }, 201);
  });

  register(app, { method: 'delete', path: '/life/finances/calculator-presets/:id', summary: 'Delete a calculator preset you own', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ owner_id: string | null }>(c.env, 'SELECT owner_id FROM financial_calculator_presets WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete this preset');
    await run(c.env, 'DELETE FROM financial_calculator_presets WHERE id=?', c.req.param('id')!);
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Savings goal visualization ------ */
  register(app, { method: 'get', path: '/life/savings-goals/:id/visual', summary: 'Interactive miniature savings environment linked to an authorized goal. Progress is visual only.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const goal = await first<Record<string, unknown>>(env, "SELECT * FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", c.req.param('id')!, coupleId, userId);
    if (!goal) throw notFound();
    const link = await first<Record<string, unknown>>(env, 'SELECT * FROM savings_visual_links WHERE savings_goal_id=?', goal.id);
    const illustration = String(goal.illustration_key ?? '');
    const defaultEnv = illustration === 'house' ? 'future_home' : illustration === 'suitcase' || illustration === 'travel' || illustration === 'umrah' || illustration === 'hajj' ? 'travel_together' : illustration === 'education' ? 'education_journey' : illustration === 'business' ? 'business_dream' : 'dream_garden';
    const environmentKey = String(link?.environment_key ?? defaultEnv);
    const envDef = visualEnvironments[environmentKey] ?? visualEnvironments.dream_garden!;
    const target = Number(goal.target_minor); const saved = Number(goal.saved_minor);
    const progressBasisPoints = target > 0 ? Math.max(0, Math.min(10_000, Math.round((saved * 10_000) / target))) : 0;
    const stages = envDef.stages.map((stage) => ({ ...stage, unlocked: progressBasisPoints >= stage.atBasisPoints }));
    const linkedBoards = await all<{ id: string; title: string; visibility: string }>(env, 'SELECT DISTINCT db.id,db.title,db.visibility FROM dream_board_elements dbe JOIN dream_boards db ON db.id=dbe.board_id WHERE dbe.savings_goal_id=? AND db.couple_id=? AND db.deleted_at IS NULL AND (db.visibility=\'shared\' OR db.owner_id=?)', goal.id, coupleId, userId);
    return c.json({
      savingsGoalId: goal.id, name: goal.name, currency: goal.currency, targetMinor: target, savedMinor: saved, progressBasisPoints,
      environment: { ...envDef, stages },
      linkedDreamBoards: linkedBoards, linkedVisibility: envDef.title,
      disclaimer: 'This visual progress reflects only savings you manually recorded in NOOR Together. It does not represent money held by NOOR Together, a bank or any financial product. No interest, investment return or spiritual ranking is implied.',
    });
  });

  register(app, { method: 'put', path: '/life/savings-goals/:id/visual', summary: 'Choose the miniature environment shown for an authorized savings goal', auth: 'couple', body: lifeSavingsVisualSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeSavingsVisualSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const goal = await first<Record<string, unknown>>(env, "SELECT * FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", c.req.param('id')!, coupleId, userId);
    if (!goal) throw notFound();
    if (goal.visibility === 'shared' && goal.owner_id !== userId && !input.environmentKey) throw new ApiError(403, 'forbidden', 'Only the goal owner can change the shared visual');
    const link = await first<Record<string, unknown>>(env, 'SELECT * FROM savings_visual_links WHERE savings_goal_id=?', goal.id);
    const envKey = input.environmentKey ?? String(link?.environment_key ?? 'dream_garden');
    const now = Date.now();
    await run(env, `INSERT INTO savings_visual_links (id,couple_id,savings_goal_id,environment_key,milestone_config,visibility,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(savings_goal_id) DO UPDATE SET environment_key=excluded.environment_key, milestone_config=excluded.milestone_config, visibility=excluded.visibility, updated_at=excluded.updated_at`,
      uid(), coupleId, goal.id, envKey, JSON.stringify(input.milestoneConfig ?? {}), input.visibility ?? 'shared', now, now);
    if (goal.visibility === 'shared') await publish(env, coupleId, 'savings.goal.updated', userId, { goalId: String(goal.id) });
    return c.json({ savingsGoalId: goal.id, environmentKey: envKey, updatedAt: now });
  });
}
void formatMinor;
