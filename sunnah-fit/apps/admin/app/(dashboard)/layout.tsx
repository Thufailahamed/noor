import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { getAdminSessionWithRole } from '@/lib/auth';
import { AdminShell } from '@/components/admin-shell';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSessionWithRole();
  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg px-5">
        <div className="admin-card max-w-md p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface2 text-secondary">
            <ShieldAlert size={24} />
          </div>
          <h1 className="font-display text-xl font-bold text-ink">Administrative access required</h1>
          <p className="mt-2 text-sm leading-relaxed text-secondary">
            Sunnah Fit Admin is not publicly accessible in production. Sign in with an authorised server-side admin session to continue. Client-side flags never grant access.
          </p>
          <Link href="/login" className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-strong px-4 text-sm font-semibold text-white">
            Go to admin sign in
          </Link>
        </div>
      </div>
    );
  }
  return <AdminShell session={session}>{children}</AdminShell>;
}
