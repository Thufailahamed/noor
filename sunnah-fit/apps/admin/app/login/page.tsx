import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { getAdminSession } from '@/lib/auth';
import { loginAction } from './actions';

export const metadata = { title: 'Admin sign in' };

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const existing = await getAdminSession();
  if (existing && !params.error) redirect('/');
  const errorMessage =
    params.error === 'invalid'
      ? 'That password does not match the local admin password.'
      : params.error === 'missing'
        ? 'Enter an email address and password.'
        : params.error === 'config'
          ? 'Admin session secret is not configured.'
          : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#081A17]">
            <svg width="24" height="24" viewBox="0 0 1024 1024" aria-hidden="true">
              <path d="M260 760 V500 C260 330 390 200 512 200 C634 200 764 330 764 500 V760" fill="none" stroke="#F5F8F6" strokeWidth="60" strokeLinecap="round" />
              <path d="M352 760 L512 420 L672 760" fill="none" stroke="#C3F36B" strokeWidth="80" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <p className="font-display text-lg font-bold leading-tight">Sunnah Fit Admin</p>
            <p className="text-xs text-muted">SynapX operations · Phase 1</p>
          </div>
        </div>
        <div className="admin-card p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2 text-brand-strong">
            <ShieldCheck size={18} />
            <h1 className="font-display text-xl font-bold text-ink">Server-verified access</h1>
          </div>
          <p className="mb-5 text-sm leading-relaxed text-secondary">
            Administrative access is checked on the server with a signed HTTP-only session cookie. In local development the demo admin password defaults to{' '}
            <code className="rounded bg-surface2 px-1.5 py-0.5 text-xs text-ink">sunnahfit-admin</code> (override with{' '}
            <code className="rounded bg-surface2 px-1.5 py-0.5 text-xs text-ink">ADMIN_DEMO_PASSWORD</code>). Production requires the configured password and session secret.
          </p>
          {errorMessage ? (
            <p role="alert" className="mb-4 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {errorMessage}
            </p>
          ) : null}
          <form action={loginAction} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                Admin email
              </label>
              <input id="email" name="email" type="email" required autoComplete="username" defaultValue="demo@synapx.example" className="admin-input w-full" placeholder="admin@synapx.example" />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                Password
              </label>
              <input id="password" name="password" type="password" required autoComplete="current-password" className="admin-input w-full" placeholder="Local admin password" />
            </div>
            <button type="submit" className="h-11 w-full rounded-xl bg-brand-strong text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              Sign in to admin
            </button>
          </form>
          <p className="mt-5 text-xs leading-relaxed text-muted">
            Demonstration data only. Admin pages are not publicly exposed in production: requests without a valid server session receive an access-denied screen. Client-side flags never grant access.
          </p>
        </div>
        <p className="mt-5 text-center text-xs text-muted">
          <Link href="/" className="underline hover:text-ink">
            Back to dashboard
          </Link>
        </p>
      </div>
    </main>
  );
}
