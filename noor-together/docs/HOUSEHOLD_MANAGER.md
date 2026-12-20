# Household Manager

## Responsibilities
- Categories: cleaning, laundry, cooking, groceries, household maintenance, bills, pet care, gardening, family responsibilities, vehicle maintenance, administrative tasks plus couple-created custom categories.
- Cadence: daily, weekly, biweekly, monthly, quarterly, semi-annual, annual or custom days.
- Optional rotation (`alternate`/`custom` with ordered rotation users), next assignee calculated after each completion.
- Vacation pause (`status='paused'`, `paused_until`), rescheduling (`next_due_date`), optional reminder (`reminder_enabled`, `reminder_time`, creates a unified reminder row).
- Completion history is kept in `household_responsibility_completions` and never scored. There are no performance scores, spouse rankings or penalties for missed work.
- Completing a task updates next due date using calendar-safe period addition from the due date/today.

## Routines
Four optional seeded templates (morning, evening, weekend, monthly) plus custom routines. Steps are editable; completion is per-user per local date and optional. Users are never required to follow a routine.

## Artwork
Original procedural `OurLifeArt` household illustrations plus 30 artwork metadata entries with provenance/licence in `life_artwork_assets` and admin catalog.
