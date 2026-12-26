# Home entrance

Route: `/` (first load of a document only). Source: `src/components/home/home-entrance.{tsx,css}`.

## What plays

- 2420ms sequence on one beat token (`--entrance-beat` 220ms, `BEAT_MS`): horizon and veil first, frame lines at 2 beats, cards and nav at 4 beats.
- Dev only: `/?entrance` compares four beats, 220 / 180 / 150 / 120 (`src/components/dev/entrance-compare.tsx`; `/?entrance=off` ends it). Live stays 220 until Dat picks.
- Pure CSS from the server markup; `HomeEntrancePlayed` only ends it (`data-entrance-played`), after which the stylesheet cancels the animations.

## Shared clock

- `data-entrance-start` on the root is the run's start (stamped by the inline script, or by the first copy).
- Any copy of an entrance element that mounts later joins the clock via `syncEntranceClock`: hydration retries, remounts, and, through a MutationObserver on `document.body`, any element added mid-run (e.g. the featured card's `.fc-frame` after the face swap).
- The observer exists only during a live run and disconnects on `mark()` or unmount. It only sets animation `startTime`, never the DOM, so it cannot loop.

## States

- Client navigation to `/`: renders resting, no observer, no replay.
- Leaving `/` mid-run and returning: replays.
- Reduced motion: short fade, no delayed hold; nothing to join.

## Known gaps

- First visit only: the browser holds its first frame, and one more as the cards start, while the page and the glow are set up. Those holds are fixed times, so a shorter beat paints less of each fade (pf-5lp.66 has the numbers).
- Late join not browser-tested at 390px carousel, client nav or reduced motion (logic by inspection and unit test).
