import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Clock, Sparkles, type LucideIcon } from 'lucide-react';
import { PREMIUM_FEATURES, SUBSCRIPTION_PLANS, formatCurrency } from '@sunnahfit/shared';

export function StatusBadge({ status }: { status: 'live' | 'demo' | 'upcoming' | 'planned' }) {
  const map = {
    live: { label: 'Working in Phase 1', className: 'bg-brand-soft text-brand' },
    demo: { label: 'Local demonstration', className: 'bg-[#2b2416] text-gold' },
    upcoming: { label: 'Upcoming · Phase 2', className: 'bg-surface3 text-secondary' },
    planned: { label: 'Planned', className: 'bg-surface3 text-muted' },
  } as const;
  const item = map[status];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] ${item.className}`}>{item.label}</span>;
}

export function FeatureCard({
  icon: Icon,
  title,
  description,
  status,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  status: 'live' | 'demo' | 'upcoming' | 'planned';
}) {
  return (
    <div className="card-dark flex h-full flex-col p-5">
      <div className="mb-4 flex items-start justify-between gap-2">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-brand">
          <Icon size={20} />
        </span>
        <StatusBadge status={status} />
      </div>
      <h3 className="font-display text-[17px] font-bold tracking-tight text-ink">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-secondary">{description}</p>
    </div>
  );
}

export function LaunchCta({
  title = 'Be ready when Sunnah Fit launches.',
  body = 'Join launch updates for Phase 2 progress, early access invitations and store availability. No spam, no fabricated testimonials — just honest product updates.',
}: {
  title?: string;
  body?: string;
}) {
  return (
    <section className="container-x py-16 md:py-20">
      <div className="relative overflow-hidden rounded-[32px] border border-line-strong bg-[#081A17] px-6 py-12 text-center md:px-14 md:py-16">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-[#1c4035]" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full border border-[#1c4035]" aria-hidden="true" />
        <div className="relative mx-auto max-w-2xl">
          <span className="eyebrow justify-center text-gold">
            <Sparkles size={13} /> Launching soon
          </span>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-cream md:text-[38px] md:leading-[1.12]">{title}</h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[#b9cec4] md:text-base">{body}</p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link href="/contact" className="btn-primary">
              Get launch updates <ArrowRight size={16} />
            </Link>
            <Link href="/features" className="btn-secondary border-[#2b4b40] bg-transparent text-cream hover:bg-[#10231c]">
              Explore features
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#8fa79b]">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={13} /> iOS & Android · coming soon
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check size={13} /> No paid API keys required to explore Phase 1 locally
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FaqList({ items }: { items: Array<{ question: string; answer: string }> }) {
  return (
    <div className="divide-y divide-line rounded-[24px] border border-line bg-surface">
      {items.map((item) => (
        <details key={item.question} className="group px-5 py-4 md:px-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-display text-[15px] font-semibold text-ink marker:hidden">
            {item.question}
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong text-secondary transition group-open:rotate-45">+</span>
          </summary>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-secondary">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}

export function PricingCards({ compact = false }: { compact?: boolean }) {
  const plans = SUBSCRIPTION_PLANS;
  const highlight = 'annual';
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {plans.map((plan) => {
        const isHighlight = plan.id === highlight;
        const price = plan.id === 'free' ? 'Free' : formatCurrency(plan.priceCents, plan.currency);
        const interval = plan.interval === 'month' ? 'per month' : plan.interval === 'year' ? 'per year' : plan.interval === 'one_time' ? 'one-time' : 'forever';
        return (
          <div
            key={plan.id}
            className={`relative flex h-full flex-col rounded-[24px] border p-5 ${
              isHighlight ? 'border-brand bg-[#0c231c] shadow-[0_20px_60px_-30px_rgba(52,211,153,0.5)]' : 'border-line bg-surface'
            }`}
          >
            {plan.badge ? (
              <span className="absolute -top-3 left-5 rounded-full bg-accent px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#102019]">{plan.badge}</span>
            ) : null}
            <p className="font-display text-[15px] font-bold text-ink">{plan.name}</p>
            <p className="mt-1 min-h-[40px] text-xs leading-relaxed text-secondary">{plan.description}</p>
            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="font-display text-4xl font-extrabold tracking-tight text-ink">{price}</span>
              <span className="text-xs text-muted">{interval}</span>
            </div>
            <p className="mt-1.5 text-[10px] text-muted">Demonstration price · final store prices vary by region</p>
            <ul className="mt-5 flex-1 space-y-2.5">
              {(compact ? plan.features.slice(0, 5) : plan.features).map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-[13px] leading-snug text-secondary">
                  <Check size={14} className="mt-0.5 shrink-0 text-brand" />
                  {feature}
                </li>
              ))}
            </ul>
            <Link
              href="/contact"
              className={`mt-6 inline-flex h-10 items-center justify-center rounded-xl text-sm font-semibold transition ${
                isHighlight ? 'bg-accent text-[#102019] hover:brightness-105' : 'border border-line-strong text-ink hover:border-brand'
              }`}
            >
              {plan.id === 'free' ? 'Start free when live' : 'Get launch updates'}
            </Link>
          </div>
        );
      })}
    </div>
  );
}

export function PremiumBenefitGrid() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {PREMIUM_FEATURES.map((benefit) => (
        <div key={benefit.feature} className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-display text-sm font-bold text-ink">{benefit.title}</p>
          <p className="mt-1.5 text-xs leading-relaxed text-secondary">{benefit.description}</p>
        </div>
      ))}
    </div>
  );
}
