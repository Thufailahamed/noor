/**
 * Lines the companion says without any network call. They greet and invite; they never state rulings,
 * rewards or whether worship was accepted, and never blame.
 */
import type { DayPhase, Personality } from './model';

export type Situation = 'greet' | 'prayerSoon' | 'quran' | 'done' | 'allDone' | 'tap' | 'night';
type Lines = Record<Situation, [string, string]>;

const COMMON: Lines = {
  greet: ['Assalamu alaikum! Good to see you.', 'السلام عليكم! سعيد برؤيتك.'],
  prayerSoon: ['{prayer} is coming up in {time}.', 'اقترب وقت {prayer}: بعد {time}.'],
  quran: ['Shall we continue where you stopped in the Quran?', 'هل نكمل من حيث توقفت في القرآن؟'],
  done: ['That is ticked off. Well done for making time.', 'تم. أحسنت لأنك خصصت وقتًا.'],
  allDone: ['Your list for today is complete. Rest well.', 'اكتملت قائمة اليوم. ارتح جيدًا.'],
  tap: ['I am here with you.', 'أنا هنا معك.'],
  night: ['A calm end to the day. Would you like the sleep adhkar?', 'ختام هادئ لليوم. هل نقرأ أذكار النوم؟'],
};

const FLAVOUR: Record<Personality, Partial<Lines>> = {
  gentle: {},
  cheerful: {
    greet: ['Assalamu alaikum! A new moment, how lovely!', 'السلام عليكم! لحظة جديدة جميلة!'],
    done: ['Yay, one more! Lovely.', 'رائع، واحدة أخرى!'],
    tap: ['Hee hee, that tickles!', 'هذا يدغدغ!'],
  },
  calm: {
    greet: ['Assalamu alaikum. Take a breath; we have time.', 'السلام عليكم. خذ نفسًا، لدينا وقت.'],
    done: ['Done, quietly and well.', 'تم بهدوء.'],
    tap: ['Stillness is nice too.', 'السكون جميل أيضًا.'],
  },
  curious: {
    greet: ['Assalamu alaikum! What shall we discover today?', 'السلام عليكم! ماذا نكتشف اليوم؟'],
    quran: ['I wonder what comes next in your reading.', 'ترى ماذا يأتي بعد في قراءتك؟'],
    tap: ['Oh! What was that?', 'أوه! ما هذا؟'],
  },
  encouraging: {
    greet: ['Assalamu alaikum! One small step is a fine start.', 'السلام عليكم! خطوة صغيرة بداية طيبة.'],
    done: ['You did it. Little steps add up.', 'فعلتها. الخطوات الصغيرة تتراكم.'],
    tap: ['Whenever you are ready.', 'متى ما كنت مستعدًا.'],
  },
};

export function say(
  situation: Situation,
  personality: Personality,
  language: 'en' | 'ar',
  vars: Record<string, string> = {},
): string {
  const line = (FLAVOUR[personality][situation] ?? COMMON[situation])[language === 'ar' ? 1 : 0];
  return line.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '');
}

/** What to say on arriving at Home. */
export function situationFor(phase: DayPhase, minutesToPrayer: number | null, remaining: number): Situation {
  if (minutesToPrayer !== null && minutesToPrayer <= 30) return 'prayerSoon';
  if (remaining === 0) return 'allDone';
  if (phase === 'night') return 'night';
  return 'greet';
}

export function welcome(input: {
  day: string;
  hour: number;
  hijri: { month: number; day: number };
  language: 'en' | 'ar';
  personality: Personality;
  name?: string;
}) {
  const { day, hour, hijri, language, personality, name } = input;
  const ar = language === 'ar';
  const friday = new Date(day + 'T12:00:00').getDay() === 5;
  const eid = (hijri.month === 10 && hijri.day === 1) || (hijri.month === 12 && hijri.day === 10);
  const time = ar
    ? hour < 12
      ? 'صباح الخير'
      : 'مساء الخير'
    : hour < 12
      ? 'Good morning'
      : hour < 17
        ? 'Good afternoon'
        : 'Good evening';
  const hello = (text: string) => text + (name ? (ar ? '، ' : ', ') + name : '') + '!';
  if (eid) return hello(ar ? 'عيد مبارك' : 'Eid Mubarak');
  if (hijri.month === 9 && hijri.day % 3 === 1) return hello(ar ? 'رمضان مبارك' : 'Ramadan Mubarak');
  if (friday) return ar ? 'اليوم الجمعة. هل نختار وقتًا للقراءة؟' : 'It’s Friday. Shall we find a little reading time?';
  const variants = [
    hello(time),
    say('greet', personality, language),
    hello(ar ? 'أهلاً بعودتك' : 'Welcome back'),
    hour < 12
      ? ar
        ? 'هل نبدأ بلحظة هادئة؟'
        : 'Shall we start with a quiet moment?'
      : say('quran', personality, language),
  ];
  return variants[Number(day.slice(-2)) % variants.length] ?? hello(time);
}
