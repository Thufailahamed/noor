/** Our Stories + Conversation Simulator content (Phase 10.1, §11–17).
 *  Four flagship stories are fully authored and published. Sixteen further story
 *  concepts ship as structured drafts (synopsis, objectives, chapter outlines and a
 *  playable first chapter graph) — labelled draft everywhere, never fake-complete.
 *  All twelve conversation simulations are fully playable branching trees. */
import type { StoryChoice, StoryDefinition, StoryNode } from './immersive';

const N = (partial: StoryNode): StoryNode => partial;
const C = (partial: StoryChoice): StoryChoice => partial;

function flagship1(): StoryDefinition {
  const nodes: StoryNode[] = [
    N({ id: 's1', kind: 'scene', chapterId: 'ch1', environmentKey: 'cozy-living-room', text: 'Sunday evening, week six of marriage. Dishes in the sink, laundry on the chair, and two people who each expected the other to have noticed.', nextNodeId: 'd1' }),
    N({ id: 'd1', kind: 'dialogue', chapterId: 'ch1', speaker: 'Maryam', characterKey: 'maryam', expression: 'thoughtful', text: 'Adam… the house looks like Saturday exploded in here. Were you going to mention it?', nextNodeId: 'dec1' }),
    N({ id: 'dec1', kind: 'decision', chapterId: 'ch1', text: 'Adam feels accused. What does he do?', choices: [
      C({ id: 'assume', label: '“I was going to do it after the match — I thought you were handling the laundry side.”', nextNodeId: 'b-assume', explanation: 'This defends by revealing a second unspoken assumption: that jobs were already divided in both heads — differently. Assumption-collision is the real topic here.', perspective: 'The newlywed realising two scripts exist', decisionKind: 'context_dependent', setVars: { assumed: true } }),
      C({ id: 'ask', label: '“You’re right, it’s a mess and I didn’t pick it up. Can we talk about how we divide this stuff? I clearly pictured it differently.”', nextNodeId: 'b-ask', explanation: 'Owning his slice and naming the real issue — two unspoken scripts — turns an accusation into a design conversation.', perspective: 'Repair before defence', decisionKind: 'constructive', setVars: { assumed: false } }),
      C({ id: 'counter', label: '“Well you said you’d sort the washing — at your mum’s that’s your job.”', nextNodeId: 'b-assume', explanation: 'Appealing to upbringing as a rulebook ends curiosity. Customs are data to discuss, not verdicts to deploy.', perspective: 'The script-quoter', decisionKind: 'harmful', setVars: { assumed: true } }),
    ] }),
    N({ id: 'b-assume', kind: 'dialogue', chapterId: 'ch1', speaker: 'Maryam', characterKey: 'maryam', expression: 'concerned', text: '“Your job”? Adam, we never actually agreed any of this. I think we both walked in with a film playing.”', nextNodeId: 'ex1' }),
    N({ id: 'b-ask', kind: 'dialogue', chapterId: 'ch1', speaker: 'Maryam', characterKey: 'maryam', expression: 'reflective', text: '“Thank you for saying that out loud. I think I have a film playing too — from my mum’s house.”', nextNodeId: 'ex1' }),
    N({ id: 'ex1', kind: 'explanation', chapterId: 'ch1', text: 'Newlywed friction is usually two unspoken scripts colliding — each spouse’s “normal” from their family of origin. The skill is not winning the script contest; it is making both scripts visible, then designing one together.', nextNodeId: 'act1' }),
    N({ id: 'act1', kind: 'exercise', chapterId: 'ch1', exerciseRef: 'shared-responsibilities', text: 'Skills Lab: Planning shared responsibilities — map the tasks, assign owners, review in two weeks.', nextNodeId: 'ch1-end' }),
    N({ id: 'ch1-end', kind: 'chapter_end', chapterId: 'ch1', text: 'Chapter 1 complete — the scripts are on the table.', nextNodeId: 's2' }),
    N({ id: 's2', kind: 'scene', chapterId: 'ch2', environmentKey: 'kitchen', text: 'Wednesday. A notebook, two mugs, and the full list of house tasks König-style ordinary: bins, bathroom, laundry, admin, cooking, plants, appointments.', nextNodeId: 'd2' }),
    N({ id: 'd2', kind: 'dialogue', chapterId: 'ch2', speaker: 'Adam', characterKey: 'adam', expression: 'happy', text: '“Okay. I actually like this. Kitchen and bins are mine. Bathroom mine too — I’m weirdly proud of that tile grout.”', nextNodeId: 'd3' }),
    N({ id: 'd3', kind: 'dialogue', chapterId: 'ch2', speaker: 'Maryam', characterKey: 'maryam', expression: 'happy', text: '“Laundry and cooking mostly mine, appointments shared. Review in two weeks — if the list stops fitting our actual week, we redraw it.”', nextNodeId: 'dec2' }),
    N({ id: 'dec2', kind: 'decision', chapterId: 'ch2', text: 'Midway through the list, they hit a task neither wants: the monthly paperwork pile. What now?', choices: [
      C({ id: 'assign', label: 'Adam takes paperwork; Maryam takes plants and weekend guests prep. Trade acknowledged out loud.', nextNodeId: 'end-good', explanation: 'Whole-task ownership plus acknowledged trade-offs. Fair beats equal, and visible beats vibes.', perspective: 'The designers', decisionKind: 'constructive', setVars: { mapped: true } }),
      C({ id: 'vague', label: '“We’ll both just keep an eye on it.”', nextNodeId: 'end-vague', explanation: '“Both keep an eye” usually means neither owns it — the pile returns next month with interest.', perspective: 'The hopeful', decisionKind: 'subjective', setVars: { mapped: false } }),
    ] }),
    N({ id: 'end-good', kind: 'narration', chapterId: 'ch2', text: 'The notebook stays on the fridge. Some weeks fit the list; some weeks, honestly, do not — and the review catches it before resentment does.', nextNodeId: 'refl' }),
    N({ id: 'end-vague', kind: 'narration', chapterId: 'ch2', text: 'The pile is “kept an eye on” for exactly one week. Visibility, it turns out, was never the paperwork’s problem — ownership was.', nextNodeId: 'refl' }),
    N({ id: 'refl', kind: 'reflection', chapterId: 'ch2', text: 'Which “normal” did you each bring into your home? Where do your scripts quietly disagree right now?', nextNodeId: 'end' }),
    N({ id: 'end', kind: 'story_end', chapterId: 'ch2', text: 'The Unspoken Expectation — complete. Scripts become design conversations when they are spoken.', nextNodeId: null }),
  ];
  return {
    key: 'the-unspoken-expectation', kind: 'story', title: 'The Unspoken Expectation',
    synopsis: 'Newlyweds Adam and Maryam discover that each arrived with a different, unspoken script for household responsibilities — and learn to design one together.',
    objectives: ['Name two competing household scripts without blame', 'Map tasks visibly with owners and a review date'],
    durationMinutes: 8, coverKey: 'academy/story/unspoken-expectation', environmentKey: 'cozy-living-room',
    characterKeys: ['adam', 'maryam'], chapters: [{ id: 'ch1', title: 'Two films playing' }, { id: 'ch2', title: 'The notebook' }],
    nodes, startNodeId: 's1', sourceIds: ['src-original-editorial', 'quran-30-21'], skillKeys: ['shared-responsibilities'],
    status: 'published', reviewStatus: 'editorial_approved',
  };
}

function flagship2(): StoryDefinition {
  const nodes: StoryNode[] = [
    N({ id: 's1', kind: 'scene', chapterId: 'ch1', environmentKey: 'modern-apartment', text: '6:40pm. Yusuf’s key turns in the lock after a brutal day. Amina has been waiting to tell him about her interview — and can see his face.', nextNodeId: 'd1' }),
    N({ id: 'd1', kind: 'dialogue', chapterId: 'ch1', speaker: 'Yusuf', characterKey: 'yusuf', expression: 'tired', text: '“Hey. Rough day. Can I just sit for ten minutes before we talk about anything?”', nextNodeId: 'dec1' }),
    N({ id: 'dec1', kind: 'decision', chapterId: 'ch1', text: 'Amina was hoping to share her news. What does she do?', choices: [
      C({ id: 'grant', label: 'Give the ten minutes gladly; tea, quiet, then talk.', nextNodeId: 'b-grant', explanation: 'Ten quiet minutes usually restores a person faster than conversation. Sequencing needs is not losing — it is timing.', perspective: 'The spouse who grants space', decisionKind: 'constructive', setVars: { grantedSpace: true } }),
      C({ id: 'newsnow', label: 'Share the interview news immediately — he would want to know.', nextNodeId: 'b-news', explanation: 'Even loving news can land as one more demand on an empty battery. Order matters more than content here.', perspective: 'The spouse waiting to share', decisionKind: 'context_dependent', setVars: { grantedSpace: false } }),
      C({ id: 'cold', label: 'Go quiet and let him feel the disappointment.', nextNodeId: 'b-news', explanation: 'Unspoken disappointment teaches nothing and costs warmth. Name needs kindly instead.', perspective: 'The silent signal', decisionKind: 'harmful', setVars: { grantedSpace: false } }),
    ] }),
    N({ id: 'b-grant', kind: 'dialogue', chapterId: 'ch1', speaker: 'Yusuf', characterKey: 'yusuf', expression: 'reflective', text: '“Thank you. Really. Okay — I’m here. Tell me about your day first.”', nextNodeId: 'ex1' }),
    N({ id: 'b-news', kind: 'dialogue', chapterId: 'ch1', speaker: 'Yusuf', characterKey: 'yusuf', expression: 'concerned', text: '“That’s… great news. I’m sorry, I’m trying to care properly. Give me a minute to land?”', nextNodeId: 'ex1' }),
    N({ id: 'ex1', kind: 'explanation', chapterId: 'ch1', text: 'Support under stress is mostly sequencing: a short reset, then full presence. “My turn later” with a booked moment is generosity, not selfishness — for both people, on alternating days.', nextNodeId: 'ch1-end' }),
    N({ id: 'ch1-end', kind: 'chapter_end', chapterId: 'ch1', text: 'Chapter 1 complete — the evening lands softly.', nextNodeId: 's2' }),
    N({ id: 's2', kind: 'scene', chapterId: 'ch2', environmentKey: 'modern-apartment', text: 'Later. Amina’s interview invite sits on the table next to Yusuf’s work laptop. This time, both are rested enough for the real conversation.', nextNodeId: 'd2' }),
    N({ id: 'd2', kind: 'dialogue', chapterId: 'ch2', speaker: 'Amina', characterKey: 'amina-fintech', expression: 'thoughtful', text: '“If I take this role, my evenings change for a year. I do not want to decide that around you — I want to decide it with you.”', nextNodeId: 'dec2' }),
    N({ id: 'dec2', kind: 'decision', chapterId: 'ch2', text: 'Yusuf wants to support her ambition without quietly resenting the cost. What helps?', choices: [
      C({ id: 'plan', label: '“Let’s map the year: what changes, what you cover, what we protect, and a review date.”', nextNodeId: 'end-plan', explanation: 'Ambition plus logistics plus a review date. Support becomes a plan instead of a mood.', perspective: 'The planner-partner', decisionKind: 'constructive', setVars: { planned: true } }),
      C({ id: 'vagueyes', label: '“Of course, whatever you want!” (with a tight smile)', nextNodeId: 'end-vague', explanation: 'Uncosted yeses store resentment. Honest trade-offs stated early are kinder than cheerful sacrifice.', perspective: 'The over-accommodator', decisionKind: 'subjective', setVars: { planned: false } }),
    ] }),
    N({ id: 'end-plan', kind: 'narration', chapterId: 'ch2', text: 'The year gets a shape: two evenings protected, Sunday admin covered, review in October. Ambition and evenings, both planned.', nextNodeId: 'refl' }),
    N({ id: 'end-vague', kind: 'narration', chapterId: 'ch2', text: 'The tight smile works until February. Untold costs always send their invoice later.', nextNodeId: 'refl' }),
    N({ id: 'refl', kind: 'reflection', chapterId: 'ch2', text: 'When you or your spouse are depleted, what does a good ten minutes look like in your home? Who grants it, and how is it asked for?', nextNodeId: 'end' }),
    N({ id: 'end', kind: 'story_end', chapterId: 'ch2', text: 'A Difficult Day — complete. Rest first, then the real conversation, then a plan you both chose.', nextNodeId: null }),
  ];
  return {
    key: 'a-difficult-day', kind: 'story', title: 'A Difficult Day',
    synopsis: 'Yusuf comes home depleted; Amina has news. The couple learns sequencing support and planning ambitions honestly.',
    objectives: ['Sequence support: reset first, conversation second', 'Turn ambitions into shared plans with review dates'],
    durationMinutes: 7, coverKey: 'academy/story/difficult-day', environmentKey: 'modern-apartment',
    characterKeys: ['yusuf', 'amina-fintech'], chapters: [{ id: 'ch1', title: 'Ten minutes' }, { id: 'ch2', title: 'The real conversation' }],
    nodes, startNodeId: 's1', sourceIds: ['src-original-editorial', 'src-gottman-general'], skillKeys: ['offering-support', 'collaborative-decisions'],
    status: 'published', reviewStatus: 'editorial_approved',
  };
}

function flagship3(): StoryDefinition {
  const nodes: StoryNode[] = [
    N({ id: 's1', kind: 'scene', chapterId: 'ch1', environmentKey: 'finance-workspace', text: 'Saturday morning. An email neither expected: Zayd’s hours are cut for the next quarter. Layla reads it twice before breakfast.', nextNodeId: 'd1' }),
    N({ id: 'd1', kind: 'dialogue', chapterId: 'ch1', speaker: 'Layla', characterKey: 'layla-finance', expression: 'concerned', text: '“Income drops by a third next month. I need an hour to think before we plan — not because I am hiding it. Just… an hour.”', nextNodeId: 'dec1' }),
    N({ id: 'dec1', kind: 'decision', chapterId: 'ch1', text: 'Zayd wants the plan finished this morning. What does he do?', choices: [
      C({ id: 'grant', label: 'Grant the hour. “Tea at eleven, numbers then.”', nextNodeId: 'b-grant', explanation: 'Processing time plus facts beats instant panic or instant denial. The booked time makes the pause safe.', perspective: 'The patient planner', decisionKind: 'constructive', setVars: { processed: true } }),
      C({ id: 'now', label: '“We need the full plan at breakfast. Now.”', nextNodeId: 'b-now', explanation: 'Demanding immediacy rarely produces good plans — or good feelings.', perspective: 'The planner-at-once', decisionKind: 'harmful', setVars: { processed: false } }),
    ] }),
    N({ id: 'b-grant', kind: 'dialogue', chapterId: 'ch1', speaker: 'Zayd', characterKey: 'zayd', expression: 'reflective', text: '“Eleven it is. I’ll put the kettle on and stop catastrophising at the table.”', nextNodeId: 'ex1' }),
    N({ id: 'b-now', kind: 'dialogue', chapterId: 'ch1', speaker: 'Layla', characterKey: 'layla-finance', expression: 'tired', text: '“At breakfast I have feelings, not figures. You will get arithmetic at eleven — or resentment now. Choose.”', nextNodeId: 'ex1' }),
    N({ id: 'ex1', kind: 'explanation', chapterId: 'ch1', text: 'Financial stress feels personal, but it is usually arithmetic plus fear. Name the stress as the adversary, shrink the horizon to essentials together, and protect tenderness while you do it.', nextNodeId: 'act1' }),
    N({ id: 'act1', kind: 'exercise', chapterId: 'ch1', exerciseRef: 'labs:finance', text: 'Financial Harmony Lab: try the budget allocation and emergency-fund calculators with fictional figures.', nextNodeId: 'ch1-end' }),
    N({ id: 'ch1-end', kind: 'chapter_end', chapterId: 'ch1', text: 'Chapter 1 complete — tea at eleven.', nextNodeId: 's2' }),
    N({ id: 's2', kind: 'scene', chapterId: 'ch2', environmentKey: 'finance-workspace', text: 'Eleven o’clock. Laptop, notebook, two mugs. Essentials first: rent, food, transport, obligations. Then the honest middle list.', nextNodeId: 'dec2' }),
    N({ id: 'dec2', kind: 'decision', chapterId: 'ch2', text: 'After essentials, 300 units remain. The sofa fund, the holiday, and the emergency cushion all want it. What does the couple do?', choices: [
      C({ id: 'split', label: 'Protect the emergency cushion first, keep one small joy line, pause the rest with a revisit date.', nextNodeId: 'end-split', explanation: 'Essentials → cushion → small joy → revisit. Sustainable trims outlast total austerity, which usually breaks by month two.', perspective: 'The sustainable pair', decisionKind: 'constructive', setVars: { sustainable: true } }),
      C({ id: 'austerity', label: 'Cut every joy line to zero until income returns.', nextNodeId: 'end-austerity', explanation: 'Total austerity feels virtuous and usually collapses — then guilt spends double. A small planned joy protects the plan.', perspective: 'The austerity pair', decisionKind: 'subjective', setVars: { sustainable: false } }),
    ] }),
    N({ id: 'end-split', kind: 'narration', chapterId: 'ch2', text: 'The quarter is tighter and kinder. The cushion grows slowly; Friday tea stays sacred.', nextNodeId: 'refl' }),
    N({ id: 'end-austerity', kind: 'narration', chapterId: 'ch2', text: 'By week five the austerity cracks — not from weakness, but from a plan with no air in it.', nextNodeId: 'refl' }),
    N({ id: 'refl', kind: 'reflection', chapterId: 'ch2', text: 'In a tight quarter, what is your “one small joy line”? Who in your home needs the processing hour before the plan?', nextNodeId: 'end' }),
    N({ id: 'end', kind: 'story_end', chapterId: 'ch2', text: 'The Unexpected Expense — complete. Face facts together, shrink to essentials, keep a little air.', nextNodeId: null }),
  ];
  return {
    key: 'the-unexpected-expense', kind: 'story', title: 'The Unexpected Expense',
    synopsis: 'A sudden income cut tests Zayd and Layla: processing time, essentials-first budgeting, and a sustainable plan.',
    objectives: ['Grant processing time without avoidance', 'Build an essentials-first plan with a small joy line'],
    durationMinutes: 8, coverKey: 'academy/story/unexpected-expense', environmentKey: 'finance-workspace',
    characterKeys: ['zayd', 'layla-finance'], chapters: [{ id: 'ch1', title: 'The email' }, { id: 'ch2', title: 'Tea at eleven' }],
    nodes, startNodeId: 's1', sourceIds: ['src-original-editorial', 'quran-42-38'], skillKeys: [],
    status: 'published', reviewStatus: 'editorial_approved',
  };
}

function flagship7(): StoryDefinition {
  const nodes: StoryNode[] = [
    N({ id: 's1', kind: 'scene', chapterId: 'ch1', environmentKey: 'ramadan-dining', text: 'First Ramadan as a married couple. Maryam loves long nights of prayer; Adam needs sleep before his early shift. The calendar is already arguing.', nextNodeId: 'd1' }),
    N({ id: 'd1', kind: 'dialogue', chapterId: 'ch1', speaker: 'Maryam', characterKey: 'maryam', expression: 'thoughtful', text: '“I planned us for taraweeh every night. The mosque nights are my favourite part of Ramadan.”', nextNodeId: 'dec1' }),
    N({ id: 'dec1', kind: 'decision', chapterId: 'ch1', text: 'Adam is exhausted at the thought. What does he say?', choices: [
      C({ id: 'honest', label: '“I want those nights too — and I will fall asleep at my desk by Thursday. Can we design weeks I can actually keep?”', nextNodeId: 'b-honest', explanation: 'Honest capacity plus shared desire. Sustainable rhythm beats competitive intensity everyone resents by week two.', perspective: 'The honest newlywed', decisionKind: 'constructive', setVars: { designed: true } }),
      C({ id: 'score', label: '“Fine. We’ll see who manages more nights.”', nextNodeId: 'b-score', explanation: 'Comparison poisons worship and marriage alike. No faith scores — ever.', perspective: 'The scorekeeper', decisionKind: 'harmful', setVars: { designed: false } }),
      C({ id: 'silent', label: 'Agree to everything; dread Thursdays silently.', nextNodeId: 'b-score', explanation: 'Silent agreement stores resentment. Kind honesty at the planning table prevents it.', perspective: 'The silent accommodator', decisionKind: 'subjective', setVars: { designed: false } }),
    ] }),
    N({ id: 'b-honest', kind: 'dialogue', chapterId: 'ch1', speaker: 'Maryam', characterKey: 'maryam', expression: 'happy', text: '“Weekends together, worknights early — and no commentary from either of us. Deal.”', nextNodeId: 'ex1' }),
    N({ id: 'b-score', kind: 'dialogue', chapterId: 'ch1', speaker: 'Maryam', characterKey: 'maryam', expression: 'concerned', text: '“Adam… this is Ramadan, not the league table. What is actually hard for you?”', nextNodeId: 'ex1' }),
    N({ id: 'ex1', kind: 'explanation', chapterId: 'ch1', text: 'Supporting each other’s worship means making space and inviting gently — never comparing, policing or keeping score. Different capacities are data for planning, not verdicts on devotion.', nextNodeId: 'ch1-end' }),
    N({ id: 'ch1-end', kind: 'chapter_end', chapterId: 'ch1', text: 'Chapter 1 complete — weeks designed, no league table.', nextNodeId: 's2' }),
    N({ id: 's2', kind: 'scene', chapterId: 'ch2', environmentKey: 'ramadan-dining', text: 'Week three. The rhythm holds: mosque together on weekends, early nights on workdays, iftar with both families across the month.', nextNodeId: 'd2' }),
    N({ id: 'd2', kind: 'dialogue', chapterId: 'ch2', speaker: 'Adam', characterKey: 'adam', expression: 'reflective', text: '“I slept properly all month and still made every weekend. Is it cheating that Ramadan feels… gentle?”', nextNodeId: 'dec2' }),
    N({ id: 'dec2', kind: 'decision', chapterId: 'ch2', text: 'Maryam smiles. What does she answer?', choices: [
      C({ id: 'gentle', label: '“Gentle is allowed. Sustainable is how it lasts a lifetime.”', nextNodeId: 'end-gentle', explanation: 'Rhythms you can keep beat intensities you perform for a fortnight. Gentleness is a Ramadan value, not a compromise of it.', perspective: 'The rhythm-keeper', decisionKind: 'constructive' }),
      C({ id: 'guilt', label: '“Real Ramadan is harder than this.”', nextNodeId: 'end-guilt', explanation: 'Romanticising hardship confuses intensity with sincerity, and guilt is a poor spiritual coach.', perspective: 'The intensity romantic', decisionKind: 'harmful' }),
    ] }),
    N({ id: 'end-gentle', kind: 'narration', chapterId: 'ch2', text: 'Eid arrives with a kept rhythm and no resentment filed anywhere. The notebook from Chapter 1 comes out again — for next year.', nextNodeId: 'refl' }),
    N({ id: 'end-guilt', kind: 'narration', chapterId: 'ch2', text: 'The comment lands harder than intended. Adam agrees out loud and quietly dreads next Ramadan.', nextNodeId: 'refl' }),
    N({ id: 'refl', kind: 'reflection', chapterId: 'ch2', text: 'Where do your worship rhythms differ — and what shared rhythm could you both actually keep?', nextNodeId: 'end' }),
    N({ id: 'end', kind: 'story_end', chapterId: 'ch2', text: 'Our First Ramadan — complete. Support, never score.', nextNodeId: null }),
  ];
  return {
    key: 'our-first-ramadan', kind: 'story', title: 'Our First Ramadan',
    synopsis: 'Newlyweds Maryam and Adam design Ramadan rhythms both can keep — long nights and early shifts, without comparison.',
    objectives: ['Design sustainable shared worship rhythms', 'Replace comparison with practical support'],
    durationMinutes: 7, coverKey: 'academy/story/first-ramadan', environmentKey: 'ramadan-dining',
    characterKeys: ['adam', 'maryam'], chapters: [{ id: 'ch1', title: 'Two calendars' }, { id: 'ch2', title: 'A gentle month' }],
    nodes, startNodeId: 's1', sourceIds: ['src-original-editorial'], skillKeys: [],
    status: 'published', reviewStatus: 'editorial_approved',
  };
}

// Draft story skeleton: synopsis + objectives + chapter outlines + one playable first chapter.
interface DraftSpec { key: string; title: string; synopsis: string; env: string; chars: [string, string]; opening: string; speaker: string; choices: [string, string, string][] }
function draftStory(spec: DraftSpec): StoryDefinition {
  const nodes: StoryNode[] = [
    N({ id: 's1', kind: 'scene', chapterId: 'ch1', environmentKey: spec.env, text: spec.synopsis, nextNodeId: 'd1' }),
    N({ id: 'd1', kind: 'dialogue', chapterId: 'ch1', speaker: spec.speaker, characterKey: spec.chars[0], expression: 'thoughtful', text: spec.opening, nextNodeId: 'dec1' }),
    N({ id: 'dec1', kind: 'decision', chapterId: 'ch1', text: 'What happens next?', choices: [
      C({ id: 'a', label: spec.choices[0]![0], nextNodeId: 'n-a', explanation: spec.choices[0]![1], perspective: spec.choices[0]![2], decisionKind: 'constructive' }),
      C({ id: 'b', label: spec.choices[1]![0], nextNodeId: 'n-b', explanation: spec.choices[1]![1], perspective: spec.choices[1]![2], decisionKind: 'context_dependent' }),
    ] }),
    N({ id: 'n-a', kind: 'narration', chapterId: 'ch1', text: 'The conversation turns — the rest of this chapter is in development with the full story.', nextNodeId: 'ch1-end' }),
    N({ id: 'n-b', kind: 'narration', chapterId: 'ch1', text: 'A different door opens — the rest of this chapter is in development with the full story.', nextNodeId: 'ch1-end' }),
    N({ id: 'ch1-end', kind: 'chapter_end', chapterId: 'ch1', text: 'First chapter preview complete.', nextNodeId: 'end' }),
    N({ id: 'end', kind: 'story_end', chapterId: 'ch1', text: 'Preview complete — the full story is in development.', nextNodeId: null }),
  ];
  return {
    key: spec.key, kind: 'story', title: spec.title, synopsis: spec.synopsis,
    objectives: ['Explored in the full story (in development)'],
    durationMinutes: 15, coverKey: `academy/story/${spec.key}`, environmentKey: spec.env,
    characterKeys: spec.chars, chapters: [{ id: 'ch1', title: 'Opening' }, { id: 'ch2', title: 'In development' }],
    nodes, startNodeId: 's1', sourceIds: ['src-original-editorial'], skillKeys: [],
    status: 'draft', reviewStatus: 'draft',
  };
}

const DRAFTS: DraftSpec[] = [
  { key: 'when-messages-are-misunderstood', title: 'When Messages Are Misunderstood', synopsis: 'A four-letter text creates a whole evening of imagined tone for Omar and Hana — until a two-second check repairs it.', env: 'home-office', chars: ['omar', 'hana'], speaker: 'Hana', opening: '“Fine.” — Omar, 2:14 pm. Hana has reread it three times.', choices: [['Ask plainly: “Quick check — are we okay?”', 'Checking beats mind-reading, and the question itself is loving.', 'The checker'], ['Reply “OK then.” and wait for the cold evening', 'Cold replies to imagined coldness create the very fight feared.', 'The interpreter']] },
  { key: 'two-different-families', title: 'Two Different Families', synopsis: 'Layla and Karim navigate different cultural traditions and family expectations around Eid and weekly calls.', env: 'family-gathering', chars: ['layla-finance', 'adam'], speaker: 'Layla', opening: '“Both sets of parents expect us for lunch. We have one day and two families.”', choices: [['Plan the split early and tell both families together', 'Early, kind communication prevents the day-of crisis.', 'The planners'], ['Decide whose family matters more', 'Ranking families breeds lasting resentment on both sides.', 'The ranker']] },
  { key: 'the-busy-week', title: 'The Busy Week', synopsis: 'Yusuf and Amina compare crowded calendars and learn that protected time beats leftover time.', env: 'modern-apartment', chars: ['yusuf', 'amina-fintech'], speaker: 'Amina', opening: '“We keep missing each other. Ships passing in the hallway.”', choices: [['Book one protected evening in both calendars', 'Protected time beats leftover time every week it survives.', 'The scheduler'], ['Hope a free moment appears', 'Hope is not a plan when calendars are this full.', 'The hopeful']] },
  { key: 'a-place-to-call-home', title: 'A Place to Call Home', synopsis: 'Adam and Maryam weigh living arrangements, housing priorities and future plans with honesty about trade-offs.', env: 'modern-apartment', chars: ['adam', 'maryam'], speaker: 'Adam', opening: '“Near my work or near your family? I keep going back and forth.”', choices: [['List both lives honestly with a decision date', 'Two-column thinking respects both fears and both hopes.', 'The deliberators'], ['Expect the other to simply follow', 'One-sided relocation seeds years of resentment.', 'The assumed answer']] },
  { key: 'the-long-distance-evening', title: 'The Long-Distance Evening', synopsis: 'Omar (Karachi) and Hana (London) rebuild their call rhythm across seven hours.', env: 'airport-waiting', chars: ['omar', 'hana'], speaker: 'Omar', opening: '“Every call costs one of us sleep. I hate that this is hard.”', choices: [['Two anchor calls weekly plus daily voice notes', 'Anchors plus asynchronous notes respect both clocks.', 'The routine builders'], ['Call whenever possible and hope', 'Opportunistic calls collapse under the first busy week.', 'The improvisers']] },
  { key: 'a-meaningful-apology', title: 'A Meaningful Apology', synopsis: 'After sharp words, Karim learns the difference between a conditional apology and a repairing one. (Fictional disagreement; no abuse depicted as a puzzle.)', env: 'cozy-living-room', chars: ['adam', 'maryam'], speaker: 'Adam', opening: '“I shouldn’t have said that. I’m sorry.” — but the sentence is still loading its excuse.', choices: [['Apologise specifically without “but”, then ask what is needed', 'Ownership plus change is what lands.', 'The apologiser'], ['Explain why she provoked it', 'Context may matter later; in the apology moment it reads as defence.', 'The explainer']] },
  { key: 'supporting-a-dream', title: 'Supporting a Dream', synopsis: 'Safiya considers a career opportunity that reshapes the family year; Ibrahim learns to plan support instead of performing it.', env: 'home-office', chars: ['ibrahim', 'safiya'], speaker: 'Safiya', opening: '“This opportunity changes our evenings for a year. I want your real answer, not the polite one.”', choices: [['Map the year together with a review date', 'Ambition plus logistics beats cheerful vagueness.', 'The planners'], ['“Whatever you want!” (tight smile)', 'Uncosted yeses store resentment.', 'The over-accommodator']] },
  { key: 'becoming-parents', title: 'Becoming Parents', synopsis: 'Ibrahim and Safiya discuss responsibilities, fears and preparation before parenthood — hopes, fears, support networks. No medical advice.', env: 'childrens-playroom', chars: ['ibrahim', 'safiya'], speaker: 'Safiya', opening: '“Before any decisions — what do we each actually hope, and what are we each afraid of?”', choices: [['Write hopes and fears separately, then compare gently', 'Separate writing prevents lobbying and surfaces real fears.', 'The writers'], ['Debate the decision tonight', 'Unprepared debate amplifies fears into positions.', 'The debaters']] },
  { key: 'the-family-gathering', title: 'The Family Gathering', synopsis: 'Hassan and Khadija host three generations and practice warm boundaries for the quieter couple they are becoming.', env: 'family-gathering', chars: ['hassan', 'khadija-elder'], speaker: 'Khadija', opening: '“Full house by Friday. I love it — and I need Sunday quiet. Both are true.”', choices: [['Plan hosting rhythms with a protected quiet evening', 'Generosity and boundaries together make hosting sustainable.', 'The rhythmers'], ['Agree to everything and recover alone for a week', 'Unbounded hosting bills the couple afterwards.', 'The over-hosts']] },
  { key: 'a-quiet-moment', title: 'A Quiet Moment', synopsis: 'Fatimah needs an evening of space; Yusuf reads distance as rejection — until the need is named with a return time.', env: 'evening-balcony', chars: ['amina-fintech', 'yusuf'], speaker: 'Amina', opening: '“It isn’t about you. I am running on empty.”', choices: [['Name the need kindly with a warm return time', 'A named, time-bound need reads as care, not rejection.', 'The namer'], ['Apologise for needing space and stay', 'Sleepwalking through togetherness helps neither person.', 'The accommodator']] },
  { key: 'the-savings-goal', title: 'The Savings Goal', synopsis: 'Zayd loves spreadsheets; Layla loves generosity. They build a saving rhythm that holds both.', env: 'finance-workspace', chars: ['zayd', 'layla-finance'], speaker: 'Zayd', opening: '“The cushion is the goal. Everything else is… negotiable?”', choices: [['Cushion first, small joy line, revisit date', 'Sustainable trims outlast total austerity.', 'The sustainable pair'], ['Zero joy until the target hits', 'Plans with no air in them crack.', 'The austerity pair']] },
  { key: 'a-new-beginning', title: 'A New Beginning', synopsis: 'Relocation scatters routines; Hassan and Khadija rebuild neighbourhood, rhythm and meaning in a new city.', env: 'traditional-courtyard', chars: ['hassan', 'khadija-elder'], speaker: 'Hassan', opening: '“Thirty years of neighbours in that street. How do we start again at our age?”', choices: [['Build small anchors first: walks, one community, weekly calls home', 'New roots grow from small repeated anchors.', 'The anchor builders'], ['Wait until it feels like home', 'Home rarely arrives unbuilt.', 'The waiters']] },
  { key: 'small-acts-of-kindness', title: 'Small Acts of Kindness', synopsis: 'A week of ordinary kindnesses between Ibrahim and Safiya — noticed effort, specific thanks, tiny repairs.', env: 'kitchen', chars: ['ibrahim', 'safiya'], speaker: 'Ibrahim', opening: '“You covered the nursery run without being asked. I noticed. Thank you.”', choices: [['Name the act and its effect, specifically', 'Specific appreciation teaches what to repeat.', 'The noticers'], ['Keep a mental score for later', 'Scorekeeping archives instead of appreciating.', 'The archivists']] },
  { key: 'growing-together', title: 'Growing Together', synopsis: 'Yusuf and Amina revisit shared values and personal goals on their anniversary — design, not audit.', env: 'park', chars: ['yusuf', 'amina-fintech'], speaker: 'Amina', opening: '“Five years. Same values? New ones? Let’s look without flinching.”', choices: [['Write values separately, then design the year together', 'Shared review beats unilateral verdicts.', 'The designers'], ['Grade last year first', 'Audits breed defensiveness; design breeds plans.', 'The auditors']] },
  { key: 'the-difficult-conversation', title: 'The Difficult Conversation', synopsis: 'A fictional couple prepares — timing, facts, feelings, request — for the talk they have been avoiding. (Ordinary communication practice; not a safety situation.)', env: 'study-room', chars: ['adam', 'maryam'], speaker: 'Maryam', opening: '“Not at midnight. Tomorrow after dinner, twenty minutes, both rested. Agreed?”', choices: [['Book it kindly and prepare one clear request', 'A booked time honours the topic and the moment.', 'The bookers'], ['Start now, exhausted, door open', 'Depleted talks rarely end well or accurately.', 'The right-now pair']] },
  { key: 'a-lifetime-of-memories', title: 'A Lifetime of Memories', synopsis: 'Hassan and Khadija walk the neighbourhood of 38 years, trading stories and choosing what the next chapter holds.', env: 'sunset-seaside', chars: ['hassan', 'khadija-elder'], speaker: 'Khadija', opening: '“That bench. Our first arguing-about-nothing spot. We were so serious.”', choices: [['Tell the stories, then choose one new ritual for this season', 'Memory honoured plus a new anchor = continuity with growth.', 'The rememberers'], ['Only look backwards', 'Nostalgia without a next step quietly stalls.', 'The backwards-looking']] },
];

export const STORIES: StoryDefinition[] = [flagship1(), flagship2(), flagship3(), flagship7(), ...DRAFTS.map(draftStory)];

// ---- Conversation Simulator (§16–17) ------------------------------------------------------------------------------------

interface SimSpec { key: string; category: string; title: string; skill: string; chars: [string, string]; opening: string; choices: [string, string, string, StoryChoice['decisionKind']][]; reaction: string; summary: string }
function simulation(spec: SimSpec): StoryDefinition {
  const nodes: StoryNode[] = [
    N({ id: 's1', kind: 'scene', chapterId: 'sim', environmentKey: 'cozy-living-room', text: `Conversation practice — ${spec.category}. The other speaker is a fictional character (not your spouse, and not a prediction of anyone).`, nextNodeId: 'd1' }),
    N({ id: 'd1', kind: 'dialogue', chapterId: 'sim', speaker: spec.chars[1], characterKey: spec.chars[1].toLowerCase().replaceAll(' ', '-'), expression: 'thoughtful', text: spec.opening, nextNodeId: 'dec1' }),
    N({ id: 'dec1', kind: 'decision', chapterId: 'sim', text: 'Choose a response to practise:', choices: spec.choices.map(([label, explanation, perspective, kind], i) => C({ id: `c${i + 1}`, label, nextNodeId: `r${i + 1}`, explanation, perspective, decisionKind: kind })) }),
    ...spec.choices.map((_, i) => N({ id: `r${i + 1}`, kind: 'dialogue', chapterId: 'sim', speaker: spec.chars[1], characterKey: spec.chars[1].toLowerCase().replaceAll(' ', '-'), expression: 'reflective', text: spec.reaction, nextNodeId: 'sum' })),
    N({ id: 'sum', kind: 'explanation', chapterId: 'sim', text: spec.summary, nextNodeId: 'refl' }),
    N({ id: 'refl', kind: 'reflection', chapterId: 'sim', text: 'What would you actually say — in your own words — to the real person in your life? (Private; never sent anywhere.)', nextNodeId: 'end' }),
    N({ id: 'end', kind: 'story_end', chapterId: 'sim', text: `Simulation complete — skill practised: ${spec.skill}. Try another response to explore alternatives.`, nextNodeId: null }),
  ];
  const charKeyFor = (name: string) => CHAR_KEY_BY_NAME[name] ?? name.toLowerCase();
  nodes[1] = { ...nodes[1]!, characterKey: charKeyFor(spec.chars[1]) };
  for (const n of nodes) if (n.kind === 'dialogue' && n.speaker) n.characterKey = charKeyFor(n.speaker);
  return {
    key: spec.key, kind: 'simulation', category: spec.category, title: spec.title,
    synopsis: `Practise ${spec.skill.toLowerCase()} with a fictional character.`, objectives: [`Practise: ${spec.skill}`],
    durationMinutes: 4, coverKey: `academy/sim/${spec.key}`, environmentKey: 'cozy-living-room',
    characterKeys: spec.chars.map(charKeyFor), chapters: [{ id: 'sim', title: spec.title }],
    nodes, startNodeId: 's1', sourceIds: ['src-original-editorial'], skillKeys: [spec.skill],
    status: 'published', reviewStatus: 'editorial_approved',
  };
}

const CHAR_KEY_BY_NAME: Record<string, string> = {
  Adam: 'adam', Maryam: 'maryam', Yusuf: 'yusuf', Amina: 'amina-fintech', Ibrahim: 'ibrahim', Safiya: 'safiya',
  Omar: 'omar', Hana: 'hana', Zayd: 'zayd', Layla: 'layla-finance', Hassan: 'hassan', Khadija: 'khadija-elder',
};

const SIMS: SimSpec[] = [
  { key: 'sim-active-listening', category: 'Active listening', title: 'Practice: listening first', skill: 'active-listening', chars: ['Adam', 'Maryam'], opening: '“I carried the house admin in my head all week and I am so tired of being the only one who notices.”', choices: [['“Just make a list and stop stressing.”', 'Practical, but it skips the feeling. She wants to be heard before she wants a system.', 'The fixer', 'subjective'], ['“You sound worn out from carrying it alone. What has been heaviest?”', 'Reflects feeling + fact and invites more. Listening first, solutions second.', 'The listener', 'constructive'], ['“I help plenty, actually.”', 'Defence closes the door she just opened.', 'The defender', 'harmful']], reaction: '“Thank you for hearing that. The appointments list is the heaviest part, honestly.”', summary: 'Skill: reflect the feeling and the fact before responding. Replay and try the other branches — no penalties.' },
  { key: 'sim-appreciation', category: 'Expressing appreciation', title: 'Practice: specific appreciation', skill: 'giving-appreciation', chars: ['Ibrahim', 'Safiya'], opening: '“You covered the nursery run this morning without being asked. I noticed.”', choices: [['“You’re welcome.” (change subject)', 'Graceful receipt completes the exchange — brevity is fine here.', 'The receiver', 'subjective'], ['Say nothing and let it pass', 'Unreceived appreciation quietly stops being offered.', 'The passer', 'harmful'], ['“It meant I could finish my call rested. Thank you for seeing that.”', 'Naming the effect completes the loop and teaches repetition.', 'The completer', 'constructive']], reaction: '“Then I’ll keep doing mornings. It helps knowing it lands.”', summary: 'Skill: appreciation = specific act + effect + meaning. Receiving gracefully matters too.' },
  { key: 'sim-household', category: 'Discussing household responsibilities', title: 'Practice: dividing the housework', skill: 'shared-responsibilities', chars: ['Hassan', 'Khadija'], opening: '“The house eats our weekends. Every Saturday is catch-up, not rest.”', choices: [['“You are hopeless at noticing.”', 'Labels trigger defence; ownership language starts design.', 'The labeller', 'harmful'], ['“Let’s list every recurring task and assign owners, then review in two weeks.”', 'Visibility + ownership + review. The system carries what goodwill forgets.', 'The mapper', 'constructive'], ['“We’ll both keep an eye on it.”', '“Both eyes” usually means neither owns it.', 'The hopeful', 'subjective']], reaction: '“List first, then. Saturday rest stays protected in the plan.”', summary: 'Skill: map tasks, own whole domains, review monthly. Fair beats equal.' },
  { key: 'sim-finances', category: 'Discussing finances', title: 'Practice: the money conversation', skill: 'collaborative-decisions', chars: ['Zayd', 'Layla'], opening: '“The car repair is 300. The savings goal says wait. My head says both.”', choices: [['“We just won’t repair it.” (unilateral)', 'Unilateral money calls store resentment, however frugal.', 'The unilateral', 'harmful'], ['“Essentials first, then decide: repair now from cushion, rebuild cushion by month-end?”', 'Sequenced trade-offs with a rebuild date. Finance as a team sport.', 'The sequencer', 'constructive'], ['Avoid the topic until the car forces it', 'Deferred money talks return with interest.', 'The avoider', 'subjective']], reaction: '“Repair now, cushion rebuild by month-end, and we write it down. Deal.”', summary: 'Skill: essentials → cushion → joy, with dates. Try the Financial Lab calculators after this.' },
  { key: 'sim-boundaries', category: 'Expressing personal boundaries', title: 'Practice: stating a boundary kindly', skill: 'respecting-boundaries', chars: ['Yusuf', 'Amina'], opening: '“Your family calls every evening at nine. I love them — and I need two quiet evenings a week.”', choices: [['“Your family is too much. Enough.”', 'Attacking people instead of rhythms creates enemies, not boundaries.', 'The attacker', 'harmful'], ['“I love our family evenings — and I need Sundays quiet just for us. Can we protect that?”', 'Warmth + limit + shared rhythm. Boundaries stated kindly are care.', 'The boundary-setter', 'constructive'], ['“Fine. Whatever.” (seething)', 'Silent agreement is not a boundary; it stores resentment.', 'The accommodator', 'subjective']], reaction: '“Quiet Sundays, full-hearted Fridays. I can present that as ours.”', summary: 'Skill: state limits early, kindly, as shared rhythms — “we decided together”.' },
  { key: 'sim-stressed-spouse', category: 'Supporting a stressed spouse', title: 'Practice: supporting under stress', skill: 'offering-support', chars: ['Amina', 'Yusuf'], opening: '“Rough day. Ten quiet minutes before we talk about anything — please.”', choices: [['“But I need to tell you my news NOW.”', 'Two needs, one minute: the reset restores more than the demand.', 'The demander', 'harmful'], ['Tea, ten quiet minutes, then “I’m here — how was it?”', 'Honours the stated need, then opens the door. Sequenced support.', 'The supporter', 'constructive'], ['“You should just quit that job.”', 'Big solutions before listening feel like dismissal.', 'The fixer', 'subjective']], reaction: '“Thank you. Okay — I’m here. Tell me about your day first.”', summary: 'Skill: presence before solutions. Support is sequenced kindness.' },
  { key: 'sim-clarify', category: 'Clarifying misunderstandings', title: 'Practice: checking before concluding', skill: 'clarifying-misunderstandings', chars: ['Hana', 'Omar'], opening: '“Fine.” (Omar’s text, sent between meetings, read three times by Hana.)', choices: [['Reply “OK then.” and wait for the cold evening', 'Cold replies to imagined coldness create the feared fight.', 'The interpreter', 'harmful'], ['“Quick check — are we okay? Your text felt short.”', 'Owns the feeling, asks directly, easy to answer honestly.', 'The checker', 'constructive'], ['Wait three days, then prosecute the text', 'Delayed prosecution rarely lands; same-moment checking does.', 'The prosecutor', 'subjective']], reaction: '“Sorry! All good, love. Talk at home — meeting stupidly ran long.”', summary: 'Skill: check assumptions with one kind question. Short text usually means busy.' },
  { key: 'sim-apology', category: 'Making an apology', title: 'Practice: apologising well', skill: 'making-apology', chars: ['Adam', 'Maryam'], opening: '“I shouldn’t have said that.” (Adam, after calling her dramatic mid-argument.)', choices: [['“Sorry if you felt hurt.”', 'Conditional apologies apologise for her reaction, not his words.', 'The conditional', 'harmful'], ['“I’m sorry I called you dramatic. You deserved to be heard. I’ll pause next time.”', 'Specific, unqualified, with changed behaviour attached.', 'The repairer', 'constructive'], ['Flowers, no words', 'Gestures without ownership leave the wound unaddressed.', 'The gifter', 'subjective']], reaction: '“What I needed was to be heard, not labelled. Thank you for naming it.”', summary: 'Skill: name it, drop the “but”, change visibly.' },
  { key: 'sim-career', category: 'Discussing career plans', title: 'Practice: ambitions and shared plans', skill: 'collaborative-decisions', chars: ['Safiya', 'Ibrahim'], opening: '“This role changes my evenings for a year. I want your real answer, not the polite one.”', choices: [['“Whatever you want!” (tight smile)', 'Uncosted yeses store resentment. Honest trade-offs are kinder.', 'The over-accommodator', 'subjective'], ['“Let’s map the year: changes, cover, protected evenings, review date.”', 'Ambition plus logistics plus review. Support becomes a plan.', 'The planner', 'constructive'], ['“Family comes first — drop it.”', 'Dismissal without discussion teaches concealment.', 'The vetoer', 'harmful']], reaction: '“Map it with me then. October review, honest numbers.”', summary: 'Skill: turn ambitions into shared plans with costs named early.' },
  { key: 'sim-routines', category: 'Planning family routines', title: 'Practice: designing the week', skill: 'shared-responsibilities', chars: ['Khadija', 'Hassan'], opening: '“Our weeks are soup. Everything is urgent, nothing is chosen.”', choices: [['Add more plans to fix the chaos', 'More plans are not a rhythm; anchors are.', 'The adder', 'subjective'], ['Choose three anchor routines and protect one quiet evening', 'Few, beloved, revisable beats many and brittle.', 'The designer', 'constructive'], ['Surrender to the week entirely', 'Unchosen weeks still choose for you — badly.', 'The surrenderer', 'harmful']], reaction: '“Three anchors. Walks, tea, Friday family. The rest can be soup.”', summary: 'Skill: anchor routines to existing moments; review monthly.' },
  { key: 'sim-expectations', category: 'Discussing different expectations', title: 'Practice: two scripts, one home', skill: 'shared-responsibilities', chars: ['Maryam', 'Adam'], opening: '“We never agreed any of this dividing-house stuff. I think we each brought a film.”', choices: [['“At my mum’s, wives do X.” (script as verdict)', 'Customs are discussion data, not verdicts to deploy.', 'The script-quoter', 'harmful'], ['“What did ‘normal’ look like in your house? Let’s compare films, then design ours.”', 'Making both scripts visible turns friction into design.', 'The designer', 'constructive'], ['Keep score for later evidence', 'Archives grievances instead of solving mornings.', 'The archivist', 'subjective']], reaction: '“Films compared. Notebook on the fridge. Review in two weeks.”', summary: 'Skill: surface both scripts, then design one together.' },
  { key: 'sim-difficult-conversation', category: 'Preparing for a difficult conversation', title: 'Practice: preparing the talk', skill: 'conversation-timing', chars: ['Layla', 'Zayd'], opening: '“Not at midnight. Tomorrow after dinner, twenty minutes. I’ll bring the numbers, you bring your worries.”', choices: [['Start now, everyone exhausted, door open', 'Depleted talks rarely end well or accurately.', 'The right-nower', 'harmful'], ['Book it, rest tonight, arrive with facts–feelings–request', 'A booked time honours the topic and both nervous systems.', 'The preparer', 'constructive'], ['Drop hints for a week instead', 'Hints test mind-reading; clarity is fairer.', 'The hinter', 'subjective']], reaction: '“Tomorrow, rested, numbers ready. Thank you for booking it.”', summary: 'Skill: timing is part of kindness — facts, feelings, request, at a chosen hour.' },
];

export const SIMULATIONS: StoryDefinition[] = SIMS.map(simulation);
export const storyByKey = (key: string): StoryDefinition | undefined => [...STORIES, ...SIMULATIONS].find((s) => s.key === key);
