/**
 * Fixed-precision financial arithmetic for Our Life.
 *
 * All recorded amounts are integer minor units (cents/pence/fils). No ledger calculation uses
 * floating point. Rounding is deterministic (half away from zero) and always documented.
 */

export interface CurrencySpec {
  code: string;
  name: string;
  /** Number of decimal digits in the minor unit (USD = 2, KWD = 3, JPY = 0). */
  decimals: number;
  symbol: string;
}

/** Currencies supported as initial display/reporting currencies. */
export const supportedCurrencies: readonly CurrencySpec[] = [
  { code: 'USD', name: 'US Dollar', decimals: 2, symbol: '$' },
  { code: 'AED', name: 'UAE Dirham', decimals: 2, symbol: 'د.إ' },
  { code: 'SAR', name: 'Saudi Riyal', decimals: 2, symbol: '﷼' },
  { code: 'GBP', name: 'British Pound', decimals: 2, symbol: '£' },
  { code: 'EUR', name: 'Euro', decimals: 2, symbol: '€' },
  { code: 'LKR', name: 'Sri Lankan Rupee', decimals: 2, symbol: 'Rs' },
  { code: 'INR', name: 'Indian Rupee', decimals: 2, symbol: '₹' },
  { code: 'PKR', name: 'Pakistani Rupee', decimals: 2, symbol: '₨' },
  { code: 'MYR', name: 'Malaysian Ringgit', decimals: 2, symbol: 'RM' },
  { code: 'IDR', name: 'Indonesian Rupiah', decimals: 2, symbol: 'Rp' },
  { code: 'CAD', name: 'Canadian Dollar', decimals: 2, symbol: 'C$' },
  { code: 'AUD', name: 'Australian Dollar', decimals: 2, symbol: 'A$' },
  { code: 'SGD', name: 'Singapore Dollar', decimals: 2, symbol: 'S$' },
] as const;

/** Extra precision examples kept for correctness tests and future currencies. */
export const precisionExamples: readonly CurrencySpec[] = [
  { code: 'JPY', name: 'Japanese Yen', decimals: 0, symbol: '¥' },
  { code: 'KWD', name: 'Kuwaiti Dinar', decimals: 3, symbol: 'د.ك' },
];

const specs = new Map([...supportedCurrencies, ...precisionExamples].map((c) => [c.code, c]));

export function currencySpec(code: string): CurrencySpec {
  const spec = specs.get(code.toUpperCase());
  if (!spec) throw new Error(`Unsupported currency: ${code}`);
  return spec;
}

export function isSupportedCurrency(code: string): boolean {
  return supportedCurrencies.some((c) => c.code === code.toUpperCase());
}

export const currencyCodes = supportedCurrencies.map((c) => c.code);

/** Half away from zero on an integer division. Safe for negative values. */
export function divRoundHalfAway(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new Error('Division by zero');
  const negative = (numerator < 0n) !== (denominator < 0n);
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const q = n / d;
  const r = n % d;
  const rounded = r * 2n >= d ? q + 1n : q;
  return negative ? -rounded : rounded;
}

function assertSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${label} must be a safe integer (minor units)`);
}

export function assertMinor(value: number, label = 'amount'): number {
  assertSafeInteger(value, label);
  return value;
}

export function zero(): number {
  return 0;
}

export function addMinor(...amounts: number[]): number {
  let total = 0;
  for (const a of amounts) {
    assertSafeInteger(a, 'amount');
    total += a;
  }
  assertSafeInteger(total, 'total');
  return total;
}

export function subMinor(a: number, b: number): number {
  assertSafeInteger(a, 'a');
  assertSafeInteger(b, 'b');
  return a - b;
}

export function negateMinor(a: number): number {
  assertSafeInteger(a, 'amount');
  return -a;
}

/**
 * Parses a human decimal string (or integer minor units when `minor` is true) into integer minor units.
 * Rejects more fractional digits than the currency supports instead of silently rounding user input.
 */
export function parseAmount(input: string | number, currency: string, options: { minor?: boolean } = {}): number {
  const spec = currencySpec(currency);
  if (options.minor) {
    const value = typeof input === 'number' ? input : Number(String(input).trim());
    if (!Number.isSafeInteger(value)) throw new Error('Minor units must be an integer');
    return value;
  }
  const raw = String(input).trim().replace(/,/g, '');
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(raw)) throw new Error('Enter a valid amount');
  const negative = raw.startsWith('-');
  const unsigned = raw.replace(/^[+-]/, '');
  const [wholeRaw = '0', fracRaw = ''] = unsigned.split('.');
  if (fracRaw.length > spec.decimals) {
    throw new Error(`${spec.code} supports at most ${spec.decimals} decimal place${spec.decimals === 1 ? '' : 's'}`);
  }
  const frac = fracRaw.padEnd(spec.decimals, '0');
  const digits = `${wholeRaw.replace(/^0+(?=\d)/, '')}${frac}` || '0';
  const value = BigInt(digits);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount is too large');
  const result = Number(value);
  return negative && result !== 0 ? -result : result;
}

export function amountToDecimalString(minor: number, currency: string): string {
  assertSafeInteger(minor, 'amount');
  const { decimals } = currencySpec(currency);
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor).toString().padStart(decimals + 1, '0');
  if (decimals === 0) return `${sign}${abs}`;
  return `${sign}${abs.slice(0, -decimals)}.${abs.slice(-decimals)}`;
}

/** Formats integer minor units for display without float arithmetic. */
export function formatMinor(minor: number, currency: string, locale = 'en', options: { showCode?: boolean } = {}): string {
  assertSafeInteger(minor, 'amount');
  const spec = currencySpec(currency);
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const scale = 10 ** spec.decimals;
  const whole = Math.floor(abs / scale);
  const frac = abs % scale;
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const wholeText = fmt.format(whole);
  const fracText = spec.decimals > 0 ? `.${String(frac).padStart(spec.decimals, '0')}` : '';
  // Use the locale currency pattern where possible, replacing numbers with exact digit strings.
  try {
    const pattern = new Intl.NumberFormat(locale, { style: 'currency', currency: spec.code, minimumFractionDigits: spec.decimals, maximumFractionDigits: spec.decimals }).formatToParts(0);
    let out = '';
    for (const p of pattern) {
      if (p.type === 'integer') out += `${sign}${wholeText}`;
      else if (p.type === 'group') { /* wholeText is already grouped by Intl */ }
      else if (p.type === 'decimal') out += '.';
      else if (p.type === 'fraction') out += String(frac).padStart(spec.decimals, '0');
      else if (p.type === 'minusSign') { /* sign is attached to the integer part */ }
      else out += p.value;
    }
    if (options.showCode) return `${out} ${spec.code}`;
    return out || `${sign}${spec.symbol}${wholeText}${fracText}`;
  } catch {
    return `${sign}${spec.symbol}${wholeText}${fracText}${options.showCode ? ` ${spec.code}` : ''}`;
  }
}

/** Multiplies an integer minor amount by an integer ratio (numerator / denominator), half away from zero. */
export function mulRatio(minor: number, numerator: number, denominator: number): number {
  assertSafeInteger(minor, 'amount');
  assertSafeInteger(numerator, 'numerator');
  assertSafeInteger(denominator, 'denominator');
  if (denominator <= 0) throw new Error('Denominator must be positive');
  const result = divRoundHalfAway(BigInt(minor) * BigInt(numerator), BigInt(denominator));
  if (result > BigInt(Number.MAX_SAFE_INTEGER) || result < BigInt(Number.MIN_SAFE_INTEGER)) throw new RangeError('Result out of range');
  return Number(result);
}

/** Percent is expressed in basis points: 12.5% = 1250 bp, 100% = 10000 bp. */
export function percentOf(minor: number, basisPoints: number): number {
  if (!Number.isSafeInteger(basisPoints)) throw new Error('Basis points must be an integer');
  return mulRatio(minor, basisPoints, 10_000);
}

/** Deterministic largest-remainder allocation. Sum of returned shares always equals `total`. */
export function allocateByWeights(total: number, weights: number[]): number[] {
  assertSafeInteger(total, 'total');
  if (!weights.length) throw new Error('At least one share is required');
  if (weights.some((w) => !Number.isSafeInteger(w) || w < 0)) throw new Error('Weights must be non-negative integers');
  // BigInt throughout: (amount × weight) can exceed 2^53 for large validated amounts, where float
  // division/remainder would silently misallocate and break the exact-sum invariant.
  const weightTotal = weights.reduce((a, b) => a + BigInt(b), 0n);
  if (weightTotal <= 0n) throw new Error('Weights must total more than zero');
  const sign = total < 0 ? -1 : 1;
  const abs = BigInt(Math.abs(total));
  const base = weights.map((w) => Number((abs * BigInt(w)) / weightTotal));
  let remainder = Number(abs) - base.reduce((a, b) => a + b, 0);
  const order = weights
    .map((w, i) => ({ i, rem: (abs * BigInt(w)) % weightTotal }))
    .sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.i - b.i));
  for (const entry of order) {
    if (remainder <= 0) break;
    base[entry.i]! += 1;
    remainder -= 1;
  }
  return base.map((v) => v * sign);
}

/** Equal split in minor units using largest remainder so sums are exact. */
export function splitEqual(total: number, participants: number): number[] {
  if (!Number.isInteger(participants) || participants < 1 || participants > 50) throw new Error('Participants must be between 1 and 50');
  return allocateByWeights(total, Array.from({ length: participants }, () => 1));
}

export type AllocationMode = 'equal' | 'percentage' | 'custom';

export interface AllocationInput {
  mode: AllocationMode;
  /** For percentage mode: basis points per participant (must sum to 10,000). */
  percentages?: number[];
  /** For custom mode: exact minor amounts per participant (must sum to total). */
  amounts?: number[];
  participantCount: number;
}

/** Validates and computes expense allocations. The returned shares always sum to `totalMinor`. */
export function computeAllocation(totalMinor: number, input: AllocationInput): number[] {
  assertSafeInteger(totalMinor, 'totalMinor');
  const n = input.participantCount;
  if (!Number.isInteger(n) || n < 1 || n > 50) throw new Error('Participant count must be between 1 and 50');
  if (input.mode === 'equal') return splitEqual(totalMinor, n);
  if (input.mode === 'percentage') {
    const pct = input.percentages ?? [];
    if (pct.length !== n) throw new Error('Percentage split needs one value per participant');
    if (pct.some((p) => !Number.isSafeInteger(p) || p < 0)) throw new Error('Percentages must be non-negative integers in basis points');
    if (pct.reduce((a, b) => a + b, 0) !== 10_000) throw new Error('Percentages must total exactly 100%');
    return allocateByWeights(totalMinor, pct);
  }
  const amt = input.amounts ?? [];
  if (amt.length !== n) throw new Error('Custom split needs one amount per participant');
  if (amt.some((a) => !Number.isSafeInteger(a))) throw new Error('Custom split amounts must be integer minor units');
  // For positive totals custom amounts must be >= 0; refunds/negative adjustments may also be negative.
  if (totalMinor >= 0 && amt.some((a) => a < 0)) throw new Error('Custom split amounts cannot be negative for a positive total');
  if (totalMinor < 0 && amt.some((a) => a > 0)) throw new Error('Custom split amounts cannot be positive for a negative total');
  const sum = amt.reduce((a, b) => a + b, 0);
  if (sum !== totalMinor) throw new Error(`Custom split must add up to the total (${amountToDecimalString(totalMinor, 'USD')} USD equivalent in minor units)`);
  return [...amt];
}

/** Validates that stored allocations exactly reconcile with the transaction total. */
export function allocationsReconcile(totalMinor: number, shares: number[]): boolean {
  assertSafeInteger(totalMinor, 'totalMinor');
  return shares.every(Number.isSafeInteger) && shares.reduce((a, b) => a + b, 0) === totalMinor;
}

/* ------------------------------------------------------------------ Budgets ------------------------------------ */

export interface BudgetLine {
  category: string;
  plannedMinor: number;
  actualMinor: number;
  rolloverMinor?: number;
}

export interface BudgetSummary {
  plannedMinor: number;
  actualMinor: number;
  remainingMinor: number;
  rolloverAppliedMinor: number;
  utilizationBasisPoints: number | null;
  categories: Array<BudgetLine & { remainingMinor: number; utilizationBasisPoints: number | null; overBudget: boolean }>;
}

/** Budget vs actual summary. Never emits shame language; over-budget is a neutral fact. */
export function summarizeBudget(lines: BudgetLine[], options: { rollover?: boolean } = {}): BudgetSummary {
  const categories = lines.map((line) => {
    const rollover = options.rollover ? (line.rolloverMinor ?? 0) : 0;
    const effective = addMinor(line.plannedMinor, rollover);
    const remaining = subMinor(effective, line.actualMinor);
    return {
      ...line,
      rolloverMinor: rollover,
      remainingMinor: remaining,
      utilizationBasisPoints: effective > 0 ? mulRatio(line.actualMinor, 10_000, effective) : null,
      overBudget: remaining < 0,
    };
  });
  const planned = categories.reduce((a, c) => a + c.plannedMinor, 0);
  const actual = categories.reduce((a, c) => a + c.actualMinor, 0);
  const rollover = categories.reduce((a, c) => a + (c.rolloverMinor ?? 0), 0);
  const effective = planned + rollover;
  return {
    plannedMinor: planned,
    actualMinor: actual,
    remainingMinor: effective - actual,
    rolloverAppliedMinor: rollover,
    utilizationBasisPoints: effective > 0 ? mulRatio(actual, 10_000, effective) : null,
    categories,
  };
}

/* ------------------------------------------------------- Recurring obligations ---------------------------------- */

export const recurringFrequencies = ['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'annual', 'custom_days'] as const;
export type RecurringFrequency = (typeof recurringFrequencies)[number];

/** Estimated monthly and annual cost of a recurring item, deterministic integer arithmetic. */
export function estimateRecurring(amountMinor: number, frequency: RecurringFrequency, customDays?: number): { monthlyMinor: number; annualMinor: number } {
  assertSafeInteger(amountMinor, 'amountMinor');
  let annualMinor: number;
  switch (frequency) {
    case 'weekly': annualMinor = mulRatio(amountMinor, 52, 1); break;
    case 'biweekly': annualMinor = mulRatio(amountMinor, 26, 1); break;
    case 'monthly': annualMinor = mulRatio(amountMinor, 12, 1); break;
    case 'quarterly': annualMinor = mulRatio(amountMinor, 4, 1); break;
    case 'semiannual': annualMinor = mulRatio(amountMinor, 2, 1); break;
    case 'annual': annualMinor = amountMinor; break;
    case 'custom_days': {
      const days = customDays ?? 30;
      if (!Number.isInteger(days) || days < 1 || days > 3660) throw new Error('Custom interval must be between 1 and 3660 days');
      annualMinor = mulRatio(amountMinor, 365, days);
      break;
    }
  }
  return { monthlyMinor: mulRatio(annualMinor, 1, 12), annualMinor };
}

export type LifeRecurrenceFrequency = RecurringFrequency | 'daily' | 'yearly';

/** Advances a date (YYYY-MM-DD) by one period while clamping to the end of shorter months. */
export function addRecurringPeriod(dateIso: string, frequency: LifeRecurrenceFrequency, unitCount = 1, customDays?: number): string {
  const [y, m, d] = dateIso.split('-').map(Number) as [number, number, number];
  if (frequency === 'custom_days') {
    const days = customDays ?? 30;
    const dt = new Date(Date.UTC(y, m - 1, d + unitCount * days));
    return dt.toISOString().slice(0, 10);
  }
  if (frequency === 'daily') {
    const dt = new Date(Date.UTC(y, m - 1, d + unitCount));
    return dt.toISOString().slice(0, 10);
  }
  if (frequency === 'weekly' || frequency === 'biweekly') {
    const days = (frequency === 'weekly' ? 7 : 14) * unitCount;
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
  }
  const months = frequency === 'yearly' ? 12
    : frequency === 'monthly' ? 1
      : frequency === 'quarterly' ? 3
        : frequency === 'semiannual' ? 6
          : frequency === 'annual' ? 12 : 0;
  const totalMonths = (y * 12 + (m - 1)) + months * unitCount;
  const ny = Math.floor(totalMonths / 12);
  const nm = (totalMonths % 12) + 1;
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

/* ------------------------------------------------------------- Savings projection ------------------------------ */

export interface SavingsProjectionInput {
  targetMinor: number;
  currentMinor: number;
  monthlyContributionMinor: number;
  /** Optional hypothetical monthly return in basis points (e.g. 100 = 1%/month). Default 0. */
  monthlyReturnBasisPoints?: number;
  targetDate?: string | null;
  fromDate?: string;
  maxMonths?: number;
}

export interface SavingsProjectionResult {
  targetMinor: number;
  currentMinor: number;
  monthlyContributionMinor: number;
  assumption: { monthlyReturnBasisPoints: number; label: string };
  monthsToTarget: number | null;
  estimatedCompletionDate: string | null;
  monthsUntilTargetDate: number | null;
  requiredMonthlyContributionMinor: number | null;
  projectedAtTargetDateMinor: number | null;
  onTrackAtTargetDate: boolean | null;
  formula: string[];
}

/** Months between two ISO dates (calendar months, ignoring day-of-month partials). */
export function monthsBetween(fromIso: string, toIso: string): number {
  const [fy, fm] = fromIso.split('-').map(Number) as [number, number];
  const [ty, tm] = toIso.split('-').map(Number) as [number, number];
  return (ty - fy) * 12 + (tm - fm);
}

/** Deterministic monthly compounding using integer basis points. Zero-return default is exact. */
export function projectSavings(input: SavingsProjectionInput): SavingsProjectionResult {
  assertSafeInteger(input.targetMinor, 'targetMinor');
  assertSafeInteger(input.currentMinor, 'currentMinor');
  assertSafeInteger(input.monthlyContributionMinor, 'monthlyContributionMinor');
  if (input.targetMinor <= 0) throw new Error('Target amount must be positive');
  if (input.currentMinor < 0) throw new Error('Current savings cannot be negative');
  if (input.monthlyContributionMinor < 0) throw new Error('Monthly contribution cannot be negative');
  const rate = input.monthlyReturnBasisPoints ?? 0;
  if (!Number.isSafeInteger(rate) || rate < 0 || rate > 2000) throw new Error('Hypothetical monthly return must be between 0% and 20%');
  if (input.monthlyContributionMinor === 0 && rate === 0 && input.currentMinor < input.targetMinor) {
    return {
      targetMinor: input.targetMinor, currentMinor: input.currentMinor, monthlyContributionMinor: 0,
      assumption: { monthlyReturnBasisPoints: 0, label: 'No investment return assumed' },
      monthsToTarget: null, estimatedCompletionDate: null, monthsUntilTargetDate: null, requiredMonthlyContributionMinor: null,
      projectedAtTargetDateMinor: null, onTrackAtTargetDate: null,
      formula: ['New balance = previous balance + monthly contribution (+ assumed return, if entered)'],
    };
  }
  const maxMonths = Math.min(input.maxMonths ?? 1200, 1200);
  let balance = input.currentMinor;
  let months: number | null = balance >= input.targetMinor ? 0 : null;
  const balanceAfter = (start: number, monthCount: number): number => {
    let b = start;
    for (let i = 0; i < monthCount; i++) {
      // Return applied to existing balance first, then contribution added at month end.
      const growth = rate > 0 ? mulRatio(b, rate, 10_000) : 0;
      b = b + growth + input.monthlyContributionMinor;
    }
    return b;
  };
  if (months === null) {
    let b = balance;
    for (let i = 1; i <= maxMonths; i++) {
      const growth = rate > 0 ? mulRatio(b, rate, 10_000) : 0;
      b = b + growth + input.monthlyContributionMinor;
      if (b >= input.targetMinor) { months = i; balance = b; break; }
      balance = b;
    }
  }
  const fromDate = input.fromDate ?? new Date().toISOString().slice(0, 10);
  const estimatedCompletionDate = months === null ? null : addMonthsIso(fromDate, months);
  const monthsUntilTargetDate = input.targetDate ? Math.max(0, monthsBetween(fromDate, input.targetDate)) : null;
  let requiredMonthly: number | null = null;
  let projectedAtTarget: number | null = null;
  let onTrack: boolean | null = null;
  if (monthsUntilTargetDate !== null) {
    projectedAtTarget = balanceAfter(input.currentMinor, monthsUntilTargetDate);
    onTrack = projectedAtTarget >= input.targetMinor;
    if (monthsUntilTargetDate <= 0) requiredMonthly = Math.max(0, input.targetMinor - input.currentMinor);
    else if (rate === 0) {
      const diff = BigInt(input.targetMinor) - BigInt(input.currentMinor);
      requiredMonthly = diff <= 0n ? 0 : Number((diff + BigInt(monthsUntilTargetDate) - 1n) / BigInt(monthsUntilTargetDate));
    }
    else {
      // Binary search the minimal monthly contribution reaching the target with the assumed return.
      let lo = 0; let hi = Math.max(input.targetMinor, 1);
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (balanceAfter(input.currentMinor, monthsUntilTargetDate) >= 0 && projectWith(rate, input.currentMinor, mid, monthsUntilTargetDate) >= input.targetMinor) hi = mid;
        else lo = mid + 1;
      }
      requiredMonthly = lo;
    }
  }
  const formula = [
    'Balance starts at recorded savings.',
    'Each month: balance = balance + round(balance × monthly return) + planned monthly contribution.',
    rate === 0 ? 'No investment return is assumed (default).' : `Hypothetical return assumption: ${rate / 100}% per month — not a guarantee or recommendation.`,
    'Estimated completion date comes from the first month the projected balance reaches the target.',
  ];
  return {
    targetMinor: input.targetMinor, currentMinor: input.currentMinor, monthlyContributionMinor: input.monthlyContributionMinor,
    assumption: { monthlyReturnBasisPoints: rate, label: rate === 0 ? 'No investment return assumed' : 'User-entered hypothetical return assumption' },
    monthsToTarget: months, estimatedCompletionDate, monthsUntilTargetDate, requiredMonthlyContributionMinor: requiredMonthly,
    projectedAtTargetDateMinor: projectedAtTarget, onTrackAtTargetDate: onTrack, formula,
  };
}

function projectWith(rateBp: number, current: number, monthly: number, months: number): number {
  let b = current;
  for (let i = 0; i < months; i++) b = b + (rateBp > 0 ? mulRatio(b, rateBp, 10_000) : 0) + monthly;
  return b;
}

export function addMonthsIso(dateIso: string, months: number): string {
  return addRecurringPeriod(dateIso, 'monthly', months);
}

/* ------------------------------------------------------------- Exchange rates ---------------------------------- */

export interface ExchangeRateSnapshot {
  id?: string;
  baseCurrency: string;
  quoteCurrency: string;
  /** Target major units per 1 base major unit, as an exact rational number. */
  rateNumerator: number;
  rateDenominator: number;
  source: 'user_entered' | 'licensed_provider' | 'manual_reference';
  provider?: string | null;
  effectiveAt: number;
  capturedAt: number;
  note?: string | null | undefined;
}

export interface ConvertedAmount {
  minor: number;
  currency: string;
  originalMinor: number;
  originalCurrency: string;
  rateSnapshot: ExchangeRateSnapshot;
  formattedRate: string;
}

/** Converts using an explicit stored snapshot — never a live or current rate. */
export function convertWithSnapshot(amountMinor: number, fromCurrency: string, toCurrency: string, snapshot: ExchangeRateSnapshot): ConvertedAmount {
  assertSafeInteger(amountMinor, 'amountMinor');
  const from = currencySpec(fromCurrency);
  const to = currencySpec(toCurrency);
  if (snapshot.baseCurrency !== from.code || snapshot.quoteCurrency !== to.code) throw new Error('Exchange rate snapshot does not match these currencies');
  if (snapshot.rateDenominator <= 0 || snapshot.rateNumerator < 0) throw new Error('Invalid exchange rate snapshot');
  const numerator = BigInt(amountMinor) * BigInt(snapshot.rateNumerator) * (10n ** BigInt(to.decimals));
  const denominator = BigInt(snapshot.rateDenominator) * (10n ** BigInt(from.decimals));
  const converted = divRoundHalfAway(numerator, denominator);
  if (converted > BigInt(Number.MAX_SAFE_INTEGER) || converted < BigInt(Number.MIN_SAFE_INTEGER)) throw new RangeError('Converted amount out of range');
  // Human-readable rate: numerator/denominator major units, shown to 6dp with trailing zeros trimmed.
  const scaledRate = divRoundHalfAway(BigInt(snapshot.rateNumerator) * 1_000_000n, BigInt(snapshot.rateDenominator));
  const rateDigits = scaledRate.toString().padStart(7, '0');
  const rateText = `${rateDigits.slice(0, -6)}.${rateDigits.slice(-6)}`.replace(/\.?0+$/, '') || '0';
  return {
    minor: Number(converted), currency: to.code, originalMinor: amountMinor, originalCurrency: from.code, rateSnapshot: snapshot,
    formattedRate: `1 ${from.code} = ${rateText} ${to.code}`,
  };
}

export interface RateInput {
  baseCurrency: string;
  quoteCurrency: string;
  /** Decimal string such as "3.6725". Converted exactly to a rational with denominator 10^scale. */
  rate: string;
  source?: ExchangeRateSnapshot['source'];
  provider?: string;
  effectiveAt?: number;
  capturedAt?: number;
  note?: string | null | undefined;
}

export function makeRateSnapshot(input: RateInput): ExchangeRateSnapshot {
  const base = currencySpec(input.baseCurrency).code;
  const quote = currencySpec(input.quoteCurrency).code;
  if (input.rate.trim() === '' || !/^\d+(\.\d+)?$/.test(input.rate.trim())) throw new Error('Enter a positive exchange rate');
  const [whole, frac = ''] = input.rate.trim().split('.');
  if (frac.length > 10) throw new Error('Exchange rate supports at most 10 decimal places');
  const denominator = 10 ** frac.length;
  const numerator = Number(`${whole}${frac}` || '0');
  if (numerator <= 0) throw new Error('Exchange rate must be greater than zero');
  if (!Number.isSafeInteger(numerator)) throw new RangeError('Exchange rate is too large');
  return {
    baseCurrency: base, quoteCurrency: quote, rateNumerator: numerator, rateDenominator: denominator,
    source: input.source ?? 'user_entered', provider: input.provider ?? null,
    effectiveAt: input.effectiveAt ?? Date.now(), capturedAt: input.capturedAt ?? Date.now(), note: input.note ?? null,
  };
}

/** Formats minor units in a requested display currency with locale/regional options. */
export function formatCurrency(minor: number, currency: string, options: { locale?: string; showCode?: boolean } = {}): string {
  return formatMinor(minor, currency, options.locale ?? 'en', { showCode: options.showCode });
}

/** Converts all amounts to a reporting currency using stored per-item snapshots. Rows missing a snapshot are flagged. */
export function reportInCurrency<T extends { amountMinor: number; currency: string; rateSnapshot?: ExchangeRateSnapshot | null }>(
  rows: T[], reportingCurrency: string,
): { totalMinor: number; currency: string; converted: Array<T & { reportingMinor: number | null; missingRate: boolean }>; missingRates: number } {
  const target = currencySpec(reportingCurrency).code;
  let total = 0; let missing = 0;
  const converted = rows.map((row) => {
    if (currencySpec(row.currency).code === target) { total += row.amountMinor; return { ...row, reportingMinor: row.amountMinor, missingRate: false }; }
    if (!row.rateSnapshot) { missing++; return { ...row, reportingMinor: null, missingRate: true }; }
    const value = convertWithSnapshot(row.amountMinor, row.currency, target, row.rateSnapshot);
    total += value.minor;
    return { ...row, reportingMinor: value.minor, missingRate: false };
  });
  return { totalMinor: total, currency: target, converted, missingRates: missing };
}
