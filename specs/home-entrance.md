# Home entrance

Route: `/` (first load of a document only). Source: `src/components/home/home-entrance.{tsx,css}`.

## What plays

- 1650ms sequence on one beat token (`--entrance-beat` 150ms, `BEAT_MS`; Dat's pick over 220, 180 and 120, pf-5lp.66): horizon and veil first, frame lines at 2 beats, cards and nav at 4 beats.
- Pure CSS from the server markup; `HomeEntrancePlayed` only ends it (`data-entrance-played`), after which the stylesheet cancels the animations.

## Before it plays

- `html[data-entrance-wait]` holds it at its first frame until the browser has drawn the whole page once, unseen: first the surface and the featured title, then everything at 0.001 opacity. This is what keeps a first visit smooth. Never longer than 1000ms; not held without script, under reduced motion or off the homepage. Why and how: `docs/design-system/motion.md`, "The entrance waits until the page can be drawn".
- The horizon shader boots after the run has started; the CSS glow shows until then.
- Nothing on the page moves meanwhile: the server CSS is the final layout (`docs/design-system/spacing-layout.md`, "Nothing moves on load").

## Shared clock

- `data-entrance-start` on the root is the run's start (stamped by the inline script from the animations themselves, or by the first copy).
- Any copy of an entrance element that mounts later joins the clock via `syncEntranceClock`: hydration retries, remounts, and, through a MutationObserver on `document.body`, any element added mid-run (e.g. the featured card's `.fc-frame` after the face swap).
- The observer exists only during a live run and disconnects on `mark()` or unmount. It only sets animation `startTime`, never the DOM, so it cannot loop.

## States

- Client navigation to `/`: renders resting, no observer, no replay.
- Leaving `/` mid-run and returning: replays.
- Reduced motion: short fade, no delayed hold; nothing to join.

## Known gaps

- First visit: the run starts later than on a reload, by the time the GPU needs for the page's programs. In a browser with an empty GPU cache (a fresh install, or after a Chrome or driver update) that is over a second.
- Late join not browser-tested at 390px carousel, client nav or reduced motion (logic by inspection and unit test).
