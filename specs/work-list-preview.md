# Work list preview

Routes: `/work` (`WorkList`) uses the cursor-follow preview. `/play` reuses the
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

## States
- Idle: the box is hidden; no placeholder and no margin panel.
- Row current: enters at 0.6 -> 1 opacity and 0.96 -> 1 scale over 200ms;
  row changes crossfade the two stacked images.
- Leave the list: fades over 150ms; the dim clears after an 80ms grace.
- Keyboard focus with no pointer: parks at the focused row's right end.

## Reduced motion and touch
- Reduced motion: the follow snaps; the box is opacity-only over 120ms.
- Touch, `hover: none` or a coarse pointer: no follow preview (gated on `(hover: hover) and (pointer: fine)`; clip `display: none`).
- Below 768 every row carries its own 72 x 54 still instead (`specs/work-index.md`, pf-h2p.38). This
  replaces the earlier "touch never sees a thumbnail".
