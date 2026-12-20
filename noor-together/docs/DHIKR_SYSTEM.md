# Dhikr & Tasbih system

- **Catalogue:** `GET /deen/dhikr/catalog` lists published `dhikr` content from the source-verified seed with Arabic, transliteration, meaning, cited source, categories and count. `GET /deen/dhikr/daily?category=morning|evening` returns a deterministic three-item daily selection (same day → same items).
- **Sourced vs personal counts:** `DhikrCatalogItemDto` carries `countIsSourced` and `prescribedCount`. The mobile counter shows a sourced count together with its citation, or labels user-set targets as “Personal target selected — this is your own count, not a sourced prescription.”
- **Counter:** large accessible circular press target (244×244), bead progress ring, live count/target, optional haptics (`expo-haptics` selection/success), reset confirmation dialog, custom targets 1–100,000, six styles (wood, emerald, pearl, midnight, blossom, minimal). Counting runs locally without network; saving calls the API.
- **Sessions:** `dhikr_sessions` stores label, dhikr id, target, count, origin, style, completed timestamp. Owner-only list/update/delete; `GET /deen/dhikr/stats` returns private aggregate counts. No couple visibility, no multiplayer, no sharing.
- **No economy:** no coins, XP, streaks, leaderboards or reward ledger calls. Unit and API tests assert the rewards balance is unchanged after saving Dhikr sessions.
- **Reminders:** optional personal reminders via `deen_reminders` categories `morning_adhkar` / `evening_adhkar` (mapped to neutral notification category `dhikr`).
- **Seed status:** all seeded adhkar retain `source_verification` approval and `scholarly_review='pending'`; UI displays review-pending copy.
- **Limitations:** the optional sound toggle is persisted in preferences, but no separately licensed tick sound asset is bundled yet; haptics are the active feedback. Human scholarly review of the seeded adhkar remains pending. Production target of a broader reviewed adhkar library is not reached.

## Phase 6.1 update

Tasbih styles expanded to natural wooden beads, pearl, emerald stone, midnight blue, rose-quartz-inspired, blossom, amber and minimal digital (stored via additive `tasbih_style_v2` preserving the Phase 6 CHECK constraint). Dhikr screen adds morning/evening adhkar switching, adjustable Arabic text size, respectful reduced-motion/feedback notes and explicit offline/private/no-ranking notice. Counts/citations remain sourced vs personal; scholarly review of adhkar remains pending.
