import { z } from 'zod';
export const topics = [
  'prayer',
  'plan',
  'read',
  'dua',
  'habit',
  'hifz',
  'goal',
  'learn',
  'reminder',
  'reflect',
  'world',
  'study',
  'fast',
  'dhikr',
  'greet',
  'support',
  'scholar',
  'unknown',
] as const;
export type Topic = (typeof topics)[number];
export const reply = z.strictObject({
  topic: z.enum(topics),
  display: z.string().min(1).max(600),
  spoken: z.string().max(600),
  animation: z.enum(['reading', 'learning', 'curious', 'greeting', 'encouraging', 'thinking']),
  expression: z.enum(['gentle', 'curious']),
  actions: z.array(z.enum(topics)).max(2),
  references: z.array(z.string()).max(0),
  requiresConfirmation: z.literal(true),
});
const rules: [Topic, RegExp][] = [
  ['scholar', /fatwa|ruling|halal|haram|permissible|obligatory|allowed|حكم|حرام|حلال|يجوز|فتوى/],
  ['reminder', /remind|alarm|notif|تنبيه|ذكرني|تذكير/],
  ['hifz', /hif[dz]|memori|revis|حفظ|مراجعة/],
  ['study', /explain|tafsir|meaning|interpret|تفسير|اشرح/],
  ['goal', /reading plan|goal|هدف|خطة قراءة/],
  ['prayer', /prayer|sala[ht]|fajr|dhuhr|asr|maghrib|isha|صلا|صَل|الفجر|العصر|المغرب|العشاء|الظهر/],
  ['fast', /fasting|ramadan|صوم|صيام|رمضان/],
  ['dhikr', /dhikr|tasb|تسبيح|ذكر/],
  ['dua', /dua|du.a|adhkar|supplication|دعاء|أذكار/],
  ['read', /read|qur|surah|ayah|قر[اآ]|سورة|آية/],
  ['habit', /habit|عادة|عادات/],
  ['reflect', /journal|reflect|gratitude|تأمل|امتن/],
  ['world', /adventure|garden|scarf|outfit|world|مغامرة|حديقة/],
  ['learn', /learn|quiz|lesson|تعل|اختبار/],
  ['plan', /left|today|journey|routine|plan|روتين|اليوم|رحل/],
  ['support', /encourage|tired|difficult|overwhelm|صعب|تعب/],
  ['greet', /\b(hi|hello|salaam|salam)\b|مرحبا|السلام/],
];
export function intent(text: string): Topic {
  return rules.find(([, r]) => r.test(text.toLowerCase()))?.[0] ?? 'unknown';
}
