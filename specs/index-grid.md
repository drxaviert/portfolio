# Index grid

Routes: `/work` and `/play`, from 1024 px. A List / Grid switch lays the same entries out as rows or tiles (pf-3x9.178, .182). To add or remove one: [the checklist](../docs/workflows/real-work-intake.md#adding-or-removing-a-project).

- One list for both views and pages: `IndexList` (`src/components/work/index-list.tsx`) takes `entries`; `ViewSwitch` goes in
  the page's controls. A new index page needs only those two. Layout is CSS (`index-grid.css`) on `html[data-index-layout="grid"]`.

## Switch

- One outlined capsule ending on the rows' edge, after the filter pills on `/work`; its thumb is segment-highlight.md's.
- List is the default. Both pages share the choice, kept in `localStorage` (`index-view`); a script in `<head>` applies it
  before paint, thumb included. Storage blocked: it lasts until a reload. Below 1024: always the list, no switch.

## Grid (drawer-grid.md "Index grid view"; motion.md "Index pages: focus wall")

- In the 12-column grid. Rows alternate 2 large and 3 smaller tiles, always full, for any count (`tile-rows.ts`). All: 2 3 four times; Motion/3D (19) ends 2 2; `/play`: one large row; one entry (Curated, Web): a large tile already open.
- Tile: a 7:5 window on a 16:9 still, never stretched, then title, then role and year. The whole tile is the link.
- Hover or keyboard focus: the window opens to the whole picture (1.27 times, 300ms) and the card grows with it, 5px up and
  down and 2.5px a side, as the home carousel's main card; its neighbours yield, captions stay in line; after 300ms the clip plays from the still's own second. Closing: 400ms; the clip stops on its frame, which stays up, and the next hover goes on from there. Row size, gaps and page never change.
- Whatever puts the pointer there opens it: a move, a scroll, a load, Back, a filter, a view change. Never a finger.
- It starts the frame the pointer enters, at any speed. Gaps and captions close nothing, a still pointer never flips, a fast scroll opens nothing until it slows, a fast sweep loads next to no clip. A click opens what is drawn under it.

## Motion and states (motion-tokens.md "Row stagger", "View change")

- Entrance: row by row, 120ms a row, 40ms across it; from the fourth row on together. The list: 60ms a row. Below the first screen, both reveal on scroll instead, phones too (`motion.md`, "Reveal on scroll").
- Changing view: 120ms fade and blur out, swap, then the page entrance's fade, rise and blur, quicker (80ms a row, 400ms each).
  A second click before the swap turns it round from what is painted; a filter still running is finished at the swap.
- Filter: `specs/work-index.md`; tiles that stay glide, and scale if their row's length changes; captions never scale.
- Back from a study: same view, filter, scroll and held frames (until a reload). Touch: a tap opens. Data saver: no clip. Reduced motion: no growth, blur or
  clip; the others dim to 60%. A missing still: the next smaller file, then the plain box. A missing clip: the picture that was there.
