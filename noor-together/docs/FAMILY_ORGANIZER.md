# Family Organizer

- Manual family contacts (`family_contacts`): name, relationship, contact note, birth/anniversary dates, notes, visibility private/shared. Device contact lists are never requested or uploaded; no public family profiles.
- Occasions (`family_occasions`): connect to a contact, type, date, yearly flag, notes, optional reminder (creates a yearly unified reminder), private/shared visibility. Dashboard computes next yearly occurrence.
- Visits (`family_visits`) and gift ideas (`family_gift_ideas`) with status idea/bought/wrapped/given, optional cost minor units/currency, visibility.
- Family life planning templates (`family_planning_templates`): 8 seeded templates (new home, relocation, family travel, education, family preparation, budget change, caregiving, custom transition). Plans default private; checklist items can be toggled/completed; visibility explicitly shareable. No assumption of children, no fertility/pregnancy tracking, no medical recommendations.
- API `/life/family` returns only shared records or the caller's private records. Realtime `family.updated` IDs only.
- Limits: no visit-to-calendar deep link in UI yet (calendar_event_id column reserved), contact deletion endpoint not exposed (visits/gifts update only partial), export includes authorized records in `/life/export`.
