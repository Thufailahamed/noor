import type { ISODate, MeasurementUnits, WeeklyDaySummary } from './types';
import { WEEK_DAYS } from './constants';

const MS_PER_DAY = 86_400_000;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals = 0): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function percentage(value: number, target: number): number {
  if (target <= 0) return 0;
  return clamp((value / target) * 100, 0, 100);
}

/** Local calendar date as YYYY-MM-DD. Never use toISOString() for local diary dates. */
export function toISODate(date: Date): ISODate {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses YYYY-MM-DD as local midnight, avoiding UTC off-by-one errors. */
export function parseISODate(isoDate: ISODate): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, 0, 0, 0);
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function addDays(isoDate: ISODate, days: number): ISODate {
  const date = parseISODate(isoDate);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Whole calendar days from `from` to `to` (DST-safe). */
export function diffCalendarDays(from: ISODate, to: ISODate): number {
  const a = Date.UTC(...(from.split('-').map(Number) as [number, number, number]));
  const b = Date.UTC(...(to.split('-').map(Number) as [number, number, number]));
  return Math.round((b - a) / MS_PER_DAY);
}

export function getWeekDates(anchor: ISODate, weekStartsOn: 0 | 1 | 6 = 0): ISODate[] {
  const date = parseISODate(anchor);
  const offset = (date.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(anchor, -offset);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function getRecentDates(endDate: ISODate, count: number): ISODate[] {
  return Array.from({ length: count }, (_, index) => addDays(endDate, index - (count - 1)));
}

export function formatDateLong(isoDate: ISODate, locale = 'en-US'): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(parseISODate(isoDate));
  } catch {
    return isoDate;
  }
}

export function formatDateMedium(isoDate: ISODate, locale = 'en-US'): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(parseISODate(isoDate));
  } catch {
    return isoDate;
  }
}

export function formatDateShort(isoDate: ISODate, locale = 'en-US'): string {
  try {
    return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(parseISODate(isoDate));
  } catch {
    return isoDate;
  }
}

export function formatMonthYear(date: Date, locale = 'en-US'): string {
  try {
    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date);
  } catch {
    return `${date.getFullYear()}`;
  }
}

export function formatHijriDate(date: Date, offsetDays = 0, locale = 'en-US'): string {
  const adjusted = new Date(date.getTime() + offsetDays * MS_PER_DAY);
  try {
    return new Intl.DateTimeFormat(`${locale}-u-ca-islamic-umalqura`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(adjusted);
  } catch {
    try {
      return new Intl.DateTimeFormat('en-US-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(adjusted);
    } catch {
      return '';
    }
  }
}

export function formatNumber(value: number, locale = 'en-US', options?: Intl.NumberFormatOptions): string {
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return String(value);
  }
}

/** Formats integer minor units (cents) using the user's locale and a plan currency. */
export function formatCurrency(cents: number, currency: string, locale = 'en-US'): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

export function capitalizeLabel(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatTimeLabel(time: string, _locale = 'en-US'): string {
  const minutes = parseTimeToMinutes(time);
  if (minutes == null) return time;
  // Format directly from clock minutes so labels are deterministic across JS/Intl timezone quirks.
  const hours24 = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function parseTimeToMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function nowHHMM(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe} min`;
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function relativeDayLabel(isoDate: ISODate, today: ISODate): string {
  const diff = diffCalendarDays(today, isoDate);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return formatDateMedium(isoDate);
}

// ── Measurement unit conversions ────────────────────────────────────────────

export const KG_PER_LB = 0.45359237;
export const CM_PER_INCH = 2.54;
export const ML_PER_FL_OZ = 29.5735295625;
export const KM_PER_MILE = 1.609344;

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}

export function cmToInches(cm: number): number {
  return cm / CM_PER_INCH;
}

export function inchesToCm(inches: number): number {
  return inches * CM_PER_INCH;
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalInches = cmToInches(cm);
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches - feet * 12);
  return inches === 12 ? { feet: feet + 1, inches: 0 } : { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  return inchesToCm(feet * 12 + inches);
}

export function mlToOz(ml: number): number {
  return ml / ML_PER_FL_OZ;
}

export function ozToMl(oz: number): number {
  return oz * ML_PER_FL_OZ;
}

export function kmToMiles(km: number): number {
  return km / KM_PER_MILE;
}

export function milesToKm(miles: number): number {
  return miles * KM_PER_MILE;
}

/** Converts a display weight back to kilograms for storage. */
export function displayWeightToKg(value: number, units: MeasurementUnits): number {
  return units === 'imperial' ? lbToKg(value) : value;
}

export function kgToDisplayWeight(kg: number, units: MeasurementUnits): number {
  return units === 'imperial' ? kgToLb(kg) : kg;
}

export function formatWeight(kg: number, units: MeasurementUnits, locale = 'en-US'): string {
  const value = kgToDisplayWeight(kg, units);
  const unit = units === 'imperial' ? 'lb' : 'kg';
  return `${formatNumber(roundTo(value, 1), locale, { maximumFractionDigits: 1 })} ${unit}`;
}

export function formatWeightValue(kg: number, units: MeasurementUnits, locale = 'en-US'): string {
  const value = kgToDisplayWeight(kg, units);
  return formatNumber(roundTo(value, 1), locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatHeight(cm: number, units: MeasurementUnits, locale = 'en-US'): string {
  if (units === 'imperial') {
    const { feet, inches } = cmToFeetInches(cm);
    return `${feet}′ ${inches}″`;
  }
  return `${formatNumber(Math.round(cm), locale)} cm`;
}

export function formatVolume(ml: number, units: MeasurementUnits, locale = 'en-US'): string {
  if (units === 'imperial') {
    return `${formatNumber(Math.round(mlToOz(ml)), locale)} fl oz`;
  }
  if (ml >= 1000) {
    return `${formatNumber(roundTo(ml / 1000, 2), locale, { maximumFractionDigits: 2 })} L`;
  }
  return `${formatNumber(Math.round(ml), locale)} ml`;
}

export function formatDistance(km: number, units: MeasurementUnits, locale = 'en-US'): string {
  const value = units === 'imperial' ? kmToMiles(km) : km;
  return `${formatNumber(roundTo(value, 2), locale, { maximumFractionDigits: 2 })} ${units === 'imperial' ? 'mi' : 'km'}`;
}

// ── Date strip helpers ──────────────────────────────────────────────────────

export function buildWeekSummaryDates(anchor: ISODate, weekStartsOn: 0 | 1 | 6 = 0): Array<{
  date: ISODate;
  dayLabel: string;
  dayNumber: number;
  isToday: boolean;
}> {
  const today = toISODate(new Date());
  return getWeekDates(anchor, weekStartsOn).map((date) => {
    const parsed = parseISODate(date);
    return {
      date,
      dayLabel: WEEK_DAYS[parsed.getDay()] ?? '',
      dayNumber: parsed.getDate(),
      isToday: date === today,
    };
  });
}

export function summarizeWeek(
  days: Array<{
    date: ISODate;
    calories: number;
    calorieTarget: number;
    proteinG: number;
    hydrationMl: number;
    workoutMinutes: number;
    hasData: boolean;
  }>,
  today: ISODate,
  weekStartsOn: 0 | 1 | 6 = 0,
): WeeklyDaySummary[] {
  const lookup = new Map(days.map((day) => [day.date, day]));
  return buildWeekSummaryDates(today, weekStartsOn).map((slot) => {
    const entry = lookup.get(slot.date);
    const hasData = entry?.hasData ?? false;
    const workoutMinutes = entry?.workoutMinutes ?? 0;
    const calories = entry?.calories ?? 0;
    const hydrated = (entry?.hydrationMl ?? 0) >= 1500;
    return {
      ...slot,
      calories,
      calorieTarget: entry?.calorieTarget ?? 2200,
      proteinG: entry?.proteinG ?? 0,
      hydrationMl: entry?.hydrationMl ?? 0,
      workoutMinutes,
      completed: hasData && (workoutMinutes > 0 || (calories > 0 && hydrated)),
      hasData,
    };
  });
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function average(values: number[]): number {
  return values.length ? sum(values) / values.length : 0;
}

export function uid(prefix = 'id'): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

export function uuid(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const r = (Math.random() * 16) | 0;
    const v = char === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getGreeting(hour = new Date().getHours()): string {
  if (hour < 5) return 'Peaceful night';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Peaceful evening';
}

/** Returns the fraction (0..1) of the current fasting day that has elapsed. */
export function calculateFastingProgress(now: Date, suhoorEndTime: string, iftarTime: string): number {
  const suhoor = parseTimeToMinutes(suhoorEndTime);
  const iftar = parseTimeToMinutes(iftarTime);
  if (suhoor == null || iftar == null) return 0;
  const current = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  if (iftar <= suhoor) return 0;
  if (current <= suhoor) return 0;
  if (current >= iftar) return 1;
  return (current - suhoor) / (iftar - suhoor);
}
