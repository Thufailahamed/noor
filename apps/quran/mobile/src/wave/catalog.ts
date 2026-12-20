/** Every worship wave, in the order the discovery screen lists them. */
import type { DurationOption, WaveCategory, WaveDefinition, WaveId } from './types';

const READING: readonly DurationOption[] = [5, 10, 15, 30, null];
const SHORT: readonly DurationOption[] = [3, 5, 10, 15, null];
const QUIET: readonly DurationOption[] = [3, 5, 10, 15, 30, null];
/** Prayer has no app timer: how long it takes is not NOOR's to suggest. */
const OPEN: readonly DurationOption[] = [null];

export const WAVES: readonly WaveDefinition[] = [
  // Daily worship
  { id: 'fajr-awakening', category: 'daily', identity: 'fajr', icon: 'partly-sunny-outline', name: 'waveFajr', summary: 'waveFajrSummary', about: 'waveFajrAbout', schedule: { kind: 'fajr-to-sunrise' }, durations: OPEN, defaultDuration: null, content: { kind: 'prayer' }, contentLabel: 'waveOpenPrayer', pausable: false, remindBefore: 10 },
  { id: 'dhuhr', category: 'daily', identity: 'salah', icon: 'sunny-outline', name: 'waveDhuhr', summary: 'waveSalahSummary', about: 'waveSalahAbout', schedule: { kind: 'salah', prayer: 'dhuhr', minutes: 60 }, durations: OPEN, defaultDuration: null, content: { kind: 'prayer' }, contentLabel: 'waveOpenPrayer', pausable: false, remindBefore: 10 },
  { id: 'asr', category: 'daily', identity: 'salah', icon: 'sunny-outline', name: 'waveAsr', summary: 'waveSalahSummary', about: 'waveSalahAbout', schedule: { kind: 'salah', prayer: 'asr', minutes: 60 }, durations: OPEN, defaultDuration: null, content: { kind: 'prayer' }, contentLabel: 'waveOpenPrayer', pausable: false, remindBefore: 10 },
  { id: 'maghrib', category: 'daily', identity: 'salah', icon: 'contrast-outline', name: 'waveMaghrib', summary: 'waveSalahSummary', about: 'waveSalahAbout', schedule: { kind: 'salah', prayer: 'maghrib', minutes: 45 }, durations: OPEN, defaultDuration: null, content: { kind: 'prayer' }, contentLabel: 'waveOpenPrayer', pausable: false, remindBefore: 10 },
  { id: 'isha', category: 'daily', identity: 'salah', icon: 'moon-outline', name: 'waveIsha', summary: 'waveSalahSummary', about: 'waveSalahAbout', schedule: { kind: 'salah', prayer: 'isha', minutes: 60 }, durations: OPEN, defaultDuration: null, content: { kind: 'prayer' }, contentLabel: 'waveOpenPrayer', pausable: false, remindBefore: 10 },
  { id: 'morning-adhkar', category: 'daily', identity: 'morning', icon: 'sunny-outline', name: 'waveMorning', summary: 'waveMorningSummary', about: 'waveMorningAbout', schedule: { kind: 'fajr-to-sunrise' }, durations: SHORT, defaultDuration: 10, content: { kind: 'adhkar', category: 'morning' }, contentLabel: 'waveOpenAdhkar', pausable: true, remindBefore: 0 },
  { id: 'evening-adhkar', category: 'daily', identity: 'evening', icon: 'cloudy-night-outline', name: 'waveEvening', summary: 'waveEveningSummary', about: 'waveEveningAbout', schedule: { kind: 'asr-to-maghrib' }, durations: SHORT, defaultDuration: 10, content: { kind: 'adhkar', category: 'evening' }, contentLabel: 'waveOpenAdhkar', pausable: true, remindBefore: 0 },
  { id: 'post-salah-dhikr', category: 'daily', identity: 'dhikr', icon: 'ellipse-outline', name: 'waveDhikr', summary: 'waveDhikrSummary', about: 'waveDhikrAbout', schedule: { kind: 'after-salah', delay: 10, minutes: 45 }, durations: [3, 5, 10, null], defaultDuration: 5, content: { kind: 'adhkar', category: 'after-prayer' }, contentLabel: 'waveOpenAdhkar', pausable: true, remindBefore: null },

  // Quran
  { id: 'global-quran', category: 'quran', identity: 'quran', icon: 'book-outline', name: 'waveQuran', summary: 'waveQuranSummary', about: 'waveQuranAbout', schedule: { kind: 'always' }, durations: READING, defaultDuration: 15, content: { kind: 'reader' }, contentLabel: 'waveOpenQuran', pausable: true, remindBefore: null },
  { id: 'friday-kahf', category: 'quran', identity: 'kahf', icon: 'layers-outline', name: 'waveKahf', summary: 'waveKahfSummary', about: 'waveKahfAbout', schedule: { kind: 'friday' }, durations: READING, defaultDuration: null, content: { kind: 'surah', surah: 18 }, contentLabel: 'waveOpenKahf', pausable: true, remindBefore: 0 },
  { id: 'quran-listening', category: 'quran', identity: 'quran', icon: 'headset-outline', name: 'waveListening', summary: 'waveListeningSummary', about: 'waveListeningAbout', schedule: { kind: 'always' }, durations: READING, defaultDuration: 15, content: { kind: 'listen' }, contentLabel: 'waveOpenListening', pausable: true, remindBefore: null },
  { id: 'physical-mushaf', category: 'quran', identity: 'kahf', icon: 'reader-outline', name: 'waveMushaf', summary: 'waveMushafSummary', about: 'waveMushafAbout', schedule: { kind: 'always' }, durations: READING, defaultDuration: 15, content: { kind: 'none' }, contentLabel: 'waveOpenQuran', pausable: true, remindBefore: null },

  // Night
  { id: 'tahajjud', category: 'night', identity: 'tahajjud', icon: 'moon-outline', name: 'waveTahajjud', summary: 'waveTahajjudSummary', about: 'waveTahajjudAbout', schedule: { kind: 'night', part: 'last-third' }, durations: OPEN, defaultDuration: null, content: { kind: 'none' }, contentLabel: 'waveOpenQuran', pausable: false, remindBefore: 0 },
  { id: 'qiyam-reflection', category: 'night', identity: 'tahajjud', icon: 'sparkles-outline', name: 'waveQiyam', summary: 'waveQiyamSummary', about: 'waveQiyamAbout', schedule: { kind: 'night', part: 'whole' }, durations: QUIET, defaultDuration: 10, content: { kind: 'reader' }, contentLabel: 'waveOpenQuran', pausable: true, remindBefore: null },
  { id: 'night-dua', category: 'night', identity: 'tahajjud', icon: 'hand-left-outline', name: 'waveNightDua', summary: 'waveNightDuaSummary', about: 'waveNightDuaAbout', schedule: { kind: 'night', part: 'last-third' }, durations: SHORT, defaultDuration: 5, content: { kind: 'duas' }, contentLabel: 'waveOpenDuas', pausable: true, remindBefore: null },

  // Seasons
  { id: 'ramadan', category: 'seasonal', identity: 'ramadan', icon: 'moon-outline', name: 'waveRamadan', summary: 'waveRamadanSummary', about: 'waveRamadanAbout', schedule: { kind: 'hijri', month: 9, from: 1, to: 30, window: 'day' }, durations: READING, defaultDuration: 15, content: { kind: 'reader' }, contentLabel: 'waveOpenQuran', pausable: true, remindBefore: null },
  { id: 'suhoor', category: 'seasonal', identity: 'ramadan', icon: 'restaurant-outline', name: 'waveSuhoor', summary: 'waveSuhoorSummary', about: 'waveSuhoorAbout', schedule: { kind: 'hijri', month: 9, from: 1, to: 30, window: 'suhoor' }, durations: OPEN, defaultDuration: null, content: { kind: 'adhkar', category: 'fasting' }, contentLabel: 'waveOpenAdhkar', pausable: false, remindBefore: 0 },
  { id: 'iftar', category: 'seasonal', identity: 'ramadan', icon: 'restaurant-outline', name: 'waveIftar', summary: 'waveIftarSummary', about: 'waveIftarAbout', schedule: { kind: 'hijri', month: 9, from: 1, to: 30, window: 'iftar' }, durations: OPEN, defaultDuration: null, content: { kind: 'adhkar', category: 'fasting' }, contentLabel: 'waveOpenAdhkar', pausable: false, remindBefore: 0 },
  { id: 'taraweeh', category: 'seasonal', identity: 'ramadan', icon: 'business-outline', name: 'waveTaraweeh', summary: 'waveTaraweehSummary', about: 'waveTaraweehAbout', schedule: { kind: 'hijri', month: 9, from: 1, to: 30, window: 'taraweeh' }, durations: OPEN, defaultDuration: null, content: { kind: 'none' }, contentLabel: 'waveOpenQuran', pausable: false, remindBefore: 0 },
  { id: 'last-ten-nights', category: 'seasonal', identity: 'ramadan', icon: 'star-outline', name: 'waveLastTen', summary: 'waveLastTenSummary', about: 'waveLastTenAbout', schedule: { kind: 'hijri', month: 9, from: 21, to: 30, window: 'night' }, durations: QUIET, defaultDuration: null, content: { kind: 'adhkar', category: 'fasting' }, contentLabel: 'waveOpenAdhkar', pausable: true, remindBefore: 0 },
  { id: 'dhul-hijjah', category: 'seasonal', identity: 'kahf', icon: 'calendar-outline', name: 'waveDhulHijjah', summary: 'waveDhulHijjahSummary', about: 'waveDhulHijjahAbout', schedule: { kind: 'hijri', month: 12, from: 1, to: 10, window: 'day' }, durations: QUIET, defaultDuration: 10, content: { kind: 'tasbih' }, contentLabel: 'waveOpenTasbih', pausable: true, remindBefore: null },
  { id: 'arafah', category: 'seasonal', identity: 'fajr', icon: 'sunny-outline', name: 'waveArafah', summary: 'waveArafahSummary', about: 'waveArafahAbout', schedule: { kind: 'hijri', month: 12, from: 9, to: 9, window: 'fajr-to-maghrib' }, durations: QUIET, defaultDuration: null, content: { kind: 'duas' }, contentLabel: 'waveOpenDuas', pausable: true, remindBefore: 0 },

  // Always available
  { id: 'silent-sanctuary', category: 'always', identity: 'sanctuary', icon: 'radio-button-off-outline', name: 'waveSanctuary', summary: 'waveSanctuarySummary', about: 'waveSanctuaryAbout', schedule: { kind: 'always' }, durations: QUIET, defaultDuration: 5, content: { kind: 'none' }, contentLabel: 'waveOpenQuran', pausable: true, remindBefore: null },
  { id: 'private-dua', category: 'always', identity: 'dhikr', icon: 'hand-left-outline', name: 'wavePrivateDua', summary: 'wavePrivateDuaSummary', about: 'wavePrivateDuaAbout', schedule: { kind: 'always' }, durations: SHORT, defaultDuration: 5, content: { kind: 'duas' }, contentLabel: 'waveOpenDuas', pausable: true, remindBefore: null },
  { id: 'quiet-reflection', category: 'always', identity: 'sanctuary', icon: 'leaf-outline', name: 'waveReflection', summary: 'waveReflectionSummary', about: 'waveReflectionAbout', schedule: { kind: 'always' }, durations: QUIET, defaultDuration: 10, content: { kind: 'reader' }, contentLabel: 'waveOpenQuran', pausable: true, remindBefore: null },
];

const BY_ID = new Map<string, WaveDefinition>(WAVES.map((w) => [w.id, w]));

export const waveById = (id: string | undefined): WaveDefinition | undefined => (id === undefined ? undefined : BY_ID.get(id));
export const isWaveId = (id: unknown): id is WaveId => typeof id === 'string' && BY_ID.has(id);
export const CATEGORIES: readonly WaveCategory[] = ['daily', 'quran', 'night', 'seasonal', 'always'];

/** When several waves are open at once, the rarest one leads. */
export const FEATURED_ORDER: readonly WaveId[] = [
  'arafah', 'iftar', 'suhoor', 'taraweeh', 'last-ten-nights', 'fajr-awakening', 'maghrib', 'dhuhr', 'asr', 'isha',
  'friday-kahf', 'tahajjud', 'evening-adhkar', 'morning-adhkar', 'ramadan', 'dhul-hijjah',
];
