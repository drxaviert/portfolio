# Overlay scrollbar

Route: every drawer page (`/work`, `/work/<study>`, `/play`, `/play/<slug>`, `/about`,
`/design-system`) and the home art dialog's text column.

## What it is

- A 6px thumb (8px on hover or drag) on a 10px track, 2px from the panel's right edge, painted in a
  sibling layer above the blur bands (z-index 3), so the top blur never reaches it.
- The scroller hides its native bar (`scrollbar-width: none`); there is no gutter, so content
  does not shift when the bar appears.
- Component: `src/components/ui/overlay-scrollbar.tsx`; pass the scroller's id as `targetId`.

## Actions

- Drag the thumb; click the track to page by 90% of the view. Wheel, touch, keyboard and Lenis
  scrolling stay native on the scroller.

## States

- Hidden (no overflow): opacity 0, `visibility: hidden`, not clickable.
- Visible: fades in 180ms ease-out with a 4px slide; out 120ms ease-in.
- Exit keeps the last thumb size and position (no snap to the full track).
- Reduced motion: opacity only.
- Touch: the bar stays visible while content overflows.

## Scroll intent

- `announceScrollIntent(id, { contentHeight?, holdMs? })` (event `wd:scroll-intent`): the /work
  filter sends the predicted height at click time so the fade starts that frame; arriving rows
  re-measure on commit. After the hold the thumb eases to its new length (240ms).
- Live resize is handled by a ResizeObserver on the scroller and its children.

See `docs/design-system/motion.md` (Overlay scrollbar).
