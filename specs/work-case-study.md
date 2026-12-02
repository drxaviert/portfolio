# Work case study

Route: `/work/[slug]` (`Reader`), in the drawer panel. `/play/[slug]` reuses the same frame (`PlayReader`, plain `Intro`).

## Content
- Back row: Breadcrumb ("Home / Work / <title>"), then the header band (`IntroBand`: title, hairline, Role / Year / Type
  cells), the MDX body, and a Previous / Next footer (`ProjectNav` in `parts.tsx`; `prevWork` / `nextWork`). No hero image.
- Body: prose (`.wd-p`, 68ch cap), figures, media rows, contact sheet, notes/footnotes, brief, table.

## Geometry (layout v4; see `docs/design-system/spacing-layout.md`, Reader)
- From 768 the reader is the drawer's shared grid (`--wd-grid-cols`: meta 80 | content | aside 200; `docs/design-system/drawer-grid.md`),
  scaled by `--fit`. Breadcrumb, Year, title, media, body and h2 labels share one left edge. Below 768: one column.
- Header cells: Year in meta, Type in content, Role in the aside. Prose cols 1-2 (68ch cap), h2 `1 / -1` above its block,
  margin notes and captions in the aside. Figures and contact sheet `1 / -1`. "Top" rail sits in the right margin (44px min).
- All spacing comes from the `--reader-*` tokens; type from the `--text-*` scale.

## Actions and states
- Footer: subgrid across 1-12 under one hairline; Previous 1-6 (← before its title), Next 7-12 (→ after, right edge on
  the column 12 line), tracks `minmax(0, 1fr)`. Both wrap (first's Previous is the last study, last's Next the first).
  Below 768 Previous stacks above Next, each row a 44px target. aria-labels "Previous project: X" / "Next project: X".
- Breadcrumb Home / Work step back; Esc closes; "Top" rail (>=1024) or thumb buttons; scroll ruler beside the column.
- Enlarged media (`MediaZoom`): ArrowLeft / ArrowRight step through the study's media in reading order and wrap at both
  ends; the lightbox names the current figure for assistive tech. Close returns focus to the opener. After a step, close
  fades in place (the opener's thumbnail may be out of view); from the opener it still flies back to that thumbnail.
- Open morph targets the panel (`use-morph.ts`); the entrance cascade starts with the breadcrumb (0ms), then title 80ms,
  header values 160ms, body 320ms+. Hairlines (header rule at 160ms, h2 rules with their block) draw in, scaleX 0 to 1.
- Reduced motion: opacity-only, no cascade, no line draw.
