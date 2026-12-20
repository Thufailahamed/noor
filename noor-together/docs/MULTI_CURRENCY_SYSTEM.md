# Multi-Currency System

- Initial supported currencies: USD, AED, SAR, GBP, EUR, LKR, INR, PKR, MYR, IDR, CAD, AUD, SGD. Currency specs also include precision examples KWD (3 decimals) and JPY (0 decimals) for correctness tests.
- Formatting uses locale-aware Intl currency patterns with exact integer digit assembly (no float arithmetic for formatting amounts).
- Each user has personal display and reporting currency preferences (`life_financial_preferences`); household reporting currency is chosen in reports/overview requests. Individual transactions keep their own currency.
- Exchange rate snapshots are explicit records (`POST /life/exchange-rates`) with rational numerator/denominator, source (`user_entered`, `licensed_provider` or `manual_reference`), provider label, effective_at, captured_at and note. `POST /life/exchange-rates/convert` converts only with a supplied stored snapshot.
- Transactions may reference an `exchange_rate_snapshot_id`. Reports convert matching-currency rows only via that snapshot; rows missing a snapshot are counted as `missingRates` and excluded from converted sums rather than using today's rate.
- No live exchange-rate provider is bundled (no paid external dependency); a licensed provider can populate the same snapshot schema later. Mobile reports UI exposes the reporting currency picker and CSV export.
