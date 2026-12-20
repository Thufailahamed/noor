# Charity, Sadaqah and Zakat planning

## Sadaqah Together

Tables: `charity_intentions` (couple-scoped, creator-owned edit, category, currency, optional target, visibility `shared`/`private`, active flag, note) and `charity_contributions` (couple-scoped, owner user, optional intention, amount minor, currency, note, date, visibility `private` default).

- `GET /deen/charity` returns intentions visible to the caller (own private + shared from either spouse) and contributions where the row belongs to the caller or is explicitly shared. Private contributions and notes of the spouse are never returned.
- Only shared contributions count toward `totalSharedMinor`; `myContributionMinor` is the caller's private aggregate.
- `POST /deen/charity/intentions`, `PATCH` (creator only; switching an intention private also makes other spouse's contributions to it private), `POST /deen/charity/contributions`, `PATCH`/`DELETE` owner-only, `GET /deen/charity/export?format=json|text` exports only the caller's own data.
- Sharing enables the `charity` scope; revoking `PUT /deen/sharing` makes both charity and savings contributions private and disables shared Zakat drafts.
- Realtime events (`deen.charity.goal.updated`) carry ids and shared boolean only — never amounts or notes.
- No donations are processed, no comparison between spouses, no coins/XP, no claim that any contribution was accepted.

## Zakat planning foundation

- `zakat_plans` stores year label, currency, user-entered asset rows, liability rows, assumptions (nisab basis gold/silver/custom, user-entered gold/silver prices, rate percent, notes), estimate and `shared` flag (off by default).
- The estimate is deterministic arithmetic on the user's own figures: net assets; threshold using 85 g gold or 595 g silver only when the user enters their own price; estimate = net × rate if above threshold. No live metal prices are fetched.
- The API returns a prominent notice that this is an educational estimate, not a ruling, that rules depend on asset type, circumstances and scholarly interpretation, and that it requires scholarly and technical review before authoritative use. No personalized fatwa is generated.
- `GET /deen/zakat?includeShared=1` returns partner drafts only when explicitly shared; default is own only. `POST/PATCH/DELETE /deen/zakat/plans` are owner-only.

## Phase 8 integration points

Currency minor units, visibility controls and couple scoping are already modelled so a future shared life/finance module can read selected planning totals through a new authorized API without changing these privacy defaults. No bank or donation provider is connected.
