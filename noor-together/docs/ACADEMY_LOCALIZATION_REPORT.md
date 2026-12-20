# Academy Localization Report (Phase 10.2)

## Infrastructure & current state

- Single English source dictionary `packages/localization/src/en.ts`; supported locale list:
  en, ar, ur, tr, id, ms, bn, fr, ta, si. Only `en` is a reviewed locale; other dictionaries
  are `{}` and fall back to English (`reviewedLocales = ['en']`). RTL detection exists for
  `ar`/`ur` (`isRtl`).
- New screens in 10.2 (`learn.onboarding`, `learn.workshops`, `learn.workshop`) have title/
  intro/empty copy in `en.ts`; navigation/copy test verifies every registered screen has copy.
- Academy UI strings remain mostly hard-coded English inside feature components (existing
  pattern across app); they are not yet extracted to localization keys for full translation.
- Typography tokens include `Noto Naskh Arabic` for verified Arabic content; no Arabic religious
  text was machine-translated or generated.

## What was tested

- Navigation/copy integrity tests cover manifest screens and literal routes.
- Typechecks pass across localization/types/validation/mobile; mobile export bundles include
  English strings.
- No text-expansion, RTL layout, long-title/long-translation, Arabic quotation or localized
  date/number/currency visual tests were run on device — **Blocked**.

## Rules retained

- Do not publish machine-translated religious or sensitive educational content. Any translation
  of Qur’an/hadith references must use verified editions and reviewed wording; UI translations
  for sensitive education also need human review before being marked reviewed.
- Arabic typography/RTL must be device-tested before claiming RTL mastery.

## Remaining work

Extract hard-coded Academy strings into localization keys; commission human translations for UI
and reviewed content; add locale-aware number/date formatting where applicable; device-test RTL,
expanded strings and Arabic typography in all states.
