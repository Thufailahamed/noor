import Link from 'next/link';
import {
  Apple,
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Check,
  Clock3,
  Droplets,
  Dumbbell,
  HeartPulse,
  Moon,
  ScanLine,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { DashboardPreview, NutritionPreview, RamadanPreview, CoachPreview, ScannerPreview } from '@/components/phone-preview';
import { FaqList, FeatureCard, LaunchCta, PricingCards, StatusBadge } from '@/components/blocks';

const HOME_FAQ = [
  {
    question: 'Is Sunnah Fit available to download today?',
    answer:
      'Not yet. Phase 1 is the technical foundation and preview. The mobile app runs locally in development, and store availability will be announced through launch updates.',
  },
  {
    question: 'Does the AI food scanner really recognise my meals?',
    answer:
      'No — and we won’t pretend it does. The Phase 1 scanner is a clearly labelled sample analysis that runs on your device. Real AI food recognition is planned for Phase 2 behind a server-side provider interface, with editable results and confirmation before logging.',
  },
  {
    question: 'Are the nutrition values and prayer times accurate?',
    answer:
      'Phase 1 uses clearly labelled demonstration nutrition estimates and sample prayer, Hijri and fasting times. Confirm religious dates and times with your local mosque or trusted authority, and verify nutrition information with packaging or a qualified professional.',
  },
  {
    question: 'How does Sunnah Fit respect Islamic values?',
    answer:
      'The product is designed around halal nutrition, prayer-aware scheduling and Ramadan support. It does not issue religious rulings, award points for worship or create public rankings of religious activity. Non-fasting days are never penalised.',
  },
  {
    question: 'What happens to my health data?',
    answer:
      'Phase 1 stores your diary, hydration, weight, workouts, preferences and demonstration coach conversation locally on your device. Health data, body measurements, religious preferences, location and photos are treated as sensitive, and logs exclude health values and tokens.',
  },
  {
    question: 'How much will Premium cost?',
    answer:
      'Demonstration pricing is USD 7.99 monthly, USD 39.99 annually and USD 9.99 for a one-time Ramadan Pass. Final prices will come from validated App Store and Google Play products and will be localised at checkout. No purchases are processed in Phase 1.',
  },
];

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              'radial-gradient(60% 55% at 78% 22%, rgba(52,211,153,0.16), transparent 62%), radial-gradient(45% 40% at 12% 82%, rgba(195,243,107,0.08), transparent 65%)',
          }}
          aria-hidden="true"
        />
        <div className="container-x relative grid items-center gap-14 py-16 md:py-24 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="eyebrow">
              <Sparkles size={13} /> Sunnah Fit by SynapX · Phase 1 preview
            </span>
            <h1 className="mt-5 font-display text-[44px] font-extrabold leading-[1.04] tracking-[-0.03em] text-ink sm:text-[56px] lg:text-[64px]">
              Your fitness.
              <br />
              <span className="text-gold">Your faith.</span>
              <br />
              <span className="text-accent">Your journey.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-secondary md:text-lg">
              Personalized workouts, halal nutrition and smarter fasting, designed around your lifestyle — calm, athletic, intelligent and respectful of Islamic values.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/features" className="btn-primary">
                Explore features <ArrowRight size={16} />
              </Link>
              <Link href="/pricing" className="btn-secondary">
                See pricing
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-[13px] text-secondary">
              {['Local-first offline diary', 'Private by default', 'No paid API keys needed for Phase 1'].map((item) => (
                <li key={item} className="inline-flex items-center gap-2">
                  <Check size={14} className="text-brand" /> {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <DashboardPreview />
            <div className="absolute -left-2 top-24 hidden rounded-2xl border border-line-strong bg-surface/95 px-3.5 py-2.5 shadow-xl backdrop-blur sm:block lg:-left-6">
              <p className="text-[10px] uppercase tracking-[0.1em] text-muted">Nutrition · demo target</p>
              <p className="mt-0.5 font-display text-sm font-bold text-ink">1,340 / 2,200 kcal</p>
            </div>
            <div className="absolute -right-2 bottom-16 hidden rounded-2xl border border-line-strong bg-surface/95 px-3.5 py-2.5 shadow-xl backdrop-blur sm:block lg:-right-4">
              <p className="text-[10px] uppercase tracking-[0.1em] text-gold">Sample prayer schedule</p>
              <p className="mt-0.5 font-display text-sm font-bold text-ink">Asr · 15:34</p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-line bg-surface/40">
        <div className="container-x grid gap-6 py-8 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: ShieldCheck, title: 'Private by default', body: 'Sensitive health and religious data stays local in Phase 1.' },
            { icon: HeartPulse, title: 'Respectful & inclusive', body: 'No judgement, no public rankings, no extreme diet culture.' },
            { icon: Moon, title: 'Ramadan-aware', body: 'Suhoor, iftar and gentle movement built into the experience.' },
            { icon: BarChart3, title: 'Honest by design', body: 'Every demonstration output is clearly labelled. No fake reviews.' },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface2 text-brand">
                <item.icon size={17} />
              </span>
              <div>
                <p className="font-display text-sm font-bold text-ink">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-secondary">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="max-w-2xl">
          <span className="eyebrow">One platform, built around real life</span>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[40px] md:leading-[1.12]">
            Everything you need to move well, eat well and live with purpose.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-secondary">
            We label every capability honestly: what works today in Phase 1, what is a local demonstration, and what is coming in later phases.
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FeatureCard icon={Utensils} title="Halal nutrition tracking" description="Search familiar halal meals, log servings and see calories and macros update your dashboard instantly." status="live" />
          <FeatureCard icon={Dumbbell} title="Personalized workouts" description="Follow demonstration programs, filter by equipment and time, and run sessions with accurate rest timers." status="live" />
          <FeatureCard icon={Moon} title="Ramadan & fasting support" description="Suhoor and iftar logging, a sample fasting calendar, gentle workouts and a private Eid summary." status="demo" />
          <FeatureCard icon={ScanLine} title="AI food scanning" description="A polished camera flow with sample analysis, editable ingredients and portion controls. Real recognition is upcoming." status="upcoming" />
          <FeatureCard icon={Sparkles} title="AI personal coach" description="Four distinct coaching personalities with structured meal, workout and weekly review cards in demonstration mode." status="demo" />
          <FeatureCard icon={BrainCircuit} title="Smart meal planning" description="Personalised meal plans, recipes and automatic grocery lists shaped around goals and budget." status="upcoming" />
          <FeatureCard icon={BarChart3} title="Health & progress analytics" description="Interactive weight, nutrition, hydration, steps and sleep charts with accessible summaries." status="live" />
          <FeatureCard icon={ShoppingBasket} title="Grocery planning" description="Turn your weekly meal plan into an organised shopping list inside the app." status="upcoming" />
        </div>
      </section>

      <section className="border-y border-line bg-surface/50">
        <div className="container-x grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2">
          <div>
            <span className="eyebrow">Nutrition · local demonstration</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">
              Halal meals you recognise, macros you can actually understand.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-secondary">
              Log chicken biryani, oats and dates, shawarma, kottu, nasi goreng and more. Your dashboard totals are always calculated from the underlying diary records — never hardcoded separately.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-secondary">
              {[
                'Meal timeline for breakfast, lunch, dinner and snacks',
                'Activity calories shown separately — never silently added to your food target',
                'Water tracking with quick +250 ml and custom amounts',
                'Clearly marked demonstration estimates, with verified records reserved for later review',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand" /> {item}
                </li>
              ))}
            </ul>
            <Link href="/nutrition" className="mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-accent">
              Explore nutrition <ArrowRight size={15} />
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <NutritionPreview />
            <div className="hidden xl:block">
              <ScannerPreview />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#06120e]">
        <div className="container-x grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <RamadanPreview />
          </div>
          <div className="order-1 lg:order-2">
            <span className="eyebrow text-gold">Ramadan & fasting · sample information</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-cream md:text-[38px] md:leading-[1.14]">
              A calmer, supported month — in deep emerald and warm gold.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#b9cec4]">
              Enable Ramadan mode to adapt the dashboard and nutrition screens with Suhoor and Iftar structure, a fasting progress ring and gentle movement suggestions.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-[#b9cec4]">
              {[
                'Fasting countdown and progress ring that stay accurate after backgrounding',
                'Separate Suhoor and Iftar logging with evening hydration support',
                'Ramadan Active Lifestyle program: low-impact mobility and light strength',
                'Non-fasting days are never penalised, and your choices stay private',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check size={16} className="mt-0.5 shrink-0 text-gold" /> {item}
                </li>
              ))}
            </ul>
            <p className="mt-5 rounded-2xl border border-[#1f3d35] bg-[#0c231f] px-4 py-3 text-xs leading-relaxed text-[#9ab2a7]">
              Sample prayer, Hijri and fasting times are for demonstration only. Confirm dates and times locally. Sunnah Fit does not issue religious rulings or award points for worship.
            </p>
            <Link href="/ramadan" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-gold hover:text-cream">
              Explore Ramadan experience <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <span className="eyebrow">AI coach · demonstration</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">
              A coach that speaks your language — honest about what it is.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-secondary">
              Choose Zayd for strength, Rayyan for everyday fitness, Amina for supportive wellness or Maryam for nutrition and meal planning. Phase 1 replies are generated locally on your device as clearly marked demonstrations.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                ['Structured cards', 'Meal ideas, workouts, nutrition reviews, weekly reports, schedules, shopping lists and confirmation requests.'],
                ['Safety first', 'Guardrails block medical diagnosis, extreme restriction and religious-ruling requests before any future provider call.'],
                ['Confirmation before action', 'Adding a meal or applying a schedule always asks first.'],
                ['No keys on device', 'Future AI providers are called only from the server. Mobile never holds provider keys.'],
              ].map(([title, body]) => (
                <div key={title} className="rounded-2xl border border-line bg-surface p-4">
                  <p className="font-display text-sm font-bold text-ink">{title}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-secondary">{body}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <StatusBadge status="demo" />
              <StatusBadge status="upcoming" />
            </div>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <CoachPreview />
            <div className="hidden xl:block">
              <div className="card-dark flex h-full flex-col justify-between p-6">
                <div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2b2416] text-gold">
                    <ScanLine size={20} />
                  </span>
                  <h3 className="mt-4 font-display text-xl font-bold text-ink">Food scanner preview</h3>
                  <p className="mt-2 text-sm leading-relaxed text-secondary">
                    A full-screen camera experience with framing guides, flash control, gallery upload and four modes: food, barcode, nutrition label and text description.
                  </p>
                </div>
                <div className="mt-6 space-y-3">
                  {[
                    'Capture or choose a photo locally — nothing is uploaded',
                    'Sample analysis is clearly marked, never presented as real recognition',
                    'Edit ingredients, adjust portions, add missing foods and confirm the meal',
                    'FoodRecognitionProvider interface ready for a future server-side provider',
                  ].map((item) => (
                    <p key={item} className="flex items-start gap-2 text-xs leading-relaxed text-secondary">
                      <Check size={14} className="mt-0.5 shrink-0 text-brand" /> {item}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface/40">
        <div className="container-x py-16 md:py-24">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="eyebrow">Simple, honest pricing</span>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px]">Start free. Go further when you’re ready.</h2>
              <p className="mt-3 text-sm leading-relaxed text-secondary">
                Introductory demonstration prices are shown below. Production prices will come from validated store products. No payment is processed on this website or in the Phase 1 app.
              </p>
            </div>
            <Link href="/pricing" className="btn-secondary">
              Compare plans <ArrowRight size={15} />
            </Link>
          </div>
          <PricingCards compact />
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <span className="eyebrow">Questions, answered honestly</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">What Sunnah Fit is — and what it isn’t yet.</h2>
            <p className="mt-4 text-sm leading-relaxed text-secondary">
              We believe trust is built by labelling demonstrations clearly, avoiding exaggerated claims and shipping a solid foundation before advanced features.
            </p>
            <Link href="/contact" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-accent">
              Ask us anything <ArrowRight size={15} />
            </Link>
          </div>
          <FaqList items={HOME_FAQ} />
        </div>
      </section>

      <LaunchCta />
    </>
  );
}
