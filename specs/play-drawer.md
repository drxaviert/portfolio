# Play drawer and studies

Routes: `/play` (index) and `/play/<slug>` (a study), inside the same drawer as `/work*`.

## Index

- Rows read the shared drawer grid (`--wd-grid-cols`, `drawer-grid.md`); the title uses `GridRow` and rules draw in with the entrance.
- `PlayPage` -> `SectionPanel` (no `title`: the list leads straight under the breadcrumb, like /work; sr-only h1 "Play") with one row per entry in `src/lib/play.ts` (`listPlay()`),
  drawn by the work list's own row, `IndexRow` (`specs/work-index.md`): year, title, summary, role.
- Enters as `/work` does, on the same tokens (`specs/work-index.md`, Entrance): 100ms, then its rows 60ms apart, 800ms each;
  at rest 1020ms after the panel starts. Closing and reopening mid-entrance: the same too.
- Phone stills (`thumb` in `src/lib/play.ts`): Daily Art shows one fixed painting from the pool (not
  today's, which would cost a museum request per visit); Stressball Orb shows the orb in the phase's gradient.

## Study

- `PlayStudyPage` loads `content/play/<slug>.mdx` through `loadPlayBody` (`src/lib/work-bodies.ts`) and renders it in
  `PlayReader`: breadcrumb ("Home / Play / Title"; one "← Play" link below 768), rail, intro, prose; no cover, no next link.
- Enters like a `/work` study (`wd-enter-with-panel`, motion-tokens.md "With-panel entrance", pf-3x9.160): every block on screen on
  the first frame of the panel's rise; on a direct load, from first paint, whenever the bundle comes; as a swap (the index
  rows, Back), all together. The index is inert while it rises, so a row never raises a study: only browser Back or Forward
  from home does. No study has an entrance of its own. Blocks below the fold reveal on scroll, both ways, as in a `/work` study (pf-5lp.80; motion.md "Reveal on scroll").
- MDX uses the work `mdxComponents`, so `<DailyPaintingEmbed />` is available in any body.

## Daily Art (`/play/daily-art`)

- Live `ArtCard` on today's painting (`getTodaysArt`), `--card-h` stage from 768. On a phone the card
  stacks: painting centred on top (276px / 34svh high at most), then title, artist and 5 lines of synopsis across
  the card; a tap opens the full text. The shred's strips hang over the title. No synopsis: the line is left out.
  A separate instance from the home card: shredding here leaves the home card alone.
- Behaviour of the card itself: `specs/daily-painting.md`.

## Drawer wiring

- `drawer-shell.tsx` and `use-morph.ts` treat `/work/<slug>` and `/play/<slug>` alike
  (study vs section root); the breadcrumb's middle link goes to the section root.
- Adding a study: its entry in `src/lib/play.ts` and an MDX file (docs/workflows/real-work-intake.md, "Adding or removing a project").

## Known gaps

- No hover thumbnail or filter on the Play index. From 1024 it has the List / Grid switch (`specs/index-grid.md`).
- Copy has a `TODO(Dat)` for the year and role label.
