# NOOR Wave: religious review

**Status: no Wave wording has been reviewed by a qualified person yet.** Everything below must be reviewed before a
public release. The wider process is in [../CONTENT_GOVERNANCE.md](../CONTENT_GOVERNANCE.md).

## Workflow

1. The writer adds or changes wording in `src/i18n-wave.ts`, in English and Arabic, with a source when it claims anything
   about the religion.
2. A qualified reviewer, who is not the writer, reads both languages on the screen where they appear.
3. The reviewer's name, the date, the version and any condition are recorded in the table below. Approval covers only the
   wording read.
4. Any later change to that wording returns it to "awaiting review". Dua templates carry the state in code
   (`review` in `src/wave/duas.ts`).
5. Wording that is rejected is removed, not softened and kept.

## Rules the code already follows

- Times come from the person's own prayer settings. Every wave says that its time is when it opens in the app, not a
  ruling on when worship is valid.
- No reward, virtue or amount of worship is promised or prescribed. Timer lengths are described as timer lengths.
- The app never says that someone prayed, read or completed an act. It knows only how long a session was open.
- Quran text opens in the existing reader, from the existing verified text. Wave contains no Quran text.
- Dates of seasons are calculated and can differ from a local announcement; the screens say so.

## Awaiting review

| Item | Where | Question for the reviewer | Reviewer and date |
| --- | --- | --- | --- |
| Names and descriptions of 25 waves | `waveXxx`, `waveXxxSummary`, `waveXxxAbout` | Is each accurate and free of unsupported claims? | |
| Friday Al-Kahf wording and window (Maghrib Thursday to Maghrib Friday) | `waveKahf*`, `schedule.ts` | Are the wording and the window acceptable? | |
| Last third of the night, from Maghrib to Fajr | `schedule.ts` | Is this way of dividing the night acceptable? | |
| Morning and evening adhkar windows (Fajr to sunrise, Asr to Maghrib) | `schedule.ts` | Should they be wider? | |
| Ramadan, last ten nights, Eid, Dhul Hijjah and Arafah pages | `seasons.ts`, `waveSeason*` | Are the dates and descriptions right? | |
| Five good wishes | `waveDua*` | Are they sound as general wishes? Should sourced supplications replace them? | |
| "May Allah accept it" after a session | `waveDone` | Is it fitting when the app cannot know what was done? | |
| The word "wave" and the idea of worshipping quietly "together" | Throughout | Could it be misunderstood? | |
| Arabic wording of the whole module | `waveAr` | Is it natural and correct? It has not been read by a native reviewer. | |
