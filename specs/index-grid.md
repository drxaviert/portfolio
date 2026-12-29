# Index grid

Routes: `/work` and `/play`, from 1024 px. A List / Grid switch lays the same entries out as rows or tiles (pf-3x9.178).

- One list for both views and pages: `IndexList` (`src/components/work/index-list.tsx`) takes `entries`; `ViewSwitch` goes in
  the page's controls. A new index page needs only those two. Layout is CSS (`index-grid.css`) on `html[data-index-layout="grid"]`.

## Switch

- One outlined capsule ending on the rows' edge, after the filter pills on `/work`; its thumb is segment-highlight.md's.
- List is the default. Both pages share the choice, kept in `localStorage` (`index-view`); a script in `<head>` applies it
  before paint, thumb included. Storage blocked: it lasts until a reload. Below 1024: always the list, no switch.

## Grid

- Three even columns (c1-4, 5-8, 9-12), 24px gutter, 40px between rows. A short last row stays left.
- Tile: a 16:9 still (cropped on its focal point, never stretched), title, then role and year. The whole tile is the link.
- Hover or keyboard focus (fine pointers only): after 100ms the clip loads and fades in on its first painted frame; the
  others dim to 60%. One clip at a time. Leaving stops it at once and fades back to the still; the next one starts at 0.

## Motion and states (motion-tokens.md "Row stagger", also for another grid)

- Entrance: row by row, 120ms a row, 40ms across it whatever it holds; from the fourth row on together. The list: 60ms a row.
- The switch enters with the breadcrumb and pills, once, and works while it enters.
- Changing view: 120ms fade out, swap, then the same stagger, quicker (80ms a row, 400ms each, no blur). A second click
  before the swap turns it round from what is painted; a filter still running is finished at the swap.
- Filter: `specs/work-index.md`; tiles that stay glide in x and y, arrivals enter row by row. Reduced motion: fades, no stagger.
- Back from a study: same view, filter and scroll. Touch, reduced motion, data saver, a missing clip: the still stays.
- A missing 672 still: the 384 one; none: the plain box. Work Playground (452px) and Daily Art (240px) are soft at 2x (media.md).
- Crossing 1024 mid-list keeps the scroll offset, not the item.
