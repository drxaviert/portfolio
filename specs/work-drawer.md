# Work drawer: open and close

Route: the one drawer over every `/work*` URL (`src/components/work/drawer-shell.tsx`, `use-morph.ts`, `rise.ts`). Opens from a home card, the nav Work capsule or any in-page link; a direct load rests open, no flight.

## Open: rise from below (768 and up, pf-3x9.124)

- The panel starts fully below the viewport, opaque, at scale 0.97 (`riseStartScale` raises it, never past 0.98, so the nav never overhangs the panel at 768 to 1037) and rises to rest while it grows to 1.
- Timing B, from tokens at run time: `--duration-long-4` (1000ms) on `--ease-emphasized-decelerate`. The home cards fade out on it.
- The nav waits at home until the panel's top reaches its row, then rides the panel's edge (the drawer carries the nav). A text study and About enter with the panel, from its first frame; the index pages and the canvas study reveal 300ms before the landing. Both run on the flight's own clock, so the speed slider scales flight and reveal together.
- A clicked card stays put under the scrim: no press, hold or dissolve.
- On a phone (`mq.phoneNav`) the nav is the bottom dock and stands still over the panel, open and close. Under 768 the panel grows out of the dock's Work item in 360ms, its content arriving with it (440ms in all, no blur; `motion-tokens.md` "Phone entrance"), and returns to it; with no capsule on screen the close scales to 0.95 and fades. On its side from 768 it rises as above. Reduced motion (the OS setting): no rise, 120ms panel and nav fades.

## Close paths (all one procedure)

- Logo / breadcrumb Home, Esc, backdrop click, Work capsule: `close()`. On a study, Esc and backdrop step back to the index first; a second press closes.
- Browser Back/Forward out of the drawer: the Navigation API intercept plays `playBackExit()` on a ghost copy of the layer.
- Close: the content leaves first (160ms, the panel holds still for 100ms of it), then the rise reversed from the live pose (300ms, `ease`, nav carried home, cards back). No landing dissolve: the panel leaves below the viewport. A direct `/work` load closes the same way. Timings: `docs/design-system/motion.md`, "Work drawer — panel and backdrop".
- Close during the open, rapid presses (one close, shared promise), reopen during close (resumes from the live pose), resize mid-open (the flight completes).
- **The last tap wins** (pf-h2p.42). A close is a request for `/`, one of many: the drawer has one destination, the last navigation asked for (`src/lib/nav-destination.ts`, written by Next's `onRouterTransitionStart` as each navigation starts and by `close()`). The close touches the route only while `/` is still that destination (`leaveRoute`). A page tapped meanwhile turns the drawer round from its live pose when it lands, or opens it fresh if the close landed first; a page that lands after a later Home tap stays out of sight under the close. Never check this per link.
- During a close: the page that is closing comes back at once, content from where it was; Home, Esc or the backdrop again joins the close; browser Back carries the close on, on the ghost copy, from its live pose for the time it had left. History reads as if the last tap was made from the open page.
- All go through `close-choreography.ts`: `planClose` -> `stageContent` -> `startFlight`.

## States

`closed` -> `opening` -> `open` -> `closing` -> `closed`; every transition goes through `commit` (bumps the generation, stops the flight and the grow). Focus returns to the Work capsule, or to the study's card when the capsule is off screen.

## Name and focus (pf-h2p.40)

- The dialog is named by the page's h1 and the h1 takes focus (no scroll, no ring) on landing and after every swap. One id for every page, `DRAWER_TITLE_ID` (`drawer-title.ts`); `PageHeader` has it by default, a page drawing its own h1 (the canvas) sets it with `tabIndex={-1}`.
- `dialog-title.test.tsx` runs every page file under `(drawer)` through the shell; a new page must be added there.
- Tab cycles skip link -> panel -> nav -> skip link, in every theme mode; a full-screen view open over the drawer has Tab to itself. Not `aria-modal`: the nav has to stay in the accessibility tree.
- One press, one layer (pf-h2p.80, `docs/design-system/input-layers.md`): a double-click opens or steps back once. The scrim takes only a press that begins and ends beside the panel, also while it rises. A click on the rising panel goes to what can be seen there, a row for one.

## Archived and known gaps

- The home cards are inert until a close lands (pf-3x9.127), so a card tapped during the flight does nothing. A close always replaces its entry with `/` (nothing sets `workOverlay` any more), so opening and closing a section from home leaves two home entries.
- Dev server only: a direct load of `/work/work-playground` loses the title's focus when React re-renders that page's streamed boundary. The production build keeps it.
- The capsule open is archived at tag/branch `archive/drawer-capsule-open`; how to restore it is in `docs/design-system/motion.md`. Its flight remains only as the fallback for a page with no home row for the nav.
- No Navigation API (Firefox): Back has no exit flight (pf-3x9.53).
- Safari and real-device jank untested. The carry is a Web Animation on the panel's timeline (nav-dock.tsx startCarry).
