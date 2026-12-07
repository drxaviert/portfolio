# Work index

Route: `/work` (`WorkIndexPage` -> `WorkIndex` -> `WorkList`), inside the drawer panel.

## Content

- One row per study from `listWork()`: year, title, summary, role.
- Order: Work Playground (`PINNED_SLUG`) first, then the featured study (`FEATURED_SLUG`),
  then `WORK_ORDER`.

## Close to the homepage

- Logo, breadcrumb Home, Esc/backdrop, or browser Back: the content exits first (opacity 0,
  7px down, 8px blur, 160ms accelerate) with the panel, scrim and nav still, then the 300ms
  flight to the nav's Work capsule (pf-3x9.57). Reduced motion: the plain 120ms fade.

## Top row

- Breadcrumb ("Home / Work") on the left, the filter pills on the right (wrap under it on a narrow panel).
- On open both enter first (300ms lead), then the visible rows 80ms apart (case-study
  rise + defocus, 900ms, max 12); see motion.md "Work index — entrance".

## Filter pills

- Order: All, Curated, Web, Motion/3D. One selected at a time (`aria-pressed`); All is the default.
- Membership is the study's `tags` frontmatter (comma list; defaults to its `role`). Work Playground:
  `role: Web`, `tags: Curated, Web` (shows under All, Curated, Web; not Motion/3D). Every other study
  is Motion/3D. Nothing is pinned through a filter.
- Selected reads filled with the ink; others outlined. Hover: fill steps 8% toward `--surface`
  (selected) or border `--outline` and ink `--on-surface` (others). Fine pointers only. No X cue.
- The selection is kept for the session's client navigation; a reload starts on All.

## States

- Pill change: leaving rows stay mounted and `inert`, rise 10px then fade and blur,
  staggered bottom-up over the visible rows; they are removed when the last one ends.
- Filter in: arriving rows play `wd-work-soft`, staggered top-down.
- A click mid-change reverses from the current rows. Reduced motion: 150ms fade.
- Hover thumbnail and dim reset whenever the rows change.

## Layout

- The scroll area reserves the scrollbar gutter on both edges (`stable both-edges`),
  so the column is centred on the panel and nav; the case-study reader does the same.
