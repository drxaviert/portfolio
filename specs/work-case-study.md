# Work case study

Route: `/work/[slug]` (`Reader`), in the drawer panel. `/play/[slug]` reuses the same frame (`PlayReader`, plain `Intro`).

## Content
- Back row: Breadcrumb ("Home / Work / <title>"), then the header band (`IntroBand`: title, hairline, Role / Year / Type
  cells), the MDX body, and a Previous / Next footer (`ProjectNav` in `parts.tsx`; `prevWork` / `nextWork`). No hero image.
- Body: prose (`.wd-p`, 68ch cap), figures, media rows, contact sheet, notes/footnotes, brief, table.

## Geometry (layout v4; see `docs/design-system/spacing-layout.md`, Reader)
- From 768 the reader is the home 12-column grid (`--reader-grid` 1136px, 12px gaps), scaled by `--fit`. Breadcrumb,
  title, header hairline and body share column 1's left edge. Below 768: one 582px column, cells and nav stacked.
- Header cells: Role cols 1-3, Year 4-6, Type 7-12. Prose cols 1-6, margin notes and captions 8-9. Wide figure and
  contact sheet 1-12, 2-up rows 6+6, 3-up rows 4+4+4. "Top" rail sits in the right margin (`width: max-content`, 44px min).
- All spacing comes from the `--reader-*` tokens; type from the `--text-*` scale.

## Actions and states
- Footer: subgrid across 1-12 under one hairline; Previous 1-6 (← before its title), Next 7-12 (→ after, right edge on
  the column 12 line), tracks `minmax(0, 1fr)`. Both wrap (first's Previous is the last study, last's Next the first).
  Below 768 Previous stacks above Next, each row a 44px target. aria-labels "Previous project: X" / "Next project: X".
- Breadcrumb Home / Work step back; Esc closes; "Top" rail (>=1024) or thumb buttons; scroll ruler beside the column.
- Open morph targets the panel (`use-morph.ts`); the entrance cascade starts with the breadcrumb (0ms), then title 80ms,
  header values 160ms, body 320ms+.
- Reduced motion: opacity-only, no cascade.
