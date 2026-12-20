import React from 'react';

/**
 * Original product UI previews built from the Sunnah Fit design system.
 * These are HTML/CSS representations of real Phase 1 mobile screens, not
 * fabricated App Store screenshots or fake ratings.
 */

export function PhoneFrame({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative mx-auto w-full max-w-[310px] ${className}`}>
      <div className="rounded-[42px] border border-line-strong bg-[#0b1511] p-2.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.65)]">
        <div className="relative overflow-hidden rounded-[34px] bg-[#080d0b]">
          <div className="flex items-center justify-between px-5 pt-3 text-[10px] font-medium text-[#a1b4a9]">
            <span>9:41</span>
            <span className="h-4 w-20 rounded-full bg-black" />
            <span>●●●</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export function DashboardPreview() {
  return (
    <PhoneFrame>
      <div className="space-y-3.5 px-4 pb-5 pt-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-[#052e22]">TA</div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[12px] font-bold text-[#f5f8f6]">Assalamu Alaikum, Thufail</p>
            <p className="text-[9px] text-[#a1b4a9]">Let’s make today count.</p>
          </div>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1d2923] text-[10px] text-[#a1b4a9]">2</span>
        </div>
        <div className="flex justify-between gap-1 rounded-2xl border border-[#26372e] bg-[#121a16] p-2">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
            <div key={index} className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 ${index === 4 ? 'bg-brand text-[#052e22]' : 'text-[#a1b4a9]'}`}>
              <span className="text-[8px]">{day}</span>
              <span className="text-[11px] font-bold">{13 + index}</span>
              <span className={`h-1 w-1 rounded-full ${index <= 4 ? (index === 4 ? 'bg-[#052e22]' : 'bg-brand') : 'bg-transparent'}`} />
            </div>
          ))}
        </div>
        <div className="rounded-[22px] border border-[#26372e] bg-[#121a16] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold text-[#f5f8f6]">Today’s nutrition</p>
            <span className="rounded-full bg-[#1d2923] px-2 py-0.5 text-[8px] text-[#a1b4a9]">Demo target</span>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-full" style={{ background: 'conic-gradient(#34d399 0 61%, #1d2923 61% 100%)' }}>
              <div className="flex h-[84px] w-[84px] flex-col items-center justify-center rounded-full bg-[#121a16]">
                <span className="text-[8px] text-[#a1b4a9]">Remaining</span>
                <span className="font-display text-[22px] font-extrabold leading-none text-[#f5f8f6]">860</span>
                <span className="text-[7px] text-[#a1b4a9]">of 2,200 kcal</span>
              </div>
            </div>
            <div className="flex-1 space-y-2">
              <div>
                <p className="text-[8px] text-[#82998e]">Consumed</p>
                <p className="text-[12px] font-bold text-[#f5f8f6]">1,340 kcal</p>
              </div>
              <div>
                <p className="text-[8px] text-[#82998e]">Activity (separate)</p>
                <p className="text-[11px] font-semibold text-[#a1b4a9]">320 kcal</p>
              </div>
              <div className="space-y-1.5 pt-1">
                {[
                  ['Protein', '58%', '#538BFF'],
                  ['Carbs', '63%', '#F59E42'],
                  ['Fat', '63%', '#A78BFA'],
                ].map(([label, width, color]) => (
                  <div key={label}>
                    <div className="flex justify-between text-[7px] text-[#a1b4a9]">
                      <span>{label}</span>
                      <span>{width}</span>
                    </div>
                    <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-[#1d2923]">
                      <div className="h-full rounded-full" style={{ width, background: color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-[#26372e] bg-[#121a16] p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[9px] font-semibold text-[#f5f8f6]">Next prayer</p>
              <span className="text-[8px] text-[#d4af67]">Sample</span>
            </div>
            <p className="font-display text-[15px] font-bold text-[#f5f8f6]">Asr · 15:34</p>
            <p className="mt-0.5 text-[8px] text-[#a1b4a9]">in 3:34</p>
          </div>
          <div className="rounded-2xl border border-[#26372e] bg-[#121a16] p-3">
            <p className="mb-2 text-[9px] font-semibold text-[#f5f8f6]">Hydration</p>
            <p className="font-display text-[15px] font-bold text-[#f5f8f6]">1.25 L</p>
            <p className="mt-0.5 text-[8px] text-[#a1b4a9]">of 2.5 L target</p>
          </div>
        </div>
        <div className="rounded-2xl border border-[#26372e] bg-[#121a16] p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[8px] text-[#82998e]">Today’s workout</p>
              <p className="font-display text-[12px] font-bold text-[#f5f8f6]">Full Body Foundation</p>
              <p className="mt-0.5 text-[8px] text-[#a1b4a9]">28 min · 7 exercises · Beginner</p>
            </div>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-[#052e22]">▶</span>
          </div>
        </div>
      </div>
    </PhoneFrame>
  );
}

export function NutritionPreview() {
  const meals = [
    { emoji: '🥣', name: 'Breakfast', detail: 'Oats & dates · Greek yogurt', kcal: 470 },
    { emoji: '🍛', name: 'Lunch', detail: 'Chicken biryani · 1 plate', kcal: 600 },
    { emoji: '🌯', name: 'Snacks', detail: 'Chicken shawarma wrap', kcal: 270 },
    { emoji: '🌙', name: 'Dinner', detail: 'Nothing logged yet', kcal: 0 },
  ];
  return (
    <PhoneFrame>
      <div className="space-y-3 px-4 pb-5 pt-3">
        <div>
          <p className="font-display text-[17px] font-bold text-[#f5f8f6]">Nutrition</p>
          <p className="text-[9px] text-[#a1b4a9]">Fuel your day, simply.</p>
        </div>
        <div className="rounded-2xl border border-[#26372e] bg-[#121a16] p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold text-[#f5f8f6]">Calorie summary</p>
            <span className="text-[8px] text-[#82998e]">Demo target</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative flex h-[76px] w-[76px] items-center justify-center rounded-full" style={{ background: 'conic-gradient(#34d399 0 61%, #1d2923 61% 100%)' }}>
              <div className="flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full bg-[#121a16]">
                <span className="font-display text-[15px] font-extrabold text-[#f5f8f6]">860</span>
                <span className="text-[7px] text-[#a1b4a9]">remaining</span>
              </div>
            </div>
            <div className="flex-1 text-[9px] text-[#a1b4a9]">
              <p className="text-[12px] font-bold text-[#f5f8f6]">1,340 / 2,200 kcal</p>
              <p className="mt-1">P 87 / 150 g</p>
              <p>C 158 / 250 g</p>
              <p>F 42 / 67 g</p>
            </div>
          </div>
        </div>
        <div className="space-y-2">
          {meals.map((meal) => (
            <div key={meal.name} className="flex items-center gap-2.5 rounded-2xl border border-[#26372e] bg-[#121a16] p-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1d2923] text-[14px]">{meal.emoji}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold text-[#f5f8f6]">{meal.name}</p>
                <p className="truncate text-[8px] text-[#a1b4a9]">{meal.detail}</p>
              </div>
              <span className="text-[9px] font-semibold text-[#f5f8f6]">{meal.kcal > 0 ? `${meal.kcal} kcal` : '+'}</span>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-[#26372e] bg-[#121a16] p-3">
          <div className="flex items-center justify-between text-[9px]">
            <span className="font-semibold text-[#f5f8f6]">Water</span>
            <span className="text-[#38bdf8]">1.25 L / 2.5 L</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1d2923]">
            <div className="h-full w-1/2 rounded-full bg-[#38bdf8]" />
          </div>
        </div>
      </div>
    </PhoneFrame>
  );
}

export function RamadanPreview() {
  return (
    <PhoneFrame>
      <div className="space-y-3 px-4 pb-5 pt-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-[17px] font-bold text-[#f7f4ea]">Ramadan</p>
            <p className="text-[9px] text-[#9ab2a7]">A calmer, supported month.</p>
          </div>
          <span className="rounded-full bg-[#153a32] px-2 py-1 text-[8px] font-semibold text-[#d4af67]">Sample dates</span>
        </div>
        <div className="rounded-[22px] border border-[#1f3d35] bg-[#0c231f] p-3.5">
          <p className="text-[8px] font-semibold uppercase tracking-[0.12em] text-[#d4af67]">Ramadan day 12 of 30</p>
          <p className="mt-1 font-display text-[14px] font-bold text-[#f7f4ea]">A calmer, supported month</p>
          <p className="mt-1 text-[9px] leading-relaxed text-[#b9cec4]">Deep emerald and warm gold theme with Suhoor/Iftar structure.</p>
        </div>
        <div className="rounded-[22px] border border-[#1f3d35] bg-[#0c231f] p-3.5">
          <div className="flex items-center gap-3">
            <div className="relative flex h-[68px] w-[68px] items-center justify-center rounded-full" style={{ background: 'conic-gradient(#d4af67 0 54%, #173a32 54% 100%)' }}>
              <div className="flex h-[54px] w-[54px] items-center justify-center rounded-full bg-[#0c231f] text-[16px]">🌙</div>
            </div>
            <div>
              <p className="text-[8px] font-semibold uppercase tracking-[0.1em] text-[#b9cec4]">Iftar in</p>
              <p className="font-display text-[22px] font-extrabold text-[#f7f4ea]">6h 12m</p>
              <p className="text-[8px] text-[#9ab2a7]">Suhoor ends 05:10 · Iftar 18:12</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-[#1f3d35] bg-[#0c231f] p-3">
            <p className="text-[9px] font-semibold text-[#f7f4ea]">Suhoor</p>
            <p className="mt-1 text-[8px] text-[#9ab2a7]">Oats & dates, yogurt, water</p>
            <p className="mt-2 text-[8px] font-semibold text-[#d4af67]">Log Suhoor →</p>
          </div>
          <div className="rounded-2xl border border-[#1f3d35] bg-[#0c231f] p-3">
            <p className="text-[9px] font-semibold text-[#f7f4ea]">Iftar</p>
            <p className="mt-1 text-[8px] text-[#9ab2a7]">Dates, lentil soup, grilled chicken</p>
            <p className="mt-2 text-[8px] font-semibold text-[#d4af67]">Log Iftar →</p>
          </div>
        </div>
        <div className="rounded-2xl border border-[#1f3d35] bg-[#0c231f] p-3">
          <p className="text-[9px] font-semibold text-[#f7f4ea]">Ramadan challenge · 4 of 6 gentle goals</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#173a32]">
            <div className="h-full w-2/3 rounded-full bg-[#d4af67]" />
          </div>
          <p className="mt-1.5 text-[7px] text-[#9ab2a7]">No points for worship · rest days never penalised</p>
        </div>
      </div>
    </PhoneFrame>
  );
}

export function CoachPreview() {
  return (
    <PhoneFrame>
      <div className="space-y-3 px-4 pb-5 pt-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#211d33] text-[14px]">M</div>
          <div className="flex-1">
            <p className="font-display text-[13px] font-bold text-[#f5f8f6]">AI Coach · Maryam</p>
            <p className="text-[8px] text-[#a1b4a9]">Nutrition & meal planning</p>
          </div>
          <span className="rounded-full bg-[#1d2923] px-2 py-0.5 text-[8px] text-[#a1b4a9]">Demo</span>
        </div>
        <div className="flex justify-end">
          <div className="max-w-[82%] rounded-2xl rounded-br-md bg-brand px-3 py-2 text-[10px] font-medium text-[#052e22]">What should I eat for Suhoor?</div>
        </div>
        <div className="flex gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#211d33] text-[11px]">M</div>
          <div className="flex-1 space-y-2">
            <div className="rounded-2xl rounded-tl-md border border-[#26372e] bg-[#121a16] p-3 text-[9px] leading-relaxed text-[#f5f8f6]">
              A balanced Suhoor pairs slow-release carbohydrates, protein and fluids. Here is a simple demonstration idea:
              <div className="mt-2 rounded-xl border border-[#26372e] bg-[#1d2923] p-2.5">
                <p className="text-[9px] font-bold text-[#f5f8f6]">Suhoor idea: oats, dates & yogurt</p>
                <p className="mt-1 text-[8px] text-[#a1b4a9]">Oats & dates · 340 kcal</p>
                <p className="text-[8px] text-[#a1b4a9]">Greek yogurt · 130 kcal</p>
                <p className="mt-1.5 text-[8px] font-semibold text-[#34d399]">Total 470 kcal</p>
                <span className="mt-2 inline-flex rounded-full bg-brand px-2.5 py-1 text-[8px] font-semibold text-[#052e22]">Log as Suhoor</span>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['Create a 20-minute home workout', 'Review my nutrition today', 'How is my weekly progress?'].map((question) => (
            <span key={question} className="rounded-full border border-[#26372e] bg-[#121a16] px-2.5 py-1 text-[8px] text-[#a1b4a9]">
              {question}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-[#26372e] bg-[#121a16] px-3 py-2 text-[9px] text-[#82998e]">
          Ask about meals, workouts or your week…
          <span className="ml-auto flex h-6 w-6 items-center justify-center rounded-full bg-brand text-[9px] text-[#052e22]">↑</span>
        </div>
        <p className="text-center text-[7px] text-[#82998e]">Demonstration response only. Not medical advice.</p>
      </div>
    </PhoneFrame>
  );
}

export function FitnessPreview() {
  return (
    <PhoneFrame>
      <div className="space-y-3 px-4 pb-5 pt-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[8px] uppercase tracking-[0.12em] text-[#34d399]">Active workout</p>
            <p className="font-display text-[15px] font-bold text-[#f5f8f6]">Full Body Foundation</p>
          </div>
          <span className="rounded-full bg-[#1d2923] px-2 py-1 text-[8px] font-semibold text-[#f5f8f6]">07:24</span>
        </div>
        <div>
          <div className="mb-1 flex justify-between text-[8px] text-[#a1b4a9]">
            <span>Exercise 2 of 7</span>
            <span>1 / 3 sets</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#1d2923]">
            <div className="h-full w-[24%] rounded-full bg-[#34d399]" />
          </div>
        </div>
        <div className="relative flex h-[128px] items-center justify-center overflow-hidden rounded-[22px] border border-[#1f3d35] bg-[#0c231f]">
          <div className="absolute h-24 w-24 rounded-full border border-[#1f3d35]" />
          <div className="absolute h-16 w-16 rounded-full border border-[#1f3d35]" />
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-[#08130f]/60 text-[24px]">💪</div>
          <span className="absolute bottom-2 text-[7px] text-[#82998e]">Original motion-guide placeholder</span>
        </div>
        <div>
          <p className="font-display text-[14px] font-bold text-[#f5f8f6]">Incline push-up</p>
          <p className="mt-0.5 text-[8px] text-[#a1b4a9]">3 sets × 8 reps · 45s rest · Previous: 0 kg × 8</p>
        </div>
        <div className="rounded-2xl border border-[#26372e] bg-[#121a16] p-3">
          <div className="mb-2 flex gap-1.5">
            {[1, 2, 3].map((set) => (
              <span key={set} className={`flex h-7 flex-1 items-center justify-center rounded-lg text-[9px] font-semibold ${set === 1 ? 'bg-[#34d399] text-[#052e22]' : 'bg-[#1d2923] text-[#a1b4a9]'}`}>
                {set === 1 ? '✓' : set}
              </span>
            ))}
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#1d2923] px-3 py-2 text-[9px] text-[#f5f8f6]">
            <span>−</span>
            <span className="font-semibold">Weight · 0 kg</span>
            <span>+</span>
          </div>
          <div className="mt-2 flex h-9 items-center justify-center rounded-xl bg-[#34d399] text-[10px] font-bold text-[#052e22]">Complete set 2</div>
        </div>
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#26372e] bg-[#121a16] p-2.5">
          <div className="relative flex h-11 w-11 items-center justify-center rounded-full" style={{ background: 'conic-gradient(#34d399 0 60%, #1d2923 60% 100%)' }}>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#121a16] text-[8px] font-bold text-[#f5f8f6]">27</div>
          </div>
          <div className="flex-1">
            <p className="text-[9px] font-semibold text-[#f5f8f6]">Rest</p>
            <p className="text-[7px] text-[#a1b4a9]">Timestamp-based · accurate after backgrounding</p>
          </div>
          <span className="rounded-full bg-[#1d2923] px-2 py-1 text-[8px] text-[#a1b4a9]">Skip</span>
        </div>
      </div>
    </PhoneFrame>
  );
}

export function ScannerPreview() {
  return (
    <PhoneFrame>
      <div className="px-4 pb-5 pt-3">
        <div className="relative overflow-hidden rounded-[24px] border border-[#26372e] bg-[#0c231f] p-4" style={{ minHeight: 300 }}>
          <div className="flex items-center justify-between text-[9px] text-[#a1b4a9]">
            <span>✕</span>
            <span className="font-semibold text-[#f5f8f6]">Food scanner · sample</span>
            <span>⚡</span>
          </div>
          <div className="relative mx-auto mt-5 flex h-[150px] w-[150px] items-center justify-center">
            <span className="absolute left-0 top-0 h-6 w-6 rounded-tl-xl border-l-[3px] border-t-[3px] border-[#c3f36b]" />
            <span className="absolute right-0 top-0 h-6 w-6 rounded-tr-xl border-r-[3px] border-t-[3px] border-[#c3f36b]" />
            <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#c3f36b]" />
            <span className="absolute bottom-0 right-0 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-[#c3f36b]" />
            <div className="flex h-[94px] w-[94px] items-center justify-center rounded-full bg-[#f5f8f6] text-[38px]">🍛</div>
            <span className="absolute left-2 right-2 top-1/2 h-[2px] bg-[#c3f36b] shadow-[0_0_12px_#c3f36b]" />
          </div>
          <p className="mt-4 text-center text-[8px] text-[#b9cec4]">Centre the whole plate inside the frame and keep the camera steady.</p>
          <div className="mt-4 flex items-center justify-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#29463a] text-[10px]">🖼</span>
            <span className="flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-white"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-[11px]">◎</span></span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#29463a] text-[10px]">✦</span>
          </div>
        </div>
        <div className="mt-3 rounded-2xl border border-[#5a4a2a] bg-[#2b2416] p-3 text-[8px] leading-relaxed text-[#d4af67]">
          <p className="font-bold">Sample analysis — not real AI recognition</p>
          <p className="mt-0.5 text-[#b9cec4]">Chicken biryani 600 kcal · Cucumber raita 90 kcal. No photo was uploaded.</p>
        </div>
      </div>
    </PhoneFrame>
  );
}
