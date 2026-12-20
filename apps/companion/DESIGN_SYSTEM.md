# Design

`src/design.ts` overrides the shared light and dark palettes: forest #315D49, sage #8FAE91, cream #F8F5EB,
gold #D9B76F, sand #E9D9BF, dark forest #203B31. The brand muted colour #718078 fails WCAG AA as body text
on cream, so secondary text uses #5C6A63. `test/design.test.ts` checks contrast. Type, spacing, radius,
sepia and night themes are inherited, as are buttons, cards and screen frames (`src/ui.tsx`, `src/kit.tsx`).

Not done: many inherited screens still hold hard-coded emerald and gold values; bottom sheets, inventory
and error states have no companion-specific design; no accessibility pass with a screen reader or large text.
