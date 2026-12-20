/** Relationship Skills Lab + visual exercises + Marriage Life Simulator +
 *  Financial Harmony Lab + Family Decision Lab engines (Phase 10.1, §18–23).
 *  All fictional, deterministic, and free of relationship scores. */

export type SkillExerciseKind =
  | 'reframe_sentence' | 'listen_identify' | 'choose_question' | 'arrange_conversation'
  | 'recognize_assumptions' | 'find_boundary' | 'appreciation_builder' | 'solution_builder';

export interface SkillExerciseOption { id: string; text: string; kind: 'harmful' | 'constructive' | 'subjective' | 'fact' | 'assumption'; explanation: string }

export interface SkillDefinition {
  key: string; title: string; category: string;
  explanation: string; illustrationKey: string;
  exerciseKind: SkillExerciseKind;
  prompt: string;
  /** Scenario/dialogue text the exercise refers to. */
  stimulus?: string[];
  options?: SkillExerciseOption[];
  /** arrange_conversation: steps in correct order. */
  steps?: string[];
  /** appreciation_builder guided fields. */
  fields?: { key: string; label: string; placeholder: string }[];
  example: string; activity: string; sourceIds: string[]; status: 'published' | 'draft';
}

export type SkillAnswer =
  | { kind: 'single'; optionId: string }
  | { kind: 'ordering'; order: string[] }
  | { kind: 'multi'; optionIds: string[] }
  | { kind: 'builder'; fields: Record<string, string> };

export interface SkillResult { correct: boolean | null; explanation: string; skillPractised: string; notice: string }

const SKILL_NOTICE = 'Practising a skill is education, not evidence that any relationship is healthy or safe.';

export function evaluateSkillExercise(skill: SkillDefinition, answer: SkillAnswer): SkillResult {
  const opts = skill.options ?? [];
  switch (skill.exerciseKind) {
    case 'reframe_sentence':
    case 'listen_identify':
    case 'choose_question':
    case 'find_boundary': {
      if (answer.kind !== 'single') return { correct: null, explanation: 'Choose one response to see the explanation.', skillPractised: skill.title, notice: SKILL_NOTICE };
      const picked = opts.find((o) => o.id === answer.optionId);
      if (!picked) return { correct: null, explanation: 'Unknown option.', skillPractised: skill.title, notice: SKILL_NOTICE };
      const correct = picked.kind === 'constructive' || picked.kind === 'fact';
      return { correct, explanation: picked.explanation, skillPractised: skill.title, notice: SKILL_NOTICE };
    }
    case 'arrange_conversation': {
      if (answer.kind !== 'ordering') return { correct: null, explanation: 'Arrange the steps in order.', skillPractised: skill.title, notice: SKILL_NOTICE };
      const ok = JSON.stringify(answer.order) === JSON.stringify(skill.steps ?? []);
      return { correct: ok, explanation: ok ? 'That sequence — settle, listen, express, decide — is the constructive order taught in this lab.' : 'Try again: listen to understand comes before solutions; a booked time beats a rushed ambush.', skillPractised: skill.title, notice: SKILL_NOTICE };
    }
    case 'recognize_assumptions': {
      if (answer.kind !== 'multi') return { correct: null, explanation: 'Select every statement that is an assumption.', skillPractised: skill.title, notice: SKILL_NOTICE };
      const truths = new Set(opts.filter((o) => o.kind === 'assumption').map((o) => o.id));
      const picked = new Set(answer.optionIds);
      const ok = truths.size === picked.size && [...truths].every((t) => picked.has(t));
      const expl = opts.filter((o) => picked.has(o.id) || truths.has(o.id)).map((o) => `${o.kind === 'assumption' ? 'Assumption' : 'Fact'}: ${o.explanation}`).join(' ');
      return { correct: ok, explanation: expl, skillPractised: skill.title, notice: SKILL_NOTICE };
    }
    case 'appreciation_builder': {
      if (answer.kind !== 'builder') return { correct: null, explanation: 'Fill the guided prompts to build your appreciation message.', skillPractised: skill.title, notice: SKILL_NOTICE };
      const filled = Object.values(answer.fields).filter((v) => v?.trim().length > 1).length;
      const total = (skill.fields ?? []).length || 1;
      return { correct: filled >= total, explanation: filled >= total ? 'Specific appreciation names the act, its effect, and why it mattered — that specificity is what lands.' : `Specificity matters: ${filled}/${total} prompts filled. Name the action and its effect.`, skillPractised: skill.title, notice: SKILL_NOTICE };
    }
    case 'solution_builder': {
      if (answer.kind !== 'single') return { correct: null, explanation: 'Choose the most collaborative option.', skillPractised: skill.title, notice: SKILL_NOTICE };
      const picked = opts.find((o) => o.id === answer.optionId);
      return { correct: picked?.kind === 'constructive', explanation: picked?.explanation ?? '', skillPractised: skill.title, notice: SKILL_NOTICE };
    }
  }
}

const S = (key: string, title: string, explanation: string, exerciseKind: SkillExerciseKind, prompt: string, extra: Partial<SkillDefinition>, example: string, activity: string): SkillDefinition =>
  ({ key, title, category: 'communication', explanation, illustrationKey: `academy/skill/${key}`, exerciseKind, prompt, example, activity, sourceIds: ['src-original-editorial'], status: 'published', ...extra });

export const SKILLS: SkillDefinition[] = [
  S('active-listening', 'Active listening', 'Listening to understand means reflecting the speaker’s feeling and words back before responding, with phones down and no immediate fixing.', 'listen_identify',
    'Sara says the line below. Which response shows she was actually heard?', {
      stimulus: ['Sara: “I have been carrying the whole admin of this house in my head all week, and I am so tired of being the only one who notices.”'],
      options: [
        { id: 'fix', text: '“Just make a list and stop stressing.”', kind: 'subjective', explanation: 'Practical, but it skips the feeling: she wants to be heard first, not managed.' },
        { id: 'reflect', text: '“You sound worn out from carrying it all alone in your head. Tell me what has been heaviest.”', kind: 'constructive', explanation: 'This reflects feeling + fact and invites more. Listening first, solutions second.' },
        { id: 'defend', text: '“I help plenty, actually.”', kind: 'harmful', explanation: 'Defence closes the conversation. Her statement was about carrying the mental load.' },
      ],
    }, 'Bilal repeats back “the mornings feel chaotic” before offering any system.', 'Reflect one feeling back in your next conversation before answering.'),
  S('open-questions', 'Asking open-ended questions', 'Open questions (“What was hardest today?”) invite real stories; closed ones (“Fine?”) invite one-word reports.', 'choose_question',
    'Choose the open-ended question for a spouse who seems quiet.', {
      options: [
        { id: 'closed', text: '“Are you okay?”', kind: 'subjective', explanation: 'Closed questions usually get “fine” — especially from someone tired.' },
        { id: 'open', text: '“What part of today stayed with you?”', kind: 'constructive', explanation: 'Open, experience-focused, and easy to answer at any depth.' },
        { id: 'probe', text: '“Why are you being so quiet?”', kind: 'harmful', explanation: '“Why are you…” interrogates and labels. Curiosity invites; accusation closes.' },
      ],
    }, '“What made you smile today?” at dinner.', 'Ask one open question tonight and follow the answer once.'),
  S('expressing-needs', 'Expressing needs clearly', 'State the need specifically and kindly — “I need thirty quiet minutes” beats blame or mind-reading tests.', 'reframe_sentence',
    'Reframe: which version expresses a need without blame?', {
      stimulus: ['Complaint: “You never help around here.”'],
      options: [
        { id: 'blame', text: '“You are lazy. Always have been.”', kind: 'harmful', explanation: 'Character labels trigger defence and teach nothing actionable.' },
        { id: 'need', text: '“I need us to split the evening tidy-up — could you own the kitchen after dinner?”', kind: 'constructive', explanation: 'Specific need + specific request. Easy to say yes to.' },
        { id: 'hint', text: '“Wow, some people notice the messy kitchen…”', kind: 'subjective', explanation: 'Hints test mind-reading. Clear requests are fairer.' },
      ],
    }, '“I need…” replaces “you always…”', 'Rewrite one complaint as an I-need request this week.'),
  S('recognizing-assumptions', 'Recognizing assumptions', 'Assumptions feel like facts until checked. Observed behaviour can be verified; motives usually cannot — ask.', 'recognize_assumptions',
    'Select the statements that are assumptions (not verified facts).', {
      stimulus: ['Omar texts “fine.” Hana rereads it three times.'],
      options: [
        { id: 'f1', text: '“The text says: fine.”', kind: 'fact', explanation: 'Fact: those are the words in the message.' },
        { id: 'a1', text: '“He is angry with me.”', kind: 'assumption', explanation: 'Assumption: tone and motive are being inferred from four letters.' },
        { id: 'f2', text: '“He sent it at 2:14 pm during his workday.”', kind: 'fact', explanation: 'Fact: timestamp and context are observable.' },
        { id: 'a2', text: '“He is ignoring me on purpose.”', kind: 'assumption', explanation: 'Assumption: intent is guessed. A two-second check (“All good?”) beats a3-hour spiral.' },
      ],
    }, 'Short text ≠ cold heart — usually it means busy.', 'Check one assumption with a kind question today.'),
  S('giving-appreciation', 'Giving appreciation', 'Specific appreciation names the act and its effect. It teaches your spouse exactly what to repeat — and it is received, not just sent.', 'appreciation_builder',
    'Build a specific appreciation message.', {
      fields: [
        { key: 'action', label: 'The specific thing they did', placeholder: '“You covered pickup so I could rest”' },
        { key: 'effect', label: 'What it did for you', placeholder: '“I woke up myself again”' },
        { key: 'meaning', label: 'Why it mattered', placeholder: '“It told me we are a team”' },
      ],
    }, '“Thank you for calling my mother — it meant a lot to her.”', 'Give one specific appreciation today. (Drafts are never sent automatically.)'),
  S('respecting-boundaries', 'Respecting boundaries', 'A boundary is a limit a person sets for their own behaviour/resources. Finding it early prevents the argument about it.', 'find_boundary',
    'Which line expresses a personal boundary?', {
      stimulus: ['Fatimah: “I love our family evenings — and I need Sundays quiet just for us, no visitors. Can we protect that?”'],
      options: [
        { id: 'b1', text: 'The ask to protect quiet Sundays, stated kindly and early.', kind: 'constructive', explanation: 'A clear limit + a shared rhythm. Boundaries stated kindly are care, not rejection.' },
        { id: 'b2', text: '“You never respect my family.”', kind: 'harmful', explanation: 'An accusation about the past, not a boundary for the future.' },
        { id: 'b3', text: '“Fine. Whatever you want.” (while seething)', kind: 'subjective', explanation: 'Silent agreement is not a boundary — it stores resentment.' },
      ],
    }, '“Sundays quiet” protects both rest and future hosting joy.', 'Name one boundary kindly this week.'),
  S('clarifying-misunderstandings', 'Clarifying misunderstandings', 'Check before concluding: “I may be misreading; help me understand” repairs in seconds what silence festers for days.', 'reframe_sentence',
    'Which reply clarifies a possible misunderstanding?', {
      stimulus: ['Aisha reads Yusuf’s short reply “ok” and feels frozen out.'],
      options: [
        { id: 'cold', text: '“OK then.” (then a cold evening)', kind: 'harmful', explanation: 'Replying coldly to imagined coldness creates the fight feared.' },
        { id: 'check', text: '“Quick check — are we okay? Your reply felt short to me.”', kind: 'constructive', explanation: 'Owns the feeling, asks directly, gives an easy honest answer.' },
        { id: 'prosecute', text: '“You ALWAYS reply like this when you are angry.”', kind: 'harmful', explanation: '“Always” prosecutions escalate; a check de-escalates.' },
      ],
    }, 'A busy-text usually means busy, not cold.', 'Ask one clarifying question instead of assuming, today.'),
  S('conversation-timing', 'Choosing appropriate conversation times', 'Hungry, rushed or exhausted talks fail on logistics. Name a booked time and the topic gets a fair chance.', 'arrange_conversation',
    'Arrange these steps into a constructive sequence for a sensitive topic.', {
      steps: ['Notice the topic and your state', 'Book a calm time together', 'State facts, feelings, request', 'Listen and respond', 'Agree a next step'],
    }, '“After dinner, 20 minutes?” beats midnight money talks.', 'Book one sensitive conversation at a calm time this week.'),
  S('constructive-requests', 'Making constructive requests', 'Behaviour + impact + request: feedback someone can actually act on, without character attacks.', 'reframe_sentence',
    'Which feedback is constructive?', {
      stimulus: ['Concern: dishes pile up every evening.'],
      options: [
        { id: 'attack', text: '“You are so lazy.”', kind: 'harmful', explanation: 'Labels teach nothing. Behaviour is discussable; character is a wall.' },
        { id: 'thirds', text: '“When dishes pile up I feel overwhelmed. Could we split evenings?”', kind: 'constructive', explanation: 'Behaviour, impact, request — three parts, zero insults.' },
        { id: 'history', text: '“Last March you also left them, and in June…”', kind: 'harmful', explanation: 'History-dumping floods the present issue.' },
      ],
    }, 'One issue at a time, with a path forward.', 'Use behaviour+impact+request once today.'),
  S('respectful-breaks', 'Taking a respectful conversation break', 'A pause with a booked return time protects both nervous systems. Walking out without return becomes avoidance.', 'arrange_conversation',
    'Arrange the respectful break sequence.', {
      steps: ['Notice flooding (racing heart, urge to shout)', 'Name the pause and return time', 'Take 20 minutes to settle', 'Return as promised'],
    }, '“I need 20 minutes; we finish at 8:30.”', 'Agree a pause phrase and return rule with your spouse.'),
  S('offering-support', 'Offering support', 'Support starts with presence, not solutions. Ask what kind of support is wanted: listening, practical help, or space.', 'listen_identify',
    'A spouse returns home drained. Which response offers real support?', {
      stimulus: ['Bilal: “Rough day. I just need ten minutes before we talk about anything.”'],
      options: [
        { id: 'demand', text: '“But I need to tell you about my day NOW.”', kind: 'harmful', explanation: 'Two needs, one minute: ten quiet minutes restores more than an immediate demand.' },
        { id: 'grant', text: 'Tea, ten quiet minutes, then “I’m here — how was it?”', kind: 'constructive', explanation: 'Honours the stated need, then opens the door. Support is sequenced kindness.' },
        { id: 'fix', text: '“You should just quit that job.”', kind: 'subjective', explanation: 'Big solutions before listening feel like dismissal.' },
      ],
    }, 'Ten quiet minutes, then full attention.', 'Grant a decompression window this week — and accept one.'),
  S('making-apology', 'Making an apology', 'A real apology names the specific act, drops the “but”, and changes the behaviour. Conditional apologies erase themselves.', 'reframe_sentence',
    'Which apology actually repairs?', {
      stimulus: ['Karim called Layla “dramatic” mid-argument.'],
      options: [
        { id: 'conditional', text: '“Sorry if you felt hurt.”', kind: 'harmful', explanation: '“If you felt” apologises for her reaction, not his words.' },
        { id: 'clean', text: '“I’m sorry I called you dramatic. You deserved to be heard, not labelled. I’ll pause and return at 8:30 next time.”', kind: 'constructive', explanation: 'Specific, unqualified, with a changed behaviour attached.' },
        { id: 'gift', text: 'Flowers, no words.', kind: 'subjective', explanation: 'Gestures without ownership leave the wound unaddressed.' },
      ],
    }, 'Ownership + adjustment = repair that lands.', 'Give one specific, unqualified apology if one is owed.'),
  S('shared-responsibilities', 'Planning shared responsibilities', 'Visible ownership beats “helping”. Map every recurring task, assign owners, review monthly.', 'solution_builder',
    'A couple keeps fighting about “who does everything”. Most collaborative first step?', {
      stimulus: ['Hiba carries the mental load; Tariq helps when asked but never initiates.'],
      options: [
        { id: 'promise', text: '“I’ll try harder to notice.”', kind: 'subjective', explanation: 'Unsystematised promises fade by Thursday.' },
        { id: 'map', text: 'Map all recurring tasks together, assign owners, review in two weeks.', kind: 'constructive', explanation: 'Visibility ends the noticing gap better than goodwill alone.' },
        { id: 'defend', text: '“I do plenty when you ask.”', kind: 'harmful', explanation: 'True and beside the point — the complaint is about ownership, not effort.' },
      ],
    }, 'Roster on the fridge beats intentions in the air.', 'Build the task map together this week.'),
  S('collaborative-decisions', 'Collaborative decision-making', 'Brainstorm before judging: three options each, trade fairly, write the decision down so it is not re-litigated.', 'solution_builder',
    'Amina wants a sofa now; Yusuf wants savings first. Best collaborative move?', {
      stimulus: ['Shop doorway. Savings target unmet. Sofa broken all week.'],
      options: [
        { id: 'dictate', text: 'Buy it now / refuse it outright.', kind: 'harmful', explanation: 'Dictates create winners and resentful losers, not teams.' },
        { id: 'plan', text: 'Agree the savings target + date, find a cheaper option, decide together this weekend.', kind: 'constructive', explanation: 'A shared rule turns a standoff into a plan both relax into.' },
        { id: 'stall', text: 'Keep negotiating weekly with no date.', kind: 'subjective', explanation: 'Perpetual negotiation consumes the closeness it tries to protect.' },
      ],
    }, 'Cap + date honours both needs.', 'Use cap+date for one open decision.'),
  S('respectful-disagreement', 'Expressing disagreement respectfully', 'Separate problem from person: “we versus the budget”, never contempt. Aim for a workable agreement, not victory.', 'reframe_sentence',
    'Which disagreement line keeps respect intact?', {
      stimulus: ['Topic: recurring overspend this month.'],
      options: [
        { id: 'contempt', text: '“You’re hopeless with money, honestly.”', kind: 'harmful', explanation: 'Contempt corrodes more than any single purchase.' },
        { id: 'team', text: '“We versus the overspend: can we look at the numbers together tonight and pick one trim?”', kind: 'constructive', explanation: 'Names the shared problem and a joint next step.' },
        { id: 'silent', text: 'Silent treatment for three days.', kind: 'harmful', explanation: 'Silence is also a message — a punishing one.' },
      ],
    }, 'Attack the spreadsheet, not each other.', 'Reframe one argument as “we versus X” this week.'),
];

export const skillByKey = (key: string): SkillDefinition | undefined => SKILLS.find((s) => s.key === key);

// ---- Marriage Life Simulator (§21) -----------------------------------------------------------------------------------

export interface LifeSimAssumptions {
  currencyLabel: string; monthlyIncomeMinor: number; monthlyEssentialsMinor: number;
  weeklyHours: number; householdTasksPerWeek: number;
}
export const LIFE_SIM_ASSUMPTIONS: LifeSimAssumptions = {
  currencyLabel: 'fictional units (minor)', monthlyIncomeMinor: 400_000, monthlyEssentialsMinor: 260_000,
  weeklyHours: 112, householdTasksPerWeek: 14,
};

export type LifeWeekChoice =
  | { kind: 'allocate'; label: string; savingsMinor: number; togetherHours: number; soloHours: number; tasksDone: number }
  | { kind: 'windfall'; label: string; amountMinor: number; splitSavingsPct: number }
  | { kind: 'expense_shock'; label: string; amountMinor: number };

export interface LifeSimWeek { week: number; savingsMinor: number; togetherHours: number; soloHours: number; taskBacklog: number; note: string }

export const LIFE_WEEK_CHOICES: { key: string; title: string; options: LifeWeekChoice[] }[] = [
  { key: 'week-1', title: 'Week 1 — A normal week', options: [
    { kind: 'allocate', label: 'Balanced: save a little, two evenings together, chores split', savingsMinor: 20_000, togetherHours: 10, soloHours: 8, tasksDone: 12 },
    { kind: 'allocate', label: 'Work-heavy: save more, almost no shared evenings, chores slip', savingsMinor: 45_000, togetherHours: 2, soloHours: 4, tasksDone: 7 },
    { kind: 'allocate', label: 'Rest-heavy: no saving this week, long evenings together, chores half-done', savingsMinor: 0, togetherHours: 16, soloHours: 12, tasksDone: 8 },
  ] },
  { key: 'week-2', title: 'Week 2 — A bonus arrives', options: [
    { kind: 'windfall', label: 'Save 80% of the bonus, enjoy 20%', amountMinor: 50_000, splitSavingsPct: 80 },
    { kind: 'windfall', label: 'Spend the bonus on a shared experience', amountMinor: 50_000, splitSavingsPct: 0 },
    { kind: 'windfall', label: 'Split evenly: half saved, half enjoyed', amountMinor: 50_000, splitSavingsPct: 50 },
  ] },
  { key: 'week-3', title: 'Week 3 — The car needs repair', options: [
    { kind: 'expense_shock', label: 'Pay the 300-unit repair from savings', amountMinor: 30_000 },
    { kind: 'expense_shock', label: 'Delay the repair a month and drive carefully', amountMinor: 0 },
  ] },
  { key: 'week-4', title: 'Week 4 — Family visit weekend', options: [
    { kind: 'allocate', label: 'Host warmly, protect Sunday evening for rest', savingsMinor: 5_000, togetherHours: 12, soloHours: 6, tasksDone: 10 },
    { kind: 'allocate', label: 'Say yes to everything, cancel rest', savingsMinor: 15_000, togetherHours: 18, soloHours: 0, tasksDone: 9 },
    { kind: 'allocate', label: 'Politely decline, keep the usual rhythm', savingsMinor: 20_000, togetherHours: 9, soloHours: 9, tasksDone: 14 },
  ] },
];

/** Deterministic fictional-household simulation. Outputs are resources (money, hours, task
 *  backlog) for the fictional couple only — deliberately no relationship-quality score. */
export function runLifeSimulation(choices: LifeWeekChoice[]): LifeSimWeek[] {
  let savings = 0;
  let backlog = 0;
  const weeks: LifeSimWeek[] = [];
  choices.forEach((c, i) => {
    let note = '';
    if (c.kind === 'allocate') {
      savings += c.savingsMinor;
      backlog = Math.max(0, backlog + LIFE_SIM_ASSUMPTIONS.householdTasksPerWeek - c.tasksDone);
      note = `Saved ${c.savingsMinor} this week; ${c.togetherHours} shared hours, ${c.soloHours} solo hours.`;
    } else if (c.kind === 'windfall') {
      const saved = Math.round((c.amountMinor * c.splitSavingsPct) / 100);
      savings += saved;
      note = `Bonus ${c.amountMinor}: ${saved} saved (${c.splitSavingsPct}%), the rest enjoyed now.`;
    } else {
      savings = Math.max(0, savings - c.amountMinor);
      note = c.amountMinor > 0 ? `Repair paid from savings: −${c.amountMinor}.` : 'Repair delayed: savings preserved, risk carried.';
    }
    weeks.push({ week: i + 1, savingsMinor: savings, togetherHours: c.kind === 'allocate' ? c.togetherHours : 0, soloHours: c.kind === 'allocate' ? c.soloHours : 0, taskBacklog: backlog, note });
  });
  return weeks;
}

// ---- Financial Harmony Lab (§22) -------------------------------------------------------------------------------------

export interface BudgetResult { ok: boolean; totalAllocatedMinor: number; leftoverMinor: number; percentages: Record<string, number>; note: string }
export function budgetAllocation(incomeMinor: number, allocations: Record<string, number>): BudgetResult {
  if (incomeMinor <= 0) throw new Error('income must be positive');
  const total = Object.values(allocations).reduce((a, b) => a + b, 0);
  const percentages: Record<string, number> = {};
  for (const [k, v] of Object.entries(allocations)) percentages[k] = Math.round((v / incomeMinor) * 1000) / 10;
  return {
    ok: total <= incomeMinor, totalAllocatedMinor: total, leftoverMinor: incomeMinor - total, percentages,
    note: total > incomeMinor ? 'Allocations exceed income — trim or re-plan before the month begins.' : 'Within income. This is general education, not personalised financial advice.',
  };
}

export interface EmergencyFundResult { targetMinor: number; monthsCoveredNow: number; monthsToTarget: number | null }
export function emergencyFundPlan(monthlyEssentialsMinor: number, currentMinor: number, monthlyContributionMinor: number): EmergencyFundResult {
  const targetMinor = monthlyEssentialsMinor * 3;
  const monthsCoveredNow = monthlyEssentialsMinor > 0 ? Math.floor(currentMinor / monthlyEssentialsMinor) : 0;
  const monthsToTarget = currentMinor >= targetMinor ? 0 : monthlyContributionMinor > 0 ? Math.ceil((targetMinor - currentMinor) / monthlyContributionMinor) : null;
  return { targetMinor, monthsCoveredNow, monthsToTarget };
}

export interface DebtPayoffResult { months: number; totalInterestMinor: number; payoffOrder: string[] }
export function debtPayoffProjection(
  debts: { id: string; balanceMinor: number; aprPercent: number; minPaymentMinor: number }[],
  extraMonthlyMinor: number,
  strategy: 'avalanche' | 'snowball',
): DebtPayoffResult {
  const state = debts.map((d) => ({ ...d })).filter((d) => d.balanceMinor > 0);
  let months = 0; let totalInterest = 0;
  const payoffOrder: string[] = [];
  while (state.some((d) => d.balanceMinor > 0) && months < 600) {
    months += 1;
    for (const d of state) {
      if (d.balanceMinor <= 0) continue;
      const interest = Math.round((d.balanceMinor * d.aprPercent) / 1200);
      d.balanceMinor += interest; totalInterest += interest;
    }
    let extra = extraMonthlyMinor;
    const ordered = [...state].sort((a, b) => strategy === 'avalanche' ? b.aprPercent - a.aprPercent : a.balanceMinor - b.balanceMinor);
    for (const d of ordered) {
      if (d.balanceMinor <= 0) continue;
      const pay = Math.min(d.balanceMinor, d.minPaymentMinor + (d === ordered.find((x) => x.balanceMinor > 0) ? extra : 0));
      d.balanceMinor -= pay;
      extra = Math.max(0, extra - Math.max(0, pay - d.minPaymentMinor));
      if (d.balanceMinor <= 0 && !payoffOrder.includes(d.id)) payoffOrder.push(d.id);
    }
  }
  return { months, totalInterestMinor: totalInterest, payoffOrder };
}

export function purchaseSavingsPlan(priceMinor: number, currentMinor: number, monthlyMinor: number): { months: number | null; note: string } {
  if (currentMinor >= priceMinor) return { months: 0, note: 'Already affordable from current savings.' };
  if (monthlyMinor <= 0) return { months: null, note: 'No monthly saving set — add an amount to project a date.' };
  const months = Math.ceil((priceMinor - currentMinor) / monthlyMinor);
  return { months, note: `At ${monthlyMinor}/month, reachable in ${months} month(s). Educational projection only.` };
}

export function housingAffordability(monthlyIncomeMinor: number, housingMinor: number): { ratioPercent: number; note: string } {
  const ratioPercent = monthlyIncomeMinor > 0 ? Math.round((housingMinor / monthlyIncomeMinor) * 1000) / 10 : 0;
  return { ratioPercent, note: ratioPercent > 40 ? 'Housing above 40% of income leaves little room for saving — a common rule-of-thumb warning line, not advice for your situation.' : 'Within the common 30–40% educational guideline band. General education only.' };
}

// ---- Family Decision Lab (§23) ------------------------------------------------------------------------------------------

export interface FamilyDecisionOption { id: string; label: string; moneyMinor: number; timeHours: number; benefits: string[]; tradeoffs: string[] }
export interface FamilyDecision { key: string; title: string; context: string; options: FamilyDecisionOption[]; sourceIds: string[] }

export const FAMILY_DECISIONS: FamilyDecision[] = [
  { key: 'divide-household-tasks', title: 'Dividing household tasks', context: 'Fourteen recurring tasks, two busy adults, one tired evening each.', sourceIds: ['src-original-editorial'], options: [
    { id: 'split-even', label: 'Split every task 50/50', moneyMinor: 0, timeHours: 6, benefits: ['Simple to explain', 'Visibility is high'], tradeoffs: ['Ignores differing schedules and energy', 'Needs monthly review to stay fair'] },
    { id: 'own-whole', label: 'Own whole domains (kitchen, mornings, admin)', moneyMinor: 0, timeHours: 6, benefits: ['Less coordination overhead', 'Clear ownership'], tradeoffs: ['Domains differ in load — balance matters', 'Backup plan needed for illness/travel'] },
    { id: 'rotate-weekly', label: 'Rotate weekly', moneyMinor: 0, timeHours: 7, benefits: ['Both learn every task', 'Feels fair over time'], tradeoffs: ['Handover friction', 'Harder with shift work'] },
  ] },
  { key: 'weekly-meal-plan', title: 'Planning a weekly meal plan', context: 'Evenings are short; takeaway is expensive but tempting.', sourceIds: ['src-original-editorial'], options: [
    { id: 'plan-sunday', label: 'Plan Sunday, batch-cook twice', moneyMinor: 28_000, timeHours: 5, benefits: ['Cheaper', 'Calm weeknights'], tradeoffs: ['Sunday time cost', 'Menu fatigue risk'] },
    { id: 'flexible', label: 'Flexible: 3 planned dinners, rest improvised', moneyMinor: 38_000, timeHours: 3, benefits: ['Low pressure', 'Fresh food variety'], tradeoffs: ['More midweek decisions', 'Higher spend'] },
    { id: 'outsource-friday', label: 'Cook weekdays, one family meal out Friday', moneyMinor: 45_000, timeHours: 4, benefits: ['A weekly treat built in', 'Shared ritual'], tradeoffs: ['Highest cost of the three'] },
  ] },
  { key: 'family-visit', title: 'Preparing for a family visit', context: 'Parents visit for a weekend; both spouses want warmth without exhaustion.', sourceIds: ['src-original-editorial'], options: [
    { id: 'host-full', label: 'Host fully: cook everything, tour planned', moneyMinor: 18_000, timeHours: 12, benefits: ['Generous hosting', 'Memorable weekend'], tradeoffs: ['Recovery debt on Monday', 'Little couple rest'] },
    { id: 'host-balanced', label: 'Balanced: cook 2 meals, one out, Sunday quiet', moneyMinor: 14_000, timeHours: 8, benefits: ['Warmth plus rest', 'Protected couple evening'], tradeoffs: ['Needs kind communication early'] },
    { id: 'host-light', label: 'Light hosting: simple food, early nights', moneyMinor: 8_000, timeHours: 5, benefits: ['Low cost and stress', 'Sustainable rhythm'], tradeoffs: ['May feel less festive'] },
  ] },
  { key: 'career-support', title: 'Supporting a career opportunity', context: 'One spouse is offered evening study; it affects shared evenings for a year.', sourceIds: ['src-original-editorial'], options: [
    { id: 'yes-plan', label: 'Yes, with a written plan (help, cover, review date)', moneyMinor: 20_000, timeHours: 10, benefits: ['Ambition honoured', 'Load made explicit'], tradeoffs: ['A demanding year for both'] },
    { id: 'defer', label: 'Defer one term, revisit together', moneyMinor: 0, timeHours: 2, benefits: ['Breathing room now'], tradeoffs: ['Delayed goal can breed resentment if unilateral'] },
    { id: 'swap', label: 'Swap: study now, other spouse’s goal next', moneyMinor: 20_000, timeHours: 10, benefits: ['Both ambitions queued fairly'], tradeoffs: ['Long timeline for the second goal'] },
  ] },
];

export function evaluateFamilyDecision(decision: FamilyDecision, optionId: string): { chosen: FamilyDecisionOption; others: FamilyDecisionOption[]; note: string } {
  const chosen = decision.options.find((o) => o.id === optionId);
  if (!chosen) throw new Error(`Unknown option ${optionId}`);
  return {
    chosen,
    others: decision.options.filter((o) => o.id !== optionId),
    note: 'Several options can be reasonable — the trade-offs, not a verdict, are the lesson. Fictional exercise; amounts are illustrative minor units.',
  };
}

export const familyDecisionByKey = (key: string): FamilyDecision | undefined => FAMILY_DECISIONS.find((d) => d.key === key);

/** Resolve the route of a story exercise reference. Skill exercises open the Skills Lab;
 *  lab references (e.g. `labs:finance`, legacy `finance-lab`) open the Labs screen. */
export function exerciseRouteFor(ref: string | undefined): '/learn/skill' | '/learn/labs' | null {
  if (!ref) return null;
  if (ref.startsWith('labs:') || ref === 'finance-lab') return '/learn/labs';
  return SKILLS.some((s) => s.key === ref) ? '/learn/skill' : null;
}
