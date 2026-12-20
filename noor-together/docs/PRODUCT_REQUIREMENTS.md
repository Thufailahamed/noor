# Product requirements

Status per feature lives in [FEATURE_REGISTRY.md](FEATURE_REGISTRY.md); what is built now in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Audience

Married Muslim couples. English first; Arabic, Urdu, Turkish, Indonesian, Malay, French, Tamil and Sinhala prepared.

## Navigation

Five tabs: Home, Connect, Play, Journey, Profile.

## Modules

| Module | Scope |
|---|---|
| A. Our Home | Shared virtual home, rooms, inventory, store, pets |
| B. Daily Connection | Daily question with mutual reveal, moods, love notes, gestures |
| C. Couples Games | 15 games, lobby, turns, results |
| D. Our Deen | Shared Quran goals, duas, Ramadan, Eid, sadaqah and pilgrimage planning |
| E. Memories | Timeline, albums, anniversaries, recaps |
| F. Our Future | Goals, savings tracking (no bank connections), tasks, calendar |
| G. Widgets | Gallery and configuration |
| H. Education | Courses and lessons |
| I. AI Companion | Optional, consent-gated; never sent private content automatically |
| J. Rewards | Server-side ledger |
| K. Notifications | Centre, preferences, quiet hours, push |
| L. Subscription and store | Plus covers both spouses |

## Phase 1 requirements

- Working: registration, sign-in, profile, preferences, consent, pairing, unlinking, export, deletion, couple isolation, realtime channel, admin sign-in with roles.
- Designed but not functional: a screen for every module, clearly labelled as a preview.
- Pricing: $5.99 per month or $39.99 per year, one subscription for the couple.
- Every screen has loading, error, empty and offline handling appropriate to what it does.
