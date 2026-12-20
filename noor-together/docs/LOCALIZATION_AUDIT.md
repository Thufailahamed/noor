# Localization Audit (Phase 8.2)

Architecture: `@noor-together/localization` (keys in `en.ts`, `t()` helper, locale
fallback), per-user `language` + `timeZone` preferences, `Intl`-based date/currency
formatting in money engine, Arabic fonts bundled (display/UI/Quran).

## Verified

- Core flows (tabs/connect/settings/onboarding) use translation keys; `settings.themeNote`
  already states either theme can be chosen by either spouse (8.2 copy fix: “Use the
  default theme (Azure Blue)” replaced role-based wording).
- Money formatting uses `Intl.NumberFormat` currency patterns with exact digit strings
  (`formatMinor`) — locale grouping/sign placement handled by ICU, amounts never float-rounded.
- Dates/times use IANA zones (prayer, calendar, planners); Hijri converter + user offset.
- RTL primitives: flex rows in shared components; Arabic text uses `writingDirection`
  handling in reader components (Quran RTL by nature).

## Gaps (§58)

- **Many Phase 6–8 screens hardcode English strings** (Deen/Memories/Life feature screens
  use literal labels, e.g. “Export JSON”, “Shopping Mode”, editor tool labels). Keys exist
  for core chrome; feature screens fall back to English regardless of locale. Preparing
  ar/ur/tr/id/ms/bn/fr/ta/si translations is future work — no unreviewed machine
  translations of religious content are shipped (correctly), but UI strings are also
  mostly untranslated today.
- Pluralization: `t()` has no plural API; counts use manual `=== 1 ? '' : 's'` in English
  (correct for en, wrong pattern for ar/tr/etc.) — needs ICU plural support before launch
  in those locales.
- Number/date formatting is locale-aware where `Intl` is used, but several screens format
  dates with `toLocaleDateString()` (device locale, fine) and amounts with `(minor/100)`
  (en-US shape) — inconsistent (§40 P3 list).
- Arabic interface: strings + RTL switch exist from the Quran-app lineage; **not verified
  on device** for NOOR Together (pre-existing limitation, still open). Arabic-Indic digits,
  currency symbols (﷼/د.إ in currency specs), and mixed-direction inputs unverified.
- Islamic calendar preference is the Hijri converter + ±3 offset (user-controlled) — no
  Umm al-Qura vs regional calendar selector.

## Conclusion

Foundation: **partial**. English is the only fully supported locale today. Do not publish
unreviewed translations; key extraction for feature screens + plural support + Arabic
device QA are prerequisites (§58 targets ar/ur/tr/id/ms/bn/fr/ta/si).
