# Work Playground (study route)

Route: `/work/work-playground` (`CanvasReader` -> `InfiniteCanvas`). Canvas layout, content
and tile states: `specs/drag-canvas.md`. Motion values: `docs/design-system/motion.md`
("Drag canvas - Motion & Stills").

## On the page
- Full-bleed drag canvas; bottom pill with the breadcrumb (Home / Work / Work Playground) and hint.
  On a phone (`mq.phoneNav`) the pill is at the top, short of the viewer's close button, and the nav dock
  has the bottom; the caption sits above the dock. In landscape the dock leaves while a tile is open.
- Focus viewer over the canvas when a tile is open; its frame keeps the 16px page gutter below 768
  and, on a phone on its side, clears the pill and the caption.

## Actions
- Breadcrumb Home closes the drawer; Work steps back to `/work`.
- Esc: an open popover (theme row/menu) first, then an open viewer, then a selected tile;
  on the idle grid it leaves like the drawer's own Esc.
- Browser Back/Forward away from the study.
- Tile open, touch or pen: swipe left = next work, right = previous. Order: `items` (`CANVAS_MEDIA`, the arrow
  keys' order). A swipe stops at the first and last with resistance; arrow keys and the Previous / Next work
  buttons (hidden until focused, always there for a screen reader) wrap. Closing lands on the current work's tile.

## States
- Swipe strip (`viewer-swipe.ts`, `bind-viewer-swipe.ts`, `strip-media.tsx`): the current work and one neighbour a
  side, picture only; a clip loads and plays once its work is current and the strip has stopped. No history entry or
  URL per work. Not on a mouse-only device. Reduced motion: a swipe swaps the work in place. Values: motion.md.
- Intro: the grid plays its intro; the chrome enters once the intro clock starts. First visit of a page session only.
- Return (any way back, pf-h2p.67): no intro; grid, pill and posters are there at once, at the pan it was left at (with a tile open: the pan from before the open). Saved on teardown, in memory (`return-memory.ts`); a full reload plays the intro. Resized or rotated in between: same centre work and offset. Left before the posters loaded: the intro plays.
- Return with a work open (pf-h2p.67): left full screen (any way out), it is full screen again on the first frame: same work and copy, viewer chrome up, no zoom, focus in the viewer. Closed or closing when left: returns closed. Left mid-open: returns fully open. A stepped/swiped-to work returns as that slide. Closing then works as usual (canvas-owned: back to the pre-open pan). A clip restarts. No URL or history entry; a reload forgets it.
- Back to the canvas from a study (pf-h2p.67): the study plays its normal exit (the study-to-index one: fade, 7px down, 8px blur, `--wd-swap-out` 160ms, phone 100ms; reduced motion: 160ms fade) over the canvas, which does not fade or move; the exit waits for the canvas to draw (`data-cover`, `drawer-shell.tsx`). A first visit keeps the crossfade and intro.
- Leaving (`data-leaving`): Esc and browser Back play the chrome-then-tiles exit (max 670ms);
  with the viewer up only the open tile fades. A plain click on the project chip or a breadcrumb
  link plays the quick exit instead: stage, pill and viewer chrome fade and blur to 16px over
  160ms, then the link follows over the panel surface. Reduced motion: the route moves at once.
- The bottom pill is a ring host (the home cards' frame + glow); `data-ring-scale` keeps the
  lit stretch short on the wide bar.
- Back during a running exit lands where the browser goes; the held action is dropped.
- Left (`data-left`): end state kept for the drawer's swap copy; cleared when the study shows again.
- After unmount the WebGL context is released in idle time ~1.2s later, not on the next
  route's entrance frames.
- /work hover thumb: 10s canvas loop per phase (`thumb-<phase>` 60 fps + `thumb-<phase>-30` fallback in the mdx, `useTheme().phase`, pf-3xh.17). 30 fps plays up front on saveData, 2g/3g, prefers-reduced-data or <=4 cores, or after >10% dropped frames in the first 1.5s (remembered per session). Render: `MEDIA_ORIGIN=local pnpm dev:log -p 3217`, edit no source meanwhile (HMR corrupts frames), `pnpm capture:canvas-loop --port 3217 --phase all` (paused clock, direct scroll hook, figure-8, 600 frames, `-60`/`-30` mp4), then `pnpm post --poster-at 0 --alt "..."`. New ids: update the eight `thumb-*` keys + `work.test.ts`.
- Drag release: a Mac trackpad fires `lostpointercapture` (buttons 0) before `pointerup`; that counts as the release and the glide runs once. Hand-speed velocity, 150ms hold = no glide, constants in `PAN_TUNING.release`; see motion.md "drag release glide".
