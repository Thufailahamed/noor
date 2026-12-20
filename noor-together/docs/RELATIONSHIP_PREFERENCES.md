# Relationship Preferences

## Categories (8)

Encouraging words, Quality time, Thoughtful gifts, Practical support, Physical affection, Shared activities, Emotional reassurance, Respectful personal space.

The system is a voluntary preference discovery experience, not a diagnosis or compatibility test. It never assigns compatibility scores, never says different preferences make a marriage incompatible, never treats categories as scientifically validated types, and explicitly tells users there is no right answer. Users can always describe preferences in their own words.

## Data model

- `preference_categories` (8 seeded)
- `relationship_preference_definitions` (32 seeded: 4 per category)
- `preference_questions` (16 seeded: 2 per category with option arrays)
- `preference_discovery_responses` — unique per user/question, stores selected option or free-form own words
- `user_relationship_preferences` — personal preference entries with category, optional definition key, title (own words), description, importance 1–5, `shared` flag default false
- `user_relationship_preference_history` — append-only snapshots for created/updated/deleted actions. Per-user only; never shown to the spouse.

## API behaviour

- `GET /relationship-preferences` returns catalog + discovery questions + own responses + own preferences + **only the partner's shared preferences**. Private preferences never leave the owner's account.
- `GET /relationship-preferences/shared` returns partner's shared preferences only.
- `POST /relationship-preferences/responses` upserts a discovery response (question key must be active).
- `POST /relationship-preferences` creates a preference; choosing a definition pre-fills title/description, or the user writes their own words. `shared` defaults to false. Sharing records a timeline hint ("Shared a relationship preference", no content).
- `PATCH /relationship-preferences/:id` and `DELETE /relationship-preferences/:id` require ownership; another user's id returns 404. Changes append history; hiding sharing deletes the shared timeline hint.
- `GET /relationship-preferences/suggestions` derives gentle activity ideas from the user's own + spouse's shared categories. It uses rules, not AI, and does not score compatibility.
- `GET /relationship-preferences/history` returns only the caller's history.

## UI

- **Relationship preferences:** intro and no-score note, links to discovery and shared profile, list of own preferences with edit/delete, add form with category chips, definition chips, own-words title/description, importance, share toggle, activity suggestions.
- **Preference discovery:** category tabs, option chips, own-words field per question, saved selection shown.
- **Shared preference profile:** spouse's shared preferences and suggested activities; empty state until they choose to share.

All view/edit controls require the couple space; export includes the caller's own preferences/responses only (not the spouse's); history is personal; third-couple isolation is covered by tests.

## Adding categories, definitions or questions

Use admin catalog endpoints (catalog.manage):
- `PUT /api/v1/admin/preference-categories/:key` {title, description, position}
- `PUT /api/v1/admin/relationship-preference-definitions/:key` {categoryKey, title, description, prompt, position, active}
- `PUT /api/v1/admin/preference-questions/:key` {categoryKey, text, options[], position, active}

The mobile screens render all categories, definitions and questions dynamically; add a suggestedActivities entry in `services/api/src/routes/preferences.ts` and choose a category cover mapping in `CategoryCover` if desired. No schema or route change is needed.
