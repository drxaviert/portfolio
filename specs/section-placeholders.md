# Drawer sections: /work, /play, /about, /design-system

Routes: `src/app/(site)/(drawer)/{work,play,about,design-system}/page.tsx`, all under one
`(drawer)/layout.tsx` that mounts the shared `WorkDrawer`. Section list and path helpers:
`src/lib/drawer-routes.ts` (`DRAWER_SECTIONS`, `isDrawerPath`, `isSectionRoot`).
The file name is historical: the sections are no longer placeholders.

## On the page

- The homepage stays mounted behind (`(site)/layout.tsx`); a section opens as a drawer over it.
- /work: the study index (`WorkIndex`, `specs/work-index.md`).
- /play: `SectionPanel` with no title, listing the Play studies (`specs/play-drawer.md`).
- /about: `AboutReader` with the real bio and photo (`specs/about.md`).
- /design-system: `SectionPanel` (`wide`) with `DesignSystemDoc` (`specs/design-system.md`). Dev only:
  the production build returns 404, because the content is unfinished.
- Breadcrumb is `Home / <Section>` from 768; none below (`specs/breadcrumb.md`).

## Actions

- The nav has Work, Play and About. Each opens its drawer from the homepage (soft nav, nav morph).
  /design-system has no nav item.
- From one open section to another, the panel content swaps inside the drawer; no close and reopen.
- Esc (or the logo / Home crumb) closes the drawer and returns to `/`.
- /work/<slug> and /play/<slug> are the study views; stepping back lands on their section.

## States

- A direct load of a section URL shows the drawer already open and plays the same entrance as a
  click-through; reduced motion: none.
- `/work`, `/about` and `/play` are in the sitemap (`src/app/sitemap.ts`), with the /work studies.
  `/design-system` is not; add it once its content is real.

## Canonical URLs (all public pages)

- `/`, the sections and every study set rel=canonical and og:url to their own address through
  `pageMetadata` (`src/lib/page-metadata.ts`); `canonicalUrl` (`src/lib/site.ts`) builds it and the
  sitemap: configured host, no query, root without a slash. Layouts set neither.
- The 404, /design-system and /dev pages claim no address. A hidden study 404s, so claims none.
- `/play/<slug>` pages are public and canonical, though not yet in the sitemap.
- A new public page must export `generateMetadata` returning `pageMetadata`; a new dynamic route
  also lists its slugs in `src/app/canonical.test.ts`, which fails otherwise.
