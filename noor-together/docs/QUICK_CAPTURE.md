# Intelligent Quick Capture

Quick Capture turns one short natural-language input into tasks, calendar events, shopping items, expenses, reminders or notes using deterministic local parsing rules — never an LLM or external service.

## API
- `GET /life/quick-capture/examples`: documented example commands and privacy note.
- `POST /life/quick-capture/parse`: returns parsed kind, structured fields, confidence, interpretation text and whether confirmation is required.
- `POST /life/quick-capture/execute`: executes the parsed command. Ambiguous or low-confidence commands require explicit `confirmed: true`; otherwise the route returns `409 confirmation_required`.
- `GET /life/quick-capture/notes` and `/history`: private notes and recent captures for the user; shared notes only when explicitly marked shared.

## Domain parser
`packages/life/src/parser.ts` handles date/time phrases relative to the provided local time zone, amount/currency patterns, quantity/unit patterns and keyword intent. It never guesses private context.

## Mobile
`future/quick-capture` shows interpretation before saving, a confirmation toggle for ambiguous commands, supported examples and private notes. Keyboard dictation can be used externally, then reviewed. Nothing is sent to an AI provider.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
