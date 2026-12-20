/** Guided programs, daily lessons and worksheets (§16, §19, §34). Programs combine
 *  published course lessons with reflections and shared discussions; scheduling is
 *  flexible (pause / skip / resume / reschedule) and never punitive. */

export interface AcademyProgram {
  key: string; title: string; days: number; courseKey: string; summary: string;
  shared: boolean; status: 'published' | 'draft';
}

export const PROGRAMS: AcademyProgram[] = [
  { key: '7-days-appreciation', title: '7 Days of Appreciation', days: 7, courseKey: 'communicate-with-compassion', summary: 'One specific appreciation practice a day, with a short lesson on days 1, 4 and 7.', shared: true, status: 'published' },
  { key: '7-days-listening', title: '7 Days of Better Listening', days: 7, courseKey: 'communicate-with-compassion', summary: 'Reflect-back listening drills woven into ordinary conversations.', shared: true, status: 'published' },
  { key: '14-days-conversations', title: '14 Days of Meaningful Conversations', days: 14, courseKey: 'communicate-with-compassion', summary: 'Open questions, gentle topics and one shared discussion every few days.', shared: true, status: 'published' },
  { key: '14-days-financials', title: '14 Days of Financial Understanding', days: 14, courseKey: 'financial-harmony', summary: 'Money conversations, budget mapping and a shared goal — with Our Life tools.', shared: true, status: 'published' },
  { key: '21-days-kindness', title: '21 Days of Everyday Kindness', days: 21, courseKey: 'foundations-of-a-muslim-marriage', summary: 'Small daily kindnesses rooted in mercy and tranquility.', shared: true, status: 'published' },
  { key: '30-days-foundations', title: '30 Days of Marriage Foundations', days: 30, courseKey: 'foundations-of-a-muslim-marriage', summary: 'The full foundations course at a gentle daily pace with weekly shared talks.', shared: true, status: 'published' },
  { key: '30-days-peaceful-home', title: '30 Days of Building a Peaceful Home', days: 30, courseKey: 'building-a-peaceful-home', summary: 'Routines, fairness and hospitality, one room of life at a time.', shared: true, status: 'published' },
  { key: '30-days-newlywed', title: '30 Days of Newlywed Learning', days: 30, courseKey: 'foundations-of-a-muslim-marriage', summary: 'First-month adjusting: expectations, routines, money talk and family boundaries.', shared: true, status: 'draft' },
  { key: '30-days-ramadan', title: '30 Days of Ramadan Together', days: 30, courseKey: 'building-a-peaceful-home', summary: 'Shared Ramadan routines, worship support and gentle evenings.', shared: true, status: 'draft' },
  { key: '30-days-connection', title: '30 Days of Emotional Connection', days: 30, courseKey: 'communicate-with-compassion', summary: 'Listening, appreciation and repair as a daily rhythm.', shared: true, status: 'draft' },
  { key: '60-days-family-prep', title: '60 Days of Family Preparation', days: 60, courseKey: 'foundations-of-a-muslim-marriage', summary: 'For engaged couples: expectations, contracts education, finances and family conversations.', shared: true, status: 'draft' },
  { key: '7-days-emotional-awareness', title: '7 Days of Emotional Awareness', days: 7, courseKey: 'emotional-intelligence-in-marriage', summary: 'One small emotion-naming and regulation practice a day for a steadier week.', shared: true, status: 'published' },
  { key: '14-days-newlywed', title: '14 Days of Newlywed Rhythms', days: 14, courseKey: 'the-newlywed-journey', summary: 'Gentle routines, money honesty and family boundaries for the first year.', shared: true, status: 'published' },
  { key: '14-days-boundaries', title: '14 Days of Warm Family Boundaries', days: 14, courseKey: 'family-and-in-law-relationships', summary: 'Practice kind clarity with extended family while protecting the marriage.', shared: true, status: 'published' },
  { key: '14-days-long-distance', title: '14 Days of Long-Distance Connection', days: 14, courseKey: 'long-distance-marriage', summary: 'Anchors, asynchronous moments and reunion planning across time zones.', shared: true, status: 'published' },
  { key: '21-days-appreciation', title: '21 Days of Specific Appreciation', days: 21, courseKey: 'love-affection-appreciation', summary: 'A three-week habit of specific thanks, affection and small play.', shared: true, status: 'published' },
  { key: '14-days-hard-seasons', title: '14 Days of Support in Hard Seasons', days: 14, courseKey: 'marriage-during-difficult-times', summary: 'Gentle check-ins, shared strain and support skills for difficult weeks.', shared: true, status: 'published' },
  { key: '90-days-lifelong', title: '90 Days of Lifelong Marriage Development', days: 90, courseKey: 'building-a-peaceful-home', summary: 'A seasonal review of home, money, faith-together routines and shared goals.', shared: true, status: 'draft' },
];

/** Deterministic program schedule: lesson on a rotating course sequence, reflection
 *  days interleaved — pause/skip shift later items without penalty. */
export function programItemForDay(program: AcademyProgram, dayIndex: number): { kind: 'lesson' | 'reflection' | 'shared_discussion' | 'activity'; lessonIndex: number | null } {
  const cycle = dayIndex % 4;
  if (cycle === 3) return { kind: 'shared_discussion', lessonIndex: null };
  if (cycle === 2) return { kind: 'reflection', lessonIndex: Math.min(9, Math.floor(dayIndex / 4)) };
  return { kind: cycle === 1 ? 'activity' : 'lesson', lessonIndex: dayIndex % 10 };
}

/** Effective day index after pauses/skips: skipped days advance the calendar but
 *  never punish; the learner simply continues from the next item. */
export function advanceProgramDay(currentDay: number, action: 'complete' | 'skip' | 'pause' | 'resume'): number {
  return action === 'complete' || action === 'skip' ? currentDay + 1 : currentDay;
}

export interface DailyLesson { key: string; title: string; category: string; insight: string; example: string; activity: string; sourceId: string; minutes: number }

const daily = (key: string, title: string, category: string, insight: string, example: string, activity: string, sourceId: string): DailyLesson => ({ key, title, category, insight, example, activity, sourceId, minutes: 3 });

export const DAILY_LESSON_CATEGORIES = ['communication', 'appreciation', 'financial-harmony', 'family-life', 'parenting', 'emotional-wellbeing', 'shared-routines', 'personal-development', 'islamic-marriage-knowledge'] as const;

export const DAILY_LESSONS: DailyLesson[] = [
  daily('d01', 'Listen for the feeling', 'communication', 'Most spouse sentences carry a feeling underneath the facts. Name the feeling first and solutions land softer.', '“The kitchen is chaos” often means “I feel alone with this house today.”', 'Reflect back one feeling you hear today before solving anything.', 'src-gottman-general'),
  daily('d02', 'One specific thank-you', 'appreciation', 'Specific appreciation (“thanks for covering pickup so I could rest”) teaches your spouse exactly what to repeat.', 'A thank-you naming the act beats a vague “you’re great”.', 'Give one specific thank-you today, naming action and effect.', 'src-original-editorial'),
  daily('d03', 'The ten-minute arrival', 'shared-routines', 'How a spouse arrives home sets the evening’s weather. Ten quiet minutes are a household kindness, not a rejection.', 'Tea, a seat, one kind question — then the day can be shared.', 'Protect ten quiet minutes after arrival today.', 'src-original-editorial'),
  daily('d04', 'Money is a conversation, not a verdict', 'financial-harmony', 'Financial stress feels personal, but it is usually arithmetic plus fear. Face the numbers together, calmly.', '“We have a shortfall” is a shared problem; “you always overspend” is a wound.', 'List this month’s essentials together for ten minutes.', 'src-original-editorial'),
  daily('d05', 'Mercy is a habit, not a mood', 'islamic-marriage-knowledge', 'Qur’an 30:21 (paraphrase) describes love and mercy between spouses — habits that show in small mercies daily.', 'Forgiving a small forgetfulness quickly keeps the climate merciful.', 'Let one small irritation pass with mercy today.', 'quran-30-21'),
  daily('d06', 'Kindness when tired', 'emotional-wellbeing', 'Kindness is most tested — and most meaningful — when everyone is tired. Lower the bar for output, raise it for gentleness.', 'A tired evening needs soup and soft voices, not breakthrough talks.', 'Choose gentleness over productivity tonight.', 'quran-4-19'),
  daily('d07', 'Ask once, kindly', 'communication', 'One clear, kind request beats hints, sighs and tests. Clarity is a form of respect.', '“Could you take mornings this week?” works better than pointed silence.', 'Make one clear kind request today.', 'src-original-editorial'),
  daily('d08', 'Notice the invisible work', 'family-life', 'The mental load — remembering, planning, noticing — is real work. Naming it shares it.', 'The person who remembers the appointment carried work you never saw.', 'Thank your spouse for one invisible task by name.', 'src-original-editorial'),
  daily('d09', 'Repair within the hour', 'communication', 'Small repairs compound. Most big distance is unrepaired small moments.', 'A prompt “I’m sorry I snapped” prevents a week of frost.', 'Repair one small misunderstanding today, quickly.', 'src-gottman-general'),
  daily('d10', 'Consult before spending big', 'financial-harmony', 'Consultation (shura) protects shared money from impulse and from silent resentment.', 'Thresholds agreed calmly prevent shop-doorway negotiations.', 'Agree your “discuss above” amount today.', 'quran-42-38'),
  daily('d11', 'Praise in public, correct in private', 'appreciation', 'Public respect and private honesty are both kindnesses. Audience changes everything.', 'Appreciation at the family table; corrections at home, gently.', 'Praise your spouse where others can hear, today.', 'src-original-editorial'),
  daily('d12', 'Rest is a shared duty', 'personal-development', 'Solitude and rest restore the person your marriage needs. Grant space generously and without interrogation.', 'Thirty quiet minutes alone is maintenance, not distance.', 'Give (and take) thirty minutes of rest today.', 'src-original-editorial'),
  daily('d13', 'The charitable reading', 'emotional-wellbeing', 'Assume tiredness or stress before ill intent. Charitable readings keep small clouds from becoming weather.', 'A short text usually means busy, not cold. Check before concluding.', 'Check one assumption charitably today.', 'src-original-editorial'),
  daily('d14', 'A shared intention for the week', 'islamic-marriage-knowledge', 'A tiny shared intention turns an ordinary week into a purposeful one — without policing each other’s worship.', '“This week, gentleness at the door.”', 'Set one shared intention together.', 'src-original-editorial'),
  daily('d15', 'Questions that open', 'communication', '“What was the hardest part of today?” opens more than “Fine?” ever will.', 'Open questions invite the real story, not a status report.', 'Ask one open question tonight and really listen.', 'src-original-editorial'),
  daily('d16', 'Feed the fund, feed the calm', 'financial-harmony', 'A small automatic transfer builds both security and the feeling of being a team facing the future.', 'Even a tiny weekly amount, automatic, outruns willpower.', 'Set or nudge one automatic saving today.', 'src-original-editorial'),
  daily('d17', 'Meals without screens', 'shared-routines', 'Presence at the table is a small daily sacrament of attention. Park the phones, keep the people.', 'One phone-free meal a day is plenty to start.', 'Hold one phone-free meal today.', 'src-original-editorial'),
  daily('d18', 'Gentle beginnings', 'shared-routines', 'How mornings begin — greetings, tea, a kind word — colours the whole day for both of you.', 'Thirty seconds of warmth at waking beats a rushed exit.', 'Begin tomorrow with one warm greeting.', 'src-original-editorial'),
  daily('d19', 'Name the season you are in', 'emotional-wellbeing', '“This month is heavy” frames behaviour charitably and lowers demands kindly.', 'Naming a hard season together turns blame into teamwork.', 'Name your current season to each other today.', 'src-original-editorial'),
  daily('d20', 'Feedback: behaviour, impact, request', 'communication', 'Discussable feedback comes in three parts. Character labels go nowhere useful.', '“When X, I feel Y; could we Z?”', 'Use the three-part shape once today.', 'src-original-editorial'),
  daily('d21', 'Hospitality with a quiet evening', 'family-life', 'Welcoming guests and protecting rest are both virtues. Agree the rhythm together.', 'Generous hosting nine days, quiet tenth — by agreement.', 'Agree one protected quiet evening this week.', 'src-original-editorial'),
  daily('d22', 'Support, don’t score, worship', 'islamic-marriage-knowledge', 'Making space for prayer and learning is support. Comparing progress is corrosion.', 'A prayer corner ready without comment says love clearly.', 'Make one practical space for your spouse’s worship.', 'src-original-editorial'),
  daily('d23', 'When children listen in', 'parenting', 'Children absorb tone before content. Repairing kindly in front of them teaches repair itself.', '“Mum and Dad disagreed; we talked and we’re fine” is a lesson.', 'Repair one small tension where your child can see kindness win.', 'src-original-editorial'),
  daily('d24', 'Boundaries with love', 'family-life', 'Protecting your marriage’s privacy is not rudeness to family. One team speaks to both families.', '“We decided together” ends most triangulated pressure.', 'Present one joint decision to family today, kindly.', 'src-original-editorial'),
  daily('d25', 'The apology without “but”', 'communication', 'Qualifiers erase apologies. Specific ownership plus changed behaviour is the whole recipe.', '“Sorry I raised my voice. I’ll pause and return at 8:30.”', 'Give one clean apology today if one is owed.', 'src-original-editorial'),
  daily('d26', 'Review the month together', 'personal-development', 'Fifteen minutes monthly — keep, change, drop — keeps routines alive and grievances small.', 'A calendar, two cups, three columns.', 'Book this month’s 15-minute review.', 'src-original-editorial'),
  daily('d27', 'Small money, honest talk', 'financial-harmony', 'Personal allowances with agreed limits protect dignity without secrecy.', 'Discuss-above thresholds prevent most money friction.', 'Agree allowance and threshold figures today.', 'src-original-editorial'),
  daily('d28', 'Children are not referees', 'parenting', 'Keep adult disagreements adult-sized. Children should never carry messages or verdicts between parents.', 'Disagree privately; unite kindly in front of them.', 'Move one parent-only topic out of child earshot today.', 'src-original-editorial'),
  daily('d29', 'Appreciate effort, not only outcomes', 'appreciation', 'Effort noticed aloud sustains effort. Outcomes are shared luck; effort is chosen love.', '“I saw how hard you tried with that call” lands deep.', 'Appreciate one effort today, outcome aside.', 'src-original-editorial'),
  daily('d30', 'End the day reconciled', 'shared-routines', 'Clearing the day’s small static before sleep is maintenance for every tomorrow.', 'Two minutes: sorry, thanks, tomorrow’s one thing.', 'Close today with sorry/thanks/one-thing.', 'quran-30-21'),
  daily('d31', 'Prepare the conversation, not the verdict', 'communication', 'Before a big talk, decide the two facts and one question you want to bring — not the speech you hope to win with.', '“Before we decide, I want to understand what you are worried about.”', 'Write one big-decision question and ask it calmly today.', 'src-original-editorial'),
  daily('d32', 'First-year small rituals', 'shared-routines', 'Newlywed security grows from tiny repeated hellos, teas and check-ins more than grand plans.', 'A five-minute tea after work can say “you are still my favourite person”.', 'Choose one tiny daily ritual and try it together today.', 'src-original-editorial'),
  daily('d33', 'Name your weather', 'emotional-wellbeing', 'Naming your inner weather (“cloudy and tired”) helps your spouse understand without having to guess.', '“I am at 4/10 energy today” is easier to support than a short temper.', 'Share your inner weather in two words before a difficult task today.', 'src-original-editorial'),
  daily('d34', 'Learn their affection dialect', 'appreciation', 'Affection lands best when offered in the way your spouse receives it — time, help, words, touch or a thoughtful surprise.', 'A spouse who values time may prefer a phone-free walk to a gift.', 'Offer one small affection in your spouse’s preferred style today.', 'src-gottman-general'),
  daily('d35', 'One team, two families', 'family-life', 'When families hear one kind shared decision, the couple stays united and nobody has to carry the message alone.', '“We talked together and decided…” is a sentence that protects marriage.', 'Agree one shared sentence for a family request today.', 'src-original-editorial'),
  daily('d36', 'Prepare a support list', 'family-life', 'New parenthood is easier when you know who can bring a meal, watch an hour or simply listen.', 'A short trusted list beats searching for help in an exhausted moment.', 'Add one trusted support person to your family list today.', 'src-original-editorial'),
  daily('d37', 'Time-zone fairness', 'shared-routines', 'Long-distance love needs fair clocks: rotate inconvenient hours and write both times so nobody carries every late night.', 'One call at her noon and his midnight is a shared decision, not a surprise.', 'Plan one call showing both people’s local times today.', 'src-original-editorial'),
  daily('d38', 'Stress is the opponent', 'emotional-wellbeing', 'When money, work or health tightens, name the hardship as something you face together rather than something one spouse causes.', '“This month is heavy; let’s list essentials first.”', 'Name one current pressure as a shared challenge today.', 'src-original-editorial'),
  daily('d39', 'Care for the ambitious season', 'personal-development', 'A demanding work or study season stays healthy when limits, shared tasks and review dates are agreed early.', '“For six weeks I need Tuesday evenings; let’s protect Saturday morning together.”', 'Agree one protected shared time in a busy week.', 'src-original-editorial'),
  daily('d40', 'Stay curious about who they are becoming', 'personal-development', 'A lifelong spouse is not a finished portrait; asking what is changing keeps friendship alive.', '“What are you hoping for this year that I might not know?”', 'Ask one genuinely curious question about your spouse’s hopes today.', 'src-original-editorial'),

];

/** Deterministic daily pick: same date → same lesson for everyone; preference
 *  categories narrow the pool, safety topics are never in the daily pool. */
export function dailyLessonForDay(day: string, preferredCategories?: string[]): DailyLesson {
  const pool = preferredCategories?.length ? DAILY_LESSONS.filter((d) => preferredCategories.includes(d.category)) : DAILY_LESSONS;
  const list = pool.length ? pool : DAILY_LESSONS;
  let hash = 0;
  for (const ch of day) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return list[hash % list.length]!;
}

export interface WorksheetField { key: string; label: string; type: 'text' | 'long_text' | 'choice' | 'number'; hint: string }
export interface WorksheetDef { key: string; title: string; summary: string; fields: WorksheetField[] }

const f = (key: string, label: string, hint: string, type: WorksheetField['type'] = 'text'): WorksheetField => ({ key, label, hint, type });

export const WORKSHEETS: WorksheetDef[] = [
  { key: 'marriage-expectations', title: 'Marriage expectations', summary: 'What each of you hopes married life to feel like, in your own words.', fields: [f('hope', 'What I hope our marriage feels like', 'Daily life, not the wedding day'), f('need', 'What I need to feel cared for', 'Be specific and kind'), f('fear', 'A fear I want us to handle together', 'Naming fears early softens them')] },
  { key: 'shared-values', title: 'Shared values worksheet', summary: 'The values you both want at the centre of your home.', fields: [f('values', 'Our top shared values', 'Pick five, then rank together'), f('live_it', 'How we will practise them weekly', 'One small routine each')] },
  { key: 'communication-preferences', title: 'Communication preferences', summary: 'How each of you prefers to raise, hear and repair difficult topics.', fields: [f('raise', 'Best way to raise something sensitive', 'Now, later, writing, walking…'), f('hear', 'How I hear hard news best', 'Short version first, or full story?'), f('pause', 'Our pause phrase and return time', 'Agree both, write them here')] },
  { key: 'household-responsibilities', title: 'Household responsibilities', summary: 'Full visible map of home tasks with owners and review date.', fields: [f('tasks', 'Recurring tasks and owners', 'One line each: task — owner'), f('review', 'Review date', 'Monthly is plenty')] },
  { key: 'financial-discussion', title: 'Financial discussion planner', summary: 'Prepare a calm money conversation: facts, hopes, decisions needed.', fields: [f('facts', 'Facts to bring (income, debts, obligations)', 'Ranges are fine; honesty is the point', 'long_text'), f('hopes', 'What we hope money makes possible', 'Goals before numbers'), f('decisions', 'Decisions needed this month', 'One short list')] },
  { key: 'monthly-budget-discussion', title: 'Monthly budget discussion', summary: 'A monthly sit-down sheet: essentials, wants, saving, giving.', fields: [f('essentials', 'Essentials this month', '', 'long_text'), f('wants', 'Wants we are choosing', ''), f('saving_giving', 'Saving and giving lines', ''), f('agreed', 'What we agreed, in one line', '')] },
  { key: 'family-boundaries', title: 'Family boundaries', summary: 'Visits, calls, privacy and kindness rhythms with both families.', fields: [f('rhythms', 'Visit and call rhythms that feel right', ''), f('privacy', 'Topics that stay between us', ''), f('kind_phrases', 'Kind phrases we will both use', '“We decided together…”')] },
  { key: 'career-planning', title: 'Career and education planning', summary: 'Each other’s ambitions, schedules and how home life flexes around them.', fields: [f('my_goals', 'My goals this year', ''), f('your_goals', 'Your goals, as I understand them', 'Check you understood'), f('flex', 'How home flexes around them', '', 'long_text')] },
  { key: 'appreciation-exercise', title: 'Appreciation exercise', summary: 'Specific appreciations exchanged and received.', fields: [f('given', 'Appreciation I gave (specific)', ''), f('received', 'Appreciation I received and how it landed', '')] },
  { key: 'newlywed-planning', title: 'Newlywed planning', summary: 'First-year rhythms: mornings, money, families, rest and joy.', fields: [f('rhythms', 'Our first-year rhythms', 'Mornings, evenings, weekends'), f('money', 'Our money arrangement', ''), f('families', 'Family rhythms and boundaries', '')] },
  { key: 'parenting-preparation', title: 'Parenting preparation', summary: 'Discussing parenthood hopes, fears and preparation — no medical advice.', fields: [f('hopes', 'Our hopes about parenthood', ''), f('fears', 'Fears to meet together', ''), f('prepare', 'Preparation steps we choose', 'Learning, finances, support network')] },
  { key: 'long-distance-planning', title: 'Long-distance planning', summary: 'Anchors, time-zone maths and reunion plans.', fields: [f('anchors', 'Our anchor calls', 'Days and local times for both'), f('daily', 'Daily small contacts', 'Voice notes, photos…'), f('reunion', 'Next reunion plan', '')] },
  { key: 'ramadan-preparation', title: 'Ramadan preparation', summary: 'Joint Ramadan rhythms: meals, prayer space, rest, giving.', fields: [f('routines', 'Routines we will keep', ''), f('support', 'How we support each other', ''), f('giving', 'Giving plan', '')] },
  { key: 'shared-goals', title: 'Shared goals', summary: 'Three shared goals with first steps and review dates.', fields: [f('goals', 'Our three shared goals', '', 'long_text'), f('first_steps', 'First step for each', ''), f('review', 'Review date', '')] },
  { key: 'annual-reflection', title: 'Annual reflection', summary: 'A year reviewed with gratitude: blessings, growth, lessons, intentions.', fields: [f('blessings', 'Blessings of this year', '', 'long_text'), f('growth', 'How we grew', ''), f('intentions', 'Intentions for next year', '')] },
  { key: 'preparing-conversations', title: 'Preparing conversations map', summary: 'Three topics to discuss calmly before marriage, with questions and a review date.', fields: [f('topics', 'Topics we want to discuss', 'Money, family, home rhythms, work, learning…'), f('questions', 'Questions to ask each other gently', ''), f('next', 'Next conversation date', '')] },
  { key: 'emotional-weather-log', title: 'Emotional weather log', summary: 'Private daily check-ins for noticing emotions, body cues and what helps.', fields: [f('today', 'Today’s weather in two words', ''), f('signal', 'What my body or mind signalled', ''), f('need', 'What I need or want to ask for', '')] },
  { key: 'affection-menu', title: 'Affection menu', summary: 'Specific ways each spouse feels cared for this month.', fields: [f('mine', 'What helps me feel loved this month', ''), f('theirs', 'What helps you feel loved this month', ''), f('one_each', 'One we will each offer this week', '')] },
  { key: 'in-law-visit-plan', title: 'Family visit plan', summary: 'Warm, agreed rhythms for visits, hosting, privacy and recovery time.', fields: [f('frequency', 'Visit rhythm we agree on', ''), f('roles', 'Who does what while hosting', ''), f('quiet', 'Our quiet recovery time', '')] },
  { key: 'long-distance-reunion-plan', title: 'Long-distance reunion plan', summary: 'Rest, shared moments, family visits and goodbye plan for a reunion.', fields: [f('arrival', 'First-day rest plan', ''), f('time', 'Protected time just for us', ''), f('goodbye', 'How we want to say goodbye', '')] },
  { key: 'hard-season-support-map', title: 'Hard-season support map', summary: 'What each spouse needs when life is heavy, plus trusted support options.', fields: [f('for_me', 'What helps me when overwhelmed', ''), f('for_you', 'What helps you when overwhelmed', ''), f('support', 'Trusted person or professional resource', '')] },
  { key: 'career-season-plan', title: 'Career season plan', summary: 'A demanding work or study season with supports, protected time and a review date.', fields: [f('season', 'The demanding season ahead', ''), f('cover', 'What each person covers at home', ''), f('protected', 'Shared time we will protect', ''), f('review', 'Review date', '')] },
  { key: 'lifelong-friendship-list', title: 'Lifelong friendship list', summary: 'Shared rituals, individual joys and annual hopes that keep friendship alive.', fields: [f('rituals', 'Small rituals we want to keep', ''), f('dreams', 'Individual or shared dreams for this year', ''), f('annual', 'What we want to celebrate next year', '')] },

];
