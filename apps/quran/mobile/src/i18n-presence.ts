/**
 * Strings for NOOR Wave live presence (Phase 4). Merged into i18n.ts.
 *
 * Wording rules: participation is never called worship, never verified, never ranked. Numbers are "about" or
 * "rounded". Nothing congratulates, scores or compares.
 */
export const presenceEn = {
  // Worldwide counter
  presenceCount: '{count} participating worldwide',
  presenceFew: 'A few participating worldwide',
  presenceZero: 'No one is in a public session right now',
  presenceZeroInvite: 'Begin a quiet session whenever you are ready.',
  presenceLoading: 'Looking for others…',
  presenceOffline: 'Offline. Shared presence returns when you are connected.',
  presenceReconnecting: 'Reconnecting…',
  presenceUnavailable: 'Shared presence is not available right now. Your sessions are not affected.',
  presenceDelayed: 'Delayed · as of {time}',
  presenceUpdated: 'Rounded · {time}',
  presenceWhatTitle: 'What this number means',
  presenceWhatBody:
    'People who chose to join a public session in NOOR Wave and have one open now, rounded down. One person on two phones counts once. It does not count people who only opened the app, private sessions, or anyone whose session has ended, and it does not measure or verify worship.',
  presenceDegraded: 'Some parts of the world may be missing for a moment.',

  // Globe layers
  presenceShowTitle: 'Show on the Earth',
  presenceModePrayer: 'Prayer times',
  presenceModePresence: 'Participation',
  presenceModeCombined: 'Both',
  presenceShowNote:
    'Prayer times are calculated for every place and do not depend on anyone. Participation shows only people who chose to join, in wide regions, once enough have joined there.',
  presenceFilterAll: 'All',
  presenceFilterQuran: 'Quran',
  presenceFilterFajr: 'Fajr',
  presenceFilterSalah: 'Daily prayer',
  presenceFilterTahajjud: 'Night',
  presenceFilterAdhkar: 'Adhkar',
  presenceFilterKahf: 'Al-Kahf',
  presenceFilterSeasonal: 'Seasonal',
  presenceNoRegions: 'No region has enough participants to be shown yet.',

  // Categories
  presenceCatSalah: 'Daily prayer',
  presenceCatFajr: 'Fajr',
  presenceCatQuran: 'Quran',
  presenceCatKahf: 'Al-Kahf',
  presenceCatTahajjud: 'Night',
  presenceCatAdhkar: 'Adhkar',
  presenceCatRamadan: 'Ramadan',
  presenceCatSeasonal: 'Seasonal',
  presenceCatSilent: 'Silent Sanctuary',

  // Region sheet
  presenceRegionTitle: 'Shared participation',
  presenceRegionCount: 'About {count} participating in this region',
  presenceRegionIn: 'Gathered in',
  presenceRegionHidden: 'Nothing is shown for this place. A wide region appears only once at least 20 people there have joined, and a single person is never shown.',
  presenceRegionFind: 'Find a wave',

  // Joining
  presenceHowTitle: 'How to join',
  presencePrivate: 'Privately',
  presencePrivateBody: 'Only on this device. Nothing is sent.',
  presenceGlobal: 'Count me anonymously',
  presenceGlobalBody: 'Adds one to the worldwide count. No name, no place.',
  presenceRegion: 'Count me in my wide region',
  presenceRegionBody: 'Also adds to {region}, which is shown only once at least 20 people there have joined.',
  presenceRegionMissing: 'Choose a prayer place first to share a wide region.',
  presencePrivacyNote: 'Joining publicly is not a record of worship. NOOR does not know what you read or pray, and no one can see that it was you.',
  presenceLength: 'Length',
  presenceOpen: 'Open',
  presenceBeginPrivately: 'Begin privately',
  presenceBeginPublicly: 'Join anonymously',

  // The open session
  presenceJoining: 'Joining the anonymous count…',
  presenceCounted: 'Counted anonymously',
  presenceCountedIn: 'Counted anonymously in {region}',
  presenceCountedReconnecting: 'Counted · reconnecting',
  presenceFailed: 'Could not join the count. Your session continues privately.',
  presenceExpired: 'No longer counted. Your session continues privately.',
  presenceEnded: 'Left the count. Your session continues privately.',
  presenceLeave: 'Leave the count',
  presenceScreenFreeTimed: 'You can lock your phone. You stay counted until {time}.',
  presenceScreenFreeOpen: 'You can lock your phone. You stay counted for about 20 minutes, or until you return.',
  presenceTogether: 'Alongside {count} worldwide',

  // Completion
  presenceDoneCounted: 'You were part of the anonymous count for this session. Nothing about it stays on our servers beyond a few minutes.',

  // Settings
  presenceSettingsLive: 'Live presence',
  presenceForget: 'Forget this device',
  presenceForgetBody: 'Ends any public session and deletes this device’s anonymous identity on our servers.',
  presenceForgotten: 'This device’s anonymous identity has been deleted.',
  presenceForgetFailed: 'Could not reach the server. The identity was removed from this device.',

  // In the Quran reader
  presenceReaderTitle: 'Global Quran Wave',
  presenceReaderBody: 'Join the anonymous count while you read. What you read is never shared.',
  presenceReaderJoin: 'Join',
  presenceReaderActive: 'Global Quran Wave · counted anonymously',
  presenceReaderPrivate: 'Global Quran Wave · private',
  presenceReaderEnd: 'End',
  presenceReaderOpen: 'Open Wave',
};

export const presenceAr: Record<keyof typeof presenceEn, string> = {
  presenceCount: '{count} يشاركون حول العالم',
  presenceFew: 'قليلون يشاركون حول العالم',
  presenceZero: 'لا أحد في جلسة عامة الآن',
  presenceZeroInvite: 'ابدأ جلسة هادئة متى شئت.',
  presenceLoading: 'جارٍ البحث عن الآخرين…',
  presenceOffline: 'غير متصل. يعود الحضور المشترك عند الاتصال.',
  presenceReconnecting: 'جارٍ إعادة الاتصال…',
  presenceUnavailable: 'الحضور المشترك غير متاح الآن. جلساتك لا تتأثر.',
  presenceDelayed: 'متأخر · حتى {time}',
  presenceUpdated: 'رقم مقرّب · {time}',
  presenceWhatTitle: 'ماذا يعني هذا الرقم',
  presenceWhatBody:
    'أشخاص اختاروا الانضمام إلى جلسة عامة في نور ويف ولديهم جلسة مفتوحة الآن، مقرّبًا إلى الأدنى. الشخص على هاتفين يُحسب مرة واحدة. لا يحسب من فتح التطبيق فقط، ولا الجلسات الخاصة، ولا من انتهت جلسته، ولا يقيس العبادة ولا يتحقق منها.',
  presenceDegraded: 'قد تغيب بعض أنحاء العالم للحظات.',

  presenceShowTitle: 'اعرض على الأرض',
  presenceModePrayer: 'أوقات الصلاة',
  presenceModePresence: 'المشاركة',
  presenceModeCombined: 'كلاهما',
  presenceShowNote: 'أوقات الصلاة محسوبة لكل مكان ولا تعتمد على أحد. تعرض المشاركة فقط من اختاروا الانضمام، في مناطق واسعة، بعد أن ينضم عدد كافٍ هناك.',
  presenceFilterAll: 'الكل',
  presenceFilterQuran: 'القرآن',
  presenceFilterFajr: 'الفجر',
  presenceFilterSalah: 'الصلوات اليومية',
  presenceFilterTahajjud: 'الليل',
  presenceFilterAdhkar: 'الأذكار',
  presenceFilterKahf: 'الكهف',
  presenceFilterSeasonal: 'المواسم',
  presenceNoRegions: 'لا توجد منطقة فيها عدد كافٍ من المشاركين لعرضها بعد.',

  presenceCatSalah: 'الصلوات اليومية',
  presenceCatFajr: 'الفجر',
  presenceCatQuran: 'القرآن',
  presenceCatKahf: 'الكهف',
  presenceCatTahajjud: 'الليل',
  presenceCatAdhkar: 'الأذكار',
  presenceCatRamadan: 'رمضان',
  presenceCatSeasonal: 'المواسم',
  presenceCatSilent: 'الملاذ الصامت',

  presenceRegionTitle: 'المشاركة المشتركة',
  presenceRegionCount: 'نحو {count} يشاركون في هذه المنطقة',
  presenceRegionIn: 'يجتمعون في',
  presenceRegionHidden: 'لا يظهر شيء لهذا المكان. تظهر المنطقة الواسعة فقط بعد أن ينضم فيها ٢٠ شخصًا على الأقل، ولا يظهر شخص واحد أبدًا.',
  presenceRegionFind: 'ابحث عن موجة',

  presenceHowTitle: 'طريقة الانضمام',
  presencePrivate: 'بشكل خاص',
  presencePrivateBody: 'على هذا الجهاز فقط. لا يُرسل شيء.',
  presenceGlobal: 'احسبني دون اسم',
  presenceGlobalBody: 'يضيف واحدًا إلى العدد العالمي. بلا اسم ولا مكان.',
  presenceRegion: 'احسبني في منطقتي الواسعة',
  presenceRegionBody: 'ويضيف أيضًا إلى {region}، التي لا تظهر إلا بعد أن ينضم فيها ٢٠ شخصًا على الأقل.',
  presenceRegionMissing: 'اختر مكان الصلاة أولًا لمشاركة منطقة واسعة.',
  presencePrivacyNote: 'الانضمام العام ليس سجلًا للعبادة. لا يعرف نور ما تقرأ أو تصلي، ولا يستطيع أحد أن يعرف أنك أنت.',
  presenceLength: 'المدة',
  presenceOpen: 'مفتوحة',
  presenceBeginPrivately: 'ابدأ بشكل خاص',
  presenceBeginPublicly: 'انضم دون اسم',

  presenceJoining: 'جارٍ الانضمام إلى العدد دون اسم…',
  presenceCounted: 'محسوب دون اسم',
  presenceCountedIn: 'محسوب دون اسم في {region}',
  presenceCountedReconnecting: 'محسوب · جارٍ إعادة الاتصال',
  presenceFailed: 'تعذّر الانضمام إلى العدد. تستمر جلستك بشكل خاص.',
  presenceExpired: 'لم تعد محسوبًا. تستمر جلستك بشكل خاص.',
  presenceEnded: 'غادرت العدد. تستمر جلستك بشكل خاص.',
  presenceLeave: 'غادر العدد',
  presenceScreenFreeTimed: 'يمكنك قفل هاتفك. تبقى محسوبًا حتى {time}.',
  presenceScreenFreeOpen: 'يمكنك قفل هاتفك. تبقى محسوبًا نحو ٢٠ دقيقة، أو حتى تعود.',
  presenceTogether: 'مع {count} حول العالم',

  presenceDoneCounted: 'كنت جزءًا من العدد دون اسم في هذه الجلسة. لا يبقى شيء عنها على خوادمنا بعد دقائق قليلة.',

  presenceSettingsLive: 'الحضور المباشر',
  presenceForget: 'انسَ هذا الجهاز',
  presenceForgetBody: 'ينهي أي جلسة عامة ويحذف هوية هذا الجهاز المجهولة من خوادمنا.',
  presenceForgotten: 'حُذفت هوية هذا الجهاز المجهولة.',
  presenceForgetFailed: 'تعذّر الوصول إلى الخادم. أُزيلت الهوية من هذا الجهاز.',

  presenceReaderTitle: 'موجة القرآن العالمية',
  presenceReaderBody: 'انضم إلى العدد دون اسم أثناء القراءة. ما تقرؤه لا يُشارك أبدًا.',
  presenceReaderJoin: 'انضم',
  presenceReaderActive: 'موجة القرآن العالمية · محسوب دون اسم',
  presenceReaderPrivate: 'موجة القرآن العالمية · خاصة',
  presenceReaderEnd: 'إنهاء',
  presenceReaderOpen: 'افتح الموجة',
};
