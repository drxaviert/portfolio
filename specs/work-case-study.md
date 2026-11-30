# Work case study

Route: `/work/[slug]` (`Reader`), in the drawer panel. `/play/[slug]` reuses the same frame (`PlayReader`).

## Content
- Back row: Breadcrumb ("Home / Work / <title>"), then the intro (title, subtitle, meta), the MDX body,
  and a Previous / Next project footer (`ProjectNav` in `parts.tsx`; `prevWork` / `nextWork` in `lib/work.ts`). There is no top hero image; the first block under the breadcrumb is the title.
- Body: prose (`.wd-p`, 68ch cap), figures, media rows, contact sheet, notes/footnotes, brief, table.

## Geometry (see `docs/design-system/spacing-layout.md`, Reader)
- One 582px column (`--reading-column`), centred; text, breadcrumb, intro and the project footer share its edges: Previous on the left, Next on the right.
- Wide figures and media rows break out to `min(880px, 100cqi - 3 x --page-pad)`, centred on the column, from 768px;
  below 768 they are the column's width. Margin notes and the rail sit one `--reader-note-gap` outside the measure.
- All spacing comes from the `--reader-*` tokens on `.wd-reader-column`; type from the `--text-*` scale.

## Actions and states
- Project footer: one hairline, kicker + uppercase title per side, ← before Previous's title, → after Next's. Both wrap
  (first's Previous is the last study, last's Next is the first). >=768px two columns; below it Previous stacks above
  Next, each row a 44px target. aria-labels "Previous project: X" / "Next project: X".
- Breadcrumb Home / Work step back; Esc closes; "Top" rail (>=1024) or thumb buttons; scroll ruler beside the column.
- Open morph targets the panel (`use-morph.ts`); the entrance cascade starts with the breadcrumb (0ms), then title 80ms,
  subtitle 160ms, meta 240ms, body 320ms+.
- Reduced motion: opacity-only, no cascade.
