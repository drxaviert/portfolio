# Daily painting and home layout

Route: `/` (and the same HomeScreen under the `/work*` drawer).

## Layout

- `src/app/(site)/layout.tsx` mounts `HomeScreen`, the edge-blur bands and the daily `ArtCard` once for
  both routes and fetches `getTodaysArt` (cached per UTC day).
- `/`'s own page adds nothing; the `(drawer)` layout adds only the drawer.
- Navigating `/` <-> `/work*` never remounts the card, carousel or player.

## Card

- Top-right "Today's painting": framed image, title, artist, synopsis, full-screen.
- The painting stands still while the page loads: the text column is held open before its
  text (`data-text-fills`, `art-card.css`, pf-h2p.81).
- Clicking the painting shreds it; clicking again finishes. The card or the button
  opens the dialog (rise/fade; Close, Esc or a press that begins and ends on the backdrop
  closes). Shreds survive
  navigation; a hard load starts idle and reduced motion skips the descent.
- `ArtDialog` portals to `document.body` and holds its chunk in state, so the first
  click opens without Suspense. Full image fades in (220ms) over the cached card image; hover prefetches it (`motion.md`).

## Source

- Met Open Access API (CC0, no key). Pool: v1.1 `/search?q=*&hasImages=true&
isHighlight=true&medium=Paintings` (~420 ids, sorted). FNV-1a of the UTC date picks
  an index; unusable objects step by a prime stride (max 12 fetches), else the stand-in.
- `synopsis` (`synopsisFor`), first non-blank wins: a pasted override in
  `src/data/art-met-text.json` (dialog credit: "adapted from" the Met; empty today), our
  text in `art-written-text.json` (no credit), the facts-only `describeObject` line.
- Paste an override: open the page yourself (never fetch or scrape it), paste into the
  fill-in file (`docs/daily-art-text.md`, uncommitted; a new one comes from
  `pnpm art:fill-file <path>`, which never overwrites), run `pnpm art:import <path>`.
  Blank spots are skipped. The cache key hashes the text, so no version bump.
  `pnpm art:upcoming` lists the next 30 days without a paste.
- The first 10 pastes were replaced by our text. `art:import` skips them (matched by hash,
  `scripts/lib/art-retired-pastes.json`) and says so; an edited paste imports normally,
  `--restore-retired` brings the old ones back.
- Images go through `/api/art/image/<dir>~<file>.jpg` (web-large only); the dialog
  links to the object's `objectURL`.

## Writing a description

- Find gaps: `pnpm art:missing` (next 60 days with neither Met nor written text).
- Sources: only `collectionapi.metmuseum.org/public/collection/v1/objects/<id>` and
  Wikipedia/Wikidata. Never fetch a metmuseum.org web page. Go slowly; back off on 403/429.
- Voice: an original museum object label. What the work is and why it matters, context,
  what to look at, then meaning (hedged if uncertain). Plain, warm, confident, third
  person; one paragraph, 60-95 words. Curly apostrophes (’), as everywhere on the site. Vary openings and endings. Never reuse Met sentences.
- Accuracy: every claim comes from a source you read; no unconfirmed visual details.
  Thin sources mean a shorter text (25 words at least).
- Store as `"<objectID>": { "title", "text" }` in `src/data/art-written-text.json`. Leave
  the pasted Met text file alone. Run `pnpm test`. No runtime AI, no scheduled job.
