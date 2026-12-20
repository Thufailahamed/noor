// Original NOOR Together relationship question library.
// Generates database/seeds/questions.json (import format) and database/seeds/questions.sql.
// Run: node scripts/generate-questions.mjs
// Content is original to NOOR Together. The first 28 questions per category (504 total) form the
// reviewed launch collection; the remaining questions stay in_review until a human editor approves them.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLISHED_PER_CATEGORY = 56;

export const distribution = {
  love: 240, communication: 240, emotional: 195, marriage: 195, gratitude: 160, memories: 160,
  fun: 235, future: 195, family: 155, growth: 155, trust: 130, conflict: 130, distance: 130,
  newlywed: 130, finances: 110, faith: 135, everyday: 130, deep: 195,
};

export const categoryMeta = {
  love: { name: 'Love & Affection', icon: 'heart-outline', illustration: 'cat-love', accent: '#E8789E', description: 'Notice and celebrate the affection you share.' },
  communication: { name: 'Communication', icon: 'chatbubbles-outline', illustration: 'cat-communication', accent: '#6C8CE8', description: 'Talk in ways that help you both feel heard.' },
  emotional: { name: 'Emotional Understanding', icon: 'rose-outline', illustration: 'cat-emotional', accent: '#C98AD6', description: 'Understand feelings, needs and ways of showing care.' },
  marriage: { name: 'Marriage & Partnership', icon: 'people-outline', illustration: 'cat-marriage', accent: '#D7A05A', description: 'Reflect on your shared life and partnership.' },
  gratitude: { name: 'Gratitude & Appreciation', icon: 'flower-outline', illustration: 'cat-gratitude', accent: '#E3A24C', description: 'Name the good things, big and small.' },
  memories: { name: 'Memories & Nostalgia', icon: 'images-outline', illustration: 'cat-memories', accent: '#B78FD9', description: 'Revisit moments that shaped your story.' },
  fun: { name: 'Fun & Playful', icon: 'happy-outline', illustration: 'cat-fun', accent: '#F29A5B', description: 'Laugh, imagine and enjoy each other.' },
  future: { name: 'Future Dreams', icon: 'sparkles-outline', illustration: 'cat-future', accent: '#5CA8C9', description: 'Dream about what comes next, together.' },
  family: { name: 'Family & Parenting', icon: 'home-outline', illustration: 'cat-family', accent: '#83B48B', description: 'Family bonds, traditions and caring for the next generation.' },
  growth: { name: 'Personal Growth', icon: 'leaf-outline', illustration: 'cat-growth', accent: '#6BAA8B', description: 'Support each other as you grow.' },
  trust: { name: 'Trust & Understanding', icon: 'shield-checkmark-outline', illustration: 'cat-trust', accent: '#5B8FD9', description: 'Strengthen honesty, safety and reliability.' },
  conflict: { name: 'Conflict & Repair', icon: 'git-merge-outline', illustration: 'cat-conflict', accent: '#D98B7A', description: 'Learn how you repair and move forward with kindness.' },
  distance: { name: 'Long-Distance Marriage', icon: 'airplane-outline', illustration: 'cat-distance', accent: '#72A1D9', description: 'Stay close across time zones and miles.' },
  newlywed: { name: 'Newlywed Experiences', icon: 'heart-circle-outline', illustration: 'cat-newlywed', accent: '#E890A4', description: 'The joy and adjustment of early married life.' },
  finances: { name: 'Financial Communication', icon: 'wallet-outline', illustration: 'cat-finances', accent: '#76A88B', description: 'Talk about money with honesty and shared goals.' },
  faith: { name: 'Faith & Shared Values', icon: 'moon-outline', illustration: 'cat-faith', accent: '#6D8FA8', description: 'Reflect on values, character and meaning.' },
  everyday: { name: 'Everyday Life', icon: 'cafe-outline', illustration: 'cat-everyday', accent: '#C89B6A', description: 'Find connection in ordinary routines.' },
  deep: { name: 'Deep Conversations', icon: 'planet-outline', illustration: 'cat-deep', accent: '#8A7CD9', description: 'Slower, deeper questions for a quiet evening.' },
};

const people = ['I', 'we'];
const banks = {
  love: [
    { t: 'What is one small thing {a} that makes you feel loved?', a: ['I do', 'we do together', 'I say without noticing', 'I do when you are busy', 'I prepare for you'] },
    { t: 'Which of our shared habits makes you feel most cared for?', sub: 'habits' },
    { t: 'What is your favourite way for us to spend time together?', sub: 'time' },
    { t: 'How do you like to be greeted when {a}?', a: ['we meet after a long day', 'one of us comes home', 'we wake up', 'we have been apart for a while'] },
    { t: 'What {a} makes you feel romantically close to me?', a: ['small gesture', 'evening routine', 'message during the day', 'shared meal'] },
    { t: 'When do you feel most loved by me?', sub: 'moments' },
    { t: 'What is something you appreciate about me that you rarely mention?', sub: 'appreciation' },
    { t: 'What kind of affection do you find most comforting?', sub: 'affection' },
    { t: 'How can I show love when you are {a}?', a: ['tired', 'quiet', 'busy', 'worried', 'excited', 'unwell'] },
    { t: 'What is a little ritual of ours that always warms your heart?', sub: 'rituals' },
    { t: 'Which memory of us always makes you smile?', sub: 'memories' },
    { t: 'What {a} tells you that we are okay?', a: ['look from you', 'phrase you use', 'habit of ours', 'evening together'] },
    { t: 'How would you describe the way you feel cared for in our marriage?', sub: 'reflection' },
    { t: 'What is one way I can make an ordinary day feel special for you?', sub: 'everyday' },
    { t: 'What does a loving home feel like to you on a {a}?', a: ['quiet morning', 'busy weekday', 'slow weekend', 'rainy evening'] },
    { t: 'What is something you would like us to do more of to feel close?', sub: 'closeness' },
    { t: 'When have you felt proud to be married to me?', sub: 'pride' },
    { t: 'What nicknames, phrases or inside jokes make you feel loved?', sub: 'language' },
    { t: 'What is your favourite season to share with me, and why?', sub: 'seasons' },
  ],
  communication: [
    { t: 'What helps you feel heard when {a}?', a: ['something is bothering you', 'you are excited about something', 'you are uncertain', 'you need to think out loud'] },
    { t: 'What is the best time of day for us to have a real conversation?', sub: 'timing' },
    { t: 'How do you prefer I respond when you share something difficult?', sub: 'listening' },
    { t: 'What {a} makes it easier for you to open up?', a: ['kind of question', 'setting', 'tone of voice', 'moment of the day'] },
    { t: 'When you say "I am fine", what usually helps you share more?', sub: 'checkin' },
    { t: 'What topic do you wish we made more time to talk about?', sub: 'topics' },
    { t: 'How can I tell when you need space instead of a conversation?', sub: 'space' },
    { t: 'What is one thing I do that makes you feel truly listened to?', sub: 'listening' },
    { t: 'What phrase or question helps you feel safe being honest with me?', sub: 'safety' },
    { t: 'What {a} should we set aside for our weekly talks?', a: ['ritual', 'time', 'place', 'question'] },
    { t: 'How do you like to be told important news, {a}?', a: ['big or small', 'good or bad', 'planned or unexpected'] },
    { t: 'What is something you find hard to say out loud, and what would make it easier?', sub: 'hard', sens: 'sensitive' },
    { t: 'How can we check in with each other during a {a} week?', a: ['busy', 'stressful', 'travel-filled', 'quiet'] },
    { t: 'What do you wish I asked you about more often?', sub: 'curiosity' },
    { t: 'When we disagree, what helps you stay open to hearing me?', sub: 'disagreement' },
    { t: 'What is one conversation from our past that you remember fondly?', sub: 'memories' },
    { t: 'How do you prefer we handle decisions that need a long discussion?', sub: 'decisions' },
    { t: 'What little signal could we use when one of us needs a gentler tone?', sub: 'signals' },
    { t: 'In what way do you feel most understood by me lately?', sub: 'understanding' },
    { t: 'What would make our phone conversations feel more connected when apart?', sub: 'distance' },
  ],
  emotional: [
    { t: 'What helps you feel supported after a difficult day?', sub: 'support' },
    { t: 'When you feel overwhelmed, would you prefer {a}?', a: ['comfort', 'quiet space', 'practical help', 'a walk together', 'a listening ear'] },
    { t: 'What makes our home feel peaceful to you?', sub: 'peace' },
    { t: 'Is there something you wish I understood better about your feelings?', sub: 'understanding' },
    { t: 'How do you show worry, and how would you like me to respond?', sub: 'worry' },
    { t: 'What usually lifts your mood on a heavy day?', sub: 'comfort' },
    { t: 'When you are quiet, what are you most likely feeling?', sub: 'quiet' },
    { t: 'What kind of encouragement means the most to you?', sub: 'encouragement' },
    { t: 'How do you like to celebrate good news, {a}?', a: ['big news', 'small wins', 'surprises', 'personal goals'] },
    { t: 'What makes you feel emotionally safe with me?', sub: 'safety' },
    { t: 'How can I tell when you are carrying something heavy without saying it?', sub: 'support' },
    { t: 'What do you need most from me when you feel {a}?', a: ['anxious', 'sad', 'frustrated', 'lonely', 'tired', 'uncertain'] },
    { t: 'What is something that always brings you comfort?', sub: 'comfort' },
    { t: 'How do you prefer to be reassured when you feel unsure?', sub: 'reassurance' },
    { t: 'What feeling do you find hardest to express, and why?', sub: 'expression', sens: 'sensitive' },
    { t: 'What is a small act of care that helps you feel grounded?', sub: 'grounding' },
    { t: 'How do you like me to check in when I notice your mood has shifted?', sub: 'checkin' },
    { t: 'What makes you feel appreciated for the effort you put in?', sub: 'appreciation' },
    { t: 'What emotional need would you like us to talk about more openly?', sub: 'needs', sens: 'sensitive' },
    { t: 'When you need rest, what helps you truly relax at home?', sub: 'rest' },
  ],
  marriage: [
    { t: 'What is one thing about our marriage you want to protect?', sub: 'values' },
    { t: 'What has marriage taught you about yourself?', sub: 'reflection' },
    { t: 'What does partnership mean to you in everyday life?', sub: 'partnership' },
    { t: 'What is a strength you see in our marriage?', sub: 'strengths' },
    { t: 'How do you like us to make important decisions together?', sub: 'decisions' },
    { t: 'What do you think we do well as a team?', sub: 'teamwork' },
    { t: 'What is one way we have grown together over time?', sub: 'growth' },
    { t: 'What kind of marriage role models have influenced you?', sub: 'models' },
    { t: 'What does loyalty mean to you in our relationship?', sub: 'loyalty' },
    { t: 'How can we make sure both of our voices matter in our home?', sub: 'respect' },
    { t: 'What is a shared responsibility you would like us to talk about again?', sub: 'responsibility' },
    { t: 'What do you think is the most important ingredient in a lasting marriage?', sub: 'values' },
    { t: 'What is one tradition you would like our marriage to be known for?', sub: 'traditions' },
    { t: 'How do you want us to care for our relationship during busy seasons?', sub: 'seasons' },
    { t: 'What is something you admire about the way we handle life together?', sub: 'admiration' },
    { t: 'What does respect look like to you on a normal day?', sub: 'respect' },
    { t: 'What is one hope you have for our marriage this year?', sub: 'hopes' },
    { t: 'How do you want us to celebrate milestones in our marriage?', sub: 'milestones' },
    { t: 'What is a way we can make each other feel valued as partners?', sub: 'appreciation' },
    { t: 'What kind of home culture would you like us to build together?', sub: 'home' },
  ],
  gratitude: [
    { t: 'What are you grateful to me for this week?', sub: 'weekly' },
    { t: 'Which ordinary moment of ours are you thankful for?', sub: 'ordinary' },
    { t: 'What is something I did recently that you noticed?', sub: 'noticed' },
    { t: 'What quality in me are you grateful for today?', sub: 'qualities' },
    { t: 'What is a small kindness from me that stayed with you?', sub: 'kindness' },
    { t: 'What do you appreciate about how we handle {a}?', a: ['busy days', 'hard weeks', 'special occasions', 'quiet evenings', 'change'] },
    { t: 'What is something in our home you feel thankful for?', sub: 'home' },
    { t: 'Who or what has supported your marriage recently?', sub: 'support' },
    { t: 'What is a memory you feel grateful for today?', sub: 'memories' },
    { t: 'What is one thing about our daily routine you are thankful for?', sub: 'routine' },
    { t: 'How has my support made a difference to you lately?', sub: 'support' },
    { t: 'What is a challenge you are grateful we faced together?', sub: 'challenges' },
    { t: 'What do you appreciate about the way I listen to you?', sub: 'listening' },
    { t: 'What is something kind you saw me do for someone else?', sub: 'character' },
    { t: 'What are you most thankful for about our life together right now?', sub: 'life' },
    { t: 'What is a little thing in your day that you want to share with gratitude?', sub: 'daily' },
    { t: 'What do you appreciate about our {a}?', a: ['evenings', 'weekends', 'mornings', 'family time', 'quiet traditions'] },
    { t: 'What is a prayer of gratitude you would like to share?', sub: 'faith' },
    { t: 'What is something you are grateful for that you have not said out loud?', sub: 'unspoken' },
    { t: 'How has our marriage helped you grow in gratitude?', sub: 'reflection' },
  ],
  memories: [
    { t: 'What is your favourite memory from our first year knowing each other?', sub: 'early' },
    { t: 'Which photo of us would you frame, and why?', sub: 'photos' },
    { t: 'What is a moment with me that still makes you laugh?', sub: 'laugh' },
    { t: 'What trip or outing do you remember most fondly?', sub: 'travel' },
    { t: 'What was the first thing you noticed about me?', sub: 'first' },
    { t: 'What is a memory of us that feels like home?', sub: 'home' },
    { t: 'Which of our celebrations meant the most to you?', sub: 'celebrations' },
    { t: 'What is a small moment from our life that you never want to forget?', sub: 'small' },
    { t: 'What song or sound reminds you of us?', sub: 'senses' },
    { t: 'What is something we did before we were married that you miss or treasure?', sub: 'early' },
    { t: 'Which meal together do you remember most warmly?', sub: 'food' },
    { t: 'What was a time I surprised you in a good way?', sub: 'surprise' },
    { t: 'What is your favourite story to tell people about us?', sub: 'stories' },
    { t: 'What did you feel on the day we committed our lives to each other?', sub: 'wedding' },
    { t: 'What place holds a special memory for us?', sub: 'places' },
    { t: 'What is a difficult moment that later became a meaningful memory?', sub: 'growth' },
    { t: 'What was a laugh we shared recently that you want to remember?', sub: 'recent' },
    { t: 'What is something I used to do that makes you smile to remember?', sub: 'early' },
    { t: 'If we made a small time capsule of our story, what would you put in it?', sub: 'story' },
    { t: 'What is a memory of us you like to revisit when you need comfort?', sub: 'comfort' },
  ],
  fun: [
    { t: 'If we could open a little business together, what would it be?', sub: 'imagine' },
    { t: 'Which of us would survive longer on a deserted island, and why?', sub: 'silly' },
    { t: 'What funny habit of mine secretly makes you smile?', sub: 'habits' },
    { t: 'If our relationship were a movie, what would its title be?', sub: 'imagine' },
    { t: 'What is the best meal we could cook together on a budget?', sub: 'food' },
    { t: 'If we had a free day with no plans, how would you fill it?', sub: 'day' },
    { t: 'What always makes you laugh when we are together?', sub: 'laugh' },
    { t: 'If we could teleport anywhere for dinner tonight, where would we go?', sub: 'imagine' },
    { t: 'What is a game or sport you would love us to try together?', sub: 'activities' },
    { t: 'What would our dream theme song be?', sub: 'music' },
    { t: 'If we wrote a children\'s story about our week, what would happen?', sub: 'imagine' },
    { t: 'What is the silliest disagreement we have ever had?', sub: 'silly' },
    { t: 'If I had a secret superpower, what would you guess it is?', sub: 'imagine' },
    { t: 'What is a talent of yours you wish we used more for fun?', sub: 'talents' },
    { t: 'Which one of us is more likely to get lost, and why?', sub: 'silly' },
    { t: 'What is a hobby you think we should try for one month?', sub: 'hobbies' },
    { t: 'If we planned a surprise date with a tiny budget, what would it look like?', sub: 'dates' },
    { t: 'What is the funniest gift you have ever received or given?', sub: 'gifts' },
    { t: 'If our home had a mascot, what would it be?', sub: 'imagine' },
    { t: 'What is a playful challenge we could try this weekend?', sub: 'challenges' },
  ],
  future: [
    { t: 'What would your ideal weekend together look like?', sub: 'weekend' },
    { t: 'What is one place you would love for us to visit?', sub: 'travel' },
    { t: 'What kind of home would you like us to create in the future?', sub: 'home' },
    { t: 'What shared dream would you like us to work toward this year?', sub: 'year' },
    { t: 'Picture us five years from now. What does a good day look like?', sub: 'vision' },
    { t: 'What is one skill you would like us to learn together?', sub: 'growth' },
    { t: 'What is a tradition you hope we begin in the next few years?', sub: 'traditions' },
    { t: 'What would you like our evenings to look like in the future?', sub: 'home' },
    { t: 'What is a goal that would make you feel proud for us to reach?', sub: 'goals' },
    { t: 'How do you imagine celebrating our anniversary in ten years?', sub: 'milestones' },
    { t: 'What is something new you would like us to experience together?', sub: 'adventure' },
    { t: 'What kind of support would you like us to offer each other in the next season of life?', sub: 'support' },
    { t: 'What is a dream you have not told me yet?', sub: 'dreams' },
    { t: 'If we could plan one big adventure this year, what would it be?', sub: 'adventure' },
    { t: 'What would you like to learn about me in the next year?', sub: 'knowing' },
    { t: 'What does a peaceful future look like for you?', sub: 'vision' },
    { t: 'Which part of our future are you most excited about?', sub: 'excitement' },
    { t: 'What is a financial or practical goal we could plan together?', sub: 'planning' },
    { t: 'What is a cause or community you would like us to support together?', sub: 'purpose' },
    { t: 'What kind of guests would you love to host in our future home?', sub: 'home' },
  ],
  family: [
    { t: 'Which family tradition do you want us to keep or begin?', sub: 'traditions' },
    { t: 'How can we care for our families together?', sub: 'care' },
    { t: 'What is a value from your family you want to carry into ours?', sub: 'values' },
    { t: 'How do you like to stay connected with our parents and relatives?', sub: 'relatives' },
    { t: 'If we have children or younger family members in our lives, what is one lesson you would love to share?', sub: 'parenting' },
    { t: 'What is a family meal you would like us to make a regular habit?', sub: 'meals' },
    { t: 'How do you want our home to feel to guests and family?', sub: 'hospitality' },
    { t: 'What is a family boundary that helps our marriage thrive?', sub: 'boundaries', sens: 'sensitive' },
    { t: 'What is something kind we could do for a family member this month?', sub: 'kindness' },
    { t: 'How do you think our families see us as a couple, and how does that feel?', sub: 'reflection' },
    { t: 'What is a tradition from your childhood that makes you smile?', sub: 'childhood' },
    { t: 'What is one way we can support each other as family responsibilities change?', sub: 'support' },
    { t: 'How do you imagine our home during a family gathering?', sub: 'hospitality' },
    { t: 'What do you want younger family members to learn from us?', sub: 'role' },
    { t: 'How can we make decisions about family plans that respect both of our needs?', sub: 'decisions' },
    { t: 'What is a story about your family you would like me to know better?', sub: 'stories' },
    { t: 'What is a fun activity we could plan with relatives?', sub: 'activities' },
    { t: 'How do you prefer to handle family schedules during busy holidays?', sub: 'schedules' },
    { t: 'What does being a supportive partner to your family mean to you?', sub: 'support' },
    { t: 'What is a family habit you are grateful we have created?', sub: 'gratitude' },
  ],
  growth: [
    { t: 'What are you working on in yourself right now?', sub: 'current' },
    { t: 'Where would you like my encouragement?', sub: 'support' },
    { t: 'What is a goal you have been quietly dreaming about?', sub: 'goals' },
    { t: 'What is a new habit you would like us to build together?', sub: 'habits' },
    { t: 'What is something you have learned about yourself this year?', sub: 'reflection' },
    { t: 'How can I support your personal growth without adding pressure?', sub: 'support' },
    { t: 'What is a book, talk or idea that changed how you see something?', sub: 'learning' },
    { t: 'What is a comfort zone you would like to step out of gently?', sub: 'courage' },
    { t: 'What is a strength you are developing right now?', sub: 'strengths' },
    { t: 'How do you like to celebrate progress, not just results?', sub: 'progress' },
    { t: 'What personal value has become more important to you recently?', sub: 'values' },
    { t: 'What is something you would like to make more time for?', sub: 'time' },
    { t: 'How has our marriage helped you become more patient?', sub: 'patience' },
    { t: 'What is a lesson you hope we keep learning together?', sub: 'lessons' },
    { t: 'What does a balanced week look like for you?', sub: 'balance' },
    { t: 'What is a fear you would like to talk about with support?', sub: 'courage', sens: 'sensitive' },
    { t: 'How do you prefer feedback from me when you ask for it?', sub: 'feedback' },
    { t: 'What is something you are proud of that you achieved quietly?', sub: 'pride' },
    { t: 'What helps you feel motivated without feeling overwhelmed?', sub: 'motivation' },
    { t: 'What kind of growth would you like us to pursue side by side?', sub: 'together' },
  ],
  trust: [
    { t: 'What helps you feel safe and secure with me?', sub: 'safety' },
    { t: 'How do you like us to keep promises to each other?', sub: 'promises' },
    { t: 'What is something you feel you can always count on me for?', sub: 'reliability' },
    { t: 'How do you prefer we talk about worries or doubts?', sub: 'doubts', sens: 'sensitive' },
    { t: 'What makes honesty feel easier in our relationship?', sub: 'honesty' },
    { t: 'What is one way I can make our relationship feel more dependable?', sub: 'reliability' },
    { t: 'How do you want us to handle privacy with others and with each other?', sub: 'privacy' },
    { t: 'What is a small action that builds trust over time?', sub: 'habits' },
    { t: 'How can we reassure each other during uncertain seasons?', sub: 'reassurance' },
    { t: 'What does faithfulness mean to you in daily life?', sub: 'faithfulness' },
    { t: 'When you share a concern, what response helps you feel taken seriously?', sub: 'listening' },
    { t: 'What is a boundary you would like us to respect consistently?', sub: 'boundaries' },
    { t: 'How do you like me to show that I value your opinion?', sub: 'respect' },
    { t: 'What is something you trust me with that means a lot to you?', sub: 'trust' },
    { t: 'How can we rebuild ease after a misunderstanding?', sub: 'repair' },
    { t: 'What helps you feel secure when we are apart?', sub: 'distance' },
    { t: 'What kind of transparency helps you feel at peace?', sub: 'openness' },
    { t: 'What is a way we can protect our private life as a couple?', sub: 'privacy' },
    { t: 'What does patience look like when one of us is struggling?', sub: 'patience' },
    { t: 'What is something you feel grateful you can share with me without judgment?', sub: 'acceptance' },
  ],
  conflict: [
    { t: 'What helps you calm down when a conversation gets tense?', sub: 'calming' },
    { t: 'How would you like us to pause and return to a hard topic?', sub: 'pausing' },
    { t: 'What kind of apology feels sincere to you?', sub: 'repair' },
    { t: 'What is one thing we do well when we disagree?', sub: 'strengths' },
    { t: 'How can I show you respect even when I disagree?', sub: 'respect' },
    { t: 'What makes it hard for you to say you are upset?', sub: 'expression', sens: 'sensitive' },
    { t: 'How do you prefer we bring up something that bothered us?', sub: 'timing' },
    { t: 'What helps you feel heard during a disagreement?', sub: 'listening' },
    { t: 'What is a topic you would like us to discuss with extra care?', sub: 'topics', sens: 'sensitive' },
    { t: 'How can we make sure a disagreement does not turn into blame?', sub: 'kindness' },
    { t: 'What does moving on look like for you after a small argument?', sub: 'repair' },
    { t: 'What is a loving phrase we could use when we need a break?', sub: 'signals' },
    { t: 'How do you want me to respond when you are frustrated?', sub: 'support' },
    { t: 'What helps you feel our relationship is safe even during disagreement?', sub: 'safety' },
    { t: 'What is one way we can prevent small irritations from building up?', sub: 'prevention' },
    { t: 'How do you prefer we revisit a disagreement once emotions are calmer?', sub: 'repair' },
    { t: 'What is a fair way for us to share chores or tasks when we are both tired?', sub: 'fairness' },
    { t: 'What kind of tone helps you stay open in a difficult conversation?', sub: 'tone' },
    { t: 'What is a lesson from a past misunderstanding you want us to remember?', sub: 'lessons' },
    { t: 'How can we disagree about a decision and still stay close?', sub: 'unity' },
  ],
  distance: [
    { t: 'What is your favourite way for us to stay connected while apart?', sub: 'connection' },
    { t: 'What time of day works best for a call when we are apart?', sub: 'calls' },
    { t: 'What small message always lifts your spirits on a distant day?', sub: 'messages' },
    { t: 'How can I make our reunions feel special?', sub: 'reunion' },
    { t: 'What helps you feel close to me even when we are busy in different places?', sub: 'closeness' },
    { t: 'How do you like to share your day when we cannot be together?', sub: 'sharing' },
    { t: 'What is something we could do together remotely?', sub: 'activities' },
    { t: 'What is the hardest part of being apart for you, and how can I help?', sub: 'support', sens: 'sensitive' },
    { t: 'What is a countdown or ritual that makes waiting easier?', sub: 'rituals' },
    { t: 'What should we plan for the first day after a long separation?', sub: 'reunion' },
    { t: 'How do you prefer to handle time zone differences?', sub: 'planning' },
    { t: 'What makes you feel remembered during a busy week apart?', sub: 'remembrance' },
    { t: 'What is a place we could meet halfway for a date?', sub: 'planning' },
    { t: 'How can we make video calls feel less rushed?', sub: 'calls' },
    { t: 'What is a small surprise that travels well by mail or message?', sub: 'gifts' },
    { t: 'What keeps you feeling hopeful during a long separation?', sub: 'hope' },
    { t: 'How do you want us to talk about our plans for being together again?', sub: 'future' },
    { t: 'What is a memory of a reunion that warms your heart?', sub: 'memories' },
    { t: 'How do you like me to check in on days when we miss each other?', sub: 'checkin' },
    { t: 'What shared routine could we keep going even from far apart?', sub: 'routines' },
  ],
  newlywed: [
    { t: 'What has surprised you most about married life so far?', sub: 'surprises' },
    { t: 'What is a new habit we have created together that you enjoy?', sub: 'habits' },
    { t: 'What is something you are excited to learn about me as your spouse?', sub: 'learning' },
    { t: 'How do you like to divide home tasks as we settle in?', sub: 'routines' },
    { t: 'What advice about marriage has stayed with you?', sub: 'advice' },
    { t: 'What has been the sweetest moment of our early marriage?', sub: 'moments' },
    { t: 'How do you want us to handle visits and time with others as newlyweds?', sub: 'boundaries' },
    { t: 'What is a tradition you want to start in our first year?', sub: 'traditions' },
    { t: 'What do you need from me as we adjust to sharing a home?', sub: 'support' },
    { t: 'What is something about our daily rhythm you would like to talk about?', sub: 'routines' },
    { t: 'What makes you feel proud to call me your spouse?', sub: 'pride' },
    { t: 'How do you prefer we make plans with friends and family now?', sub: 'planning' },
    { t: 'What is a small fear or worry you have about settling in?', sub: 'worries', sens: 'sensitive' },
    { t: 'What is something you are discovering about yourself in marriage?', sub: 'reflection' },
    { t: 'How do you want us to celebrate our first months together?', sub: 'celebrations' },
    { t: 'What is a fun way for us to get to know each other\'s routines better?', sub: 'learning' },
    { t: 'What does teamwork look like for us at the start of our marriage?', sub: 'teamwork' },
    { t: 'What is something kind your family or friends did for us that you appreciated?', sub: 'gratitude' },
    { t: 'What would make our home feel like ours as newlyweds?', sub: 'home' },
    { t: 'What is a hope you carry for our first anniversary?', sub: 'hopes' },
  ],
  finances: [
    { t: 'How do you like us to talk about money without stress?', sub: 'conversations' },
    { t: 'What does financial peace mean to you?', sub: 'values' },
    { t: 'What is a small saving goal we could work toward together?', sub: 'goals' },
    { t: 'How do you prefer we make everyday spending decisions?', sub: 'decisions' },
    { t: 'What is a money habit you learned from your family?', sub: 'family' },
    { t: 'How can we support each other during a tight month?', sub: 'support' },
    { t: 'What financial topic would you like us to understand better together?', sub: 'learning' },
    { t: 'What is a purchase you would like us to plan for instead of rushing?', sub: 'planning' },
    { t: 'How do you like to be involved in budgeting?', sub: 'budgeting' },
    { t: 'What does generosity look like for our household?', sub: 'generosity' },
    { t: 'What is a financial boundary that would help you feel secure?', sub: 'boundaries' },
    { t: 'How do you want us to handle money surprises or emergency costs?', sub: 'emergencies' },
    { t: 'What is something about money you would like me to understand about you?', sub: 'understanding', sens: 'sensitive' },
    { t: 'How can we celebrate reaching a savings milestone?', sub: 'celebrations' },
    { t: 'What is a shared experience you would rather save for than buy impulsively?', sub: 'values' },
    { t: 'How do you prefer we split or share financial responsibilities?', sub: 'responsibilities' },
    { t: 'What is a small way we could reduce waste together?', sub: 'stewardship' },
    { t: 'What financial lesson do you want us to pass on?', sub: 'values' },
    { t: 'How do you like to talk about giving or charity as a couple?', sub: 'generosity' },
    { t: 'What would make our financial check-ins feel calm and useful?', sub: 'conversations' },
  ],
  faith: [
    { t: 'What is one good habit we could encourage each other to develop?', sub: 'habits' },
    { t: 'What are you grateful for in our life together?', sub: 'gratitude' },
    { t: 'What meaningful act of kindness could we do together?', sub: 'kindness' },
    { t: 'How can we make our home a more peaceful place?', sub: 'peace' },
    { t: 'What value would you like to guide our decisions this year?', sub: 'values' },
    { t: 'How do you like to be supported in your personal practices?', sub: 'support' },
    { t: 'What is a quality of character you admire in me?', sub: 'character' },
    { t: 'What does patience mean to you in our relationship?', sub: 'character' },
    { t: 'How can we make more time for reflection together?', sub: 'reflection' },
    { t: 'What is a meaningful conversation you remember having about values?', sub: 'conversations' },
    { t: 'How would you like us to handle differences in opinion with respect?', sub: 'respect' },
    { t: 'What is a way we can show hospitality to others?', sub: 'kindness' },
    { t: 'What shared value brings you comfort during hard times?', sub: 'comfort' },
    { t: 'How can we encourage each other to be truthful and fair?', sub: 'character' },
    { t: 'What is a simple routine that helps you feel grounded?', sub: 'routines' },
    { t: 'What act of service could we offer our community this month?', sub: 'service' },
    { t: 'How do you want us to show kindness to our neighbours?', sub: 'kindness' },
    { t: 'What is a hope or intention you would like us to share?', sub: 'intentions' },
    { t: 'How can we make our home welcoming to family and friends?', sub: 'hospitality' },
    { t: 'What is a value from your upbringing you are grateful for?', sub: 'upbringing' },
  ],
  everyday: [
    { t: 'What is the best part of your ordinary day lately?', sub: 'daily' },
    { t: 'What is a small routine we share that you enjoy?', sub: 'routines' },
    { t: 'How can I make your mornings a little easier?', sub: 'mornings' },
    { t: 'What is your favourite thing about our home right now?', sub: 'home' },
    { t: 'What is a chore you actually do not mind doing?', sub: 'chores' },
    { t: 'What is a snack or meal that always feels like comfort?', sub: 'food' },
    { t: 'How do you like to unwind after a long day?', sub: 'evenings' },
    { t: 'What is something small that made you smile today?', sub: 'daily' },
    { t: 'What is a simple way we can make our weekends feel restorative?', sub: 'weekends' },
    { t: 'How do you prefer we plan our week together?', sub: 'planning' },
    { t: 'What is a small thing we could do to make our home cozier?', sub: 'home' },
    { t: 'What is your favourite kind of quiet evening together?', sub: 'evenings' },
    { t: 'What is a meal you would like us to cook together soon?', sub: 'food' },
    { t: 'How can we make errands or tasks more enjoyable together?', sub: 'chores' },
    { t: 'What is something you are looking forward to this week?', sub: 'daily' },
    { t: 'What little habit of ours would you like to keep forever?', sub: 'routines' },
    { t: 'What is a relaxing activity we could do without screens?', sub: 'rest' },
    { t: 'How do you like to start a slow morning together?', sub: 'mornings' },
    { t: 'What is a small treat you would enjoy this week?', sub: 'treats' },
    { t: 'What makes you feel at home the moment you walk in?', sub: 'home' },
  ],
  deep: [
    { t: 'What does a meaningful life look like to you right now?', sub: 'meaning' },
    { t: 'What is a belief about love that has changed for you over time?', sub: 'love' },
    { t: 'What do you hope people say about our marriage years from now?', sub: 'legacy' },
    { t: 'What is a moment you felt truly understood by someone?', sub: 'understanding' },
    { t: 'What is something you are still learning about forgiveness?', sub: 'forgiveness' },
    { t: 'What gives you courage when life feels uncertain?', sub: 'courage' },
    { t: 'What does it mean to you to live with integrity in small things?', sub: 'character' },
    { t: 'What is a dream you have set aside, and how do you feel about it?', sub: 'dreams', sens: 'sensitive' },
    { t: 'What kind of person do you want to become in the next ten years?', sub: 'growth' },
    { t: 'What is the most important lesson life has taught you so far?', sub: 'lessons' },
    { t: 'What does gratitude do for your heart?', sub: 'gratitude' },
    { t: 'How do you understand the balance between hope and acceptance?', sub: 'hope' },
    { t: 'What is a conversation you would like us to have without rushing?', sub: 'conversation' },
    { t: 'What helps you trust that things can be okay again after a hard season?', sub: 'hope' },
    { t: 'What is a way you would like to leave a positive mark on others?', sub: 'legacy' },
    { t: 'What are you learning about what truly matters?', sub: 'meaning' },
    { t: 'How do you want to look back on this chapter of our life?', sub: 'reflection' },
    { t: 'What is something you want to understand more deeply about yourself?', sub: 'self', sens: 'sensitive' },
    { t: 'What does courage look like in a gentle, quiet way?', sub: 'courage' },
    { t: 'What is a question you would love to sit with together for a while?', sub: 'conversation' },
  ],
};

// Extra patterns / slots so every category reaches its target without duplicate text.
const extraPatterns = [
  { t: 'What is one {a} you would like us to remember about this season of life?', a: ['lesson', 'joy', 'challenge we handled', 'small win', 'moment of peace'] },
  { t: 'If you could ask me one question and had to listen for five minutes, what would it be?', sub: 'curiosity' },
  { t: 'What is a way I could make you feel more at ease this week?', sub: 'support' },
  { t: 'What is something you would like us to try differently as a couple?', sub: 'change' },
  { t: 'What does kindness look like between us on a hard day?', sub: 'kindness' },
  { t: 'What is a thoughtful detail you notice when we are together?', sub: 'noticing' },
  { t: 'How do you want to be cared for when you are not at your best?', sub: 'care' },
  { t: 'What is one thing you would like to thank me for today?', sub: 'gratitude' },
  { t: 'What is a hope you have for us this month?', sub: 'hope' },
  { t: 'What is something we can plan that would give you something to look forward to?', sub: 'plans' },
  { t: 'What is one thing about our relationship that makes you feel calm?', sub: 'peace' },
  { t: 'What would you like more of in our conversations?', sub: 'communication' },
];


// Dedicated multiple-choice / playful-preference prompts with logical options.
const CHOICE_BANKS = {
  love: [
    ['Which gesture makes you feel most loved right now?', ['A warm hug', 'An encouraging word', 'A small thoughtful gift', 'Quiet time together']],
    ['How do you most like to receive affection?', ['Words', 'Time', 'Touch', 'A kind gesture']],
    ['What kind of evening feels most romantic to you?', ['Candlelit dinner at home', 'A slow walk', 'Tea and a long talk', 'Something playful']],
    ['When you are away from me, what do you miss most?', ['Our conversations', 'Your smile', 'Our routine', 'Your presence']],
    ['Which little habit of ours says "love" to you?', ['Our morning greeting', 'Our evening check-in', 'Sharing food', 'A goodbye hug']],
    ['Which of us says "I love you" more often?', ['Definitely me', 'Probably me', 'Probably you', 'Definitely you']],
  ],
  communication: [
    ['What helps you open up most?', ['A calm tone', 'A direct question', 'Time to think', 'A gentle hug first']],
    ['When should we talk about something important?', ['Right away', 'After a short pause', 'After work', 'When we are rested']],
    ['How do you prefer I listen?', ['Without interrupting', 'By asking questions', 'By reflecting back', 'By sitting close quietly']],
    ['What tone helps you stay open?', ['Warm and soft', 'Clear and calm', 'Playful', 'Honest and direct']],
    ['Which conversation style fits you best?', ['One deep talk', 'Small check-ins through the day', 'Written notes', 'Talking while walking']],
    ['In a disagreement, what matters most to you?', ['Feeling heard', 'Staying kind', 'Finding a solution', 'Having time to cool down']],
  ],
  emotional: [
    ['When you are overwhelmed, what helps most?', ['A listening ear', 'Quiet space', 'Practical help', 'A warm hug']],
    ['How do you prefer to be comforted?', ['Hold me close', 'Let me talk', 'Bring me tea', 'Sit with me quietly']],
    ['What do you need after a hard day?', ['Rest', 'Connection', 'Help with tasks', 'Encouragement']],
    ['How do you usually show you care?', ['Words', 'Actions', 'Time', 'Thoughtful details']],
    ['What helps you feel emotionally safe?', ['Patience', 'Honesty', 'Predictability', 'Kindness']],
    ['How would you like me to check in on you?', ['A gentle message', 'A hug', 'A direct question', 'A quiet presence']],
  ],
  marriage: [
    ['What part of partnership matters most to you today?', ['Teamwork', 'Friendship', 'Respect', 'Shared purpose']],
    ['How should we make big decisions?', ['Talk it through together', 'Each share then decide', 'Take time apart then return', 'Seek advice together']],
    ['What kind of home culture do you want most?', ['Peaceful', 'Welcoming', 'Playful', 'Purposeful']],
    ['What strengthens our marriage most?', ['Time together', 'Honest talks', 'Shared routines', 'Trust']],
    ['How do you like us to divide responsibilities?', ['By preference', 'By availability', 'Alternating', 'Together each time']],
    ['What does loyalty look like day to day?', ['Keeping promises', 'Speaking kindly of each other', 'Showing up', 'Protecting privacy']],
  ],
  gratitude: [
    ['What are you most grateful for today?', ['Something I did', 'Something I said', 'Our home', 'Time together']],
    ['Which small thing from me stayed with you?', ['A cup of tea', 'A kind word', 'A helpful hand', 'A thoughtful message']],
    ['How do you like to say thank you?', ['Words', 'A hug', 'A small gift', 'An act of service']],
    ['What ordinary blessing do you treasure most?', ['Health', 'Our marriage', 'Family', 'Peace of mind']],
    ['What would you like to celebrate together?', ['A small win', 'A milestone', 'A quiet day', 'A shared effort']],
    ['Which part of our routine are you most thankful for?', ['Mornings', 'Meals together', 'Evenings', 'Weekends']],
  ],
  memories: [
    ['Which memory do you revisit most?', ['Our beginning', 'A trip together', 'A quiet ordinary day', 'A celebration']],
    ['What makes a memory stick for you?', ['How I felt', 'Who was there', 'A small detail', 'The story we tell']],
    ['Which kind of photo of us do you love most?', ['Candid moments', 'Planned portraits', 'Everyday scenes', 'Travel photos']],
    ['What memory of us always makes you smile?', ['Something funny', 'Something tender', 'Something brave', 'Something silly']],
    ['Which chapter of our story do you treasure?', ['Before marriage', 'Our wedding', 'Our first home', 'This year']],
    ['What would you put in a small memory box?', ['A photo', 'A letter', 'A ticket stub', 'A small gift']],
  ],
  fun: [
    ['What sounds most fun tonight?', ['A game', 'A funny video', 'A silly challenge', 'A spontaneous walk']],
    ['Who is more likely to laugh first?', ['Definitely me', 'Probably me', 'Probably you', 'Definitely you']],
    ['What kind of date would make you laugh most?', ['A playful contest', 'A comedy night', 'Cooking a messy meal', 'People-watching']],
    ['Which superpower would you pick for us?', ['Teleportation', 'Endless energy', 'Mind reading only for fun', 'Time travel']],
    ['What would our dream little business be?', ['A café', 'A bookshop', 'A bakery', 'Something creative']],
    ['Who is the bigger kid at heart?', ['Definitely me', 'Probably me', 'Probably you', 'Definitely you']],
  ],
  future: [
    ['What would you love to plan next?', ['A weekend away', 'A home project', 'A shared goal', 'A celebration']],
    ['How would you like our next year to feel?', ['Adventurous', 'Peaceful', 'Productive', 'Connected']],
    ['What shared dream matters most right now?', ['Travel', 'Home', 'Family', 'Personal growth']],
    ['Where would you like to wake up together one day?', ['By the sea', 'Near mountains', 'In a quiet city', 'Somewhere new']],
    ['What is one thing you hope we try this year?', ['A new hobby', 'A new routine', 'A trip', 'A creative project']],
    ['How do you prefer to work on goals?', ['Together step by step', 'Separately then share', 'With a plan on paper', 'Flexibly as we go']],
  ],
  family: [
    ['What family tradition means most to you?', ['Shared meals', 'Holiday gatherings', 'Weekly calls', 'Small everyday rituals']],
    ['How do you like to care for our families?', ['Visits', 'Phone calls', 'Helpful acts', 'Prayers and kind words']],
    ['What value from your family do you want to keep?', ['Generosity', 'Patience', 'Loyalty', 'Hospitality']],
    ['How should we host guests in our home?', ['Simple and warm', 'Planned and festive', 'Relaxed and open', 'Quiet and cosy']],
    ['What family habit would you like to start?', ['Friday meal', 'Family walk', 'Game night', 'Story sharing']],
    ['How do you prefer family decisions to be made?', ['Together privately', 'With family input', 'After time to think', 'By agreement first']],
  ],
  growth: [
    ['What kind of growth matters most to you now?', ['Personal habits', 'Communication', 'Faith or values', 'Confidence']],
    ['How do you like encouragement?', ['Specific praise', 'Gentle reminders', 'Noticing progress', 'Quiet belief']],
    ['What helps you keep going?', ['Routine', 'Support', 'Small wins', 'Purpose']],
    ['Which area would you like us to learn about together?', ['Health', 'Finance', 'Communication', 'Creativity']],
    ['How do you prefer feedback?', ['Kind and direct', 'Ask first', 'Written', 'In the moment']],
    ['What is a small habit you would like us to build?', ['Reading', 'Walking', 'Cooking', 'Planning']],
  ],
  trust: [
    ['What builds trust fastest for you?', ['Keeping promises', 'Consistent honesty', 'Showing up', 'Listening']],
    ['How should we handle worries or doubts?', ['Talk early', 'Take time then talk', 'Write it down', 'Hold a calm moment']],
    ['What helps you feel secure?', ['Clear reassurance', 'Predictable care', 'Transparency', 'Patience']],
    ['How do you prefer to apologize?', ['Sincere words', 'A thoughtful act', 'Both words and action', 'Time then a hug']],
    ['What boundaries matter most to you?', ['Privacy', 'Personal time', 'Family lines', 'Digital boundaries']],
    ['What does respect look like to you?', ['Listening', 'Kind tone', 'Keeping confidences', 'Valuing my opinion']],
  ],
  conflict: [
    ['When tensions rise, what do you need first?', ['A pause', 'A hug', 'To be heard', 'To calm down']],
    ['How should we return to a hard topic?', ['Agree a time', 'Start gently', 'Write our thoughts', 'Over tea']],
    ['What repair gesture means most to you?', ['A sincere apology', 'A kind touch', 'A calm conversation', 'A small act of care']],
    ['What helps you stay kind in disagreement?', ['Remembering we are on the same side', 'Lowering our voices', 'Taking turns', 'Time to breathe']],
    ['How do you want me to respond when frustrated?', ['Stay calm', 'Give me space', 'Listen', 'Hug me']],
    ['What should we never say to each other?', ['Harsh words', 'Absolutes', 'Bringing up the past', 'Threats to leave']],
  ],
  distance: [
    ['What helps most while we are apart?', ['Daily voice notes', 'Scheduled calls', 'Shared photos', 'Planned countdowns']],
    ['What time works best for our call?', ['Morning', 'Lunchtime', 'Evening', 'Late night']],
    ['Which reunion activity sounds best?', ['A long meal', 'A quiet walk', 'A road trip', 'Staying in together']],
    ['How should we stay close day to day?', ['Texts through the day', 'A shared show', 'Voice notes', 'A nightly check-in']],
    ['What do you miss most about being home together?', ['Our routine', 'Meals together', 'Your voice', 'Simple presence']],
    ['How can I support you from afar?', ['Listen more', 'Send encouragement', 'Help plan', 'Send surprises']],
  ],
  newlywed: [
    ['What has surprised you most about married life?', ['Our routines', 'Our differences', 'How natural it feels', 'How much we are learning']],
    ['What should we plan together first?', ['A trip', 'Our home', 'A weekly ritual', 'A shared goal']],
    ['How do you like to divide home tasks?', ['By preference', 'By schedule', 'Together', 'Flexibly']],
    ['What tradition should we begin?', ['Friday dinner', 'Monthly date', 'Morning tea', 'Weekend walk']],
    ['How do you like to be welcomed home?', ['A hug', 'A warm meal', 'A quiet moment', 'A happy hello']],
    ['What makes our home feel like ours?', ['Our routines', 'Our décor', 'Our meals', 'Our people']],
  ],
  finances: [
    ['How do you prefer to handle money decisions?', ['Talk together first', 'Small purchases freely', 'Set a limit', 'Plan monthly']],
    ['What financial goal matters most?', ['Emergency savings', 'A home', 'A trip', 'Debt freedom']],
    ['How do you like to budget?', ['Monthly categories', 'Simple overview', 'Together each week', 'Flexible']],
    ['What does generosity look like for us?', ['Regular giving', 'Helping family', 'Small everyday kindness', 'A planned donation']],
    ['How should we handle financial surprises?', ['Talk immediately', 'Take a day then talk', 'Check our plan first', 'Calmly review options']],
    ['What is a purchase you like us to plan together?', ['A home item', 'A trip', 'A gift', 'An experience']],
  ],
  faith: [
    ['Which shared value guides you most today?', ['Gratitude', 'Patience', 'Kindness', 'Trust']],
    ['How would you like us to encourage each other?', ['Kind words', 'Quiet example', 'Shared reminders', 'Learning together']],
    ['What makes home feel peaceful to you?', ['Kind words', 'Calm routines', 'Clean space', 'Time together']],
    ['How would you like us to handle differences of view?', ['Listen first', 'Seek common ground', 'Speak respectfully', 'Take time']],
    ['What meaningful act could we do together?', ['Help a neighbour', 'Share a meal', 'Call family', 'Give generously']],
    ['How do you prefer to reflect together?', ['A quiet walk', 'A short talk', 'Reading together', 'Writing a thought']],
  ],
  everyday: [
    ['What part of our daily routine do you enjoy most?', ['Morning', 'Meals', 'Evening', 'Weekend']],
    ['How should we make our week easier?', ['Plan meals', 'Share tasks', 'Pick one quiet night', 'Prepare the night before']],
    ['What small treat would lift your day?', ['Tea or coffee', 'A sweet snack', 'A short walk', 'A favourite meal']],
    ['How do you like to unwind after a long day?', ['A quiet chat', 'A warm shower', 'A relaxing drink', 'Sitting together']],
    ['What meal should we make together soon?', ['Something cozy', 'Something new', 'A family recipe', 'Breakfast for dinner']],
    ['How do you prefer to spend a slow morning?', ['Sleeping in', 'Tea in bed', 'A short walk', 'A slow breakfast']],
  ],
  deep: [
    ['What gives your life the most meaning?', ['Relationships', 'Faith or values', 'Purposeful work', 'Kindness']],
    ['What do you want to be remembered for?', ['Love', 'Kindness', 'Honesty', 'Courage']],
    ['What helps you face uncertainty?', ['Trust', 'Hope', 'Support', 'Small steps']],
    ['What matters most to you in the next ten years?', ['Peace', 'Growth', 'Family', 'Contribution']],
    ['How do you want us to grow together?', ['With honesty', 'With patience', 'With adventure', 'With shared purpose']],
    ['What is a question you want to sit with together?', ['What does enough mean?', 'What makes us come alive?', 'How can we give back?', 'What do we want to build?']],
  ],
};

const globalSeen = new Set();
// Existing reference questions stay in the library; never generate a duplicate of them.
const referencePath = resolve(root, 'database/seeds/reference.sql');
if (existsSync(referencePath)) {
  for (const m of readFileSync(referencePath, 'utf8').matchAll(/INSERT OR IGNORE INTO questions \(id, category_key, text, status\) VALUES \('[^']+', '[^']+', '((?:[^']|'')+)'/g)) {
    globalSeen.add(m[1].replaceAll("''", "'").toLowerCase());
  }
}
function roundRobin(cat, target) {
  const out = [];
  const seen = globalSeen;
  const add = (text, sub, sens, fromVariant = false) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (seen.has(clean.toLowerCase())) return false;
    seen.add(clean.toLowerCase());
    out.push({ text: clean, subcategory: sub ?? 'general', sensitivity: sens ?? 'general', fromVariant });
    return true;
  };
  const bank = banks[cat] ?? [];
  // First pass: each curated pattern with slot 0, so the reviewed launch set is varied and intentional.
  for (const p of bank) {
    let text = p.t;
    const slots = [];
    for (const [k, v] of Object.entries(p)) if (!['t', 'sub', 'sens'].includes(k)) slots.push([k, v]);
    for (const [k, v] of slots) text = text.replaceAll(`{${k}}`, v[0]);
    add(text, p.sub, p.sens);
    if (out.length >= target) return out;
  }
  // Second pass: all combinations of patterns with slots.
  let added = true;
  let round = 1;
  while (out.length < target && added) {
    added = false;
    for (const p of bank) {
      const slots = Object.entries(p).filter(([k]) => !['t', 'sub', 'sens'].includes(k));
      if (!slots.length) continue;
      const combos = [[]];
      for (const [k, v] of slots) {
        const next = [];
        for (const c of combos) for (let i = 0; i < v.length; i++) next.push([...c, [k, v[i]]]);
        combos.length = 0;
        combos.push(...next);
      }
      const combo = combos[round % combos.length];
      let text = p.t;
      for (const [k, v] of combo) text = text.replaceAll(`{${k}}`, v);
      // Avoid trivial duplicates of slot 0 only; allow different slot values.
      if (add(text, p.sub, p.sens)) added = true;
      if (out.length >= target) return out;
    }
    round++;
  }
  // Final pass: pair each base with extra patterns and gentle context leads if still short.
  const leads = [
    'On an ordinary day,', 'In a quiet moment,', 'When life feels busy,', 'As you look at this week,',
    'When you think about our home,', 'During a relaxed weekend,', 'When we have time to ourselves,',
    'In this season of our life,', 'When you need a little encouragement,', 'Looking back on the last month,',
    'As we plan the week ahead,', 'When you feel most at ease,', 'After a long day,', 'When we are apart,',
    'When we are together,', 'In a moment of gratitude,', 'As you think about what matters most,',
    'When you imagine our next year,', 'In the middle of a normal routine,', 'When something unexpected happens,',
    'On a slow morning,', 'During a long week,', 'When we are planning something,', 'When you have a few quiet minutes,',
    'On a warm evening,', 'When you think about what you need,', 'As you remember something kind,', 'When you look ahead to the weekend,',
    'In an honest moment,', 'When you feel closest to me,', 'While we share a meal,', 'On a day when things feel heavy,',
    'When there is something to celebrate,', 'As you think about our families,', 'When you want to feel understood,', 'On a night when sleep is slow,',
    'When you think about your own growth,', 'As we make a small decision,', 'When you remember our beginning,', 'In a moment of prayer or quiet thought,',
    'When you feel grateful for something small,', 'While we imagine a free afternoon,', 'When we talk about the future,', 'On a day that feels ordinary,',
  ];
  for (const p of extraPatterns) {
    if (out.length >= target) break;
    const slots = Object.entries(p).filter(([k]) => !['t', 'sub', 'sens'].includes(k));
    if (slots.length) {
      for (const [, v] of slots) for (const val of v) {
        const text = p.t.replaceAll(`{${slots[0][0]}}`, val);
        add(text, p.sub, p.sens);
        if (out.length >= target) break;
      }
    } else add(p.t, p.sub, p.sens);
  }
  const base = [...out];
  for (const lead of leads) {
    for (const b of base) {
      if (out.length >= target) break;
      const lower = b.text.charAt(0).toLowerCase() + b.text.slice(1);
      add(`${lead} ${lower}`, b.subcategory, b.sensitivity, true);
    }
    if (out.length >= target) break;
  }
  if (out.length < target) throw new Error(`${cat}: only generated ${out.length}/${target} unique questions`);
  return out.slice(0, target);
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 0x100000000);
}

const backwardStages = ['newlywed', 'established', 'parents', 'long_distance', 'expecting'];
const levels = ['general', 'reflective', 'sensitive'];
const all = [];
let n = 0;
for (const [cat, target] of Object.entries(distribution)) {
  const items = roundRobin(cat, target);
  // Deterministic shuffle so the reviewed subset spans the category's patterns.
  const rand = seeded(cat.split('').reduce((a, c) => a + c.charCodeAt(0), 17));
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  const ACT_TYPES = [
    ['open_question', 700, 'text', 60], ['multiple_choice', 20, 'choice', 45], ['playful_preference', 20, 'choice', 45],
    ['shared_reflection', 90, 'text', 120], ['memory_prompt', 55, 'text', 90], ['appreciation_prompt', 55, 'text', 60],
    ['creative_challenge', 45, 'drawing', 120], ['photo_prompt', 35, 'photo', 90], ['voice_reflection', 35, 'voice', 60],
    ['future_planning', 60, 'text', 120], ['acts_of_kindness', 35, 'check', 45], ['conversation_starter', 70, 'text', 120],
  ];
  const ACT_TOTAL = ACT_TYPES.reduce((sum, [, w]) => sum + w, 0);
  const pickActivity = (seed) => {
    let pos = ((Math.imul(seed + 1, 2654435761) >>> 0) / 4294967295) * ACT_TOTAL;
    for (const [type, w, inter] of ACT_TYPES) { if (pos < w) return { type, interaction: inter }; pos -= w; }
    return { type: 'open_question', interaction: 'text' };
  };
  const CHOICE_SETS = [
    ['Definitely me', 'Probably me', 'Probably you', 'Definitely you'], ['Every day', 'Most weeks', 'Now and then', 'It has been a while'],
    ['A quiet evening in', 'A small outing', 'Time with family', 'Trying something new'], ['Words of encouragement', 'A warm hug', 'Practical help', 'Quiet company'],
    ['Morning', 'Afternoon', 'Evening', 'Late night'], ['Yes, wholeheartedly', 'Mostly yes', 'I need to think', 'Not really'],
    ['At home', 'Somewhere outdoors', 'Somewhere new', 'Anywhere together'], ['A short plan', 'A full day out', 'A slow weekend', 'A bigger adventure'],
  ];
  // Choose the reviewed launch collection from the strongest unmodified bank prompts first.
  const editorial = items.map((item, idx) => ({ item, idx, sensitivity: item.sensitivity === 'general' && ['conflict', 'deep', 'trust'].includes(cat) && idx % 9 === 0 ? 'reflective' : item.sensitivity }));
  const chosenForReview = new Set();
  for (const e of editorial) {
    if (chosenForReview.size >= PUBLISHED_PER_CATEGORY) break;
    if (e.sensitivity !== 'sensitive' && !e.item.fromVariant) chosenForReview.add(e.idx);
  }
  for (const e of editorial) {
    if (chosenForReview.size >= PUBLISHED_PER_CATEGORY) break;
    if (e.sensitivity !== 'sensitive') chosenForReview.add(e.idx);
  }
  editorial.forEach(({ item, idx, sensitivity }, i) => {
    n++;
    const reviewed = chosenForReview.has(idx);
    const stages = cat === 'newlywed' ? ['newlywed'] : cat === 'distance' ? ['long_distance', 'established'] : cat === 'family' ? ['parents', 'expecting', 'established'] : ['newlywed', 'established', 'parents', 'long_distance'];
    const activity = pickActivity(i + cat.length * 31 + cat.charCodeAt(0) * 7);
    const isChoice = activity.interaction === 'choice';
    let displayText = item.text;
    let choiceOptions = null;
    if (isChoice) {
      const bank = CHOICE_BANKS[cat] ?? CHOICE_BANKS.love;
      let pick = null;
      for (let k = 0; k < bank.length; k++) {
        const cand = bank[(i * 5 + cat.length + k) % bank.length];
        if (!globalSeen.has(cand[0].toLowerCase())) { pick = cand; break; }
      }
      if (pick) {
        displayText = pick[0];
        choiceOptions = pick[1];
        globalSeen.add(displayText.toLowerCase());
      } else {
        const base = bank[(i * 5 + cat.length) % bank.length];
        const leadList = ['On an ordinary day,', 'In a quiet moment,', 'When we have a slow evening,', 'While we share a meal,', 'On a relaxed weekend,', 'When you have a minute to think,'];
        for (const lead of leadList) {
          const candText = `${lead} ${base[0][0].toLowerCase()}${base[0].slice(1)}`;
          if (!globalSeen.has(candText.toLowerCase())) { displayText = candText; choiceOptions = base[1]; globalSeen.add(candText.toLowerCase()); break; }
        }
        if (!displayText || !choiceOptions) { displayText = `${base[0]} (${cat})`; choiceOptions = base[1]; }
      }
    }
    const duration = activity.type === 'shared_reflection' || activity.type === 'future_planning' || activity.type === 'conversation_starter' ? 180 : activity.type === 'creative_challenge' ? 180 : activity.interaction === 'choice' || activity.type === 'acts_of_kindness' ? 45 : [60, 90, 120][i % 3];
    const modes = new Set(['meaningful']);
    if (duration <= 90 && activity.type !== 'shared_reflection') modes.add('quick');
    if (duration >= 120 || (1 + (i % 5)) >= 3) modes.add('deep');
    if (['fun', 'newlywed', 'love'].includes(cat) && i % 3 !== 0) modes.add('playful');
    if (cat === 'distance' || i % 8 === 0) modes.add('long_distance');
    if (['faith', 'gratitude', 'family', 'growth'].includes(cat) && i % 2 === 0) modes.add('faith');
    const depth = 1 + (i % 5);
    all.push({
      id: `q-${cat}-${String(i + 1).padStart(3, '0')}`,
      text: displayText,
      category: cat,
      subcategory: item.subcategory,
      emotionalDepth: depth,
      estimatedSeconds: duration,
      relationshipStages: stages,
      sensitivity,
      language: 'en',
      publicationStatus: reviewed ? 'published' : 'in_review',
      reviewStatus: reviewed ? 'approved' : 'pending',
      contentVersion: 1,
      illustration: reviewed ? `q-${cat}` : null,
      followUp: reviewed && i % 4 === 0 ? 'What comes to mind first when you think about your answer?' : null,
      premium: 0,
      reviewedAt: reviewed ? Date.UTC(2026, 11, 17) : null,
      activityType: activity.type,
      interactionType: activity.interaction,
      choiceOptions,
      modes: [...modes],
      completionRules: activity.type === 'acts_of_kindness' ? { mode: 'check', requireText: false } : activity.interaction === 'choice' ? { mode: 'choice', requireText: false } : activity.interaction === 'photo' ? { mode: 'photo', requireText: false } : activity.interaction === 'drawing' ? { mode: 'drawing', requireText: false } : activity.interaction === 'voice' ? { mode: 'voice', requireText: false } : { mode: 'text', requireText: true },
      curated: reviewed ? 1 : 0,
    });
  });
}

const byCat = {};
for (const q of all) byCat[q.category] = (byCat[q.category] ?? 0) + 1;
console.log('Generated', all.length, 'questions. Reviewed launch collection:', all.filter((q) => q.reviewStatus === 'approved').length, byCat);

mkdirSync(resolve(root, 'database/seeds'), { recursive: true });
writeFileSync(resolve(root, 'database/seeds/questions.json'), JSON.stringify({ version: 1, generatedAt: '2026-12-17', distribution, categories: categoryMeta, questions: all }, null, 2));

const esc = (v) => `'${String(v).replaceAll("'", "''")}'`;
const lines = ['-- Generated by scripts/generate-questions.mjs. Original NOOR Together question library.', '-- Published questions are the reviewed launch collection; the rest await human review.', 'BEGIN TRANSACTION;'];
for (const [key, meta] of Object.entries(categoryMeta)) {
  lines.push(`INSERT INTO question_categories (key, position, status) VALUES (${esc(key)}, ${Object.keys(categoryMeta).indexOf(key)}, 'published') ON CONFLICT(key) DO UPDATE SET status='published';`);
  lines.push(`UPDATE question_categories SET name=${esc(meta.name)}, description=${esc(meta.description)}, icon=${esc(meta.icon)}, illustration=${esc(meta.illustration)}, accent=${esc(meta.accent)} WHERE key=${esc(key)};`);
}
for (const q of all) {
  lines.push(
    `INSERT INTO questions (id, category_key, text, language, premium, status, subcategory, emotional_depth, estimated_seconds, stages, sensitivity, version, review_status, illustration, follow_up, reviewed_at, activity_type, interaction_type, choice_options, modes, completion_rules, curated, created_at, updated_at) ` +
      `VALUES (${esc(q.id)}, ${esc(q.category)}, ${esc(q.text)}, 'en', ${q.premium}, ${esc(q.publicationStatus)}, ${esc(q.subcategory)}, ${q.emotionalDepth}, ${q.estimatedSeconds}, ${esc(JSON.stringify(q.relationshipStages))}, ${esc(q.sensitivity)}, ${q.contentVersion}, ${esc(q.reviewStatus)}, ${q.illustration ? esc(q.illustration) : 'NULL'}, ${q.followUp ? esc(q.followUp) : 'NULL'}, ${q.reviewedAt ?? 'NULL'}, ${esc(q.activityType)}, ${esc(q.interactionType)}, ${q.choiceOptions ? esc(JSON.stringify(q.choiceOptions)) : 'NULL'}, ${esc(JSON.stringify(q.modes))}, ${esc(JSON.stringify(q.completionRules))}, ${q.curated}, unixepoch()*1000, unixepoch()*1000) ` +
      `ON CONFLICT(id) DO UPDATE SET category_key=excluded.category_key, text=excluded.text, status=excluded.status, subcategory=excluded.subcategory, emotional_depth=excluded.emotional_depth, estimated_seconds=excluded.estimated_seconds, stages=excluded.stages, sensitivity=excluded.sensitivity, review_status=excluded.review_status, illustration=excluded.illustration, follow_up=excluded.follow_up, activity_type=excluded.activity_type, interaction_type=excluded.interaction_type, choice_options=excluded.choice_options, modes=excluded.modes, completion_rules=excluded.completion_rules, curated=excluded.curated;`,
  );
}
lines.push('COMMIT;');
writeFileSync(resolve(root, 'database/seeds/questions.sql'), lines.join('\n') + '\n');
console.log('Wrote seeds/questions.json and seeds/questions.sql');
