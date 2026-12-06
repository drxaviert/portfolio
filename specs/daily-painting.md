# Daily painting and home layout

Route: `/` (and the same HomeScreen under the `/work*` drawer).

## Layout
- `src/app/(site)/layout.tsx` mounts `HomeScreen` and the daily `ArtCard` once for
  both routes and fetches `getTodaysArt` (cached per UTC day).
- `page.tsx` renders only the edge-blur bands; `work/layout.tsx` only `WorkDrawer`.
- Navigating `/` <-> `/work*` never remounts the card, carousel or player.

## Card
- Top-right "Today's painting": framed image, title, artist, synopsis, full-screen.
- Clicking the painting shreds it; clicking again finishes. The card or the button
  opens the dialog (rise/fade; Close, Esc or backdrop closes). Shreds survive
  navigation; a hard load starts idle and reduced motion skips the descent.
- `ArtDialog` portals to `document.body` and holds its chunk in state, so the first
  click opens without Suspense. Full image fades in (220ms) over the cached card image; hover prefetches it (`motion.md`).

## Source
- Met Open Access API (CC0, no key). Pool: v1.1 `/search?q=*&hasImages=true&
  isHighlight=true&medium=Paintings` (~420 ids, sorted). FNV-1a of the UTC date picks
  an index; unusable objects step by a prime stride (max 12 fetches), else the stand-in.
- `synopsis` is a pre-generated museum-style label from `src/data/art-labels.json`
  when present, else the facts-only `describeObject` line (medium, date, origin, bio,
  dimensions, credit). Labels are grounded in the Met record plus an optional matching
  Wikipedia summary, authored offline with no runtime AI, and are null when sources are
  too thin. Regenerate with `scripts/art-labels-gather.mjs` (raw records to a scratch
  dir), then `scripts/art-labels-merge.mjs`; labels are edited directly in the JSON.
- Images go through `/api/art/image/<dir>~<file>.jpg` (web-large only); the dialog
  links to the object's `objectURL`.
