# Drawer grid (pf-3x9.27)

One row grid for every drawer page: `/work` list, `/work/<slug>` and `/play/<slug>` readers, `/about`, `/play`.
Source: tokens in `src/app/globals.css` (`--wd-*`), `src/components/work/drawer-grid.css`, `grid-row.tsx`.

## Tokens

| Token | Value | Role |
| --- | --- | --- |
| `--wd-meta-col` | `80px` | Left cell: label, year. |
| `--wd-aside-col` | `200px` | Right cell: right-aligned meta, margin notes. |
| `--wd-col-gap` | `16px` | Column gap. |
| `--wd-row-pad` | `16px` | Row inset; hairlines run inset by it. |
| `--wd-grid-cols` | `var(--wd-meta-col) minmax(0, 1fr) var(--wd-aside-col)` | The one template. Never copy it. |
| `--wd-grid-w` | `min(1024px, 100cqi - 96px)` | Grid width; the reader's `--reader-grid-w` aliases it. |

## GridRow (`grid-row.tsx`)

```tsx
<GridRow label="Bio" aside="Toronto">…content…</GridRow>
```

`label` (meta cell), `aside` (right cell, right-aligned, drops under content below 768), `children` (spans all
three columns beneath the label), `className`. A row is a 1px `--outline-variant` hairline on its top edge, none above
the first, 24px block padding. Use it for any drawer section with labelled rows. Do not rebuild the grid per page.

## One left edge

On reader pages the breadcrumb, Year, title, hero media, body paragraphs and `h2` labels all start on the same x
(column 1's left line; 213.6px at 1440). Rules:

- Text blocks span columns 1-2 (`grid-column: 1 / span 2`), never an inner column, so nothing steps right of the title.
- `h2` is a row label: spans `1 / -1` above its block, with a hairline above it.
- Margin notes live in column 3 (the aside). Captions hang off the right edge by `--wd-col-gap`.
- Figures take `1 / -1` (full width, content + aside). Wide figures, media rows and the contact sheet never inset.
- Previous / Next: Previous `1 / span 2`, Next `2 / -1`, right edge on the aside's right edge.

## Body measure

Prose is capped at `68ch` (`.wd-p`); GridRow body copy at `max-w-prose`. The cap sets the line length, not the left
edge: a narrower measure still starts on column 1.

## Collapse (below 768px)

Reader and `GridRow` become one column. The `GridRow` label stays above its content, the aside drops beneath it,
left-aligned. The list keeps its own 4rem meta cell. Scrollers set `overflow-x: hidden` (the breadcrumb overhang
must not scroll sideways at 375px).

## Do / Don't

- Do read `--wd-grid-cols`, `--wd-col-gap`, `--wd-row-pad`. Don't write `80px 1fr 200px` or `repeat(12, …)` in a drawer page.
- Do align new blocks to column 1. Don't indent a block to the content column to "line up with" a label.
- Do let a figure span `1 / -1`. Don't cap a figure at the prose measure.
- Do draw dividers with the row's `::before` hairline (animated, see `motion.md` "Drawer dividers"). Don't use `border-top` on animated rows.
