/**
 * Deterministic local command parser for Intelligent Quick Capture (Phase 8.1).
 *
 * Runs entirely on-device / server-side with regex and calendar arithmetic. No command text is sent
 * to an external AI provider. Supported commands are documented in docs/LOCAL_COMMAND_PARSER.md.
 * Ambiguous inputs set `requiresConfirmation` and include alternatives.
 */

import { addDaysIso, localDateString, utcToZonedParts, zonedTimeToUtc } from './calendar';
import { parseAmount, isSupportedCurrency, currencyCodes } from './money';
import { classifyProduct } from './shopping';

export type QuickCaptureKind =
  | 'shopping_items' | 'reminder' | 'calendar_event' | 'expense' | 'task'
  | 'note' | 'meal_plan' | 'goal' | 'savings_goal' | 'project_item';

export interface ParsedShoppingItem { name: string; quantity: number | null; unit: string | null; category: string }
export interface QuickCaptureDate { date: string; time: string | null; allDay: boolean; at: number | null; timeZone: string }

export interface QuickCaptureResult {
  kind: QuickCaptureKind;
  title: string;
  confidence: number;
  ambiguous: boolean;
  requiresConfirmation: boolean;
  fields: Record<string, unknown>;
  items?: ParsedShoppingItem[];
  when?: QuickCaptureDate | null;
  alternatives: Array<{ kind: QuickCaptureKind; label: string }>;
  interpretation: string;
  sourceText: string;
}

export interface QuickCaptureContext {
  now: number;
  timeZone: string;
  defaultCurrency?: string;
  /** Optional recent categories to boost ambiguous suggestions (deterministic only). */
  recentKinds?: QuickCaptureKind[];
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WORD_CURRENCIES: Record<string, string> = {
  aed: 'AED', dirham: 'AED', dirhams: 'AED', usd: 'USD', dollar: 'USD', dollars: 'USD',
  gbp: 'GBP', pound: 'GBP', pounds: 'GBP', eur: 'EUR', euro: 'EUR', euros: 'EUR',
  sar: 'SAR', riyal: 'SAR', riyals: 'SAR', inr: 'INR', rupee: 'INR', rupees: 'INR',
  pkr: 'PKR', lkr: 'LKR', myr: 'MYR', ringgit: 'MYR', idr: 'IDR', cad: 'CAD', aud: 'AUD', sgd: 'SGD',
  kwd: 'KWD', jpy: 'JPY',
};

const QUANTITY_UNITS = ['g', 'kg', 'gram', 'grams', 'kilogram', 'kilograms', 'ml', 'l', 'litre', 'litres', 'liter', 'liters', 'piece', 'pieces', 'pcs', 'pc', 'pack', 'packs', 'bottle', 'bottles', 'can', 'cans', 'box', 'boxes', 'loaf', 'loaves', 'dozen', 'bunch', 'bunches', 'bag', 'bags', 'carton', 'cartons', 'tin', 'tins', 'jar', 'jars', 'packet', 'packets'];

function capitalize(text: string): string {
  const trimmed = text.trim();
  return trimmed ? trimmed[0]!.toUpperCase() + trimmed.slice(1) : trimmed;
}

function titleCase(text: string): string {
  const small = new Set(['and', 'or', 'the', 'a', 'an', 'to', 'of', 'for', 'on', 'in', 'at', 'with']);
  const words = text.trim().split(/\s+/);
  return words.map((w, i) => (i > 0 && small.has(w.toLowerCase()) ? w.toLowerCase() : capitalize(w))).join(' ');
}

function formatDateLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

function weekdayDate(todayIso: string, weekday: number, forceNext = false): string {
  const [y, m, d] = todayIso.split('-').map(Number) as [number, number, number];
  const todayDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  let delta = (weekday - todayDow + 7) % 7;
  if (forceNext && delta === 0) delta = 7;
  return addDaysIso(todayIso, delta);
}

function monthDate(todayIso: string, monthIndex: number, day: number): string {
  const year = Number(todayIso.slice(0, 4));
  const candidate = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (candidate >= todayIso) return candidate;
  return `${year + 1}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addMonthsClamped(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12); const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export interface ParsedWhen {
  date: string | null;
  time: string | null;
  matchedText: string;
  hasExplicitDate: boolean;
  hasExplicitTime: boolean;
}

/** Extracts supported date/time phrases. Returns remaining text without matched phrases. */
export function parseWhenPhrase(input: string, now: number, timeZone: string): { when: ParsedWhen; rest: string } {
  let text = ` ${input} `;
  const todayIso = localDateString(now, timeZone);
  let date: string | null = null;
  let time: string | null = null;
  let matched: string[] = [];
  const consume = (regex: RegExp, handler: (m: RegExpExecArray) => void) => {
    const m = regex.exec(text);
    if (!m) return false;
    handler(m);
    matched.push(m[0].trim());
    text = text.replace(m[0], ' ');
    return true;
  };

  // Explicit ISO date first.
  consume(/\b(?:on\s+)?(\d{4}-\d{2}-\d{2})\b/i, (m) => {
    const candidate = m[1]!;
    const d = new Date(`${candidate}T00:00:00Z`);
    if (!Number.isNaN(d.getTime()) && d.toISOString().startsWith(candidate) && !date) date = candidate;
  });
  // Relative day phrases.
  if (!date) {
    if (/\bday after tomorrow\b/i.test(text)) { date = addDaysIso(todayIso, 2); matched.push('day after tomorrow'); text = text.replace(/\bday after tomorrow\b/i, ' '); }
    else if (/\btomorrow\b/i.test(text)) { date = addDaysIso(todayIso, 1); matched.push('tomorrow'); text = text.replace(/\btomorrow\b/i, ' '); }
    else if (/\b(?:today|tonight)\b/i.test(text)) {
      const m = /\b(?:today|tonight)\b/i.exec(text)!;
      date = todayIso; matched.push(m[0]); text = text.replace(m[0], ' ');
      if (/tonight/i.test(m[0]) && !time) time = '19:00';
    }
  }
  if (!date) {
    const inDays = /\bin\s+(\d{1,3})\s+(day|days|week|weeks)\b/i.exec(text);
    if (inDays) {
      const amount = Number(inDays[1]); const unit = inDays[2]!.toLowerCase();
      date = addDaysIso(todayIso, unit.startsWith('week') ? amount * 7 : amount);
      matched.push(inDays[0]); text = text.replace(inDays[0], ' ');
    }
  }
  if (!date) {
    const nextMonth = /\bnext\s+month\b/i.exec(text);
    if (nextMonth) {
      date = addMonthsClamped(todayIso, 1);
      matched.push(nextMonth[0]); text = text.replace(nextMonth[0], ' ');
    }
  }
  if (!date) {
    const nextWeek = /\bnext\s+week\b/i.exec(text);
    if (nextWeek) {
      // Next week defaults to the coming Monday.
      const [y, m, d] = todayIso.split('-').map(Number) as [number, number, number];
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const untilMonday = ((8 - dow) % 7) || 7;
      date = addDaysIso(todayIso, untilMonday);
      matched.push(nextWeek[0]); text = text.replace(nextWeek[0], ' ');
    }
  }
  if (!date) {
    // "on Friday" / "this Friday" / "next Friday"
    const wdMatch = /\b(?:on\s+|this\s+|next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.exec(text);
    if (wdMatch) {
      const name = wdMatch[1]!.toLowerCase();
      const forceNext = /\bnext\s+/i.test(wdMatch[0]);
      date = weekdayDate(todayIso, WEEKDAYS.indexOf(name), forceNext);
      matched.push(wdMatch[0]); text = text.replace(wdMatch[0], ' ');
    }
  }
  if (!date) {
    // "12 May" or "May 12" with optional year
    const dmy = /\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?\b/i.exec(text);
    if (dmy) {
      const day = Number(dmy[1]); const monthIdx = MONTHS.indexOf(dmy[2]!.toLowerCase());
      const yr = dmy[3] ? Number(dmy[3]) : Number(todayIso.slice(0, 4));
      const cand = `${yr}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      date = dmy[3] || cand >= todayIso ? cand : `${yr + 1}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      matched.push(dmy[0]); text = text.replace(dmy[0], ' ');
    } else {
      const mdy = /\b(?:on\s+)?(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?\b/i.exec(text);
      if (mdy) {
        const monthIdx = MONTHS.indexOf(mdy[1]!.toLowerCase()); const day = Number(mdy[2]);
        const yr = mdy[3] ? Number(mdy[3]) : Number(todayIso.slice(0, 4));
        const cand = `${yr}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        date = mdy[3] || cand >= todayIso ? cand : `${yr + 1}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        matched.push(mdy[0]); text = text.replace(mdy[0], ' ');
      }
    }
  }

  // Time phrases: "at 7 pm", "7pm", "at 19:30", "at noon".
  const parseTimeToken = (hourRaw: number, minuteRaw: number | null, meridiem?: string): string | null => {
    let hour = hourRaw; const minute = minuteRaw ?? 0;
    if (meridiem) {
      const p = meridiem.toLowerCase();
      if (hour < 1 || hour > 12) return null;
      if (p === 'pm' && hour !== 12) hour += 12;
      if (p === 'am' && hour === 12) hour = 0;
    }
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  };
  const timeRegexes: Array<[RegExp, (m: RegExpExecArray) => string | null]> = [
    [/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i, (m) => parseTimeToken(Number(m[1]), m[2] ? Number(m[2]) : null, m[3])],
    [/\b(?:at\s+)?(\d{1,2}):(\d{2})\b/i, (m) => parseTimeToken(Number(m[1]), Number(m[2]))],
    [/\b(?:at\s+)?(\d{1,2})\s*o'?clock\b/i, (m) => parseTimeToken(Number(m[1]), 0)],
    [/\bat\s+(noon)\b/i, () => '12:00'],
    [/\bat\s+(midnight)\b/i, () => '00:00'],
    [/\b(?:in\s+the\s+)?(morning)\b/i, () => '09:00'],
    [/\b(?:in\s+the\s+)?(afternoon)\b/i, () => '14:00'],
    [/\b(?:in\s+the\s+)?(evening)\b/i, () => '19:00'],
  ];
  for (const [regex, handler] of timeRegexes) {
    if (time) break;
    const m = regex.exec(text);
    if (!m) continue;
    const parsed = handler(m);
    if (parsed) { time = parsed; matched.push(m[0].trim()); text = text.replace(m[0], ' '); }
  }
  // "at 7" without am/pm is ambiguous; only accept when accompanied by a clear evening/dinner context? Skip to avoid wrong guesses.
  const rest = text.replace(/\s+/g, ' ').replace(/^\s*(?:on|at|for|by|due|,)+\s*/i, '').replace(/\s*(?:,|\s+(?:on|at|for|by|due))+\s*$/i, '').replace(/\s+/g, ' ').trim();
  return {
    when: { date, time, matchedText: matched.join(' ').trim(), hasExplicitDate: Boolean(date), hasExplicitTime: Boolean(time) },
    rest,
  };
}

function combineDateAndTime(date: string | null, time: string | null, timeZone: string): number | null {
  if (!date) return null;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [h, min] = (time ?? '09:00').split(':').map(Number) as [number, number];
  return zonedTimeToUtc(y, m, d, h, min, timeZone);
}

function parseMoneyPhrase(text: string, defaultCurrency: string): { amountMinor: number; currency: string; matchedText: string; description: string } | null {
  const codePattern = Object.keys(WORD_CURRENCIES).sort((a, b) => b.length - a.length).join('|');
  const regex = new RegExp(`(?:([+-]?\\d[\\d,]*(?:\\.\\d+)?)\\s*(${codePattern}|${currencyCodes.join('|')})\\b)|(?:(${currencyCodes.join('|')}|${codePattern})\\s*([+-]?\\d[\\d,]*(?:\\.\\d+)?)\\b)`, 'i');
  const m = regex.exec(text);
  if (!m) return null;
  const amountStr = (m[1] ?? m[4] ?? '').replace(/,/g, '');
  const curRaw = (m[2] ?? m[3] ?? '').toLowerCase();
  const currency = WORD_CURRENCIES[curRaw] ?? curRaw.toUpperCase();
  if (!isSupportedCurrency(currency) && !['KWD', 'JPY'].includes(currency)) return null;
  try {
    const amountMinor = parseAmount(amountStr, currency);
    if (amountMinor <= 0) return null;
    const description = text.replace(m[0], ' ').replace(/\b(?:for|on|at|of)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    return { amountMinor, currency, matchedText: m[0], description };
  } catch { return null; }
}

function parseShoppingList(text: string): ParsedShoppingItem[] {
  const segments = text.split(/\s*(?:,|\band\b)\s*/i).map((s) => s.trim()).filter(Boolean);
  const out: ParsedShoppingItem[] = [];
  for (const segment of segments) {
    const clean = segment.replace(/^\s*(?:some|a|an|the)\s+/i, '').trim();
    if (!clean) continue;
    const qtyMatch = /^(\d+(?:\.\d+)?|\d+\/\d+)\s*([a-zA-Z]+)?\s+(.+)$/.exec(clean);
    let quantity: number | null = null; let unit: string | null = null; let name = clean;
    if (qtyMatch) {
      const unitWord = (qtyMatch[2] ?? '').toLowerCase();
      if (!qtyMatch[2] || QUANTITY_UNITS.includes(unitWord)) {
        const rawQty = qtyMatch[1]!;
        if (rawQty.includes('/')) { const [a, b] = rawQty.split('/').map(Number) as [number, number]; quantity = b ? a / b : null; }
        else quantity = Number(rawQty);
        unit = qtyMatch[2] ? unitWord : null;
        name = qtyMatch[3]!.trim();
      }
    }
    if (!name) continue;
    out.push({ name: capitalize(name), quantity: Number.isFinite(quantity) ? quantity : null, unit, category: classifyProduct(name) });
  }
  return out;
}

const KIND_LABELS: Record<QuickCaptureKind, string> = {
  shopping_items: 'Shopping list', reminder: 'Reminder', calendar_event: 'Calendar event', expense: 'Expense',
  task: 'Task', note: 'Note', meal_plan: 'Meal plan', goal: 'Goal', savings_goal: 'Savings goal', project_item: 'Project item',
};

function baseAlternatives(): Array<{ kind: QuickCaptureKind; label: string }> {
  return (['task', 'reminder', 'calendar_event', 'shopping_items', 'expense', 'note'] as QuickCaptureKind[]).map((kind) => ({ kind, label: KIND_LABELS[kind] }));
}

/**
 * Parses one free-text capture command. Deterministic: same text + context always yields the same result.
 */
export function parseQuickCapture(input: string, ctx: QuickCaptureContext): QuickCaptureResult {
  const sourceText = input.trim();
  const text = sourceText.replace(/\s+/g, ' ').trim();
  const defaultCurrency = ctx.defaultCurrency && (isSupportedCurrency(ctx.defaultCurrency) || ctx.defaultCurrency === 'KWD' || ctx.defaultCurrency === 'JPY') ? ctx.defaultCurrency.toUpperCase() : 'USD';
  if (!text) {
    return {
      kind: 'note', title: '', confidence: 0, ambiguous: true, requiresConfirmation: true, fields: {},
      alternatives: baseAlternatives(), interpretation: 'Nothing to save yet.', sourceText,
    };
  }
  const make = (partial: Omit<QuickCaptureResult, 'sourceText' | 'alternatives'> & { alternatives?: QuickCaptureResult['alternatives'] }): QuickCaptureResult => ({
    ...partial, sourceText, alternatives: partial.alternatives ?? baseAlternatives().filter((a) => a.kind !== partial.kind),
  });

  // 1. Reminder -------------------------------------------------------------
  const reminderMatch = /^(?:remind me to|remind me|reminder\s*[:\-]|set (?:a )?reminder (?:to|for)|don'?t let me forget to)\s+(.+)$/i.exec(text);
  if (reminderMatch) {
    const body = reminderMatch[1]!.trim();
    const { when, rest } = parseWhenPhrase(body, ctx.now, ctx.timeZone);
    const title = capitalize(rest || body);
    const date = when.date ?? localDateString(ctx.now, ctx.timeZone);
    const time = when.time ?? '09:00';
    const dateIso = date;
    const dueAt = combineDateAndTime(dateIso, time, ctx.timeZone)!;
    const ambiguous = !when.hasExplicitDate && !when.hasExplicitTime;
    return make({
      kind: 'reminder', title, confidence: when.hasExplicitDate ? 0.95 : 0.8, ambiguous, requiresConfirmation: ambiguous,
      fields: { title, body: null, category: 'task', kind: 'one_time', dueAt, timeZone: ctx.timeZone, date: dateIso, time },
      when: { date: dateIso, time, allDay: false, at: dueAt, timeZone: ctx.timeZone },
      interpretation: `Reminder: ${title} — ${formatDateLabel(dateIso)}${when.time ? ` at ${time}` : ' at 09:00 (default morning time)'}.`,
    });
  }

  // 2. Expense ---------------------------------------------------------------
  const expenseMatch = /^(?:record|log|add(?: an)? expense(?: of)?|spent|expense\s*[:\-])\s+(.+)$/i.exec(text);
  if (expenseMatch) {
    const body = expenseMatch[1]!.trim();
    const money = parseMoneyPhrase(body, defaultCurrency);
    if (money) {
      const { when, rest } = parseWhenPhrase(money.description || body, ctx.now, ctx.timeZone);
      const description = capitalize(rest || money.description || 'Expense');
      const date = when.date ?? localDateString(ctx.now, ctx.timeZone);
      const category = mapExpenseCategory(description);
      const currencyAmount = `${money.currency} ${(money.amountMinor / 100).toFixed(2)}`;
      return make({
        kind: 'expense', title: description, confidence: 0.96, ambiguous: false, requiresConfirmation: false,
        fields: { kind: 'expense', amountMinor: money.amountMinor, currency: money.currency, occurredOn: date, category, description, visibility: 'private' },
        when: { date, time: when.time ?? null, allDay: true, at: null, timeZone: ctx.timeZone },
        interpretation: `Expense: ${currencyAmount} for ${description} (${category.replaceAll('_', ' ')}) on ${formatDateLabel(date)} — saved privately unless you choose shared.`,
      });
    }
    if (/^(?:expense\s*[:\-])/i.test(text)) {
      const { when, rest } = parseWhenPhrase(body, ctx.now, ctx.timeZone);
      return make({
        kind: 'expense', title: capitalize(rest || body), confidence: 0.55, ambiguous: true, requiresConfirmation: true,
        fields: { amountMissing: true, occurredOn: when.date ?? localDateString(ctx.now, ctx.timeZone), description: capitalize(rest || body) },
        when: { date: when.date ?? localDateString(ctx.now, ctx.timeZone), time: when.time ?? null, allDay: true, at: null, timeZone: ctx.timeZone },
        interpretation: 'Expense needs an amount and currency before it can be recorded. Add e.g. "150 AED".',
      });
    }
  }

  // 3. Shopping items --------------------------------------------------------
  const shoppingMatch = /^(?:add|put|pick up|buy)\s+(.+?)\s+(?:to|on|in)\s+(?:the\s+)?(groceries|grocery list|shopping list|groceries list|supermarket list|list)(?:\s*[:\-]\s*(.+))?$/i.exec(text);
  if (shoppingMatch) {
    const rawItems = shoppingMatch[1]!.trim();
    const items = parseShoppingList(rawItems);
    if (items.length) {
      const destination = shoppingMatch[2]!.toLowerCase().startsWith('grocer') ? 'groceries' : shoppingMatch[2]!.toLowerCase() === 'list' ? 'list' : shoppingMatch[2]!.toLowerCase();
      return make({
        kind: 'shopping_items', title: items.map((i) => i.name).join(', '), confidence: 0.96, ambiguous: false, requiresConfirmation: false,
        fields: { destination, items },
        items,
        interpretation: `Add to ${destination}: ${items.map((i) => `${i.quantity ? `${i.quantity}${i.unit ? ` ${i.unit}` : ''} ` : ''}${i.name} (${i.category.replaceAll('_', ' ')})`).join(', ')}.`,
      });
    }
  }
  const buyMatch = /^(?:buy|get|pick up)\s+(.+)$/i.exec(text);
  if (buyMatch && !/\b(?:for|on|at)\b/.test(buyMatch[1]!)) {
    const items = parseShoppingList(buyMatch[1]!);
    if (items.length) {
      return make({
        kind: 'shopping_items', title: items.map((i) => i.name).join(', '), confidence: 0.72, ambiguous: true, requiresConfirmation: true,
        fields: { destination: 'groceries', items }, items,
        interpretation: `Did you mean adding ${items.map((i) => i.name).join(', ')} to groceries?`,
      });
    }
  }

  // 4. Task ------------------------------------------------------------------
  const taskMatch = /^(?:create (?:a )?task to|add (?:a )?task to|new task\s*[:\-]|task\s*[:\-]|todo\s*[:\-])\s*(.+)$/i.exec(text);
  if (taskMatch) {
    const body = taskMatch[1]!.trim();
    const { when, rest } = parseWhenPhrase(body, ctx.now, ctx.timeZone);
    const title = capitalize(rest || body);
    const date = when.date ?? null;
    const dueAt = date ? combineDateAndTime(date, when.time ?? '09:00', ctx.timeZone) : null;
    return make({
      kind: 'task', title, confidence: 0.94, ambiguous: false, requiresConfirmation: false,
      fields: { title, dueDate: date, dueAt, category: 'general', priority: 'normal', visibility: 'shared', scope: 'shared' },
      when: when.date ? { date: when.date, time: when.time ?? null, allDay: !when.time, at: dueAt, timeZone: ctx.timeZone } : null,
      interpretation: `Task: ${title}${date ? ` — due ${formatDateLabel(date)}${when.time ? ` at ${when.time}` : ''}` : ' — no due date'}.`,
    });
  }

  // 5. Calendar event --------------------------------------------------------
  const eventMatch = /^(?:add|schedule|create(?: an?)?(?: calendar)? event(?: for|:)?|event\s*[:\-])\s+(.+)$/i.exec(text);
  if (eventMatch && !/\bto project\b/i.test(text)) {
    const body = eventMatch[1]!.trim();
    const { when, rest } = parseWhenPhrase(body, ctx.now, ctx.timeZone);
    const title = capitalize(rest || body);
    const date = when.date ?? localDateString(ctx.now, ctx.timeZone);
    const time = when.time ?? (/dinner|evening/i.test(title) ? '19:00' : '10:00');
    const startAt = combineDateAndTime(date, time, ctx.timeZone)!;
    const isTogether = /\b(together|date|dinner|lunch|breakfast|anniversary)\b/i.test(title);
    const durationMinutes = /\b(dinner|date)\b/i.test(title) ? 90 : 60;
    return make({
      kind: 'calendar_event', title, confidence: when.hasExplicitDate || when.hasExplicitTime ? 0.93 : 0.74,
      ambiguous: !when.hasExplicitDate || !when.hasExplicitTime, requiresConfirmation: !when.hasExplicitDate || !when.hasExplicitTime,
      fields: {
        title, startAt, endAt: startAt + durationMinutes * 60_000, allDay: false, timeZone: ctx.timeZone,
        category: isTogether ? 'date' : 'shared', visibility: isTogether ? 'shared' : 'private', invitePartner: isTogether,
        durationMinutes,
      },
      when: { date, time, allDay: false, at: startAt, timeZone: ctx.timeZone },
      interpretation: `Calendar event: ${title} — ${formatDateLabel(date)} at ${time}${isTogether ? ' (shared with your spouse)' : ' (private by default)'}${when.hasExplicitTime ? '' : ' — default time, please check'}.`,
    });
  }

  // 6. Meal plan -------------------------------------------------------------
  const explicitMeal = /^meal(?: plan)?\s*[:\-]\s*(.+)$/i.exec(text);
  const planForSlot = /^plan\s+(.+?)\s+for\s+(breakfast|lunch|dinner|suhoor|iftar|snack)(?:\s+on\s+(.+))?$/i.exec(text);
  if (explicitMeal || planForSlot) {
    let mealTitle = explicitMeal ? explicitMeal[1]!.trim() : planForSlot![1]!.trim();
    let slot = planForSlot ? planForSlot[2]!.toLowerCase() : '';
    let date = localDateString(ctx.now, ctx.timeZone);
    if (explicitMeal) {
      const parsed = parseWhenPhrase(mealTitle, ctx.now, ctx.timeZone);
      if (parsed.when.date) date = parsed.when.date;
      const slotMatch = /\b(breakfast|lunch|dinner|suhoor|iftar|snack)\b/i.exec(mealTitle);
      if (slotMatch) { slot = slotMatch[1]!.toLowerCase(); mealTitle = mealTitle.replace(new RegExp(`\\s*(?:for\\s+)?${slotMatch[1]}\\b.*$`, 'i'), '').trim(); }
      else mealTitle = parsed.rest || mealTitle;
    } else if (planForSlot?.[3]) {
      const parsed = parseWhenPhrase(planForSlot[3], ctx.now, ctx.timeZone);
      if (parsed.when.date) date = parsed.when.date;
    }
    if (!slot) slot = 'dinner';
    return make({
      kind: 'meal_plan', title: capitalize(mealTitle), confidence: explicitMeal ? 0.94 : 0.88, ambiguous: false, requiresConfirmation: false,
      fields: { day: date, meal: slot, title: capitalize(mealTitle), visibility: 'shared' },
      when: { date, time: null, allDay: true, at: null, timeZone: ctx.timeZone },
      interpretation: `Meal plan: ${capitalize(mealTitle)} for ${slot} on ${formatDateLabel(date)}.`,
    });
  }

  // 7. Project item ----------------------------------------------------------
  const projectMatch = /^(?:add|create)\s+(?:a\s+)?(?:project\s+)?(?:task\s+|item\s+)?(.+?)\s+(?:to|in)\s+project\s+(.+)$/i.exec(text);
  if (projectMatch) {
    const title = capitalize(projectMatch[1]!);
    const projectName = capitalize(projectMatch[2]!);
    return make({
      kind: 'project_item', title, confidence: 0.85, ambiguous: false, requiresConfirmation: false,
      fields: { projectName, title, taskTitle: title },
      interpretation: `Project item: ${title} → project “${projectName}”.`,
    });
  }

  // 8. Goal / savings --------------------------------------------------------
  const savingsSaveMatch = /^save\s+(?:up\s+)?(.+?)\s+for\s+(.+)$/i.exec(text);
  if (savingsSaveMatch) {
    const money = parseMoneyPhrase(savingsSaveMatch[1]!, defaultCurrency);
    if (money) {
      const goalName = capitalize(savingsSaveMatch[2]!);
      return make({
        kind: 'savings_goal', title: goalName, confidence: 0.88, ambiguous: false, requiresConfirmation: false,
        fields: { name: goalName, targetMinor: money.amountMinor, currency: money.currency, visibility: 'shared' },
        interpretation: `Savings goal: ${goalName} — target ${money.currency} ${(money.amountMinor / 100).toFixed(2)}.`,
      });
    }
  }
  const goalMatch = /^(?:create (?:a )?goal to|add (?:a )?goal(?: to)?|goal\s*[:\-])\s+(.+)$/i.exec(text);
  if (goalMatch) {
    const body = goalMatch[1]!.trim();
    const { when, rest } = parseWhenPhrase(body, ctx.now, ctx.timeZone);
    const title = capitalize(rest || body);
    return make({
      kind: 'goal', title, confidence: 0.88, ambiguous: false, requiresConfirmation: false,
      fields: { title, targetDate: when.date, scope: 'shared', visibility: 'shared', horizon: 'medium_term' },
      when: when.date ? { date: when.date, time: null, allDay: true, at: null, timeZone: ctx.timeZone } : null,
      interpretation: `Shared goal: ${title}${when.date ? ` — target ${formatDateLabel(when.date)}` : ''}.`,
    });
  }

  // 9. Note ------------------------------------------------------------------
  const noteMatch = /^(?:note\s*[:\-]|remember(?: that)?|write down|note that)\s*(.+)$/i.exec(text);
  if (noteMatch) {
    const title = capitalize(noteMatch[1]!.trim());
    return make({
      kind: 'note', title, confidence: 0.95, ambiguous: false, requiresConfirmation: false,
      fields: { title, body: title, visibility: 'private' },
      interpretation: `Private note: ${title}`,
    });
  }

  // Fallback: a plain sentence is likely a note. Always ask before saving an ambiguous command.
  const { when, rest } = parseWhenPhrase(text, ctx.now, ctx.timeZone);
  const looksLikeTask = /\b(?:call|buy|pay|book|clean|fix|service|send|email|schedule|renew|check|organise|organize|water|wash|prepare)\b/i.test(text);
  if (looksLikeTask) {
    const title = capitalize(rest || text);
    const date = when.date ?? null;
    return make({
      kind: 'task', title, confidence: 0.62, ambiguous: true, requiresConfirmation: true,
      fields: { title, dueDate: date, category: 'general', priority: 'normal', visibility: 'shared', scope: 'shared' },
      when: date ? { date, time: when.time ?? null, allDay: !when.time, at: combineDateAndTime(date, when.time ?? '09:00', ctx.timeZone), timeZone: ctx.timeZone } : null,
      interpretation: `I interpreted this as a task: ${title}${date ? ` — due ${formatDateLabel(date)}` : ''}. Please confirm or change the type.`,
      alternatives: baseAlternatives(),
    });
  }
  return make({
    kind: 'note', title: capitalize(text), confidence: 0.45, ambiguous: true, requiresConfirmation: true,
    fields: { title: capitalize(text), body: text, visibility: 'private' },
    interpretation: 'I can save this as a private note. Choose another type if you meant a task, reminder or event.',
    alternatives: baseAlternatives(),
  });
}

function bodyFromMeal(text: string): string | null {
  const m = /^plan\s+(.+?)\s+for\s+(?:breakfast|lunch|dinner|suhoor|iftar|snack)/i.exec(text);
  return m ? m[1]! : null;
}

function mapExpenseCategory(description: string): string {
  const product = classifyProduct(description);
  const map: Record<string, string> = {
    fruits: 'groceries', vegetables: 'groceries', meat_seafood: 'groceries', dairy: 'groceries', bakery: 'groceries',
    pantry: 'groceries', beverages: 'groceries', frozen: 'groceries', household: 'household_purchases',
    personal_care: 'personal_care', baby: 'family', pet: 'pets', other: 'other',
  };
  const lower = description.toLowerCase();
  if (/\b(?:grocer|groceries|supermarket|food shop)\b/.test(lower)) return 'groceries';
  if (/\b(?:electric|electricity|water bill|gas bill|internet|wifi|phone|utility|utilities)\b/.test(lower)) return 'utilities';
  if (/\b(?:rent|mortgage|housing)\b/.test(lower)) return 'housing';
  if (/\b(?:petrol|fuel|taxi|uber|transport|bus|train|metro)\b/.test(lower)) return 'transportation';
  if (/\b(?:medicine|pharmacy|doctor|hospital|clinic|health)\b/.test(lower)) return 'healthcare';
  if (/\b(?:restaurant|cafe|coffee|lunch|dinner|takeaway)\b/.test(lower)) return 'dining';
  if (/\b(?:subscription|netflix|spotify|app)\b/.test(lower)) return 'subscriptions';
  if (/\b(?:gift|present)\b/.test(lower)) return 'gifts';
  if (/\b(?:charity|sadaqah|zakat|donation)\b/.test(lower)) return 'charity';
  return map[product] ?? 'other';
}

/** Human-readable list of documented supported command patterns for UI help. */
export const quickCaptureExamples: Array<{ text: string; result: string }> = [
  { text: 'Add milk and eggs to groceries', result: 'Adds Milk (dairy) and Eggs (meat & seafood) to the grocery list.' },
  { text: 'Remind me to pay electricity on Friday', result: 'Creates a reminder for the next Friday at 09:00.' },
  { text: 'Add dinner together on Saturday at 7 PM', result: 'Creates a draft shared date event for Saturday 19:00 (90 minutes).' },
  { text: 'Record 150 AED for groceries', result: 'Records a private 150.00 AED grocery expense.' },
  { text: 'Create a task to service the car next month', result: 'Creates a shared task due next month.' },
  { text: 'Note: book the boiler service', result: 'Saves a private note.' },
  { text: 'Plan chicken rice for dinner on Sunday', result: 'Adds a dinner meal plan entry.' },
  { text: 'Create a goal to build an emergency fund', result: 'Creates a shared life goal.' },
  { text: 'Save 5000 AED for Umrah', result: 'Creates a shared savings goal with a 5,000.00 AED target.' },
  { text: 'Add buy tiles to project Home renovation', result: 'Adds a project task to a matching authorized project.' },
];

export function quickCaptureKinds(): QuickCaptureKind[] {
  return ['task', 'calendar_event', 'shopping_items', 'expense', 'reminder', 'note', 'meal_plan', 'goal', 'savings_goal', 'project_item'];
}

export { combineDateAndTime };
