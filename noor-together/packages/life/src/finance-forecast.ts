/**
 * Deterministic household financial planning engines (Phase 8.1):
 * cash-flow forecasting, scenario simulation, transparent rule-based insights and educational
 * financial calculators. All amounts are integer minor units; percentage calculations use BigInt
 * via mulRatio. No investment recommendations, no money movement, no guarantees.
 */

import { addDaysIso } from './calendar';
import { addRecurringPeriod, allocateByWeights, amountToDecimalString, assertMinor, currencySpec, estimateRecurring, mulRatio, computeAllocation, formatMinor, type AllocationMode, type RecurringFrequency } from './money';
import { addMonthsIso, monthsBetween } from './money';

export const FORECAST_DISCLAIMER = 'Projections are estimates built only from the records and assumptions you enter. They are not guaranteed future balances, not financial advice, and do not include money held or moved by NOOR Together.';
export const CALCULATOR_NOTICE = 'Educational calculation only — not financial, legal, tax or investment advice. Verify with a qualified professional before acting.';

function dateRangeDays(startDate: string, days: number): string[] {
  const max = Math.min(Math.max(Math.floor(days), 1), 730);
  return Array.from({ length: max }, (_, i) => addDaysIso(startDate, i));
}

/* ---------------------------------------------------------------- Cash flow forecast ------------------------- */

export type ForecastCertainty = 'recorded' | 'confirmed' | 'planned' | 'estimated';

export interface ForecastRecurringLine {
  id: string;
  label: string;
  amountMinor: number; // positive magnitude
  category?: string;
  frequency: RecurringFrequency;
  customDays?: number | null;
  nextDueDate: string;
  certainty: ForecastCertainty;
}

export interface ForecastOneOffLine {
  id: string;
  label: string;
  /** Signed amount: positive inflow, negative outflow. */
  amountMinor: number;
  date?: string;
  category?: string;
  certainty: ForecastCertainty;
}

export interface CashFlowForecastInput {
  startDate: string;
  horizonDays: number;
  openingBalanceMinor: number;
  /** Already-recorded transactions on or after startDate within the horizon. Signed amounts. */
  recordedTransactions: Array<{ id?: string; label?: string; amountMinor: number; occurredOn: string; category?: string }>;
  /** Expected income is treated as `estimated` unless caller marks it confirmed. */
  expectedIncomes: ForecastOneOffLine[];
  recurringBills: ForecastRecurringLine[];
  plannedExpenses: ForecastOneOffLine[];
  plannedSavingsContributions: ForecastRecurringLine[];
  assumptions?: string[];
}

export interface ForecastOccurrence {
  date: string;
  label: string;
  signedAmountMinor: number;
  certainty: ForecastCertainty;
  sourceType: 'recorded' | 'income' | 'bill' | 'planned_expense' | 'savings';
  sourceId: string;
  category: string | null;
}

export interface ForecastPoint {
  date: string;
  recordedNetMinor: number;
  confirmedNetMinor: number;
  plannedNetMinor: number;
  estimatedNetMinor: number;
  recordedBalanceMinor: number;
  committedBalanceMinor: number;
  plannedBalanceMinor: number;
  projectedBalanceMinor: number;
}

export interface CashFlowForecast {
  startDate: string;
  endDate: string;
  horizonDays: number;
  openingBalanceMinor: number;
  currency: string | null;
  totals: { recordedNetMinor: number; confirmedNetMinor: number; plannedNetMinor: number; estimatedNetMinor: number };
  endingBalances: { recordedMinor: number; committedMinor: number; plannedMinor: number; projectedMinor: number };
  lowestProjectedBalanceMinor: number;
  lowestProjectedDate: string;
  firstNegativeDate: string | null;
  points: ForecastPoint[];
  occurrences: ForecastOccurrence[];
  assumptions: string[];
  disclaimer: string;
}

function expandRecurringLine(line: ForecastRecurringLine, startDate: string, endDate: string): Array<{ date: string; amountMinor: number }> {
  const out: Array<{ date: string; amountMinor: number }> = [];
  if (!Number.isFinite(line.amountMinor) || line.amountMinor < 0) throw new Error('Forecast line amount must be a non-negative integer in minor units');
  assertMinor(line.amountMinor, 'amountMinor');
  let cursor = line.nextDueDate;
  let guard = 0;
  // Fast-forward to startDate without expanding historical occurrences.
  while (cursor < startDate && guard++ < 4000) cursor = addRecurringPeriod(cursor, line.frequency, 1, line.customDays ?? undefined);
  guard = 0;
  while (cursor <= endDate && guard++ < 2000) {
    out.push({ date: cursor, amountMinor: line.amountMinor });
    cursor = addRecurringPeriod(cursor, line.frequency, 1, line.customDays ?? undefined);
  }
  return out;
}

/** Builds a daily cash-flow forecast that separates recorded, confirmed, planned and estimated flows. */
export function buildCashFlowForecast(input: CashFlowForecastInput): CashFlowForecast {
  assertMinor(input.openingBalanceMinor, 'openingBalanceMinor');
  if (input.horizonDays < 1 || input.horizonDays > 730) throw new Error('Forecast horizon must be between 1 and 730 days');
  const dates = dateRangeDays(input.startDate, input.horizonDays);
  const endDate = dates[dates.length - 1]!;
  const occurrences: ForecastOccurrence[] = [];
  for (const tx of input.recordedTransactions) {
    assertMinor(tx.amountMinor, 'recorded amount');
    if (tx.occurredOn < input.startDate || tx.occurredOn > endDate) continue;
    occurrences.push({
      date: tx.occurredOn, label: tx.label ?? 'Recorded transaction', signedAmountMinor: tx.amountMinor,
      certainty: 'recorded', sourceType: 'recorded', sourceId: tx.id ?? `${tx.occurredOn}:${tx.amountMinor}`, category: tx.category ?? null,
    });
  }
  for (const line of input.expectedIncomes) {
    assertMinor(line.amountMinor, 'expected income');
    if (!line.date || line.date < input.startDate || line.date > endDate) continue;
    occurrences.push({
      date: line.date, label: line.label, signedAmountMinor: Math.abs(line.amountMinor),
      // Expected income is never treated as received/confirmed unless explicitly marked; remaining estimated.
      certainty: line.certainty === 'confirmed' ? 'planned' : line.certainty === 'recorded' ? 'planned' : 'estimated',
      sourceType: 'income', sourceId: line.id, category: line.category ?? null,
    });
  }
  for (const line of input.recurringBills) {
    for (const occ of expandRecurringLine(line, input.startDate, endDate)) {
      occurrences.push({
        date: occ.date, label: line.label, signedAmountMinor: -Math.abs(occ.amountMinor), certainty: line.certainty,
        sourceType: 'bill', sourceId: line.id, category: line.category ?? null,
      });
    }
  }
  for (const line of input.plannedExpenses) {
    assertMinor(line.amountMinor, 'planned expense');
    if (!line.date || line.date < input.startDate || line.date > endDate) continue;
    occurrences.push({
      date: line.date, label: line.label, signedAmountMinor: -Math.abs(line.amountMinor), certainty: line.certainty,
      sourceType: 'planned_expense', sourceId: line.id, category: line.category ?? null,
    });
  }
  for (const line of input.plannedSavingsContributions) {
    for (const occ of expandRecurringLine(line, input.startDate, endDate)) {
      occurrences.push({
        date: occ.date, label: line.label, signedAmountMinor: -Math.abs(occ.amountMinor), certainty: line.certainty,
        sourceType: 'savings', sourceId: line.id, category: line.category ?? 'savings',
      });
    }
  }
  occurrences.sort((a, b) => a.date.localeCompare(b.date) || a.sourceType.localeCompare(b.sourceType) || a.sourceId.localeCompare(b.sourceId));
  const totals = { recordedNetMinor: 0, confirmedNetMinor: 0, plannedNetMinor: 0, estimatedNetMinor: 0 };
  const points: ForecastPoint[] = [];
  let recorded = input.openingBalanceMinor; let committed = input.openingBalanceMinor; let planned = input.openingBalanceMinor; let projected = input.openingBalanceMinor;
  let lowest = { balance: input.openingBalanceMinor, date: input.startDate }; let firstNegative: string | null = null;
  let cursor = 0;
  for (const date of dates) {
    const day = { recordedNetMinor: 0, confirmedNetMinor: 0, plannedNetMinor: 0, estimatedNetMinor: 0 };
    while (cursor < occurrences.length && occurrences[cursor]!.date === date) {
      const o = occurrences[cursor]!;
      if (o.certainty === 'recorded') day.recordedNetMinor += o.signedAmountMinor;
      else if (o.certainty === 'confirmed') day.confirmedNetMinor += o.signedAmountMinor;
      else if (o.certainty === 'planned') day.plannedNetMinor += o.signedAmountMinor;
      else day.estimatedNetMinor += o.signedAmountMinor;
      cursor++;
    }
    totals.recordedNetMinor += day.recordedNetMinor; totals.confirmedNetMinor += day.confirmedNetMinor;
    totals.plannedNetMinor += day.plannedNetMinor; totals.estimatedNetMinor += day.estimatedNetMinor;
    recorded += day.recordedNetMinor;
    committed += day.recordedNetMinor + day.confirmedNetMinor;
    planned += day.recordedNetMinor + day.confirmedNetMinor + day.plannedNetMinor;
    projected += day.recordedNetMinor + day.confirmedNetMinor + day.plannedNetMinor + day.estimatedNetMinor;
    if (projected < lowest.balance) lowest = { balance: projected, date };
    if (firstNegative === null && projected < 0) firstNegative = date;
    points.push({
      date, ...day, recordedBalanceMinor: recorded, committedBalanceMinor: committed,
      plannedBalanceMinor: planned, projectedBalanceMinor: projected,
    });
  }
  return {
    startDate: input.startDate, endDate, horizonDays: input.horizonDays, openingBalanceMinor: input.openingBalanceMinor,
    currency: null, totals,
    endingBalances: { recordedMinor: recorded, committedMinor: committed, plannedMinor: planned, projectedMinor: projected },
    lowestProjectedBalanceMinor: lowest.balance, lowestProjectedDate: lowest.date, firstNegativeDate: firstNegative,
    points, occurrences,
    assumptions: [
      'Recorded transactions are actual entries you already recorded.',
      'Confirmed obligations are recurring bills/due dates you have entered; they are not paid automatically.',
      'Planned transactions are items you explicitly planned but have not recorded.',
      'Estimated future amounts include expected income, which is never assumed to have been received.',
      ...(input.assumptions ?? []),
    ],
    disclaimer: FORECAST_DISCLAIMER,
  };
}

/* ---------------------------------------------------------------- Future simulator -------------------------- */

export interface ScenarioOneTimeEvent { monthIndex: number; label: string; amountMinor: number }
export interface ScenarioGoal { name: string; targetMinor: number; targetMonth?: number | null }

export interface FinancialScenarioInput {
  initialSavingsMinor: number;
  monthlyIncomeMinor: number;
  monthlyExpensesMinor: number;
  monthlyContributionsMinor?: number;
  oneTimeEvents?: ScenarioOneTimeEvent[];
  horizonMonths: number;
  /** Annual hypothetical return in basis points. Default 0. */
  annualReturnBasisPoints?: number;
  goals?: ScenarioGoal[];
}

export interface ScenarioMonthPoint {
  month: number;
  monthLabel: string;
  incomeMinor: number;
  expensesMinor: number;
  contributionsMinor: number;
  oneTimeNetMinor: number;
  netCashFlowMinor: number;
  hypotheticalGrowthMinor: number;
  balanceMinor: number;
}

export interface ScenarioGoalEstimate {
  name: string; targetMinor: number;
  estimatedMonth: number | null;
  projectedAtTargetMonthMinor: number | null;
  shortfallAtTargetMonthMinor: number | null;
}

export interface FinancialScenarioResult {
  horizonMonths: number;
  startDate: string;
  assumptions: { annualReturnBasisPoints: number; note: string };
  months: ScenarioMonthPoint[];
  summary: {
    endingBalanceMinor: number; totalContributionsMinor: number; totalNetCashFlowMinor: number;
    hypotheticalGrowthMinor: number; lowestBalanceMinor: number; lowestBalanceMonth: number | null;
    totalIncomeMinor: number; totalExpensesMinor: number;
  };
  goalEstimates: ScenarioGoalEstimate[];
  disclaimer: string;
}

/** Monthly fixed-precision scenario simulation. Defaults to 0% return; growth is hypothetical. */
export function simulateFinancialScenario(input: FinancialScenarioInput, startDate = new Date().toISOString().slice(0, 10)): FinancialScenarioResult {
  assertMinor(input.initialSavingsMinor, 'initialSavingsMinor');
  assertMinor(input.monthlyIncomeMinor, 'monthlyIncomeMinor');
  assertMinor(input.monthlyExpensesMinor, 'monthlyExpensesMinor');
  const contributions = input.monthlyContributionsMinor ?? 0;
  assertMinor(contributions, 'monthlyContributionsMinor');
  if (contributions < 0) throw new Error('Monthly contributions cannot be negative');
  if (input.horizonMonths < 1 || input.horizonMonths > 240) throw new Error('Scenario horizon must be between 1 and 240 months');
  const annualBp = input.annualReturnBasisPoints ?? 0;
  if (!Number.isSafeInteger(annualBp) || annualBp < 0 || annualBp > 3000) throw new Error('Hypothetical annual return must be between 0% and 30%');
  // Monthly equivalent rate in basis points (floored) to keep integer arithmetic deterministic.
  const monthlyBp = Math.floor(annualBp / 12);
  const oneTimeByMonth = new Map<number, number>();
  for (const ev of input.oneTimeEvents ?? []) {
    assertMinor(ev.amountMinor, 'one-time amount');
    if (ev.monthIndex < 0 || ev.monthIndex >= input.horizonMonths) continue;
    oneTimeByMonth.set(ev.monthIndex, (oneTimeByMonth.get(ev.monthIndex) ?? 0) + ev.amountMinor);
  }
  let balance = input.initialSavingsMinor;
  let totalContrib = 0; let totalNet = 0; let totalGrowth = 0; let totalIncome = 0; let totalExpenses = 0;
  let lowest = { balance, month: null as number | null };
  const months: ScenarioMonthPoint[] = [];
  const milestoneBalances: number[] = [balance];
  for (let m = 0; m < input.horizonMonths; m++) {
    // Balance models the household savings/investing balance: planned contributions are added
    // each month (plus optional hypothetical growth and one-time events). Income minus expenses
    // minus those contributions is reported separately as monthly net cash flow.
    const growth = monthlyBp > 0 ? mulRatio(balance, monthlyBp, 10_000) : 0;
    const oneTime = oneTimeByMonth.get(m) ?? 0;
    const netCash = input.monthlyIncomeMinor - input.monthlyExpensesMinor - contributions + oneTime;
    balance = balance + growth + contributions + oneTime;
    totalContrib += contributions; totalNet += netCash; totalGrowth += growth;
    totalIncome += input.monthlyIncomeMinor; totalExpenses += input.monthlyExpensesMinor;
    milestoneBalances.push(balance);
    if (balance < lowest.balance) lowest = { balance, month: m + 1 };
    months.push({
      month: m + 1, monthLabel: addMonthsIso(startDate, m + 1).slice(0, 7),
      incomeMinor: input.monthlyIncomeMinor, expensesMinor: input.monthlyExpensesMinor,
      contributionsMinor: contributions, oneTimeNetMinor: oneTime, netCashFlowMinor: netCash,
      hypotheticalGrowthMinor: growth, balanceMinor: balance,
    });
  }
  const goalEstimates: ScenarioGoalEstimate[] = (input.goals ?? []).map((g) => {
    assertMinor(g.targetMinor, 'goal target');
    let estimatedMonth: number | null = balance >= 0 && milestoneBalances[0]! >= g.targetMinor ? 0 : null;
    if (estimatedMonth === null) {
      for (let i = 1; i < milestoneBalances.length; i++) if (milestoneBalances[i]! >= g.targetMinor) { estimatedMonth = i; break; }
    }
    let projectedAtTarget: number | null = null; let shortfall: number | null = null;
    if (g.targetMonth !== null && g.targetMonth !== undefined) {
      const clamped = Math.min(Math.max(g.targetMonth, 0), input.horizonMonths);
      projectedAtTarget = milestoneBalances[clamped] ?? balance;
      shortfall = Math.max(0, g.targetMinor - projectedAtTarget);
    }
    return { name: g.name, targetMinor: g.targetMinor, estimatedMonth, projectedAtTargetMonthMinor: projectedAtTarget, shortfallAtTargetMonthMinor: shortfall };
  });
  return {
    horizonMonths: input.horizonMonths, startDate,
    assumptions: {
      annualReturnBasisPoints: annualBp,
      note: annualBp === 0
        ? 'No investment return is assumed (default). Monthly growth is applied only when you enter a hypothetical rate.'
        : `Hypothetical return: ${annualBp / 100}% per year, applied as ${monthlyBp / 100}% per month on the opening balance. Returns are not guaranteed.`,
    },
    months,
    summary: {
      endingBalanceMinor: balance, totalContributionsMinor: totalContrib, totalNetCashFlowMinor: totalNet,
      hypotheticalGrowthMinor: totalGrowth, lowestBalanceMinor: lowest.balance, lowestBalanceMonth: lowest.month,
      totalIncomeMinor: totalIncome, totalExpensesMinor: totalExpenses,
    },
    goalEstimates,
    disclaimer: 'Scenario simulation is illustrative only. It does not predict markets, does not recommend products, and does not guarantee any outcome.',
  };
}

export interface ScenarioComparison {
  base: { name: string; summary: FinancialScenarioResult['summary']; goalEstimates: ScenarioGoalEstimate[] };
  scenarios: Array<{ name: string; summary: FinancialScenarioResult['summary']; goalEstimates: ScenarioGoalEstimate[]; differenceFromBaseEndingBalanceMinor: number }>;
  disclaimer: string;
}

export function compareFinancialScenarios(baseName: string, base: FinancialScenarioResult, named: Array<{ name: string; result: FinancialScenarioResult }>): ScenarioComparison {
  return {
    base: { name: baseName, summary: base.summary, goalEstimates: base.goalEstimates },
    scenarios: named.map(({ name, result }) => ({
      name, summary: result.summary, goalEstimates: result.goalEstimates,
      differenceFromBaseEndingBalanceMinor: result.summary.endingBalanceMinor - base.summary.endingBalanceMinor,
    })),
    disclaimer: 'Comparison is a deterministic illustration of your entered assumptions. It is not a prediction or recommendation.',
  };
}

/* ---------------------------------------------------------------- Financial insights ------------------------- */

export interface FinancialInsight {
  key: string;
  category: 'bill' | 'budget' | 'planned_expense' | 'savings' | 'subscription' | 'spending_trend';
  title: string;
  explanation: string;
  calculation: string;
  data: Record<string, string | number | boolean | null>;
  severity: 'info' | 'attention';
  dismissible: true;
  asOfDate: string;
}

export interface InsightInput {
  asOfDate: string;
  currency: string;
  budgets: Array<{ id: string; name: string; periodStart: string; periodEnd: string; categories: Array<{ category: string; plannedMinor: number; actualMinor: number }> }>;
  bills: Array<{ id: string; title: string; amountMinor: number; nextDueDate: string; kind: 'bill' | 'subscription' }>;
  savingsGoals: Array<{ id: string; name: string; targetMinor: number; currentMinor: number; targetDate: string | null; plannedMonthlyMinor: number | null }>;
  monthlySpending: Array<{ month: string; totalMinor: number }>;
  plannedExpenses?: Array<{ id: string; title: string; amountMinor: number; dueDate: string; budgetId?: string | null; category?: string | null }>;
  /** Threshold for month-over-month change, basis points. Default 1000 (10%). */
  spendingChangeThresholdBps?: number;
  billLookaheadDays?: number;
}

/**
 * Transparent rule-based insights. Each includes the calculation and data behind it. Neutral language,
 * no scores, no shame, no investment advice.
 */
export function buildFinancialInsights(input: InsightInput): FinancialInsight[] {
  const insights: FinancialInsight[] = [];
  const money = (minor: number) => { try { return formatMinor(minor, input.currency, 'en', { showCode: true }); } catch { return `${input.currency} ${amountToDecimalString(minor, 'USD')}`; } };
  const lookahead = input.billLookaheadDays ?? 7;
  const asOf = input.asOfDate;
  const aheadDate = addDaysIso(asOf, lookahead);
  const inLunch = (date: string) => date >= asOf && date <= aheadDate;
  const daysUntil = (date: string) => {
    const [ay, am, ad] = asOf.split('-').map(Number) as [number, number, number];
    const [by, bm, bd] = date.split('-').map(Number) as [number, number, number];
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
  };

  // 1. Bills approaching individually (dedupe with subscription cluster).
  for (const b of input.bills) {
    if (b.kind !== 'bill' || !inLunch(b.nextDueDate)) continue;
    const d = daysUntil(b.nextDueDate);
    insights.push({
      key: `bill:${b.id}:${b.nextDueDate}`,
      category: 'bill', severity: 'info',
      title: 'A recurring bill is approaching',
      explanation: `${b.title} (${money(b.amountMinor)}) is due on ${b.nextDueDate}${d <= 0 ? ' (today)' : ` — in ${d} day${d === 1 ? '' : 's'}`}. You can review or pay it manually from Recurring Bills.`,
      calculation: `Recorded recurring bill due date ${b.nextDueDate} minus today ${asOf} = ${d} days (lookahead ${lookahead} days).`,
      data: { billId: b.id, dueDate: b.nextDueDate, daysUntil: d, amountMinor: b.amountMinor, currency: input.currency },
      dismissible: true, asOfDate: asOf,
    });
  }
  const subscriptions = input.bills.filter((b) => b.kind === 'subscription' && inLunch(b.nextDueDate));
  if (subscriptions.length >= 2) {
    const total = subscriptions.reduce((a, b) => a + b.amountMinor, 0);
    insights.push({
      key: `subscriptions:${aheadDate}:${subscriptions.length}`,
      category: 'subscription', severity: 'info',
      title: 'Several subscriptions are due next week',
      explanation: `${subscriptions.length} subscriptions totalling ${money(total)} are due by ${aheadDate}.`,
      calculation: `Sum of ${subscriptions.length} recorded subscription amounts due between ${asOf} and ${aheadDate} = ${money(total)}.`,
      data: { count: subscriptions.length, totalMinor: total, currency: input.currency, subscriptionIds: subscriptions.map((s) => s.id).join(',') },
      dismissible: true, asOfDate: asOf,
    });
  }

  // 2. Budget over/approaching checks from recorded actuals only.
  for (const budget of input.budgets) {
    if (budget.periodEnd < asOf || budget.periodStart > addDaysIso(asOf, 31)) continue;
    for (const cat of budget.categories) {
      if (cat.plannedMinor > 0 && cat.actualMinor > cat.plannedMinor) {
        const over = cat.actualMinor - cat.plannedMinor;
        const pct = Math.round((over * 10_000) / cat.plannedMinor);
        insights.push({
          key: `budget_over:${budget.id}:${cat.category}:${budget.periodStart}`,
          category: 'budget', severity: 'attention',
          title: 'Recorded spending is above a category budget',
          explanation: `Recorded ${cat.category.replaceAll('_', ' ')} spending in “${budget.name}” is ${money(cat.actualMinor)} against a planned ${money(cat.plannedMinor)} — ${money(over)} above plan (${(pct / 100).toFixed(1)}%). This is simply a recorded fact; adjust the plan if it no longer fits.`,
          calculation: `actual ${cat.actualMinor} − planned ${cat.plannedMinor} = ${over} minor units; overage ${pct} basis points of planned.`,
          data: { budgetId: budget.id, category: cat.category, plannedMinor: cat.plannedMinor, actualMinor: cat.actualMinor, currency: input.currency },
          dismissible: true, asOfDate: asOf,
        });
      }
    }
    // 3. Planned expense may exceed remaining budget.
    for (const planned of input.plannedExpenses ?? []) {
      if (planned.budgetId !== budget.id || !planned.category || planned.dueDate < budget.periodStart || planned.dueDate > budget.periodEnd) continue;
      const cat = budget.categories.find((c) => c.category === planned.category);
      if (!cat) continue;
      const remaining = cat.plannedMinor - cat.actualMinor;
      if (remaining >= 0 && planned.amountMinor > remaining) {
        insights.push({
          key: `planned_over:${budget.id}:${planned.id}:${planned.category}`,
          category: 'planned_expense', severity: 'attention',
          title: 'A planned expense may exceed the remaining budget',
          explanation: `Planned “${planned.title}” (${money(planned.amountMinor)}) is larger than the ${money(remaining)} remaining in ${planned.category.replaceAll('_', ' ')} for “${budget.name}”.`,
          calculation: `planned category ${cat.plannedMinor} − recorded actual ${cat.actualMinor} = remaining ${remaining}; compared with planned expense ${planned.amountMinor}.`,
          data: { budgetId: budget.id, plannedExpenseId: planned.id, remainingMinor: remaining, plannedAmountMinor: planned.amountMinor, currency: input.currency },
          dismissible: true, asOfDate: asOf,
        });
      }
    }
  }

  // 4. Savings goal approaching target date with projected shortfall.
  for (const g of input.savingsGoals) {
    if (!g.targetDate || g.targetDate < asOf) continue;
    const monthsLeft = monthsBetween(asOf, g.targetDate);
    if (monthsLeft > 6 && !(g.plannedMonthlyMinor ?? 0)) continue;
    const planned = (g.plannedMonthlyMinor ?? 0) * Math.max(monthsLeft, 0);
    const projected = g.currentMinor + planned;
    if (projected < g.targetMinor) {
      const shortfall = g.targetMinor - projected;
      insights.push({
        key: `savings:${g.id}:${g.targetDate}`,
        category: 'savings', severity: 'info',
        title: 'A savings goal is approaching its target date',
        explanation: `“${g.name}” is ${money(g.currentMinor)} of ${money(g.targetMinor)} with ${monthsLeft} month${monthsLeft === 1 ? '' : 's'} until ${g.targetDate}. At your planned monthly amount the projected gap is ${money(shortfall)}. This is an estimate based only on what you entered.`,
        calculation: `current ${g.currentMinor} + (planned monthly ${g.plannedMonthlyMinor ?? 0} × ${Math.max(monthsLeft, 0)} months) = ${projected}; target ${g.targetMinor} − projected ${projected} = ${shortfall}.`,
        data: { goalId: g.id, targetDate: g.targetDate, monthsLeft, currentMinor: g.currentMinor, targetMinor: g.targetMinor, plannedMonthlyMinor: g.plannedMonthlyMinor ?? 0, currency: input.currency },
        dismissible: true, asOfDate: asOf,
      });
    }
  }

  // 5. Month-over-month recorded spending difference.
  const sortedMonths = [...input.monthlySpending].sort((a, b) => a.month.localeCompare(b.month));
  if (sortedMonths.length >= 2) {
    const current = sortedMonths[sortedMonths.length - 1]!; const previous = sortedMonths[sortedMonths.length - 2]!;
    const threshold = input.spendingChangeThresholdBps ?? 1000;
    if (previous.totalMinor > 0 && current.totalMinor !== previous.totalMinor) {
      const diff = current.totalMinor - previous.totalMinor;
      const diffBps = Math.round((diff * 10_000) / previous.totalMinor);
      if (Math.abs(diffBps) >= threshold) {
        const direction = diff > 0 ? 'higher' : 'lower';
        insights.push({
          key: `trend:${current.month}:${previous.month}`,
          category: 'spending_trend', severity: 'info',
          title: 'Recorded spending differs from the previous month',
          explanation: `Recorded spending in ${current.month} is ${money(current.totalMinor)}, ${Math.abs(diffBps / 100).toFixed(1)}% ${direction} than ${previous.month} (${money(previous.totalMinor)}).`,
          calculation: `(${current.totalMinor} − ${previous.totalMinor}) ÷ ${previous.totalMinor} = ${diffBps} basis points (${(diffBps / 100).toFixed(2)}%). Threshold ${threshold / 100}%.`,
          data: { month: current.month, previousMonth: previous.month, currentMinor: current.totalMinor, previousMinor: previous.totalMinor, differenceBasisPoints: diffBps, currency: input.currency },
          dismissible: true, asOfDate: asOf,
        });
      }
    }
  }
  // Stable ordering: category order then key.
  const categoryOrder: Record<FinancialInsight['category'], number> = { bill: 0, subscription: 1, budget: 2, planned_expense: 3, savings: 4, spending_trend: 5 };
  return insights.sort((a, b) => categoryOrder[a.category] - categoryOrder[b.category] || a.key.localeCompare(b.key));
}

export function filterDismissedInsights(insights: FinancialInsight[], prefs: { dismissedKeys?: string[]; disabledCategories?: string[] }): FinancialInsight[] {
  const dismissed = new Set(prefs.dismissedKeys ?? []); const disabled = new Set(prefs.disabledCategories ?? []);
  return insights.filter((i) => !dismissed.has(i.key) && !disabled.has(i.category));
}

/* ---------------------------------------------------------------- Financial calculators ---------------------- */

export interface CalculatorResult<T = unknown> {
  result: T;
  formula: string[];
  assumptions: string[];
  notice: string;
}

export function calculateSavingsTarget(input: { targetMinor: number; currentMinor?: number; monthlyContributionMinor: number; annualReturnBasisPoints?: number }): CalculatorResult<{ monthsToTarget: number | null; yearsToTarget: number | null; estimatedCompletionDate: string | null; totalContributionsMinor: number | null; hypotheticalGrowthMinor: number | null }> {
  const current = input.currentMinor ?? 0;
  assertMinor(input.targetMinor, 'targetMinor'); assertMinor(current, 'currentMinor'); assertMinor(input.monthlyContributionMinor, 'monthlyContributionMajor');
  if (input.targetMinor <= 0) throw new Error('Target must be positive');
  if (input.monthlyContributionMinor < 0 || current < 0) throw new Error('Amounts cannot be negative');
  const monthlyBp = Math.floor((input.annualReturnBasisPoints ?? 0) / 12);
  let balance = current; let months: number | null = current >= input.targetMinor ? 0 : null;
  let contributions = 0; let growth = 0;
  for (let m = 1; m <= 1200 && months === null; m++) {
    const g = monthlyBp > 0 ? mulRatio(balance, monthlyBp, 10_000) : 0;
    balance = balance + g + input.monthlyContributionMinor;
    contributions += input.monthlyContributionMinor; growth += g;
    if (balance >= input.targetMinor) months = m;
  }
  const today = new Date().toISOString().slice(0, 10);
  return {
    result: {
      monthsToTarget: months, yearsToTarget: months === null ? null : Math.round((months / 12) * 10) / 10,
      estimatedCompletionDate: months === null ? null : addMonthsIso(today, months),
      totalContributionsMinor: months === null ? null : contributions,
      hypotheticalGrowthMinor: months === null ? null : growth,
    },
    formula: [
      'Each month: balance = balance + round(balance × monthly rate) + monthly contribution.',
      'Completion is the first month the balance reaches the target.',
      input.annualReturnBasisPoints ? `Annual return is a hypothetical ${input.annualReturnBasisPoints / 100}% (monthly ${monthlyBp / 100}%).` : 'No investment return is assumed (0%).',
    ],
    assumptions: ['Contributions made at month end.', 'No inflation or taxes.', 'Maximum 1200 months simulated.'],
    notice: CALCULATOR_NOTICE,
  };
}

export function calculateMonthlyContributionRequired(input: { targetMinor: number; currentMinor?: number; months: number; annualReturnBasisPoints?: number }): CalculatorResult<{ monthlyContributionMinor: number; totalContributionsMinor: number }> {
  const current = input.currentMinor ?? 0;
  assertMinor(input.targetMinor, 'targetMinor'); assertMinor(current, 'currentMinor');
  if (input.months < 1 || input.months > 1200) throw new Error('Months must be between 1 and 1200');
  if (input.targetMinor <= current) return { result: { monthlyContributionMinor: 0, totalContributionsMinor: 0 }, formula: ['Target already reached from current savings.'], assumptions: [], notice: CALCULATOR_NOTICE };
  const monthlyBp = Math.floor((input.annualReturnBasisPoints ?? 0) / 12);
  const project = (monthly: number) => { let b = current; for (let i = 0; i < input.months; i++) b = b + (monthlyBp > 0 ? mulRatio(b, monthlyBp, 10_000) : 0) + monthly; return b; };
  let lo = 0; let hi = input.targetMinor;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (project(mid) >= input.targetMinor) hi = mid; else lo = mid + 1;
  }
  return {
    result: { monthlyContributionMinor: lo, totalContributionsMinor: lo * input.months },
    formula: ['Binary search for the smallest monthly contribution whose projected balance reaches the target after the chosen months.', 'balance grows at the optional monthly equivalent of the hypothetical annual return.'],
    assumptions: ['Contributions at month end.', 'Return is hypothetical and not guaranteed.', 'Rounded up to whole minor units.'],
    notice: CALCULATOR_NOTICE,
  };
}

export function calculateHouseholdAffordability(input: { monthlyNetIncomeMinor: number; monthlyEssentialExpensesMinor: number; monthlyDebtPaymentsMinor?: number; proposedNewPaymentMinor: number }): CalculatorResult<{ availableAfterEssentialsMinor: number; remainingAfterProposedMinor: number; proposedShareOfIncomeBasisPoints: number; housingCostRatioBasisPoints: number | null; affordable: boolean; note: string }> {
  for (const [k, v] of Object.entries(input)) if (!Number.isSafeInteger(v) || v < 0) throw new Error(`${k} must be a non-negative integer amount`);
  if (input.monthlyNetIncomeMinor <= 0) throw new Error('Monthly income must be greater than zero');
  const afterEssentials = input.monthlyNetIncomeMinor - input.monthlyEssentialExpensesMinor - (input.monthlyDebtPaymentsMinor ?? 0);
  const remaining = afterEssentials - input.proposedNewPaymentMinor;
  const shareBp = Math.round((input.proposedNewPaymentMinor * 10_000) / input.monthlyNetIncomeMinor);
  return {
    result: {
      availableAfterEssentialsMinor: afterEssentials,
      remainingAfterProposedMinor: remaining,
      proposedShareOfIncomeBasisPoints: shareBp,
      housingCostRatioBasisPoints: null,
      affordable: remaining >= 0,
      note: remaining >= 0 ? 'The proposed payment fits within the numbers you entered. This is not a lending decision or affordability certification.' : 'The proposed payment is higher than the amount left after the expenses you entered.',
    },
    formula: ['Available = monthly net income − essential expenses − existing debt payments.', 'Remaining = available − proposed monthly payment.', 'Share of income = proposed payment ÷ monthly net income.'],
    assumptions: ['You entered all essential expenses accurately.', 'No lending, credit or underwriting is performed.'],
    notice: CALCULATOR_NOTICE,
  };
}

export function calculateExpenseAllocation(input: { totalMinor: number; mode: AllocationMode; participantCount: number; percentages?: number[]; amounts?: number[] }): CalculatorResult<{ sharesMinor: number[]; mode: AllocationMode; totalMinor: number }> {
  const shares = computeAllocation(input.totalMinor, { mode: input.mode, participantCount: input.participantCount, percentages: input.percentages, amounts: input.amounts });
  return {
    result: { sharesMinor: shares, mode: input.mode, totalMinor: input.totalMinor },
    formula: input.mode === 'equal' ? ['Equal split with largest-remainder rounding so shares always sum exactly to the total.']
      : input.mode === 'percentage' ? ['Shares by basis points (100% = 10,000 bp) using largest-remainder rounding.']
        : ['Custom exact minor-unit amounts validated to sum to the total.'],
    assumptions: ['Percentages must total exactly 100%.', 'Custom amounts must reconcile with the total.'],
    notice: CALCULATOR_NOTICE,
  };
}

export function calculateEmergencyFund(input: { monthlyEssentialExpensesMinor: number; months: number; currentSavingsMinor?: number }): CalculatorResult<{ targetMinor: number; currentMinor: number; remainingMinor: number; fundedBasisPoints: number }> {
  assertMinor(input.monthlyEssentialExpensesMinor, 'monthlyEssentialExpensesMinor');
  if (input.monthlyEssentialExpensesMinor < 0) throw new Error('Expenses cannot be negative');
  if (!Number.isInteger(input.months) || input.months < 1 || input.months > 36) throw new Error('Choose 1 to 36 months of expenses');
  const target = input.monthlyEssentialExpensesMinor * input.months;
  const current = input.currentSavingsMinor ?? 0;
  assertMinor(current, 'currentSavingsMinor');
  return {
    result: { targetMinor: target, currentMinor: current, remainingMinor: Math.max(0, target - current), fundedBasisPoints: target > 0 ? Math.min(10_000, Math.round((current * 10_000) / target)) : 10_000 },
    formula: ['Emergency fund target = monthly essential expenses × number of months chosen.', 'Funded percentage = current savings ÷ target (capped at 100%).'],
    assumptions: ['Only expenses you classify as essential are included.', 'This is a planning target, not a recommendation of where to hold funds.'],
    notice: CALCULATOR_NOTICE,
  };
}

export function calculateTripBudget(input: { travelers: number; nights: number; transportMinorPerPerson: number; accommodationMinorPerNight: number; foodMinorPerPersonPerDay: number; activitiesMinorPerPerson: number; localTransportMinor?: number; bufferBasisPoints?: number }): CalculatorResult<{ subtotalMinor: number; bufferMinor: number; totalMinor: number; perPersonMinor: number; breakdown: Array<{ label: string; amountMinor: number }> }> {
  if (!Number.isInteger(input.travelers) || input.travelers < 1 || input.travelers > 50) throw new Error('Travelers must be between 1 and 50');
  if (!Number.isInteger(input.nights) || input.nights < 0 || input.nights > 365) throw new Error('Nights must be between 0 and 365');
  for (const [k, v] of Object.entries(input)) if (!Number.isSafeInteger(v) || v < 0) throw new Error(`${k} must be a non-negative integer`);
  const transport = input.transportMinorPerPerson * input.travelers;
  const accommodation = input.accommodationMinorPerNight * input.nights;
  const food = input.foodMinorPerPersonPerDay * input.travelers * (input.nights + 1);
  const activities = input.activitiesMinorPerPerson * input.travelers;
  const local = input.localTransportMinor ?? 0;
  const subtotal = transport + accommodation + food + activities + local;
  const bufferBp = input.bufferBasisPoints ?? 1000;
  const buffer = mulRatio(subtotal, bufferBp, 10_000);
  const total = subtotal + buffer;
  return {
    result: {
      subtotalMinor: subtotal, bufferMinor: buffer, totalMinor: total, perPersonMinor: Math.ceil(total / input.travelers),
      breakdown: [
        { label: 'Transport', amountMinor: transport }, { label: 'Accommodation', amountMinor: accommodation },
        { label: 'Food', amountMinor: food }, { label: 'Activities', amountMinor: activities },
        { label: 'Local transport', amountMinor: local }, { label: `Buffer (${bufferBp / 100}%)`, amountMinor: buffer },
      ],
    },
    formula: ['Transport = per-person transport × travelers.', 'Accommodation = nightly rate × nights.', 'Food = per-person daily food × travelers × (nights + 1 days).', 'Buffer = subtotal × buffer basis points ÷ 10,000.', 'Total = subtotal + buffer.'],
    assumptions: ['All amounts are in the same currency.', 'Estimates only — no bookings or live prices are included.'],
    notice: CALCULATOR_NOTICE,
  };
}

export function calculateRenovationBudget(input: { rooms: Array<{ room: string; materialsMinor: number; labourMinor: number; contingencyBasisPoints?: number }>; permitFeesMinor?: number; designerFeesMinor?: number }): CalculatorResult<{ totalMinor: number; lines: Array<{ room: string; materialsMinor: number; labourMinor: number; contingencyMinor: number; subtotalMinor: number }> }> {
  let total = 0;
  const lines = input.rooms.map((r) => {
    assertMinor(r.materialsMinor, 'materials'); assertMinor(r.labourMinor, 'labour');
    const contingency = mulRatio(r.materialsMinor + r.labourMinor, r.contingencyBasisPoints ?? 1000, 10_000);
    const subtotal = r.materialsMinor + r.labourMinor + contingency;
    total += subtotal;
    return { room: r.room, materialsMinor: r.materialsMinor, labourMinor: r.labourMinor, contingencyMinor: contingency, subtotalMinor: subtotal };
  });
  total += (input.permitFeesMinor ?? 0) + (input.designerFeesMinor ?? 0);
  return {
    result: { totalMinor: total, lines: [...lines, { room: 'Fees', materialsMinor: 0, labourMinor: (input.permitFeesMinor ?? 0) + (input.designerFeesMinor ?? 0), contingencyMinor: 0, subtotalMinor: (input.permitFeesMinor ?? 0) + (input.designerFeesMinor ?? 0) }] },
    formula: ['Per room: materials + labour + contingency (default 10% of materials + labour).', 'Total = sum of room subtotals + permit fees + designer fees.'],
    assumptions: ['Planning estimate only — not a professional quotation.', 'Verify measurements, permits and local regulations with qualified professionals.'],
    notice: CALCULATOR_NOTICE,
  };
}

export function calculateSubscriptionCosts(subscriptions: Array<{ title: string; amountMinor: number; frequency: RecurringFrequency; customDays?: number | null }>): CalculatorResult<{ monthlyMinor: number; annualMinor: number; lines: Array<{ title: string; monthlyMinor: number; annualMinor: number }> }> {
  let monthly = 0; let annual = 0;
  const lines = subscriptions.map((s) => {
    const est = estimateRecurring(s.amountMinor, s.frequency, s.customDays ?? undefined);
    monthly += est.monthlyMinor; annual += est.annualMinor;
    return { title: s.title, monthlyMinor: est.monthlyMinor, annualMinor: est.annualMinor };
  });
  return {
    result: { monthlyMinor: monthly, annualMinor: annual, lines },
    formula: ['Weekly × 52, biweekly × 26, monthly × 12, quarterly × 4, annual × 1, then annual ÷ 12 for the monthly equivalent (integer rounding).'],
    assumptions: ['Uses the amounts you entered; prices may change.'],
    notice: CALCULATOR_NOTICE,
  };
}

export function calculateAnnualHouseholdExpenses(input: { monthlyExpenses: Array<{ category: string; amountMinor: number }>; annualOneOffs?: Array<{ category: string; amountMinor: number }> }): CalculatorResult<{ annualMinor: number; byCategory: Array<{ category: string; annualMinor: number }>; monthlyAverageMinor: number }> {
  const byCat = new Map<string, number>();
  for (const e of input.monthlyExpenses) {
    assertMinor(e.amountMinor, 'monthly expense');
    byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amountMinor * 12);
  }
  for (const e of input.annualOneOffs ?? []) {
    assertMinor(e.amountMinor, 'annual expense');
    byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amountMinor);
  }
  const byCategory = [...byCat.entries()].map(([category, annualMinor]) => ({ category, annualMinor })).sort((a, b) => b.annualMinor - a.annualMinor || a.category.localeCompare(b.category));
  const annual = byCategory.reduce((a, c) => a + c.annualMinor, 0);
  return {
    result: { annualMinor: annual, byCategory, monthlyAverageMinor: Math.round(annual / 12) },
    formula: ['Annual = (sum of monthly amounts × 12) + annual one-off amounts.', 'Monthly average = annual total ÷ 12, rounded to the nearest minor unit.'],
    assumptions: ['Monthly amounts are treated as recurring for all 12 months.'],
    notice: CALCULATOR_NOTICE,
  };
}

export interface DebtRepaymentScheduleResult {
  months: number;
  totalPaidMinor: number;
  totalHypotheticalInterestMinor: number;
  schedule: Array<{ month: number; openingBalanceMinor: number; interestMinor: number; paymentMinor: number; principalMinor: number; closingBalanceMinor: number }>;
  neverRepaid: boolean;
}

/** Hypothetical repayment illustration. Uses a monthly rate derived from annual basis points (integer floor). No lending. */
export function calculateDebtRepaymentSchedule(input: { principalMinor: number; annualInterestBasisPoints: number; monthlyPaymentMinor: number; maxMonths?: number }): CalculatorResult<DebtRepaymentScheduleResult> {
  assertMinor(input.principalMinor, 'principalMinor'); assertMinor(input.monthlyPaymentMinor, 'monthlyPaymentMinor');
  if (input.principalMinor <= 0) throw new Error('Principal must be positive');
  if (input.monthlyPaymentMinor <= 0) throw new Error('Monthly payment must be positive');
  if (!Number.isSafeInteger(input.annualInterestBasisPoints) || input.annualInterestBasisPoints < 0 || input.annualInterestBasisPoints > 10000) throw new Error('Annual interest must be between 0% and 100% in basis points');
  const monthlyBp = Math.floor(input.annualInterestBasisPoints / 12);
  const maxMonths = Math.min(input.maxMonths ?? 600, 600);
  let balance = input.principalMinor; let totalInterest = 0; let totalPaid = 0; let neverRepaid = false;
  const schedule: DebtRepaymentScheduleResult['schedule'] = [];
  let m = 0;
  while (balance > 0 && m < maxMonths) {
    m++;
    const opening = balance;
    const interest = monthlyBp > 0 ? mulRatio(balance, monthlyBp, 10_000) : 0;
    const payment = Math.min(input.monthlyPaymentMinor, opening + interest);
    if (interest > 0 && input.monthlyPaymentMinor <= interest && m === 1) { neverRepaid = true; break; }
    const principal = payment - interest;
    balance = Math.max(0, opening - principal);
    totalInterest += interest; totalPaid += payment;
    schedule.push({ month: m, openingBalanceMinor: opening, interestMinor: interest, paymentMinor: payment, principalMinor: principal, closingBalanceMinor: balance });
  }
  if (balance > 0) neverRepaid = true;
  return {
    result: { months: schedule.length, totalPaidMinor: totalPaid, totalHypotheticalInterestMinor: totalInterest, schedule, neverRepaid },
    formula: ['Monthly interest = opening balance × (annual rate ÷ 12) rounded half away from zero.', 'Principal repaid = payment − interest.', 'Closing balance = opening balance − principal repaid.'],
    assumptions: ['Fixed rate for the whole schedule.', 'No fees, penalties or rate changes.', 'Hypothetical illustration only — not a loan offer or repayment advice.'],
    notice: CALCULATOR_NOTICE,
  };
}

export const financialCalculatorDefinitions = [
  { key: 'savings_target', title: 'Savings target', description: 'How long until a savings target is reached.' },
  { key: 'monthly_contribution', title: 'Monthly contribution required', description: 'Contribution needed to reach a target in a chosen time.' },
  { key: 'household_affordability', title: 'Household affordability', description: 'Check a proposed payment against entered income and expenses.' },
  { key: 'expense_allocation', title: 'Expense allocation', description: 'Equal, percentage or custom split with exact totals.' },
  { key: 'emergency_fund', title: 'Emergency fund planning', description: 'Months of essential expenses as a target.' },
  { key: 'trip_budget', title: 'Trip budget', description: 'Transport, stay, food, activities and optional buffer.' },
  { key: 'renovation_budget', title: 'Renovation budget', description: 'Room-by-room materials, labour and contingency.' },
  { key: 'subscription_costs', title: 'Subscription costs', description: 'Monthly and annual equivalent of subscriptions.' },
  { key: 'annual_household_expenses', title: 'Annual household expenses', description: 'Annualise monthly spending plus one-off costs.' },
  { key: 'debt_repayment_schedule', title: 'Hypothetical debt repayment', description: 'Illustrative repayment schedule at a fixed rate.' },
] as const;

export type FinancialCalculatorKey = (typeof financialCalculatorDefinitions)[number]['key'];

export function runFinancialCalculator(key: FinancialCalculatorKey, input: Record<string, unknown>): CalculatorResult {
  switch (key) {
    case 'savings_target': return calculateSavingsTarget(input as unknown as Parameters<typeof calculateSavingsTarget>[0]);
    case 'monthly_contribution': return calculateMonthlyContributionRequired(input as unknown as Parameters<typeof calculateMonthlyContributionRequired>[0]);
    case 'household_affordability': return calculateHouseholdAffordability(input as unknown as Parameters<typeof calculateHouseholdAffordability>[0]);
    case 'expense_allocation': return calculateExpenseAllocation(input as unknown as Parameters<typeof calculateExpenseAllocation>[0]);
    case 'emergency_fund': return calculateEmergencyFund(input as unknown as Parameters<typeof calculateEmergencyFund>[0]);
    case 'trip_budget': return calculateTripBudget(input as unknown as Parameters<typeof calculateTripBudget>[0]);
    case 'renovation_budget': return calculateRenovationBudget(input as unknown as Parameters<typeof calculateRenovationBudget>[0]);
    case 'subscription_costs': return calculateSubscriptionCosts((input.subscriptions ?? []) as Parameters<typeof calculateSubscriptionCosts>[0]);
    case 'annual_household_expenses': return calculateAnnualHouseholdExpenses(input as unknown as Parameters<typeof calculateAnnualHouseholdExpenses>[0]);
    case 'debt_repayment_schedule': return calculateDebtRepaymentSchedule(input as unknown as Parameters<typeof calculateDebtRepaymentSchedule>[0]);
  }
}

export { allocateByWeights, currencySpec };
