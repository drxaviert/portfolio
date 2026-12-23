# Section placeholders: /play, /about, /design-system (drawer sections)

Routes: `src/app/(site)/(drawer)/{work,play,about,design-system}/page.tsx`, all under one
`(drawer)/layout.tsx` that mounts the shared `WorkDrawer`. Section list and path helpers:
`src/lib/drawer-routes.ts` (`DRAWER_SECTIONS`, `isDrawerPath`, `isSectionRoot`).

## On the page

- The homepage stays mounted behind; the section opens as a drawer over it, exactly like /work.
- /play renders `SectionPanel` without a title: list only from 768, an h1 "Play" over the list below 768; /about, /design-system render `SectionPanel` (`src/components/work/section-panel.tsx`):
  the WorkList shell (blur stack, index scroller, breadcrumb) with placeholder copy.
- Breadcrumb is `Home / <Section>` (`Home` alone below 768, where the h1 names the page); the section label is a prop, default "Work".
- The nav dock stays visible; the nav morph runs for every section.

## Actions

- Nav Play / About / design-system glyph open their drawer from the homepage (soft nav, nav morph).
- From one open section to another, the panel content swaps inside the drawer; no reload or close/reopen.
- Esc (or the logo / Home crumb) closes the drawer and returns to `/`.
- The current section's nav label (or glyph) and last breadcrumb crumb carry `aria-current="page"`.
- /work/<slug> is unchanged and work-only (study view, step-back to /work).

## States

- Direct load of any section URL shows the drawer already open, at rest, and plays the same breadcrumb + content entrance as a click-through (`/work` too); reduced motion: none.
- Narrow to wide resize adapts live (column 360px at 390px viewport up to 985px at 1440px).
- Static; no loading or error state. Replace the panel body when real content lands.
- `/work`, `/about` and `/play` are in the sitemap (`src/app/sitemap.ts`). `/design-system` is not; add it once its content is real.
