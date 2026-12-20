'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X } from 'lucide-react';

const NAV = [
  { href: '/features', label: 'Features' },
  { href: '/nutrition', label: 'Nutrition' },
  { href: '/fitness', label: 'Fitness' },
  { href: '/ramadan', label: 'Ramadan' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-line/80 bg-bg/85 backdrop-blur-xl">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Sunnah Fit home">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#081A17] ring-1 ring-line-strong">
            <svg width="20" height="20" viewBox="0 0 1024 1024" aria-hidden="true">
              <path d="M260 760 V500 C260 330 390 200 512 200 C634 200 764 330 764 500 V760" fill="none" stroke="#F5F8F6" strokeWidth="60" strokeLinecap="round" />
              <path d="M352 760 L512 420 L672 760" fill="none" stroke="#C3F36B" strokeWidth="80" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="512" cy="420" r="44" fill="#34D399" />
            </svg>
          </span>
          <span className="leading-tight">
            <span className="block font-display text-[15px] font-bold tracking-tight text-ink">Sunnah Fit</span>
            <span className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-muted">by SynapX</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-full px-3.5 py-2 text-[13px] font-medium transition ${active ? 'bg-surface2 text-ink' : 'text-secondary hover:text-ink'}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/contact" className="hidden h-10 items-center gap-1.5 rounded-xl bg-accent px-4 text-[13px] font-semibold text-[#102019] transition hover:brightness-105 sm:inline-flex">
            Get launch updates <ArrowRight size={14} />
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong text-ink lg:hidden"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="border-t border-line bg-surface lg:hidden">
          <nav className="container-x flex flex-col py-3" aria-label="Mobile">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`rounded-xl px-3 py-3 text-sm font-medium ${pathname === item.href ? 'bg-surface2 text-ink' : 'text-secondary'}`}
              >
                {item.label}
              </Link>
            ))}
            <Link href="/contact" onClick={() => setOpen(false)} className="mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-accent text-sm font-semibold text-[#102019]">
              Get launch updates
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
