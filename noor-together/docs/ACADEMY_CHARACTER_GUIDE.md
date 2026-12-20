# Academy Character Guide (Phase 10.2)

One canonical fictional universe lives in `packages/academy/src/immersive.ts` (`COUPLES`,
`CHARACTERS`) and seeds `academy_characters`. The stale earlier `ACADEMY_CHARACTERS` list in
`engines.ts` was removed in 10.2. Full character bible table, palettes, cultural notes,
environments and narrative roles: `ACADEMY_CHARACTER_QUALITY_REPORT.md`.

- 6 fictional couples / 12 fictional adults: Adam & Maryam (newlyweds), Yusuf & Amina (working
  professionals/career), Ibrahim & Safiya (parents/mental load), Omar & Hana (long-distance),
  Zayd & Layla (finance/young professionals), Hassan & Khadija (older couple/lifelong).
- Every character has fixed skin/hair/clothing/accent (and hijab where applicable) palette,
  bio, cultural notes and pose notes; seeded and referenced by story graphs with validator
  enforcement that keys exist and are in the story cast.
- Presentation rules: modest, respectful, ordinary everyday scenes; never depict Allah or any
  Prophet; no fabricated sacred Arabic text/calligraphy; characters are labelled fictional and
  never impersonate a real spouse, scholar, therapist or authority.
- 12 character sheet artwork rows seeded (`academy/character/<key>`) with provenance/license.
- Visual figures are procedural SVG (`animated.tsx`), expressions `neutral, happy, thoughtful,
  concerned, surprised, tired, reflective`; hand-drawn sheets remain future production work.
