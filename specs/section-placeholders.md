# Section placeholders: /play, /about, /design-system

Routes: `src/app/play/page.tsx`, `src/app/about/page.tsx`,
`src/app/design-system/page.tsx`. All three render `PlaceholderPage`
(`src/components/system/placeholder-page.tsx`).

## On the page

- Live horizon behind the message column (same frame as the 404/error screens).
- Kicker (section name), one-line title, one short paragraph of placeholder copy.
- The nav dock stays visible (unlike the boundary screens, which hide it).

## Actions

- Nav: Play → `/play`, About → `/about`, the design-system glyph → `/design-system`.
- The current section's label (or the glyph) gets `aria-current="page"` and the
  `bg-surface-container` resting fill.

## States

- Static; no loading or error state. Replace the page body when real content lands.
- Not in the sitemap yet: add each route once it has real content.
