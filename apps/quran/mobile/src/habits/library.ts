/**
 * Candidate habits. Titles only: no virtues, rulings or hadith claims are attached.
 * Status: every entry is awaiting review by a qualified scholar (RELIGIOUS_CONTENT_POLICY.md).
 * Each line is "English|Arabic"; a leading "F:" means suggested on Fridays, "W:" once a week, "M:" once a month.
 */
export type HabitCategory =
  | 'salah' | 'quran' | 'dhikr' | 'duas' | 'sunnah' | 'fasting' | 'charity' | 'kindness'
  | 'family' | 'hygiene' | 'gratitude' | 'learning' | 'morning' | 'evening' | 'sleep' | 'community';

const RAW: Record<HabitCategory, [string, string, string[]]> = {
  salah: ['Salah', 'الصلاة', [
    'Pray Fajr on time|صلاة الفجر في وقتها', 'Pray Dhuhr on time|صلاة الظهر في وقتها', 'Pray Asr on time|صلاة العصر في وقتها',
    'Pray Maghrib on time|صلاة المغرب في وقتها', 'Pray Isha on time|صلاة العشاء في وقتها', 'Pray the sunnah before Fajr|سنة الفجر',
    'Pray Duha|صلاة الضحى', 'Pray Witr|صلاة الوتر', 'Pray Tahajjud|صلاة التهجد', 'F:Attend Jumu’ah|صلاة الجمعة',
    'Pray one prayer in congregation|صلاة واحدة في جماعة', 'Make wudu before the prayer time|الوضوء قبل دخول الوقت']],
  quran: ['Quran', 'القرآن', [
    'Read two pages of Quran|قراءة صفحتين من القرآن', 'Read one page of Quran|قراءة صفحة من القرآن', 'Listen to a recitation|الاستماع إلى تلاوة',
    'Memorise one ayah|حفظ آية', 'Review memorised ayahs|مراجعة المحفوظ', 'Read a translation|قراءة ترجمة المعاني',
    'Read tafsir of one ayah|قراءة تفسير آية', 'F:Read Surat al-Kahf|قراءة سورة الكهف', 'Recite Surat al-Mulk|قراءة سورة الملك',
    'Practise tajweed|التدرب على التجويد', 'Reflect on one ayah|تدبر آية', 'W:Recite to a teacher or friend|التسميع على معلم أو صديق']],
  dhikr: ['Dhikr', 'الذكر', [
    'Say Subhan Allah 33 times|التسبيح ٣٣ مرة', 'Say Alhamdulillah 33 times|التحميد ٣٣ مرة', 'Say Allahu Akbar 34 times|التكبير ٣٤ مرة',
    'Seek forgiveness|الاستغفار', 'Send blessings on the Prophet|الصلاة على النبي', 'Adhkar after prayer|أذكار بعد الصلاة',
    'Say La ilaha illa Allah|التهليل', 'A quiet minute of remembrance|دقيقة ذكر بهدوء', 'Dhikr on the way|الذكر في الطريق',
    'Recite Ayat al-Kursi|قراءة آية الكرسي']],
  duas: ['Duas', 'الأدعية', [
    'Learn one dua|تعلم دعاء', 'Dua on waking|دعاء الاستيقاظ', 'Dua before eating|دعاء قبل الطعام', 'Dua after eating|دعاء بعد الطعام',
    'Dua leaving home|دعاء الخروج من المنزل', 'Dua entering home|دعاء دخول المنزل', 'Dua when travelling|دعاء السفر',
    'Dua for parents|الدعاء للوالدين', 'Dua for someone else|الدعاء للغير', 'Make a personal dua|دعاء خاص',
    'Dua before sleep|دعاء النوم']],
  sunnah: ['Sunnah', 'السنة', [
    'Use the miswak|استعمال السواك', 'Eat with the right hand|الأكل باليمين', 'Say Bismillah before starting|التسمية قبل البدء',
    'Greet with salam first|المبادرة بالسلام', 'Smile at someone|التبسم', 'Drink water sitting, in three breaths|الشرب جالسًا على ثلاث',
    'Sleep on the right side|النوم على الشق الأيمن', 'F:Bathe for Jumu’ah|غسل الجمعة', 'F:Wear clean clothes for Jumu’ah|لبس النظيف للجمعة',
    'Begin with the right when dressing|التيامن في اللباس', 'Speak gently|لين الكلام']],
  fasting: ['Fasting', 'الصيام', [
    'W:Fast on Monday|صيام الاثنين', 'W:Fast on Thursday|صيام الخميس', 'M:Fast the white days|صيام الأيام البيض',
    'Have suhoor|تناول السحور', 'Break the fast on time|تعجيل الفطر', 'W:Plan a make-up fast|التخطيط لقضاء الصيام',
    'Guard your speech while fasting|حفظ اللسان في الصيام', 'Share an iftar|مشاركة الإفطار']],
  charity: ['Charity', 'الصدقة', [
    'Give charity|التصدق', 'W:Set aside money for charity|ادخار للصدقة', 'Give food to someone|إطعام شخص', 'M:Donate clothes or items|التبرع بملابس أو أغراض',
    'Give water to someone|سقي الماء', 'Share a skill for free|تعليم مهارة مجانًا', 'M:Check on a charity you support|متابعة جمعية تدعمها',
    'Feed an animal or bird|إطعام حيوان أو طير', 'M:Calculate zakat savings|مراجعة مدخرات الزكاة']],
  kindness: ['Kindness', 'الإحسان', [
    'Help someone without being asked|مساعدة دون طلب', 'Forgive someone|العفو', 'Say thank you|شكر الناس', 'Avoid backbiting today|تجنب الغيبة',
    'Hold back anger once|كظم الغيظ', 'Give a sincere compliment|كلمة طيبة', 'Listen without interrupting|حسن الاستماع',
    'Remove something harmful from the path|إماطة الأذى', 'Be patient in traffic or queues|الصبر في الزحام', 'W:Visit or call someone ill|عيادة مريض',
    'Keep a promise|الوفاء بالوعد']],
  family: ['Family', 'الأسرة', [
    'Help your parents|بر الوالدين', 'Call your parents|الاتصال بالوالدين', 'W:Call a relative|صلة قريب', 'Eat a meal together|وجبة مع الأسرة',
    'Help with home chores|المساعدة في المنزل', 'Play with the children|اللعب مع الأطفال', 'Teach a child something good|تعليم طفل خيرًا',
    'Put the phone away at family time|ترك الهاتف وقت الأسرة', 'Thank your spouse or family|شكر الأهل', 'W:Family Quran time|مجلس قرآن أسري']],
  hygiene: ['Cleanliness', 'النظافة', [
    'Brush your teeth|تنظيف الأسنان', 'Keep wudu through the day|البقاء على وضوء', 'Tidy your prayer space|ترتيب مكان الصلاة', 'Make your bed|ترتيب السرير',
    'W:Trim nails|تقليم الأظافر', 'Wash hands before meals|غسل اليدين قبل الطعام', 'Wear something clean and neat|لبس نظيف مرتب',
    'W:Clean your room|تنظيف الغرفة', 'Keep your mushaf shelf clean|العناية بمكان المصحف']],
  gratitude: ['Gratitude', 'الشكر', [
    'Write one blessing|كتابة نعمة', 'Name three things you are thankful for|ثلاث نعم تشكر عليها', 'Thank Allah after a meal|الحمد بعد الطعام',
    'Notice something in nature|التأمل في الطبيعة', 'Thank someone who helped you|شكر من أعانك', 'Say Alhamdulillah on waking|الحمد عند الاستيقاظ',
    'W:Look back on the week’s blessings|مراجعة نعم الأسبوع', 'Avoid complaining for an hour|ساعة دون تذمر',
    'Appreciate your health|استشعار نعمة الصحة']],
  learning: ['Learning', 'طلب العلم', [
    'Learn one hadith|تعلم حديث', 'Learn one of the names of Allah|تعلم اسم من أسماء الله', 'Read a page of seerah|صفحة من السيرة',
    'Learn an Arabic word|تعلم كلمة عربية', 'Study purification or prayer|دراسة الطهارة أو الصلاة', 'W:Attend a lesson|حضور درس',
    'Read about a prophet’s story|قراءة قصة نبي', 'Write down something you learned|تدوين فائدة', 'Share something reliable you learned|نشر فائدة موثوقة',
    'W:Ask a knowledgeable person a question|سؤال أهل العلم']],
  morning: ['Morning', 'الصباح', [
    'Wake for Fajr|الاستيقاظ للفجر', 'Morning adhkar|أذكار الصباح', 'Set an intention for the day|نية لليوم', 'No phone before adhkar|لا هاتف قبل الأذكار',
    'Plan the day around prayers|تنظيم اليوم حول الصلوات', 'Drink water on waking|شرب الماء عند الاستيقاظ', 'Stretch or walk|تمارين أو مشي',
    'Read a little before work or study|ورد قبل العمل أو الدراسة', 'Begin work with Bismillah|البدء بالبسملة']],
  evening: ['Evening', 'المساء', [
    'Evening adhkar|أذكار المساء', 'Reflect on your day|محاسبة اليوم', 'Prepare for tomorrow|الاستعداد للغد', 'Read after Maghrib|ورد بعد المغرب',
    'Limit screens after Isha|تقليل الشاشات بعد العشاء', 'Settle any disagreement|إصلاح ما بينك وبين الناس', 'Thank Allah for the day|حمد الله على اليوم',
    'A short family talk|حديث أسري قصير', 'Lay out prayer clothes|تجهيز لباس الصلاة']],
  sleep: ['Sleep', 'النوم', [
    'Make wudu before sleep|الوضوء قبل النوم', 'Sleep early|النوم مبكرًا', 'Recite the last two ayahs of al-Baqarah|خواتيم البقرة',
    'Recite al-Ikhlas, al-Falaq and an-Nas|قراءة المعوذات', 'Sleep adhkar|أذكار النوم', 'Set a Fajr alarm|ضبط منبه الفجر',
    'Forgive before sleeping|العفو قبل النوم', 'Intend to rise for night prayer|نية قيام الليل', 'Phone away from the bed|إبعاد الهاتف عن السرير']],
  community: ['Community', 'المجتمع', [
    'Greet a neighbour|السلام على الجار', 'W:Help a neighbour|مساعدة الجار', 'W:Visit the mosque|زيارة المسجد', 'M:Volunteer|التطوع',
    'Welcome someone new|الترحيب بقادم جديد', 'W:Join a study circle|حضور حلقة', 'Keep a shared place tidy|نظافة المكان العام',
    'M:Visit the cemetery and reflect|زيارة المقابر للعظة', 'Make dua for the community|الدعاء للأمة']],
};

export type Cadence = 'daily' | 'friday' | 'weekly' | 'monthly';

export interface LibraryHabit {
  id: string;
  category: HabitCategory;
  en: string;
  ar: string;
  cadence: Cadence;
}

export const CATEGORIES = (Object.keys(RAW) as HabitCategory[]).map((id) => ({ id, en: RAW[id][0], ar: RAW[id][1] }));

const PREFIX: Record<string, Cadence> = { 'F:': 'friday', 'W:': 'weekly', 'M:': 'monthly' };

export const HABIT_LIBRARY: LibraryHabit[] = CATEGORIES.flatMap(({ id }) =>
  RAW[id][2].map((line, i) => {
    const cadence = PREFIX[line.slice(0, 2)] ?? 'daily';
    const [en, ar] = (cadence === 'daily' ? line : line.slice(2)).split('|') as [string, string];
    return { id: `${id}-${i + 1}`, category: id, en, ar, cadence };
  }),
);

/** A library habit is shown in the reader's language; a written one as written. */
export function habitLabel(habit: { libraryId?: string; title: string }, language: 'en' | 'ar'): string {
  const item = habit.libraryId ? HABIT_LIBRARY.find((h) => h.id === habit.libraryId) : undefined;
  return item ? item[language] : habit.title;
}
