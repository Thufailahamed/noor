import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, Clock3, Dumbbell, HeartPulse, Layers, ShieldCheck, Timer } from 'lucide-react';
import { WORKOUT_PROGRAM_CATALOG } from '@sunnahfit/shared';
import { FitnessPreview } from '@/components/phone-preview';
import { LaunchCta, StatusBadge } from '@/components/blocks';

export const metadata: Metadata = {
  title: 'Personalized fitness',
  description:
    'Explore Sunnah Fit demonstration workout programs, the active workout player with timestamp-based rest timers, and the exercise library. Adaptive coaching arrives in Phase 2.',
};

export default function FitnessPage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="container-x grid items-center gap-12 py-16 md:py-24 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="eyebrow">Fitness · Phase 1 foundation</span>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink md:text-[54px]">
              Train with purpose, wherever you are.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-secondary md:text-lg">
              Eight demonstration programs, a searchable exercise library and a functional workout player with sets, weight input, rest countdowns and local history. No inaccurate exercise demonstrations — just honest placeholders and accurate timers.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/pricing" className="btn-primary">
                See plans <ArrowRight size={16} />
              </Link>
              <Link href="/ramadan" className="btn-secondary">
                Ramadan workouts
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <StatusBadge status="live" />
              <StatusBadge status="upcoming" />
            </div>
          </div>
          <FitnessPreview />
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="mb-10 max-w-2xl">
          <span className="eyebrow">The active workout player</span>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px]">Built for real sessions, not just browsing.</h2>
          <p className="mt-3 text-sm leading-relaxed text-secondary">
            Start a workout, complete sets, adjust reps and weight, pause when life happens and return later. Timers use absolute timestamps, so they remain accurate after the app returns from the background.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Timer, title: 'Timestamp rest timer', body: 'Rest countdowns calculate from an absolute end time — no drift when the phone sleeps or you switch apps.' },
            { icon: Dumbbell, title: 'Sets, reps & weight', body: 'Complete each set, adjust reps with a stepper and enter weight. Previous performance is shown when available.' },
            { icon: HeartPulse, title: 'Pause, skip & replace', body: 'Pause the session, skip an exercise or replace it with an alternative from the same muscle group.' },
            { icon: ShieldCheck, title: 'Saved locally', body: 'Active sessions persist on device. Completed workouts update history, volume and personal records.' },
          ].map((item) => (
            <div key={item.title} className="card-dark p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <item.icon size={18} />
              </span>
              <h3 className="mt-4 font-display text-base font-bold text-ink">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-secondary">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-surface/40">
        <div className="container-x py-16 md:py-24">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="eyebrow">Eight demonstration programs</span>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px]">A starting point for every schedule.</h2>
              <p className="mt-3 text-sm leading-relaxed text-secondary">Filter by duration, equipment, level and location. Program content is demonstration guidance, not personalised medical or fitness advice.</p>
            </div>
            <StatusBadge status="demo" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKOUT_PROGRAM_CATALOG.map((program) => (
              <div key={program.id} className="card-dark flex flex-col p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${program.isRamadan ? 'bg-[#2b2416] text-gold' : 'bg-brand-soft text-brand'}`}>
                    {program.isRamadan ? 'Ramadan' : program.level}
                  </span>
                  <span className="text-[10px] text-muted">
                    {program.durationWeeks} weeks · {program.sessionsPerWeek}/week
                  </span>
                </div>
                <h3 className="font-display text-[16px] font-bold text-ink">{program.title}</h3>
                <p className="mt-1.5 flex-1 text-xs leading-relaxed text-secondary">{program.description}</p>
                <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-muted">
                  <Layers size={13} /> {program.workoutIds.length} seeded session{program.workoutIds.length === 1 ? '' : 's'} · {program.location}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-x py-16 md:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <span className="eyebrow">Honest about media</span>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink md:text-[38px] md:leading-[1.14]">Original placeholders instead of inaccurate exercise demos.</h2>
            <p className="mt-4 text-base leading-relaxed text-secondary">
              Licensed exercise photography and video are not included in Phase 1. Rather than showing a wrong movement or a generic stock photo, the workout player uses original motion-guide placeholders with clear instructions and coaching tips from the exercise library.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-secondary">
              {[
                '24 seeded exercises with primary and secondary muscle groups',
                'Step-by-step instructions and coaching tips for every movement',
                'Original vector placeholders — never misleading demonstrations',
                'Move within a comfortable range and stop if you feel pain or dizziness',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand" /> {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="card-dark p-6 md:p-8">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="eyebrow">Coming in Phase 2</p>
                <h3 className="mt-2 font-display text-xl font-bold text-ink">Adaptive training</h3>
              </div>
              <Clock3 size={22} className="text-gold" />
            </div>
            <div className="space-y-3">
              {[
                ['Automatic progression', 'Sessions adjust volume and difficulty from your completed sets and recovery.'],
                ['Schedule-aware planning', 'Workouts move around prayer windows, Ramadan energy and busy weeks.'],
                ['Custom workout builder', 'Phase 1 already lets you assemble and save a custom session. Phase 2 adds richer prescriptions and progression.'],
                ['Wearable-aware recovery', 'Apple HealthKit and Android Health Connect integration with explicit consent.'],
              ].map(([title, body]) => (
                <div key={title} className="rounded-2xl border border-dashed border-line-strong p-4">
                  <p className="text-sm font-semibold text-ink">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-secondary">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <LaunchCta title="Strong habits, built gently." body="Get launch updates as adaptive workouts, real coaching and health platform integrations arrive." />
    </>
  );
}
