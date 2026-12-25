# Home edge pull

Route: `/`. Source: `src/components/home/home-pull.{tsx,css}`, model and numbers in `src/components/motion/edge-pull.ts`.

## What moves

- Cards, frame lines and the home nav move together, then snap home. Sky, edge blur and drawer stay still.

## Actions

- Wheel or trackpad past the top or bottom of the page: the composition gives (80px limit), then settles with no overshoot.
- A window that really scrolls scrolls first; the pull answers only past its end.
- Below 900px of window height the travel shrinks: `(height / 900)^3`.

## States

- On only where the nav rides in the composition (`mq.topNav`: 768+, not a phone on its side). Never on touch.
- No new pull until the entrance has played, while page scroll is locked (drawer, painting dialog), on a pinch-zoomed page, or under reduced motion.
- ctrl+wheel, shift+wheel, sideways scrolls, a held button and boxes that scroll by themselves are left alone.
- At rest nothing is left on the elements. The carousel step is unaffected.
- Dev only: `/?pull` compares three feels (keys 1, 2, 3); not in production builds.

## Known gaps

- Tested with generated wheel events only: no real trackpad, Mac or phone.
- A wheel sends no "fingers left" event: resting or slowing fingers let the page start home.
- An iPad with a trackpad may add Safari's own bounce (untested).
