# Work Playground (study route)

Route: `/work/work-playground` (`CanvasReader` -> `InfiniteCanvas`). Canvas layout, content
and tile states: `specs/drag-canvas.md`. Motion values: `docs/design-system/motion.md`
("Drag canvas - Motion & Stills").

## On the page
- Full-bleed drag canvas; bottom pill with the breadcrumb (Home / Work / Work Playground) and hint.
- Focus viewer over the canvas when a tile is open.

## Actions
- Breadcrumb Home closes the drawer; Work steps back to `/work`.
- Esc: an open popover (theme row/menu) first, then an open viewer, then a selected tile;
  on the idle grid it leaves like the drawer's own Esc.
- Browser Back/Forward away from the study.

## States
- Intro: the grid plays its intro; the chrome enters once the intro clock starts.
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
- /work hover thumb: recorded canvas loop (`thumb: media:work-playground-loop-f1f868305d`, pf-3xh.17), 1440x1080, 7.4s, ends where it began. Re-record: `MEDIA_ORIGIN=local pnpm dev:log -p 3217`, `pnpm capture:canvas-loop --port 3217`, `pnpm post --poster-at 0 --alt "..."` (new id: update `thumb:` + `work.test.ts`).
