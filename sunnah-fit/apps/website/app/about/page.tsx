import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, HeartHandshake, LockKeyhole, Moon, ShieldCheck, Sparkles } from 'lucide-react';
import { LaunchCta } from '@/components/blocks';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Sunnah Fit by SynapX is a Phase 1 foundation for an AI-powered fitness, nutrition, wellness and lifestyle platform designed for Muslims worldwide.',
};

export default function AboutPage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="container-x py-16 md:py-24">
          <span className="eyebrow">About Sunnah Fit</span>
          <h1 className="mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink md:text-[54px]">
            Premium fitness technology that respects your faith and your privacy.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-secondary md:text-lg">
            Sunnah Fit is an AI-powered fitness, nutrition, wellness and lifestyle platform designed for Muslims worldwide, built by SynapX. Our aim is simple: help people move well, eat well and live with purpose — without judgement, exaggeration or dark patterns.
          </p>
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: Sparkles, title: 'Premium craft', body: 'We take inspiration from the best consumer fitness products — clear hierarchy, thoughtful motion, calm surfaces and fast interactions — and build an original identity around emerald, lime and warm gold.' },
            { icon: Moon, title: 'Respectful of Islamic values', body: 'Halal nutrition, prayer-aware scheduling and Ramadan support are part of the foundation. We avoid unnecessary religious decoration, do not issue rulings and never turn worship into a public competition.' },
            { icon: ShieldCheck, title: 'Private by default', body: 'Health data, body measurements, religious preferences, location and photographs are sensitive. Phase 1 keeps local features on-device, uses secure storage for tokens and excludes sensitive values from logs.' },
            { icon: HeartHandshake, title: 'Inclusive and motivational', body: 'Different bodies, schedules and starting points are welcome. We never shame, rank or push extreme dieting or excessive exercise. Rest is part of progress.' },
            { icon: LockKeyhole, title: 'Honest about limits', body: 'Demonstration data is labelled. Sample AI recognition is never presented as real. Store billing is not faked. Local subscription state never grants production premium access.' },
            { icon: Check, title: 'Built to scale responsibly', body: 'A typed monorepo, local-first mobile architecture, server-side AI abstractions, Cloudflare Workers and D1, and a clean provider boundary keep operating costs and future complexity under control.' },
          ].map((item) => (
            <div key={item.title} className="card-dark p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <item.icon size={20} />
              </span>
              <h2 className="mt-4 font-display text-lg font-bold text-ink">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-secondary">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-surface/40">
        <div className="container-x py-16 md:py-24">
          <div className="grid gap-12 lg:grid-cols-2">
            <div>
              <span className="eyebrow">Where we are today</span>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">Phase 1: a real foundation, not a marketing mockup.</h2>
              <p className="mt-4 text-base leading-relaxed text-secondary">
                Phase 1 delivers a production-minded technical foundation: a complete Expo mobile application skeleton with working local flows, a Hono API on Cloudflare Workers with D1 and Drizzle, an admin dashboard, this marketing website, shared domain packages and an original design system.
              </p>
              <p className="mt-4 text-base leading-relaxed text-secondary">
                The mobile app is the primary product. Onboarding, the home dashboard, halal food logging, hydration, weight tracking, the workout player with rest timers, Ramadan mode, progress charts, the demonstration AI coach, profile, settings and the premium paywall preview are all connected and persist locally.
              </p>
              <Link href="/features" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-accent">
                See what is included <ArrowRight size={15} />
              </Link>
            </div>
            <div className="space-y-3">
              {[
                ['Mobile', 'Expo · React Native · Expo Router · TypeScript strict · Reanimated · NativeWind · Skia · SQLite · SecureStore'],
                ['Backend', 'Cloudflare Workers · Hono · D1 · Drizzle ORM · R2 · KV · Queues-ready architecture · Zod'],
                ['Web', 'Next.js App Router · React · Tailwind CSS · accessible components · Lucide icons'],
                ['AI foundation', 'Server-side provider abstraction · structured Zod schemas · safety guardrails · tool confirmation · usage metering · mock provider'],
                ['Future integrations', 'Clean interfaces prepared for Gemini and alternative providers, RevenueCat, HealthKit, Health Connect, PostHog, Sentry, nutrition databases, prayer calculation, email and push'],
              ].map(([title, body]) => (
                <div key={title} className="rounded-2xl border border-line bg-surface p-4">
                  <p className="font-display text-sm font-bold text-ink">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-secondary">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="card-dark mx-auto max-w-3xl p-6 text-center md:p-10">
          <p className="eyebrow justify-center">A note on honesty</p>
          <h2 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-ink md:text-3xl">No fabricated reviews. No invented download counts. No fake ratings.</h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-secondary">
            Sunnah Fit is pre-launch. You will not find invented testimonials, medical endorsements, App Store star ratings or user numbers on this website. When real users share real experiences, we will publish them with permission and context. Until then, we would rather earn trust through a solid, honest foundation.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/contact" className="btn-primary">
              Get launch updates <ArrowRight size={16} />
            </Link>
            <Link href="/health-disclaimer" className="btn-secondary">
              Read health disclaimer
            </Link>
          </div>
        </div>
      </section>

      <LaunchCta title="Built by SynapX." body="Sunnah Fit is a SynapX product. Follow launch updates for Phase 2 progress and early access invitations." />
    </>
  );
}
