/**
 * Calculation methods with their parameters and where those come from. The adhan-js presets are read from
 * adhan-js itself (version 4.4.3), so this table can never drift from what the engine computes. The added
 * regional methods carry the angles their authorities publish; see docs/wave/PRAYER_METHODS.md for the sources.
 */
import { CalculationMethod, CalculationParameters, Rounding } from 'adhan';

export const ADHAN_METHODS = [
  'MuslimWorldLeague',
  'NorthAmerica',
  'Egyptian',
  'Karachi',
  'UmmAlQura',
  'Dubai',
  'Kuwait',
  'Qatar',
  'Singapore',
  'Turkey',
  'Tehran',
  'MoonsightingCommittee',
] as const;

/** Methods added beside the adhan-js presets. Each is built from published angles; none adds a time offset of its own. */
export const REGIONAL_METHODS = ['Malaysia', 'Indonesia', 'France', 'Russia', 'Gulf'] as const;

export type AdhanMethodId = (typeof ADHAN_METHODS)[number];
export type RegionalMethodId = (typeof REGIONAL_METHODS)[number];

export interface CustomMethod {
  /** Depression of the Sun at Fajr, 10° to 22°. */
  fajrAngle: number;
  /** Depression of the Sun at Isha, 10° to 22°. Ignored when `ishaInterval` is above 0. */
  ishaAngle: number;
  /** Minutes after sunset for Isha, 0 (use the angle) to 180. */
  ishaInterval: number;
  /** Depression of the Sun at Maghrib, 0 (sunset) to 6°. */
  maghribAngle: number;
}

export const DEFAULT_CUSTOM_METHOD: CustomMethod = { fajrAngle: 18, ishaAngle: 17, ishaInterval: 0, maghribAngle: 0 };

type Times = { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number };

export interface MethodProfile {
  id: string;
  name: string;
  /** Who publishes it, or who is commonly understood to use it. */
  authority: string;
  /** Where it is commonly used. A starting suggestion only. */
  regions: string;
  fajrAngle: number;
  ishaAngle: number;
  /** Minutes after sunset; 0 when Isha is angle based. */
  ishaInterval: number;
  /** Isha interval in Ramadan, when the method sets one. */
  ishaIntervalRamadan?: number;
  /** 0 when Maghrib is sunset. */
  maghribAngle: number;
  /** Minutes the method itself adds to each time (for instance to stay clear of the transit). */
  methodAdjustments: Times;
  rounding: 'nearest' | 'up';
  /** Fajr and Isha follow a seasonal curve instead of fixed angles (Moonsighting Committee). */
  seasonal: boolean;
  /** Where the parameters come from. */
  source: string;
}

const ZERO: Times = { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };

const DESCRIPTION: Record<AdhanMethodId | RegionalMethodId, Pick<MethodProfile, 'name' | 'authority' | 'regions'>> = {
  MuslimWorldLeague: { name: 'Muslim World League', authority: 'Muslim World League', regions: 'Europe, Far East, parts of the Americas' },
  NorthAmerica: { name: 'ISNA (North America)', authority: 'Islamic Society of North America', regions: 'United States, Canada' },
  Egyptian: { name: 'Egyptian General Authority', authority: 'Egyptian General Authority of Survey', regions: 'Africa, Syria, Iraq, Lebanon' },
  Karachi: { name: 'University of Islamic Sciences, Karachi', authority: 'University of Islamic Sciences, Karachi', regions: 'Pakistan, India, Bangladesh, Afghanistan' },
  UmmAlQura: { name: 'Umm al-Qura, Makkah', authority: 'Umm al-Qura University, Makkah', regions: 'Saudi Arabia' },
  Dubai: { name: 'Dubai', authority: 'Batoul Apps research for the UAE (not an official calculation)', regions: 'United Arab Emirates' },
  Kuwait: { name: 'Kuwait', authority: 'Kuwait', regions: 'Kuwait' },
  Qatar: { name: 'Qatar', authority: 'Qatar (modified Umm al-Qura)', regions: 'Qatar' },
  Singapore: { name: 'Singapore (MUIS)', authority: 'Majlis Ugama Islam Singapura', regions: 'Singapore' },
  Turkey: { name: 'Diyanet, Turkey', authority: 'Diyanet İşleri Başkanlığı (approximation)', regions: 'Türkiye' },
  Tehran: { name: 'Institute of Geophysics, Tehran', authority: 'Institute of Geophysics, University of Tehran', regions: 'Iran' },
  MoonsightingCommittee: { name: 'Moonsighting Committee', authority: 'Moonsighting Committee Worldwide (Khalid Shaukat)', regions: 'United Kingdom, North America' },
  Malaysia: { name: 'JAKIM, Malaysia', authority: 'Jabatan Kemajuan Islam Malaysia', regions: 'Malaysia' },
  Indonesia: { name: 'KEMENAG, Indonesia', authority: 'Kementerian Agama Republik Indonesia', regions: 'Indonesia' },
  France: { name: 'France (12°)', authority: 'Union des Organisations Islamiques de France (now Musulmans de France)', regions: 'France' },
  Russia: { name: 'Russia', authority: 'Spiritual Administration of Muslims of Russia', regions: 'Russia' },
  Gulf: { name: 'Gulf region', authority: 'Gulf region (fixed 90 minute Isha)', regions: 'Gulf states' },
};

const ADHAN_SOURCE = 'adhan-js 4.4.3 CalculationMethod (MIT), cross-checked with praytimes.org and aladhan.com method tables';

/** Parameters of a regional method, built from the published angles. */
export function regionalParameters(id: RegionalMethodId): CalculationParameters {
  switch (id) {
    case 'Malaysia':
    case 'Indonesia':
      return new CalculationParameters('Other', 20, 18);
    case 'France':
      return new CalculationParameters('Other', 12, 12);
    case 'Russia':
      return new CalculationParameters('Other', 16, 15);
    case 'Gulf':
      return new CalculationParameters('Other', 19.5, 0, 90);
  }
}

const REGIONAL_SOURCE: Record<RegionalMethodId, string> = {
  Malaysia: 'JAKIM: Fajr 20°, Isha 18° (aladhan.com method 17; misykat method table). JAKIM zone timetables add precautionary minutes not modelled here.',
  Indonesia: 'KEMENAG: Fajr 20°, Isha 18° (aladhan.com method 20). Official tables add precautionary minutes not modelled here.',
  France: 'UOIF: Fajr 12°, Isha 12° (aladhan.com method 12; misykat "French"). Many French mosques use 15° or 18° instead.',
  Russia: 'Spiritual Administration of Muslims of Russia: Fajr 16°, Isha 15° (aladhan.com method 14; misykat "Russia").',
  Gulf: 'Gulf region: Fajr 19.5°, Isha 90 minutes after Maghrib (aladhan.com method 8).',
};

function fromParameters(id: AdhanMethodId | RegionalMethodId, p: CalculationParameters, source: string): MethodProfile {
  return {
    id,
    ...DESCRIPTION[id],
    fajrAngle: p.fajrAngle,
    ishaAngle: p.ishaAngle,
    ishaInterval: p.ishaInterval,
    ishaIntervalRamadan: id === 'UmmAlQura' ? 120 : undefined,
    maghribAngle: p.maghribAngle ?? 0,
    methodAdjustments: { ...ZERO, ...p.methodAdjustments },
    rounding: p.rounding === Rounding.Up ? 'up' : 'nearest',
    seasonal: id === 'MoonsightingCommittee',
    source,
  };
}

export const METHOD_PROFILES: Readonly<Record<AdhanMethodId | RegionalMethodId, MethodProfile>> = Object.fromEntries([
  ...ADHAN_METHODS.map((id) => [id, fromParameters(id, CalculationMethod[id](), ADHAN_SOURCE)] as const),
  ...REGIONAL_METHODS.map((id) => [id, fromParameters(id, regionalParameters(id), REGIONAL_SOURCE[id])] as const),
]) as Record<AdhanMethodId | RegionalMethodId, MethodProfile>;

export const clampCustom = (c: Partial<CustomMethod> | undefined): CustomMethod => {
  const v = (n: unknown, lo: number, hi: number, fallback: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n * 10) / 10)) : fallback;
  return {
    fajrAngle: v(c?.fajrAngle, 10, 22, DEFAULT_CUSTOM_METHOD.fajrAngle),
    ishaAngle: v(c?.ishaAngle, 10, 22, DEFAULT_CUSTOM_METHOD.ishaAngle),
    ishaInterval: Math.round(v(c?.ishaInterval, 0, 180, 0)),
    maghribAngle: v(c?.maghribAngle, 0, 6, 0),
  };
};

export function customProfile(c: Partial<CustomMethod> | undefined): MethodProfile {
  const m = clampCustom(c);
  return {
    id: 'Custom',
    name: 'Custom',
    authority: 'Your own angles, for instance from your mosque',
    regions: 'Anywhere',
    ...m,
    methodAdjustments: { ...ZERO },
    rounding: 'nearest',
    seasonal: false,
    source: 'Entered on this device',
  };
}
