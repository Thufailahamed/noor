import { describe, expect, it } from 'vitest';
import {
  addDays,
  buildWeekSummaryDates,
  calculateFastingProgress,
  cmToFeetInches,
  cmToInches,
  diffCalendarDays,
  displayWeightToKg,
  feetInchesToCm,
  formatCurrency,
  formatDateLong,
  formatHijriDate,
  formatVolume,
  formatWeight,
  formatWeightValue,
  getDirection,
  getWeekDates,
  inchesToCm,
  isRTL,
  isValidISODate,
  kgToDisplayWeight,
  kgToLb,
  kmToMiles,
  lbToKg,
  localTimeZone,
  milesToKm,
  mlToOz,
  ozToMl,
  parseISODate,
  parseTimeToMinutes,
  summarizeWeek,
  toISODate,
  translate,
  type WeightLog,
} from '../src';

describe('measurement unit conversions', () => {
  it('round-trips weight between kg and lb', () => {
    expect(kgToLb(100)).toBeCloseTo(220.462, 2);
    expect(lbToKg(220.462)).toBeCloseTo(100, 2);
    expect(kgToDisplayWeight(78.4, 'metric')).toBe(78.4);
    expect(displayWeightToKg(kgToLb(78.4), 'imperial')).toBeCloseTo(78.4, 6);
    expect(formatWeight(78.4, 'metric')).toBe('78.4 kg');
    expect(formatWeight(78.4, 'imperial')).toBe('172.8 lb');
    expect(formatWeightValue(78.4, 'imperial')).toBe('172.8');
  });

  it('round-trips height between cm and feet/inches', () => {
    expect(cmToInches(176)).toBeCloseTo(69.291, 2);
    expect(inchesToCm(69.291)).toBeCloseTo(176, 1);
    expect(cmToFeetInches(176)).toEqual({ feet: 5, inches: 9 });
    expect(feetInchesToCm(5, 9)).toBeCloseTo(175.26, 1);
  });

  it('round-trips volume and distance', () => {
    expect(mlToOz(1000)).toBeCloseTo(33.814, 2);
    expect(ozToMl(33.814)).toBeCloseTo(1000, 1);
    expect(formatVolume(2500, 'metric')).toBe('2.5 L');
    expect(formatVolume(1250, 'metric')).toBe('1.25 L');
    expect(formatVolume(500, 'metric')).toBe('500 ml');
    expect(formatVolume(1000, 'imperial')).toBe('34 fl oz');
    expect(kmToMiles(5)).toBeCloseTo(3.107, 2);
    expect(milesToKm(kmToMiles(5))).toBeCloseTo(5, 6);
  });
});

describe('date, time and timezone-safe helpers', () => {
  it('formats local ISO dates without UTC off-by-one errors', () => {
    const date = new Date(2026, 11, 18, 23, 30, 0);
    expect(toISODate(date)).toBe('2026-12-18');
    expect(parseISODate('2026-12-18').getDate()).toBe(18);
    expect(parseISODate('2026-12-18').getMonth()).toBe(11);
    expect(isValidISODate('2026-12-18')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('18-12-2026')).toBe(false);
  });

  it('adds days and computes calendar differences across month boundaries and DST', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffCalendarDays('2026-03-01', '2026-03-31')).toBe(30);
    expect(diffCalendarDays('2026-12-18', '2026-12-18')).toBe(0);
    expect(formatDateLong('2026-12-18')).toContain('2026');
  });

  it('builds weeks respecting weekStartsOn', () => {
    // 2026-12-18 is a Friday.
    const sundayWeek = getWeekDates('2026-12-18', 0);
    expect(sundayWeek[0]).toBe('2026-12-13');
    expect(sundayWeek[6]).toBe('2026-12-19');
    const mondayWeek = getWeekDates('2026-12-18', 1);
    expect(mondayWeek[0]).toBe('2026-12-14');
    expect(mondayWeek[6]).toBe('2026-12-20');
    const week = buildWeekSummaryDates('2026-12-18', 0);
    expect(week).toHaveLength(7);
    expect(week[0]?.dayLabel).toBe('Sun');
  });

  it('summarises a week and marks completion from data', () => {
    const summary = summarizeWeek(
      [
        { date: '2026-12-13', calories: 2000, calorieTarget: 2200, proteinG: 120, hydrationMl: 2000, workoutMinutes: 30, hasData: true },
        { date: '2026-12-14', calories: 0, calorieTarget: 2200, proteinG: 0, hydrationMl: 0, workoutMinutes: 0, hasData: false },
      ],
      '2026-12-18',
      0,
    );
    expect(summary).toHaveLength(7);
    expect(summary[0]?.completed).toBe(true);
    expect(summary[1]?.completed).toBe(false);
    expect(summary[1]?.hasData).toBe(false);
  });

  it('parses and validates local HH:mm times', () => {
    expect(parseTimeToMinutes('05:10')).toBe(310);
    expect(parseTimeToMinutes('18:12')).toBe(1092);
    expect(parseTimeToMinutes('24:00')).toBeNull();
    expect(parseTimeToMinutes('not-a-time')).toBeNull();
  });

  it('calculates fasting progress from local clock times', () => {
    const noon = new Date(2026, 11, 18, 12, 0, 0);
    const progress = calculateFastingProgress(noon, '05:10', '18:12');
    expect(progress).toBeGreaterThan(0.5);
    expect(progress).toBeLessThan(0.6);
    expect(calculateFastingProgress(new Date(2026, 11, 18, 4, 0, 0), '05:10', '18:12')).toBe(0);
    expect(calculateFastingProgress(new Date(2026, 11, 18, 19, 0, 0), '05:10', '18:12')).toBe(1);
  });

  it('formats currency from integer minor units without float money', () => {
    expect(formatCurrency(3999, 'USD', 'en-US')).toBe('$39.99');
    expect(formatCurrency(799, 'USD', 'en-US')).toBe('$7.99');
    expect(formatCurrency(10000, 'JPY', 'en-US')).toContain('100');
    expect(formatCurrency(550, 'EUR', 'de-DE')).toMatch(/5,50/);
  });

  it('returns Hijri dates and handles empty fallback gracefully', () => {
    expect(formatHijriDate(new Date(2026, 11, 18), 0).length).toBeGreaterThan(3);
    expect(typeof localTimeZone()).toBe('string');
  });
});

describe('localization and dashboard weights', () => {
  it('falls back to English and marks Arabic as RTL', () => {
    expect(translate('en', 'tabs.home')).toBe('Home');
    expect(translate('ar', 'tabs.home')).toBe('الرئيسية');
    expect(translate('fr', 'tabs.home')).toBe('Accueil');
    expect(translate('ur', 'tabs.home')).toBe('Home');
    expect(translate('en', 'dashboard.assalam', { name: 'Thufail' })).toBe('Assalamu Alaikum, Thufail');
    expect(getDirection('ar')).toBe('rtl');
    expect(isRTL('ar')).toBe(true);
    expect(isRTL('en')).toBe(false);
  });

  it('uses integer-like dates for seeded weight data', () => {
    const log: WeightLog = {
      id: 'w1',
      userId: 'u',
      weightKg: 78.4,
      localDate: '2026-12-18',
      timezone: 'UTC',
      loggedAt: '',
      createdAt: '',
    };
    expect(kgToDisplayWeight(log.weightKg, 'imperial')).toBeCloseTo(172.84, 2);
  });
});
