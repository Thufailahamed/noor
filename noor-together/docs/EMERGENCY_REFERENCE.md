# Emergency Reference

Emergency & Household Reference stores optional contacts, service providers, insurance references and instructions, private by default.

## Data
- `emergency_contacts`: name, relationship, contact note, priority, notes, visibility (private/shared), owner, version.
- `emergency_records`: kind (service_provider, household_contact, insurance_reference, instruction, document_location, other), title, provider/reference/contact/address notes, document location, instructions, visibility, offline flag, sort order, owner, version.

## Rules
- Read: own records plus explicitly shared spouse records.
- Edit/delete: owner only; shared read access is revoked on delete.
- API warns that NOOR Together is not an emergency response service and never contacts anyone automatically; users should contact local emergency services directly and avoid unnecessary medical information.
- Authorized entries can be cached by the mobile app for offline viewing through normal app cache; no background sync or external sharing.

## API and mobile
`/life/emergency` and nested contacts/records routes; `future/emergency` provides creation, visibility toggles, list and delete.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
