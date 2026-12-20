# Screen design registry

Status: **Redesigned** (new layout and components), **Restyled** (inherits the new system through shared components, layout kept), **Unchanged**. "Verified" means seen on the iOS simulator in this phase.

## Launch, onboarding, auth

| Screen | File | Status | Notes |
| --- | --- | --- | --- |
| Launch | `app/index.tsx` | Redesigned | Logo only, routes as soon as the session is known (the 900 ms delay was removed); error state with retry and sign out. Verified |
| Welcome | `app/welcome.tsx` | Redesigned | Illustration, logo, two actions |
| Intro (5 pages) | `app/intro.tsx` | Redesigned | A private world for two · Build your little home · Discover each other · Play, laugh, remember · Grow in love and faith; animated dots, skip |
| Register, login, forgot | `app/register.tsx`, `login.tsx`, `forgot.tsx` | Redesigned | `AuthScaffold`, Apple button on iOS, Google outline button, two-step reset with code cells |
| Verify email | `app/onboarding/verify.tsx` | Redesigned | Code cells, auto-submit, verify later |
| Profile | `app/onboarding/profile.tsx` | Restyled | Progress header |
| Make it yours (new) | `app/onboarding/identity.tsx` | New | Role radio (husband, wife, prefer not to say) and live Ocean/Rose previews; saves only what is chosen |
| Relationship | `app/onboarding/relationship.tsx` | Redesigned | Create card with wedding date, join row, do later |
| Invite | `app/onboarding/invite.tsx` | Redesigned | Pairing stage (both avatars, pulsing empty seat), large code, share, QR toggle, request accept/decline, celebration. Server checks unchanged |
| Join | `app/onboarding/join.tsx` | Redesigned | 10-character code cells in two groups, waiting state, expired state |
| Notifications | `app/onboarding/notifications.tsx` | Restyled | `PermissionPrompt` |
| Style | `app/onboarding/style.tsx` | Redesigned | Wall swatches; note that it is a preview |
| Complete | `app/onboarding/complete.tsx` | Redesigned | Home scene, couple avatars, success haptic |

## Tabs

| Screen | File | Status | Notes |
| --- | --- | --- | --- |
| Tab bar | `app/(tabs)/_layout.tsx`, `BottomNav` | Redesigned | Custom icons, filled when selected, animated pill, haptic; hidden on immersive screens. Verified |
| Home | `app/(tabs)/home.tsx`, `SharedHome` | Redesigned | Greeting, compact couple avatars, presence, together days, anniversary (within 30 days), near-full-width room, tool row (Decorate, Style, Rooms, Shop, Objects), today's question with each spouse's answered state. Verified |
| Connect | `app/(tabs)/connect.tsx` | Redesigned | Question hero, quick mood strip, partner's latest mood, Send love tiles marked Soon, more list. Verified |
| Play | `app/(tabs)/play.tsx` | Redesigned | Development note, today's pick, search, category chips, cover-art grid, every card marked In development. Verified |
| Journey | `app/(tabs)/journey.tsx` | Redesigned | Anniversary, editorial cards with illustrations for memories, Deen, future, learning. Verified |
| Profile | `app/(tabs)/profile.tsx` | Redesigned | Couple header, inline Ocean/Rose switch, grouped rows; sign out, unlink and delete account visible without digging. Verified in Ocean light, Rose light, Ocean dark |

## Modules (`app/[module]/[screen].tsx`)

| Module | Status | Notes |
| --- | --- | --- |
| Home decoration (`customize`, `inventory`, `catalog`, `store`) | Redesigned, immersive | Full screen, no tab bar: top bar with undo/redo, stage, selection tools, furniture/style switch, catalogue grid with free counts, detail sheet, sticky save. Layout, revision and conflict logic unchanged |
| Rooms | Redesigned | Living room open, other rooms locked and labelled |
| Connect: question | Redesigned | Focused question, answer field with character count, waiting state, side-by-side reveal with names. The partner's text is never shown before the server reveals it. Verified |
| Connect: check-in | Redesigned | Nine moods, note, who will see it, link to sharing settings, gentle care ideas when the partner's last mood is low (no scores, no diagnosis), history with names |
| Connect: history, categories, others | Restyled | Timeline history; planned screens show empty states and disabled drafts |
| Play: game, lobby, steps | Redesigned | Large cover, mode, minutes, category, development note, disabled start |
| Our Deen, memories, future | Restyled | Geometric header for Deen, grouped links, Quran mode uses icons not emoji |
| Settings | Redesigned | Appearance: theme previews, mode, role, season. Account: grouped sessions and data, delete visible. Relationship: couple avatars, unlink. Privacy and accessibility toggles with hints |
| Store / Plus | Redesigned | Real server prices with billing period, nothing preselected, no timers or invented discounts, purchase disabled with an honest note, restore, manage, terms |
| Widgets, learning, AI, rewards, notifications | Restyled | Shared components only |
| Design system | Redesigned | `/dev/showcase`, development builds only, with palette and mode switch |

## Not redesigned in this phase

Admin web app (`apps/admin`), push notification content, native widgets, App Store screenshots.
