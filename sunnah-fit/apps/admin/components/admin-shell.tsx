'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Apple,
  Bell,
  ChefHat,
  ChevronLeft,
  CreditCard,
  Database,
  Dumbbell,
  LayoutDashboard,
  Layers,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Receipt,
  ScrollText,
  Search,
  Settings,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  Utensils,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ADMIN_ROLE_LABELS, hasAdminPermission, type AdminRole } from '@sunnahfit/config';
import { ADMIN_NAV } from '@/lib/nav';
import { logoutAction } from '@/app/login/actions';
import { ThemeToggle } from './theme-toggle';

const ICONS: Record<string, LucideIcon> = {
  'layout-dashboard': LayoutDashboard,
  users: Users,
  'credit-card': CreditCard,
  'trending-up': TrendingUp,
  database: Database,
  apple: Apple,
  'chef-hat': ChefHat,
  dumbbell: Dumbbell,
  layers: Layers,
  utensils: Utensils,
  moon: Moon,
  sparkles: Sparkles,
  receipt: Receipt,
  trophy: Trophy,
  bell: Bell,
  'life-buoy': LifeBuoy,
  'scroll-text': ScrollText,
  settings: Settings,
};

export interface AdminShellProps {
  session: { email: string; name: string; role: AdminRole; isDemo: boolean };
  children: React.ReactNode;
}

export function AdminShell({ session, children }: AdminShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const groups = ADMIN_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => hasAdminPermission(session.role, item.permission)),
  })).filter((group) => group.items.length > 0);

  const sidebar = (mobile: boolean) => (
    <div className="flex h-full flex-col">
      <div className={`flex h-16 items-center gap-3 border-b border-line px-4 ${collapsed && !mobile ? 'justify-center' : ''}`}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#081A17]">
          <svg width="20" height="20" viewBox="0 0 1024 1024" aria-hidden="true">
            <path d="M260 760 V500 C260 330 390 200 512 200 C634 200 764 330 764 500 V760" fill="none" stroke="#F5F8F6" strokeWidth="60" strokeLinecap="round" />
            <path d="M352 760 L512 420 L672 760" fill="none" stroke="#C3F36B" strokeWidth="80" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        {!collapsed || mobile ? (
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold leading-tight text-ink">Sunnah Fit</p>
            <p className="truncate text-[11px] text-muted">SynapX Admin</p>
          </div>
        ) : null}
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Admin navigation">
        {groups.map((group) => (
          <div key={group.label} className="mb-5">
            {!collapsed || mobile ? (
              <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{group.label}</p>
            ) : null}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon] ?? LayoutDashboard;
                const active = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={`flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-medium transition ${
                        active ? 'bg-brand-soft text-brand-strong' : 'text-secondary hover:bg-surface2 hover:text-ink'
                      } ${collapsed && !mobile ? 'justify-center' : ''}`}
                    >
                      <Icon size={16} className="shrink-0" />
                      {!collapsed || mobile ? <span className="truncate">{item.label}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          className="hidden h-9 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface2 text-xs font-medium text-secondary transition hover:text-ink md:flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronLeft size={15} className={`transition ${collapsed ? 'rotate-180' : ''}`} />
          {!collapsed ? 'Collapse sidebar' : null}
        </button>
        <p className={`mt-3 px-1 text-[10px] leading-relaxed text-muted ${collapsed ? 'hidden' : ''}`}>
          Phase 1 · Demonstration data. Never use real user health information in demo datasets.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg">
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden border-r border-line bg-surface transition-[width] duration-200 md:block ${
          collapsed ? 'w-[76px]' : 'w-[264px]'
        }`}
      >
        {sidebar(false)}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/50" />
          <aside className="absolute inset-y-0 left-0 w-[272px] border-r border-line bg-surface">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface2 text-secondary"
            >
              <X size={16} />
            </button>
            {sidebar(true)}
          </aside>
        </div>
      ) : null}

      <div className={`min-w-0 transition-[padding] duration-200 ${collapsed ? 'md:pl-[76px]' : 'md:pl-[264px]'}`}>
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur md:px-7">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface2 text-secondary md:hidden"
          >
            <Menu size={17} />
          </button>
          <form action="/users" method="get" className="relative hidden max-w-sm flex-1 sm:block" role="search">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input name="q" type="search" placeholder="Search users by name, email or country…" aria-label="Search users" className="admin-input w-full pl-9" />
          </form>
          <div className="flex-1 sm:hidden" />
          <span className="hidden rounded-full border border-line bg-surface2 px-2.5 py-1 text-[11px] font-medium text-muted lg:inline-flex">Demonstration data</span>
          <ThemeToggle />
          <div className="hidden items-center gap-2 rounded-xl border border-line bg-surface2 px-2.5 py-1.5 sm:flex">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-soft text-[10px] font-bold text-brand-strong">
              {session.name.slice(0, 1)}
            </div>
            <div className="leading-tight">
              <p className="text-[11px] font-semibold text-ink">{session.name}</p>
              <p className="text-[10px] text-muted">
                {ADMIN_ROLE_LABELS[session.role]}
                {session.isDemo ? ' · demo' : ''}
              </p>
            </div>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              aria-label="Sign out"
              title="Sign out"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface2 text-secondary transition hover:text-danger"
            >
              <LogOut size={15} />
            </button>
          </form>
        </header>
        <main className="mx-auto max-w-[1500px] px-4 py-6 md:px-7 md:py-8">{children}</main>
      </div>
    </div>
  );
}
