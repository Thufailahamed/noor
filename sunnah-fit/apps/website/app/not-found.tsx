import Link from 'next/link';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <section className="container-x flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface2 text-secondary">
        <Compass size={24} />
      </span>
      <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-ink">Page not found</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-secondary">The page you were looking for doesn’t exist. Explore the product features or head back to the homepage.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn-primary">Back to home</Link>
        <Link href="/features" className="btn-secondary">Explore features</Link>
      </div>
    </section>
  );
}
