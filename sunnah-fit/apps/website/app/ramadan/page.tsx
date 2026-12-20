import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Check, Droplets, HeartPulse, Moon, ShieldCheck, Sparkles, Sunrise, Sunset, Trophy } from 'lucide-react';
import { RamadanPreview } from '@/components/phone-preview';
import { LaunchCta, StatusBadge } from '@/components/blocks';

export const metadata: Metadata = {
  title: 'Ramadan & fasting support',
  description:
    'A calmer, supported Ramadan experience with Suhoor and Iftar logging, a fasting countdown, gentle workouts and a private Eid summary. Sample dates and times are clearly labelled.',
};

export default function RamadanPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-[#1f3d35] bg-[#06120e]">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(55% 55% at 82% 20%, rgba(212,175,103,0.16), transparent 60%), radial-gradient(40% 45% at 8% 85%, rgba(18,184,134,0.12), transparent 60%)' }} aria-hidden="true" />
        <div className="container-x relative grid items-center gap-12 py-16 md:py-24 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="eyebrow text-gold">
              <Moon size={13} /> Ramadan & fasting · sample information
            </span>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-cream md:text-[54px]">
              A calmer, supported month.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#b9cec4] md:text-lg">
              Ramadan mode wraps the dashboard and nutrition screens in deep emerald and warm gold, with Suhoor and Iftar logging, a fasting progress ring, evening hydration, gentle movement and a private Eid summary.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/pricing" className="btn-primary">
                See Ramadan Pass <ArrowRight size={16} />
              </Link>
              <Link href="/features" className="btn-secondary border-[#2b4b40] bg-transparent text-cream hover:bg-[#10231c]">
                All features
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <StatusBadge status="demo" />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#102d27] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-gold">
                No penalties for rest days
              </span>
            </div>
          </div>
          <RamadanPreview />
        </div>
      </section>

      <section className="border-b border-line">
        <div className="container-x grid gap-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Sunrise, title: 'Suhoor logging', body: 'Log pre-dawn meals with familiar foods and see hydration and nutrition update together.' },
            { icon: Sunset, title: 'Iftar logging', body: 'Break your fast with dates, soup and balanced meals — no judgement and no pressure.' },
            { icon: CalendarDays, title: 'Fasting calendar', body: 'A sample 30-day view showing fasted, planned, upcoming and rest days neutrally.' },
            { icon: Droplets, title: 'Evening hydration', body: 'Spread fluids between iftar and suhoor with quick-add and custom amounts.' },
          ].map((item) => (
            <div key={item.title} className="rounded-[22px] border border-line bg-surface p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2b2416] text-gold">
                <item.icon size={18} />
              </span>
              <h2 className="mt-4 font-display text-base font-bold text-ink">{item.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-secondary">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="grid gap-12 lg:grid-cols-2">
          <div>
            <span className="eyebrow text-gold">Gentle movement</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">Ramadan Active Lifestyle</h2>
            <p className="mt-4 text-base leading-relaxed text-secondary">
              Short mobility and light strength sessions with generous rest. Move gently, hydrate well between iftar and suhoor, and rest on days you feel tired. These are general demonstration sessions, not medical advice.
            </p>
            <div className="mt-6 space-y-3">
              {[
                ['Ramadan Gentle Mobility', '15 min · 5 low-impact movements · mat only'],
                ['Ramadan Light Strength', '20 min · optional light dumbbells · generous rest'],
              ].map(([title, body]) => (
                <div key={title} className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2b2416] text-gold">
                    <HeartPulse size={17} />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-ink">{title}</p>
                    <p className="mt-0.5 text-xs text-secondary">{body}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs leading-relaxed text-muted">
              If you have a health condition or take medication, speak with a qualified healthcare professional about fasting and exercise.
            </p>
          </div>
          <div>
            <span className="eyebrow text-gold">Private by design</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">Your worship is not a leaderboard.</h2>
            <p className="mt-4 text-base leading-relaxed text-secondary">
              Sunnah Fit does not award points for religious worship, does not create public rankings of religious activity and does not issue religious rulings. Rest days, travel, illness and personal choices are shown without negative messaging.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                ['No worship points', 'Challenges only encourage gentle movement, hydration and meal logging.'],
                ['No public rankings', 'Fasting check-ins and Ramadan progress remain private to you.'],
                ['Private Eid summary', 'A personal reflection on consistency, hydration and movement — never shared automatically.'],
                ['Respect for religious authority', 'For questions about worship or exemptions, consult a qualified local scholar.'],
              ].map(([title, body]) => (
                <div key={title} className="rounded-2xl border border-line bg-surface p-4">
                  <ShieldCheck size={17} className="text-brand" />
                  <p className="mt-2.5 font-display text-sm font-bold text-ink">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-secondary">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface/40">
        <div className="container-x py-16 md:py-24">
          <div className="mb-8 max-w-2xl">
            <span className="eyebrow text-gold">Sample information notice</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px]">Clear about what is sample data.</h2>
            <p className="mt-3 text-sm leading-relaxed text-secondary">
              Phase 1 prayer times, Hijri dates, fasting times and calendars are sample values. Accurate calculation methods, timezones and local moon-sighting adjustments are prepared for a future prayer engine.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: Moon, title: 'Fasting categories prepared', body: 'Ramadan, Mondays & Thursdays, white days, Shawwal, Arafah, Ashura, makeup fasts and custom days are represented in the architecture and preferences.' },
              { icon: Trophy, title: 'Gentle Ramadan challenge', body: 'Movement, hydration, Suhoor and meal logging goals only. Rest days never break your progress or your worth.' },
              { icon: Sparkles, title: 'Eid summary', body: 'A private month-end summary of check-ins, hydration, movement and rest — with no public sharing or comparison.' },
            ].map((item) => (
              <div key={item.title} className="card-dark p-5">
                <item.icon size={19} className="text-gold" />
                <h3 className="mt-3 font-display text-base font-bold text-ink">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-secondary">{item.body}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 rounded-2xl border border-line bg-surface px-5 py-4 text-xs leading-relaxed text-muted">
            Sample Hijri dates and fasting times are for demonstration only. Local moon sighting and religious authority guidance take precedence. Confirm prayer times with your local mosque or a trusted calculation authority.
          </p>
        </div>
      </section>

      <LaunchCta title="A more supported Ramadan." body="Get launch updates as accurate prayer calculation, Ramadan meal planning and advanced programs arrive." />
    </>
  );
}
