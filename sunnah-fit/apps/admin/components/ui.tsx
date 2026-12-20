import React from 'react';
import Link from 'next/link';
import { LockKeyhole, ShieldAlert, type LucideIcon } from 'lucide-react';

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-strong">{eyebrow}</p> : null}
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink md:text-[28px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function DemoBadge({ label = 'Demonstration data' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface2 px-2.5 py-1 text-[11px] font-medium text-secondary">
      <span className="h-1.5 w-1.5 rounded-full bg-brand" />
      {label}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  change,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  change?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'brand' | 'gold' | 'warning';
}) {
  const toneClass =
    tone === 'brand'
      ? 'bg-brand-soft text-brand-strong'
      : tone === 'gold'
        ? 'bg-[color-mix(in_srgb,var(--gold)_16%,transparent)] text-gold'
        : tone === 'warning'
          ? 'bg-warning/10 text-warning'
          : 'bg-surface2 text-secondary';
  return (
    <div className="admin-card p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">{label}</p>
        {Icon ? (
          <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${toneClass}`}>
            <Icon size={15} />
          </span>
        ) : null}
      </div>
      <p className="mt-2 font-display text-2xl font-bold tracking-tight text-ink">{value}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
        {change ? <span className="font-semibold text-brand-strong">{change}</span> : null}
        {hint ? <span>{hint}</span> : null}
      </div>
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = '',
  padded = true,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`admin-card ${className}`}>
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 md:px-5">
          <div>
            <h2 className="font-display text-sm font-bold text-ink">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={padded ? 'p-4 md:p-5' : ''}>{children}</div>
    </section>
  );
}

export function Pill({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'gold';
}) {
  const classes: Record<string, string> = {
    neutral: 'bg-surface2 text-secondary border-line',
    success: 'bg-brand-soft text-brand-strong border-transparent',
    warning: 'bg-warning/10 text-warning border-transparent',
    danger: 'bg-danger/10 text-danger border-transparent',
    info: 'bg-info/10 text-info border-transparent',
    gold: 'bg-[color-mix(in_srgb,var(--gold)_16%,transparent)] text-gold border-transparent',
  };
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${classes[tone]}`}>{children}</span>;
}

export function DemoNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-line bg-surface2 px-4 py-3 text-xs leading-relaxed text-secondary">
      <ShieldAlert size={15} className="mt-0.5 shrink-0 text-brand-strong" />
      <p>{children}</p>
    </div>
  );
}

export function AccessDenied({ permission }: { permission?: string }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface2 text-secondary">
        <LockKeyhole size={24} />
      </div>
      <h1 className="font-display text-xl font-bold text-ink">Administrative access required</h1>
      <p className="mt-2 text-sm leading-relaxed text-secondary">
        This area is protected by server-side role checks{permission ? ` (${permission})` : ''}. Sign in with an authorised admin account to continue. Client-side flags never grant access.
      </p>
      <Link href="/login" className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-strong px-4 text-sm font-semibold text-white">
        Go to admin sign in
      </Link>
    </div>
  );
}

export function KeyValue({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-right text-xs font-medium text-ink">{value}</span>
    </div>
  );
}
