# Work drawer: open and close

Route: the one drawer over every `/work*` URL (`src/components/work/drawer-shell.tsx`, `use-morph.ts`). Opens from a home card, the nav Work capsule or any in-page link; a direct load rests open, no flight.

## One origin: the nav Work capsule
- Open: the panel grows out of the capsule's live rect (`CAROUSEL_OPEN_S`, `CAROUSEL_EASE`); the nav waits at home until the panel's top edge reaches the settled gap, then rides it (the drawer carries the nav); content reveals near the landing.
- A clicked card stays put under the scrim: no press, hold or dissolve.
- Close: the panel shrinks back into the capsule's home rect while the nav rides the edge home and stops at its spot (the exit mirrors the open).
- Under 768 the nav is hidden: the open is instant, the close scales to 0.95 and fades.

## Close paths (all one procedure)
- Button/x, Esc, backdrop click, logo and breadcrumb Home, Work capsule: `close()`. On a study, Esc and backdrop step back to the index first; a second press closes.
- Browser Back/Forward out of the drawer: the Navigation API intercept plays `playBackExit()` on a ghost copy of the layer.
- Close during the open, rapid repeated presses (one close, shared promise), reopen during close (resumes from the current pose).
- Both call `close-choreography.ts`: `planClose` -> `stageContent` -> `startFlight`. Values live in `CLOSE`; docs/design-system/motion.md records them.

## Choreography
Content leaves 160ms (skipped when the drawer is still opening); the flight starts at t=100ms (300ms, `ease`): panel FLIP, nav home, scrim fade from its live opacity; over the last 110ms the panel fades out. Then the route leaves, phase `closed`. Reduced motion: no stage, no flight, 120ms panel and nav fades.

## States
`closed` -> `opening` -> `open` -> `closing` -> `closed`; every transition goes through `commit` (bumps the generation, stops the flight). Focus returns to the Work capsule, or to the study's card when the capsule is off screen. The viewport edge blur is mounted by the site layout, constant through all of it.

## Known gaps
- Esc or Work pressed while a study is closing lands on `/work`, open.
- No Navigation API (Firefox): Back has no exit flight (pf-3x9.53).
- Close with no landing box: the nav flies home on its own. The carry is a Web Animation on the panel's timeline (nav-dock.tsx startCarry), so main-thread work cannot stall it; Safari and real-device jank untested.
