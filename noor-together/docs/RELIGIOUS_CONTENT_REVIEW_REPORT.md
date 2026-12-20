# Religious Content Review Report (Phase 8.2)

**No qualified scholarly review was performed in Phase 8.2, and none is claimed.** This
report records the current gating state honestly, per §19.

## Content classes and gates (as implemented)

| Class | Gate today | Review claim in product |
| --- | --- | --- |
| Quran text (Tanzil, sha256-verified) | Source-integrity (hashes, counts) | Verified source text — accurate claim |
| Translations (Saheeh/Rwwad via QuranEnc) | Seeded complete; commercial-use confirmation still outstanding (pre-existing) | Attributed editions |
| Transmitted duas/adhkar (113 catalog) | `source_verification` approval; `scholarly_review='pending'` in seed | UI: “Cited · review pending” / “Source citation verified; scholarly review pending” |
| Ramadan Journey days (30) | `editorial_approved` (separate table trigger allows editorial) | Editorial reflections labelled editorial; Quran passages verified; duas sourced-pending |
| Discovery cards (74 seeded) | `editorial_approved`, incl. hajj_umrah / marriage_family categories | Editorial category |
| Islamic marriage lessons (26+6) | Editorial publication via admin (now: scholarly-classified needs explicit qualified review — fixed 8.2) | Learning content; sensitive items need qualified review before any “scholarly” claim |
| Sunnah activities | Blocked: seeded draft/pending; publish requires verified citation + explicit qualified review | Not published |
| Eid / Ramadan `islamic_content` types | SQL trigger requires scholarly approval for these types | Gated (where seeded content exists) |
| Hajj/Umrah, Zakat, charity guidance | No fiqh content seeded published; planners are user-data only with “ask a scholar” framing | Educational/planning only |

## Inconsistency found (P1-08)

`packages/deen/src/review.ts` policy states ramadan/eid content requires scholarly review,
but the Journey/Discovery tables were built with editorial-approval triggers and seeded
`editorial_approved`. The seeded editorial material (reflections, discovery cards) does not
present itself as scholarly rulings, and embedded duas carry their own pending label — so
users are not misled about provenance. Still, policy and implementation disagree and must be
reconciled by a human decision: either (a) amend the policy to define an “editorial”
publication class for non-ruling content (reflections/discovery) while keeping scholarly
gates for fiqh-bearing classes, or (b) unpublish Journey/Discovery until scholarly review.
8.2 does not unilaterally weaken or strengthen a religious-content policy.

## Distinctions enforced in code/UI

Quran vs hadith references vs editorial vs personal reflections are separate fields/types;
personal duas are never presented as Quran/Hadith (explicit notice on journal screen);
no worship scores, streaks-for-worship, or guaranteed-outcome claims exist in Deen surfaces
audited. Dua Letters/Garden carry no growth/acceptance semantics.

## Required before any “reviewed/verified” claim

1. Named qualified reviewer(s) recorded via admin review workflow (`content_reviews` table
   exists; admin `POST /admin/content/:id/review` withdraws anything not approved).
2. Policy decision on Journey/Discovery class (above).
3. QuranEnc commercial-use confirmation for translations.
4. Tafsir references: Deen has no tafsir endpoint (free-text label only) — do not seed
   tafsir text without licensing + review.

## Phase 9 gate impact

Unresolved by design until (1)–(2) happen. Content remains honestly labelled in the interim.
