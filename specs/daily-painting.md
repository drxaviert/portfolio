# Daily painting and home layout

Route: `/` (and the same HomeScreen under the `/work*` drawer).

## Layout
- `HomeScreen` and the daily `ArtCard` mount once in `src/app/(site)/layout.tsx`,
  shared by `/` and `/work*`. The layout fetches `getTodaysArt` (cached per UTC day).
- `page.tsx` renders only the edge-blur bands (homepage-only). `work/layout.tsx`
  renders only `WorkDrawer`.
- Navigating `/` <-> `/work*` never remounts the card, carousel or player.

## Card
- Top-right "Today's painting" card: framed image, title, artist, synopsis,
  "View full screen" (dialog).
- Clicking the painting shreds it (Banksy style); clicking again finishes the shred.
- Clicking the card (or "View full screen") opens the full-view dialog: panel
  rises and fades in (700ms total, content staggered); Close, Esc or a backdrop
  click plays a 300ms drop-and-fade before it unmounts. Reduced motion: 150ms
  crossfade. Specs in `docs/design-system/motion.md`, "Daily painting card".

## Art dialog implementation
- `ArtCard` warms the dialog chunk on idle/hover/focus and holds the component in
  state (not next/dynamic), so the first click opens it with no Suspense delay.
- `ArtDialog` portals to `document.body`, outside the home frame's CSS zoom, so
  it is centred and sized to the real viewport. Phase tokens live on `<html>`.
- `.art-dialog-stage` uses `min-height` and fills its grid row (no tinted band);
  on mobile it is `height: min(46dvh, 420px)`.

## States
- Phases: idle, shredding, shredded, exiting.
- The shred state persists across `/` <-> `/work` open and close. A shred in
  progress keeps animating through navigation.
- Hard load always starts idle. Reduced motion skips the descent.
- Image unavailable shows a note and disables shredding.

## Source
- The Metropolitan Museum of Art Open Access API (CC0, no key). Pool: v1.1
  `/search?q=*&hasImages=true&isHighlight=true&medium=Paintings` (about 420 ids,
  sorted ascending). FNV-1a of the UTC date picks an index; non-public-domain,
  imageless or unframable objects step to the next id (max 12 fetches), else the
  bundled stand-in. Synopsis is medium plus credit line (the API has no prose).
- Images go through `/api/art/image/<dir>~<file>.jpg`, which only fetches
  `images.metmuseum.org/CRDImages/<dir>/web-large/<file>`. The dialog link goes
  to the object's `objectURL` on metmuseum.org.

## Known gaps
- Player playback across navigation not exercised in browser tests (one audio
  element confirmed, no playback).
