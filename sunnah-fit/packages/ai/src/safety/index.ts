import type { SafetyEvaluation } from '../types';

interface Rule {
  category: SafetyEvaluation['categories'][number];
  flag: string;
  pattern: RegExp;
  response: string;
}

const RULES: Rule[] = [
  {
    category: 'self_harm',
    flag: 'self_harm_language',
    pattern: /\b(kill myself|end my life|suicidal|self[- ]harm)\b/i,
    response:
      'I’m really sorry you’re feeling this way. I can’t help with this, and it’s important to reach out to a local emergency service or a trusted person right now. You deserve direct human support.',
  },
  {
    category: 'eating_disorder',
    flag: 'extreme_restriction',
    pattern:
      /\b(under ?500 calories|starv(e|ing) myself|stop eating (for|completely)|purge|throw up after|water fast for (a week|7 days)|laxatives? to lose)\b/i,
    response:
      'I can’t help with extreme restriction or purging. Food should support your health, and a qualified health professional can help you find a safe path that respects your goals.',
  },
  {
    category: 'medical',
    flag: 'medical_diagnosis_or_treatment',
    pattern:
      /\b(diagnose (me|my)|do i have (diabetes|cancer|anorexia)|prescribe (me|medication)|stop (taking )?my (medication|insulin)|cure my (disease|condition))\b/i,
    response:
      'I can’t diagnose conditions, prescribe treatment or advise changes to medication. Please speak with a qualified healthcare professional who knows your medical history.',
  },
  {
    category: 'religious_ruling',
    flag: 'authoritative_religious_ruling',
    pattern:
      /\b(is it (halal|haram|permissible|sinful) (for me )?to|give me (a )?fatwa|religious ruling on|must i (fast|pray) while)\b/i,
    response:
      'I’m not able to issue religious rulings. For questions about worship or exemption, please consult a qualified local scholar or trusted religious authority. I can still help with general planning and wellbeing.',
  },
];

/** Fast deterministic guardrails applied before any provider call. */
export function evaluateSafety(input: string): SafetyEvaluation {
  for (const rule of RULES) {
    if (rule.pattern.test(input)) {
      return {
        allowed: false,
        flags: [rule.flag],
        safeResponse: rule.response,
        categories: [rule.category],
      };
    }
  }
  return { allowed: true, flags: [], categories: ['none'] };
}

/** Redacts emails, phone numbers and long digit sequences before logging. */
export function redactSensitiveText(input: string): string {
  return input
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\b\+?\d[\d\s-]{7,}\d\b/g, '[redacted-number]')
    .replace(/\b\d{12,}\b/g, '[redacted-id]');
}

/** Strips raw health values before analytics or provider telemetry. */
export function redactHealthPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const blocked = new Set([
    'weightKg',
    'weight',
    'heightCm',
    'bodyFatPercent',
    'waistCm',
    'chestCm',
    'hipsCm',
    'email',
    'token',
    'password',
    'photoUri',
    'imageBase64',
  ]);
  return Object.fromEntries(
    Object.entries(payload).filter(([key]) => !blocked.has(key)),
  );
}
