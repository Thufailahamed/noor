import type { Env } from '../env';
import { run, uid } from '../lib/db';

const isDev = (env: Env) => env.ENVIRONMENT === 'local' || env.ENVIRONMENT === 'test';
export const emailConfigured = (env: Env) => isDev(env) || Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);

/** Returns false when no delivery is configured, so callers can say so instead of pretending. */
export async function sendCode(env: Env, to: string, purpose: 'verify_email' | 'reset_password', code: string): Promise<boolean> {
  if (isDev(env)) {
    await run(env, 'INSERT INTO dev_outbox (id,recipient,purpose,code,created_at) VALUES (?,?,?,?,?)', uid(), to, purpose, code, Date.now());
    if (env.ENVIRONMENT === 'local') console.log(`[dev email] ${purpose} code: ${code}`);
    return true;
  }
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const subject = purpose === 'verify_email' ? 'Verify your NOOR Together email' : 'Reset your NOOR Together password';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, text: `Your code is ${code}. It expires in 15 minutes.` }),
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok;
}
