import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, X } from 'lucide-react';
import { FaqList, LaunchCta, PremiumBenefitGrid, PricingCards, StatusBadge } from '@/components/blocks';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Sunnah Fit demonstration pricing: Free, Monthly Premium USD 7.99, Annual Premium USD 39.99 and Ramadan Pass USD 9.99. No payment is processed in Phase 1.',
};

const COMPARISON = [
  ['Manual meal logging & food search', true, true],
  ['Basic workout library & programs', true, true],
  ['Hydration & weight tracking', true, true],
  ['Sample prayer schedule', true, true],
  ['Local demonstration AI coach', true, true],
  ['AI food analysis', false, true],
  ['Personalised meal plans', false, true],
  ['Adaptive workouts', false, true],
  ['Advanced AI coaching', false, true],
  ['Advanced Ramadan programs', false, true],
  ['Detailed analytics', false, true],
  ['Grocery planning', false, true],
];

const FAQ = [
  {
    question: 'Can I buy Premium today?',
    answer:
      'No. Store billing is not connected in Phase 1. This page and the in-app paywall are previews: no payment is processed, no purchase success is simulated and local state never grants production premium access.',
  },
  {
    question: 'Are these the final prices?',
    answer:
      'No. USD 7.99 monthly, USD 39.99 annually and USD 9.99 for the Ramadan Pass are introductory demonstration prices. Production prices will come from validated App Store and Google Play products and will be localised for each region.',
  },
  {
    question: 'How much does the annual plan save?',
    answer:
      'At the demonstration prices, Annual Premium is USD 39.99 per year versus USD 95.88 for twelve monthly payments — a saving of about 58%. Store pricing may differ by region and currency.',
  },
  {
    question: 'Is there a free trial?',
    answer:
      'No trial is active in Phase 1. Trial eligibility will be determined by the store at purchase when billing is connected. Any future trial will show its exact duration, eligibility and renewal terms before checkout.',
  },
  {
    question: 'What does the Free plan include?',
    answer:
      'Free includes core tracking: manual meal logging, basic workout library, hydration and weight tracking, sample prayer schedule, daily dashboard and local demonstration features.',
  },
  {
    question: 'How will subscriptions be managed?',
    answer:
      'When store billing is connected, subscriptions will renew automatically unless cancelled at least 24 hours before the period ends, and can be managed in your App Store or Google Play account. Entitlements will be verified server-side.',
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="container-x py-16 text-center md:py-24">
          <span className="eyebrow justify-center">Plans & pricing</span>
          <h1 className="mx-auto mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink md:text-[54px]">
            Start free. Go further with Premium.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-secondary md:text-lg">
            Simple plans with clear benefits. The prices below are demonstration values for Phase 1 — no checkout is connected and no payment can be taken.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <StatusBadge status="demo" />
            <StatusBadge status="upcoming" />
          </div>
        </div>
      </section>

      <section className="container-x pb-16 md:pb-20">
        <PricingCards />
        <p className="mx-auto mt-6 max-w-3xl text-center text-xs leading-relaxed text-muted">
          Annual savings are calculated from the demonstration monthly price. Production pricing, trials, currency localisation and renewal terms will come from validated store products. Store billing is not connected in Phase 1, and local subscription state never grants production premium access.
        </p>
      </section>

      <section className="border-y border-line bg-surface/40">
        <div className="container-x py-16 md:py-20">
          <div className="mb-8 max-w-2xl">
            <span className="eyebrow">Premium benefits</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink">Built for deeper personalisation.</h2>
            <p className="mt-3 text-sm leading-relaxed text-secondary">Premium capabilities are architected in Phase 1 and will be activated progressively as real providers and validated calculations are connected.</p>
          </div>
          <PremiumBenefitGrid />
        </div>
      </section>

      <section className="container-x py-16 md:py-20">
        <div className="mb-8 max-w-2xl">
          <span className="eyebrow">Compare plans</span>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink">Free vs Premium</h2>
        </div>
        <div className="overflow-hidden rounded-[24px] border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-surface2/60 text-[11px] uppercase tracking-wide text-muted">
                  <th className="px-5 py-3 font-semibold">Feature</th>
                  <th className="w-28 px-4 py-3 text-center font-semibold">Free</th>
                  <th className="w-32 px-4 py-3 text-center font-semibold text-gold">Premium</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map(([feature, free, premium]) => (
                  <tr key={String(feature)} className="border-b border-line last:border-b-0">
                    <td className="px-5 py-3 text-secondary">{feature}</td>
                    <td className="px-4 py-3 text-center">
                      {free ? <Check size={16} className="mx-auto text-brand" aria-label="Included" /> : <X size={15} className="mx-auto text-muted" aria-label="Not included" />}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {premium ? <Check size={16} className="mx-auto text-gold" aria-label="Included" /> : <X size={15} className="mx-auto text-muted" aria-label="Not included" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="container-x pb-16 md:pb-24">
        <div className="mb-8 max-w-2xl">
          <span className="eyebrow">Pricing questions</span>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink">Answers before you ask.</h2>
        </div>
        <FaqList items={FAQ} />
        <p className="mt-8 text-sm text-secondary">
          Have another question?{' '}
          <Link href="/contact" className="font-semibold text-brand hover:text-accent">
            Get in touch <ArrowRight size={14} className="inline" />
          </Link>
        </p>
      </section>

      <LaunchCta title="Launch updates, no spam." body="We’ll announce store availability, final regional pricing and early access invitations through launch updates." />
    </>
  );
}
