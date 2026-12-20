'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_SESSION_COOKIE, createSessionToken, isLocalDemoMode, SESSION_TTL_SECONDS } from '@/lib/auth';

export async function loginAction(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  if (!email || !email.includes('@') || !password) {
    redirect('/login?error=missing');
  }
  const expectedPassword = process.env.ADMIN_DEMO_PASSWORD || (isLocalDemoMode() ? 'sunnahfit-admin' : undefined);
  if (!expectedPassword || password !== expectedPassword) {
    redirect('/login?error=invalid');
  }
  const token = createSessionToken({
    email,
    name: isLocalDemoMode() ? 'Demo Admin' : 'Sunnah Fit Admin',
    role: 'super_admin',
    isDemo: isLocalDemoMode(),
  });
  if (!token) {
    redirect('/login?error=config');
  }
  const store = await cookies();
  store.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  redirect('/');
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_SESSION_COOKIE);
  redirect('/login');
}
