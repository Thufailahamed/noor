/**
 * Learning resources. Limited to primary-source reference tools (Quran text, translations, hadith with
 * gradings, Arabic grammar, moon sighting data) rather than opinion sites. Each link was checked to load on
 * the date given.
 */

export type ResourceKind = 'quran' | 'translation' | 'hadith' | 'arabic' | 'calendar';

export interface Resource {
  id: string;
  kind: ResourceKind;
  name: string;
  url: string;
  languages: string;
  en: string;
  ar: string;
  checked: string;
}

export const RESOURCES: Resource[] = [
  {
    id: 'quran-com',
    kind: 'quran',
    name: 'Quran.com',
    url: 'https://quran.com',
    languages: 'Many',
    en: 'Read and listen to the Quran with translations and tafsir, from Quran Foundation, who also supply NOOR’s recitation and tafsir.',
    ar: 'قراءة القرآن والاستماع إليه مع الترجمات والتفاسير، من مؤسسة القرآن التي توفر التلاوات والتفاسير في نور.',
    checked: '2026-12-09',
  },
  {
    id: 'tanzil',
    kind: 'quran',
    name: 'Tanzil Project',
    url: 'https://tanzil.net',
    languages: 'Arabic',
    en: 'The verified Quran text used in NOOR, with its history of corrections.',
    ar: 'النص القرآني الموثق المستخدم في نور، مع سجل تصحيحاته.',
    checked: '2026-12-09',
  },
  {
    id: 'quranenc',
    kind: 'translation',
    name: 'QuranEnc.com',
    url: 'https://quranenc.com',
    languages: 'Many',
    en: 'Encyclopedia of reviewed translations of the meanings of the Quran. NOOR’s translations come from here.',
    ar: 'موسوعة ترجمات معاني القرآن الكريم المراجعة، ومنها ترجمات نور.',
    checked: '2026-12-09',
  },
  {
    id: 'corpus',
    kind: 'arabic',
    name: 'Quranic Arabic Corpus',
    url: 'https://corpus.quran.com',
    languages: 'English, Arabic',
    en: 'Word-by-word grammar and morphology of every ayah, from the University of Leeds.',
    ar: 'إعراب وصرف كل كلمة في القرآن، من جامعة ليدز.',
    checked: '2026-12-09',
  },
  {
    id: 'sunnah-com',
    kind: 'hadith',
    name: 'Sunnah.com',
    url: 'https://sunnah.com',
    languages: 'Arabic, English and others',
    en: 'The major hadith collections in Arabic with English, with reference numbers and gradings. The adhkar sources in NOOR can be looked up here.',
    ar: 'كتب الحديث الكبرى بالعربية والإنجليزية مع الترقيم والأحكام، ويمكن مراجعة مصادر الأذكار في نور فيه.',
    checked: '2026-12-09',
  },
  {
    id: 'dorar',
    kind: 'hadith',
    name: 'Dorar.net',
    url: 'https://dorar.net',
    languages: 'Arabic',
    en: 'Hadith encyclopedia with the gradings of classical scholars.',
    ar: 'الموسوعة الحديثية مع أحكام المحدثين.',
    checked: '2026-12-09',
  },
  {
    id: 'icop',
    kind: 'calendar',
    name: 'International Astronomical Center',
    url: 'https://www.astronomycenter.net',
    languages: 'Arabic, English',
    en: 'Crescent visibility maps and reports, useful for checking the start of Ramadan and the Eids where you live.',
    ar: 'خرائط وتقارير رؤية الهلال، مفيدة لمعرفة بداية رمضان والأعياد في بلدك.',
    checked: '2026-12-09',
  },
];
