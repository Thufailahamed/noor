/**
 * The Duas library: collections of chapters of supplications, built over the adhkar in `adhkar.ts` plus the
 * supplications below. Same rules as the adhkar (docs/CONTENT_GOVERNANCE.md):
 *
 * - Quranic supplications are references only; the app renders them from the bundled Tanzil text.
 * - Supplications from the Sunnah carry Arabic, a transliteration, an English meaning and a hadith reference.
 *   The meanings are our own plain renderings, not a published translation.
 *
 * Status: drafted from the cited collections; pending review by a qualified scholar before release.
 */
import { ADHKAR, type Dhikr } from './adhkar';

/** A supplication with a short title, for lists and search. */
export interface Dua extends Dhikr {
  title?: { en: string; ar: string };
}

const sunnah = (
  id: string,
  title: [string, string],
  arabic: string,
  transliteration: string,
  meaning: string,
  source: string,
  extra: Partial<Pick<Dua, 'count' | 'virtue'>> = {},
): Dua => ({
  id,
  categories: [],
  title: { en: title[0], ar: title[1] },
  arabic,
  transliteration,
  meaning,
  source,
  count: extra.count ?? 1,
  virtue: extra.virtue,
});

export const DUA_EXTRA: Dua[] = [
  // Purification and dressing
  sunnah('enter-toilet', ['Entering the toilet', 'عند دخول الخلاء'],
    'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْخُبُثِ وَالْخَبَائِثِ',
    "Allahumma inni a'udhu bika minal-khubuthi wal-khaba'ith",
    'O Allah, I seek refuge in You from the male and female evil ones.',
    'Sahih al-Bukhari 6322; Sahih Muslim 375'),
  sunnah('leave-toilet', ['Leaving the toilet', 'عند الخروج من الخلاء'],
    'غُفْرَانَكَ',
    'Ghufranak',
    'I ask You for Your forgiveness.',
    "Sunan Abi Dawud 30; Jami' at-Tirmidhi 7"),
  sunnah('before-wudu', ['Before wudu', 'قبل الوضوء'],
    'بِسْمِ اللَّهِ',
    'Bismillah',
    'In the name of Allah.',
    'Sunan Abi Dawud 101'),
  sunnah('after-wudu', ['After wudu', 'بعد الوضوء'],
    'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
    "Ash-hadu an la ilaha illallahu wahdahu la sharika lah, wa ash-hadu anna Muhammadan 'abduhu wa rasuluh",
    'I bear witness that none has the right to be worshipped but Allah alone, without partner, and I bear witness that Muhammad is His servant and Messenger.',
    'Sahih Muslim 234',
    { virtue: { en: 'The eight gates of Paradise are opened for the one who says it.', ar: 'فتحت له أبواب الجنة الثمانية يدخل من أيها شاء.' } }),
  sunnah('getting-dressed', ['Getting dressed', 'عند لبس الثوب'],
    'الْحَمْدُ لِلَّهِ الَّذِي كَسَانِي هَٰذَا الثَّوْبَ وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ',
    "Alhamdu lillahil-ladhi kasani hadhath-thawba wa razaqanihi min ghayri hawlin minni wa la quwwah",
    'Praise be to Allah who clothed me with this and provided it for me, without any power or strength from me.',
    "Sunan Abi Dawud 4023; Jami' at-Tirmidhi 3458"),
  sunnah('new-clothes', ['Wearing new clothes', 'عند لبس الثوب الجديد'],
    'اللَّهُمَّ لَكَ الْحَمْدُ أَنْتَ كَسَوْتَنِيهِ، أَسْأَلُكَ مِنْ خَيْرِهِ وَخَيْرِ مَا صُنِعَ لَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّهِ وَشَرِّ مَا صُنِعَ لَهُ',
    "Allahumma lakal-hamdu anta kasawtanih, as'aluka min khayrihi wa khayri ma suni'a lah, wa a'udhu bika min sharrihi wa sharri ma suni'a lah",
    'O Allah, praise is Yours; You clothed me with it. I ask You for its good and the good it was made for, and I seek refuge in You from its harm and the harm it was made for.',
    "Sunan Abi Dawud 4020; Jami' at-Tirmidhi 1767"),

  // Prayer
  sunnah('istiftah', ['Opening the prayer', 'دعاء الاستفتاح'],
    'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، وَتَبَارَكَ اسْمُكَ، وَتَعَالَىٰ جَدُّكَ، وَلَا إِلَٰهَ غَيْرُكَ',
    "Subhanakal-lahumma wa bihamdik, wa tabarakas-muk, wa ta'ala jadduk, wa la ilaha ghayruk",
    'Glory be to You, O Allah, and praise. Blessed is Your name, exalted is Your majesty, and none has the right to be worshipped but You.',
    "Sunan Abi Dawud 775; Jami' at-Tirmidhi 243"),
  sunnah('ruku', ['In ruku', 'في الركوع'],
    'سُبْحَانَ رَبِّيَ الْعَظِيمِ',
    "Subhana rabbiyal-'azim",
    'Glory be to my Lord, the Magnificent.',
    'Sahih Muslim 772', { count: 3 }),
  sunnah('rising-ruku', ['Rising from ruku', 'عند الرفع من الركوع'],
    'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ، رَبَّنَا وَلَكَ الْحَمْدُ',
    "Sami'allahu liman hamidah, rabbana wa lakal-hamd",
    'Allah hears the one who praises Him. Our Lord, and to You belongs the praise.',
    'Sahih al-Bukhari 795'),
  sunnah('sujud', ['In sujud', 'في السجود'],
    'سُبْحَانَ رَبِّيَ الْأَعْلَىٰ',
    "Subhana rabbiyal-a'la",
    'Glory be to my Lord, the Most High.',
    'Sahih Muslim 772', { count: 3 }),
  sunnah('between-sajdas', ['Between the two prostrations', 'بين السجدتين'],
    'رَبِّ اغْفِرْ لِي، رَبِّ اغْفِرْ لِي',
    "Rabbigh-fir li, rabbigh-fir li",
    'My Lord, forgive me. My Lord, forgive me.',
    'Sunan Abi Dawud 874; Sunan Ibn Majah 897'),
  sunnah('before-salam', ['Before the salam', 'قبل السلام'],
    'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، وَمِنْ عَذَابِ جَهَنَّمَ، وَمِنْ فِتْنَةِ الْمَحْيَا وَالْمَمَاتِ، وَمِنْ شَرِّ فِتْنَةِ الْمَسِيحِ الدَّجَّالِ',
    "Allahumma inni a'udhu bika min 'adhabil-qabr, wa min 'adhabi jahannam, wa min fitnatil-mahya wal-mamat, wa min sharri fitnatil-masihid-dajjal",
    'O Allah, I seek refuge in You from the punishment of the grave, from the punishment of Hell, from the trials of life and death, and from the evil of the trial of the False Messiah.',
    'Sahih Muslim 588'),
  sunnah('qunut-witr', ['Qunut in witr', 'دعاء القنوت'],
    'اللَّهُمَّ اهْدِنِي فِيمَنْ هَدَيْتَ، وَعَافِنِي فِيمَنْ عَافَيْتَ، وَتَوَلَّنِي فِيمَنْ تَوَلَّيْتَ، وَبَارِكْ لِي فِيمَا أَعْطَيْتَ، وَقِنِي شَرَّ مَا قَضَيْتَ، فَإِنَّكَ تَقْضِي وَلَا يُقْضَىٰ عَلَيْكَ، وَإِنَّهُ لَا يَذِلُّ مَنْ وَالَيْتَ، تَبَارَكْتَ رَبَّنَا وَتَعَالَيْتَ',
    "Allahummah-dini fiman hadayt, wa 'afini fiman 'afayt, wa tawallani fiman tawallayt, wa barik li fima a'tayt, wa qini sharra ma qadayt, fa innaka taqdi wa la yuqda 'alayk, wa innahu la yadhillu man walayt, tabarakta rabbana wa ta'alayt",
    'O Allah, guide me among those You have guided, grant me wellbeing among those You have granted it, take me into Your care among those You care for, bless me in what You have given, and protect me from the evil of what You have decreed. You decree and none decrees over You. Whoever You befriend is never humbled. Blessed are You, our Lord, and exalted.',
    "Sunan Abi Dawud 1425; Jami' at-Tirmidhi 464"),
  sunnah('istikhara', ['Seeking guidance (istikhara)', 'دعاء الاستخارة'],
    'اللَّهُمَّ إِنِّي أَسْتَخِيرُكَ بِعِلْمِكَ، وَأَسْتَقْدِرُكَ بِقُدْرَتِكَ، وَأَسْأَلُكَ مِنْ فَضْلِكَ الْعَظِيمِ، فَإِنَّكَ تَقْدِرُ وَلَا أَقْدِرُ، وَتَعْلَمُ وَلَا أَعْلَمُ، وَأَنْتَ عَلَّامُ الْغُيُوبِ، اللَّهُمَّ إِنْ كُنْتَ تَعْلَمُ أَنَّ هَٰذَا الْأَمْرَ خَيْرٌ لِي فِي دِينِي وَمَعَاشِي وَعَاقِبَةِ أَمْرِي فَاقْدُرْهُ لِي وَيَسِّرْهُ لِي ثُمَّ بَارِكْ لِي فِيهِ، وَإِنْ كُنْتَ تَعْلَمُ أَنَّ هَٰذَا الْأَمْرَ شَرٌّ لِي فِي دِينِي وَمَعَاشِي وَعَاقِبَةِ أَمْرِي فَاصْرِفْهُ عَنِّي وَاصْرِفْنِي عَنْهُ، وَاقْدُرْ لِيَ الْخَيْرَ حَيْثُ كَانَ ثُمَّ أَرْضِنِي بِهِ',
    "Allahumma inni astakhiruka bi'ilmik, wa astaqdiruka biqudratik, wa as'aluka min fadlikal-'azim, fa innaka taqdiru wa la aqdir, wa ta'lamu wa la a'lam, wa anta 'allamul-ghuyub. Allahumma in kunta ta'lamu anna hadhal-amra khayrun li fi dini wa ma'ashi wa 'aqibati amri faqdurhu li wa yassirhu li thumma barik li fih, wa in kunta ta'lamu anna hadhal-amra sharrun li fi dini wa ma'ashi wa 'aqibati amri fasrifhu 'anni wasrifni 'anh, waqdur liyal-khayra haythu kan, thumma ardini bih",
    'O Allah, I ask You to guide me by Your knowledge and to give me ability by Your power, and I ask of Your great bounty. You are able and I am not; You know and I do not, and You know the unseen. O Allah, if You know this matter (name it) is good for me in my religion, my life and my end, decree it for me, make it easy, then bless me in it. And if You know it is bad for me in my religion, my life and my end, turn it away from me and turn me away from it, decree good for me wherever it is, then make me content with it.',
    'Sahih al-Bukhari 1162',
    { virtue: { en: 'Pray two units of voluntary prayer, then make this dua and name your matter.', ar: 'يصلي ركعتين من غير الفريضة ثم يدعو ويسمي حاجته.' } }),

  // Travel
  sunnah('travel-ease', ['Starting a journey', 'عند بدء السفر'],
    'اللَّهُمَّ هَوِّنْ عَلَيْنَا سَفَرَنَا هَٰذَا وَاطْوِ عَنَّا بُعْدَهُ، اللَّهُمَّ أَنْتَ الصَّاحِبُ فِي السَّفَرِ، وَالْخَلِيفَةُ فِي الْأَهْلِ',
    "Allahumma hawwin 'alayna safarana hadha watwi 'anna bu'dah. Allahumma antas-sahibu fis-safar, wal-khalifatu fil-ahl",
    'O Allah, make this journey easy for us and shorten its distance. O Allah, You are the Companion on the journey and the One who looks after the family.',
    'Sahih Muslim 1342'),
  sunnah('travel-return', ['Returning from a journey', 'عند الرجوع من السفر'],
    'آيِبُونَ تَائِبُونَ عَابِدُونَ لِرَبِّنَا حَامِدُونَ',
    "Ayibuna, ta'ibuna, 'abiduna, li rabbina hamidun",
    'Returning, repenting, worshipping, and praising our Lord.',
    'Sahih Muslim 1342'),
  sunnah('farewell-traveller', ['Bidding farewell to a traveller', 'توديع المسافر'],
    'أَسْتَوْدِعُ اللَّهَ دِينَكَ وَأَمَانَتَكَ وَخَوَاتِيمَ عَمَلِكَ',
    "Astawdi'ullaha dinaka wa amanataka wa khawatima 'amalik",
    'I entrust to Allah your religion, your trust and the final outcome of your deeds.',
    "Sunan Abi Dawud 2600; Jami' at-Tirmidhi 3443"),
  sunnah('travel-climb', ['Going up and coming down', 'عند الصعود والنزول'],
    'اللَّهُ أَكْبَرُ ... سُبْحَانَ اللَّهِ',
    'Allahu akbar (going up) ... Subhanallah (coming down)',
    'Allah is the Greatest, when going up; Glory be to Allah, when coming down.',
    'Sahih al-Bukhari 2993'),

  // Food and hospitality
  sunnah('guest-for-host', ['A guest for the host', 'دعاء الضيف لصاحب الطعام'],
    'اللَّهُمَّ بَارِكْ لَهُمْ فِيمَا رَزَقْتَهُمْ، وَاغْفِرْ لَهُمْ وَارْحَمْهُمْ',
    "Allahumma barik lahum fima razaqtahum, waghfir lahum warhamhum",
    'O Allah, bless them in what You have provided them, and forgive them and have mercy on them.',
    'Sahih Muslim 2042'),
  sunnah('gave-drink', ['For one who gave food or drink', 'لمن أطعمك أو سقاك'],
    'اللَّهُمَّ أَطْعِمْ مَنْ أَطْعَمَنِي، وَاسْقِ مَنْ سَقَانِي',
    "Allahumma at'im man at'amani, wasqi man saqani",
    'O Allah, feed the one who fed me and give drink to the one who gave me drink.',
    'Sahih Muslim 2055'),
  sunnah('fasting-guest', ['Breaking fast as a guest', 'إذا أفطر عند قوم'],
    'أَفْطَرَ عِنْدَكُمُ الصَّائِمُونَ، وَأَكَلَ طَعَامَكُمُ الْأَبْرَارُ، وَصَلَّتْ عَلَيْكُمُ الْمَلَائِكَةُ',
    "Aftara 'indakumus-sa'imun, wa akala ta'amakumul-abrar, wa sallat 'alaykumul-mala'ikah",
    'May the fasting break their fast with you, the righteous eat your food, and the angels send blessings upon you.',
    'Sunan Abi Dawud 3854'),

  // Hardship and feelings
  sunnah('ya-hayyu', ['In need of help', 'عند الاستغاثة'],
    'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ',
    "Ya Hayyu ya Qayyum, bi rahmatika astaghith",
    'O Ever-Living, O Sustainer of all, by Your mercy I seek help.',
    "Jami' at-Tirmidhi 3524"),
  sunnah('rahmataka-arju', ['When overwhelmed', 'دعاء المكروب'],
    'اللَّهُمَّ رَحْمَتَكَ أَرْجُو فَلَا تَكِلْنِي إِلَىٰ نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَٰهَ إِلَّا أَنْتَ',
    "Allahumma rahmataka arju fala takilni ila nafsi tarfata 'ayn, wa aslih li sha'ni kullah, la ilaha illa ant",
    'O Allah, it is Your mercy I hope for, so do not leave me to myself even for the blink of an eye, and set right all my affairs. None has the right to be worshipped but You.',
    'Sunan Abi Dawud 5090'),
  sunnah('difficult-matter', ['When something is difficult', 'إذا استصعب عليه أمر'],
    'اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزْنَ إِذَا شِئْتَ سَهْلًا',
    "Allahumma la sahla illa ma ja'altahu sahla, wa anta taj'alul-hazna idha shi'ta sahla",
    'O Allah, nothing is easy except what You make easy, and You make the difficult easy if You will.',
    'Sahih Ibn Hibban 974'),
  sunnah('anger', ['When angry', 'عند الغضب'],
    'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ',
    "A'udhu billahi minash-shaytanir-rajim",
    'I seek refuge in Allah from the accursed devil.',
    'Sahih al-Bukhari 3282',
    { virtue: { en: 'The Prophet ﷺ said that saying this would take away the anger.', ar: 'لو قالها لذهب عنه ما يجد.' } }),
  sunnah('debt', ['For relief from debt', 'لقضاء الدين'],
    'اللَّهُمَّ اكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ، وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ',
    "Allahummak-fini bi halalika 'an haramik, wa aghnini bi fadlika 'amman siwak",
    'O Allah, suffice me with what You have made lawful instead of what You have forbidden, and by Your bounty make me free of need of anyone besides You.',
    "Jami' at-Tirmidhi 3563"),
  sunnah('qaddarallah', ['When something goes wrong', 'عند وقوع ما يكره'],
    'قَدَّرَ اللَّهُ وَمَا شَاءَ فَعَلَ',
    "Qaddarallahu wa ma sha'a fa'al",
    'Allah has decreed, and He does what He wills.',
    'Sahih Muslim 2664'),
  sunnah('fear-of-people', ['Fearing harm from people', 'عند الخوف من قوم'],
    'اللَّهُمَّ إِنَّا نَجْعَلُكَ فِي نُحُورِهِمْ، وَنَعُوذُ بِكَ مِنْ شُرُورِهِمْ',
    "Allahumma inna naj'aluka fi nuhurihim, wa na'udhu bika min shururihim",
    'O Allah, we place You before them and seek refuge in You from their evil.',
    'Sunan Abi Dawud 1537'),
  sunnah('bad-dream', ['After a bad dream', 'عند رؤية ما يكره في المنام'],
    'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ',
    "A'udhu billahi minash-shaytanir-rajim",
    'I seek refuge in Allah from the accursed devil. Then lightly blow to the left three times, turn onto the other side, and tell no one about the dream.',
    'Sahih Muslim 2261, 2262', { count: 3 }),

  // Health
  sunnah('visit-sick', ['Visiting the sick', 'عند عيادة المريض'],
    'لَا بَأْسَ، طَهُورٌ إِنْ شَاءَ اللَّهُ',
    "La ba's, tahurun in sha' Allah",
    'No harm; it is a purification, if Allah wills.',
    'Sahih al-Bukhari 3616'),
  sunnah('ruqyah', ['For healing another', 'الرقية للمريض'],
    'اللَّهُمَّ رَبَّ النَّاسِ، أَذْهِبِ الْبَأْسَ، اشْفِ أَنْتَ الشَّافِي، لَا شِفَاءَ إِلَّا شِفَاؤُكَ، شِفَاءً لَا يُغَادِرُ سَقَمًا',
    "Allahumma rabban-nas, adhhibil-ba's, ishfi antash-shafi, la shifa'a illa shifa'uk, shifa'an la yughadiru saqama",
    'O Allah, Lord of mankind, remove the harm and heal, for You are the Healer. There is no healing but Your healing, a healing that leaves no illness behind.',
    'Sahih al-Bukhari 5743'),
  sunnah('ask-shifa', ['Asking Allah to heal the sick', 'الدعاء للمريض بالشفاء'],
    'أَسْأَلُ اللَّهَ الْعَظِيمَ رَبَّ الْعَرْشِ الْعَظِيمِ أَنْ يَشْفِيَكَ',
    "As'alullahal-'azim, rabbal-'arshil-'azim, an yashfiyak",
    'I ask Allah the Magnificent, Lord of the Magnificent Throne, to heal you.',
    "Sunan Abi Dawud 3106; Jami' at-Tirmidhi 2083", { count: 7 }),
  sunnah('pain', ['When in pain', 'عند الألم'],
    'بِسْمِ اللَّهِ (ثَلَاثًا)، أَعُوذُ بِاللَّهِ وَقُدْرَتِهِ مِنْ شَرِّ مَا أَجِدُ وَأُحَاذِرُ (سَبْعًا)',
    "Bismillah (three times). A'udhu billahi wa qudratihi min sharri ma ajidu wa uhadhir (seven times)",
    'Place your hand where it hurts. In the name of Allah (three times). I seek refuge in Allah and His power from the evil of what I feel and fear (seven times).',
    'Sahih Muslim 2202'),
  sunnah('afiyah-body', ['For wellbeing', 'لطلب العافية'],
    'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ',
    "Allahumma 'afini fi badani, Allahumma 'afini fi sam'i, Allahumma 'afini fi basari, la ilaha illa ant",
    'O Allah, grant me wellbeing in my body. O Allah, grant me wellbeing in my hearing. O Allah, grant me wellbeing in my sight. None has the right to be worshipped but You.',
    'Sunan Abi Dawud 5090', { count: 3 }),
  sunnah('afw-afiyah', ['Pardon and wellbeing', 'العفو والعافية'],
    'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ',
    "Allahumma inni as'alukal-'afwa wal-'afiyata fid-dunya wal-akhirah",
    'O Allah, I ask You for pardon and wellbeing in this world and the next.',
    'Sunan Ibn Majah 3871'),

  // Nature and daily moments
  sunnah('rain', ['When it rains', 'عند نزول المطر'],
    'اللَّهُمَّ صَيِّبًا نَافِعًا',
    "Allahumma sayyiban nafi'a",
    'O Allah, let it be a beneficial rain.',
    'Sahih al-Bukhari 1032'),
  sunnah('after-rain', ['After the rain', 'بعد نزول المطر'],
    'مُطِرْنَا بِفَضْلِ اللَّهِ وَرَحْمَتِهِ',
    'Mutirna bi fadlillahi wa rahmatih',
    'We have been given rain by the bounty and mercy of Allah.',
    'Sahih al-Bukhari 846'),
  sunnah('wind', ['When the wind blows', 'عند هبوب الريح'],
    'اللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّهَا',
    "Allahumma inni as'aluka khayraha, wa a'udhu bika min sharriha",
    'O Allah, I ask You for its good, and I seek refuge in You from its harm.',
    'Sunan Abi Dawud 5097'),
  sunnah('new-moon', ['Seeing the new moon', 'عند رؤية الهلال'],
    'اللَّهُمَّ أَهِلَّهُ عَلَيْنَا بِالْيُمْنِ وَالْإِيمَانِ، وَالسَّلَامَةِ وَالْإِسْلَامِ، رَبِّي وَرَبُّكَ اللَّهُ',
    "Allahumma ahillahu 'alayna bil-yumni wal-iman, was-salamati wal-islam, rabbi wa rabbukallah",
    'O Allah, bring it over us with blessing and faith, safety and Islam. My Lord and your Lord is Allah.',
    "Jami' at-Tirmidhi 3451"),
  sunnah('sneezing', ['Sneezing', 'عند العطاس'],
    'الْحَمْدُ لِلَّهِ ... يَرْحَمُكَ اللَّهُ ... يَهْدِيكُمُ اللَّهُ وَيُصْلِحُ بَالَكُمْ',
    'Alhamdulillah ... Yarhamukallah ... Yahdikumullahu wa yuslihu balakum',
    'The one who sneezes says: Praise be to Allah. Whoever hears says: May Allah have mercy on you. The sneezer replies: May Allah guide you and set your affairs right.',
    'Sahih al-Bukhari 6224'),
  sunnah('good-news', ['When something pleases you', 'عند رؤية ما يحب'],
    'الْحَمْدُ لِلَّهِ الَّذِي بِنِعْمَتِهِ تَتِمُّ الصَّالِحَاتُ',
    "Alhamdu lillahil-ladhi bi ni'matihi tatimmus-salihat",
    'Praise be to Allah, by whose favour good things are completed.',
    'Sunan Ibn Majah 3803'),
  sunnah('bad-news', ['When something displeases you', 'عند رؤية ما يكره'],
    'الْحَمْدُ لِلَّهِ عَلَىٰ كُلِّ حَالٍ',
    "Alhamdu lillahi 'ala kulli hal",
    'Praise be to Allah in every circumstance.',
    'Sunan Ibn Majah 3803'),

  // Knowledge and guidance
  sunnah('ilm-nafi', ['For beneficial knowledge', 'لطلب العلم النافع'],
    'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
    "Allahumma inni as'aluka 'ilman nafi'a, wa rizqan tayyiba, wa 'amalan mutaqabbala",
    'O Allah, I ask You for beneficial knowledge, good provision and deeds that are accepted.',
    'Sunan Ibn Majah 925',
    { virtue: { en: 'The Prophet ﷺ said it after the Fajr prayer.', ar: 'كان يقوله إذا صلى الصبح.' } }),
  sunnah('anfani', ['Benefit from what I learn', 'الانتفاع بالعلم'],
    'اللَّهُمَّ انْفَعْنِي بِمَا عَلَّمْتَنِي، وَعَلِّمْنِي مَا يَنْفَعُنِي، وَزِدْنِي عِلْمًا',
    "Allahummanfa'ni bima 'allamtani, wa 'allimni ma yanfa'uni, wa zidni 'ilma",
    'O Allah, benefit me by what You have taught me, teach me what will benefit me, and increase me in knowledge.',
    'Sunan Ibn Majah 251'),
  sunnah('muqallib', ['For a steadfast heart', 'لثبات القلب'],
    'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَىٰ دِينِكَ',
    "Ya muqallibal-qulub, thabbit qalbi 'ala dinik",
    'O Turner of hearts, keep my heart firm upon Your religion.',
    "Jami' at-Tirmidhi 2140"),
  sunnah('huda-tuqa', ['Guidance and contentment', 'الهدى والتقى'],
    'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَىٰ وَالتُّقَىٰ وَالْعَفَافَ وَالْغِنَىٰ',
    "Allahumma inni as'alukal-huda wat-tuqa wal-'afafa wal-ghina",
    'O Allah, I ask You for guidance, piety, chastity and freedom from need.',
    'Sahih Muslim 2721'),

  // Protection
  sunnah('zawal-nimah', ['Keeping your blessings', 'دوام النعمة'],
    'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ زَوَالِ نِعْمَتِكَ، وَتَحَوُّلِ عَافِيَتِكَ، وَفُجَاءَةِ نِقْمَتِكَ، وَجَمِيعِ سَخَطِكَ',
    "Allahumma inni a'udhu bika min zawali ni'matik, wa tahawwuli 'afiyatik, wa fuja'ati niqmatik, wa jami'i sakhatik",
    'O Allah, I seek refuge in You from the loss of Your blessings, the change of Your wellbeing, the suddenness of Your punishment and all that displeases You.',
    'Sahih Muslim 2739'),
  sunnah('ajz-kasal', ['Against weakness and laziness', 'من العجز والكسل'],
    'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْعَجْزِ وَالْكَسَلِ، وَالْجُبْنِ وَالْهَرَمِ، وَالْبُخْلِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، وَمِنْ فِتْنَةِ الْمَحْيَا وَالْمَمَاتِ',
    "Allahumma inni a'udhu bika minal-'ajzi wal-kasal, wal-jubni wal-haram, wal-bukhl, wa a'udhu bika min 'adhabil-qabr, wa min fitnatil-mahya wal-mamat",
    'O Allah, I seek refuge in You from incapacity and laziness, cowardice and old age, and miserliness; and I seek refuge in You from the punishment of the grave and the trials of life and death.',
    'Sahih al-Bukhari 6367'),
  sunnah('sharri-ma-amiltu', ['From the harm of my deeds', 'من شر ما عملت'],
    'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ شَرِّ مَا عَمِلْتُ، وَمِنْ شَرِّ مَا لَمْ أَعْمَلْ',
    "Allahumma inni a'udhu bika min sharri ma 'amiltu, wa min sharri ma lam a'mal",
    'O Allah, I seek refuge in You from the evil of what I have done and the evil of what I have not done.',
    'Sahih Muslim 2716'),
  sunnah('protect-children', ['Protection for children', 'تعويذ الأولاد'],
    'أُعِيذُكُمَا بِكَلِمَاتِ اللَّهِ التَّامَّةِ، مِنْ كُلِّ شَيْطَانٍ وَهَامَّةٍ، وَمِنْ كُلِّ عَيْنٍ لَامَّةٍ',
    "U'idhukuma bi kalimatillahit-tammah, min kulli shaytanin wa hammah, wa min kulli 'aynin lammah",
    'I seek protection for you both in the perfect words of Allah from every devil and every harmful creature, and from every evil eye. (For one child: u‘idhuka; for several: u‘idhukum.)',
    'Sahih al-Bukhari 3371'),

  // Forgiveness
  sunnah('zalamtu-nafsi', ['Admitting wrong to oneself', 'ظلمت نفسي'],
    'اللَّهُمَّ إِنِّي ظَلَمْتُ نَفْسِي ظُلْمًا كَثِيرًا، وَلَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ، فَاغْفِرْ لِي مَغْفِرَةً مِنْ عِنْدِكَ، وَارْحَمْنِي، إِنَّكَ أَنْتَ الْغَفُورُ الرَّحِيمُ',
    "Allahumma inni zalamtu nafsi zulman kathira, wa la yaghfirudh-dhunuba illa ant, faghfir li maghfiratan min 'indik, warhamni, innaka antal-ghafurur-rahim",
    'O Allah, I have wronged myself greatly, and none forgives sins but You. So grant me forgiveness from Yourself and have mercy on me. You are the Forgiving, the Merciful.',
    'Sahih al-Bukhari 834; Sahih Muslim 2705'),
  sunnah('tub-alayya', ['Repentance', 'التوبة'],
    'رَبِّ اغْفِرْ لِي وَتُبْ عَلَيَّ، إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ',
    "Rabbigh-fir li wa tub 'alayy, innaka antat-tawwabur-rahim",
    'My Lord, forgive me and accept my repentance. You are the Accepter of repentance, the Merciful.',
    "Sunan Abi Dawud 1516; Jami' at-Tirmidhi 3434", { count: 100 }),
  sunnah('kaffarat-majlis', ['Ending a gathering', 'كفارة المجلس'],
    'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ',
    "Subhanakal-lahumma wa bihamdik, ash-hadu an la ilaha illa ant, astaghfiruka wa atubu ilayk",
    'Glory be to You, O Allah, and praise. I bear witness that none has the right to be worshipped but You. I ask Your forgiveness and turn to You in repentance.',
    "Jami' at-Tirmidhi 3433",
    { virtue: { en: 'It wipes away whatever idle talk happened in the gathering.', ar: 'غفر له ما كان في مجلسه ذلك.' } }),

  // Family and people
  sunnah('greeting', ['Greeting with salam', 'إلقاء السلام'],
    'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ',
    "As-salamu 'alaykum wa rahmatullahi wa barakatuh",
    'Peace be upon you, and the mercy of Allah and His blessings.',
    "Sunan Abi Dawud 5195; Jami' at-Tirmidhi 2689"),
  sunnah('jazakallah', ['Thanking someone', 'شكر من أحسن إليك'],
    'جَزَاكَ اللَّهُ خَيْرًا',
    'Jazakallahu khayra',
    'May Allah reward you with good.',
    "Jami' at-Tirmidhi 2035",
    { virtue: { en: 'Whoever says this to one who did him a favour has praised him fully.', ar: 'فقد أبلغ في الثناء.' } }),
  sunnah('marriage', ['Congratulating a newly married couple', 'التهنئة بالزواج'],
    'بَارَكَ اللَّهُ لَكَ، وَبَارَكَ عَلَيْكَ، وَجَمَعَ بَيْنَكُمَا فِي خَيْرٍ',
    "Barakallahu lak, wa baraka 'alayk, wa jama'a baynakuma fi khayr",
    'May Allah bless you, shower blessings upon you, and bring you together in good.',
    "Sunan Abi Dawud 2130; Jami' at-Tirmidhi 1091"),
];

export const ALL_DUAS: Dua[] = [...ADHKAR, ...DUA_EXTRA];
const BY_ID = new Map(ALL_DUAS.map((d) => [d.id, d]));
export const duaById = (id: string): Dua | undefined => BY_ID.get(id);

/** Art names the app maps to images; kept as plain strings so this package stays platform free. */
export type DuaArt =
  | 'sunrise' | 'night' | 'house' | 'airplane' | 'food' | 'rain' | 'bandage' | 'mending-heart' | 'bulb' | 'shield'
  | 'folded-hands' | 'bed' | 'family' | 'droplet' | 'sun' | 'star' | 'rainbow' | 'heart' | 'halo' | 'pensive'
  | 'anxious' | 'angry' | 'sick' | 'luggage' | 'grad' | 'alarm' | 'seedling' | 'dove' | 'mosque' | 'book' | 'beads'
  | 'kaaba' | 'palms' | 'moon';

export interface DuaChapter {
  id: string;
  en: string;
  ar: string;
  art: DuaArt;
  ids: string[];
}

export interface DuaCollection {
  id: string;
  en: string;
  ar: string;
  blurb: { en: string; ar: string };
  art: DuaArt;
  /** Gradient stops for the collection's scene, top to bottom. */
  scene: [string, string, string];
  chapters: DuaChapter[];
}

const ch = (id: string, en: string, ar: string, art: DuaArt, ids: string[]): DuaChapter => ({ id, en, ar, art, ids });
const inCategory = (category: Dua['categories'][number]) => ADHKAR.filter((d) => d.categories.includes(category)).map((d) => d.id);

export const DUA_COLLECTIONS: DuaCollection[] = [
  {
    id: 'day-night', en: 'Morning & Evening', ar: 'الصباح والمساء', art: 'sunrise',
    blurb: { en: 'Supplications around the time of day.', ar: 'أذكار أوقات اليوم.' },
    scene: ['#F6B36B', '#C2577A', '#2A2457'],
    chapters: [
      ch('waking', 'When waking up', 'عند الاستيقاظ', 'alarm', inCategory('waking')),
      ch('morning', 'Morning remembrance', 'أذكار الصباح', 'sunrise', inCategory('morning')),
      ch('evening', 'Evening remembrance', 'أذكار المساء', 'night', inCategory('evening')),
      ch('sleep', 'Before sleeping', 'قبل النوم', 'bed', inCategory('sleep')),
      ch('bad-dream', 'After a bad dream', 'عند الرؤيا المكروهة', 'moon', ['bad-dream']),
    ],
  },
  {
    id: 'prayer', en: 'Prayer', ar: 'الصلاة', art: 'mosque',
    blurb: { en: 'From the call to prayer to the final salam.', ar: 'من الأذان إلى التسليم.' },
    scene: ['#2FB487', '#0F6B5C', '#0A2F33'],
    chapters: [
      ch('purification', 'Purification', 'الطهارة', 'droplet', ['enter-toilet', 'leave-toilet', 'before-wudu', 'after-wudu']),
      ch('adhan-mosque', 'Adhan and the mosque', 'الأذان والمسجد', 'mosque', inCategory('mosque')),
      ch('in-prayer', 'Within the prayer', 'في الصلاة', 'palms', ['istiftah', 'ruku', 'rising-ruku', 'sujud', 'between-sajdas', 'before-salam']),
      ch('after-prayer', 'After the prayer', 'بعد الصلاة', 'beads', inCategory('after-prayer')),
      ch('witr-istikhara', 'Qunut and istikhara', 'القنوت والاستخارة', 'star', ['qunut-witr', 'istikhara']),
    ],
  },
  {
    id: 'home', en: 'Home & Family', ar: 'البيت والأسرة', art: 'house',
    blurb: { en: 'For leaving, returning and the people you love.', ar: 'للخروج والدخول ولمن تحب.' },
    scene: ['#F2C38B', '#B9774E', '#3D2A2A'],
    chapters: [
      ch('home', 'Leaving and entering home', 'الخروج والدخول', 'house', inCategory('home')),
      ch('clothes', 'Clothing', 'اللباس', 'star', ['getting-dressed', 'new-clothes']),
      ch('family', 'Family and children', 'الأسرة والأولاد', 'family', ['q-17-24', 'q-14-40', 'q-25-74', 'protect-children', 'marriage']),
      ch('people', 'With people', 'مع الناس', 'heart', ['greeting', 'jazakallah', 'kaffarat-majlis']),
    ],
  },
  {
    id: 'food', en: 'Food & Drink', ar: 'الطعام والشراب', art: 'food',
    blurb: { en: 'Before, after and with your hosts.', ar: 'قبل الطعام وبعده ومع المضيف.' },
    scene: ['#FFCF7A', '#E07A3F', '#5A2A1E'],
    chapters: [
      ch('eating', 'Eating', 'الطعام', 'food', inCategory('food')),
      ch('hospitality', 'Hospitality', 'الضيافة', 'heart', ['guest-for-host', 'gave-drink', 'fasting-guest']),
      ch('fasting', 'Fasting and Ramadan', 'الصيام ورمضان', 'moon', inCategory('fasting')),
    ],
  },
  {
    id: 'travel', en: 'Travel', ar: 'السفر', art: 'airplane',
    blurb: { en: 'For the road, the journey and coming home.', ar: 'للطريق والرحلة والعودة.' },
    scene: ['#7CC6F2', '#3A78C2', '#1B2A55'],
    chapters: [
      ch('journey', 'The journey', 'الرحلة', 'airplane', [...inCategory('travel'), 'travel-ease', 'travel-climb']),
      ch('farewell', 'Farewell and return', 'الوداع والعودة', 'luggage', ['farewell-traveller', 'travel-return']),
    ],
  },
  {
    id: 'hardship', en: 'Hardship & Feelings', ar: 'الشدائد والمشاعر', art: 'mending-heart',
    blurb: { en: 'Words for anxiety, sadness, anger and fear.', ar: 'أدعية للقلق والحزن والغضب والخوف.' },
    scene: ['#B08CF0', '#6A4FB8', '#231A47'],
    chapters: [
      ch('distress', 'Worry and distress', 'الهم والكرب', 'anxious', [...inCategory('distress'), 'ya-hayyu', 'rahmataka-arju']),
      ch('difficulty', 'When things are hard', 'عند الصعوبات', 'seedling', ['difficult-matter', 'qaddarallah', 'debt', 'bad-news']),
      ch('anger', 'Anger', 'الغضب', 'angry', ['anger']),
      ch('fear', 'Fear', 'الخوف', 'shield', ['fear-of-people', 'kalimat-tammat']),
    ],
  },
  {
    id: 'health', en: 'Health & Healing', ar: 'الصحة والشفاء', art: 'bandage',
    blurb: { en: 'For yourself and for those who are unwell.', ar: 'لنفسك ولمن مرض.' },
    scene: ['#8FE3C8', '#3BA58C', '#14403D'],
    chapters: [
      ch('sick', 'Visiting the sick', 'عيادة المريض', 'sick', ['visit-sick', 'ruqyah', 'ask-shifa']),
      ch('pain', 'Pain', 'الألم', 'bandage', ['pain']),
      ch('wellbeing', 'Wellbeing', 'العافية', 'heart', ['afiyah-body', 'afw-afiyah']),
    ],
  },
  {
    id: 'forgiveness', en: 'Forgiveness & Praise', ar: 'الاستغفار والذكر', art: 'folded-hands',
    blurb: { en: 'Seeking forgiveness and remembering Allah.', ar: 'الاستغفار وذكر الله.' },
    scene: ['#9AD0F5', '#4C8FCB', '#1E3460'],
    chapters: [
      ch('istighfar', 'Seeking forgiveness', 'الاستغفار', 'folded-hands', ['sayyid-al-istighfar', 'zalamtu-nafsi', 'tub-alayya', 'istighfar-100', 'laylat-al-qadr']),
      ch('dhikr', 'Through the day', 'ذكر اليوم', 'beads', inCategory('daily')),
      ch('gratitude', 'Gratitude', 'الشكر', 'halo', ['good-news', 'bad-news', 'ainni']),
    ],
  },
  {
    id: 'nature', en: 'Nature & Moments', ar: 'الطبيعة واللحظات', art: 'rainbow',
    blurb: { en: 'Rain, wind, the new moon and everyday moments.', ar: 'المطر والريح والهلال ولحظات اليوم.' },
    scene: ['#A6E1FA', '#5BA7D6', '#26476B'],
    chapters: [
      ch('weather', 'Rain and wind', 'المطر والريح', 'rain', ['rain', 'after-rain', 'wind']),
      ch('moon', 'The new moon', 'الهلال', 'moon', ['new-moon']),
      ch('moments', 'Everyday moments', 'لحظات اليوم', 'star', ['sneezing', 'good-news', 'bad-news']),
    ],
  },
  {
    id: 'knowledge', en: 'Knowledge & Guidance', ar: 'العلم والهداية', art: 'bulb',
    blurb: { en: 'For learning, guidance and a firm heart.', ar: 'للعلم والهداية وثبات القلب.' },
    scene: ['#FFE08A', '#D59A2C', '#4A3410'],
    chapters: [
      ch('knowledge', 'Knowledge', 'العلم', 'grad', ['ilm-nafi', 'anfani', 'q-20-114', 'q-20-25']),
      ch('guidance', 'Guidance and steadfastness', 'الهداية والثبات', 'star', ['muqallib', 'huda-tuqa', 'q-3-8']),
      ch('protection', 'Protection', 'الحماية', 'shield', ['zawal-nimah', 'ajz-kasal', 'sharri-ma-amiltu', 'bismillah-la-yadurru']),
    ],
  },
  {
    id: 'quranic', en: 'Duas from the Quran', ar: 'أدعية من القرآن', art: 'book',
    blurb: { en: 'Supplications from the Quran itself.', ar: 'أدعية من كتاب الله.' },
    scene: ['#E9D29B', '#A7803A', '#2C2412'],
    chapters: [ch('quranic', 'Quranic supplications', 'أدعية قرآنية', 'book', inCategory('quranic'))],
  },
];

export const ALL_CHAPTERS: DuaChapter[] = DUA_COLLECTIONS.flatMap((c) => c.chapters);
export const chapterById = (id: string) => ALL_CHAPTERS.find((c) => c.id === id);
export const collectionOfChapter = (id: string) => DUA_COLLECTIONS.find((c) => c.chapters.some((x) => x.id === id));
/** The first chapter a dua appears in, for a title and art when it is opened from search or saved lists. */
export const chapterOfDua = (id: string) => ALL_CHAPTERS.find((c) => c.ids.includes(id));

/** "How are you feeling?" shortcuts, each opening the chapter that speaks to it. */
export const DUA_FEELINGS: { id: string; en: string; ar: string; art: DuaArt; chapter: string }[] = [
  { id: 'anxious', en: 'Anxious', ar: 'قلق', art: 'anxious', chapter: 'distress' },
  { id: 'sad', en: 'Sad', ar: 'حزين', art: 'pensive', chapter: 'difficulty' },
  { id: 'angry', en: 'Angry', ar: 'غاضب', art: 'angry', chapter: 'anger' },
  { id: 'unwell', en: 'Unwell', ar: 'مريض', art: 'sick', chapter: 'sick' },
  { id: 'grateful', en: 'Grateful', ar: 'شاكر', art: 'halo', chapter: 'gratitude' },
  { id: 'guilty', en: 'Regretful', ar: 'نادم', art: 'folded-hands', chapter: 'istighfar' },
  { id: 'afraid', en: 'Afraid', ar: 'خائف', art: 'shield', chapter: 'fear' },
  { id: 'lost', en: 'Need guidance', ar: 'أحتاج هداية', art: 'star', chapter: 'guidance' },
];

/** Hand-picked duas for the landing page's "Essential duas" shelf. */
export const ESSENTIAL_DUAS = ['leave-home', 'sayyid-al-istighfar', 'q-2-201', 'istikhara', 'ya-hayyu', 'afw-afiyah', 'muqallib', 'travel-ease'];

/** One dua a day, the same for everyone, from the Sunnah supplications that carry a title. */
export function duaOfTheDay(day: string): Dua {
  const pool = DUA_EXTRA;
  let hash = 0;
  for (const c of day) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length]!;
}

const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ًͯ-ٰٟۖ-ۭ'’‘ʿʾ-]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');

/** Duas matching words in a title, chapter, meaning, transliteration or Arabic wording. */
export function searchDuas(query: string): Dua[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return ALL_DUAS.filter((d) => {
    const chapters = ALL_CHAPTERS.filter((c) => c.ids.includes(d.id)).map((c) => `${c.en} ${c.ar}`).join(' ');
    const haystack = fold([d.title?.en, d.title?.ar, chapters, d.meaning, d.transliteration, d.arabic, d.source].filter(Boolean).join(' '));
    return words.every((w) => haystack.includes(w));
  });
}
