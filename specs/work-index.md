# Work index

Route: `/work` (`WorkIndexPage` -> `WorkIndex` -> `WorkList`), inside the drawer panel.

## Content

- One row per study from `listWork()`: year, title, summary, role. Order: Work Playground
  (`PINNED_SLUG`), the featured study (`FEATURED_SLUG`), then `WORK_ORDER`.
- Top row: breadcrumb left, filter pills right. Opens pills first, then rows 80ms apart.
- Close to home: content exits 160ms, then the 300ms flight to the nav (pf-3x9.57).
- The scroll area reserves the scrollbar gutter on both edges (`stable both-edges`).

## Filter pills

- All, Curated, Web, Motion/3D; one selected (`aria-pressed`), All default, kept for the
  session's client navigation (reload starts on All).
- Membership is the `tags` frontmatter (defaults to `role`). Work Playground: Curated, Web;
  every other study: Motion/3D. Nothing is pinned.

## States

- Leaving rows stay mounted and `inert`, rise 10px then fade and blur, bottom-up (360ms).
- Arriving rows mount at once beside them and play `wd-work-soft` from 40% into the exit
  (crossfade), top-down 40ms apart; leavers unmount when the exit ends.
- A click mid-change: leaving rows wanted again fade back (150ms) from their current look,
  never from 0; rows now leaving start from theirs. Reduced motion: 150ms fade.
- Known: survivors snap up when leavers unmount (FLIP follow-up under pf-3x9).
