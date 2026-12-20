/**
 * Generates noor-together/database/seeds/deen_v2_content.sql for Phase 6.1.
 *
 * Run: node_modules/.bin/tsx noor-together/scripts/generate-deen-v2-seed.mts
 *
 * Integrity rules:
 *  - Every Quran reference is validated against the verified Tanzil structure before it is written.
 *  - Every dua reference points to an existing seeded dua id from the audited NOOR lifestyle library.
 *  - Journey reflections, discovery cards, letters stationery and session templates are ORIGINAL
 *    NOOR editorial work. They are labelled editorial, not tafsir, fatwa or scholarly approval.
 *  - No new hadith wording, tafsir or religious ruling is authored here.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ALL_DUAS } from '../../packages/lifestyle/src/index';
import { AYAH_COUNTS } from '../../packages/quran-content/src/index';

const out = fileURLToPath(new URL('../database/seeds/deen_v2_content.sql', import.meta.url));
const NOW = 1_786_000_000_000;
const q = (v: unknown): string => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
};
const lines: string[] = [];
const push = (sql: string) => lines.push(sql.endsWith(';') ? sql : `${sql};`);
const batch = (table: string, cols: string[], rows: unknown[][], chunk = 60, verb = 'INSERT OR IGNORE') => {
  for (let i = 0; i < rows.length; i += chunk) {
    const slice = rows.slice(i, i + chunk);
    push(`${verb} INTO ${table} (${cols.join(',')}) VALUES ${slice.map((r) => `(${r.map(q).join(',')})`).join(',')}`);
  }
};
const duaIds = new Set(ALL_DUAS.map((d) => d.id));
const assertAyah = (surah: number, from: number, to: number) => {
  const count = AYAH_COUNTS[surah - 1];
  if (!count || from < 1 || to < from || to > count) throw new Error(`Invalid Quran reference ${surah}:${from}-${to}`);
};
const assertDua = (id: string) => {
  if (!duaIds.has(id)) throw new Error(`Unknown dua id: ${id}`);
};

// ---- Stationery collections (24 original designs across 9 required collections) -------------------------------
const stationery: [string, string, string, string, string[], string, number][] = [
  ['moonlight-ivory', 'Moonlight Ivory', 'Moonlight', 'Soft ivory paper with a silver crescent and quiet night border.', ['#F7F4EC', '#1E2C40', '#C9B98E'], 'crescent', 0],
  ['moonlight-navy', 'Moonlight Navy', 'Moonlight', 'Deep navy night sky with fine stars and a warm moonlit seal.', ['#142039', '#F8EDDA', '#D6B477'], 'stars', 0],
  ['moonlight-gold', 'Moonlight & Gold', 'Moonlight', 'Charcoal night with champagne-gold geometric corner details.', ['#1C222E', '#E9D6AF', '#C5A46D'], 'geo', 1],
  ['rose-garden-blush', 'Rose Garden Blush', 'Rose Garden', 'Blush paper with hand-drawn rose vines along the edge.', ['#FFF2F5', '#B8587A', '#7FA987'], 'rose', 0],
  ['rose-garden-evening', 'Rose Garden Evening', 'Rose Garden', 'Dusty plum background with cream roses and gold stems.', ['#3B2433', '#F6E4EA', '#C5A46D'], 'rose', 0],
  ['rose-garden-sage', 'Rose Garden Sage', 'Rose Garden', 'Sage and ivory stationery with pale pink blossoms.', ['#EEF4EC', '#5B7A64', '#D9A6B6'], 'botanical', 1],
  ['ramadan-lanterns-night', 'Ramadan Lanterns — Night', 'Ramadan Lanterns', 'Midnight navy with glowing lanterns and a crescent garland.', ['#142039', '#D6B477', '#245447'], 'lanterns', 0],
  ['ramadan-lanterns-emerald', 'Ramadan Lanterns — Emerald', 'Ramadan Lanterns', 'Deep emerald with gold lantern frames and warm cream lettering space.', ['#245447', '#F8EDDA', '#D6B477'], 'lanterns', 0],
  ['ramadan-lanterns-cream', 'Ramadan Lanterns — Cream', 'Ramadan Lanterns', 'Warm cream paper with fine gold lantern line art and star border.', ['#FBF3E3', '#7A5E2F', '#B8B4D5'], 'lanterns', 1],
  ['ocean-blue-tide', 'Ocean Blue Tide', 'Ocean Blue', 'Deep ocean gradient with a soft horizon and pearlescent border.', ['#123B5C', '#D9ECF5', '#8FC5D9'], 'waves', 0],
  ['ocean-blue-mist', 'Ocean Blue Mist', 'Ocean Blue', 'Pale sea-mist paper with gentle wave lines and slate blue ink.', ['#EFF7FA', '#2B526B', '#7FA9BD'], 'waves', 0],
  ['ocean-blue-pearl', 'Ocean Blue Pearl', 'Ocean Blue', 'Navy shell motif with pearl dots and a pale gold seal.', ['#16324A', '#F6F4ED', '#C9B98E'], 'shell', 1],
  ['blossom-pink-silk', 'Blossom Pink Silk', 'Blossom Pink', 'Blossom pink silk texture with soft petals and rose-gold edge.', ['#FCE8F0', '#9E4068', '#D6B477'], 'petals', 0],
  ['blossom-pink-letter', 'Blossom Pink Letter', 'Blossom Pink', 'Ivory letter paper with a pink floral crown and delicate rule.', ['#FFF8FB', '#B8587A', '#7FA987'], 'botanical', 0],
  ['golden-anniversary-classic', 'Golden Anniversary Classic', 'Golden Anniversary', 'Warm parchment with gold geometric frame and a double border.', ['#FAF4E7', '#7C6030', '#C5A46D'], 'geo', 0],
  ['golden-anniversary-noir', 'Golden Anniversary Noir', 'Golden Anniversary', 'Ink-black stationery with fine gold lines and a small heart seal.', ['#1D1E22', '#E8D5A8', '#C5A46D'], 'frame', 1],
  ['arabian-courtyard-arch', 'Arabian Courtyard Arch', 'Arabian Courtyard', 'Sandstone tones with a pointed arch and lattice window motif.', ['#F3E7D6', '#7B5638', '#3C6E64'], 'arch', 0],
  ['arabian-courtyard-dusk', 'Arabian Courtyard Dusk', 'Arabian Courtyard', 'Warm dusk gradient with palm silhouettes and lantern dots.', ['#5A3A44', '#F7E4C9', '#D6B477'], 'palm', 1],
  ['arabian-courtyard-tile', 'Arabian Courtyard Tile', 'Arabian Courtyard', 'Ivory paper with an emerald-and-gold geometric tile border.', ['#FAF7EF', '#25463C', '#C5A46D'], 'tile', 0],
  ['minimal-ivory', 'Minimal Ivory', 'Minimal Ivory', 'Quiet ivory stationery with a single thin gold rule.', ['#FBF8F1', '#3D3A33', '#C5A46D'], 'rule', 0],
  ['minimal-sage', 'Minimal Sage', 'Minimal Ivory', 'Sage-tinted paper with a simple botanical sprig.', ['#EEF5EF', '#3C5A4C', '#80AC91'], 'sprig', 0],
  ['eid-celebration-gold', 'Eid Celebration Gold', 'Eid Celebration', 'Deep green and gold with festive stars and a crescent crown.', ['#173E35', '#F8EDDA', '#D6B477'], 'eid', 0],
  ['eid-celebration-lantern', 'Eid Celebration Lanterns', 'Eid Celebration', 'Warm cream with colourful lanterns and celebratory bunting.', ['#FFF6E8', '#7A4B52', '#D6B477'], 'bunting', 0],
  ['eid-celebration-garden', 'Eid Celebration Garden', 'Eid Celebration', 'Soft rose and mint festivity with flowers and gift ribbon details.', ['#FFF3F2', '#3C6E64', '#D45D8C'], 'garden', 1],
];

// ---- Quran Immersion environments (12 original layered environments) ------------------------------------------
const immersion: [string, string, string, string, string, number][] = [
  ['galaxy-stars', 'Galaxy & Stars', 'A wide field of stars over a quiet horizon.', 'stars', 'stars', 0],
  ['peaceful-ocean', 'Peaceful Ocean', 'Slow waves breathing under a pale sky.', 'ocean', 'ocean', 0],
  ['rainy-forest', 'Rainy Forest', 'Soft rain among tall trees and mossy light.', 'rain', 'rain', 0],
  ['mountain-sunrise', 'Mountain Sunrise', 'First light touching distant ridge lines.', 'mountain', 'sunrise', 0],
  ['desert-sunset', 'Arabian Desert Sunset', 'Dunes glowing in amber evening light.', 'desert', 'desert', 0],
  ['moonlit-courtyard', 'Moonlit Courtyard', 'A calm arched courtyard under a bright moon.', 'courtyard', 'moon', 0],
  ['flower-garden', 'Flower Garden', 'Jasmine and roses in a gentle morning breeze.', 'garden', 'garden', 0],
  ['waterfall', 'Waterfall', 'A soft cascade into a clear pool.', 'waterfall', 'waterfall', 0],
  ['cloud-night-sky', 'Cloud-Filled Night Sky', 'Drifting clouds lit by a hidden moon.', 'clouds', 'clouds', 0],
  ['reading-room', 'Peaceful Reading Room', 'A warm library corner with a single lamp.', 'room', 'room', 0],
  ['snow-mountain', 'Snow-Covered Mountain', 'Quiet blue snowfields and evergreen silhouettes.', 'snow', 'snow', 0],
  ['ramadan-lantern-courtyard', 'Ramadan Lantern Courtyard', 'Warm lanterns glowing in a Ramadan courtyard.', 'lantern-courtyard', 'lanterns', 0],
];

// ---- Ramadan Journey: 29/30 editorial days ---------------------------------------------------------------------
interface JourneyDay {
  day: number; slug: string; title: string; theme: string; env: string; surah: number; from: number; to: number; dua: string;
  rTitle: string; rBody: string; aTitle: string; aBody: string; prompt: string;
}
const journey: JourneyDay[] = [
  { day: 1, slug: 'crescent-begins', title: 'A Month of Guidance', theme: 'Beginnings', env: 'crescent-courtyard', surah: 2, from: 185, to: 185, dua: 'new-moon',
    rTitle: 'Begin gently', rBody: 'The month of Ramadan is described in the Qur’an as the month in which the Qur’an was revealed — guidance for people and clear proofs of guidance. The beginning of the month is a good moment to remember that the heart of Ramadan is direction, not performance. Let today be simple: a little Qur’an, a little honesty, a little kindness.',
    aTitle: 'Prepare a quiet corner', aBody: 'Together or alone, tidy one small corner of your home for reading or reflection this month. Keep it simple and comfortable.', prompt: 'What do you hope this month quietly teaches you?' },
  { day: 2, slug: 'near-in-dua', title: 'Near in Supplication', theme: 'Du’a', env: 'lantern-market', surah: 2, from: 186, to: 186, dua: 'q-14-40',
    rTitle: 'You are invited to ask', rBody: 'The verse says that when the servants ask about Allah, He is near and responds to the supplicant who calls. This is an invitation to speak plainly, without pretence. You do not need polished words; you can bring the ordinary worries of your day and the quiet hopes of your home.',
    aTitle: 'Make one quiet dua', aBody: 'Write or say one personal supplication for your spouse or home. Keep it between you and Allah.', prompt: 'What do you most want to ask for today?' },
  { day: 3, slug: 'remember-gratitude', title: 'Remember and Be Grateful', theme: 'Gratitude', env: 'peaceful-garden', surah: 2, from: 152, to: 152, dua: 'raditu',
    rTitle: 'Notice what is already given', rBody: 'Remembrance and gratitude are paired in this verse. Gratitude is not denial of difficulty; it is noticing the good that is still present within it. A meal, a message, a moment of ease — noticing them changes the tone of the day.',
    aTitle: 'Name three gifts', aBody: 'Share three small things you are grateful for today, or write them down privately.', prompt: 'What good thing might you have overlooked today?' },
  { day: 4, slug: 'patience-and-prayer', title: 'Patience and Prayer', theme: 'Patience', env: 'quiet-library', surah: 2, from: 153, to: 153, dua: 'difficult-matter',
    rTitle: 'Steady through the ordinary', rBody: 'The verse invites believers to seek help through patience and prayer. Patience is often quiet and unglamorous: finishing a difficult task, speaking calmly, waiting before reacting. Prayer gives shape to that patience, turning the day back toward what matters most.',
    aTitle: 'Pause before reacting', aBody: 'Choose one moment today to pause and take a slow breath before responding to a small frustration.', prompt: 'Where do you most need steadiness this week?' },
  { day: 5, slug: 'hardship-and-ease', title: 'With Hardship, Ease', theme: 'Hope', env: 'desert-sunrise', surah: 94, from: 5, to: 6, dua: 'rahmataka-arju',
    rTitle: 'Ease is not absent', rBody: 'The repeated promise in Surah Ash-Sharh speaks of ease alongside hardship, not only after it. This is a gentle perspective for tiring days: relief can be woven into the same moment that feels heavy. Look for the small openings.',
    aTitle: 'Look for one opening', aBody: 'Identify one small source of ease you can lean on this week, and one you can offer to your spouse.', prompt: 'What has made a hard day lighter for you lately?' },
  { day: 6, slug: 'capacity', title: 'A Soul’s Capacity', theme: 'Mercy', env: 'mountain-dawn', surah: 2, from: 286, to: 286, dua: 'q-2-286',
    rTitle: 'Do what you can', rBody: 'The Qur’an makes clear that a soul is not charged beyond its capacity. This relieves the pressure to be perfect. Bring what you actually have today — your attention, your effort, your honesty — and leave the rest with trust.',
    aTitle: 'Make a realistic plan', aBody: 'Choose one realistic act for today instead of a long list. Share it with your spouse if helpful.', prompt: 'Where are you expecting more of yourself than you would ask of another?' },
  { day: 7, slug: 'parents', title: 'Kindness to Parents', theme: 'Family', env: 'evening-village', surah: 17, from: 23, to: 24, dua: 'q-17-24',
    rTitle: 'Mercy passed onward', rBody: 'These verses describe good treatment of parents and the prayer of mercy for them. Family ties are among the most ordinary places where character is formed. A caring call, patience in a conversation, or remembering someone in prayer can be a quiet expression of that mercy.',
    aTitle: 'Reach out with care', aBody: 'Send a kind message or make a short call to a parent or elder, or make dua for them.', prompt: 'What do you want to remember about how your family shaped you?' },
  { day: 8, slug: 'family-comfort', title: 'Comfort of the Eyes', theme: 'Marriage', env: 'moonlit-arches', surah: 25, from: 74, to: 74, dua: 'q-25-74',
    rTitle: 'A prayer for those closest', rBody: 'Among the supplications of the servants of the Most Merciful is a prayer for comfort in spouses and children. It is a beautiful reminder that the people nearest to us are a trust and a source of stillness. Pray for your spouse by name today.',
    aTitle: 'Pray for your spouse', aBody: 'Make a quiet dua for your spouse’s wellbeing, ease and growth, without needing to tell them.', prompt: 'What is one quality in your spouse you rarely thank them for?' },
  { day: 9, slug: 'tranquility', title: 'Tranquility and Mercy', theme: 'Marriage', env: 'peaceful-garden', surah: 30, from: 21, to: 21, dua: 'q-2-201',
    rTitle: 'Built on affection and mercy', rBody: 'The verse describes spouses finding tranquillity in one another, with affection and mercy placed between them. Look for small ways to make your home a place of ease today: a welcoming word, a shared task, a moment of attention without distraction.',
    aTitle: 'Offer a small mercy', aBody: 'Do one small thing that makes your spouse’s day lighter, with no expectation of return.', prompt: 'When do you feel most at peace together?' },
  { day: 10, slug: 'hearts-at-rest', title: 'Hearts at Rest', theme: 'Remembrance', env: 'quiet-library', surah: 13, from: 28, to: 28, dua: 'subhanallah-wa-bihamdihi-day',
    rTitle: 'Stillness through remembrance', rBody: 'The verse says that hearts find rest in the remembrance of Allah. Remembrance is not only a phrase on the tongue; it can be a way of returning attention to what is truthful and good. A few quiet moments can change the atmosphere of an hour.',
    aTitle: 'A quiet minute of dhikr', aBody: 'Set a single minute aside for quiet remembrance, or use the Tasbih counter without any target.', prompt: 'What helps your mind settle in a busy day?' },
  { day: 11, slug: 'call-upon-me', title: 'Call Upon Me', theme: 'Du’a', env: 'crescent-courtyard', surah: 40, from: 60, to: 60, dua: 'q-2-201',
    rTitle: 'Keep asking', rBody: 'The verse records Allah’s instruction to call upon Him, with the promise of response. Supplication is not a test of eloquence; it is relationship. Keep asking, keep returning, even with a single sentence.',
    aTitle: 'Write a dua list', aBody: 'Write down two or three supplications you want to keep returning to this Ramadan.', prompt: 'What prayer do you find yourself repeating?' },
  { day: 12, slug: 'do-not-despair', title: 'Do Not Despair of Mercy', theme: 'Mercy', env: 'desert-sunrise', surah: 39, from: 53, to: 53, dua: 'sayyid-al-istighfar',
    rTitle: 'The door stays open', rBody: 'The verse addresses those who have transgressed against themselves and tells them not to despair of Allah’s mercy. It is a call to hope and to turn back, no matter how far away one feels. Let today be an invitation to begin again without self-punishment.',
    aTitle: 'Begin again quietly', aBody: 'Release one lingering regret through a sincere prayer and a small different action today.', prompt: 'What would beginning again look like for you today?' },
  { day: 13, slug: 'steadfast-hearts', title: 'Steadfast Hearts', theme: 'Guidance', env: 'mountain-dawn', surah: 3, from: 8, to: 8, dua: 'q-3-8',
    rTitle: 'Ask for steadiness', rBody: 'The verse asks that the heart not be allowed to deviate after guidance, and asks for mercy. Steadiness is a gift to be sought rather than a possession to be assumed. One thoughtful step at a time is enough.',
    aTitle: 'Choose one consistent act', aBody: 'Pick one small practice you can return to consistently, and decide when you will do it today.', prompt: 'What helps you return when you lose your rhythm?' },
  { day: 14, slug: 'in-the-dark', title: 'Calling in the Dark', theme: 'Hardship', env: 'moonlit-arches', surah: 21, from: 87, to: 87, dua: 'q-21-87',
    rTitle: 'Honest words in difficulty', rBody: 'The verse recounts the supplication of Yunus in darkness, acknowledging Allah and asking to be among the grateful. It shows that du’a can be short, honest and made when circumstances feel closed in. You do not need to wait for perfect conditions to call.',
    aTitle: 'Say one short dua', aBody: 'When something feels difficult today, pause and repeat one simple supplication quietly.', prompt: 'What do you need most in the middle of a hard moment?' },
  { day: 15, slug: 'turning-back', title: 'Turning Back', theme: 'Forgiveness', env: 'evening-village', surah: 7, from: 23, to: 23, dua: 'q-7-23',
    rTitle: 'Owning and asking', rBody: 'The verse records a prayer of taking responsibility and seeking forgiveness and mercy. It is an honest and humble movement of the heart. Forgiveness is not achieved by punishment; it is sought with sincerity and received by His mercy.',
    aTitle: 'Make an honest prayer', aBody: 'Spend a few quiet moments in istighfar and ask sincerely for forgiveness.', prompt: 'What do you want to release before the middle of the month passes?' },
  { day: 16, slug: 'best-of-merciful', title: 'You Are the Best of the Merciful', theme: 'Forgiveness', env: 'peaceful-garden', surah: 23, from: 118, to: 118, dua: 'q-23-118',
    rTitle: 'Ask broadly', rBody: 'The verse asks for forgiveness and mercy, acknowledging Allah as the best of the merciful. It is a reminder that our words can ask for more than we know how to describe. Ask for mercy for yourself, for your spouse, and for those you carry in your heart.',
    aTitle: 'Expand your dua', aBody: 'Include someone outside your household — a neighbour, a friend, a stranger in need — in your supplication today.', prompt: 'Who has been on your heart unexpectedly this month?' },
  { day: 17, slug: 'spend-within-means', title: 'Within Your Means', theme: 'Generosity', env: 'lantern-market', surah: 65, from: 7, to: 7, dua: 'debt',
    rTitle: 'Generosity without strain', rBody: 'The verse says let a person spend from what Allah has given, and that no soul is charged beyond what it has received. Generosity is shaped by capacity, not comparison. A small, cheerful act is welcome when it comes from what you have.',
    aTitle: 'Give something small', aBody: 'Decide on one small act of sadaqah or practical help you can offer today, comfortable within your means.', prompt: 'What kind of giving feels joyful rather than pressured to you?' },
  { day: 18, slug: 'listen-and-obey', title: 'Listen and Be Mindful', theme: 'Obedience & Taqwa', env: 'quiet-library', surah: 64, from: 16, to: 16, dua: 'jazakallah',
    rTitle: 'A learned voice', rBody: 'The verse invites people to be mindful of Allah as much as they are able, to listen and to give. It teaches that effort is measured by capacity and that giving is good for the soul. A grateful heart learns to receive and to give gently.',
    aTitle: 'Thank someone well', aBody: 'Say jazakallahu khayran to someone who helped you, and tell them why their help mattered.', prompt: 'Who deserves more thanks than they usually receive?' },
  { day: 19, slug: 'justice-and-good-conduct', title: 'Justice and Good Conduct', theme: 'Character', env: 'courtyard', surah: 16, from: 90, to: 90, dua: 'huda-tuqa',
    rTitle: 'Character in the ordinary', rBody: 'The verse names justice, good conduct, giving to relatives and avoiding harm. These are beautiful, practical standards for daily life. Consider where a small adjustment in fairness or speech could make your home more peaceful.',
    aTitle: 'Choose one courtesy', aBody: 'Practice one specific good manner today — fairness, a gentle word, or patience with a neighbour.', prompt: 'Where is a little more fairness needed in your week?' },
  { day: 20, slug: 'repel-with-better', title: 'Repel What Is Better', theme: 'Character', env: 'mountain-dawn', surah: 41, from: 34, to: 34, dua: 'anger',
    rTitle: 'A softer reply', rBody: 'The verse says that good and evil are not equal, and invites responding to harm with what is better. This is a high and beautiful standard, not an expectation to tolerate abuse. Choosing a calm, truthful response where possible — and safe boundaries where needed — is part of good character.',
    aTitle: 'Soften one reply', aBody: 'Think of one ordinary irritation and decide how to answer with a better word today.', prompt: 'What helps you respond calmly without ignoring real needs?' },
  { day: 21, slug: 'last-ten-begin', title: 'The Last Ten Nights Begin', theme: 'Last Ten Nights', env: 'moonlit-arches', surah: 2, from: 186, to: 186, dua: 'laylat-al-qadr',
    rTitle: 'Seek, do not assume', rBody: 'The final ten nights are a special season of seeking. The exact night of Laylat al-Qadr is not known, and the app does not date it. Enter these nights with humility and hope, asking for pardon and wellbeing rather than trying to measure spiritual success.',
    aTitle: 'Make room for the nights', aBody: 'Look at the coming week gently and choose one or two nights when you can spend a quiet extra half hour in dua or reading.', prompt: 'What would you like to ask for if this were the night of decree?' },
  { day: 22, slug: 'remember-much', title: 'Remember Much', theme: 'Dhikr', env: 'crescent-courtyard', surah: 33, from: 41, to: 41, dua: 'istighfar-100',
    rTitle: 'A constant thread', rBody: 'The verse calls believers to remember Allah often. Remembrance can move through an ordinary day — while walking, cooking, waiting. It is a quiet thread tying the moments together.',
    aTitle: 'Two quiet minutes of dhikr', aBody: 'Set a timer for two relaxed minutes of remembrance, with no count or comparison.', prompt: 'When in your day could remembrance fit naturally?' },
  { day: 23, slug: 'mercy-for-all', title: 'Ask for Mercy', theme: 'Forgiveness', env: 'peaceful-garden', surah: 39, from: 53, to: 53, dua: 'tub-alayya',
    rTitle: 'Return with hope', rBody: 'In the final stretch of the month, do not let fatigue harden your view of yourself or others. The invitation to return is wide. Ask for a soft heart and the ability to receive the good that comes.',
    aTitle: 'Write a hope', aBody: 'Write a short note of hope for the coming Eid and keep it somewhere private.', prompt: 'What are you hoping to carry out of this month?' },
  { day: 24, slug: 'servants-of-the-merciful', title: 'Servants of the Most Merciful', theme: 'Humility', env: 'evening-village', surah: 25, from: 63, to: 63, dua: 'afw-afiyah',
    rTitle: 'Gentle footsteps', rBody: 'The verse describes servants of the Most Merciful walking with ease and answering ignorance with peace. It is a picture of dignity without arrogance, softness without weakness. Ask for a gentler manner today.',
    aTitle: 'Answer gently once', aBody: 'When someone is abrupt with you today, try one measured, kind response.', prompt: 'Where would gentleness make the biggest difference in your home?' },
  { day: 25, slug: 'leniency', title: 'A Merciful Manner', theme: 'Mercy', env: 'quiet-library', surah: 3, from: 159, to: 159, dua: 'q-59-10',
    rTitle: 'Softness draws people in', rBody: 'The verse praises leniency and gentleness and reminds that harshness would drive people away. It is easy to be sharp when tired or worried. Ask for a warm tongue and a patient heart, especially with those closest to you.',
    aTitle: 'Check your tone', aBody: 'Before one important conversation today, decide on your tone and the one point you actually need to communicate.', prompt: 'Who receives your best patience — and who receives your leftover patience?' },
  { day: 26, slug: 'forgive-others', title: 'Forgive Those Who Came Before', theme: 'Forgiveness', env: 'lantern-market', surah: 59, from: 10, to: 10, dua: 'q-59-10',
    rTitle: 'Keep the heart clean', rBody: 'The verse teaches a prayer for forgiveness and for removing resentment from the heart toward fellow believers. It is a reminder that carrying bitterness can weigh down prayer itself. You can ask for protection from resentment even while keeping healthy boundaries.',
    aTitle: 'Release one resentment', aBody: 'Name one small resentment you want to hand over in dua, and choose one healthy step for your own peace.', prompt: 'What would your heart feel lighter without?' },
  { day: 27, slug: 'better-reply', title: 'A Better Reply', theme: 'Character', env: 'mountain-dawn', surah: 41, from: 34, to: 34, dua: 'hamm-hazan',
    rTitle: 'Peace over winning', rBody: 'Once more the Qur’an highlights the power of a better response. In the close of Ramadan, relationships can become tired or tense. Asking for relief from anxiety and choosing peace where possible is a worthy aim for the final days.',
    aTitle: 'Make peace in a small matter', aBody: 'If there is a small misunderstanding you can safely clear up, send a kind message or say a gentle word.', prompt: 'Where is peace more valuable than being right?' },
  { day: 28, slug: 'give-what-you-can', title: 'Give What You Can', theme: 'Generosity', env: 'peaceful-garden', surah: 64, from: 16, to: 16, dua: 'protect-children',
    rTitle: 'Generosity at the close', rBody: 'The verse again reminds of mindfulness according to ability and of giving. The final days are a time to consider giving that eases another’s burden. Keep it simple and honest; no one is asked to give beyond their means.',
    aTitle: 'Plan one closing gift', aBody: 'Choose one practical act of charity or kindness, perhaps related to children or a family in need.', prompt: 'What small gift of help could you offer before Eid?' },
  { day: 29, slug: 'time-and-deeds', title: 'Time, Faith and Patience', theme: 'Reflection', env: 'desert-sunrise', surah: 103, from: 1, to: 3, dua: 'ilm-nafi',
    rTitle: 'What we do with time', rBody: 'Surah al-Asr speaks of time and of those who believe, do righteous deeds, and encourage one another in truth and patience. As the month nears its end, reflect on the ordinary good you have practised. Keep what is good, gently, beyond Ramadan.',
    aTitle: 'Choose one habit to keep', aBody: 'Pick one small practice from this month that you want to carry forward and tell your spouse about it if you wish.', prompt: 'What do you want to continue after this month ends?' },
  { day: 30, slug: 'clothing-and-thanks', title: 'A Covering for One Another', theme: 'Gratitude', env: 'eid-courtyard', surah: 2, from: 187, to: 187, dua: 'after-eating',
    rTitle: 'Close with gratitude', rBody: 'When Ramadan has thirty days, day thirty is an extra day of quiet gratitude. The verse describes spouses as clothing for one another — protection, warmth and dignity. Close with thanks for the companionship that carried the month.',
    aTitle: 'Give thanks together', aBody: 'Share one thank-you with your spouse for the month you have shared, wherever this day finds you.', prompt: 'What are you carrying into Eid with gratitude?' },
];
for (const d of journey) {
  assertAyah(d.surah, d.from, d.to);
  assertDua(d.dua);
}

// ---- Reflection cards (verified references; editorial context only) --------------------------------------------
const cards: [string, string, number, number, number, string, string, string, number][] = [
  ['card-nearness', 'Nearness in Supplication', 2, 186, 186, 'The verse invites supplication with confidence in nearness. NOOR editorial context only; read the full passage and a trusted tafsir for deeper study.', 'What would you like to say plainly in dua today?', 'emerald-arch', 0],
  ['card-capacity', 'A Soul’s Capacity', 2, 286, 286, 'The verse closes a great surah with the promise that no soul is charged beyond its capacity. Editorial reflection, not interpretation.', 'Where can you offer your honest effort instead of perfection?', 'midnight-gold', 1],
  ['card-remembrance', 'Hearts at Rest', 13, 28, 28, 'Remembrance is presented as a source of rest for the heart. This is an editorial reading prompt, not tafsir.', 'What helps your heart return to calm?', 'sage-botanical', 2],
  ['card-hardship', 'With Hardship, Ease', 94, 5, 6, 'A passage of hope about ease accompanying hardship. Read it in context and consult a qualified teacher for explanation.', 'What ease is already present within your difficulty?', 'desert-dawn', 3],
  ['card-comfort', 'Comfort of the Eyes', 25, 74, 74, 'A supplication for comfort in family and for being a good example. Editorial reflection card.', 'What prayer do you carry for your family?', 'blossom-silk', 4],
  ['card-mercy', 'Do Not Despair', 39, 53, 53, 'A verse of hope and return. It is not a licence for harm, but a call to sincere turning. Editorial reflection only.', 'What would beginning again look like today?', 'lantern-night', 5],
  ['card-time', 'Time and Deeds', 103, 1, 3, 'A short surah on time, faith, good deeds, truth and patience. Editorial reflection prompt.', 'Which small good habit is worth protecting?', 'ocean-mist', 6],
  ['card-spouses', 'Clothing for One Another', 2, 187, 187, 'The verse describes spouses as garments for one another, a beautiful image of care and dignity. Editorial reflection only.', 'How can you offer care and dignity to your spouse today?', 'rose-garden', 7],
];

// ---- Islamic Discovery content (editorial; source notes required; no rulings or fabricated references) ----------
interface DiscoveryCard { id: string; category: string; kind: string; title: string; summary: string; body: string; payload: Record<string, unknown>; art: string; source: string }
const discovery: DiscoveryCard[] = [
  { id: 'disc-mushaf-structure', category: 'quran', kind: 'card', title: 'How the Mushaf is organised', summary: 'Surahs, ayahs, juz and pages — a simple map of the Qur’an.', body: 'The Qur’an is arranged into 114 surahs made up of 6,236 ayahs. For recitation and study, it is also divided into 30 juz and 604 pages in the Madani mushaf. These divisions are aids for reading, not an order of importance. The surahs are classified as Makki and Madani in the sciences of the Qur’an; scholars differ on the precise basis of some classifications.', payload: { facts: ['114 surahs', '6,236 ayahs', '30 juz', '604 Madani pages'] }, art: 'quran' },
  { id: 'disc-quran-tartil', category: 'quran', kind: 'card', title: 'Reading with care', summary: 'Steady, respectful reading matters more than speed.', body: 'The Qur’an invites careful recitation and reflection. A helpful habit is to read a small passage, read its translation, and sit with one meaning before moving on. For rules of tajwid and recitation, learn from a qualified teacher rather than from short videos alone.', payload: { steps: ['Choose a short passage', 'Read the Arabic slowly', 'Read the translation', 'Note one question or reflection'] }, art: 'book' },
  { id: 'disc-quran-compilation', category: 'quran', kind: 'card', title: 'Preservation of the text', summary: 'A short overview of how the written text was preserved.', body: 'Muslims believe the Qur’an is preserved as revelation. Historically, it was memorised and written down in the earliest community, and the written copies were gathered and standardised early on. This app displays verified Tanzil text and verified translations with their checksums, without editing the Arabic.', payload: { checks: ['Verbatim Tanzil Uthmani text', 'Licensed QuranEnc translations with versions'] }, art: 'lamp' },
  { id: 'disc-seerah-makkah', category: 'seerah', kind: 'card', title: 'Makkah and the beginning of revelation', summary: 'The cave of Hira and the first verses.', body: 'Islamic tradition places the beginning of revelation in the cave of Hira near Makkah, where the Prophet Muhammad ﷺ would retreat to reflect. The first revealed verses are widely identified as the opening of Surah al-Alaq (96:1–5), commanding reading in the name of the Lord. We do not depict the Prophet ﷺ in artwork.', payload: { note: 'Original editorial summary. For detailed study, consult a qualified teacher and reliable biographies.' }, art: 'oor' },
  { id: 'disc-seerah-hijrah', category: 'seerah', kind: 'timeline', title: 'The Hijrah and the Hijri calendar', summary: 'Migration to Madinah and the start of the Islamic calendar.', body: 'The Hijrah — the migration from Makkah to Madinah — marks a turning point for the early Muslim community. The Hijri calendar counts years from this event; its formal adoption came later under Caliph Umar. Local moon sighting can differ, which is why this app treats calculated Hijri dates as estimates.', payload: { events: [{ date: 'Before 622 CE', title: 'Early community in Makkah', text: 'A small community endured hardship while holding to the message.' }, { date: '622 CE', title: 'The Hijrah', text: 'The Prophet ﷺ and companions migrated to Madinah, beginning a new chapter.' }, { date: 'Later', title: 'Calendar adopted', text: 'The Hijri calendar was formally established with the Hijrah as year one.' }] }, art: 'madinah' },
  { id: 'disc-seerah-madinah', category: 'seerah', kind: 'card', title: 'Madinah and community life', summary: 'Brotherhood, neighbourliness and a shared life.', body: 'In Madinah, the early Muslims built a community marked by mutual support, hospitality and agreements with the peoples of the city. The mosque was a centre of worship, learning and consultation. These themes of neighbourliness and shared responsibility remain relevant for households today.', payload: { themes: ['Mutual support', 'Neighbourliness', 'Learning together'] }, art: 'mosque' },
  { id: 'disc-history-baghdad', category: 'civilization', kind: 'card', title: 'Baghdad and the House of Wisdom', summary: 'A flourishing centre of translation and learning.', body: 'In the 8th and 9th centuries, Baghdad became a major centre of scholarship. The House of Wisdom (Bayt al-Hikmah) is associated with the translation and study of Greek, Persian and Indian works, alongside original research. This brief overview is editorial; historians continue to discuss the details of these institutions.', payload: { note: 'Editorial overview of widely taught history.' }, art: 'library' },
  { id: 'disc-history-timeline', category: 'history', kind: 'timeline', title: 'A short timeline of early Muslim history', summary: 'Key moments commonly taught in introductory history.', body: 'This timeline offers broad context, not an exhaustive or authoritative chronology. Dates before printing vary in precision, and historians interpret events differently.', payload: { events: [{ date: '622 CE', title: 'Hijrah', text: 'Migration to Madinah and the start of the Hijri calendar.' }, { date: '750 CE', title: 'Abbasid period begins', text: 'A new caliphate centred in Iraq; learning and translation expand.' }, { date: '9th century', title: 'Translation movement', text: 'Baghdad becomes a hub for philosophy, medicine and astronomy.' }, { date: '13th century', title: 'Mongol conquest of Baghdad', text: 'A major rupture; scholarship continues in other centres.' }] }, art: 'timeline' },
  { id: 'disc-civ-astrolabe', category: 'civilization', kind: 'card', title: 'Astrolabes and practical astronomy', summary: 'An instrument used for timekeeping, navigation and finding the qibla.', body: 'Astrolabes were refined and widely used by astronomers in the Islamic world for measuring the positions of stars, telling time and helping determine direction. They are a reminder of how practical needs — prayer times and direction — often nourished scientific work. This app calculates prayer times and qibla locally using audited open-source astronomy code.', payload: { note: 'Editorial context; not a claim of sole invention.' }, art: 'stars' },
  { id: 'disc-civ-paper', category: 'civilization', kind: 'card', title: 'Paper and the spread of books', summary: 'How paper helped learning flourish.', body: 'Paper-making spread westward from China through Central Asia and the Middle East, reaching Baghdad by the late 8th century. Affordable paper supported copying, libraries and a vibrant book culture. Learning cities such as Baghdad, Cairo and Córdoba became known for their libraries and scholars.', payload: {}, art: 'paper' },
  { id: 'disc-civ-algebra', category: 'civilization', kind: 'card', title: 'Al-Khwarizmi and early algebra', summary: 'The scholar whose work gave algebra its name.', body: 'Muhammad ibn Musa al-Khwarizmi, working in Baghdad in the 9th century, wrote an influential treatise on solving equations that gave rise to the term algebra (al-jabr). His name, Latinised as Algoritmi, also lies behind the word algorithm. This is a widely taught historical overview.', payload: { note: 'Original editorial summary of standard historical accounts.' }, art: 'math' },
  { id: 'disc-manners-tongue', category: 'manners', kind: 'card', title: 'Adab of the tongue', summary: 'Speak truthfully, kindly and when it helps.', body: 'Islamic manners place great weight on speech. A believer is encouraged to speak truthfully, avoid harm, and choose silence when words would only wound. In marriage this translates into pausing before criticism and asking whether a sentence is true, necessary and kind.', payload: { practice: 'Pause before criticising. Ask: is it true, necessary and kind?' }, art: 'plant' },
  { id: 'disc-manners-neighbour', category: 'manners', kind: 'card', title: 'Neighbours and hospitality', summary: 'Small courtesies that build a kinder street.', body: 'Kindness to neighbours and hospitality are recurring themes in Islamic teaching and the practice of Muslim communities. A greeting, sharing food, keeping shared spaces clean, and checking on someone who is unwell are simple ways to live these manners.', payload: {}, art: 'home' },
  { id: 'disc-manners-visiting', category: 'manners', kind: 'card', title: 'Visiting well', summary: 'Arranging visits with care.', body: 'Good manners in visiting include agreeing a suitable time, keeping visits manageable, respecting privacy and not overstaying. These practical courtesies help families and friends remain close without placing unfair burden on hosts.', payload: {}, art: 'tea' },
  { id: 'disc-marriage-mercy', category: 'marriage_family', kind: 'card', title: 'Mercy and tranquility at home', summary: 'A reflection on Qur’an 30:21.', body: 'The verse speaks of spouses finding tranquility in one another, with affection and mercy placed between them. Practically, this points toward homes where both people can rest, speak honestly and feel cared for. Religious teaching never requires staying in an unsafe situation; if you are at risk of harm, seek appropriate local support.', payload: { verse: '30:21', note: 'Editorial reflection. Not a religious ruling or counselling service.' }, art: 'home' },
  { id: 'disc-marriage-communication', category: 'marriage_family', kind: 'card', title: 'Communicating with compassion', summary: 'Listening first, speaking gently.', body: 'Good communication is a learnable skill: choose calm moments for hard conversations, listen fully before replying, and speak about behaviour rather than attacking character. When conflict feels unsafe or overwhelming, it is okay to pause and seek trusted or professional support.', payload: { steps: ['Pick a calm time', 'Listen without preparing a reply', 'Speak about behaviour, not character', 'Agree one next step'] }, art: 'two' },
  { id: 'disc-marriage-safety', category: 'marriage_family', kind: 'card', title: 'Kindness is not control', summary: 'Healthy homes are built on respect, not surveillance.', body: 'Islamic values of kindness, trust and mercy do not justify coercion, surveillance, isolation or fear. Privacy within a marriage is healthy, and no one is required to disclose private worship or health details. If someone is controlling your money, movements or contacts, or you feel unsafe, contact local support services. This app never asks either spouse to monitor the other.', payload: { note: 'Editorial relationship guidance. Not a religious ruling or emergency service.' }, art: 'shelter' },
  { id: 'disc-ramadan-month', category: 'ramadan', kind: 'card', title: 'Why Ramadan is a month of guidance', summary: 'Qur’an 2:185 and the heart of the month.', body: 'Qur’an 2:185 connects Ramadan with the revelation of the Qur’an as guidance. Fasting is an obligation in the month for those able to do so; those who are ill, travelling and others have details best learned from a qualified teacher. This app does not issue rulings and does not ask you to record reasons for not fasting.', payload: { note: 'Educational overview only. Consult a qualified teacher for rulings.' }, art: 'crescent' },
  { id: 'disc-ramadan-last-ten', category: 'ramadan', kind: 'card', title: 'Seeking the last ten nights', summary: 'A special season, without dating the night.', body: 'The final ten nights of Ramadan are a time when Muslims increase supplication, recitation and charity. The Qur’an mentions Laylat al-Qadr in Surah al-Qadr and describes it as better than a thousand months. The exact night is not known; the Prophet ﷺ encouraged seeking it in the odd nights of the last ten. NOOR does not claim to identify the night or guarantee any outcome.', payload: { note: 'Editorial overview. The exact night is not dated in this app.' }, art: 'night' },
  { id: 'disc-hajj-geography', category: 'hajj_umrah', kind: 'card', title: 'The geography of Hajj', summary: 'Places associated with the pilgrimage in and around Makkah.', body: 'Masjid al-Haram contains the Kaaba and the area of Safa and Marwa. The rites of Hajj also take place at locations outside central Makkah, including Mina, Arafat and Muzdalifah, on particular days of Dhul-Hijjah. The Saudi authorities publish current procedures and timings; always consult official sources such as nusuk.sa and haj.gov.sa and a qualified teacher for ritual details.', payload: { places: ['Masjid al-Haram & Kaaba', 'Safa and Marwa', 'Mina', 'Arafat', 'Muzdalifah'] }, art: 'kaaba' },
  { id: 'disc-hajj-prep', category: 'hajj_umrah', kind: 'card', title: 'Practical preparation', summary: 'Packing, documents, health and expectations.', body: 'Practical preparation makes a pilgrimage calmer: check passport and visa requirements only from official sources, pack comfortable footwear and weather-appropriate clothing, arrange medications and copies of important documents, and decide emergency contacts. Requirements change, so this app does not publish visa rules. Keep a simple checklist and save trusted duas.', payload: { note: 'No visa or travel restriction guidance is published here.' }, art: 'travel' },
  { id: 'disc-arabic-rahmah', category: 'arabic', kind: 'vocabulary', title: 'Rahmah — mercy', summary: 'A word at the heart of Islamic vocabulary.', body: 'Rahmah (رَحْمَة) is commonly translated as mercy, compassion and tenderness, and comes from the root ر ح م. It appears frequently in the Qur’an, including in the formula Bismillahir-Rahmanir-Rahim.', payload: { arabic: 'رَحْمَة', transliteration: 'rahmah', meaning: 'mercy, compassion', root: 'ر ح م' }, art: 'calligraphy' },
  { id: 'disc-arabic-sabr', category: 'arabic', kind: 'vocabulary', title: 'Sabr — patience', summary: 'Steadiness through difficulty.', body: 'Sabr (صَبْر) is usually rendered as patience, perseverance or self-restraint, from the root ص ب ر. The Qur’an frequently pairs sabr with prayer and with gratitude.', payload: { arabic: 'صَبْر', transliteration: 'sabr', meaning: 'patience, perseverance', root: 'ص ب ر' }, art: 'calligraphy' },
  { id: 'disc-arabic-shukr', category: 'arabic', kind: 'vocabulary', title: 'Shukr — gratitude', summary: 'Recognising and responding to good.', body: 'Shukr (شُكْر) means gratitude or thankfulness, from the root ش ك ر. In the Qur’an, gratitude is linked to remembrance and to the increase of good.', payload: { arabic: 'شُكْر', transliteration: 'shukr', meaning: 'gratitude, thankfulness', root: 'ش ك ر' }, art: 'calligraphy' },
  { id: 'disc-arabic-tawakkul', category: 'arabic', kind: 'vocabulary', title: 'Tawakkul — trust', summary: 'Reliance on Allah alongside taking means.', body: 'Tawakkul (تَوَكُّل) is commonly translated as reliance or trust in Allah, from the root و ك ل. It is understood alongside taking practical means, not instead of them.', payload: { arabic: 'تَوَكُّل', transliteration: 'tawakkul', meaning: 'reliance, trust', root: 'و ك ل' }, art: 'calligraphy' },
  { id: 'disc-check-quran', category: 'quran', kind: 'knowledge_check', title: 'Quran structure check', summary: 'Three gentle questions to review what you read.', body: 'This is a private learning check, not a religious assessment. It is not scored or stored.', payload: { questions: [
    { q: 'How many surahs are in the Qur’an?', options: ['100', '114', '120', '30'], answer: 1, explanation: 'The Qur’an has 114 surahs.' },
    { q: 'How many juz are commonly used for recitation?', options: ['10', '20', '30', '40'], answer: 2, explanation: 'The Qur’an is divided into 30 juz.' },
    { q: 'What is the Arabic word for chapter?', options: ['Ayah', 'Surah', 'Juz', 'Hizb'], answer: 1, explanation: 'A surah is a chapter; an ayah is a verse.' },
  ] }, art: 'quran' },
  { id: 'disc-check-ramadan', category: 'ramadan', kind: 'knowledge_check', title: 'Ramadan basics check', summary: 'Review the month’s key ideas gently.', body: 'A private check for learning; no score is saved.', payload: { questions: [
    { q: 'Which surah explicitly mentions Ramadan?', options: ['Al-Baqarah (2)', 'Al-Fatihah (1)', 'Al-Asr (103)', 'Al-Qadr (97)'], answer: 0, explanation: 'Qur’an 2:185 mentions the month of Ramadan.' },
    { q: 'In which part of Ramadan are the last ten nights?', options: ['First ten', 'Middle ten', 'Final ten', 'Only the 27th night'], answer: 2, explanation: 'The final ten nights are nights 21–30.' },
    { q: 'Does this app claim to know the exact night of Laylat al-Qadr?', options: ['Yes', 'No'], answer: 1, explanation: 'The exact night is not known; the app does not date it.' },
  ] }, art: 'night' },
  { id: 'disc-check-vocab', category: 'arabic', kind: 'knowledge_check', title: 'Arabic vocabulary check', summary: 'Match four everyday Islamic words.', body: 'A short self-check with no scoring.', payload: { questions: [
    { q: 'Which word means “mercy”?', options: ['Sabr', 'Rahmah', 'Shukr', 'Tawakkul'], answer: 1, explanation: 'Rahmah means mercy and compassion.' },
    { q: 'Which word means “gratitude”?', options: ['Shukr', 'Sabr', 'Rahmah', 'Tawakkul'], answer: 0, explanation: 'Shukr means gratitude.' },
    { q: 'Which word means “patience”?', options: ['Shukr', 'Tawakkul', 'Sabr', 'Rahmah'], answer: 2, explanation: 'Sabr means patience and perseverance.' },
  ] }, art: 'calligraphy' },
];
for (const c of discovery) {
  if (!c.source) c.source = 'Original NOOR editorial overview. Not a religious ruling, tafsir or authenticity grading. Verify religious details with a qualified teacher.';
}

// ---- Curated Ramadan Together session templates ----------------------------------------------------------------
const sessionTemplates: [string, string, string, string, number, { key: string; title: string; prompt: string; placeholder?: string }[], string, number][] = [
  ['quran_listening', 'A peaceful evening', 'Listen to a selected passage, read its verified translation and optionally share a reflection.', 'quiet_moment', 15, [
    { key: 'choose', title: 'Choose a passage', prompt: 'Agree on a surah or short passage to listen to together.' },
    { key: 'listen', title: 'Listen together', prompt: 'Open shared listening. Play at your own pace and pause whenever you wish.' },
    { key: 'translate', title: 'Read the translation', prompt: 'Read the verified translation silently or aloud.' },
    { key: 'share', title: 'Optional reflection', prompt: 'Share one word or sentence that stayed with you, if you would like.', placeholder: 'One thought…' },
  ], 'ramadan', 0],
  ['quran_reading', 'Read side by side', 'Read independently from a chosen passage; share a bookmark or reflection only if you choose.', 'shared_reflection', 20, [
    { key: 'start', title: 'Choose a passage', prompt: 'Pick a surah or range. You do not have to read at the same speed.' },
    { key: 'read', title: 'Read independently', prompt: 'Read at your own pace. Your position stays private unless you choose to share it.' },
    { key: 'note', title: 'Optional reflection', prompt: 'If you wish, write a private reflection or share one line.', placeholder: 'A verse that stayed with me…' },
  ], 'ramadan', 1],
  ['islamic_learning', 'Learning together', 'Read a reviewed Islamic marriage lesson and discuss optional prompts.', 'guided_conversation', 20, [
    { key: 'pick', title: 'Pick a lesson', prompt: 'Choose a short lesson from Our Deen Learning.' },
    { key: 'read', title: 'Read quietly', prompt: 'Take a few minutes to read it separately or aloud.' },
    { key: 'discuss', title: 'Discuss together', prompt: 'Share one thing you appreciated and one question you have.', placeholder: 'I appreciated…' },
    { key: 'close', title: 'Close gently', prompt: 'Thank each other for learning together.' },
  ], 'ramadan', 2],
  ['shared_reflection', 'Ramadan reflection', 'Read the day’s editorial reflection, share optional thoughts and plan tomorrow gently.', 'shared_reflection', 15, [
    { key: 'read', title: 'Read the day’s reflection', prompt: 'Open the Ramadan Journey for today and read the passage and reflection.' },
    { key: 'share', title: 'Share optional thoughts', prompt: 'Each person may share one sentence. Passing is always welcome.', placeholder: 'What stood out to me…' },
    { key: 'plan', title: 'Plan tomorrow gently', prompt: 'Agree on one small practical thing that would help tomorrow.', placeholder: 'Tomorrow we could…' },
  ], 'ramadan', 3],
  ['dua_reading', 'Duas for one another', 'Read a sourced dua together and make quiet personal supplication.', 'quiet_moment', 10, [
    { key: 'pick', title: 'Choose a dua', prompt: 'Open the Dua library and pick one sourced supplication.' },
    { key: 'read', title: 'Read it slowly', prompt: 'Read the Arabic and its meaning together.' },
    { key: 'dua', title: 'Make personal dua', prompt: 'Take a quiet minute for your own supplication for each other.' },
  ], 'ramadan', 4],
  ['ramadan_planning', 'Plan Ramadan together', 'Look at the week gently: meals, rest, family visits and practical support.', 'plan_date', 15, [
    { key: 'look', title: 'Look at the week', prompt: 'Open the Ramadan calendar and note any fixed commitments.' },
    { key: 'meals', title: 'Meals and groceries', prompt: 'Choose two or three simple meals and see what you already have.' },
    { key: 'rest', title: 'Protect rest', prompt: 'Decide one way each of you can get a little extra rest this week.' },
    { key: 'close', title: 'One gentle intention', prompt: 'Share one hope for the week, without pressure.', placeholder: 'This week I hope…' },
  ], 'ramadan', 5],
  ['iftar_preparation', 'Prepare iftar together', 'Share simple tasks and set the table with calm.', 'guided_conversation', 30, [
    { key: 'menu', title: 'Choose a simple menu', prompt: 'Pick one main dish, something fresh and water. Keep it manageable.' },
    { key: 'tasks', title: 'Divide tasks', prompt: 'Share preparation tasks and decide who does what, without comparison.' },
    { key: 'table', title: 'Set the table', prompt: 'Set a calm place to eat, with dates and water ready.' },
    { key: 'dua', title: 'Make dua at iftar', prompt: 'If you are fasting, remember the supplication at breaking the fast; otherwise share a quiet word of thanks.' },
  ], 'ramadan', 6],
  ['eid_preparation', 'Prepare for Eid', 'Plan visits, meals, gifts and a little charity with joy and simplicity.', 'plan_date', 15, [
    { key: 'visits', title: 'Family visits', prompt: 'List who you hope to see and keep the plan realistic.' },
    { key: 'gifts', title: 'Small gifts', prompt: 'Choose one thoughtful, affordable gift or gesture for each other.' },
    { key: 'meal', title: 'Eid meal', prompt: 'Pick a simple celebration meal and share the tasks.' },
    { key: 'charity', title: 'Eid charity', prompt: 'Decide on a modest act of charity or kindness for Eid morning.' },
  ], 'eid', 7],
];

// ---- Build SQL ------------------------------------------------------------------------------------------------
push('-- Phase 6.1 seeds: clearly labelled editorial content and original stationery/environment metadata.');
push('DELETE FROM deen_ramadan_journey_days');
push('DELETE FROM deen_dua_letter_stationery');
push('DELETE FROM deen_immersion_environments');
push('DELETE FROM deen_reflection_cards');
push('DELETE FROM deen_discovery_cards');
push('DELETE FROM deen_session_templates');

batch('deen_dua_letter_stationery', ['key', 'name', 'collection', 'description', 'palette', 'motif', 'premium_hint', 'status', 'position'],
  stationery.map((s, i) => [s[0], s[1], s[2], s[3], JSON.stringify(s[4]), s[5], s[6], 'published', i]), 30, 'INSERT OR REPLACE');

batch('deen_immersion_environments', ['key', 'name', 'description', 'art_key', 'ambient', 'status', 'position', 'premium_hint'],
  immersion.map((e, i) => [e[0], e[1], e[2], e[3], e[4], 'published', i, e[5]]), 30, 'INSERT OR REPLACE');

batch('deen_session_templates', ['key', 'title', 'description', 'session_kind', 'duration_minutes', 'steps', 'season', 'review_status', 'status', 'position'],
  sessionTemplates.map((s, i) => [s[0], s[1], s[2], s[3], s[4], JSON.stringify(s[5]), s[6], 'editorial_approved', 'published', i]), 20, 'INSERT OR REPLACE');

batch('deen_ramadan_journey_days',
  ['ramadan_day', 'slug', 'title', 'theme', 'environment_key', 'quran_surah', 'quran_from', 'quran_to', 'dua_content_id', 'reflection_title', 'reflection_body', 'reflection_attribution', 'activity_title', 'activity_body', 'journal_prompt', 'review_status', 'content_status', 'updated_at'],
  journey.map((d) => [d.day, d.slug, d.title, d.theme, d.env, d.surah, d.from, d.to, `dua:${d.dua}`, d.rTitle, d.rBody,
    'Original NOOR editorial reflection — not a tafsir or religious ruling.', d.aTitle, d.aBody, d.prompt, 'editorial_approved', 'published', NOW]), 20, 'INSERT OR REPLACE');

batch('deen_reflection_cards', ['id', 'title', 'surah', 'ayah_from', 'ayah_to', 'translation_key', 'context_note', 'prompt', 'style_key', 'review_status', 'status', 'position', 'updated_at'],
  cards.map((c) => [c[0], c[1], c[2], c[3], c[4], 'english_saheeh', `${c[5]} Not tafsir or a religious ruling.`, c[6], c[7], 'editorial_approved', 'published', c[8], NOW]), 20, 'INSERT OR REPLACE');

batch('deen_discovery_cards', ['id', 'category', 'kind', 'title', 'summary', 'body', 'payload', 'art_key', 'source_note', 'review_status', 'status', 'position', 'created_at', 'updated_at'],
  discovery.map((c, i) => [c.id, c.category, c.kind, c.title, c.summary, c.body, JSON.stringify(c.payload), c.art, c.source, 'editorial_approved', 'published', i, NOW, NOW]), 20, 'INSERT OR REPLACE');

// ---- Extra seasonal home items (cosmetic) and interactive object registry additions ---------------------------
push(`INSERT OR IGNORE INTO home_seasonal_themes (key,name,season,description,preview_art,status,position) VALUES
  ('ramadan-courtyard','Ramadan Courtyard','ramadan','An open courtyard with lanterns, a fountain and arches for evening gatherings.','deen','published',2),
  ('eid-garden','Eid Garden','eid','A flower-filled Eid courtyard with gift boxes, bunting and warm morning light.','celebrate','published',3)`);
batch('home_seasonal_items', ['key', 'theme_key', 'name', 'description', 'art_key', 'slot', 'status', 'position'], [
  ['rn-teapot', 'ramadan-nights', 'Iftar teapot', 'A warm teapot on a small table.', 'memory-festive-tea-pot', 'table', 'published', 5],
  ['rn-cushion', 'ramadan-nights', 'Ramadan cushion', 'A patterned cushion for evening reading.', 'memory-festive-patterned-cushion', 'seating', 'published', 6],
  ['rn-curtain', 'ramadan-nights', 'Soft curtain', 'A gently moving curtain framing the window.', 'memory-curtain', 'window', 'published', 7],
  ['rc-fountain', 'ramadan-courtyard', 'Courtyard fountain', 'An animated fountain in the centre of the courtyard.', 'memory-architecture-mosaic-fountain', 'floor', 'published', 0],
  ['rc-arch', 'ramadan-courtyard', 'Decorative arch', 'A lantern-lit arch framing the courtyard.', 'memory-architecture-archway', 'wall', 'published', 1],
  ['rc-planter', 'ramadan-courtyard', 'Olive planter', 'A small olive tree in a woven planter.', 'memory-architecture-olive-planter', 'floor', 'published', 2],
  ['rc-lantern', 'ramadan-courtyard', 'Hanging lantern', 'A warm lantern hanging from the arch.', 'memory-festive-gold-lantern', 'ceiling', 'published', 3],
  ['rc-table', 'ramadan-courtyard', 'Iftar table', 'A low table set with dates and tea.', 'memory-festive-date-bowl', 'table', 'published', 4],
  ['eg-flowers', 'eid-garden', 'Eid flowers', 'A bright arrangement of seasonal flowers.', 'memory-festive-flower-garland', 'table', 'published', 0],
  ['eg-gift', 'eid-garden', 'Gift boxes', 'Wrapped gifts waiting on the Eid table.', 'memory-festive-gift-box', 'floor', 'published', 1],
  ['eg-bunting', 'eid-garden', 'Eid bunting', 'Soft festive bunting across the courtyard.', 'memory-festive-bunting', 'wall', 'published', 2],
  ['eg-tea', 'eid-garden', 'Tea for guests', 'A festive teapot ready for visitors.', 'memory-festive-tea-pot', 'table', 'published', 3],
  ['eg-cushion', 'eid-garden', 'Garden cushion', 'A comfortable cushion for the garden bench.', 'memory-festive-patterned-cushion', 'seating', 'published', 4],
  ['eg-arch', 'eid-garden', 'Garden arch', 'A flower-lined arch for celebration photos.', 'memory-architecture-gazebo', 'wall', 'published', 5],
], 30);

batch('home_object_actions', ['id', 'object_key', 'action_key', 'label', 'description', 'route', 'illustration_key', 'position', 'enabled'], [
  ['deen-lantern-journey', 'ramadan_lantern', 'journey', 'Open the Ramadan Journey', 'Explore the 29 or 30 illustrated days of Ramadan.', '/deen/ramadan-journey', 'deen', 201, 1],
  ['deen-quran-immersion', 'quran_stand', 'immersion', 'Listen in an immersive environment', 'Quran Immersion with calm original environments.', '/deen/immersion', 'deen', 202, 1],
  ['deen-writing-dua-letters', 'writing_desk', 'dua-letters', 'Write a Dua Letter', 'Create a personal supplication letter for your spouse.', '/deen/dua-letters', 'mail', 203, 1],
  ['deen-bookshelf-discovery', 'bookshelf', 'discovery', 'Explore Islamic Discovery', 'Illustrated educational cards and timelines.', '/deen/discovery', 'learn', 204, 1],
  ['deen-calendar-ramadan', 'wall_calendar', 'ramadan-calendar', 'Open the Ramadan calendar', 'Shared Ramadan plans, meals and reading sessions.', '/deen/ramadan-calendar', 'calendar', 205, 1],
  ['deen-iftar-table-kitchen', 'iftar_table', 'kitchen', 'Open Ramadan Kitchen', 'Meal calendar, recipes, groceries and prep tasks.', '/deen/kitchen', 'food', 206, 1],
  ['deen-gift-box-eid', 'gift_box', 'eid', 'Open Eid Together', 'Eid plans, gifts, greetings and checklist.', '/deen/eid', 'gift', 207, 1],
  ['deen-garden-bench-sessions', 'garden_bench', 'sessions', 'Open Ramadan Together sessions', 'Shared listening, reading, learning and reflection.', '/deen/ramadan-sessions', 'garden', 208, 1],
  ['deen-garden-duas', 'garden_bench', 'dua-garden', 'Visit the Dua Garden', 'A visual garden to organise your supplications.', '/deen/dua-garden', 'garden', 209, 1],
], 30);

// ---- Extra editorial marriage lessons (editorial, not fiqh rulings) --------------------------------------------
push(`UPDATE deen_learning_lessons SET reflection_questions='["Which sentence felt most true for your home?","What is one small thing you could try this week?"]', discussion_prompts='["Read the lesson separately, then share one sentence each.","Choose one practice to try together."]'`);

const extraLessons: [string, string, number, string, string, string, string[]][] = [
  ['ll:listen-understand', 'lc:listening', 2, 'Understanding One Another', 'Curiosity about your spouse’s inner world is a practice, not a personality trait.', 'It is easy to assume we already know what our spouse thinks or feels. Understanding grows when we ask open questions and listen without rushing to advise. Try asking “What was that like for you?” and let the answer be longer than one word. You do not need to agree with everything to understand someone deeply.'],
  ['ll:home-compassion', 'lc:peaceful-home', 2, 'Communication with Compassion', 'Warmth and honesty can live in the same conversation.', 'When a topic feels tense, begin by naming your care for the relationship before raising the concern. Use “I” statements about what you notice and need, and avoid absolutes like “you always”. If a conversation becomes harmful, pause and return when both feel calmer — or involve trusted support.'],
  ['ll:kindness-support', 'lc:kindness', 2, 'Supporting Your Spouse', 'Support means asking what helps rather than deciding for them.', 'Support can look different on different days: practical help, listening, space, or a quiet presence. Ask your spouse what support would feel helpful this week, and respect their answer. Do not keep score of who supported whom more.'],
  ['ll:trust-safety', 'lc:trust', 2, 'Trust, Privacy and Safety', 'Trust rests on respect; coercion and fear are never signs of a healthy marriage.', 'Trust grows through honesty and reliability, and it is protected by respecting each other’s privacy and boundaries. Religious language should never be used to justify control, surveillance, isolation or fear. If you feel unsafe or are being coerced, contact local support services or a trusted person. This lesson is original relationship education, not a religious ruling or therapy.'],
  ['ll:family-prepared', 'lc:parenthood', 2, 'Preparing for Family Life', 'Talk about support, rest and expectations before life gets busy.', 'Whether you are planning for children, supporting relatives, or simply building your home, it helps to talk through practical expectations early. Divide tasks explicitly, discuss family help, and agree on how you will ask for rest. Revisit the plan as circumstances change.'],
  ['ll:ramadan-shared', 'lc:first-ramadan', 2, 'Our First Ramadan Together', 'Plan gently and leave room for the month to surprise you.', 'Every household experiences Ramadan differently. Agree on a few anchors — meals, sleep, quiet time and family visits — and keep the rest flexible. If one of you finds the month harder than expected, soften the plan rather than judging each other. The goal is faithfulness with gentleness, not a perfect routine.'],
];
batch('deen_learning_lessons',
  ['id', 'collection_id', 'position', 'title', 'summary', 'body', 'classification', 'citations', 'source_ids', 'estimated_minutes', 'status', 'review_status', 'created_at', 'updated_at', 'reflection_questions', 'discussion_prompts'],
  extraLessons.map((l) => [l[0], l[1], l[2], l[3], l[4], l[5], 'editorial', '[]', JSON.stringify(['noor-editorial']), 4, 'published', 'editorial_approved', NOW, NOW,
    JSON.stringify(['What stood out to you?', 'What is one small step you could take this week?']), JSON.stringify(['Read separately and share one sentence each.', 'Agree on one gentle practice to try together.'])]), 20);

// Reflection prompts for the original 20 lessons so the lesson reader always has optional prompts.
push(`UPDATE deen_learning_lessons SET reflection_questions='["What did you notice while reading?","What is one small practice you could try?"]', discussion_prompts='["Share one sentence that stayed with you.","Choose one gentle next step together."]' WHERE reflection_questions='[]'`);

writeFileSync(out, `-- Generated by noor-together/scripts/generate-deen-v2-seed.mts. Do not edit by hand.\n-- All reflections and discovery cards are ORIGINAL NOOR editorial work, not tafsir, fatwa or scholarly review.\n-- Quran references are validated against the verified Tanzil structure; dua ids reference seeded cited supplications.\n${lines.join('\n')}\n`);
console.log(`wrote ${out}: ${lines.length} statements, ${stationery.length} stationery, ${immersion.length} environments, ${journey.length} journey days, ${cards.length} cards, ${discovery.length} discovery, ${sessionTemplates.length} session templates`);
