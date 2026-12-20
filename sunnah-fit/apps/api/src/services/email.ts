import type { Env } from '../env';

export type EmailTemplateId =
  | 'verify_email'
  | 'welcome'
  | 'password_reset'
  | 'password_changed'
  | 'security_notification'
  | 'account_deletion';

export interface EmailTemplatePayload {
  recipientName?: string;
  code?: string;
  expiresMinutes?: number;
  actionUrl?: string;
  detail?: string;
  appName?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  template: EmailTemplateId;
}

export interface EmailDeliveryResult {
  sent: boolean;
  provider: 'resend' | 'dev' | 'unavailable';
  deliveryId?: string;
  devCode?: string;
  message?: string;
}

interface DevOutboxEntry extends EmailMessage {
  createdAt: number;
  code?: string;
}

const devOutbox: DevOutboxEntry[] = [];

/** Local-only inspection hook used by tests and local tooling. Never exposed in production. */
export function getDevEmailOutbox(): ReadonlyArray<DevOutboxEntry> {
  return devOutbox;
}

export function clearDevEmailOutbox(): void {
  devOutbox.length = 0;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const BRAND = {
  emerald: '#007A50',
  deep: '#073D32',
  lime: '#C7F76A',
  ink: '#101512',
  muted: '#53615A',
  surface: '#F8F9F7',
  white: '#FFFFFF',
};

/** Responsive, branded transactional email shell matching Sunnah Fit Phase 2 tokens. */
export function renderEmailLayout(options: {
  preheader: string;
  eyebrow: string;
  title: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <title>Sunnah Fit</title>
  </head>
  <body style="margin:0;padding:0;background:${BRAND.surface};font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${BRAND.ink};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(options.preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${BRAND.surface};padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:${BRAND.white};border-radius:24px;overflow:hidden;border:1px solid #E4E9E5;">
            <tr>
              <td style="background:linear-gradient(135deg,${BRAND.deep},${BRAND.emerald});padding:28px 28px 24px;">
                <div style="font-family:Manrope,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:22px;font-weight:800;letter-spacing:-0.4px;color:#F5F8F6;">Sunnah Fit</div>
                <div style="font-size:12px;letter-spacing:1.4px;text-transform:uppercase;color:${BRAND.lime};font-weight:700;margin-top:4px;">${escapeHtml(options.eyebrow)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:30px 28px 8px;">
                <h1 style="margin:0;font-family:Manrope,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:24px;line-height:31px;letter-spacing:-0.5px;color:${BRAND.ink};">${escapeHtml(options.title)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:10px 28px 28px;font-size:15px;line-height:24px;color:${BRAND.muted};">
                ${options.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;background:${BRAND.surface};font-size:12px;line-height:18px;color:${BRAND.muted};">
                ${options.footerNote ?? 'Sunnah Fit by SynapX · Move well. Eat well. Live with purpose.'}
              </td>
            </tr>
          </table>
          <div style="max-width:560px;margin:14px auto 0;font-size:11px;line-height:17px;color:#69766F;text-align:center;">
            You received this transactional email because an action was requested for your Sunnah Fit account. Never share verification codes or passwords with anyone.
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function codeBlock(code?: string): string {
  if (!code) return '';
  return `<div style="margin:22px 0;padding:18px;border-radius:16px;background:${BRAND.deep};text-align:center;">
    <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:${BRAND.lime};font-weight:700;">Your code</div>
    <div style="margin-top:8px;font-family:Menlo,Consolas,monospace;font-size:34px;letter-spacing:8px;font-weight:700;color:#F5F8F6;">${escapeHtml(code)}</div>
  </div>`;
}

function button(label: string, url?: string): string {
  if (!url) return '';
  return `<div style="margin:22px 0;"><a href="${escapeHtml(url)}" style="display:inline-block;background:${BRAND.lime};color:#0A261C;text-decoration:none;font-weight:700;font-size:15px;padding:14px 22px;border-radius:14px;">${escapeHtml(label)}</a></div>`;
}

export function buildEmailMessage(
  template: EmailTemplateId,
  to: string,
  payload: EmailTemplatePayload = {},
): EmailMessage {
  const name = payload.recipientName?.trim() || 'there';
  const minutes = payload.expiresMinutes ?? 10;
  switch (template) {
    case 'verify_email':
      return {
        to,
        template,
        subject: 'Verify your Sunnah Fit email',
        html: renderEmailLayout({
          preheader: 'Verify your email to finish setting up Sunnah Fit.',
          eyebrow: 'Verify email',
          title: `Assalamu Alaikum, ${name}`,
          bodyHtml: `<p style="margin:0 0 10px;">Enter this six-digit code in Sunnah Fit to verify your email address:</p>${codeBlock(payload.code)}<p style="margin:0;">This code expires in ${minutes} minutes. If you did not create an account, you can safely ignore this email.</p>`,
        }),
        text: `Assalamu Alaikum ${name},\n\nYour Sunnah Fit verification code is ${payload.code ?? ''}. It expires in ${minutes} minutes.\n\nIf you did not create an account, ignore this email.`,
      };
    case 'welcome':
      return {
        to,
        template,
        subject: 'Welcome to Sunnah Fit',
        html: renderEmailLayout({
          preheader: 'Your personalized journey starts here.',
          eyebrow: 'Welcome',
          title: `Welcome, ${name}`,
          bodyHtml: `<p style="margin:0 0 12px;">Your Sunnah Fit account is ready. Complete your personalized onboarding to shape workouts, halal nutrition and daily routines around your life.</p>${button('Open Sunnah Fit', payload.actionUrl)}<p style="margin:0;">You can edit every preference later in Settings.</p>`,
        }),
        text: `Welcome to Sunnah Fit, ${name}.\n\nYour account is ready. Open the app to complete personalized onboarding.`,
      };
    case 'password_reset':
      return {
        to,
        template,
        subject: 'Reset your Sunnah Fit password',
        html: renderEmailLayout({
          preheader: 'Use this code to choose a new password.',
          eyebrow: 'Password reset',
          title: 'Choose a new password',
          bodyHtml: `<p style="margin:0 0 10px;">We received a request to reset your password. Enter this six-digit code in Sunnah Fit:</p>${codeBlock(payload.code)}<p style="margin:0;">This code expires in ${minutes} minutes. If you did not request a reset, ignore this email — your password stays unchanged.</p>`,
        }),
        text: `Your Sunnah Fit password reset code is ${payload.code ?? ''}. It expires in ${minutes} minutes. If you did not request this, ignore this email.`,
      };
    case 'password_changed':
      return {
        to,
        template,
        subject: 'Your Sunnah Fit password changed',
        html: renderEmailLayout({
          preheader: 'Your password was changed and sessions were protected.',
          eyebrow: 'Security notice',
          title: 'Your password was changed',
          bodyHtml: `<p style="margin:0 0 12px;">Assalamu Alaikum ${name}, your Sunnah Fit password was changed successfully. All active sessions were signed out to protect your account.</p>${button('Sign in with your new password', payload.actionUrl)}<p style="margin:0;">If this was not you, reset your password immediately and contact support.</p>`,
        }),
        text: `Your Sunnah Fit password was changed and all active sessions were signed out. If this was not you, reset your password immediately.`,
      };
    case 'security_notification':
      return {
        to,
        template,
        subject: 'Sunnah Fit account security notice',
        html: renderEmailLayout({
          preheader: 'A security-related change happened on your account.',
          eyebrow: 'Account security',
          title: 'Security update on your account',
          bodyHtml: `<p style="margin:0 0 12px;">Assalamu Alaikum ${name}, ${escapeHtml(payload.detail ?? 'a security-related change was made to your account.')}</p><p style="margin:0;">If you do not recognise this activity, contact support and change your password.</p>`,
        }),
        text: `Sunnah Fit security notice: ${payload.detail ?? 'a security-related change was made to your account.'}`,
      };
    case 'account_deletion':
      return {
        to,
        template,
        subject: 'Your Sunnah Fit account was deleted',
        html: renderEmailLayout({
          preheader: 'Your Sunnah Fit account and personal data were removed.',
          eyebrow: 'Account deletion',
          title: 'Your account has been deleted',
          bodyHtml: `<p style="margin:0 0 12px;">Assalamu Alaikum ${name}, your Sunnah Fit account and associated personal profile, health records and profile media were deleted.</p><p style="margin:0;">Any app store subscriptions are managed separately by Apple or Google and are not cancelled automatically by deleting your Sunnah Fit account.</p>`,
        }),
        text: `Your Sunnah Fit account and associated personal data were deleted. App store subscriptions are managed separately by Apple or Google.`,
      };
  }
}

export function resolveEmailProvider(env: Env): 'resend' | 'dev' | 'unavailable' {
  const configured = env.EMAIL_PROVIDER;
  const apiKey = env.EMAIL_PROVIDER_API_KEY || env.RESEND_API_KEY;
  if (configured === 'resend' && apiKey) return 'resend';
  if (configured === 'dev' && env.ENVIRONMENT !== 'production') return 'dev';
  if (!configured && apiKey && env.ENVIRONMENT !== 'production') return 'resend';
  if (!configured && env.ENVIRONMENT !== 'production') return 'dev';
  if (apiKey) return 'resend';
  return 'unavailable';
}

export function isDevEmailPreviewAllowed(env: Env): boolean {
  return env.ENVIRONMENT !== 'production' && resolveEmailProvider(env) === 'dev';
}

/**
 * Sends a transactional email through Resend (HTTP API) or the local dev
 * provider. Never logs message bodies, codes or API keys.
 */
export async function sendTransactionalEmail(
  env: Env,
  template: EmailTemplateId,
  to: string,
  payload: EmailTemplatePayload = {},
): Promise<EmailDeliveryResult> {
  const message = buildEmailMessage(template, to, payload);
  const provider = resolveEmailProvider(env);
  if (provider === 'unavailable') {
    return {
      sent: false,
      provider,
      message: 'Email delivery is not configured in this environment.',
    };
  }
  if (provider === 'dev') {
    const entry: DevOutboxEntry = {
      ...message,
      createdAt: Date.now(),
      code: payload.code,
    };
    devOutbox.push(entry);
    if (devOutbox.length > 50) devOutbox.shift();
    const result: EmailDeliveryResult = { sent: true, provider: 'dev' };
    if (isDevEmailPreviewAllowed(env) && payload.code) result.devCode = payload.code;
    return result;
  }
  const apiKey = env.EMAIL_PROVIDER_API_KEY || env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, provider: 'unavailable', message: 'Email API key is missing.' };
  }
  const from = env.EMAIL_FROM_ADDRESS || 'Sunnah Fit <no-reply@sunnahfit.example>';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });
    if (!response.ok) {
      return { sent: false, provider: 'resend', message: 'The email provider rejected the request.' };
    }
    const data = (await response.json().catch(() => null)) as { id?: string } | null;
    return { sent: true, provider: 'resend', deliveryId: data?.id };
  } catch {
    return { sent: false, provider: 'resend', message: 'The email provider could not be reached.' };
  }
}
