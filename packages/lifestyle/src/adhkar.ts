/**
 * Duas and adhkar. Two kinds of item:
 *
 * - Quranic: only a reference. The app shows the verified bundled Tanzil text for it; this file never holds
 *   Quran text (content governance rule 1).
 * - From the Sunnah: Arabic, transliteration and meaning, each with its hadith source.
 *
 * Status: drafted from the cited collections; needs review by a qualified scholar before release, like the
 * other religious content in NOOR (docs/CONTENT_GOVERNANCE.md).
 */

export type AdhkarCategory =
  | 'morning'
  | 'evening'
  | 'after-prayer'
  | 'sleep'
  | 'waking'
  | 'daily'
  | 'quranic'
  | 'mosque'
  | 'home'
  | 'food'
  | 'fasting'
  | 'travel'
  | 'distress';

export interface QuranRange {
  surah: number;
  from: number;
  to: number;
}

export interface Dhikr {
  id: string;
  categories: AdhkarCategory[];
  /** Quranic items carry a reference only. */
  quran?: QuranRange[];
  arabic?: string;
  transliteration?: string;
  meaning?: string;
  /** Suggested repetitions. */
  count: number;
  source: string;
  virtue?: { en: string; ar: string };
}

export const ADHKAR_CATEGORIES: {
  id: AdhkarCategory;
  icon: string;
  en: string;
  ar: string;
}[] = [
  { id: 'morning', icon: 'sunny-outline', en: 'Morning', ar: 'أذكار الصباح' },
  { id: 'evening', icon: 'moon-outline', en: 'Evening', ar: 'أذكار المساء' },
  {
    id: 'after-prayer',
    icon: 'repeat-outline',
    en: 'After prayer',
    ar: 'بعد الصلاة',
  },
  { id: 'sleep', icon: 'bed-outline', en: 'Before sleep', ar: 'قبل النوم' },
  { id: 'waking', icon: 'alarm-outline', en: 'On waking', ar: 'عند الاستيقاظ' },
  {
    id: 'daily',
    icon: 'infinite-outline',
    en: 'Through the day',
    ar: 'أذكار اليوم',
  },
  {
    id: 'quranic',
    icon: 'book-outline',
    en: 'Duas from the Quran',
    ar: 'أدعية من القرآن',
  },
  {
    id: 'mosque',
    icon: 'business-outline',
    en: 'Adhan and mosque',
    ar: 'الأذان والمسجد',
  },
  { id: 'home', icon: 'home-outline', en: 'Home', ar: 'المنزل' },
  { id: 'food', icon: 'restaurant-outline', en: 'Eating', ar: 'الطعام' },
  {
    id: 'fasting',
    icon: 'water-outline',
    en: 'Fasting and Ramadan',
    ar: 'الصيام ورمضان',
  },
  { id: 'travel', icon: 'airplane-outline', en: 'Travel', ar: 'السفر' },
  {
    id: 'distress',
    icon: 'heart-outline',
    en: 'Worry and distress',
    ar: 'الهم والكرب',
  },
];

const AL_MULK = 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ';
const AL_MULK_TR = "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamd, wa huwa 'ala kulli shay'in qadir";
const AL_MULK_EN =
  'None has the right to be worshipped but Allah alone, without partner. His is the dominion and His is the praise, and He has power over all things.';

export const ADHKAR: Dhikr[] = [
  // Quranic, shown from the bundled text.
  {
    id: 'ayat-al-kursi',
    categories: ['morning', 'evening', 'after-prayer', 'sleep'],
    quran: [{ surah: 2, from: 255, to: 255 }],
    count: 1,
    source: 'Quran 2:255 · before sleep: Sahih al-Bukhari 2311',
    virtue: {
      en: 'Whoever recites it before sleeping has a guardian from Allah through the night.',
      ar: 'من قرأها إذا أوى إلى فراشه لم يزل عليه من الله حافظ.',
    },
  },
  {
    id: 'three-quls',
    categories: ['morning', 'evening', 'sleep'],
    quran: [
      { surah: 112, from: 1, to: 4 },
      { surah: 113, from: 1, to: 5 },
      { surah: 114, from: 1, to: 6 },
    ],
    count: 3,
    source: "Sunan Abi Dawud 5082; Jami' at-Tirmidhi 3575 · before sleep: Sahih al-Bukhari 5017",
    virtue: {
      en: 'Recited three times morning and evening, they suffice you against everything.',
      ar: 'تقرؤها حين تمسي وحين تصبح ثلاث مرات تكفيك من كل شيء.',
    },
  },
  {
    id: 'baqarah-end',
    categories: ['sleep'],
    quran: [{ surah: 2, from: 285, to: 286 }],
    count: 1,
    source: 'Sahih al-Bukhari 5009; Sahih Muslim 807',
    virtue: {
      en: 'Whoever recites them at night, they will suffice him.',
      ar: 'من قرأ بهما في ليلة كفتاه.',
    },
  },
  {
    id: 'q-2-201',
    categories: ['quranic'],
    quran: [{ surah: 2, from: 201, to: 201 }],
    count: 1,
    source: 'Quran 2:201 · Sahih al-Bukhari 6389',
  },
  {
    id: 'q-2-127',
    categories: ['quranic'],
    quran: [{ surah: 2, from: 127, to: 127 }],
    count: 1,
    source: 'Quran 2:127',
  },
  {
    id: 'q-2-286',
    categories: ['quranic'],
    quran: [{ surah: 2, from: 286, to: 286 }],
    count: 1,
    source: 'Quran 2:286',
  },
  {
    id: 'q-3-8',
    categories: ['quranic'],
    quran: [{ surah: 3, from: 8, to: 8 }],
    count: 1,
    source: 'Quran 3:8',
  },
  {
    id: 'q-7-23',
    categories: ['quranic'],
    quran: [{ surah: 7, from: 23, to: 23 }],
    count: 1,
    source: 'Quran 7:23',
  },
  {
    id: 'q-14-40',
    categories: ['quranic'],
    quran: [{ surah: 14, from: 40, to: 41 }],
    count: 1,
    source: 'Quran 14:40–41',
  },
  {
    id: 'q-17-24',
    categories: ['quranic'],
    quran: [{ surah: 17, from: 24, to: 24 }],
    count: 1,
    source: 'Quran 17:24',
  },
  {
    id: 'q-18-10',
    categories: ['quranic'],
    quran: [{ surah: 18, from: 10, to: 10 }],
    count: 1,
    source: 'Quran 18:10',
  },
  {
    id: 'q-20-25',
    categories: ['quranic'],
    quran: [{ surah: 20, from: 25, to: 28 }],
    count: 1,
    source: 'Quran 20:25–28',
  },
  {
    id: 'q-20-114',
    categories: ['quranic'],
    quran: [{ surah: 20, from: 114, to: 114 }],
    count: 1,
    source: 'Quran 20:114',
  },
  {
    id: 'q-21-87',
    categories: ['quranic', 'distress'],
    quran: [{ surah: 21, from: 87, to: 87 }],
    count: 1,
    source: "Quran 21:87 · Jami' at-Tirmidhi 3505",
  },
  {
    id: 'q-23-118',
    categories: ['quranic'],
    quran: [{ surah: 23, from: 118, to: 118 }],
    count: 1,
    source: 'Quran 23:118',
  },
  {
    id: 'q-25-74',
    categories: ['quranic'],
    quran: [{ surah: 25, from: 74, to: 74 }],
    count: 1,
    source: 'Quran 25:74',
  },
  {
    id: 'q-59-10',
    categories: ['quranic'],
    quran: [{ surah: 59, from: 10, to: 10 }],
    count: 1,
    source: 'Quran 59:10',
  },
  {
    id: 'q-43-13',
    categories: ['travel'],
    quran: [{ surah: 43, from: 13, to: 14 }],
    count: 1,
    source: 'Quran 43:13–14 · Sahih Muslim 1342',
  },

  // From the Sunnah.
  {
    id: 'asbahna',
    categories: ['morning'],
    arabic:
      'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ',
    transliteration:
      "Asbahna wa asbahal-mulku lillah, walhamdu lillah, la ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa 'ala kulli shay'in qadir. Rabbi as'aluka khayra ma fi hadhal-yawmi wa khayra ma ba'dah, wa a'udhu bika min sharri ma fi hadhal-yawmi wa sharri ma ba'dah. Rabbi a'udhu bika minal-kasali wa su'il-kibar. Rabbi a'udhu bika min 'adhabin fin-nari wa 'adhabin fil-qabr",
    meaning:
      'We have entered the morning and the dominion belongs to Allah, and praise is for Allah. None has the right to be worshipped but Allah alone, without partner; His is the dominion and the praise, and He has power over all things. My Lord, I ask You for the good of this day and what follows it, and seek refuge in You from the evil of this day and what follows it. My Lord, I seek refuge in You from laziness and the misery of old age. My Lord, I seek refuge in You from punishment in the Fire and punishment in the grave.',
    count: 1,
    source: 'Sahih Muslim 2723',
  },
  {
    id: 'amsayna',
    categories: ['evening'],
    arabic:
      'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ',
    transliteration:
      "Amsayna wa amsal-mulku lillah, walhamdu lillah, la ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa 'ala kulli shay'in qadir. Rabbi as'aluka khayra ma fi hadhihil-laylati wa khayra ma ba'daha, wa a'udhu bika min sharri ma fi hadhihil-laylati wa sharri ma ba'daha. Rabbi a'udhu bika minal-kasali wa su'il-kibar. Rabbi a'udhu bika min 'adhabin fin-nari wa 'adhabin fil-qabr",
    meaning:
      'We have entered the evening and the dominion belongs to Allah, and praise is for Allah. None has the right to be worshipped but Allah alone, without partner; His is the dominion and the praise, and He has power over all things. My Lord, I ask You for the good of this night and what follows it, and seek refuge in You from the evil of this night and what follows it. My Lord, I seek refuge in You from laziness and the misery of old age. My Lord, I seek refuge in You from punishment in the Fire and punishment in the grave.',
    count: 1,
    source: 'Sahih Muslim 2723',
  },
  {
    id: 'bika-asbahna',
    categories: ['morning'],
    arabic: 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ',
    transliteration: 'Allahumma bika asbahna, wa bika amsayna, wa bika nahya, wa bika namutu, wa ilaykan-nushur',
    meaning:
      'O Allah, by You we enter the morning and by You we enter the evening, by You we live and by You we die, and to You is the resurrection.',
    count: 1,
    source: "Jami' at-Tirmidhi 3391; Sunan Abi Dawud 5068",
  },
  {
    id: 'bika-amsayna',
    categories: ['evening'],
    arabic: 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',
    transliteration: 'Allahumma bika amsayna, wa bika asbahna, wa bika nahya, wa bika namutu, wa ilaykal-masir',
    meaning:
      'O Allah, by You we enter the evening and by You we enter the morning, by You we live and by You we die, and to You is the return.',
    count: 1,
    source: "Jami' at-Tirmidhi 3391; Sunan Abi Dawud 5068",
  },
  {
    id: 'sayyid-al-istighfar',
    categories: ['morning', 'evening'],
    arabic:
      'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَىٰ عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي، فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
    transliteration:
      "Allahumma anta rabbi la ilaha illa ant, khalaqtani wa ana 'abduk, wa ana 'ala 'ahdika wa wa'dika mastata't, a'udhu bika min sharri ma sana't, abu'u laka bini'matika 'alayy, wa abu'u bidhanbi, faghfir li, fa innahu la yaghfirudh-dhunuba illa ant",
    meaning:
      'O Allah, You are my Lord; none has the right to be worshipped but You. You created me and I am Your servant, and I keep Your covenant and promise as best I can. I seek refuge in You from the evil I have done. I acknowledge Your favour upon me and I acknowledge my sin, so forgive me, for none forgives sins but You.',
    count: 1,
    source: 'Sahih al-Bukhari 6306',
    virtue: {
      en: 'The best way of seeking forgiveness. Said with conviction in the day or night, and one dies before evening or morning, one is of the people of Paradise.',
      ar: 'سيد الاستغفار، من قالها موقنًا بها فمات من يومه أو ليلته فهو من أهل الجنة.',
    },
  },
  {
    id: 'bismillah-la-yadurru',
    categories: ['morning', 'evening'],
    arabic: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ',
    transliteration: "Bismillahil-ladhi la yadurru ma'asmihi shay'un fil-ardi wa la fis-sama', wa huwas-sami'ul-'alim",
    meaning:
      'In the name of Allah, with whose name nothing on earth or in heaven can cause harm, and He is the All-Hearing, the All-Knowing.',
    count: 3,
    source: "Sunan Abi Dawud 5088; Jami' at-Tirmidhi 3388",
    virtue: {
      en: 'Said three times, nothing will harm him.',
      ar: 'من قالها ثلاث مرات لم يضره شيء.',
    },
  },
  {
    id: 'raditu',
    categories: ['morning', 'evening'],
    arabic: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا',
    transliteration: "Raditu billahi rabba, wa bil-islami dina, wa bi-Muhammadin sallallahu 'alayhi wa sallama nabiyya",
    meaning: 'I am pleased with Allah as my Lord, with Islam as my religion, and with Muhammad ﷺ as my Prophet.',
    count: 3,
    source: 'Sunan Abi Dawud 5072',
  },
  {
    id: 'subhanallah-wa-bihamdihi-100',
    categories: ['morning', 'evening'],
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    transliteration: 'Subhanallahi wa bihamdih',
    meaning: 'Glory be to Allah and praise be to Him.',
    count: 100,
    source: 'Sahih Muslim 2692',
    virtue: {
      en: 'No one brings anything better on the Day of Resurrection, except one who said the same or more.',
      ar: 'لم يأت أحد يوم القيامة بأفضل مما جاء به إلا أحد قال مثل ما قال أو زاد عليه.',
    },
  },
  {
    id: 'kalimat-tammat',
    categories: ['evening'],
    arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
    transliteration: "A'udhu bikalimatillahit-tammati min sharri ma khalaq",
    meaning: 'I seek refuge in the perfect words of Allah from the evil of what He has created.',
    count: 3,
    source: 'Sahih Muslim 2709',
  },
  {
    id: 'istighfar-3',
    categories: ['after-prayer'],
    arabic: 'أَسْتَغْفِرُ اللَّهَ',
    transliteration: 'Astaghfirullah',
    meaning: 'I seek the forgiveness of Allah.',
    count: 3,
    source: 'Sahih Muslim 591',
  },
  {
    id: 'antas-salam',
    categories: ['after-prayer'],
    arabic: 'اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
    transliteration: 'Allahumma antas-salam, wa minkas-salam, tabarakta ya dhal-jalali wal-ikram',
    meaning: 'O Allah, You are Peace and from You is peace. Blessed are You, Possessor of majesty and honour.',
    count: 1,
    source: 'Sahih Muslim 591',
  },
  {
    id: 'la-mania',
    categories: ['after-prayer'],
    arabic: `${AL_MULK}، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ`,
    transliteration: `${AL_MULK_TR}. Allahumma la mani'a lima a'tayt, wa la mu'tiya lima mana't, wa la yanfa'u dhal-jaddi minkal-jadd`,
    meaning: `${AL_MULK_EN} O Allah, none can withhold what You give, none can give what You withhold, and the wealth of the wealthy cannot avail him against You.`,
    count: 1,
    source: 'Sahih al-Bukhari 844; Sahih Muslim 593',
  },
  {
    id: 'tasbih-33',
    categories: ['after-prayer', 'sleep'],
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah',
    meaning: 'Glory be to Allah.',
    count: 33,
    source: 'Sahih Muslim 597 · before sleep: Sahih al-Bukhari 3705',
  },
  {
    id: 'tahmid-33',
    categories: ['after-prayer', 'sleep'],
    arabic: 'الْحَمْدُ لِلَّهِ',
    transliteration: 'Alhamdulillah',
    meaning: 'All praise is for Allah.',
    count: 33,
    source: 'Sahih Muslim 597 · before sleep: Sahih al-Bukhari 3705',
  },
  {
    id: 'takbir-33',
    categories: ['after-prayer'],
    arabic: 'اللَّهُ أَكْبَرُ',
    transliteration: 'Allahu akbar',
    meaning: 'Allah is the Greatest.',
    count: 33,
    source: 'Sahih Muslim 597',
  },
  {
    id: 'tahlil-100th',
    categories: ['after-prayer'],
    arabic: AL_MULK,
    transliteration: AL_MULK_TR,
    meaning: AL_MULK_EN,
    count: 1,
    source: 'Sahih Muslim 597',
    virtue: {
      en: 'Completing the hundred with this, his sins are forgiven even if they are like the foam of the sea.',
      ar: 'من تمم بها المائة غفرت خطاياه وإن كانت مثل زبد البحر.',
    },
  },
  {
    id: 'ainni',
    categories: ['after-prayer'],
    arabic: 'اللَّهُمَّ أَعِنِّي عَلَىٰ ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ',
    transliteration: "Allahumma a'inni 'ala dhikrika wa shukrika wa husni 'ibadatik",
    meaning: 'O Allah, help me to remember You, to thank You, and to worship You well.',
    count: 1,
    source: 'Sunan Abi Dawud 1522',
  },
  {
    id: 'takbir-34-sleep',
    categories: ['sleep'],
    arabic: 'اللَّهُ أَكْبَرُ',
    transliteration: 'Allahu akbar',
    meaning: 'Allah is the Greatest.',
    count: 34,
    source: 'Sahih al-Bukhari 3705; Sahih Muslim 2727',
  },
  {
    id: 'bismika-amutu',
    categories: ['sleep'],
    arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    transliteration: 'Bismika Allahumma amutu wa ahya',
    meaning: 'In Your name, O Allah, I die and I live.',
    count: 1,
    source: 'Sahih al-Bukhari 6324',
  },
  {
    id: 'qini-adhabak',
    categories: ['sleep'],
    arabic: 'اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ',
    transliteration: "Allahumma qini 'adhabaka yawma tab'athu 'ibadak",
    meaning: 'O Allah, protect me from Your punishment on the Day You resurrect Your servants.',
    count: 3,
    source: "Sunan Abi Dawud 5045; Jami' at-Tirmidhi 3398",
  },
  {
    id: 'ahyana',
    categories: ['waking'],
    arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
    transliteration: "Alhamdu lillahil-ladhi ahyana ba'da ma amatana wa ilayhin-nushur",
    meaning: 'Praise is for Allah who gave us life after He had caused us to die, and to Him is the resurrection.',
    count: 1,
    source: 'Sahih al-Bukhari 6324',
  },
  {
    id: 'subhanallah-wa-bihamdihi-day',
    categories: ['daily'],
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    transliteration: 'Subhanallahi wa bihamdih',
    meaning: 'Glory be to Allah and praise be to Him.',
    count: 100,
    source: 'Sahih al-Bukhari 6405',
    virtue: {
      en: 'Said a hundred times in a day, his sins are wiped away even if they are like the foam of the sea.',
      ar: 'من قالها في يوم مائة مرة حطت خطاياه وإن كانت مثل زبد البحر.',
    },
  },
  {
    id: 'tahlil-100',
    categories: ['daily'],
    arabic: AL_MULK,
    transliteration: AL_MULK_TR,
    meaning: AL_MULK_EN,
    count: 100,
    source: 'Sahih al-Bukhari 6403',
    virtue: {
      en: 'Said a hundred times in a day: the reward of freeing ten slaves, a hundred good deeds recorded, a hundred bad deeds erased, and protection from Shaytan that day until evening.',
      ar: 'من قالها في يوم مائة مرة كانت له عدل عشر رقاب، وكتبت له مائة حسنة، ومحيت عنه مائة سيئة، وكانت له حرزًا من الشيطان يومه ذلك حتى يمسي.',
    },
  },
  {
    id: 'two-light-words',
    categories: ['daily'],
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
    transliteration: "Subhanallahi wa bihamdihi, subhanallahil-'azim",
    meaning: 'Glory be to Allah and praise be to Him; glory be to Allah, the Most Great.',
    count: 10,
    source: 'Sahih al-Bukhari 6406; Sahih Muslim 2694',
    virtue: {
      en: 'Two words light on the tongue, heavy on the scale, beloved to the Most Merciful.',
      ar: 'كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن.',
    },
  },
  {
    id: 'istighfar-100',
    categories: ['daily'],
    arabic: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    transliteration: 'Astaghfirullaha wa atubu ilayh',
    meaning: 'I seek the forgiveness of Allah and turn to Him in repentance.',
    count: 100,
    source: 'Sahih Muslim 2702; Sahih al-Bukhari 6307',
  },
  {
    id: 'salawat',
    categories: ['daily'],
    arabic: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ',
    transliteration: "Allahumma salli 'ala Muhammad",
    meaning: 'O Allah, send blessings upon Muhammad.',
    count: 10,
    source: 'Sahih Muslim 408',
    virtue: {
      en: 'Whoever sends one blessing upon him, Allah sends ten upon him.',
      ar: 'من صلى عليه واحدة صلى الله عليه بها عشرًا.',
    },
  },
  {
    id: 'after-adhan',
    categories: ['mosque'],
    arabic: 'اللَّهُمَّ رَبَّ هَٰذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ',
    transliteration:
      "Allahumma rabba hadhihid-da'watit-tammah, was-salatil-qa'imah, ati Muhammadanil-wasilata wal-fadilah, wab'athhu maqamam-mahmudanil-ladhi wa'adtah",
    meaning:
      'O Allah, Lord of this perfect call and the prayer about to be established, grant Muhammad al-Wasilah and excellence, and raise him to the praised station You promised him.',
    count: 1,
    source: 'Sahih al-Bukhari 614',
    virtue: {
      en: 'His intercession becomes due for whoever says this after the call.',
      ar: 'حلت له شفاعته يوم القيامة.',
    },
  },
  {
    id: 'enter-mosque',
    categories: ['mosque'],
    arabic: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ',
    transliteration: 'Allahummaf-tah li abwaba rahmatik',
    meaning: 'O Allah, open for me the doors of Your mercy.',
    count: 1,
    source: 'Sahih Muslim 713',
  },
  {
    id: 'leave-mosque',
    categories: ['mosque'],
    arabic: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ',
    transliteration: "Allahumma inni as'aluka min fadlik",
    meaning: 'O Allah, I ask You of Your bounty.',
    count: 1,
    source: 'Sahih Muslim 713',
  },
  {
    id: 'leave-home',
    categories: ['home'],
    arabic: 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    transliteration: "Bismillah, tawakkaltu 'alallah, wa la hawla wa la quwwata illa billah",
    meaning: 'In the name of Allah, I place my trust in Allah, and there is no might nor power except with Allah.',
    count: 1,
    source: "Sunan Abi Dawud 5095; Jami' at-Tirmidhi 3426",
  },
  {
    id: 'enter-home',
    categories: ['home'],
    arabic: 'بِسْمِ اللَّهِ',
    transliteration: 'Bismillah',
    meaning: 'In the name of Allah. Mentioning Allah on entering the home and at meals keeps Shaytan from staying the night or eating.',
    count: 1,
    source: 'Sahih Muslim 2018',
  },
  {
    id: 'before-eating',
    categories: ['food'],
    arabic: 'بِسْمِ اللَّهِ',
    transliteration: 'Bismillah',
    meaning: 'In the name of Allah.',
    count: 1,
    source: "Sunan Abi Dawud 3767; Jami' at-Tirmidhi 1858",
  },
  {
    id: 'forgot-bismillah',
    categories: ['food'],
    arabic: 'بِسْمِ اللَّهِ أَوَّلَهُ وَآخِرَهُ',
    transliteration: 'Bismillahi awwalahu wa akhirah',
    meaning: 'In the name of Allah, at its beginning and its end. Said by one who forgot to mention Allah at the start.',
    count: 1,
    source: "Sunan Abi Dawud 3767; Jami' at-Tirmidhi 1858",
  },
  {
    id: 'after-eating',
    categories: ['food'],
    arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَٰذَا، وَرَزَقَنِيهِ، مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ',
    transliteration: "Alhamdu lillahil-ladhi at'amani hadha, wa razaqanihi, min ghayri hawlin minni wa la quwwah",
    meaning: 'Praise is for Allah who fed me this and provided it for me without any might or power from me.',
    count: 1,
    source: "Sunan Abi Dawud 4023; Jami' at-Tirmidhi 3458",
    virtue: {
      en: 'His past sins are forgiven.',
      ar: 'غفر له ما تقدم من ذنبه.',
    },
  },
  {
    id: 'breaking-fast',
    categories: ['fasting'],
    arabic: 'ذَهَبَ الظَّمَأُ، وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ',
    transliteration: "Dhahabaz-zama'u, wabtallatil-'uruq, wa thabatal-ajru in sha' Allah",
    meaning: 'The thirst has gone, the veins are moistened, and the reward is certain, if Allah wills.',
    count: 1,
    source: 'Sunan Abi Dawud 2357',
  },
  {
    id: 'laylat-al-qadr',
    categories: ['fasting'],
    arabic: 'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي',
    transliteration: "Allahumma innaka 'afuwwun tuhibbul-'afwa fa'fu 'anni",
    meaning: 'O Allah, You are Pardoning and love to pardon, so pardon me.',
    count: 1,
    source: "Jami' at-Tirmidhi 3513; Sunan Ibn Majah 3850",
    virtue: {
      en: 'Taught by the Prophet ﷺ to Aishah for Laylat al-Qadr.',
      ar: 'علّمه النبي ﷺ عائشة إن وافقت ليلة القدر.',
    },
  },
  {
    id: 'inni-saim',
    categories: ['fasting'],
    arabic: 'إِنِّي صَائِمٌ',
    transliteration: "Inni sa'im",
    meaning: 'I am fasting. Said when provoked or insulted while fasting.',
    count: 1,
    source: 'Sahih al-Bukhari 1894',
  },
  {
    id: 'karb',
    categories: ['distress'],
    arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَٰهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَٰهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ',
    transliteration:
      "La ilaha illallahul-'azimul-halim, la ilaha illallahu rabbul-'arshil-'azim, la ilaha illallahu rabbus-samawati wa rabbul-ardi wa rabbul-'arshil-karim",
    meaning:
      'None has the right to be worshipped but Allah, the Mighty, the Forbearing. None has the right to be worshipped but Allah, Lord of the mighty Throne. None has the right to be worshipped but Allah, Lord of the heavens, Lord of the earth and Lord of the noble Throne.',
    count: 1,
    source: 'Sahih al-Bukhari 6346; Sahih Muslim 2730',
  },
  {
    id: 'hamm-hazan',
    categories: ['distress'],
    arabic: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ، وَغَلَبَةِ الرِّجَالِ',
    transliteration:
      "Allahumma inni a'udhu bika minal-hammi wal-hazan, wal-'ajzi wal-kasal, wal-bukhli wal-jubn, wa dala'id-dayni wa ghalabatir-rijal",
    meaning:
      'O Allah, I seek refuge in You from worry and grief, from incapacity and laziness, from miserliness and cowardice, from the burden of debt and from being overpowered by men.',
    count: 1,
    source: 'Sahih al-Bukhari 6369',
  },
];

export const adhkarIn = (category: AdhkarCategory) => ADHKAR.filter((d) => d.categories.includes(category));
