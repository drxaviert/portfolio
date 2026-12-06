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
- Breadcrumb ("Home / Work") on the left, the Motion/3D filter pill on the right.
- On open both enter first (300ms lead), then the visible rows 80ms apart (case-study
  rise + defocus, 900ms, max 12); see motion.md "Work index — entrance".

## Motion/3D pill
- A toggle button (`aria-pressed`), on by default: every study shows.
- On, it reads as a selected filter: filled with the ink and carrying a `16px` X on
  its right, on the house `8px` icon gap. The X is `aria-hidden`; the whole pill is
  the remove control, so the button's name stays "Motion/3D".
- Hover, on: the fill steps 8% toward `--surface` (border follows) and the X goes
  from 70% to full ink, 160ms / 120ms on `--ease-decelerate`. Hover, off: border
  `--outline` and ink `--on-surface`. Fine pointers only.
- The state change animates: the X's slot opens `0 → 24px`, the right pad closes
  `14 ↔ 10px`, and the X fades in, all over 160ms — in on
  `--ease-emphasized-decelerate`, out on `--ease-accelerate` — so the label slides
  instead of jumping. On the way out the X turns 90° clockwise while it fades, and
  turns back on the way in (160ms, `--ease-decelerate`, the icon's feedback curve).
  Reduced motion snaps the slot and crossfades the fill; the turn snaps with it.
- Off: every `role: Motion/3D` study hides except Work Playground (`filterWork`).
- The state is kept for the session's client navigation (Home and back keeps it);
  a reload starts on again.

## States
- Filter out: leaving rows stay mounted and `inert`, rise 10px then fade and blur,
  staggered bottom-up over the visible rows; they are removed when the last one ends.
- Filter in: arriving rows play `wd-work-soft`, staggered top-down.
- A click mid-change reverses from the current rows. Reduced motion: 150ms fade.
- Hover thumbnail and dim reset whenever the rows change.

## Layout
- The scroll area reserves the scrollbar gutter on both edges (`stable both-edges`),
  so the column is centred on the panel and nav; the case-study reader does the same.
