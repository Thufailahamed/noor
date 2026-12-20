import Link from 'next/link';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-5">
      <div className="admin-card max-w-md p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface2 text-secondary">
          <Compass size={24} />
        </div>
        <h1 className="font-display text-xl font-bold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-secondary">The admin page you requested does not exist in this Phase 1 foundation.</p>
        <Link href="/" className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-strong px-4 text-sm font-semibold text-white">
          Back to overview
        </Link>
      </div>
    </div>
  );
}
