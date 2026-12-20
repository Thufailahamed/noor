# Component library

All components are in `packages/ui/src` and exported from `@noor-together/ui`. Each reads colours from `useTheme()`, so it works in Ocean and Rose, light and dark. Live catalogue: `/dev/showcase` (development builds only).

## Foundations — `primitives.tsx`, `icons.tsx`

| Component | Notes |
| --- | --- |
| `Text` | Variants from the type scale; `muted`, `subtle`, `weight`, `center`; headers get the header role; Arabic face in RTL |
| `PressableScale` | Spring press feedback (0.97), skipped with reduce motion; `contentStyle` styles the pressable itself |
| `Surface` | Card with `tone`, `outlined`, `raised`; pressable when given `onPress` + `label` |
| `Button` | `primary`, `secondary`, `outline`, `tertiary`, `danger`; sizes `lg` 56, `md` 48, `sm` 36; `icon`, `trailingIcon`, `loading`, `disabled`, `accessibilityHint` |
| `IconButton` | `plain`, `tonal`, `filled`, `primary`; `selected`, `disabled`; label required |
| `Fab` | Floating action, label required |
| `Row`, `Stack`, `Divider`, `Section`, `Appear` | Layout; `Appear` staggers entrance (capped at 6 items) |
| `ListRow`, `ListGroup` | Grouped settings rows with icon tile, value, destructive tone, inset dividers |
| `Pill`/`Tag`, `ComingSoon`, `Checkbox` | Status pills and a 44 pt checkbox |
| `Icon`, `BrandIcon`, `LogoMark` | Ionicons wrapper hidden from screen readers; custom tab icons; logo |

## Inputs — `inputs.tsx`, `calendar.tsx`

`TextField` (label, hint, error with icon, focus ring), `PasswordField`, `SearchField` (clear button), `CodeInput` (cells, groups, `compact` for 10-character pairing codes, numeric or alphanumeric), `Select` (opens a sheet), `DateField`, `TimeField`, `Toggle` (label + hint, haptic), `Segmented` (animated thumb, RTL aware, icons, raised thumb in dark), `Chip` (filter with count), `Calendar` (48 pt cells, today ring, marked dots).

## Overlays — `overlays.tsx`

`Sheet` (scrim fade + spring slide, handle, title/subtitle, close, sticky footer), `Dialog` (icon, destructive variant, loading), `ToastProvider`/`useToast` (info, success, error; error plays a warning haptic).

## States — `states.tsx`

`EmptyState` (illustration chosen from the icon or `art`, primary and secondary action, `compact`), `ErrorState` (offline variant), `Skeleton`, `Loading` (`list`, `cards`, `hero`, `home`, `grid` layouts), `OfflineBanner`, `DevelopmentNote`, `PermissionPrompt`, `IllustrationFrame`.

## Relationship — `domain.tsx`

`Avatar` (initial, spouse ring colour), `PresenceDot`, `CoupleAvatars` (two avatars, linked heart, label "A and B"), `ProgressBar`, `ProgressRing`, `QuestionCard` (serif question, eyebrow, category), `Bubble` (name + spouse colour), `MoodSelector` (nine mood faces), `GameCard` (cover art, meta, status, Plus), `MemoryCard`, `GoalCard`, `ItemCard`, `RewardChip`, `StatTile`, `SubscriptionCard` (radio selection, nothing preselected), `MediaUpload`, `Grid`.

## Illustration — `illustrations.tsx`

`Illustration` (20 scenes), `MoodFace`, `GameCover`, `GeometricBand`. See [illustration guide](ILLUSTRATION_GUIDE.md).

## Navigation — `screen.tsx`

`Screen` (title, eyebrow, subtitle, back, action, offline banner, refresh, sticky footer, max width) and `BottomNav` (custom icons, animated pill, haptic on change). Immersive module screens (home decoration) render without `Screen` and without the tab bar.

## States every component supports

Default, pressed (scale or tint), selected (filled icon, ring, radio dot, thumb), disabled (40 % opacity, `accessibilityState.disabled`), loading (`Button`, `Dialog`, `PermissionPrompt`), error (`TextField`, `CodeInput`).
