# Architecture

Expo / expo-router app in the repository's pnpm workspace. Shared packages: `@noor/quran-content`,
`@noor/lifestyle`, `@noor/design-system`, `@noor/validation`.

| Folder | Holds |
| --- | --- |
| `app/` | Routes. New: the five tabs, `habits/`, `explore`, `journey/quran`, onboarding |
| `src/companion/` | Character, scene, dialogue, choices, companion store |
| `src/habits/` | Habit library and scheduling (pure) |
| `src/salah/` | Prayer record (pure) |
| `src/daily/` | Daily journey rules (pure) |
| `src/` (rest) | Inherited from NOOR |
| `configuration/` | This app's API deployment |

State: the inherited `useStore` (reading, prayer settings) and `useCompanion` (character, habits, Salah).
Both persist in SQLite on the device. The daily journey is computed from them on each render; it is not stored.

The root `pnpm-workspace.yaml` lists this folder. Nothing in NOOR's own folders was changed.
A fix made in `apps/quran/mobile` does not reach this copy by itself.
