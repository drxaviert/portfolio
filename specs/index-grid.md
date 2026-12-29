# Index grid

Routes: `/work` and `/play`, from 1024 px. A List / Grid switch lays the same entries out as rows or tiles (pf-3x9.178).

- One list for both views and both pages: `IndexList` (`src/components/work/index-list.tsx`) takes `entries`; `ViewSwitch`
  goes in the page's controls. A new index page needs only those two.
- Same items and links in both views. The layout is CSS (`index-grid.css`) behind `html[data-index-layout="grid"]`.

## Switch

- One outlined capsule on the breadcrumb's line, ending on the rows' edge; on `/work` after the filter pills.
- List is the default. The choice is shared by both pages and kept in `localStorage` (`index-view`); a script in `<head>`
  applies it before paint. Storage blocked: it lasts until a reload.
- Below 1024: always the list and no switch, even with grid remembered. A live resize needs no script.

## Grid

- Three even columns on the drawer grid (c1-4, 5-8, 9-12), 24px gutter, 40px between rows. A short last row stays left.
- Tile: a 16:9 still (cropped on its focal point, never stretched), title, then role and year. The whole tile is the link.
- Hover or keyboard focus (fine pointers only): after 100ms the clip loads and fades in on its first painted frame; the
  others dim to 60%. One clip at a time. Leaving stops it at once and fades back to the still; the next one starts at 0.

## States

- Changing view: fade out, swap, fade in on a 7px rise. A second click turns it round from what is painted.
- Filter: `specs/work-index.md`; the tiles that stay glide in x and y.
- Back from a study: same view, filter and scroll.
- Touch, reduced motion, data saver, a missing clip: the still stays. A missing 672 still: the 384 one; none: the plain box.
- Known gaps: Work Playground and Daily Art are soft at 2x (media.md, Thumbnails). Crossing 1024 mid-list keeps the scroll offset, not the item.
