# Weekly & Monthly Life Review

## Flow
1. Events (shared only)
2. Household responsibilities
3. Meals
4. Shopping needs
5. Upcoming shared expenses (explicitly shared budgets/bills only)
6. Shared goals
7. Date plans / time together
8. Next week's priorities

Every section is optional; sessions can be completed at any time. Together Time can be linked via optional `togetherSessionId`; mobile links to `/connect/together`.

## Summaries and privacy
`reviewSummary` uses authorized shared data only: shared calendar events in the period (private personal events excluded even if owned by the caller), active responsibilities, shared meal entries, default shared shopping list remaining items, shared budgets/upcoming shared bills, shared goals, date plans and for monthly reviews selected shared memories. Summary includes an explicit privacy statement; no private financial information or personal calendar events are included.

## Items and keepsakes
Notes/decisions are stored in `life_review_items` with `section_key`, optional body, `included_shared` and done flags. Excluded items are omitted from the completed shared summary. Completing stores the refreshed summary plus shared items. No productivity or relationship quality scores are generated. Saving selected summaries to Our Memories is prepared conceptually but no one-click keepsake creation endpoint/UI is implemented; monthly summaries include shared memory highlights instead.
