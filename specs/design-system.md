# Design system: /design-system (drawer section)

Route: `src/app/(site)/(drawer)/design-system/page.tsx`, a `SectionPanel` (`wide`) holding
`src/components/design-system/design-system-doc.tsx`. Content (prose, token lists, Copy markdown) lives in
one module, `src/lib/design-system-content.ts`; it summarises `docs/design-system/`, which wins on conflict.
Development only: the route is a 404 in a production build.

## On the page

- Opens with the shared `PageHeader` (h1; phone design in `docs/design-system/responsive.md`).
- One long page: Intent, Layers, Color & phases, Type, Space & layout, Radius & surfaces, Motion, Lightbox switch,
  Craft rubric.
- Sticky TOC: a right rail from 56rem up (width `clamp(8rem, 15vw, 12rem)`), a chip row below. The active
  link carries `aria-current="location"`.
- Phase preview (Site, Dawn, Day, Dusk, Night, hours from `PHASE_STARTS`) scopes `data-phase` on the specimen
  stage only. "Site theme" is the real `ThemeToggle`.
  Main column under 34rem: five equal chips on one row, hours under the name (Site over two pairs under 13rem).
- Specimens read live CSS vars with `getComputedStyle` (colour roles with Tailwind class and resolved value,
  `--text-*` ramp, leading, spacing, radii, a selection of motion tokens) and re-read on a preview or site phase
  change and on a window resize. A formula (`calc()`, `color-mix()`) is shown as what it comes to, read off a hidden
  probe in the stage (`shownValue`): the drawer divides the two smallest type steps by its fit.
- Motion: one demo per job (feedback, continuity, attention, ambient).
- Lightbox switch: six drawn pictures (portrait, square, wide, very wide, two tall ones of one size) open a real lightbox on
  the shared switch (`lightbox-demo.tsx`), with a slow-motion checkbox.

## Actions

- TOC link: smooth scroll to the section and focus its heading (instant under reduced motion).
- "Copy markdown" per section writes that section as markdown, with token values resolved at copy time.

## States

- Reduced motion: transitions and animations are off, the ambient layer is static, a note says so; the
  continuity chip still moves, instantly.
- Tables restack to labelled cards when the main column is under 34rem. No horizontal page scroll at any width.
