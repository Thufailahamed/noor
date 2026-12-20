# Moving Home Planner

The Moving Home Assistant is an original project and planning template with a 12-stage plan: Initial planning, Budget preparation, Property search notes, Property comparison, Document preparation, Packing, Transportation arrangements, Utility setup, Address update checklist, Moving day, Unpacking and Household setup.

## Contents
The template includes staged tasks with relative due offsets and dependencies, milestones (plan/budget, property chosen, utilities/transport, moved in, household set up), checklists (room-based packing, moving-day essentials, address update list), budget estimate fields and notes. All dates are offsets from the chosen start date; users can edit tasks, dates and modules freely.

## Usage
Mobile `future/moving-home` and the project template library allow applying from template with start/target dates. Applying creates a normal shared/private Life Project; previewing creates nothing. Applying never overwrites existing records and undo/archive preserves history.

## Limits
No property listings, moving company booking, address-change submission or payment. Checklists are suggestions, not legal/insurance advice.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
