# Decision Together

- Decisions (`shared_decisions`): title, description, category, status open/revealed/decided/archived, voting mode (`open` or `private_until_both`), final option/notes, timestamps, version.
- Options (`decision_options`): title, description, link, photo media reference, estimated cost minor units/currency, advantages, disadvantages, position.
- Criteria (`decision_criteria`): name, weight 1–10, order; responses can score each criterion 0–10 per user (`decision_responses` unique per decision+user).
- Private voting: until both active couple members respond, only the caller's own response is returned server-side (partner responses absent, `partnerResponded` flag only). Mutual reveal occurs automatically when both respond; status becomes `revealed`. Open-mode responses are visible as discussion happens.
- Weighted comparison matrix computes average criterion score across revealed responses × criterion weight per option; displayed only after reveal. The app never selects a winner automatically; a spouse records the final decision explicitly.
- Discussion comments (`decision_comments`) are couple-visible.
- Tone: disagreement is not framed as relationship failure; inbox/notification copy is neutral (`life_decision`).
- Limits: no ranked-choice/approval voting; options/criteria edit/delete endpoints not exposed beyond add; mobile creator adds options/criteria at creation time; private responses are hidden in API output, not encrypted at rest.
