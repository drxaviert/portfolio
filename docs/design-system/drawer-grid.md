# Drawer grid (pf-7mp)

One 12-column grid for every drawer page: `/work`, `/play`, `/work/<slug>`, `/play/<slug>` and
`/about`. It replaces the three-column `80px / 1fr / 200px` row from pf-3x9.27.

Source: the `--grid-*` / `--wd-*` tokens in `src/app/globals.css` (`:root`), the helpers in
`src/components/work/drawer-grid.css`, and the per-page placement in `work-list.css`, `reader.css`
and `about-reader.tsx`.

## The grid

- `12` columns of `minmax(0, 1fr)` with a `24px` gutter. On the `1440` design frame the grid is
  `1024px` wide, x `208-1232`; a column is `(1024 - 11 x 24) / 12 = 63.33px`.
- The grid width is the narrower of two: the scroller less `96px` (the index column's `2 x 32px` padding and the
  rows' `2 x 16px` inset) and, from 1024, less the "↑ Top" rail's room on each side (`--wd-rail-room`, 76px); and
  the nav's width less its outset each side and the same row inset (`1136 - 80 - 32 = 1024`). So the grid is never
  wider than the nav minus its outset.
- The drawer layer scales the whole composition by `--fit` (`max(--fit-min, min(1, 100vw / 1440, 100dvh / 910))`).
  Under the `0.89` floor the grid reflows instead of shrinking further: at `1024x768` it is `871` design px,
  painted at `124.6-899.4`. Every drawer page shares those edges. At `1440x1100` fit is `1`, the measurement
  frame.
- Below `768` the shared grid is one column. `.wd-grid` and `.wd-grid-row` collapse to
  `minmax(0, 1fr)`; the `/work` list keeps its shipped mobile row (`4rem` year + main) and hides the
  tag.

| Token | Value | Role |
| --- | --- | --- |
| `--grid-cols` | `12` | Column count. |
| `--grid-gutter` | `24px` | Gutter; the source of `--wd-col-gap`. |
| `--wd-col-gap` | `var(--grid-gutter)` = `24px` | Gap on `.wd-grid`, `.wd-grid-row`, the list rows and every subgrid. |
| `--wd-grid-cols` | `repeat(var(--grid-cols), minmax(0, 1fr))` | The one template. Never copy it. |
| `--wd-grid-w` | `min(100cqi - 96px - 2 * var(--wd-rail-room), var(--wd-nav-w) - 2 * var(--wd-nav-outset) - 32px)` | Grid width; `1024px` at 1440. `--reader-grid-w` aliases it. |
| `--wd-aside-col` | `calc((var(--wd-grid-w) - 11 * var(--grid-gutter)) / 12 * 3 + 2 * var(--grid-gutter))` = `238px` at 1440 | Width of columns 10-12: margin notes and captions. |
| `--wd-row-pad` | `16px` | Inline row inset; hairlines start and end on it. |
| `--wd-row-pad-y` | `24px` | Block padding on a `GridRow` / section row. |
| `--wd-list-row-pad-y` | `18px` | Block padding on `/work` and `/play` list rows. |
| `--wd-intro-gap` | `40px`; `8px` below 768 | Breadcrumb-to-first-content space before the breadcrumb's own foot: 52px total from 768. |
| `--wd-crumb-gap` | `12px`; `4px` below 768 | The breadcrumb's foot. |

## Helpers

`.wd-grid` (`drawer-grid.css`) is `display: grid`; from 768 it takes `--wd-grid-cols` and
`--wd-col-gap`, below 768 it is one column. `.wd-col-*` are the shared spans, applied only from 768:

| Class | Span |
| --- | --- |
| `.wd-col-1` | c1 |
| `.wd-col-1-6` | c1-6 |
| `.wd-col-1-9` | c1-9 |
| `.wd-col-1-12` | c1-12 |
| `.wd-col-2-10` | c2-10 |
| `.wd-col-7-12` | c7-12 |
| `.wd-col-11-12` | c11-12, right-aligned |

`.wd-grid-row` + `GridRow` (`grid-row.tsx`) is the labelled row: meta c1 row 1, content c1-9 row 2,
aside c11-12 row 1, a 1px `--outline-variant` hairline on the top edge (none above the first) and
`24px` block padding. Below 768 it is one column and the aside drops under the content, left-aligned.

New drawer work uses `.wd-grid` + the span helpers. `work-list.css` and `reader.css` place their
existing rows directly on `--wd-grid-cols`; that is the same template, not a second grid.

## Span map

| Page | Element | Columns |
| --- | --- | --- |
| `/work` row | year | c1, one line; a longer "Current" runs into the gutter |
| | title + summary | c2-10 (`c1-10` when the study has no year). Below about 900 it starts up to 11px late, so a year always ends 16px before it (`work-list.css`) |
| | tag / role | c11-12, right |
| `/work` and `/play` grid view, from 1024 | tile | `span 6` in a row of two, `span 4` in a row of three, on its own tighter gap |
| `/play` heading | opening line | c1-9 |
| `/play` row | year / title + summary / tag | c1 / c2-10 / c11-12 right |
| `/play/<slug>` | header | the case study's band (`IntroBand`): title and hairline c1-12, Type / Year / Client under it |
| | body copy | c7-12, under a full-width rule (`.wd-copy-rule`, c1-12) |
| | figures and embeds | as in a case study |
| case study | title, hairline, hero and wide figures | c1-12 |
| | meta: Type / Year + Client | flex across c1-12: Type at the start, Year and Client at the end, `--wd-col-gap` apart (Next project's edge) |
| | body (prose and plain figures) | c3-9 |
| | margin notes and captions | c10-12 |
| | section `h2` label | c1-12 (the hairline spans 1-12; the label starts c1) |
| | Previous / Next | c1-4 / c9-12, Next's right edge on c12 |
| `/about` | portrait | c1-6 |
| | copy | c7-12 |

- A wide figure, a 2-up / 3-up media row and the contact sheet span c1-12; the media row then
  divides into 6+6 or 4+4+4 inside that span. A plain body figure stays with the body on c3-9.
- The reader's `.wd-prose` is `display: contents` from 768, so each block is a grid item of
  `.wd-reader-main` and takes its span directly.
- Margin notes anchor on c10-12 and take no height. Captions use `--wd-aside-col` at
  `left: calc(100% + var(--wd-col-gap))`.
- `/about` nests a `.wd-grid` inside the reader's c1-12 area: photo c1-6, copy c7-12 (each `500px`
  with a `24px` gutter at 1440). Below 768 the photo stacks above the copy.

## Index grid view (pf-3x9.178, rhythm rows and focus wall pf-3x9.182)

The one tile grid for index pages, from 1024: `src/components/work/index-grid.css`. It lays out the list's own
items on `--wd-grid-cols`, so a page gets it by drawing its entries with `IndexList` and putting `ViewSwitch` in
its controls. Do not write a second tile or a page's own columns.

**Rhythm.** Rows alternate 2 large and 3 smaller tiles and every row is full, for any count (`tile-rows.ts`, written
on each item as `data-tile-row`). The remainder after the fives picks the row that leads; at most one neighbour repeats,
at the end: 2 = `2`, 3 = `3`, 4 = `2 2`, 5 = `2 3`, 7 = `2 3 2`, 19 = `2 3 2 3 2 3 2 2`, 20 = `2 3` four times. One item
alone is a large tile already open, as tall as any large row.

**Focus.** A tile is a window on a 16:9 picture that keeps its size: resting it shows 7:5 of it, focused the whole. The focused
card also reaches 5px above and below its box and 2.5px past each side, column edge included; nothing else moves for it.
Motion: motion.md, "Index pages: focus wall".

| Item | Value |
| --- | --- |
| Width | the drawer grid, both edges on the breadcrumb's and the switch's: never wider than the list, so the nav stays wider (pf-3x9.121) |
| `--tile-gap` | `--spacing` x 3 (12px) between tiles, so a row reads as one wall; the 24px gutter is for text columns |
| Row gap | `--spacing` x 9 (36px), caption to next picture |
| `--tile-rest` | 7:5. The one knob for both kinds of row: it hides 21% of the picture's width at rest and gives 1.27 times growth (`--tile-grow`). 4:3 hid 25%; 3:2 grew a small tile by only 62px |
| Pair at 1440 / 1366 x 650 (painted) | 500 x 357, opens to 635 beside 365 / 450 x 322, opens to 572 beside 329 |
| Triple at 1440 / 1366 x 650 (painted) | 330 x 235, opens to 419 beside 285 / 297 x 212, opens to 377 beside 257 |
| Resting crop | the piece's `focal`, or `thumb.tileFocal` in its manifest where that cuts something (Eroxon: 90) |
| Picture | `--radius-lg`, `MediaThumb`'s hairline, drawn as two halves so a window opens without layout |
| Title | 12px under it, `--text-base` 500; its measure is the narrowest its window gets (`--tile-min`), so it never wraps again |
| Role · year | 2px under that, `--text-sm`, `--on-surface-variant` |
| Inset, first tile | `--wd-row-pad`, so tiles end on the rows' hairline edges; `--wd-intro-gap` under the controls |
| Object on a surface | the orb, and a picture with `whole` (`lib/play.ts`): 2/3 of the tile's height, centred, not cropped |

The layout hangs on `html[data-index-layout]`, written before the first paint (`src/lib/index-view-script.ts`), and
every rule sits behind `min-width: 1024px`, so narrower windows are always the list.

## Breadcrumb to first content

From 768 `--wd-intro-gap` is `40px`. The breadcrumb carries a `12px` bottom margin (`--wd-crumb-gap`), so the
first content box sits `52px` below the breadcrumb's bottom edge on `/work`, `/play`, `/about` and the case study
(52 design px; `46.3` screen px at the `0.89` floor). The pages remove their own first-block
space so the token is the only term:

- `/work` from 768: `.wd-work-group` `margin-top: calc(var(--wd-intro-gap) - var(--wd-list-row-pad-y))`; the
  row's 18px top padding completes the 40.
- Below 768 the pair is `8px` and `4px`, set once in `globals.css` for every page, and only a study has a row above
  its title (responsive.md, "Phone page header"). On `/work` and `/play` the shared page header takes the 8
  (`page-header.css` `.wd-index-header`).
- `/play` from 768: `.wd-section-copy` `margin-top: calc(var(--wd-intro-gap) - var(--wd-row-pad-y))`; the
  row's 24px top padding completes it.
- readers: `.wd-reader-column` `padding-top: var(--wd-intro-gap)`; the page header has no top margin.
- `/about`: the title/photo grid is the first block, so the column padding is the whole gap.

## When to use (agents)

- A new drawer page must use `.wd-grid` + the `.wd-col-*` spans, or place on `--wd-grid-cols` when it
  is the page's one main grid. Do not write a private `grid-template-columns` or pixel widths.
- Start body copy on c3-9, margin notes and captions on c10-12, full-bleed media on c1-12. Do not
  invent a new left edge or indentation.
- Read the gap from `--wd-intro-gap`; do not add a page-specific top margin.
- Check `1440x1100` (grid x `208-1232`, 52px gap), `1024x768` (edges equal at `124.6-899.4`) and `760`
  (single column).
- Add a new span helper to `drawer-grid.css` instead of repeating a `grid-column` in page CSS.
- Draw dividers with the row's `::before`; do not `border-top` an animated row (see `motion.md`,
  "Drawer dividers").

Source refs: `src/app/globals.css` `--grid-cols`; `src/components/work/drawer-grid.css` `.wd-grid`;
`src/components/work/work-list.css` `.wd-work-group`; `src/components/work/reader.css` `@media (min-width: 768px)`, `.wd-cell`,
`.wd-prose > .wd-h2`; `src/components/about/about-reader.tsx` `AboutReader`;
`src/components/about/about-reader.css` `@media (min-width: 768px)`.
