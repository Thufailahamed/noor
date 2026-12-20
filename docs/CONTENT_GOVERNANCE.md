# Content governance

## Rules

1. No person or program in this project types, generates, edits or normalises Quran Arabic text.
   Test fixtures use placeholder strings.
2. Every piece of content has a provider, external ID, language, licence, attribution, version,
   retrieval time and approval status (`content_sources`).
3. Translations and tafsir are always labelled as such, with their author.
4. Nothing is scraped. No work is assumed redistributable.
5. AI answers cite approved sources or say that reliable sources are insufficient.
6. A failed content validation blocks release of the affected feature.

## Canonical Arabic text

Source: [Tanzil Project](https://tanzil.net), Uthmani 1.1 and metadata, downloaded 2026-12-08 with the
download page's default options. CC BY 3.0, verbatim copies only. Files: `packages/quran-content/data`
(`.gitattributes` stops line ending conversion). Checksums: `packages/quran-content/src/tanzil.ts`.

Search matches typed Arabic against Tanzil's Simple Clean 1.1 text (`quran-simple-clean.txt`, downloaded
2026-12-09, same terms and checksum checks). It is only compared with, never displayed: results show the
Uthmani text. Folding of accents and vowel signs applies to the comparison copy in memory.

To update, download again, review the changes listed at <https://tanzil.net/updates/>, replace the file,
update the checksum, and record the review. Never edit the file by hand.

In this text the basmala is part of the line for ayah 1 of most surahs, and is displayed that way.
Whether to present it as a separate heading needs a decision by a qualified reviewer.

## Quran font

[Amiri Quran](https://github.com/aliftype/amiri) 1.003, SIL Open Font License
(`packages/quran-content/fonts/OFL.txt`). The release archive matched its published SHA-256 when downloaded
on 2026-12-08. A test checks the font file's checksum and that it has a glyph for every character in the
text. The text is never shown in a fallback font.

## Translations

Source: [QuranEnc.com](https://quranenc.com), through its public API. Its terms (read 2026-12-08) allow
download and re-publishing when: nothing is modified, added or deleted; the publisher and QuranEnc.com are
named; the version number is stated; the transcript information is kept; notes are reported to QuranEnc.com;
copies are updated to the latest version; and no inappropriate advertising is shown with them.

**Open question before release:** the terms do not mention commercial use. Confirm with QuranEnc.com in
writing before the app is sold or carries paid features.

How the terms are met:

- Translation and footnote strings are stored and shown unchanged. The source's Arabic column is left out:
  the app shows only the verified Tanzil text.
- The reader shows the edition title, version and QuranEnc.com, with a link for reporting an issue.
- `pnpm translations:check` fails when QuranEnc.com has a newer version. Run it before every release.

To update: run `pnpm translations:build`, have the changes reviewed, commit the catalog
(`packages/quran-content/src/translation-catalog.json`), publish to R2, then deploy the API. The build fails
an edition with a missing, reordered or empty ayah. QuranEnc.com serves only its latest version, so the
published R2 files are the retained copies.

Tanzil's translations are not used: they are offered for non-commercial purposes only.

## Provider terms in brief (Quran Foundation, read 2026-12-08)

- Free to use; charging for the app is allowed. The content itself may not be sold or redistributed.
- No storage over one week, except Content Sync, fonts and mushaf images, and user requested audio downloads.
- No training, fine tuning or evaluating of AI models with their content.
- Retrieval inside the app (RAG) is stated to be distinct from training. Embeddings that reproduce the content,
  and anything else kept for retrieval, stay under the storage limit. Summaries and AI answers count as
  "Derived Materials" (read 2026-12-09, page last updated 2026-11-20).
- Not addressed: sending content to a model vendor, and that vendor's retention. Their developer privacy
  template asks for vendors handling user data to be named, under a data protection contract.
- Credit Quran Foundation, and the reciter for audio.
- A public privacy policy and terms of use are required.

This is a working summary, not legal advice. Read the current terms at
<https://api-docs.quran.foundation/legal/developer-terms/> before release.

## Recitation

- Audio comes from Quran Foundation's chapter recitations. The app credits Quran Foundation and the reciter.
- Streaming keeps ayah timings in memory only.
- A download happens only when the reader asks, stays in private app storage and can be deleted.
- Timings kept for offline use come from Content Sync. The app syncs when it opens or returns, at most once a
  day, and deletes a download whose recording was replaced. The reader can then download it again.
- No recitation is bundled with the app.

## Tafsir

- From Quran Foundation, shown with the work's name and author and labelled as tafsir.
- Online only. The API caches it for 24 hours and the app holds it in memory; it is never saved on the device.
- The provider's HTML is turned into plain headings and paragraphs. Words are not changed, reordered or added.
- A response for a different work or ayah is rejected. Commentary that covers several ayahs says so.
- Not reviewed: which works to offer, and their rendering, need a qualified reviewer before release.

## Duas and adhkar

- Quranic duas and adhkar (Ayat al-Kursi, the last three surahs, the end of al-Baqarah and the Quranic
  supplications) are stored as references only (`surah`, `from`, `to`). The app renders them from the
  bundled, checksummed Tanzil text, so no Quranic Arabic is typed anywhere in the lifestyle package.
- Supplications from the Sunnah carry their Arabic wording, a transliteration, an English meaning, the
  suggested count and a hadith reference (`packages/lifestyle/src/adhkar.ts`). The wording was entered by
  hand from the cited collections and is **pending review by a qualified scholar**; the app says so on every
  adhkar screen. Nothing marks it reviewed yet.
- Meanings in the other translation languages (`dua-meanings.json`) are machine translations of our English
  meanings, shown when that translation edition is chosen. They are **not reviewed**: a native speaker and a
  qualified scholar must check each language before release.
- Event descriptions and fasting reasons (`events.ts`) cite their sources and carry the same review status.

## Prayer times, qibla and the Hijri calendar

- Prayer times come from [adhan](https://github.com/batoulapps/adhan-js) 4.4.3, computed on the device.
  Tests compare them with api.aladhan.com for Makkah (Umm al-Qura, Ramadan), New York (ISNA, Hanafi) and
  London (MWL, high latitude). The method follows the place's country until the reader picks one; minute
  adjustments are limited to ±60 and the app says that the local mosque's timetable comes first.
- Umm al-Qura's Isha is set 120 minutes after Maghrib in Ramadan, as the method defines.
- Qibla is the great-circle bearing to the Kaaba (21.4225, 39.8262), shown against the compass's true
  heading when the device has one, and as a bearing from true north when it does not.
- The Hijri date uses the platform's `islamic-umalqura` calendar, validated against the tabular calendar,
  and falls back to the tabular calendar. A reader can shift it by up to three days for the local moon
  sighting; Ramadan dates are labelled as expected, not announced.

## Learning resources

The list in `packages/lifestyle/src/resources.ts` holds only primary sources and reference tools (Quran.com,
Tanzil, QuranEnc, the Quranic Arabic Corpus, Sunnah.com, Dorar, the International Astronomical Center).
Each link was opened on 2026-12-09; NOOR is not affiliated with them.

## 99 Names of Allah

- The bundled catalog `noor:allah-names` (version 1, Arabic and English) follows the widely used
  enumeration cross-checked against [Islamic Relief UK](https://www.islamic-relief.org.uk/resources/knowledge-base/99-names-of-allah/)
  on 2026-12-09. It begins with Ar-Raḥmān, includes Al-Aḥad, and ends with Aṣ-Ṣabūr.
- The Arabic entries are individual name labels. NOOR's transliterations, English glosses, and
  Arabic and English explanations are original editorial text under the app's terms. They are
  **pending review by a qualified scholar**. The feature credits and links to its reference list.
- Qur’an 7:180 is a reader reference and uses the canonical text already bundled with NOOR.
  [Sahih al-Bukhari 2736](https://sunnah.com/bukhari:2736) is linked for the hadith about 99 names.
  The hadith gives the number, and the displayed order follows the traditional reference list.

## Automated checks today

- Bundled text and metadata match their SHA-256 checksums, in tests and when the app loads them.
- The text parses to 114 surahs and 6236 ayahs without changing a character.
- Provider responses are rejected when a verse key does not exist or an ayah count differs.
- Text passes through the adapter unchanged.
- A translation is shown only if its file matches the catalog checksum and has every ayah.
- Ayah timings are used only when there is exactly one valid range for every ayah.
- Audio addresses from the provider must use HTTPS.

## Not yet in place

General content review, AI evaluation, and production rendering review. Immersive themes and
reviewed topic mappings have a separate editorial workflow documented in [NOOR Immersive](IMMERSIVE.md).
