'use client';
import { ApiFailure } from '@noor-together/api-client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api, listeners } from './api';
import { sections } from './sections';

export interface Admin { role: string; permissions: string[] }
const AdminContext = createContext<Admin | null>(null);
export const useAdmin = () => useContext(AdminContext)!;

export function Shell({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading');
  const [error, setError] = useState('');
  const path = usePathname();

  const load = useCallback(async () => {
    try {
      setAdmin(await api.request<Admin>('GET', '/admin/me'));
      setState('in');
      setError('');
    } catch (e) {
      setState('out');
      if (e instanceof ApiFailure && e.status === 403) setError('This account has no administrator role.');
      else if (e instanceof ApiFailure && e.status !== 401) setError(e.message);
    }
  }, []);
  useEffect(() => {
    void load();
    const out = () => setState('out');
    listeners.add(out);
    return () => void listeners.delete(out);
  }, [load]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api.auth.login({ email: String(form.get('email')), password: String(form.get('password')) });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in failed');
    }
  }

  if (state === 'loading') return <p className="p-8" role="status">Loading</p>;
  if (state === 'out' || !admin) {
    return (
      <main className="mx-auto mt-24 max-w-sm rounded-2xl bg-surface p-8 shadow-sm">
        <h1 className="mb-6 text-2xl font-semibold">NOOR Together Admin</h1>
        <form onSubmit={signIn} className="flex flex-col gap-4">
          <label className="text-sm font-medium">Email<input name="email" type="email" required autoComplete="username" className="mt-1 w-full rounded-lg border border-line bg-white p-3" /></label>
          <label className="text-sm font-medium">Password<input name="password" type="password" required autoComplete="current-password" className="mt-1 w-full rounded-lg border border-line bg-white p-3" /></label>
          <button className="rounded-full bg-forest p-3 font-semibold text-surface">Sign in</button>
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        </form>
      </main>
    );
  }
  return (
    <AdminContext.Provider value={admin}>
      <div className="flex min-h-screen flex-col md:flex-row">
        <nav aria-label="Sections" className="border-b border-line bg-surface p-4 md:w-60 md:border-b-0 md:border-r">
          <p className="mb-1 font-semibold">NOOR Together</p>
          <p className="mb-4 text-xs text-muted">Role: {admin.role}</p>
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {sections.filter((s) => admin.permissions.includes(s.permission)).map((s) => {
              const href = s.slug === 'overview' ? '/' : `/${s.slug}`;
              return (
                <li key={s.slug}>
                  <Link href={href} aria-current={path === href ? 'page' : undefined} className={`block whitespace-nowrap rounded-lg px-3 py-2 text-sm ${path === href ? 'bg-sage font-semibold' : 'hover:bg-cream'}`}>{s.title}</Link>
                </li>
              );
            })}
          </ul>
          <button onClick={() => void api.auth.logout()} className="mt-4 text-sm underline">Sign out</button>
        </nav>
        <main className="min-w-0 flex-1 p-6 md:p-10">{children}</main>
      </div>
    </AdminContext.Provider>
  );
}
