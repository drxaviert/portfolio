# Work list preview

Routes: `/work` (`WorkList`) and the Previous / Next footer of `/work/<slug>` (`ProjectNav`) use the one
cursor-follow preview, `useHoverThumb` (`hover-thumb.tsx`, pf-h2p.46). `/play` reuses the
row styles, but its one entry has no media, so it has no preview.

## Behavior

- Hovering a row (fine pointer) shows that study's media in one shared box:
  `480 x 360` design px at the study's own ratio, scaled by `--fit`. Videos
  play only on the front slot; reduced motion keeps the poster.
- The box sits `20px` below-right of the cursor and eases after it (lerp `0.2`
  per 60Hz frame, gap capped at 50ms). It flips left or up within `8px` of the
  viewport edge, snaps on the flip, and is clamped inside the viewport.
- Width is `min(480 x --fit, 66vw, (innerHeight / 2 - 28 x --fit) / ratio)`;
  height is `width x ratio`, recomputed on live resize, so the hover survives
  and the box never covers the cursor.
- Portalled to `<body>` in a fixed `z-index: 70` layer with `pointer-events: none`,
  above the nav and clipped by the viewport.
- Other rows dim to 40% while a row is current; the hovered row keeps the
  shipped surface-container fill and divider behaviour.

- List view only. In the grid a tile plays its clip in place (`specs/index-grid.md`); the hook is off there (`enabled: false`).

## States

- Idle: the box is hidden; no placeholder and no margin panel.
- Row current: enters at 0.6 -> 1 opacity and 0.96 -> 1 scale over 200ms;
  row changes crossfade the two stacked images.
- Leave the list: fades over 150ms; the dim clears after an 80ms grace.
- Keyboard focus with no pointer: parks at the focused row's right end; in the footer, 20px above the link on its
  text edge (below it when there is no room above).
- Footer, mouse: only the text itself is the link and the trigger (the label over its width, each title line over its own, and the gap between; `project-nav.css`), so the thumbnail and underline leave with the cursor. Touch keeps the whole cell.
- Footer: no dim. The empty middle between the two links hides it; it returns at the cursor on the other side.
- Scrolling the item from under the cursor hides it; a click or Back starts hidden.

## Reduced motion and touch

- Reduced motion: the follow snaps; the box is opacity-only over 120ms.
- Touch, `hover: none` or a coarse pointer: no follow preview (gated on `(hover: hover) and (pointer: fine)`; clip `display: none`), and a finger on a hybrid laptop never opens it.
- Below 768 every row carries its own 72 x 54 still instead (`specs/work-index.md`, pf-h2p.38). This
  replaces the earlier "touch never sees a thumbnail".
