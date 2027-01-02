# Work index

Route: `/work` (`WorkIndexPage` -> `WorkIndex` -> `WorkList`), inside the drawer panel.

- Rows: one per study from `listWork()` (year, title, summary, role). Order: Work Playground
  (`PINNED_SLUG`), the featured study (`FEATURED_SLUG`), then `WORK_ORDER`,
  then any study it does not name, newest first (docs/workflows/real-work-intake.md, "Adding or removing a project").
- One row component for /work and /play: `IndexRow` (`src/components/work/index-row.tsx`). Below 768
  the year is a 13px meta line above the title and the copy takes the full row width (pf-h2p.38); a
  row with no year or no summary leaves no gap. A 72 x 54 still (`MediaThumb`, lazy, fixed box) sits
  right of the year and title, with the summary full width under both.
  From 768 there is no still: year, copy, role on the drawer grid.
- From 1024 a List / Grid switch at the end of the pills' line shows the same entries as tiles: `specs/index-grid.md`.
- Close to the homepage (logo, breadcrumb Home, Esc/backdrop, Back): the drawer's one close
  (`specs/work-drawer.md`, "Close paths").
- Title: the shared `PageHeader` "Work", drawn below 768 and read out only from 768, as on `/play`.
- Top row from 768: breadcrumb ("Home / Work") left, filter pills right. Below 768: no
  breadcrumb (`specs/breadcrumb.md`); title, pills, list, each on its own line.
- Entrance (Dat's pick, pf-3x9.161; motion-tokens.md "Index entrance"): breadcrumb, pills and view switch 100ms after the panel
  starts, then the rows 60ms apart (tiles: `specs/index-grid.md`), 800ms each with their hairlines. From the sixth row on they share one beat, so the
  last row starts at 460ms and no row is blank on an early scroll. Direct load or swap: no lead. A study's exit first: +160ms.
  Phone: 60ms, 40ms apart (4 beats), 220ms each, 440ms in all, no blur. Reduced motion: none. Below the first screen: reveal on scroll (`motion.md`).
- Closing mid-entrance: the rows play on, a reopen carries on from there; hover thumbnail and dim go as the close starts.

## Filter pills

- Below 768 the pills sit on their own line 32px under the title and 24px above the first row, start on the rows' 16px text
  line and fit on one line from 320 (padding 14 to 12px, gap 8 to 6px); longer labels or a 125% font wrap to a
  second line, never a sideways scroll. 44px touch targets that never overlap (pf-h2p.32, pf-h2p.35).
- Order: All, Curated, Web, Motion/3D; one selected (`aria-pressed`), All default. The choice
  survives client navigation; a reload starts on All.
- Membership is the study's `tags` frontmatter (defaults to `role`). Work Playground: `role: Web`,
  `tags: Curated, Web` (under All, Curated, Web; not Motion/3D). Every other study is Motion/3D.
  Nothing is pinned through a filter. A pill no study is tagged with is not drawn.
- Selected: filled ink; others outlined. Hover (fine pointers): fill steps 8% toward `--surface`,
  or border `--outline` and ink `--on-surface`. No X cue.

## States

- Leaving rows stay mounted and `inert`, rise 10px then fade and blur, bottom-up over the
  visible rows; arrivals rise 7px out of the same blur, top-down, after the last leaver is gone.
- Rows that stay glide to their new place (FLIP, expo-out). Lengths: `--wd-filter-*` in `entrance.css`, a phone's
  shorter and without the blur; under a second in all. A click mid-motion retargets
  every row from what is painted. Reduced motion: 150ms opacity, no glide.
- Hover thumbnail and dim reset whenever the rows change.
- The scroll area reserves its gutter on both edges (`stable both-edges`); the reader does too.
