export const divisions = {
  faith: [
    'Faith',
    'faith',
    'Make room for worship.',
    'Read, listen and return to the Quran at your own pace. Build a rhythm around prayer and quiet reflection.',
  ],
  life: [
    'Life',
    'family',
    'Faith in the everyday.',
    'Set aside time for a conversation with your spouse, a walk outside or a shared goal.',
  ],
  intelligence: [
    'Intelligence',
    'dome',
    'A place to start asking.',
    'Explore a question and follow it back to its sources. AI-generated information cannot replace qualified scholarly guidance.',
  ],
  learning: [
    'Learning',
    'books',
    'Knowledge that stays with you for life.',
    'Explore Quran education, Arabic and Islamic history, with paths for children, adults and families.',
  ],
  games: [
    'Games',
    'garden',
    'Play with purpose.',
    'Tend a garden, solve a puzzle or travel back in time. Our vision for family play leaves out gambling, exploitative purchases and inappropriate advertising.',
  ],
  originals: [
    'Originals',
    'desert',
    'Stories that illuminate. Experiences that inspire.',
    'Films, animation and sound journeys exploring Islamic history and the intimate details of everyday Muslim life.',
  ],
};
export const apps = {
  quran: [
    'NOOR Quran',
    'faith',
    'Rediscover your connection with the Quran.',
    'Move between reading, listening and reflection in a quiet space designed around your day.',
    '#085545',
    'home',
    'Read with understanding|Explore translations alongside your reading. Keep bookmarks and notes so you can pick up a thought tomorrow.|Listen closely|Settle into immersive recitations or repeat a passage as part of memorization practice.|Find your rhythm|Set a personal reading goal and make daily reflection part of your journey.',
  ],
  companion: [
    'NOOR Companion',
    'faith',
    'A companion for your journey of faith.',
    'Meet Lulu, a gentle character designed to encourage small, consistent habits.',
    '#866134',
    'lulu',
    'Meet your companion|Return to a familiar face and a peaceful setting each day.|Plan a routine|Bring prayer tracking, Quran goals and dhikr into one personal routine.|Pause and reflect|Choose meaningful reminders and look back on the habits that have become part of your life.',
  ],
  garden: [
    'Deen Garden',
    'games',
    'Grow your garden. Nurture your faith.',
    'Imagine a garden that changes with the seasons and grows alongside your daily routines.',
    '#476334',
    'garden',
    'Plant a seed|Choose a habit and mark each visit with a little new growth.|Make it yours|Collect plants, place paths and design a peaceful retreat.|Watch the seasons turn|Discover seasonal gardens and gentle challenges without a penalty for missing a day.',
  ],
  together: [
    'Nikah Together',
    'life',
    'Grow together, with faith at the heart.',
    'A private space for Muslim couples to make time for each other. In development under the name NOOR Together.',
    '#904c48',
    'together',
    'Start talking|Open a daily question and take turns sharing what was on your mind.|Grow as a pair|Choose a shared goal, try a couple activity or explore an Islamic marriage lesson.|Keep a shared record|Return to memories, duas and milestones in a space just for the two of you.',
  ],
  fit: [
    'Sunnah Fit',
    'life',
    'A healthier body. A balanced life.',
    'Plan movement, meals and rest around your prayers and your changing schedule.',
    '#395726',
    'hike',
    'Move on your terms|Build a workout programme around the time and equipment you have.|Plan ahead|Organize halal meal ideas and adapt your routine for Ramadan and fasting days.|Track what matters|Set personal wellness goals and review your fitness habits over time.',
  ],
  lens: [
    'Deen Lens',
    'intelligence',
    'Discover the world through a lens of faith.',
    'Bring a question or an everyday object into focus, then explore the context behind it.',
    '#245366',
    'dome',
    'Look closer|Use visual discovery to identify product details worth investigating.|Follow a question|Explore explanations of unfamiliar terms and learn how context affects an answer.|Check the source|Trace an explanation back to its references and identify what still needs qualified advice.',
  ],
  salah: [
    'Salah AI',
    'intelligence',
    'Build a deeper connection with your Salah.',
    'An approachable prayer learning space for beginners and anyone returning to practice.',
    '#483e65',
    'night',
    'Start at the beginning|Break the sequence of prayer into short guided steps.|Practise at your pace|Revisit recitation exercises and save topics to discuss with a teacher.|Learn the meaning|Explore the purpose of each step through a personal learning journey.',
  ],
};
export const status = (k) =>
  ['quran', 'companion', 'together', 'fit'].includes(k) ? 'In development' : 'Future concept';
export const values = [
  ['Faith at the centre', 'Begin each design decision by asking how it supports someone’s life as a Muslim.'],
  [
    'Excellence in everything',
    'Give a small detail like the spacing of a reading line the same care as an entire film.',
  ],
  ['Authenticity and responsibility', 'Show where knowledge comes from and make it easy to flag a mistake.'],
  [
    'Accessibility for everyone',
    'Design for different abilities, languages, devices and levels of familiarity.',
  ],
  [
    'Privacy and trust',
    'Collect only what serves a clear purpose. Treat personal reflections with particular care.',
  ],
  ['Purposeful innovation', 'Use new technology when it makes a real task easier or more meaningful.'],
  ['Positive impact', 'Measure the value of an experience by what people take back into their day.'],
  ['Unity and inclusion', 'Welcome diverse cultures and respect legitimate differences of Islamic opinion.'],
];
export const roadmap = [
  ['Establish the foundation', 'Develop the first apps and a shared approach to trust and accessibility.'],
  ['Expand the ecosystem', 'Explore new forms of learning, entertainment and family life.'],
  ['Connect the experiences', 'Let people choose how to carry their preferences across products.'],
  ['Reach a global audience', 'Work towards more languages and experiences grounded in local cultures.'],
  [
    'Build lasting positive impact',
    'Keep listening as today’s children grow into tomorrow’s parents and teachers.',
  ],
];
export const day = [
  [
    'Morning',
    'dawn',
    'Wake for Fajr. Take a few moments for morning duas, read from the Quran and choose an intention to carry with you.',
    'quran',
  ],
  [
    'Afternoon',
    'hike',
    'Step outside for a walk. Let a reminder bring you back to a question you wanted to explore or a lesson you started.',
    'fit',
  ],
  [
    'Evening',
    'family',
    'Gather the family for a story or a game. Ask each other which part of the day you would like to remember.',
    'together',
  ],
  [
    'Night',
    'night',
    'Listen to a recitation, reflect on the day and settle in with evening duas. Leave a small intention for tomorrow.',
    'companion',
  ],
];
export const collections = {
  games: [
    [
      'Islamic History Adventures',
      'Adventure',
      'desert',
      'Follow a caravan across a trade route. Gather clues from maps and objects to reconstruct how people lived.',
    ],
    [
      'Arabic Quest',
      'Puzzle',
      'books',
      'Pair sounds and letters to open the doors of a hidden library. Revisit tricky words in the next room.',
    ],
    [
      'Mosque Builder',
      'Simulation',
      'dome',
      'Plan a welcoming courtyard and experiment with geometry, light and accessible spaces for a growing community.',
    ],
    [
      'Patterns of light',
      'Puzzle',
      'dome',
      'Rotate tiles and explore symmetry in mosaics inspired by Islamic art. Work together on a single board.',
    ],
    [
      'Around the table',
      'Family',
      'family',
      'Take turns answering family trivia questions about language, places and history, then explore the story behind each answer.',
    ],
    [
      'The traveller’s choice',
      'Adventure',
      'hike',
      'Choose how a young traveller responds to a series of dilemmas and see how each decision changes the story.',
    ],
    [
      'Orchard mornings',
      'Simulation',
      'garden',
      'Share water, tend fruit trees and prepare a harvest for the neighbours in a gentle simulation.',
    ],
  ],
  originals: [
    [
      'Across the dunes',
      'History',
      'desert',
      'A documentary series tracing the routes that carried books, ideas and craft traditions between cities of Islamic civilization.',
    ],
    [
      'The little gardener',
      'Animation',
      'garden',
      'An animated children’s series about a seed, a patient gardener and the many ways neighbours can help one another.',
    ],
    [
      'The long way home',
      'Short films',
      'family',
      'An everyday Muslim family takes the scenic route home. A conversation between generations changes what they remember about the journey.',
    ],
    [
      'Still waters',
      'Quran',
      'hike',
      'A proposed collection pairing carefully verified recitations with quiet landscape films and minimal on-screen distractions.',
    ],
    [
      'A minute of light',
      'Reminders',
      'faith',
      'Brief daily reflections built around ordinary gestures, from a visit to a neighbour to sharing a meal.',
    ],
    [
      'Under one sky',
      'Ramadan',
      'night',
      'A Ramadan special exploring the different sounds and traditions of preparing for iftar around the world.',
    ],
    [
      'The geometry of light',
      'Education',
      'dome',
      'A visual series for curious minds following artisans as they turn a compass and a straightedge into intricate patterns.',
    ],
  ],
  learning: [
    [
      'Quran Academy',
      'Quran',
      'faith',
      'Begin with a guided reading path and learn how to use translations and context alongside a teacher.',
    ],
    [
      'Tajweed and memorization',
      'Quran',
      'books',
      'Listen, repeat and plan revision sessions. Bring questions about pronunciation to a qualified teacher.',
    ],
    [
      'Islamic Foundations',
      'Foundations',
      'dawn',
      'Build a vocabulary for worship, belief and everyday conduct through short introductory lessons.',
    ],
    [
      'Arabic Academy',
      'Language',
      'books',
      'Trace letter shapes, hear sounds and gradually recognize words in context.',
    ],
    [
      'Islamic History',
      'History',
      'desert',
      'Explore timelines and maps connecting people, cities and ideas across centuries.',
    ],
    [
      'Muslim Children’s Learning',
      'Family',
      'garden',
      'Share an illustrated story, then try a hands-on activity with a parent or carer.',
    ],
    [
      'Family and Marriage Education',
      'Family',
      'family',
      'Use guided discussions to explore communication, kindness and shared responsibilities.',
    ],
    [
      'Daily Learning',
      'Foundations',
      'hike',
      'Choose a short lesson and a single question to revisit later in the day.',
    ],
    [
      'Ramadan Academy',
      'Foundations',
      'night',
      'Prepare as a household and build a reading and reflection plan for the month.',
    ],
  ],
};
export const benefits = [
  ['Premium app experiences', 'More ways to personalize participating apps and organize your routines.'],
  ['Exclusive Originals', 'Additional films and series for the whole family.'],
  ['Advanced companions', 'More options for tailoring a companion to your day.'],
  ['Enhanced learning', 'Extended courses, revision tools and practice activities.'],
  ['Premium games', 'New worlds and family challenges to explore together.'],
  ['Ad-free experiences', 'An uninterrupted experience where available.'],
  ['Early access', 'Opportunities to try new products and help shape them.'],
];
export const ramadan = [
  [
    'Before the month',
    'Choose a Quran reading challenge that leaves room for busy days. Set aside a page in your journal for daily duas.',
  ],
  [
    'From suhoor to iftar',
    'Make a simple schedule for meals, rest and prayer. Adjust your fitness plans to the rhythm of your fasting day.',
  ],
  [
    'A moment each evening',
    'Write down one moment of gratitude and a question to explore. Invite a family member to share a reflection too.',
  ],
  [
    'Around the table',
    'Take turns telling family stories or planning a small act of kindness. Explore our vision for Ramadan Originals.',
  ],
  [
    'Looking ahead to Eid',
    'Plan a visit, make a card together and choose one habit you would like to keep after Ramadan.',
  ],
];
export const articles = [
  [
    'The first quiet minutes',
    'Faith and spirituality',
    'dawn',
    'Before the screen fills with other people’s plans, leave a little space for your own.',
    'Think back to this morning. What was the first thing you reached for after waking? For many of us the same device that wakes us for Fajr also holds a crowded inbox. One tap is enough to let the whole working day into the room.',
    'Try preparing the night before. Leave a bookmark where you want to start reading. Move the app you open without thinking off the first screen. Give the morning one clear starting point.',
    'Some mornings will still be noisy. On those days, the small act of choosing where to begin may be the part you remember.',
  ],
  [
    'A walk between tasks',
    'Muslim lifestyle',
    'hike',
    'A familiar route can give the day a much-needed boundary.',
    'The end of a task used to come with a change of scenery. Now a meeting ends and the next piece of work is already open behind it.',
    'Choose two landmarks close to home. Walk between them after a block of work and pay attention to one thing that has changed since yesterday.',
    'By the time you return, decide which task deserves your attention next. Leave the rest on paper.',
  ],
  [
    'Keep a page for questions',
    'Learning and knowledge',
    'books',
    'A notebook can make room for the part of a lesson you didn’t understand.',
    'Divide a page down the middle. On one side, write the idea you heard in your own words. On the other, write what you would ask if you had another five minutes with the teacher.',
    'Keep the title, page or recording time nearby. A precise reference makes it easier to return to the source and check the context.',
    'When a question involves religious practice, bring that page to someone qualified to guide you.',
  ],
  [
    'Designing a good ending',
    'Technology with purpose',
    'dome',
    'What should a reading app do when you reach your goal?',
    'There is a small moment after the last line of a page when the reader gets to decide what comes next. It is tempting to fill that space with suggestions.',
    'A quieter ending might offer a bookmark, a place for a note and a clear way to close the session. The thought can continue away from the screen.',
    'This is one design test we want to keep using at NOOR. Can someone finish what they came to do and leave easily?',
  ],
  [
    'One question over dinner',
    'Relationships and family',
    'family',
    'Ask about a detail small enough to remember.',
    'How was your day? The question can be difficult to answer when the day was full. Try asking which moment made someone laugh, or who helped them with something.',
    'Offer your own small story first. Give the other person time, even if that means a few quiet minutes while everyone eats.',
    'Return to the detail later in the week. Remembering the name of a classmate or a tricky project can be a way of saying you were listening.',
  ],
  [
    'The shorter version counts',
    'Health and wellbeing',
    'hike',
    'Make a second plan for days when time is short.',
    'A routine designed around a perfect afternoon can be hard to fit into a real one. Think about what you enjoy most about your usual time outside.',
    'If it is the company, invite a friend for a few minutes around the block. If it is the change of scene, sit somewhere with a different view.',
    'Keep this smaller version on your calendar alongside the longer one. Decide which fits when the day arrives.',
  ],
  [
    'Introducing the NOOR family',
    'Product announcements',
    'faith',
    'Our first projects explore reading, routines, relationships and wellbeing.',
    'Quran and Companion approach daily practice from different directions. One begins with a page, the other with a familiar character and a routine.',
    'Together and Sunnah Fit explore the time we share with a spouse and the time we set aside for movement and meals.',
    'These projects are in development. The app directory separates them from earlier ideas, and each has its own interest list.',
  ],
  [
    'From morning to midnight',
    'Behind the scenes',
    'night',
    'Why light became the starting point for this website.',
    'Our first design question was how to show a whole family of products without asking visitors to study a long list. A day offered a natural order.',
    'The low light of morning introduces reading. A path through the hills gives way to an evening with family. At night the colours cool and the pace settles.',
    'Try scrolling through the day again and notice which scene feels closest to your own routine.',
  ],
  [
    'A story carried by objects',
    'NOOR Originals',
    'desert',
    'Inside the idea for Across the dunes.',
    'Imagine opening a history film on a worn book cover. Before a narrator names a city, the viewer sees a repair to the binding and sand in a seam.',
    'Where was it bound? Who carried it? Each question opens a path from an ordinary object to a wider story of travel and exchange.',
    'Across the dunes is a concept. Developing it further would begin with finding documented objects and working with historians to check their stories.',
  ],
  [
    'A journal for the month',
    'Ramadan',
    'night',
    'Three lines to keep beside you through Ramadan.',
    'On the first page, leave room for a sentence about what you hope to make time for. Choose a place where you will see the notebook each evening.',
    'Begin with a detail from the day. Add something someone did for you, then one thing you would like to do tomorrow.',
    'At Eid, read a few entries together if you wish. Keep the private pages for yourself.',
  ],
];
export const policies = {
  privacy: [
    'Privacy Policy',
    'What you share|Forms store your email, selected list or enquiry type, submission time and any message you provide. Please leave sensitive details out of messages.|How it is used|The intended uses are managing requested updates, recording interest and responding to enquiries. This website keeps submissions in a server database. Individual apps may have different practices.|Your choices|Use Account and Data Deletion to request access, correction, withdrawal or removal. Controller details, lawful bases, processors, transfers, retention periods and jurisdiction-specific rights require confirmation before launch.',
  ],
  terms: [
    'Terms of Service',
    'Using this site|Browse the public material for personal information. Respect the rights of creators and obtain permission before redistributing their work.|Product previews|Plans, concept artwork and membership benefits may change. Joining a list does not guarantee access or create a paid subscription.|Responsible use|Do not misuse forms, impersonate others or interfere with the service. Operator identity, age requirements, liability terms, governing law and dispute procedures require review.',
  ],
  cookies: [
    'Cookie Policy',
    'Site preferences|The website does not set advertising or analytics cookies. Motion and sound controls operate within the current page.|Forms|Submissions are sent directly to the website server. You do not need to enable marketing cookies to register interest.|Deployment review|Confirm any cookies or logs introduced by hosting, analytics or future integrations and update consent controls before enabling them.',
  ],
  deletion: [
    'Account and Data Deletion',
    'Website registrations|Use the form below with the email you registered. Identify the list or enquiry and say whether you want to unsubscribe, access, correct or delete your data.|App accounts|Name the relevant app and describe your request. Never include a password, verification code or private journal content.|What happens next|This form records a request. Removal requires identity verification and manual review. Response deadlines, backup handling and retention exceptions need confirmation.',
  ],
  accessibility: [
    'Accessibility',
    'Reading and navigation|Use the skip link, keyboard navigation and expandable sections. Layouts adapt to smaller screens and browser zoom.|Motion and sound|The site follows your reduced-motion preference. Sound starts only on request. Use the motion control on the homepage to pause decorative movement.|Report a barrier|Tell us the page, device and task you were trying to complete. Include assistive technology details only if useful.',
  ],
  content: [
    'Religious Content Policy',
    'Sources and context|Check quotations against identifiable editions, preserve context and distinguish translations and commentary from source text.|Review and differences|Seek qualified scholarly review for religious instruction. Identify legitimate differences of opinion and avoid presenting one position as universal.|Corrections|Report a page and passage with a reference. The proposed process is to check the source, seek appropriate review, correct the item and explain significant changes.',
  ],
  ai: [
    'AI Principles',
    'Limits of assistance|AI-generated information may be wrong. It cannot replace qualified scholarly guidance or issue authoritative religious rulings.|Verification|Ask for sources, check the original context and take personal questions to a qualified scholar. An answer without evidence should be treated as uncertain.|Personal information|Avoid entering private family details or identifying information. AI products should explain what data they use and give people control over it.',
  ],
  safety: [
    'Child and Family Safety',
    'Family participation|Adults should guide children through age-appropriate experiences and handle registrations on their behalf.|Safer design|Avoid unsolicited contact, public child profiles and pressure to purchase. Review content and controls for the intended age group before release.|Concerns|Report the product and issue without sharing a child’s name, image or private information.',
  ],
  advertising: [
    'Advertising Principles',
    'Clear choices|Separate any sponsorship from editorial work and label it where it appears.|Appropriate placements|Keep prayer and reading free from disruptive promotions. Avoid gambling, manipulative purchases and unsuitable advertising in family experiences.|Accountability|Report an inappropriate placement with the product name and where it appeared.',
  ],
  guidelines: [
    'Community Guidelines',
    'Make room for others|Welcome different backgrounds and levels of knowledge. Discuss ideas with care and avoid insults, harassment or pressure.|Respect privacy|Ask before sharing someone else’s story. Never post private messages, contact details or identifying information about children.|Raise a concern|Use Contact to flag abuse or misinformation. Give enough context to locate the issue without repeating private information.',
  ],
};
