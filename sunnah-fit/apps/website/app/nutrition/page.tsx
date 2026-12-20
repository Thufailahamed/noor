import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, ChefHat, Droplets, ScanLine, ShoppingBasket, Sparkles, Utensils } from 'lucide-react';
import { NutritionPreview, ScannerPreview } from '@/components/phone-preview';
import { LaunchCta, StatusBadge } from '@/components/blocks';

export const metadata: Metadata = {
  title: 'Halal nutrition tracking',
  description:
    'Track halal meals with familiar foods, understand calories and macros, and preview the clearly labelled sample food scanner. Personalised meal plans arrive in Phase 2.',
};

const MEALS = ['Chicken biryani', 'Chicken mandi', 'Grilled chicken', 'Rice & vegetable curry', 'Chicken shawarma', 'Oats & dates', 'Eggs & avocado', 'Greek yogurt', 'Chicken kottu', 'Nasi goreng', 'Lentil shorba', 'Falafel wrap'];

export default function NutritionPage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="container-x grid items-center gap-12 py-16 md:py-24 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="eyebrow">Nutrition · Phase 1 local demonstration</span>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink md:text-[54px]">
              Smarter halal nutrition, without the guesswork.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-secondary md:text-lg">
              Search meals you actually eat, understand portions and watch your calories, macros and hydration update your dashboard and progress screens from the same underlying records.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/pricing" className="btn-primary">
                See plans <ArrowRight size={16} />
              </Link>
              <Link href="/features" className="btn-secondary">
                All features
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <StatusBadge status="live" />
              <StatusBadge status="demo" />
              <StatusBadge status="upcoming" />
            </div>
          </div>
          <NutritionPreview />
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Utensils, title: 'Meal timeline that fits your day', body: 'Breakfast, lunch, dinner and snacks — or Suhoor, Iftar and snacks when Ramadan mode is on. Add, review and remove foods with clear demonstration labels.' },
            { icon: Droplets, title: 'Hydration built in', body: 'Log +250 ml quickly or open a custom sheet with stepper and presets. Water progress updates the dashboard, nutrition and progress screens together.' },
            { icon: Sparkles, title: 'AI meal suggestions preview', body: 'Sample halal meal ideas are shown today. Personalised, target-aware meal planning and grocery lists are planned for Phase 2.' },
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
        <div className="container-x grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <ScannerPreview />
            <div className="hidden xl:block">
              <div className="card-dark flex h-full flex-col justify-between p-6">
                <div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2b2416] text-gold">
                    <ScanLine size={20} />
                  </span>
                  <h2 className="mt-4 font-display text-xl font-bold text-ink">Sample scanner, zero pretending</h2>
                  <p className="mt-2 text-sm leading-relaxed text-secondary">
                    The camera flow is real — permission handling, framing guides, flash, gallery and capture. The recognition result is a clearly labelled sample analysis generated on your device.
                  </p>
                </div>
                <div className="mt-6 space-y-3">
                  {[
                    'Food, barcode, nutrition label and text-description modes',
                    'No photograph is uploaded to any external service in Phase 1',
                    'Edit ingredients, adjust portions, add missing foods and confirm the meal',
                    'Real recognition arrives in Phase 2 through a server-side FoodRecognitionProvider',
                  ].map((item) => (
                    <p key={item} className="flex items-start gap-2 text-xs leading-relaxed text-secondary">
                      <Check size={14} className="mt-0.5 shrink-0 text-brand" /> {item}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div>
            <span className="eyebrow">Food scanner</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">A premium camera flow with honest labels.</h2>
            <p className="mt-4 text-base leading-relaxed text-secondary">
              Scanning food is one of the most requested features — and one of the easiest to fake badly. We built the full experience and labelled the Phase 1 result as a sample analysis, so you can evaluate the flow without misleading claims.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-secondary">
              {[
                'Camera permission is requested only when you open the scanner',
                'Captured photos stay on your device in Phase 1',
                'Confidence indicator, editable ingredients and portion multiplier included',
                'Confirmed sample meals update your local food diary and dashboard',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand" /> {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <span className="eyebrow">A library that feels familiar</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">Meals from the cuisines you grew up with.</h2>
            <p className="mt-4 text-sm leading-relaxed text-secondary">
              The demonstration library includes foods from South Asian, Middle Eastern, Malay, Indonesian, Turkish, North African, East African, Mediterranean and Western cuisines. Every value is an estimate unless explicitly marked verified.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {MEALS.map((meal) => (
                <span key={meal} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-secondary">
                  {meal}
                </span>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: ChefHat, title: 'Recipes', body: 'Create recipes from ingredients and calculate per-serving nutrition.', status: 'Planned for Phase 2' },
              { icon: ShoppingBasket, title: 'Grocery planning', body: 'Turn your weekly meal plan into a grouped shopping list.', status: 'Premium · Phase 2' },
              { icon: Utensils, title: 'Verified records', body: 'Reviewed food records with sources will sit beside clearly labelled estimates.', status: 'Editorial workflow planned' },
              { icon: Sparkles, title: 'Personalised targets', body: 'Phase 1 shows demonstration targets only. No aggressive deficit calculations.', status: 'Phase 2 with review' },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-dashed border-line-strong p-4">
                <item.icon size={18} className="text-gold" />
                <p className="mt-3 font-display text-sm font-bold text-ink">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-secondary">{item.body}</p>
                <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-muted">{item.status}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-10 rounded-2xl border border-line bg-surface px-5 py-4 text-xs leading-relaxed text-muted">
          Nutrition values shown in Sunnah Fit Phase 1 are demonstration estimates. Always check packaging and allergen information directly. For personal dietary or medical decisions, consult a qualified professional.
        </p>
      </section>

      <LaunchCta title="Eat well, with clarity." body="Get launch updates as personalised halal meal plans, recipes and grocery planning arrive in Phase 2." />
    </>
  );
}
