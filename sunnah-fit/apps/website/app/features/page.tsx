import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Check,
  Dumbbell,
  HeartPulse,
  Layers,
  Moon,
  ScanLine,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { DashboardPreview, CoachPreview } from '@/components/phone-preview';
import { FaqList, FeatureCard, LaunchCta, StatusBadge } from '@/components/blocks';

export const metadata: Metadata = {
  title: 'Features',
  description:
    'Explore every Sunnah Fit capability — what works in Phase 1, what is a clearly labelled local demonstration, and what is planned for Phase 2.',
};

const FAQ = [
  {
    question: 'What is fully working in Phase 1?',
    answer:
      'Local food logging and search, hydration and weight tracking, the workout player with timestamp-based rest timers, onboarding persistence, theme and unit preferences, Ramadan mode, the AI coach demonstration, progress charts and the premium paywall preview all work end to end in the mobile app.',
  },
  {
    question: 'What is a local demonstration?',
    answer:
      'The food scanner sample analysis, AI coach replies, prayer schedule, Hijri dates, fasting calendar and nutrition targets are demonstration features. They are clearly labelled and never pretend to be real AI recognition, verified nutrition records or authoritative religious calculations.',
  },
  {
    question: 'What is planned for later phases?',
    answer:
      'Real AI providers behind server-side abstractions, validated store billing, accurate prayer-time calculation with location, Apple HealthKit and Android Health Connect, recipe and grocery workflows, personalised meal planning and richer analytics.',
  },
];

const PHASE_TWO = [
  { icon: ScanLine, title: 'Real AI food recognition', body: 'Server-side multimodal providers with structured ingredient detection, per-item confidence and editable confirmation.' },
  { icon: BrainCircuit, title: 'Personalised meal planning', body: 'Target-aware weekly plans with allergies, cuisine preferences and automatic grocery lists.' },
  { icon: Dumbbell, title: 'Adaptive workouts', body: 'Sessions that adjust to completed work, recovery, schedule and Ramadan energy.' },
  { icon: Sparkles, title: 'Advanced AI coaching', body: 'Longer memory, richer tool calling, safety review and real usage metering.' },
  { icon: Moon, title: 'Accurate prayer engine', body: 'Calculation methods, timezones, local moon-sighting adjustments and privacy-respecting location.' },
  { icon: HeartPulse, title: 'Health platform sync', body: 'Apple HealthKit and Android Health Connect with explicit permissions and minimal collection.' },
  { icon: ShoppingBasket, title: 'Recipe & grocery workflows', body: 'Build recipes from ingredients, save meals and turn plans into shopping lists.' },
  { icon: Layers, title: 'Connected integrations', body: 'RevenueCat billing, PostHog analytics, Sentry, email delivery and push notifications.' },
];

export default function FeaturesPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 opacity-70" style={{ background: 'radial-gradient(55% 60% at 80% 10%, rgba(52,211,153,0.15), transparent 60%)' }} aria-hidden="true" />
        <div className="container-x relative py-16 md:py-24">
          <span className="eyebrow">Product capabilities</span>
          <h1 className="mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink md:text-[56px]">
            A complete fitness and wellness platform, built one honest phase at a time.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-secondary md:text-lg">
            Sunnah Fit brings workouts, halal nutrition, Ramadan support, prayer-aware planning and AI coaching into one calm, premium mobile experience. Here is exactly what is live in Phase 1 and what comes next.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/pricing" className="btn-primary">
              See plans <ArrowRight size={16} />
            </Link>
            <Link href="/contact" className="btn-secondary">
              Get launch updates
            </Link>
          </div>
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="mb-10 max-w-2xl">
          <span className="eyebrow">Phase 1 foundation</span>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px]">What you can explore today</h2>
          <p className="mt-3 text-sm leading-relaxed text-secondary">Every card is labelled: working in Phase 1, a local demonstration, or upcoming.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FeatureCard icon={Utensils} title="Food diary & search" description="Search seeded halal foods, pick servings and quantities, log meals and see calories and macros update everywhere." status="live" />
          <FeatureCard icon={Dumbbell} title="Workout player" description="Exercise library, eight programs, active workout with sets, weight input, rest countdown, pause/resume and local history." status="live" />
          <FeatureCard icon={Moon} title="Ramadan mode" description="Switch on the emerald and gold theme, Suhoor/Iftar structure, fasting countdown, calendar and private Eid summary." status="demo" />
          <FeatureCard icon={ScanLine} title="Food scanner flow" description="Camera permission handling, capture, gallery, framing guides and clearly marked sample analysis with editable foods." status="demo" />
          <FeatureCard icon={Sparkles} title="AI coach personalities" description="Zayd, Rayyan, Amina and Maryam with structured meal, workout, nutrition and weekly report cards generated locally." status="demo" />
          <FeatureCard icon={BarChart3} title="Progress analytics" description="Weight, calorie, protein, hydration, steps and sleep charts with touch tooltips, trend indicators and empty states." status="live" />
          <FeatureCard icon={ShieldCheck} title="Privacy & local persistence" description="SQLite repositories, SecureStore tokens, offline sync queue, data export and account deletion foundations." status="live" />
          <FeatureCard icon={HeartPulse} title="Challenges & achievements" description="Daily, weekly, monthly and Ramadan missions with tasteful badges. No points for worship and no public rankings." status="demo" />
        </div>
      </section>

      <section className="border-y border-line bg-surface/40">
        <div className="container-x grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2">
          <div>
            <span className="eyebrow">Designed for daily use</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">Premium mobile craft, not a web page squeezed into an app.</h2>
            <p className="mt-4 text-base leading-relaxed text-secondary">
              A custom five-destination tab bar with a raised emerald Scan action, Manrope headings and Inter body text, semantic light and dark themes, reduced-motion support, dynamic type and safe-area handling across small and large devices.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-secondary">
              {[
                'Varied card hierarchy instead of identical rectangular blocks',
                'Consistent 4pt spacing, corner radius and elevation scales',
                'Accessible labels, 44pt touch targets and readable contrast',
                'Original vector brand mark, illustrations and coach avatars',
                'Works offline for local features with a pending sync queue',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand" /> {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <DashboardPreview />
            <div className="hidden xl:block">
              <CoachPreview />
            </div>
          </div>
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="eyebrow">Phase 2 and beyond</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px]">Clear interfaces are ready. Integrations are not faked.</h2>
            <p className="mt-3 text-sm leading-relaxed text-secondary">
              Phase 1 establishes the architecture — provider interfaces, typed contracts, database tables and UI destinations — without requiring paid API keys or inventing production results.
            </p>
          </div>
          <StatusBadge status="upcoming" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PHASE_TWO.map((item) => (
            <div key={item.title} className="rounded-[22px] border border-dashed border-line-strong bg-surface/50 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-surface2 text-secondary">
                <item.icon size={18} />
              </span>
              <p className="mt-4 font-display text-[15px] font-bold text-ink">{item.title}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-secondary">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-x pb-16 md:pb-24">
        <div className="mb-8 max-w-2xl">
          <span className="eyebrow">Straight answers</span>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink">Feature questions</h2>
        </div>
        <FaqList items={FAQ} />
      </section>

      <LaunchCta title="Ready to follow the journey?" body="Get launch updates as Phase 2 adds real AI providers, accurate prayer calculation, store billing and deeper personalisation." />
    </>
  );
}
