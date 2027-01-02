# Design system motion — 2026-11-13

> **Record of shipped motion.** Per-component choreography. The jobs, the curve and duration registry and the review rules live in [motion-tokens.md](./motion-tokens.md). Add an approved animation here, and only here; do not log motion to Figma. Foundation order and rules: [README](./README.md).

The shipped motion of the theme toggle, the Day phase row, the home nav's Glide capsule and the Work drawer, recorded from the code (toggle and nav from PR #12, `5bbfba9` / `d574d89`; drawer at `98b6429`; the shipped drawer, its close rules and the index layout switch approved at `cb6785a`, 2026-11-19; the /work hover-thumbnail list approved 2026-11-22 (its cursor-follow preview retuned 2026-11-30, pf-3x9.23); the canvas open/close approved 2026-11-25 in PR #121 (`f0bc21a`) (the Human Contact route that reused it was removed 2026-12-06); the work reader's Lenis smooth scroll approved 2026-11-27 in PR #133; the drawer close was later retuned to 300ms on `ease` in PR #80, and the nav motion blur added in PR #68). Values here are the ones the app actually runs, so new components reuse them instead of re-inventing a curve or a stagger.

## Principles

- One curve family per job: `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) for entrances, `ease-in` (`--ease-accelerate`) for exits, `cubic-bezier(0.34, 1.3, 0.64, 1)` (`--ease-spring`) for the icon settle.
- Calm and ambient entrances use `cubic-bezier(0.4, 0, 0.2, 1)` (`--ease-calm`): it leaves at zero velocity and settles on a long tail, so light and content arrive without anything launching.
- A theme change is one crossfade of the whole page, not a colour transition per element: everything changes on the same frame because it is the same image pair.
- The nav that rides the drawer edge is a Web Animation on the panel's timeline (`startCarry` in `nav-dock.tsx`): same duration, easing and start time as the panel's own flight, with a keyframe at the clamp's break, so the compositor drives it and a long main-thread task cannot stall it. Never read a compositor animation's live transform per frame with `getComputedStyle` (it forces a style recalc, 6.5ms of a 12ms frame at 4x CPU, pf-3x9.114); derive the position from the animation's eased progress (`carryFrom` in `morph.ts`) and give the nav blur a sampler instead of `getBoundingClientRect`. The rAF loop is only the fallback, for the first tick before the panel's animation exists or a flight that is not a two-keyframe Web Animation.
- The drawer rises from below the viewport in `--duration-long-4` (1000ms) on `--ease-emphasized-decelerate` (`cubic-bezier(0.23, 1, 0.32, 1)`), carrying the nav (panel and nav together), and sinks again in 300ms on CSS `ease` (`cubic-bezier(0.25, 0.1, 0.25, 1)`, Stripe's dialog close); its content's fade and the blur resolving on top of it both run on the carousel step's open curve, while the nav's own default flight, with no drawer behind it, uses `cubic-bezier(0.32, 0.72, 0, 1)` (`morph.ts`).
- Entrances stagger left to right; exits leave together. Nothing waits on the pointer.
- Elements that remount mid-entrance join the shared entrance clock via the MutationObserver in `home-entrance.tsx`, so a late copy never restarts its own delayed hold (see `specs/home-entrance.md`).
- Hover never restarts the entrance: it replays the icon settle once from its resting pose and ends at rest.
- Reduced motion keeps the state change and drops the movement: one opacity fade, no icon motion.
- Exception, 2026-11-14: the home page entrance settles by 1650ms (eleven 150ms beats, 220ms until 2026-12-25: horizon first, the frame lines at 2 beats, all cards together at 4 beats; horizon, veil and lines 6 beats long, cards and nav 7), over the usual 700ms budget. Dat chose that deliberately after tuning twelve variants — the extra time is what makes Soft focus read as calm and ethereal rather than quick. The other entrances that run past 700ms are the listening swell (3500ms in / 1200ms out), the edge-blur radius ramp (1200ms) the drawer (1000ms rise, 900ms content on the carousel step's own curve) and the Work Playground intro (2500ms); the full list with sources is in `motion-tokens.md`, "Calm exception". 700ms itself is `--duration-medium-8`.

## Tokens

Every curve and duration token, with its value and its readers, is in [motion-tokens.md](./motion-tokens.md), the one
registry. This page names a token or a literal where a component uses it and does not list them again. One-off
choreography stays in its component, so the global scale stays small. TS-owned timings (the WAAPI highlight path, the
close and trail-hold timers, the Glide springs) keep their literals so they run before CSS loads; a token named beside
one is the scale step for that value, not a property the TS reads.

The shipped home entrance runs on one beat, `--entrance-beat` 150ms, in `home-entrance.css`
(`[data-entrance-shipped]`): every length and start is a whole number of beats ("Home page entrance — Soft focus").
Under reduced motion it uses `--entrance-reduced-duration` (`var(--duration-short-2)`, 120ms).

## Theme toggle hover

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Pointer over a segment | hover path `d` | 180ms (`--duration-short-6`) / 220ms (`--duration-short-7`) | 0 / 120ms (`--duration-short-2`) | ease-out cubic / quint | previous hover edge → hovered segment |
| Pointer over a segment | hover layer `opacity` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 0 → 0.55 |
| Pointer leaves the track | hover layer `opacity` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 0.55 → 0 |
| First segment entered | hover path | 0 | 0 | none | placed at the hovered segment, then faded in from 0 |
| Segment pressed | `scale` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 1 → 0.96 |
| Segment hover | `color` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | `on-surface-variant` → `on-surface` |
| Segment or icon focused | tooltip `opacity` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 0 → 1 |

Hover only applies on `(hover: hover) and (pointer: fine)`; the hover capsule is not shown on touch, where the row opens by tapping Day. Its motion is the same stretch & snap shape as the selection (see that section).

- `src/components/motion/segment-highlight.css` `.shape-layer--hover` — hover layer opacity and 0.55
- `src/components/motion/segment-highlight.css` `.shape-layer--hover.is-visible` — hover-only visible state
- `src/components/motion/segment-highlight.tsx` `canHoverHighlight` — fine-pointer gate for the hover capsule
- `src/components/theme/theme-toggle.tsx` `SegmentTrack` — pointer-over drives the hover path (`useSegmentHover`)
- `src/components/motion/segment-highlight.tsx` `SegmentHighlight` — hover uses the same path runner
- `src/components/theme/theme-toggle.tsx` `segmentClasses` — `active:scale-[0.96]` and the 150ms (`--duration-short-3`) `ease-out` (`--ease-decelerate`) segment transition
- `src/components/theme/theme-toggle.css` `.segment:focus-visible .segment-tooltip` — tooltip fade

## Theme change

Switching mode (or crossing a clock boundary in Auto/Day) replaces the colour tokens on `<html>`. That one change is animated as a **single crossfade of the whole page**: `src/lib/theme.ts` applies the write inside `document.startViewTransition()`, and the browser snapshots the page before and after it and blends the two images itself. Nothing animates a colour per element, so the horizon, the cards, the text and the nav are inside one image pair and start and finish together by construction — and the fade costs two captures instead of a full-page repaint on every frame. The two theme tracks are the one exception: they leave the root snapshot for their own groups while the switch runs, so the highlight can keep moving (see "Selection highlight").

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Mode click, phase change | whole-page snapshot `opacity` | 400ms (`--duration-long-1`) | 0 | `ease-in-out` (`--ease-standard`) | old snapshot 1 → 0 over the new one |
| Clock-driven change (Auto / Day) | whole-page snapshot `opacity` | 4000ms (`--duration-extra-long-1`) | 0 | `ease-in-out` (`--ease-standard`) | same |
| Reduced motion | whole-page snapshot `opacity` | 150ms (`--duration-short-3`) | 0 | `ease-in-out` (`--ease-standard`) | same |
| No View Transitions API | — | 0 | — | — | instant switch, one frame |
| Phase row opened by the same click | see "Day phase row entrance" | + crossfade duration | — | — | entrance waits for the crossfade |

Details that keep it one piece:

- **The page is a snapshot for the fade.** The live document is not painted (and stops receiving hit tests) for the crossfade, so anything that starts animating on the same click would play invisibly — except the two theme tracks, which are lifted out of the snapshot below. The row's entrance therefore waits for the crossfade (`--phase-enter-delay`), and the two hover surfaces ignore the phantom pointer-leave it causes (`isPhaseSwitching()`), so the nav capsule and the row keep their state and recover on the next real pointer event.
- **No per-element colour transitions.** The old blanket rule (`:root[data-phase-switching] *`) and the twelve inherited `--horizon-*` / `--orb-*` token transitions were removed. Measured on the 1440x900 home page they cost 9-10ms of style recalc *per frame* and 8-11 dropped frames per switch; the crossfade measures 0.
- **The glow switches in the same frame as the snapshot.** The shader reads the tokens on the `data-phase` mutation, so it draws once with the new palette inside the rendering update that the browser snapshots — no late glow, no texture rebuild, no per-frame token read.
- **The painting frame's material is in the same snapshot.** The frame follows the phase (ornate gilt on Day/Dawn/Dusk, the walnut palette on that same gilt at Night) through phase tokens; it crossfades with the page and has no separate frame transition.
- **The picker is outside the root snapshot.** While a switch runs, the mode track and the phase row are lifted into their own view-transition groups: the group's old image is dropped and its new image is the live element, so the capsule keeps its stretch & snap and the segment colours swap under it instead of being frozen behind the page fade. The groups carry no animation of their own, so they neither crossfade nor move on the page's curve. The highlight flight clock starts on the first frame that actually paints (see "Selection highlight").
- **The picker surface fades on the root's duration and easing.** A live (named) track paints the new theme's fill and shadow on its first frame, so while `data-phase-switching` is set the track and row carry `background-color` and `box-shadow` transitions, and the highlight path a `fill` transition, all on `--surface-fade-duration` / `--surface-fade-ease` (the click or auto crossfade values). Measured over a 3s fade, the track fill took 209 distinct values (was 2) and the row shadow 254 (was 2).
- `data-phase-switching` stays on `<html>` for the length of the crossfade and carries the kind (`click` / `auto`), which is what selects the duration in CSS.

- `src/lib/theme.ts` `flushPhaseSwitch` — the crossfade runner (snapshot, write, announce, settle)
- `src/lib/theme.ts` — `isPhaseSwitching()`, the "the page is a snapshot" predicate
- `src/app/globals.css` — `::view-transition-old(root)` fade and the 400ms (`--duration-long-1`) / auto tokens
- `src/app/globals.css` `@property --horizon-base` — why the tokens are no longer transitioned
- `src/components/theme/theme-toggle.css` — `--phase-enter-delay` holds the row entrance
- `src/components/horizon/horizon-shader.tsx` `HorizonShader` — one draw per token mutation
- `src/components/home/art-card/painting-frame.css` — the frame reads the phase material tokens; the swap is part of the same snapshot
- `src/components/home/nav-items.tsx` `NavItems` — hover kept through the crossfade

## Theme change — input stays live (pf-5lp.38)

A crossfade is not modal: the picker and the rest of the site answer input for its whole length (400ms click, 4000ms clock-driven), and the last pick wins. One procedure, three parts, all keyed off `data-phase-switching`:

| Concern | Mechanism | Source |
| --- | --- | --- |
| Clicks, links, drags | Chrome hit-tests `<html>` for the whole view transition (`pointer-events: none` on the pseudo-elements does not help: the live content is hidden, so the press falls through to `<html>`, tested on Chrome 159). Ending the transition restores hit testing synchronously, so the first primary press that lands on `<html>` mid-fade calls `skipTransition()`, finds the element under the pointer and re-dispatches pointerdown, mousedown and the click to it; the browser's own copies are stopped at the window. | `src/lib/phase-switch-input.ts`, `skipPhaseSwitch()` in `theme.ts` |
| Hover | A leave reported during a crossfade is held, not acted on: the segment keeps `hovered` and sets `data-hover-held` (the CSS tooltip and `hover:` colour match it), the track keeps the capsule. When the fade ends (`whenPhaseSwitchEnds`, two frames after the marker clears) `:hover` decides: still hovered, nothing changes and the re-entry replays nothing; gone, hover clears. | `Segment`, `SegmentTrack`, `theme-toggle.css` |
| Pending state | `applyMode` / `applyPhase` / `pinPhase` compare against an in-memory overlay (`pendingAttributes`) of the queued writes before the attributes on `<html>`, so A -> B -> A inside one frame ends on A. `getCurrentMode()` is the same overlay for readers. | `commitPhaseSwitch` in `theme.ts` |

Other rules of the same model:

- `PhaseSwitchKind` has a third value, `"instant"`: applied at once, no crossfade. It is used for a change the visitor did not watch: window focus, visibility, back/forward-cache `pageshow`, a boundary timer that fires much later than it was due, and a pick from another tab while hidden. A boundary crossed while watching keeps the 4s fade.
- Cross-tab: `storage` on `theme` / `theme-day-phase` re-applies the stored choice (a click-length fade when visible). Blocked storage reads as "unknown" and never resets the in-memory pick.
- Cold load: `useTheme` exposes `hydrated` (false for the server and hydration render). The capsules draw nothing until it is true, then place on the real selection, so there is no flight from the Auto placeholder.
- Known gaps: pressing during a fade ends it, so the page jumps to the end state (a 4s clock fade is cut short by the press); a middle press or a press that starts a text selection on the very first frame after the pseudo tree appears is not re-routed (the original mouse sequence belongs to `<html>`); keyboard picks are never blocked, but a new transition started over a running one pops that one to its end first.

## Selection feedback

Selection is painted by the stretch highlight (next section); the segment itself no longer carries a fill in the default path, so a fast flip can never paint two selected segments. The incoming label fades in over 160ms (`--duration-short-4`) and leaves in 100ms (`--duration-short-1`). A theme change is a page-wide crossfade (see "Theme change"), so it does not retime any of these rules.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Selection enters, reduced motion | fill `background-color` | 120ms (`--duration-short-2`) | 0 | `ease-out` (`--ease-decelerate`) | transparent → `--toggle-selected` |
| Segment or glyph focused | tooltip `opacity` + `scale` | 160ms (`--duration-short-4`) | 0 | `--ease-emphasized-decelerate` | 0 → 1, scale 0.85 → 1, rise 4px → 0 (toward the trigger) |
| Pointer enters a segment or glyph | tooltip `opacity` + `scale` | 160ms (`--duration-short-4`) | 300ms (`--duration-medium-5`) | `--ease-emphasized-decelerate` | 0 → 1, scale 0.85 → 1, rise 4px → 0 (toward the trigger) |
| Pointer enters a label in a warm group | tooltip `opacity` + `scale` | 0 | 0 | — | snaps to 1, no entrance |
| Pointer leaves, or focus leaves | tooltip `opacity` + `scale` | 100ms (`--duration-short-1`) | 0 | `ease-out` (`--ease-decelerate`) | 1 → 0, scale 1 → 0.85, 0 → 4px drop (same end state as the entrance start; opacity is ~0 well before it lands, so the visible exit delta is smaller) |
| Pointer moves to a neighbour in a warm group | outgoing tooltip | 0 | 0 | — | drops at once |

The fill row is the reduced-motion path only; the default highlight hides its layer and crossfades that fill in 120ms (`--duration-short-2`). Tooltips are always mounted and animate by CSS transition, so a hover-out mid-entrance reverses from where it is. Transform-origin is the edge facing the trigger (`bottom center` above, `top center` where nav-dock.css flips the label below). The warm rule zeroes duration and delay (it does not set `transition: none`), so the first label keeps its entrance when the group warms at the same 300ms. Reduced motion: opacity only. Motion is one `transform: translateY(var(--tooltip-rise)) scale(0.85)` (`--tooltip-rise` is 4px above the trigger, -4px for labels flipped below, set in nav-dock.css); it composes with Tailwind's `translate` centering, and `scale:` is not used because the CSS build drops it beside `transform`. The phase-row entrance stagger delays only `opacity`/`translate`; colour and scale are never delayed.

- `src/components/theme/theme-toggle.css` — reduced-motion fill crossfade (120ms (`--duration-short-2`))
- `src/components/theme/theme-toggle.css` `.segment-tooltip` — tooltip hidden by default
- `src/components/theme/theme-toggle.css` `.segment:focus-visible .segment-tooltip` — focused label fade-in
- `src/components/theme/theme-toggle.css` — hovered label, 300ms (`--duration-medium-5`)
- `src/components/theme/theme-toggle.css` — exit transition, 100ms (`--duration-short-1`)

Once a label in the nav has opened, the group is warm: the next label opens on the frame the pointer reaches it, with no delay and no fade, and the group goes cold 300ms after the pointer leaves the nav. The first label still pays the 300ms, which is what keeps incidental travel from flashing labels across the bar.

- `src/components/nav/use-tooltip-warm.ts` — `TOOLTIP_WARM_MS = 300`
- `src/components/nav/use-tooltip-warm.ts` `useTooltipWarm` — the group's warm state
- `src/components/theme/theme-toggle.css` `[data-tooltip-warm="true"] .segment:hover .segment-tooltip` — warm segment labels zero the duration and delay
- `src/components/home/nav-items.css` `[data-tooltip-warm="true"] .nav-logo:hover .nav-tooltip` — warm orb label zeroes the duration and delay

## Selection highlight — stretch & snap

Both radiogroups (Day/Night/Auto and the Day phase row) paint the selection with one SVG capsule inside the track instead of a per-segment fill. On a change the leading edge leaves first; the trailing edge holds for the lag, so the capsule spans both segments and then contracts onto the target with no overshoot. The edges are retargeted from the shape's current position, so a fast flip never restarts from zero and a second selection mid-flight stays the only destination. The layer is exactly the track box, so nothing paints outside it.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Selection moves, leading edge | highlight path `d` | 180ms (`--duration-short-6`) | 0 | ease-out cubic, `1-(1-t)^3` | current edge → destination edge |
| Selection moves, trailing edge | highlight path `d` | 220ms (`--duration-short-7`) | 120ms (`--duration-short-2`) | ease-out quint, `1-(1-t)^5` | current edge → destination edge |
| Selection moves (Day phase row) | same as above | 180ms (`--duration-short-6`) / 220ms (`--duration-short-7`) | 0 / 120ms (`--duration-short-2`) | same | current edge → destination edge |
| Hover moves between segments | hover path `d` | 180ms (`--duration-short-6`) / 220ms (`--duration-short-7`) | 0 / 120ms (`--duration-short-2`) | same | previous hover edge → hovered segment |
| Hover pill appears | hover layer `opacity` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 0 → 0.55 |
| Hover pill leaves | hover layer `opacity` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 0.55 → 0 |
| Flight clock origin | highlight path `d` | — | — | — | starts on the first painted frame, not on the click |
| Theme switch in flight | track `view-transition-name` | for the crossfade's length | 0 | — | none → `theme-mode-track` / `theme-phase-row` (group animation `none`, old image dropped, new image live) |
| Selection enters, reduced motion | fill `background-color` | 120ms (`--duration-short-2`) | 0 | `ease-out` (`--ease-decelerate`) | transparent → `--toggle-selected` |

The timings are the shipped constants `LEADING_DURATION_MS = 180`, `TRAILING_DURATION_MS = 220` and `TRAILING_DELAY_MS = 120`; the rest silhouette is the Figma 34x28 pill at a 6px radius, 2px inside the track. Hover runs the same shape at the documented 0.55 weight and is gated to `(hover: hover) and (pointer: fine)`. Reduced motion hides the layer and keeps the 120ms (`--duration-short-2`) fill crossfade.

The flight is timed from the first frame that actually paints (`flight.start ??= now`), not from the click: a theme switch holds rendering while the page snapshots, so a clock started on the click would spend most of the 180 / 120 + 220ms there and the first visible frame would land near the end state. That keeps the stretch whole on the first frame after the switch.

During a theme switch both tracks are lifted out of the root crossfade with a `view-transition-name` set only while `:root[data-phase-switching]` is present. Their group has no animation and its old image is dropped, so the live picker shows through while the rest of the page fades. The hover metaball is the second capsule inside the same track, so it uses the same clock and is in the same group: a hover stretch started just before a switch keeps going too. The names are removed when the crossfade settles (and a rapid switch hands the attribute to the newest transition), so nothing stays named after a switch.

- `src/components/motion/stretch-flight.ts` — `TRAILING_DELAY_MS = 120`, `LEADING_DURATION_MS = 180`, `TRAILING_DURATION_MS = 220`
- `src/components/motion/stretch-flight.ts` `leadingEase` — leading ease-out cubic, `1-(1-t)^3`
- `src/components/motion/stretch-flight.ts` `trailingEase` — trailing ease-out quint, `1-(1-t)^5`
- `src/components/motion/segment-highlight.tsx` `capsulePath` — the capsule's path (here 34x28, radius 6)
- `src/components/motion/segment-highlight.tsx` `SegmentHighlight` — the two capsules and their rAF loop, shared with the List / Grid switch ([segment-highlight.md](./segment-highlight.md))
- `src/components/motion/stretch-flight.ts` `sampleStretchFlight` — `flight.start ??= now`, the first painted frame
- `src/components/theme/theme-toggle.css` — tracks named only under `:root[data-phase-switching]`
- `src/components/theme/theme-toggle.css` `::view-transition-group(theme-mode-track)` — group animation `none`, old image dropped, new image live
- `src/components/motion/segment-highlight.css` `.shape-layer` — clipped track-sized highlight layer, hidden under reduced motion
- `src/components/motion/segment-highlight.css` `.shape-layer--hover` — hover layer opacity and 0.55
- `src/components/theme/theme-toggle.css` `.segment` — reduced-motion fill crossfade

## Nav hover (Glide)

The home nav's three labels (Work, Play, About) share one capsule instead of each carrying its own hover fill. The run sits to the right of the orb head, which the capsule never reaches. The nav keeps the selection highlight's stretch & snap shape but not its implementation: it is a state-driven pair of springs (below), not the toggle's fixed-duration flight, because a pointer can retarget it faster than a flight can finish. The toggle's own 180 / 120 + 220 motion is unchanged.

The capsule is two edges, each its own damped spring (`src/components/home/glide-spring.ts`). A move only changes where the springs are heading, so both edges keep their current position **and** velocity: the pill can be redirected mid-flight the way a CSS transition retargets, instead of replaying a flight from a stored start. Nothing snaps while the pointer is inside the run, and `data-visible` (the "pointer is in the run" state) is never removed by a move.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Hover moves, leading edge | capsule `clip-path` | ~185ms to rest | 0 | spring `k=1100`, `ζ=0.9` | current edge → target edge |
| Hover moves, trailing edge | capsule `clip-path` | ~205ms to rest | 100ms (`--duration-short-1`) from rest | spring `k=900`, `ζ=0.9` | current edge → target edge |
| Hover moves mid-flight | both edges | remaining spring travel | not re-armed | same springs, new target | current edge and velocity → new target edge |
| Reversing mid-flight | both edges | as above | 0 | same springs, roles swap | current edge and velocity → target edge |
| First item entered | capsule layer `opacity` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 0 → 0.55, placed on the item with no travel |
| Pointer leaves the run | capsule layer `opacity` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 0.55 → 0 |
| Move across `data-glide-break` | capsule layer `opacity` | 150ms (`--duration-short-3`) out, 150ms (`--duration-short-3`) in | 0 | `ease-out` (`--ease-decelerate`) | fades out where it is, re-places while blank, fades back in |
| Item hovered | item `color` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | `on-surface-variant` → `on-surface` |
| Item pressed | `scale` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 1 → 0.96 |
| Hover enters, reduced motion | item fill `background-color` | 120ms (`--duration-short-2`) | 0 | `ease-out` (`--ease-decelerate`) | transparent → neutral hover fill at 55% |

Spring constants, from `glide-spring.ts`: `GLIDE_LEAD_SPRING = { stiffness: 1100, dampingRatio: 0.9 }`, `GLIDE_TRAIL_SPRING = { stiffness: 900, dampingRatio: 0.9 }`. The runner steps them by the frame's `dt`, clamped to `GLIDE_MAX_STEP_S = 1/30`, and treats an edge as at rest under `GLIDE_REST_PX = 0.4` and `GLIDE_REST_VELOCITY = 12` px/s, then stops the rAF loop. The step is the closed-form solution of the oscillator, so the path does not depend on how the interval is split.

The leading edge is whichever edge points the way the pill is travelling and gets the stiff spring; the trailing edge gets the soft one. A move from rest also holds the trailing edge for `TRAIL_HOLD_MS = 100` so the capsule stretches out of the old item before it closes. The hold is never re-armed by a retarget and is dropped when the direction reverses, so a fast sweep can never freeze the trail. Measured against the toggle's curve, a single move still peaks at the same width within a couple of pixels and settles by ~300ms.

`data-glide-break` cuts the run: the capsule never stretches across the divider, so a move across it sets `data-fading` (fade out in place), re-places while blank and fades back in. `data-visible` is not touched by that, so the trace still reads "in the run" throughout. A retarget during the fade only updates the pending destination — the timer is never restarted — so a sweep cannot leave the capsule hidden; a pointer that leaves during the fade cancels the re-place.

A frame writes one property: the capsule keeps the run's width and carries the pill as a `clip-path` inset, so the edges move independently while no width or other layout property changes. At rest the pill is the hovered item's box at the `--radius-md` token, filled with a neutral 5% mix of the ink into `--surface-container` (`color-mix(in oklab, var(--on-surface) 5%, var(--surface-container))`) and revealed at the original `0.55` weight. Hover is gated to `(hover: hover) and (pointer: fine)`, focus is a 2px `primary` ring on the item, and Work carries `aria-current="page"` on `/work` only (the home page keeps the plain resting style). Reduced motion hides the capsule: the hovered item carries the same fill at 55% alpha and crossfades it in 120ms (`--duration-short-2`) with no travel, so the state change survives without the movement.

- `src/components/home/glide-spring.ts` `GLIDE_LEAD_SPRING` — lead spring `k=1100`, `ζ=0.9`
- `src/components/home/glide-spring.ts` `GLIDE_TRAIL_SPRING` — trail spring `k=900`, `ζ=0.9`
- `src/components/home/glide-spring.ts` `GLIDE_MAX_STEP_S` — frame clamp `1/30`
- `src/components/home/glide-spring.ts` `GLIDE_REST_PX` — rest thresholds
- `src/components/home/glide-spring.ts` `stepEdge` — closed-form edge step (retarget keeps `v0`)
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — break fade, matched to the CSS 150ms (`--duration-short-3`)
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — `TRAIL_HOLD_MS = 100`
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — the one capsule runner shared by every item
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — `data-glide-break` detection
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — the only snap paths: entry and break re-place
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — per-frame spring step and `clip-path` write
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — break: fade out, re-place, fade in; timer never restarted
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — pointer left the run: fade out, keep the edges
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — real entry: place, no travel
- `src/components/home/glide-capsule.tsx` `GlideCapsule` — direction, hold arming, reversal
- `src/components/home/nav-items.tsx` `NavItems` — the item run: the three labels
- `src/components/home/nav-items.css` — press `scale: 0.96`, 150ms (`--duration-short-3`) `ease-out` (`--ease-decelerate`)
- `src/components/home/nav-items.css` `.nav-glide` — the capsule, filled with `--nav-hover-fill` (color.md)
- `src/components/home/nav-items.css` `.nav-glide[data-visible]` — hover reveal at the 0.55 weight
- `src/components/home/nav-items.css` — `data-fading` blanks the capsule for a break
- `src/components/home/nav-items.css` — glyph tooltip, 300ms (`--duration-medium-5`) delay
- `src/components/home/nav-items.css` `@media (prefers-reduced-motion: reduce)` `.nav-glide` — reduced-motion capsule hide
- `src/components/home/nav-items.css` `.nav-item:hover` — reduced-motion hover fill crossfade

## Nav orb gaze

The orb's two matte eyes look toward a fine pointer. The pair moves as one so the face keeps its spacing; each bar is still the 3.4 × 8 the Figma head ships. The eye container's `transform` is the home's own closed-form `glide-spring` oscillator, not Motion: the nav lives in the root layout, and PR #41 keeps Motion out of every route's first-load JS. The approved Motion tuning (k=340, c=26, m=0.6) converts to the unit-mass spring `ω² = 340/0.6`, `ζ = 26/(2√(340·0.6)) ≈ 0.91`, slightly underdamped, so a retarget keeps its velocity and the face never snaps. Travel is capped at 4.5 × 2.8px at the 36px size and scales with the head; the offset is the pointer direction times `min(distance / 60px, 1)`, so the eyes rest when the pointer is on the head and reach a full look at the tuned 60px reach. The dev harness at `/dev/proto/orb-eyes` exposes strength and reach; its 4× head uses the same component.

| Trigger | Property | Timing | Easing | From → to |
| --- | --- | --- | --- | --- |
| Fine pointer moves | eye-pair `transform` | closed-form spring `ω²=566.7`, `ζ=0.91` | spring | current offset → direction × `min(distance / 60, 1)` × 4.5 / 2.8px |
| Pointer on the head | same | same spring | spring | current → 0, 0 |
| Real pointer leave or window blur | same | same spring | spring | current → 0, 0 |
| Theme crossfade's synthetic leave | — | held | — | aim stays |
| Hover or keyboard focus on the orb | eye bar `transform` + `border-radius` | 200ms (`--duration-short-9`) | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | `3.4 × 8` bar → `6.7 × 4.5` dome |
| Reduced motion or coarse pointer | — | no listener | — | held at 0, 0 |

The face smiles on hover or keyboard focus. Each eye stays one element, so the bar bends into the dome the Figma face uses instead of a bar fading out under an arc fading in: `scale` does the squash and the spread, `border-radius` turns the pill's caps into the arch and its round lower corners, and a 0.5px lift lands the dome on the pixels the old arc occupied. Both are transitions, so a hover-out mid-morph reverses from where the shape is. Reduced motion snaps the shape, and the hover branch is fine-pointer only.

The eyes are decorative (`aria-hidden`); the Home link keeps its name and 44px target. The effect is gated to `(hover: hover) and (pointer: fine)` and `prefers-reduced-motion: no-preference`, and both queries are watched live. A theme crossfade disables hit tests for its length and reports a `pointerleave`; `isPhaseSwitching()` distinguishes it from a real leave, the same guard `NavItems` uses for its hover state. Scroll and resize re-aim at the last pointer so the gaze stays attached when the head moves.

- `src/components/home/gaze-orb.tsx` `LOOK_X` — travel, 60px reach, converted spring
- `src/components/home/gaze-orb.tsx` `GazeOrb` — closed-form eye-pair spring and aim
- `src/components/home/gaze-orb.tsx` `GazeOrb` — theme-crossfade leave guard
- `src/components/home/gaze-orb.tsx` `GazeOrb` — fine-pointer / reduced-motion gates
- `src/components/home/gaze-orb.tsx` `GazeOrb` — the head and the moving eye pair
- `src/components/home/nav-items.css` — the hover/focus eye morph (`transform`, `border-radius`)
- `src/components/home/glide-spring.ts` `stepEdge` — the shared closed-form spring step
- `src/components/home/home-nav.tsx` `HomeNav` — the shipped nav mounts the gaze orb
- `src/components/home/gaze-orb.test.tsx` — aim, crossfade guard, reduced motion, coarse pointer, no Motion import
- `src/components/home/home-nav.test.tsx` — the fine-pointer integration test

## Home card hover ring

Every ring host (the home cards, the carousel columns, the nav bar) is one surface: a frame, the glow inside it, and the fill. Growth animates the layers' layout `inset`, not a `clip-path` or a `transform`. At rest the fill is the Figma card box and the frame is one pixel larger and transparent. On hover or focus the fill grows to (grow − 1px) and the frame to grow, so the 1px edge keeps its width while the fill grows 2.5px x / 5px y into the gutters (`--hover-grow-x`, `--hover-grow-y`; the frame edge is 1px more, `--ring-grow-x` 3.5px, `--ring-grow-y` 6px). A carousel card's media grows with its fill and covers it, so the picture itself scales too: 1.024 on a 416px side card, 1.007 on the main one. The growth, its length and its curve are the shared `--hover-grow-*` tokens (motion-tokens.md, "Hover growth"), whose two lengths the index grid's tiles use as well.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Card hovered | surface `inset` + `border-radius` | 800ms (`--duration-long-3`, `--ring-grow`) | 0 | `cubic-bezier(0.165, 0.84, 0.44, 1)` (`--ease-spring-grow`) | `0` → `-(grow − 1px)`, radius 12 → 11 |
| Card hovered | frame `inset` | 800ms (`--duration-long-3`, `--ring-grow`) | 0 | `cubic-bezier(0.165, 0.84, 0.44, 1)` (`--ease-spring-grow`) | `-1px` → `-grow` |
| Card hovered | frame `opacity` | 100ms (`--duration-short-1`) | 0 | `linear` (`--ease-linear`) | 0 → 1 |
| Pointer leaves | surface + frame `inset` | 800ms (`--duration-long-3`, `--ring-grow`) | 0 | `cubic-bezier(0.165, 0.84, 0.44, 1)` (`--ease-spring-grow`) | back to rest |
| Pointer leaves | frame `opacity` | 100ms (`--duration-short-1`) | 0 | `linear` (`--ease-linear`) | 1 → 0 |
| Keyboard focus | same as hover | same | same | same | the focused card grows too |

Why `inset`: clip-path and transform edges are antialiased at fractional positions, so mid-grow the 1px ring straddled two device pixels (about 2px wide for most of the 800ms) and then settled to one crisp pixel when the animation ended. Layout edges are pixel-snapped and the frame and fill always differ by exactly 1px, so the ring is one pixel at every frame. Measured at DSF 1 on the nav bar, a carousel column and the featured card, day and night: two-pixel rows at 100ms to 400ms before, one pixel at every sample after.

Cost (headless Chromium trace of one 1440x900 hover, three runs): layout 0.7 to 1.1ms over 4 to 6 layouts (the transform version ran none); the featured card's `RasterTask` was 37 to 69ms over 124 to 168 tasks against 14 to 46ms over 48 to 57 for the transform version; the nav bar was about the same either way. Headless software rendering ran every frame near 150ms in both versions, so dropped frames could not be compared; check a real-GPU Chrome trace. The ring-follow glow variables (`ring-pointer.tsx`) still own the style recalc.

> **Note for performance audits (2026-11-21).** The extra layout and raster work is the price of a 1px edge that stays sharp, and was accepted on purpose. Do not switch the grow back to `transform: scale` or an animated `clip-path` to save paint: the 2026-11-16 perf pass (`7fcb219`) moved the featured card to `scale`, and that (plus the older clip-path grow on every other host) is what made the ring "light up, then thin" on hover. Fixed in PR #94. A cheaper approach is welcome only if it keeps the edge exactly 1 device pixel on every frame. Verify by sampling the top edge at 100/200/400/800ms in day and night, at DSF 1 and 2. Still open: a real-GPU Chrome trace to confirm no dropped frames.

Reduced motion is unchanged: the reduced path above reveals the ring inside the card with no growth.

- `src/components/home/ring-hover.css` — `.ring-frame`, `.ring-surface` rest geometry and the `inset` transitions; hover, focus and reduced-motion rules
- `src/components/home/home-cards.tsx` — `.ring-card` is now only a marker on the featured card
- `src/components/home/ring-pointer.tsx` `HOST` — the glow's pointer-follow variables

## Day phase row entrance — "Stagger + icons"

The row is a 4-segment track (Clock · Dawn · Midday · Dusk) above the toggle on the homepage and below it in the drawer. It scales out of the toggle's nearest corner (bottom right when it sits above, top right when it hangs below), then the segments fade and rise left to right, then each icon settles 60ms after its own segment.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Row opens | `opacity` | 400ms (`--duration-long-1`) | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | 0 → 1 |
| Row opens | `transform` | 400ms (`--duration-long-1`) | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | `scale(0.96)` → `none`, origin bottom right (top right in the drawer) |
| Row opens | `visibility` | 0 | 0 | — | hidden → visible |
| Row closes | `opacity` | 240ms (`--duration-medium-1`) | 0 | `ease-in` (`--ease-accelerate`) | 1 → 0 |
| Row closes | `transform` | 240ms (`--duration-medium-1`) | 0 | `ease-in` (`--ease-accelerate`) | `none` → `scale(0.96)` |
| Row closes | `visibility` | 0 | 240ms (`--duration-medium-1`) | — | visible → hidden after the fade |
| Segment 1 (Clock) | `opacity`, `translate` | 360ms (`--duration-medium-7`) | 120ms (`--duration-short-2`) | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | 0 / `0 3px` → 1 / `0 0` |
| Segment 2 (Dawn) | `opacity`, `translate` | 360ms (`--duration-medium-7`) | 170ms (`--duration-short-5`) | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | 0 / `0 3px` → 1 / `0 0` |
| Segment 3 (Midday) | `opacity`, `translate` | 360ms (`--duration-medium-7`) | 220ms (`--duration-short-7`) | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | 0 / `0 3px` → 1 / `0 0` |
| Segment 4 (Dusk) | `opacity`, `translate` | 360ms (`--duration-medium-7`) | 270ms (`--duration-medium-3`) | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | 0 / `0 3px` → 1 / `0 0` |
| Row closes | segment `opacity`, `translate` | 240ms (`--duration-medium-1`) | 0 | `ease-in` (`--ease-accelerate`) | 1 / `0 0` → 0 / `0 3px` |

The enter/exit durations are read from `--phase-row-exit-ms` so the component and the CSS cannot drift. While the row is open the nav is raised to `z-index: 2`, held through the 240ms (`--duration-medium-1`) exit.

- `src/components/theme/theme-toggle.css` — registered `--phase-row-exit-ms` (240)
- `src/components/theme/theme-toggle.css` `.phase-row` — closed rest pose `scale(0.96)`, origin bottom right
- `src/components/nav/nav-dock.css` `.wd-nav-dock[data-nav-state="reader"] .phase-row` — the drawer's row hangs below, so it grows from its top corner
- `src/components/theme/theme-toggle.css` — `--phase-enter-delay`, raised to the crossfade duration during a theme change
- `src/components/theme/theme-toggle.css` — 400ms (`--duration-long-1`) enter transition, delayed by `--phase-enter-delay`
- `src/components/theme/theme-toggle.css` — 240ms (`--duration-medium-1`) `ease-in` (`--ease-accelerate`) exit, visibility delayed by the exit
- `src/components/theme/theme-toggle.css` — 360ms (`--duration-medium-7`) segment fade/rise
- `src/components/theme/theme-toggle.css` — stagger 120 / 170 / 220 / 270ms (`--duration-short-2` / `--duration-short-5` / `--duration-short-7` / `--duration-medium-3`)
- `src/components/theme/theme-toggle.css` `@media (prefers-reduced-motion: no-preference)` — segment closed pose `0 3px`
- `src/components/theme/theme-toggle.css` `.ring-host:has()` — nav raise while open or exiting
- `src/components/theme/theme-toggle.tsx` — `PHASE_ROW_EXIT_MS = 240` fallback
- `src/components/theme/theme-toggle.tsx` `ThemeToggle` — exit fallback timer, exit + 50ms

## Icon settle

Every phase icon arrives from an offset pose: the icon box grows from `scale(0.745)` while its rays, hands or sun swing or lift into place. The settle is 600ms (`--duration-long-2`) with a small overshoot.

| Glyph | Part | Pose it settles from |
| --- | --- | --- |
| `day` — Midday | rays | `rotate(-76.5deg)` |
| `day` — Midday | icon box | `scale(0.745)` |
| `dayclock` — the row's Clock | rays and hands | `rotate(-76.5deg)` / `rotate(-102deg)` |
| Dawn | sun | `translateY(6.8px)` (rises from below the horizon) |
| Dawn | icon box | `scale(0.745)` |
| Dusk | sun and rays | `translateY(-6.8px)` (sinks from above the horizon) |
| Dusk | icon box | `scale(0.745)` |

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Row opens, segment 1 | `transform` | 600ms (`--duration-long-2`) | 180ms (`--duration-short-6`) | `cubic-bezier(0.34, 1.3, 0.64, 1)` (`--ease-spring`) | pose → `none` |
| Row opens, segment 2 | `transform` | 600ms (`--duration-long-2`) | 230ms (`--duration-short-8`) | `cubic-bezier(0.34, 1.3, 0.64, 1)` (`--ease-spring`) | pose → `none` |
| Row opens, segment 3 | `transform` | 600ms (`--duration-long-2`) | 280ms (`--duration-medium-4`) | `cubic-bezier(0.34, 1.3, 0.64, 1)` (`--ease-spring`) | pose → `none` |
| Row opens, segment 4 | `transform` | 600ms (`--duration-long-2`) | 330ms (`--duration-medium-6`) | `cubic-bezier(0.34, 1.3, 0.64, 1)` (`--ease-spring`) | pose → `none` |
| Icon hovered (row already open) | `transform` | 600ms (`--duration-long-2`) | 0 | `cubic-bezier(0.34, 1.3, 0.64, 1)` (`--ease-spring`) | current or pose → `none`, plays once |

Icon delays are the segment delay + 60ms (120→180, 170→230, 220→280, 270→330). Hover (except Night and Auto, see Night and Auto hover) replays the settle through the Web Animations API with `fill: none`, so it always ends at rest; if the animation is already mid-flight the current computed transform becomes the start. The entering flag is held for 990ms (330ms (`--duration-medium-6`) last delay + 600ms (`--duration-long-2`) settle + 60ms) to keep the entrance's CSS transitions declared; a hover is skipped only while that icon's own settle is still running, so an icon that has landed replays its settle even inside that window.

- `src/components/theme/theme-toggle.tsx` — settle duration 600ms (`--duration-long-2`) and `cubic-bezier(0.34, 1.3, 0.64, 1)` (`--ease-spring`)
- `src/components/theme/theme-toggle.tsx` `ICON_SCALE_POSE` — `scale(0.745)` pose
- `src/components/theme/theme-toggle.tsx` `ICON_HOVER_POSES` — hover poses per glyph, including Night `rotate(-40deg)`
- `src/components/theme/theme-toggle.tsx` `settleFrom` — WAAPI `animate()` call, `fill: "none"`
- `src/components/theme/theme-toggle.tsx` `SegmentTrack` — hover skip while entering or under reduced motion
- `src/components/theme/theme-toggle.tsx` — `ROW_ENTER_SETTLE_MS = 990`
- `src/components/theme/theme-toggle.css` `@media (prefers-reduced-motion: no-preference)` — entrance poses only under `prefers-reduced-motion: no-preference`
- `src/components/theme/theme-toggle.css` `[data-rays]` — rays `rotate(-76.5deg)`
- `src/components/theme/theme-toggle.css` `[data-hands]` — hands `rotate(-102deg)`
- `src/components/theme/theme-toggle.css` `[data-sun]` — dawn sun `translateY(6.8px)`
- `src/components/theme/theme-toggle.css` `[data-rays]` — dusk sun and rays `translateY(-6.8px)`
- `src/components/theme/theme-toggle.css` `.phase-row[data-visible="false"]:not([data-exiting="true"]) [data-glyph]` — icon box `scale(0.745)`
- `src/components/theme/theme-toggle.css` — 600ms (`--duration-long-2`) settle transition, first segment
- `src/components/theme/theme-toggle.css` — 600ms (`--duration-long-2`) settle transition, last segment

## Night and Auto hover

Approved by Dat (pf-5lp.22; the moon's spring settle landed at `5052857`). Replaces the WAAPI settle for the moon and the clock in the Day / Night / Auto track. Transform only. Gated on `(hover: hover) and (pointer: fine)` and `prefers-reduced-motion: no-preference`; otherwise no motion. Both play to completion like the sun's settle: leaving does not cut them short and there is no hover-out animation. (The previous version, with a 240ms reset on hover-out, is commit d0c2ce5.) Re-entering while it runs restarts from the current pose, as the sun's settle does.

| Part | Duration | Easing | Pose |
| --- | --- | --- | --- |
| Minute hand | 600ms (`--duration-long-2`) | `--ease-spring` | 0 to `rotate(360deg)`, WAAPI |
| Hour hand | none | none | stays still (the 30deg advance-and-return was removed at Dat's request, 2026-12-01) |
| Moon | 600ms (`--duration-long-2`), one animation | exit `cubic-bezier(0.4, 0, 1, 1)` (`--ease-exit-in`) over the first 30% (180ms), entry `--ease-spring` over the rest (420ms) | orbit about (8px, 53px); the moon counter-rotates |

Moon: orbit radius 45, so the 34x28 segment shows only the top slice (about 10 to 1 o'clock), clipped by an SVG clipPath (34x28, rx 6) on the glyph, not overflow, so the focus ring and tooltip are untouched. One WAAPI animation of 600ms with the hidden part of the turn cut out: 0 to +33deg (clipped on the right) at the 30% offset, an instant jump to -33deg (clipped on the left, same offset), then to 0 on `--ease-spring`, so the settle into centre feels like the sun, the clock and the phase icons. The spring overshoots about 1deg (under 1px) past centre and returns, inside the clip. An earlier version used 800ms ease-in-out slices (about 350ms total); Dat found it felt different from the other icons.

- `src/components/theme/theme-toggle.tsx` — `playMoonOrbit`, `playClockSweep`
- `src/components/theme/theme-toggle.css` `.segment [data-glyph] [data-orbit]` — origins

## Row close

The row belongs to Day. It closes 100ms (`--duration-short-1`) after the pointer leaves the region formed by Day, the 4px gap bridge and the row itself, so travel between toggle and row never closes it.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Pointer leaves Day + bridge + row | close timer | 100ms (`--duration-short-1`) | 0 | — | scheduled → row exit starts |
| Keyboard focus inside the row | close timer | — | — | — | cancelled while focus stays inside |
| Escape | row | — | — | — | closes immediately, focus returns to Day |
| Leaving Day mode | row | — | — | — | closes immediately, no linger |

- `src/components/theme/theme-toggle.tsx` — `PHASE_ROW_CLOSE_DELAY_MS = 100`
- `src/components/theme/theme-toggle.tsx` `ThemeToggle` — the close timer
- `src/components/theme/theme-toggle.tsx` `ThemeToggle` — keyboard focus holds the row open
- `src/components/theme/theme-toggle.tsx` `ThemeToggle` — hover region enter/leave
- `src/components/theme/theme-toggle.tsx` `ThemeToggle` — the gap bridge that keeps the region continuous

## Work drawer — panel and backdrop

The intercepted reader is one fixed panel over the live homepage. **It rises from below the viewport** (pf-3x9.124, approved by Dat 2026-12-14, timing B), carrying the nav: whatever opens it (a homepage card, the capsule, any in-page link) the panel starts fully below the viewport, opaque, at scale 0.97 (raised to at most 0.98 where the nav is nearly as wide as the panel, so the nav never overhangs it), and rises to rest in `--duration-long-4` on `--ease-emphasized-decelerate` while it grows to 1 on the same clock. The nav waits at home until the panel's top reaches its row, then rides the panel's edge up (the panel's `y` is the nav's one clock, `nav-dock.tsx startCarry`). The home cards fade out on the same timing. Every close, browser Back included, is the same move reversed (300ms, `ease`), from the live pose. A clicked card stays where it is under the scrim. Only `transform`, `scale`, `translate`, border radius (counter-scaled, so the corner stays at the rest radius) and `opacity` animate. One primitive, `rise.ts`; timing comes from the two tokens at run time. The panel stays opaque all the way down: a desktop close has no landing dissolve. Below 768, and on a page with no home row for the nav, the panel opens out of the nav's Work capsule and closes back into it instead; on a phone the nav is the bottom dock and stands still.

This section is the one description of the open and the close. Other sections and the specs link here; do not restate the numbers.

**Archived: capsule open.** The earlier open, the panel growing out of the nav's Work capsule (`flyOpen` in `use-morph.ts`, `startCarry` in `nav-dock.tsx`, `CAROUSEL_OPEN_S` = 900ms on `CAROUSEL_EASE` = `cubic-bezier(0.25, 0.8, 0.25, 1)`, closing in 300ms back into the capsule's home rect), is kept at git tag and branch `archive/drawer-capsule-open` (the `main` commit before the rise shipped, 3c6c1ea). To bring it back: `git diff archive/drawer-capsule-open -- src/components/work src/components/nav` shows what changed; restore with `git checkout archive/drawer-capsule-open -- src/components/work/use-morph.ts src/components/work/close-choreography.ts src/components/nav/nav-dock.tsx src/components/work/drawer-shell.tsx`, delete `rise.ts` and its test, and re-run tsc and vitest. The capsule flight still exists in `use-morph.ts` as the fallback for a page with no home row for the nav.

A new way into or out of the drawer gets this for free: the open runs through `flyOpen`, every close through `close-choreography.ts` (see "Work drawer — one close choreography"). Do not pick an origin per trigger.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Any open (768+) | panel `transform` (y), `scale`, `translate`, `border-radius`; nav `transform`; home cards `opacity` | `--duration-long-4` (1000ms) | 0 | `--ease-emphasized-decelerate` (`0.23, 1, 0.32, 1`) | panel just below the viewport at scale 0.97 → rest at 1; cards 1 → 0; nav carried from the panel's top reaching its row |
| Content reveal, text study (`/work`, `/play`) and About | `data-reveal` flips to `on` | 0 | 0 | — | in the same commit as the flight, so the content and the panel share a first frame (`wd-enter-with-panel`, motion-tokens.md "With-panel entrance") |
| Content reveal, index pages and the canvas study | `data-reveal` flips to `on` | duration − 300ms (`REVEAL_LEAD_S`) | 0 | — | on a Web Animation clock beside the flight, so the speed slider scales it with the flight |
| Any close (768+) | panel `transform` (y), `scale`; nav `transform`; home cards `opacity` | `DRAWER_CLOSE_S` (300ms) | `CLOSE.leadMs` (100ms) | `DRAWER_CLOSE_EASE` (CSS `ease`) | current pose → below the viewport at the start scale; nav carried home; cards 0 → 1 |
| Close into the capsule (under 768, or no home row for the nav) | panel `transform` (FLIP) | 300ms | 100ms | `ease` | current pose → the nav's Work capsule |
| Same close, landing | panel `opacity` | 110ms (`CLOSE.dissolveMs`) | over the flight's last 110ms | `ease-out` | 1 → 0 |
| Close with no capsule on screen either | panel `opacity`, `scale` | 300ms | 100ms | `ease` | 1 → 0, `CLOSE_SCALE` (0.95) about the visible centre |
| Any open (under 768) | panel FLIP out of the nav's Work capsule; nav `transform` | `--wd-open-duration` (360ms, `entrance.css`; was 900ms) | 0 | `CAROUSEL_EASE` | capsule box → rest; content released at 60ms (pf-h2p.35), or with the panel on a text study and About. A landscape phone keeps the rise, on the same 360ms |
| Close interrupts the open | panel `transform` | 300ms | 0 | `ease` | retargeted from the live pose, never from zero |
| Study → study | panel, shadow, backdrop, nav | 0 | — | — | stay put; only the article swaps (see "Work drawer — study hand-off") |
| Resize mid-open | panel | — | — | — | completes the flight |
| Backdrop in | `opacity` | 320ms | 0 | `ease-out` (`--wd-backdrop-in`) | 0 → 1 (0.4 black; 0.62 in Night) |
| Backdrop out | `opacity` | 300ms | 0 | `ease` (`--wd-backdrop-out`) | live value → 0 |
| Desktop shadow on close (768+) | panel `box-shadow` | 300ms | 0 | `ease` | panel elevation → the flat `--shadow-card` |
| Opened or closed, reduced motion | panel `opacity` | `CLOSE.fadeS` (120ms) | 0 | `ease-out` | 0 → 1 / 1 → 0, `transform: none` |

**Measuring the capsule.** While the drawer is open the nav sits in the drawer's row, and between 768 and 1279 that row differs from home in x, width and zoom. `capsuleBox` therefore measures a hidden copy of the dock in its home state, never an offset from the live rect. The drawer's zoom is read from the layer that is on screen: during a Back exit the live layer is already hidden and measures 0 wide, so the exit's copy is the one to read (`drawerBox`). A direct load rests open with no flight and closes the same way.

The capsule open's curve is the home carousel's step, read from its source rather than written down; the close is Stripe's dialog close, which Dat picked on 2026-11-20. Browser Back plays the same close on a cloned layer through the Navigation API; without the API (Firefox) Back has no reverse flight and the route simply changes.

- `src/components/work/carousel-step.ts` — `CAROUSEL_OPEN_S`, `CAROUSEL_EASE`, `DRAWER_CLOSE_S`, `DRAWER_CLOSE_EASE`
- `src/components/work/rise.ts` — the rise primitive: `riseTiming`, `riseOffset`, `riseStartScale`, `startGrow`, `riseFlight`, `fadeCards`
- `src/components/work/use-morph.ts` — `flyOpen` (the open, rise branch first), `capsuleBox` and `drawerBox` (the origin), `originBox` (the landing), `playBackExit`
- `src/components/work/close-choreography.ts` — `CLOSE`
- `src/components/work/morph.ts` — `flipFrom`, `CLOSE_SCALE`
- `src/components/work/drawer-shell.css` — the backdrop and content tokens, the shadow crossfade

## Landscape nav auto-hide

On a landscape phone the bottom dock leaves while reading down and returns on the way up (pf-h2p.36;
the rules are in responsive.md, "Nav position").

| Part | Property | Duration | Easing | Values |
| --- | --- | --- | --- | --- |
| Dock, out and in | `translate` | `--duration-medium-4` (280ms) | `--ease-emphasized-standard` | 0 to past the screen edge plus 16px of shadow |
| Drawer blur zone | `opacity` | `--duration-medium-4` | `--ease-default` | 1 to 0 |
| Reduced motion | dock `opacity` | `--duration-short-2` (120ms) | `--ease-linear` | 1 to 0, no travel |

A CSS transition, so a change of direction turns round from the live position. It uses `translate`, not
`transform`, which belongs to the drawer flight.

- `src/components/nav/nav-dock.css`: the motion
- `src/components/nav/nav-autohide.ts`: `AUTOHIDE` thresholds, `stepAutohide`

## Work drawer — nav dock

On a phone (`mq.phoneNav`) none of this section runs: the dock is in one place in both states, so it
neither flies nor fades. From 768 on its side the drawer still rises, and the dock stands still over it.

The one nav lives in the root layout and never remounts. The panel carries it both ways, on the panel's own
clock ("Work drawer — panel and backdrop"): it has no timing of its own while carried (`startCarry`).

Home is CSS geometry, generated per home frame (`home-frames.ts`: zoom, top, `--home-dock-left`, `--home-dock-width`) and corrected at runtime against `[data-nav-slot]` when it drifts by more than 0.5px. The reader position is `--fit * (--wd-panel-inset + --wd-nav-inset)` from the viewport top: 44px at a fit of 1.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Drawer opened or closed | dock `transform` | the panel's | the panel's | the panel's | home row ↔ reader row, riding the panel's top edge |
| Reduced motion, or a route change with no flight | dock `opacity` | 60ms out + 60ms in | 0 | `ease-out` | 1 → 0 → 1, no transform |
| Study → study | dock | 0 | 0 | — | stays at the reader position |
| Resize mid-flight | dock | — | — | — | lands the move |
| Home rest, drifted | dock `top` | 0 | — | — | slot top when the CSS is off by > 0.5px |
| Restore with no drawer | dock `transform` | 480ms open / 300ms close | 0 | `cubic-bezier(0.32, 0.72, 0, 1)` / `ease-in` | its own default, for the moves no panel drives (see `morph.ts`) |

- `src/components/nav/nav-dock.tsx` `NavDock` — the timing the drawer hands over, used for every drawer flight
- `src/components/nav/nav-dock.tsx` `FADE_S` — 60ms half of the reduced-motion crossfade
- `src/components/nav/nav-dock.tsx` `NavDock` — the `translateY` flight, measured from the live rect
- `src/components/nav/nav-dock.tsx` `NavDock` — resize lands the flight
- `src/components/nav/nav-dock.tsx` `NavDock` — 0.5px slot-drift correction
- `src/components/work/morph.ts` `MORPH_EASE` — the nav's own default, used only with no drawer behind it
- `src/components/nav/nav-dock.css` `.wd-nav-dock` — home geometry
- `src/components/nav/nav-dock.css` `.wd-nav-dock[data-nav-state="reader"]` — reader top `panel inset + nav inset`

## Work drawer — content entrance

**No study cascades.** On a text study, under `/work` or `/play`, and on About, every block on screen starts on the first frame of the panel's rise, with no lead or beat; the blocks below the fold follow the scroll instead ("Reveal on scroll"). The procedure is "With-panel entrance" in motion-tokens.md (Dat, 2026-12-24, pf-3x9.150, pf-3x9.160). Only the index rows still run on a beat ("Entrance stagger" there).

**Phones** run the same entrances on shorter values of the same tokens (a study 220ms, an index 440ms in all with 40ms beats, no blur): "Phone entrance" in motion-tokens.md. The numbers below are the desktop's.

Each block rises 10px and fades on 900ms `cubic-bezier(0.25, 0.8, 0.25, 1)` and defocuses from `blur(10px)` (one token, `--wd-defocus`) on the same curve. Body blocks fade from 0.01, not 0, so the opening media or first paragraph counts for LCP.

Nothing holds a study's server markup: a direct load enters from first paint, whenever the bundle comes. A hold that waited for a script used to lose to the running animation, so with late JS a Play study faded in, vanished and came back (pf-3x9.152).

- `src/components/work/entrance.css` — `--wd-enter-ease` and `--wd-enter-blur-ease`, the drawer's curve for both
- `src/components/work/entrance.css` `--wd-enter-duration` — 900ms for both
- `src/components/work/entrance.css` — `--wd-defocus: blur(10px)`, the keyframe's start
- `src/components/work/entrance.css` `:is(.wd-cell .wd-kicker` — two animations, fade then defocus
- `src/components/work/entrance.css` `:is(.wd-intro-title` — the same two, with no delay
- `src/components/work/use-morph.ts` — `REVEAL_LEAD_S = 0.3`, an index page's and the canvas study's release, 300ms before the panel lands
- `src/components/work/use-morph.ts` `releaseMs` — the release: 0 for a with-panel page, else the open less `REVEAL_LEAD_S` (1000 − 300; 360 − 300 on a phone)
- `src/components/work/use-morph.ts` `useDrawerMorph` — a study hand-off starts its entrance from its first frame

## Nav motion blur

Approved in PR #68. A vertical-only blur on the nav dock while it flies between the homepage row and the drawer's row, on drawer enter and exit. It is a layer on top of the flight: timing, easing, distance and resting position are untouched, and the filter is removed at rest.

| Item | Value |
| --- | --- |
| Peak | `PEAK_PX = 4` (`stdDeviation` `0 <px>`, Y only) |
| Strength | `4 × min(1, speed / REFERENCE_SPEED)`, clamped to `4px` at and above the reference speed |
| `REFERENCE_SPEED` | `22` px per 60Hz frame, the nav's speed at half the drawer's travel |
| Speed | the dock's live vertical velocity from `getBoundingClientRect().top` each frame, normalised to 60Hz so 120Hz screens match |
| Off | reduced motion; WebKit (including every iOS browser); the filter is cleared when the flight settles, on unmount, or `250ms` after the handed duration |

- `src/components/nav/nav-motion-blur.tsx` — `PEAK_PX`, `REFERENCE_SPEED`, the per-frame loop

## Work reader — scroll ruler

No page mounts the ruler today (checked 2026-12-24); this is how it enters if one does.

The ruler is chrome beside the article, not part of it: it is a sibling of the scroll column, so the column's own entrance and close fades never covered it. It joins the content cascade instead of riding the phase law: held invisible while the content is pending, then the cascade's next beat, blurred at 8px and resolving as the last paragraph does.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Content released (`reveal`) | ruler `opacity`, `filter` | 900ms | `--wd-ruler-enter-delay`: 80ms on a with-panel page (cap 0), 800ms on any other | `cubic-bezier(0.25, 0.8, 0.25, 1)` | 0 / `blur(8px)` → 1 / `none` |
| Close starts (`closing`) | ruler `opacity`, `filter` | 160ms | 0 | `ease-out` | 1 / `none` → 0 / `blur(8px)` |
| Reveal / closing, reduced motion | `opacity` only | 120ms | 0 | `ease-out` | the same states, `filter: none` |

The strength is its own token, `--wd-ruler-blur: 8px`: Dat chose a strength that visibly smears the ticks at the start, and the article's 10px is for paragraphs. At rest the rule is `filter: none`, not `blur(0)`, so no filtered layer stays promoted — `none` interpolates from the blur as the identity, so the intro still melts. Nothing clips the bleed: the ruler, its frame and the layer are `overflow: visible` with no `contain`, and the fit measure keeps the column 161px clear of the panel's clipped edge at 1280.

The delay is one step after the content's last (capped) beat, so the ruler is the next beat after the content rather than a fade of its own.

Two implementation notes, both measured, both about the frame that starts a fade:

- The reveal change is also the frame that starts the ruler's transitions, so nothing may hold it. The `data-phase` MutationObserver therefore measures on the **next** frame rather than in the mutation's own (a forced layout there held the landing frame ~210ms); the geometry from the mid-morph measure is already right, so the correction is sub-pixel.
- For the same reason the ruler's measure **skips itself while the phase is `closing`**: the content entrance's last blocks are still ending when a close begins, each bubbling `animationend` re-measured, and that forced layout held the fade's first frame (~110ms of a 160ms exit). The next open remounts the reader and measures afresh.

- `src/components/work/reader.css` — `--wd-ruler-blur: 8px`, the ticks' own defocus strength
- `src/components/work/reader.css` — `--wd-ruler-enter-delay: calc((cap + 1) * 80ms)`
- `src/components/work/reader.css` `.wd-expand-layer[data-reveal="pending"] .wd-ruler` — held: transparent and blurred while `pending` or `closing`
- `src/components/work/reader.css` `.wd-expand-layer[data-reveal="on"]:not([data-phase="closing"]) .wd-ruler` — the cascade's next beat: 900ms on the content's curve, settling to `filter: none`
- `src/components/work/reader.css` `.wd-expand-layer[data-reveal="pending"] .wd-ruler` — closing: the 160ms blur-fade
- `src/components/work/reader.css` `@media (prefers-reduced-motion: reduce)` `.wd-ruler` — reduced motion: `filter: none`, opacity only, no delay
- `src/components/work/entrance.css` — `--wd-enter-duration: 900ms`, the beat it shares with the content
- `src/components/work/scroll-ruler.tsx` `ScrollRuler` — the close-time measure skip
- `src/components/work/scroll-ruler.tsx` `ScrollRuler` — the phase measure, deferred one frame

## Work reader — ruler indicator snap

The scroll ruler's bright mark is not a progress bar. It holds a section's tick for as long as that section is being read and snaps to the next one when that heading crosses the reader's 124px landing line. The snap is the theme toggle's stretch & snap, turned upright: same curves, same lag, same retarget rule, no new tokens.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| A heading crosses the landing line | mark leading edge `translateY` | 180ms (`--duration-short-6`) | 0 | ease-out cubic, `1-(1-t)^3` | current edge → the new tick's edge |
| A heading crosses the landing line | mark trailing edge `translateY` | 220ms (`--duration-short-7`) | 120ms (`--duration-short-2`) | ease-out quint, `1-(1-t)^5` | current edge → the new tick's edge |
| A fling crosses several sections | both edges | as above | not re-armed | same curves | current edges → the latest target, once |
| A tick is clicked | both edges | as above | as above | same curves | current edges → the clicked tick, no stepping through the sections between |
| Reduced motion | — | 0 | 0 | — | placed on the target tick in one write |

The mark is one element: its top edge is a `translateY` and its height a `scaleY` from `transform-origin: top center`, so a move is one transform per frame and never a layout change. Both edges are captured from the bar's current position when a new target arrives, so a second crossing mid-flight retargets it instead of restarting from the old tick. Scrolling only sets the section index in React — one render per crossing, never per frame — and the flight is a `requestAnimationFrame` loop that writes the node directly. Above the first crossing the mark rests on the first tick; at the very bottom it takes the last section, whose heading may never reach the line.

- `src/components/work/scroll-ruler.tsx` — the mark's two edges (`edgesFor`)
- `src/components/work/scroll-ruler.tsx` `ScrollRuler` — the flight: curves, lag, retarget from the live edges
- `src/components/work/ruler-model.ts` — `activeTick`, the crossing rule
- `src/components/theme/theme-toggle.tsx` `ICON_SETTLE_DURATION`, `ICON_SETTLE_EASING` — the constants and both eases it reuses

## Work drawer — study hand-off

"Next project" swaps the article, not the drawer. It is a plain link push. `DrawerShell` takes a copy of the outgoing view, fades the copy out over the incoming view, and the incoming view fades in. The panel, its shadow, the backdrop and the nav stay put: no FLIP, no close, no nav flight. The new study starts at its top and plays the drawer's content entrance (see "Work drawer — content entrance"). Back and Forward use the same swap.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Next project | outgoing view copy `opacity` | 160ms | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` | 1 → 0, then the copy is removed; mid-entrance it starts from what the page showed (motion-tokens.md "With-panel entrance") |
| Next project | incoming view `opacity` (`wd-view-in`) | 240ms (`--duration-medium-1`) | 0 | `--ease-emphasized-decelerate` | 0 → 1 |
| Incoming study | panel, shadow, backdrop, nav | 0 | — | — | stay exactly where they are |
| Incoming study | content entrance | 900ms | 0 | `cubic-bezier(0.25, 0.8, 0.25, 1)` | every block on screen at once, the open's own move |
| Back / Forward | route | — | — | — | the previous study, through the same swap |
| Close after a swap | the panel and the nav | — | — | — | like every close ("Work drawer — panel and backdrop") |
| Reduced motion | outgoing copy, then incoming scroll column `opacity` | 160ms, 120ms | 0 | as above, `ease-out` | opacity only, no transform or blur |
| Study → index | leaving study (copy) `opacity`, `transform`, `filter` | 160ms (`--duration-short-4`) | 0 | `ease-in` (`--ease-accelerate`) | 1 / rest / none → 0 / `translateY(7px)` / `blur(8px)`, the index entrance's own offset and blur run backwards; breadcrumb, Esc and Back alike |
| Study → index | index breadcrumb + rows (`wd-enter-fade` + `wd-enter-defocus`) | 800ms | `--work-hold` (160ms, from `data-hold`) + 60ms stagger, 6 beats at most; no lead | `cubic-bezier(0.25, 0.8, 0.25, 1)` | the normal index entrance, held for the study's exit |
| Any section → `/about` | everything on screen (`wd-enter-fade` + `wd-enter-defocus`) | 900ms | 0 | `cubic-bezier(0.25, 0.8, 0.25, 1)` | all at once, over the outgoing page's fade; copy below the fold follows the scroll ("Reveal on scroll") |
| Any section → `/work`, `/play` | breadcrumb + rows (`wd-enter-fade` + `wd-enter-defocus`) | 800ms | 0 + 60ms stagger, 6 beats at most; no lead, the panel is already there | `cubic-bezier(0.25, 0.8, 0.25, 1)` | replays when the index arrives in an already-open drawer; one trigger (`use-drawer-entrance.ts`) shared with the section panels |
| Direct load of `/work`, `/play`, `/design-system` (`/about`: all at once, 0) | breadcrumb + rows or copy (`wd-enter-fade` + `wd-enter-defocus`) | 800ms | 0 + 60ms stagger, 6 beats at most (the `/design-system` copy is slot 1: 120ms) | `cubic-bezier(0.25, 0.8, 0.25, 1)` | the same entrance as a click-through from home, played at rest (not in flight, no lead). Both views pass `playOnRest: true` to `use-drawer-entrance.ts`, so no page special-cases it; `/work` used to appear instantly |

**Index entrance clock** (desktop values; a phone's are in motion-tokens.md "Phone entrance"). `/work`, `/play` and `/design-system` share one clock (`work-list.css`): armed at `data-phase="opening"`, a 100ms lead, then `wd-enter-fade` (10px rise) + `wd-enter-defocus` (10px blur) on 800ms `cubic-bezier(0.25, 0.8, 0.25, 1)`, 60ms per `--work-enter-i` slot up to 6 (`--wd-index-enter-*`, motion-tokens.md "Index entrance", pf-3x9.161). The breadcrumb moves at 100ms, slot 0 at 160ms and the last row at 460ms. `/about` arms the same entrance (`SectionEntrance` in `about-reader.tsx`) with no lead and no slots: everything starts with the panel (motion-tokens.md "With-panel entrance"). Its scroll column is not held for the study reveal and `.about-prose` is excluded from the case-study reader cascade (`entrance.css`), which is unchanged for studies. The `wd-work-soft` / 700ms / `--ease-calm` values in older rows of this table are superseded by this.
| Study opened (click-through or direct load) | study breadcrumb (`wd-enter-fade` + `wd-enter-defocus`) | 900ms | 0 | the study's own entrance curve | none under reduced motion (pf-h2p.41); starts on `data-reveal="on"` (entrance.css) with the rest of the content, so it is not animated twice; the canvas reader's bottom-pill breadcrumb is unchanged |
| Study → index, reduced motion | leaving study `opacity` | 160ms (`--duration-short-4`) | 0 | `ease-in` | kept as a quick opacity fade (Dat's decision, pf-h2p.13); no transform or blur |

The shell is one instance for every drawer route (`src/app/(site)/(drawer)/layout.tsx`), so a swap changes only the view inside it.

- The new study's ruler mounts with the reveal already on, so it has no hidden state to transition from. Read from the code, not checked in a browser.
- Each swap pushes its own entry carrying `workDepth`. Close goes back `depth + 1` entries in one step, so it lands on the homepage instead of reopening the previous study; Back returns to that study and replays this same swap.
- The backdrop never replays, because the drawer layer does not remount.
- Reduced motion keeps the copy's opacity fade and replaces the cascade with one 120ms pass on the scroll column.

- `src/components/work/parts.tsx` `ProjectLink` — the plain push with `DRAWER_NAV`
- `src/components/work/drawer-shell.tsx` `DrawerShell` — the outgoing copy and its 160ms fade
- `src/components/work/drawer-shell.css` `.wd-drawer-view[data-enter]` — the incoming `wd-view-in`
- `src/components/work/use-morph.ts` `useDrawerMorph` — counts `workDepth`; close goes back `depth + 1` entries to the homepage
- `src/components/work/entrance.css` `--wd-enter-duration` — the cascade (900ms, the open's beat)

## Work drawer — geometry and popover sides

One set of root tokens positions the drawer, so the nav, the blur zone, the reading column, the shared back row and the rail cannot drift apart. The drawer's nav sits 44px from the viewport top at 768 and up and the study starts 32px under it (both times `--fit`). Below 768 the nav is the bottom dock (responsive.md, "Nav position"), so content starts at `--nav-top-space`, not under the nav.

| Token | Below 768 | 768 and up | Read by |
| --- | --- | --- | --- |
| `--wd-panel-inset` | 0px | 16px | panel inset, nav top |
| `--wd-nav-inset` | 16px | 28px | nav top, blur height, back row top padding |
| `--wd-nav-height` | 4rem | 4rem | nav box, blur height, back row top padding |
| `--wd-nav-content-gap` | 24px | 32px | back row top padding; the index column's top padding |
| `--wd-phase-row-gap` | 4px | 4px | the picker row's side offset |

The Day phase row opens above the toggle on the homepage and below it in the drawer, always at `--wd-phase-row-gap`. Each track's labels point away from the other track: home has the row above, so the toggle's labels go below and the row's go above; the reader has the row below, so the toggle's labels go above and the row's go below. The glyph's label keeps the reader's downward side.

- `src/app/globals.css` `--wd-panel-inset` — the token block
- `src/app/globals.css` `--wd-panel-inset` — the 768 overrides
- `src/components/work/reader.css` `.wd-reader-back-row` — the shared back row's top padding
- `src/components/work/reader.css` `.wd-reader-column` — the reading column, now without the nav clearance
- `src/components/work/work-index.css` `.wd-index-column` — the index column's top padding
- `src/components/nav/nav-dock.css` `.wd-nav-dock [data-mode-track] .segment-tooltip` — home label side
- `src/components/nav/nav-dock.css` `.wd-nav-dock[data-nav-state="reader"] [data-mode-track] .segment-tooltip` — reader label side
- `src/components/nav/nav-dock.css` `.wd-nav-dock[data-nav-state="reader"] .phase-row` — the reader's picker row, 4px below the toggle

## Work drawer — blur stack and reduced motion

The progressive blur over the reader's top edge is six static `backdrop-filter` bands (1, 2, 4, 8, 16, 32px) sharing the nav's box; nothing in it animates, only the content moves under it. `prefers-reduced-transparency` or no `backdrop-filter` support replaces the bands with one solid gradient from the panel surface.

| Path | Behaviour |
| --- | --- |
| Open | panel opacity 120ms `ease-out`, no transform; nav crossfades over 2 × 60ms; backdrop 120ms |
| Cascade | `animation: none` on the cover and every text block; the scroll column is one 120ms opacity pass |
| Hand-off | no fade-out wait and no cascade; the incoming column and ruler take one 120ms `ease-out` opacity pass, `filter: none` |
| Content out | 260ms `ease`, ~86% of the 300ms close, 120ms `ease-out` reduced |
| Reach-to-top rail | 120ms `ease-out`, visibility steps with the fade |
| Picker row | existing rows: opacity only 120ms, no scale, no icon settle |
| Ruler indicator | placed on the target tick in one write, no flight |

- `src/components/work/blur-stack.tsx` `BAND_COUNT` — six bands
- `src/components/work/blur-stack.css` `.wd-blur-stack` — reduced-transparency / no-support fallback
- `src/components/work/entrance.css` — the block animations sit under `no-preference`, so reduced motion has nothing to reset (pf-h2p.41)
- `src/components/work/entrance.css` `.wd-reader-scroll` — the hand-off column's one 120ms opacity pass
- `src/components/work/reader.css` `@media (prefers-reduced-motion: reduce)` — reach-to-top reduced path

## Reduced motion

The theme change keeps its crossfade — a colour change is not motion — but at 150ms (`--duration-short-3`) instead of 400ms (`--duration-long-1`). Everything else drops movement: one opacity fade for the whole row, no scale, no segment rise, no icon settle, no press scale.

| Element | Behaviour |
| --- | --- |
| Theme change | same whole-page crossfade, 150ms (`--duration-short-3`) `ease-in-out` (`--horizon-transition-duration`) |
| Row | opacity only, 120ms (`--duration-short-2`) `ease-out` (`--ease-decelerate`); `transform: none`; visibility delayed by the same 120ms (`--duration-short-2`) |
| Selection highlight | layer hidden; the segment fill crossfades over 120ms (`--duration-short-2`) and the label colour over 150ms (`--duration-short-3`) |
| Segments | no opacity or translate animation; colour always transitions over 150ms (`--duration-short-3`) |
| Icons | stay at rest; entrance poses and settles are inside `prefers-reduced-motion: no-preference` |
| Hover capsule | hidden; the segment fill is the only hover feedback, following the pointer without travel |
| Nav hover capsule | hidden; the hovered nav item carries the neutral hover fill at 55% over 120ms (`--duration-short-2`), no travel |
| Press | `scale: 1` (no 0.96 dip) |
| About links | nothing grows or moves; the ink and the underline darken over 120ms (`--duration-short-2`) |
| Frame-line spotlight | mask replaced by a whole-line opacity fade capped at 0.4 strength, 150ms (`--duration-short-3`) |

- `src/components/theme/theme-toggle.css` — reduced-motion highlight hide + 120ms (`--duration-short-2`) fill
- `src/components/theme/theme-toggle.css` `@media (prefers-reduced-motion: reduce)` — reduced-motion row/segment block
- `src/components/theme/theme-toggle.css` — `--phase-row-exit-ms: 120`
- `src/components/theme/theme-toggle.css` — 120ms (`--duration-short-2`) opacity-only enter
- `src/components/theme/theme-toggle.tsx` `SegmentTrack` — settle skipped under reduced motion
- `src/components/home/frame-line-spotlight.tsx` `FrameLineSpotlight` — reduced spotlight path
- `src/components/home/frame-line-spotlight.css` — 150ms (`--duration-short-3`) reduced fade

## Frame lines and spotlight

The four 1px page frame lines share one rest colour across all four phases: `#d4dce4`, written as `oklch(89% 0.0138 247.97)`. Hover spotlights keep each light phase's accent hue at full strength; Night uses its `primary` at 0.85.

| Phase | Rest line | Spotlight accent | Opacity |
| --- | --- | --- | --- |
| Dawn | `#d4dce4` | `oklch(64% 0.147 309.23)` ≈ `#a670cf` | 1 |
| Midday | `#d4dce4` | `oklch(64% 0.147 251.74)` ≈ `#3f8fe2` | 1 |
| Dusk | `#d4dce4` | `oklch(64% 0.146 63.06)` ≈ `#c97500` | 1 |
| Night | `rgb(255 255 255 / 0.08)` | `var(--primary)` | 0.85 |

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Pointer moves near a line | spotlight mask and `--frame-spot-light` | per frame | 0 | `smoothstep` proximity, 80px catchment, 400px pool | 0 → sampled light |
| Light value changes | glow `opacity` | 160ms (`--duration-short-4`) | 0 | `cubic-bezier(0.32, 0.72, 0, 1)` (`--ease-emphasized-standard`) | previous → sampled |

- `src/app/globals.css` — Midday `--frame-line`
- `src/app/globals.css` — Dawn `--frame-line`
- `src/app/globals.css` — Dusk `--frame-line`
- `src/app/globals.css` `--frame-spot-color` — Midday spotlight accent
- `src/app/globals.css` `--frame-spot-color` — Dawn spotlight accent
- `src/app/globals.css` `--frame-spot-color` — Dusk spotlight accent
- `src/app/globals.css` — Night spotlight `var(--primary)` at 0.85
- `src/components/home/frame-line-spotlight.css` — 160ms (`--duration-short-4`) opacity transition
- `src/components/home/frame-line-spotlight.tsx` `PROXIMITY` — proximity and pool radius constants
- `src/app/globals.css` `--frame-spot-falloff` — the pool's falloff, shared with a case study's hairlines

## Glyph clipping

Dawn and Dusk carry permanent `clipPath`s so the sun is masked by the horizon instead of drawn over it. The clips are static: they never animate, which is why the sun can rise or sink inside them.

| Glyph | Clip rect | Effect |
| --- | --- | --- |
| Dawn | `x 0 y 0 w 16 h 13` | hides the sun below the horizon while it rises; clears the 1.4px horizon stroke at y 11.3–12.7 |
| Dusk | `x 0 y 9.6 w 16 h 6.4` | hides the sun above the horizon while it sinks; clears the horizon stroke at y 9.8–11.2 |

- `src/components/theme/theme-toggle.tsx` `GlyphIcon` — dawn clipPath
- `src/components/theme/theme-toggle.tsx` `GlyphIcon` — dusk clipPath
- `src/components/theme/theme-toggle.tsx` — per-instance clip id from `useId`

## Home page entrance — Soft focus

Everything on `/` arrives together: a theme-tinted veil clears while each card unblurs from 8px and fades in (no rise), together (`--soft-stagger` is 0 beats), and the horizon glow softens on the same clock. The layout itself never blurs — there is no full-viewport `backdrop-filter` — because that averaged cards, gutters and shadows into blotches at 8px (measured on the prototype: the blur dropped the glow's dither energy 15x while the 1–24px residual only fell from 4.19 to 1.08 at 8px versus 2.05 at 4px, and the amplified residual was card edges, not noise).

| Element | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Frame lines (`[data-frame-line]`, all four) | `opacity`, `filter` | 6 beats = 900ms (`--entrance-duration`) | 2 beats = 300ms (all four together) | `cubic-bezier(0.4, 0, 0.2, 1)` (`--ease-calm`) | `entrance-soft-focus`: 0 / `blur(8px)` → 1 / `blur(0)` (`--soft-blur`), no rise; no `will-change` on the lines (pf-5lp.62) |
| Veil (`.entrance-soft`) | `opacity` | 6 beats = 900ms (`--entrance-duration`) | 0 (with the horizon) | `cubic-bezier(0.4, 0, 0.2, 1)` (`--ease-calm`) | 1 → 0, then `visibility: hidden` |
| Card (nav, item 7) | `opacity`, `filter` | 7 beats = 1050ms (`--soft-card-duration` = `--entrance-duration` + 1 beat) | 4 beats = 600ms | same | 0 / `blur(8px)` → 1 / `blur(0)` |
| Card (project, item 3) | `opacity`, `filter` | 7 beats = 1050ms (`--soft-card-duration` = `--entrance-duration` + 1 beat) | 4 beats = 600ms | same | same |
| Card (sliver 1, item 4) | `opacity`, `filter` | 7 beats = 1050ms (`--soft-card-duration` = `--entrance-duration` + 1 beat) | 4 beats = 600ms | same | same |
| Card (sliver 2, item 5) | `opacity`, `filter` | 7 beats = 1050ms (`--soft-card-duration` = `--entrance-duration` + 1 beat) | 4 beats = 600ms | same | same |
| Card (sliver 3, item 6) | `opacity`, `filter` | 7 beats = 1050ms (`--soft-card-duration` = `--entrance-duration` + 1 beat) | 4 beats = 600ms | same | same |
| Card (tracker, item 1) | `opacity`, `filter` | 7 beats = 1050ms (`--soft-card-duration` = `--entrance-duration` + 1 beat) | 4 beats = 600ms | same | same |
| Card (play, item 2) | `opacity`, `filter` | 7 beats = 1050ms (`--soft-card-duration` = `--entrance-duration` + 1 beat) | 4 beats = 600ms | same | same |
| Glow, CSS fallback | `filter` on `.horizon-motion-layer` | 6 beats = 900ms (`--entrance-duration`) | 0 | same | `blur(8px)` → `blur(0)`; its grain sibling stays sharp |
| Glow, WebGL | `uSoftUv` uniform (four-tap coverage box, dither applied after) | 6 beats = 900ms (`--entrance-duration`) | 0 | same | 8px radius → 0, then pinned at 0 |
| A return to `/` | the same rules | — | — | — | cancelled once `html[data-entrance-played]` is set: a client-side return does not replay, a hard load does |

**Beat model (pf-5lp.62, the procedure).** The whole entrance runs on one token, `--entrance-beat` = 150ms (`BEAT_MS` in `home-entrance.tsx`; a test keeps them equal). Every start and duration is a whole number of beats and siblings stagger by `--soft-stagger` (`STAGGER_BEATS`, 0 by design: the horizon and frame lines already lead, so the cards land together; set it to 0.5 for the half-beat, 75ms staggered 1800ms version in the previous commit); nothing carries its own millisecond number. A new element joins the sequence by picking a start and a duration in beats.

| Group | Start | Duration | Ends |
| --- | --- | --- | --- |
| Horizon (shared fade, shader softness, CSS floor blur) and veil | 0 | 6 beats = 900ms | 6 beats = 900ms |
| Frame lines (fade + blur, no rise) | 2 beats = 300ms | 6 beats = 900ms | 8 beats = 1200ms |
| First card and nav (`--entrance-h` 0) | 4 beats = 600ms (`--soft-card-delay`) | 7 beats = 1050ms (`--soft-card-duration`) | 11 beats = 1650ms |
| Each next card (`--entrance-h` 1..6, bottom up) | previous + `--soft-stagger` = 0 beats | 7 beats | 11 beats = 1650ms |

Tried and rejected (pf-5lp.62): a sequential variant (lead = duration, each layer starts when the previous ends, 3960ms at the 220ms beat of the time); Dat chose the overlapping version. Total = 4 + 6 x 0 + 7 = 11 beats = 1650ms (`SHIPPED_ENTRANCE_TOTAL_MS`, derived from `BEAT_MS`, `CARD_DELAY_MS`, `STAGGER_MS`, `CARD_DURATION_MS`). Why the horizon is first and the veil goes with it: the veil was `forwards`-only with a delay, so it sat at opacity 0 and then jumped to 1 when the delay ended. A veil only means something over a horizon that is coming into focus, so it starts with it. The CSS floor blurs on the same clock as the shader because the shader boots after the run has started and the floor is what shows until it fades in. Known gap: in dev the shared horizon animation is re-created about 0.7s in and joins about 170ms behind the original clock, a small opacity dip not yet traced. The lines sit at z-index 11 over the veil (10) while the sequence runs, so its wash never dims them. Verified in headless Chromium on the dev server: `document.getAnimations()` reports horizon and veil 0/900, lines 300/900, cards, nav and the LCP animation 600/1050. Reduced motion is unchanged: everything, horizon included, is one 120ms fade at 0.

**The beat is 150ms, 1650ms in all (pf-5lp.66).** Dat's pick on 2026-12-25, after replaying the same choreography at 220 (2420ms, live since 2026-11-14), 180 (1980), 150 and 120 (1320). It depends on the wait below (pf-5lp.67): a first visit's freezes are fixed lengths of time, so a shorter beat lost more of each fade to them (biggest one-frame jump of the cards on an empty GPU cache: 35% at 220, 51 at 180, 69 at 150, 84 at 120). Do not shorten the beat, or drop the wait, without measuring a first visit.

Cards run in horizon order (nav 0 at the bottom, then the project card, the three slivers, and the top band left to right), so the lowest card arrives first. The start pose is in the server markup and the CSS with `backwards` fill: no JS gate, no sharp-to-blurred pop, and the content rests visible if the animation never runs.

| Reduced motion | Behaviour |
| --- | --- |
| Cards | one 120ms (`--entrance-reduced-duration`) `ease-out` (`--ease-decelerate`) opacity fade, no rise, no blur |
| Veil | `display: none` |
| Glow | no softness animation, no filter; the light is simply there |

The shared horizon (`[data-horizon-shared]`, CSS floor, shader and sky together) also fades `opacity` 0 to 1 over the same 900ms (`--soft-duration`) on `--ease-calm`, from the start of the run, so the glow arrives with the veil instead of popping in; reduced motion fades it over `--entrance-reduced-duration` (120ms) on `--ease-decelerate`, and `data-entrance-played` cancels it so a client-side return does not replay. See `src/components/home/home-entrance.css`.

The cost stays on the compositor: `opacity`, `translate` and `filter` per card, plus two 900ms (`--soft-duration`) tracks for the veil and the glow, and nothing left behind — `filter: none` and `--soft-softness: 0px` once it ends (verified in computed styles). The shader reads `--soft-softness` once when the animation starts and then runs the value on its own clock, so no computed style is read per frame after the entrance.

- `src/components/home/home-entrance.css` `.entrance-soft` — veil layer, rest state hidden
- `src/components/home/home-entrance.css` — `--soft-blur: 8px`
- `src/components/home/home-entrance.css` `[data-entrance-shipped]` — the shipped `--soft-*` values, in beats. The defaults above that block (1400ms, 250ms, 1100ms, 60ms) are the old prototype's and never apply (pf-h2p.66)
- `src/components/home/home-entrance.css` `.wd-nav-dock[data-nav-state="home"]` — the Calm curve, scoped to the shipped entrance
- `src/components/home/home-entrance.css` — card animation and its delay, `--soft-card-delay` + `--entrance-h` × `--soft-stagger` (0 when shipped)
- `src/components/home/home-entrance.css` `@keyframes entrance-soft-focus` — `entrance-soft-focus` keyframes, shared by cards, nav and frame lines (opacity + 8px → 0 blur, no rise)
- `src/components/home/home-entrance.css` `[data-entrance="soft"]:not(:has(.horizon-canvas-layer)) .horizon-motion-layer` — CSS fallback glow blur
- `src/components/home/home-entrance.css` — registered `--soft-softness` and its animation
- `src/components/home/home-entrance.css` `@media (prefers-reduced-motion: reduce)` — reduced-motion branch
- `src/components/home/home-entrance.css` `.horizon-motion-layer` — the one-play-per-document gate
- `src/components/home/home-entrance.tsx` — `SHIPPED_ENTRANCE_TOTAL_MS` derived from `BEAT_MS = 150` (1650; mirrors `--entrance-beat`, a test keeps them equal)
- `src/components/home/home-entrance.tsx` — marks `html[data-entrance-played]` after the settle
- `src/components/home/home-layout.tsx` `HomeLayout` — the veil node (server-rendered)
- `src/components/horizon/horizon-shader.tsx` — reads the radius once (`readSoftRadius`)
- `src/components/horizon/horizon-shader.tsx` `readSoftRadius` — starts the shader's own softness clock
- `src/components/horizon/horizon-shader.tsx` `FRAGMENT_SOURCE` — the four-tap coverage box, dither applied after

### The entrance waits until the page can be drawn (pf-5lp.67)

**Cause.** The first time Chrome draws a kind of paint it compiles a GPU program for it, on the one thread that puts frames on screen, and shows nothing meanwhile. A first visit held the page twice: at its first frame (the horizon's WebGL calls made it longer, because the main thread waited for that same busy GPU), and again as the cards began, since at `opacity: 0` a card is not drawn and all its gradients, masks and video came due on the frame it started to fade. A blur passing under about 1px needed one more program, about 200ms by itself. The fades jumped by up to 74% in one frame. The programs are kept for all sites and across visits, so a reload never showed it.

**The rule: whatever the run will draw is drawn once, unseen, before the run starts.** `html[data-entrance-wait]` holds every animation on the page, the shared horizon and the nav at its first frame, in two steps (`src/lib/entrance-clock-script.ts`):

| Step | What is drawn | Ends when |
| --- | --- | --- |
| `paint` | the surface, the veil and the featured title at 1%; the rest is `visibility: hidden` | two frames later |
| `prime` | everything, at `opacity: 0.001`: no pixel changes by a whole step, but it is really drawn. `.entrance-prime` adds one small swatch per range of blur radius | the browser reports the frame as shown (element timing; two frames in an engine without it) |

- **A new layer needs nothing** if its keyframes start at `0.001` instead of `0`. A test pins it.
- **At 0.001 a layout change counts.** Chrome leaves what is at opacity 0 out of its layout shift score, so the unseen first frame must already have the final geometry (pf-h2p.81; spacing-layout.md, "Nothing moves on load").
- **It cannot get stuck.** Both steps are inline scripts, so the bundle can be late or fail. After 1000ms (`ENTRANCE_WAIT_CEILING_MS`) the run starts whatever has happened; without script, under reduced motion and off the homepage nothing is held.
- **The clock is the animations' own `startTime`**, written to `data-entrance-start` when they really begin, so a late copy joins the frame the others are on.
- **The horizon shader boots after the first paint** (`afterFirstPaint`, `src/lib/first-paint.ts`), in an idle moment once the run has started. The CSS floor shows until then, as it always did.
- **Hidden, not faded, in the first step:** Chrome never counts an image for LCP if it was first painted at opacity 0.

### The entrance plays once per document (pf-3x9.78)

One source of truth: `html[data-entrance-start]`, the `performance.now()` moment the server markup's entrance began (stamped once by the inline scripts in `src/lib/entrance-clock-script.ts`). Two switches use it, nothing else decides:

- `html[data-entrance-played]` (existing): the run is over; CSS cancels every entrance animation.
- `html[data-entrance-start]` (new): when it began. `HomeEntrancePlayed` (`home-entrance.tsx`, `syncEntranceClock`) runs in a layout effect, before the copy's first paint. A copy that mounts mid-run sets each animation's `startTime` to the clock, so it joins at the elapsed time; a copy that mounts after the entrance window renders resting. A swap therefore never restarts, whatever caused it.

Why: React abandoned the dehydrated boundary around the page about 500ms after load and client-rendered it with no mismatch error (`clearHydrationBoundary` in the commit stack). The cause was found later (pf-3x9.154): `ThemeProvider` changed its context value right after the root hydrated, and a context change above a route whose chunk is still loading makes React discard that server markup. It happened in every `next dev` load, and in production on a slow connection. The theme now lives outside context (`useTheme` reads `<html>` in each consumer), so the first copy is kept; the clock below stays as the safeguard. The server `<main>` is deleted and a new one created, so every CSS animation restarted: the replay at about 850ms. React's own effects never ran for the first copy, so the clock cannot be stamped from an effect; the server markup stamps it. A slow device that hydrates late now renders resting instead of replaying.

Rules for any new entrance: start from the server markup, let the clock decide, never gate the replay on a flag held in a component or a StrictMode-sensitive ref. The time-scale panel stays correct: `startTime` goes through the time warp's accessor, so the join lands at the same elapsed time at any speed.

## Horizon shader — one size path (pf-5lp.40)

Everything the shader draws is a function of one size: the canvas CSS box (`cssWidth` x `cssHeight`, from its ResizeObserver; not `window.innerWidth`, which includes a classic scrollbar the fixed layer excludes). The buffer, the coverage texture, the token boxes (percentages of that box), the motion uniforms and `dpr` all read it. `resize()` rebakes the coverage texture in the same task as the buffer resize and the draw whenever that size changed. There is no debounced rebuild: the baked texture used to stay pinned in pixels while the window moved, then snapped 120ms after the last resize event. Only the blur factor still reads `window.innerWidth` (see "Horizon glow blur" below). The tuner's blur slider keeps its own 200ms debounce. Measured on screencast frames: the settle snap after a drag went from 0.045 cx / 0.085 energy to 0; the rebake costs about 0.2ms on the main thread; resize frame cadence is unchanged at 1x and 4x CPU.

**The rebake is GPU cost, not main-thread cost (pf-5lp.43 follow-up).** That 0.2ms was the JS side only (0.2 to 0.8ms in music mode too); the canvas blur and the texture upload run on the GPU and grow with the texture area, twice over while listening (the soft texture). Same drag script in music mode (`/?listen=1`, 1440 to 900 to 1440 to 1900 to 1440, a window-bounds step every 8ms, 2.8s, dev server, 3 runs each): on the commit before #329 216-225 frames, p95 30ms, 3-4 frames over 50ms; on main (#329) 149-154 frames, p95 49-55ms, 4-8 over 50ms; skipping the rebake on main's code brought it back to 224-230 frames and p95 30ms, so #329's per-resize rebake was the cause. `TEXTURE_SCALE` 0.5 to 0.25 cuts the area to a quarter: 191-212 frames, p95 30-36ms, 2-4 over 50ms, with the glow within one 8-bit level of the half-resolution bake (max 1, mean 0.01 at rest, 0.04 listening, at 1440x900, 1024x900 and 1920x1080).

## Horizon glow blur — continuous in width (pf-5lp.41)

The glow's blur is the 1440 token (`--horizon-blob-blur`, 180px) times one factor of the viewport width, `glowBlurFactor(width)` in `src/components/horizon/glow-blur.ts`. It used to be a staircase (0.45 below 768, 0.5333 at 768, 0.7111 at 1024, 1 at 1280), so a drag across 768, 1024 or 1280 re-baked the glow at a different softness in one frame. Measured on composited frames of the isolated glow, 1px width steps: the mean luminance change per px was 0.012 at rest but 0.59 at 1023→1024 and 0.87 at 1279→1280, and blob 1's vertical spread jumped 76→88px and 90→111px. Now every step is 0.012–0.017 and the spread runs 83.5, 84.0, 84.7 across 1024 and 113.1, 113.2, 113.6 across 1280.

| Width | Factor | Blur at 180px |
| --- | --- | --- |
| ≤ 640 | 0.45 (flat) | 81px |
| 896 (middle of the md tier) | 0.5333 | 96px |
| 1152 (middle of the lg tier) | 0.7111 | 128px |
| ≥ 1280 | 1 (flat) | 180px |

Linear between the knots, flat outside. The knots are the old step values at the middle of each tier (the first sits as far below `BP.md` as the md knot sits above it), so the look stays close to the old one there, and 1280 and wider is the old look exactly (1440x900 and 1920x1080: zero differing pixels against main, reduced motion). What changed is the stretch just below each breakpoint: it eases toward the next tier instead of holding the step, most between 1152 and 1280, where the glow reaches full softness over 128px.

One source, two readers. The shader calls `glowBlurFactor(window.innerWidth)` in `readTokens`; the CSS renderers paint `GLOW_BLUR_FILTER`, the same knots as a `calc()` of `tan(atan2(100vw, 1px))` (the length-to-number trick the home frames use), set as the blob's `filter` in place of the old `md:`/`lg:`/`xl:` classes. They agree to 0.01px at the 12 widths checked. Both read the scrollbar-inclusive width, as the media queries did, and the listening layer still multiplies by `--horizon-blob-blur-scale`.

Nothing else in the glow moves at 1024 or 1280: the blob boxes are percentages of the canvas, the buffer follows the CSS box (pf-5lp.40), `dpr` is the device's, and the home frame swap only moves the cards.

- `src/components/horizon/glow-blur.ts` — `GLOW_BLUR_KNOTS`
- `src/components/horizon/glow-blur.ts` — `glowBlurFactor`
- `src/components/horizon/glow-blur.ts` — `GLOW_BLUR_FILTER`, the CSS fallback
- `src/components/horizon/horizon-shader.tsx` `readTokens` — the shader's read (`glowBlurFactor(window.innerWidth)`)

## Work drawer — shipped entry, swap and close (2026-11-19)

The drawer is one surface for `/work` and every `/work/<slug>`, and it never remounts between entries. How it opens, on a desktop and on a phone, is "Work drawer — panel and backdrop", and so is how it closes; this section is the swap, and what a close does to the page and the route. The panel keeps its final layout box the whole time; a close that interrupts the open retargets from the current pose.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Index → study, study → index, study → study | outgoing view `opacity` | 160ms | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` | 1 → 0, frozen over the incoming view |
| Same swap | incoming view `opacity` | 240ms (`--duration-medium-1`) | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` | 0 → 1 |
| "← Work" (shared Breadcrumb) | the same cross-fade, towards `/work` | 160ms / 240ms | 0 | same | the study's view → the index's view; the panel does not move |
| Opened, reduced motion | panel `opacity` | 120ms | 0 | `ease-out` | 0 → 1, no transform |
| Swap/close, reduced motion | `opacity` only | 120ms | 0 | `ease-out` | the same states, no movement |

The content swap snapshots the outgoing view before React mutates the DOM, so the copy is the view that was on screen rather than the new route's: it stays inert and `aria-hidden`, keeps the reader's scroll position, and has its inner animations and transitions neutralised so it paints at rest.

**Close B.** Esc and the backdrop step a study back to the index; on the index they close the drawer. The logo closes from anywhere. The shared "← Work" Breadcrumb is the same step back, and browser Back is the platform's. A step back uses `router.back()` only when the entry behind this one is the index; after "Next project" the entry behind is another study, so the index is pushed instead.

**Content exit.** A close plays `wd-view-out` (160ms, `--ease-accelerate`) on the view first; the flight overlaps it (see "Work drawer — one close choreography"). Playing clips are paused on their current frame (no reset) when the close commits, so the leaving content is inert from frame 1; a reopen that interrupts the close plays them on again (pf-3x9.56). A card clip that resumes past 0 (face.tsx `Video`) stays hidden until `loadeddata`/`playing`, then fades 160ms over the poster. Without the Navigation API (Firefox) Back unmounts with no exit (pf-3x9.53).

**Exit snapshots freeze videos (pf-3x9.55).** `snapshotElement` copies the leaving view for the study → index swap and the Back ghost. `cloneNode` reloads a `<video>` at frame 0, so the copy visibly snapped back before fading. `freezeVideos` swaps each copied video for a `<canvas>` of the live video's current frame, keeping its class and inline style (so `object-fit` still sizes it). A video with no decoded frame (`readyState < 2`) stays the plain copy.

**Burst guard.** One burst of presses is one step back: Esc, the backdrop and the back link share one guard (`requestStepBack`, `drawer-shell.tsx`), so a repeat is ignored while the step-back is in flight. For `ESC_BURST_MS = 350ms` after the index lands Esc does not close it. What the tail of a double tap on "← Work" lands on (a row, at the list's kept scroll) is not decided here: every layer drops it by one rule, at every width (pf-ay5.34, pf-h2p.80, [input-layers.md](./input-layers.md)). Any landing ends the guard, so a step overtaken by another navigation never leaves the back link dead. Auto-repeat from a held key is ignored too (`event.repeat`). A single deliberate press is unchanged: one steps back, a later one closes.

**The lifecycle rule.** One machine owns the drawer: the phase (`closed | opening | open | closing`), one generation, the running flight, the close promise, the reveal timer and the entry. Every transition goes through `commit()` — bump the generation, stop the flight, set the phase — so an async completion commits only while its generation is current. A close always settles `closed` once its flight ends, whether the route exit lands now, later, or never: the shell is off the screen (`visibility: hidden`) and the page lock and homepage inertness are released from the phase. The homepage is inert from the first frame of `opening` until `closed` (`lockHome: phase !== "closed"`), on the one hook `[data-home-root]` (`HOME_ROOT_SELECTOR` in home-cover.ts, shared with the covered CSS), never by tag or tree position; the drawer and the nav are siblings of that root, so they stay live (pf-3x9.127). **The last tap wins** (pf-h2p.42): a close is a request for `/`, and it leaves the route only while `/` is still the last navigation asked for (`src/lib/nav-destination.ts`, fed by Next's `onRouterTransitionStart`); the browser's `navigate` event and the URL change only on commit, too late to see a pending tap. A turn-round is continuous in every layer: the panel and nav from their live pose, the scrim from its live opacity (`seedScrim`, both directions), the page that was closing from its live opacity, offset and blur with no second entrance (`data-reveal="settled"`, tied to its route). A page that lands under a close is held at 0 (`data-late`) while the old one carries on its own exit (`data-leave="late"`). Only a real re-entry reopens it — a new Work/card click, or the route coming back to `/work*`. A timer never reopens; the old 1.5s fallback was removed because a slow exit was mistaken for a cancelled one and sprang the drawer open.

- `src/components/work/use-morph.ts` `OPEN_TIMING`, `capsuleTiming` — the open timing handed to the panel and the nav
- `src/components/work/carousel-step.ts` — `CAROUSEL_OPEN_S` (900ms, read from `DEFAULT_SETTINGS.duration`)
- `src/components/work/carousel-step.ts` — `CAROUSEL_EASE` (`0.25, 0.8, 0.25, 1`)
- `src/components/work/carousel-step.ts` — `DRAWER_CLOSE_S = 0.3`
- `src/components/work/carousel-step.ts` — `DRAWER_CLOSE_EASE` (CSS `ease`, `0.25, 0.1, 0.25, 1`)
- `src/components/work/use-morph.ts` — `capsuleElement`: the one origin
- `src/components/work/use-morph.ts` — `flyOpen`: the pose, the flight and the nav's flight, both on the drawer's own open timing
- `src/components/work/close-choreography.ts` — `CLOSE.fadeS` (0.12), the reduced-motion opacity path
- `src/components/work/drawer-shell.tsx` — the frozen copy is marked `data-leave`
- `src/components/work/drawer-shell.tsx` `DrawerShell` — the copy's 160ms fade
- `src/components/work/drawer-shell.css` `.wd-drawer-view[data-enter]` — the incoming view's 240ms `wd-view-in`
- `src/components/work/drawer-shell.tsx` — `requestExit`: step back on a study, close on the index
- `src/components/work/drawer-shell.tsx` `DrawerShell` — the logo's close registration
- `src/components/work/drawer-shell.tsx` — `ESC_BURST_MS = 350`
- `src/components/work/drawer-shell.tsx` `DrawerShell` — the burst window after the index lands
- `src/components/work/drawer-actions.tsx` `useEscToClose` — auto-repeat is not a fresh press
- `src/components/work/use-morph.ts` — `stepBack`
- `src/components/work/use-morph.ts` `useDrawerMorph` — uses history only when the index is the entry behind
- `src/components/work/breadcrumb.tsx` — the shared "Home"/"Work"/title Breadcrumb; its reader actions call `close` and `stepBack`
- `src/components/work/work-list.tsx` — the index's Soft-focus slot for the Breadcrumb
- `src/components/work/use-morph.ts` `useDrawerMorph` — the one lifecycle machine
- `src/components/work/use-morph.ts` `useDrawerMorph` — `commit`: generation bump, flight stop, phase
- `src/components/work/use-morph.ts` `useDrawerMorph` — `close`: play, then settle, no latch
- `src/components/work/use-morph.ts` `useDrawerMorph` — a close with no panel still settles closed
- `src/components/work/use-morph.ts` `useDrawerMorph` — the hide transition closes the shell
- `src/components/work/use-morph.ts` `useDrawerMorph` — re-entry, the only way back open
- `src/components/work/use-morph.ts` `useDrawerMorph` — a click re-enters a closed-but-on-screen shell

## Work index — hover thumbnail list (2026-11-22, follow preview 2026-11-30)

The /work index is one list of case studies inside the drawer panel, under the nav. While a row is current — a pointer hover, or keyboard focus with no pointer — one 480x360 thumbnail sits below-right of the cursor (or parks at the focused row's right end), the other rows drop to 40%, and the fresh divider next to the current row fades away. There is no grid, no layout switch and no per-row preview. The follow preview is the one treatment at every width; the old wide margin panel is gone (pf-3x9.23). A study's Previous / Next use the same thumbnail and the same values (`useHoverThumb`, `hover-thumb.tsx`, pf-h2p.46); there a keyboard focus parks it above the link.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Thumbnail enters | inner layer `opacity` | 200ms | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` | 0.6 → 1 |
| Thumbnail enters | inner layer `transform` | 200ms | 0 | same | `scale(0.96)` → `scale(1)` |
| Thumbnail leaves the list | inner layer `opacity` | 150ms | 0 | `--ease-decelerate` | 1 → 0 |
| Image crossfade between rows | back image `opacity` | 200ms | 0 | `--ease-emphasized-decelerate` | 0 → 1 (the old front → 0) |
| Image crossfade during a fling | back image `opacity` | 120ms | 0 | same | same |
| Non-current rows dim | `.wd-work-row` `opacity` | 200ms | 80ms grace after leaving a row | `--ease-emphasized-decelerate` | 1 → 0.4 |
| Dividers next to the current row | item `::before` `opacity` | 200ms | 0 | same | 1 → 0 |
| Follow eases after the cursor | outer `transform` | frame loop, `FOLLOW_EASE = 0.2` per 60Hz frame | 0 | frame-rate independent lerp, `dt` capped at 50ms | current → cursor + 20px |
| First show, side flip or reduced motion | outer `transform` | 0 | 0 | none (snap) | placed exactly on the new side |
| Visible rows, Breadcrumb and pill enter with the drawer | see "Work index — entrance" below | | | | |

- **Follow, not 1:1.** Each pointer move schedules one `requestAnimationFrame` write of `translate3d`; the loop keeps running while the eased box still has more than 0.5px to cover. Each frame closes `1 − 0.8^frames` of the remaining distance (`FOLLOW_EASE = 0.2` at 60Hz), with the frame gap capped at 50ms so a resumed move never jumps. A first show, a side flip and reduced motion place the box exactly, with no slide.
- **Cursor kept.** The preview no longer hides the cursor: it sits clear of the pointer instead. The old `data-work-pointer` / `cursor: none` rules and the colour trail were dropped (the trail flickered in Chromium Night; see pf-3x9.23).
- **The 0.6 start.** The thumbnail's first painted frame is already 60% opaque, so a fast hover never shows an empty frame. The scale still starts at 0.96 and both run on the same 200ms curve. The exit keeps its 150ms fade.
- **Dim and dividers.** The 40% dim sits on the row child, not the list item, so the item's `--outline-variant` hairline stays at full opacity. A list-level dim state with an 80ms grace keeps it from flashing between rows, including while a stationary pointer is tracked through a scroll. The current row and the row after it drop their lines so the rounded hover fill never sits on one.
- **Entrance.** Rows stagger in index order, 60ms apart and 6 beats at most ("Work index — entrance"), counted from the first row in view once the list's scroll is restored (pf-h2p.17); rows above it get no entrance and sit at opacity 1. At scrollTop 0 that is row 0, and every row has started by 460ms, so a quick scroll finds no row still waiting. Nothing is held or observed; the server-render hold (`data-work-pending`) is the only gate. The animation uses `fill-mode: backwards`: the from-state holds through the stagger delay and the final state returns to the cascade, so the 40% dim still applies after the animation. (`both` held `opacity: 1` over the dim rule — the dim bug this replaced.)
- **Ways home.** The shared Breadcrumb and the filter pills are the list's first entrance beat; the rows follow 60ms apart. In the reader the same component sits above the article and has no entrance of its own: it rides the scroll column's reveal. Neither animates on scroll.
- **Reduced motion.** The follow snaps to the target instead of easing; the thumbnail is opacity-only over 120ms (no scale), the row dim and divider fades are 120ms, and the entrance does not run.
- **Touch.** No thumbnail at all: `show` is gated on `(hover: hover) and (pointer: fine)`, and the clip is `display: none` under `hover: none`. The list is the plain links, with the normal cursor.

- `src/components/work/hover-thumb.tsx` — `placeThumb` (follow, flip, clamp), the rAF loop, focus parking, the portal layer
- `src/components/work/work-list.tsx` — the 80ms dim grace; the entrance cap
- `src/components/work/work-list.css` — the 0.6 entry, 150ms exit, crossfade, dim, divider fade, reduced motion; the Breadcrumb's Soft-focus beat
- `src/components/work/work-index.css` — the column and the arrival fade
- `src/components/work/breadcrumb.tsx` / `breadcrumb.css` — the shared way back, its nav-item hover/press/focus and the Glide capsule reuse
- `src/components/work/reader.css` — the reader's back row and the reach-to-top rail

## Work index — follow preview geometry (2026-11-30, pf-3x9.23)

The cursor-follow preview replaced both the old cursor-centred thumbnail and the wide margin panel. Dat approved it on 2026-11-30. It is one fixed box in the clip layer at every width.

- **Size.** `480 x 360` design px (`THUMB_WIDTH` x `THUMB_HEIGHT`) at the study's own ratio, then `width = min(480 x --fit, 66vw, (innerHeight / 2 − 28 x --fit) / ratio)` and `height = width x ratio`. It is recomputed on every `resize` (and every frame while following), so a live window resize keeps the ratio and the box on screen.
- **Offset.** The top-left sits `FOLLOW_OFFSET = 20` design px below-right of the cursor (`20 x --fit` screen px).
- **Flip and clamp.** At `FOLLOW_EDGE = 8` design px from the right or bottom it flips left/up: `x = cursor.x − gap − width`, `y = cursor.y − gap − height`; either way the box is clamped to `[edge, viewport − edge − size]`. A flip snaps, so it never slides across the cursor and the rows. The height cap leaves one side always free, so the box never covers the cursor point.
- **Resize.** `resize` re-runs `placeThumb`; the hover survives and the box eases to the new target (a crossed flip boundary snaps).
- **Keyboard focus.** With no pointer the box parks at the focused row's right end, under the nav, clamped to the scroll area.
- **Removed.** `PANEL_*`, `measurePanel`, `placePanel`, `reshape`, `.wd-work-panel` and the 1s panel crossfade are gone.

- `src/components/work/hover-thumb.tsx` — `THUMB_WIDTH`, `THUMB_MAX_VW`, `FOLLOW_OFFSET`, `FOLLOW_EDGE`, `FOLLOW_EASE`, `placeThumb`, `scheduleThumb`
- `src/components/work/hover-thumb.css` — `.wd-work-thumb`, `.wd-work-thumb-clip` (fixed z-70, `pointer-events: none`), reduced motion, touch

## Work index — entrance (2026-11-28, pf-3x9.12)

The index rows join the drawer's open instead of waiting for it to land. The entrance is armed at `data-phase="opening"` (rows measured scale-corrected, since the panel is mid-FLIP) and plays the case study's keyframes from `entrance.css`. There is no container fade on `.wd-index-scroll`.

| Item | Starts at (from the open) | Opacity + 10px rise | Defocus |
| --- | --- | --- | --- |
| Breadcrumb (from 768), the phone title, filter pills, List / Grid switch | 100ms lead | 800ms `cubic-bezier(0.25, 0.8, 0.25, 1)` | 800ms, same curve, `blur(10px)` → none |
| Row *i* (0-based), its hairline with it | 100ms + min(*i* + 1, 6) × 60ms | same | same |
| Grid: tile *k* of the *n* in visual row *r* (all 0-based) | 100ms + 60ms + min(*r*, 3) × 120ms + *k* / (*n* − 1) × 40ms | same | same |

- **Phone.** Lead 60ms, 40ms beats capped at 4, 220ms, no blur (motion-tokens.md "Phone entrance").
- **Lead.** `[data-work-lead]` sets `--work-enter-lead` to `--wd-index-enter-lead` (100ms), so the panel is visibly growing first. An open with no `opening` phase arms at `open`, without the lead.
- **Capped at 6 beats.** Rows 6 and on share the last one, 460ms after the open, so a visitor who scrolls early finds no blank rows. Dat's decision of 2026-12-25 (pf-3x9.161); it replaces the "no cap" of pf-h2p.15, where row 20 was blank until 1.9s. Fill is `backwards`, so the 40% hover dim still applies afterwards.
- **Close and reopen.** The rows play on through a close and a reopen, from where they are; the hover preview and the dim go as the close starts (motion-tokens.md "With-panel entrance", Interruptions).
- **Hold.** Rows, Breadcrumb and pill are held at `opacity: 0` during `opening` only until the entrance is armed.
- **Restore.** A drawer already `open` at mount does not replay.
- **Filter.** A filter change is not this entrance: it has its own shorter clock ("Work index — Motion/3D filter").
- **Reduced motion.** No entrance and no hold: the rows are simply visible.

- `src/components/work/work-list.tsx` — arms at `opening`, scale-corrected row measure
- `src/components/work/work-list.css` — the hold, the lead (`[data-work-lead]`), the two animations and the beats, on `--wd-index-enter-*` (`entrance.css`)
- `src/components/work/entrance.css` — `wd-enter-fade` / `wd-enter-defocus` keyframes (imported by `work-list.tsx`)

## Now-playing card & satellite

The persistent player has two surfaces: the top-left card on `/`, and the satellite dot on the nav orb off-home. Both read the same store. The card shell (art, title, button) subscribes with `usePlayerStatus`; only `NowPlayingTimebar` uses `usePlayer`, so the 4 Hz playhead and pointer preview re-render the timebar alone.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Card play/pause pressed | `transform` | 100ms (`--duration-short-1`) | 0 | — | `scale(1)` → `scale(0.95)` |
| Card icon swap | `opacity`, `transform` | 150ms (`--duration-short-3`) | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | `scale(0.9)` → `scale(1)` |
| Slider track hover/focus/drag | `transform` (`scaleY`) | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 1 → 2 (2px → 4px at the 275px card) |
| Slider fill follows the playhead | `clip-path` | 250ms (`--duration-medium-2`) | 0 | `linear` | current progress → next progress |
| Slider thumb appears | `opacity`, `transform` | 150ms (`--duration-short-3`) | 0 | `ease-out` | `scale(0.8)` → `scale(1)`; position follows the value, no layout transition |
| Satellite enter | `opacity` | 400ms (`--duration-long-1`) | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | 0 → 1 |
| Satellite exit | `opacity` | 100ms (`--duration-short-1`) | 0 | `ease-in` (`--ease-accelerate`) | 1 → 0 |
| Satellite dot → button (hover/focus; paused rests as the dot) | face `width`, `height`; glyph `opacity` | 400ms (`--duration-long-1`) | 0 | `cubic-bezier(0.23, 1, 0.32, 1)` (`--ease-emphasized-decelerate`) | 13px dot ↔ 24px button; the 2px ring stays 2px and the 7px glyph crossfades with the 10px icon |
| Satellite playing | dot ring `scale`, `opacity` | 1600ms loop | 0 | `ease-out` (`--ease-decelerate`) | `scale(1)`/0.35 → `scale(1.6)`/0, only while visible and playing |
| Satellite icon swap | `opacity`, `transform` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | active `scale(1)`/1 ↔ inactive `scale(0.8)`/0, stacked play/pause glyphs |
| Satellite pressed | `transform` | 100ms (`--duration-short-1`) | 0 | — | `scale(1)` → `scale(0.96)` |
| Music mode starts / stops (`html[data-listening]`) | `--art-fade` (registered `<number>`) → mask alphas, blur-layer `opacity`, art bottom radius | 3500ms in (`--horizon-listen-in`) / 1200ms out (`--horizon-listen-out`) | 0 | `cubic-bezier(0.4, 0, 0.2, 1)` (`--ease-calm`) | 0 → 1: crisp rounded rectangle → bottom and sides dissolve, bottom radius 8px → 0 |
| Reduced motion, card | icon `opacity` | 150ms (`--duration-short-3`) | 0 | `linear` | opacity only, no transform; spinner slows to 2.4s |
| Reduced motion, satellite | `opacity` | 0ms on hide / 150ms (`--duration-short-3`) otherwise | 0 | `linear` | instant hide when leaving home; grow/shrink and glyph swap snap; no press scale or pulse |

- **Music-mode art dissolve.** `@property --art-fade` (`<number>`, inherits, initial 0) is transitioned on `.now-playing-art` with the same duration and easing as `.now-playing-glow`, so the glow and the dissolve breathe together. The art carries a two-layer `mask-image` (`mask-composite: intersect`): an eased 8-stop vertical alpha fade from 55% down, and a radial ellipse (`85% 118%` at `50% 0`, opaque to 72%) that keeps the top corners crisp and feathers the sides lower down. Alphas are `calc(1 - k * var(--art-fade))`, so the gradients interpolate with no extra layers. The bottom 42% holds six `backdrop-filter` layers (0.5, 1, 2, 4, 8, 14px), each masked to an overlapping band, with `opacity: var(--art-fade)`. The art is masked, not painted over, so the glow or card surface behind shows through and no colour has to match. Nothing changes layout. Reduced motion: no transition, so the dissolve switches instantly.
- **Hit areas.** The slider's visual bar stays 1.5–2px tall, but its `::before` target is 41px tall at the largest card. The satellite's `::before` target is 40px and grows only right and bottom, so it never adds target area over the Home orb. The card button already carries a 40px target.
- **Pointers.** The satellite grow is gated to `(hover: hover) and (pointer: fine)`; `:focus-visible` grows it for keyboard. A mouse resume sets `data-suppress-hover` until the pointer leaves the orb shell, so the button shrinks back to the dot even with the cursor still over it, and only regrows on the next pointer entry. The Home link comes before the satellite in DOM order, so Tab reaches the orb first and the satellite second.
- **Exit trigger.** The dock sets `data-nav-leaving` on the same frame it starts the home flight, before the route change that lands after the 300ms close. The satellite reads that attribute, so its 100ms exit finishes inside both the 300ms drawer close and the 120ms browser-Back fade. A settled `data-nav-state="home"` also hides it, so a fresh load or a re-revealed Activity copy cannot flash it.
- **Token match.** The satellite enter and grow/shrink use the Day phase row's nav-overlay entrance: 400ms (`--duration-long-1`) on `--ease-emphasized-decelerate`. The exit is shortened to 100ms (`--duration-short-1`, the next scale step down) so it finishes before the shortest nav return, the 120ms browser-Back fade.
- **One face.** The dot and the button are the same element: its width and height animate 13px ↔ 24px from a fixed centre, so the 2px surface ring stays 2px instead of thinning with a `transform: scale`. The 10px icon and the 7px dot glyph are stacked in that face and crossfade over the same 400ms, so leaving hover shrinks one continuous shape.
- **Dot glyph.** The resting 13px dot carries the transport state as a 7px pause or play glyph in `--palette-neutral-50`, the eye colour. Both glyphs stay mounted and crossfade with opacity plus `scale(0.8)` → `scale(1)` over 150ms, so a state flip mid-swap retargets instead of restarting. The play triangle is nudged 0.5px right to read optically centred. The pause uses a compact two-bar path so the bars keep a visible gap at 7px on 1x screens.
- **Reduced motion.** The card keeps the state change as an opacity fade, drops icon and press transforms, and slows the spinner. The satellite hide is instant when leaving home; its grow/shrink and glyph crossfade snap, and its press scale and pulse are removed. The slider fill still tracks the playhead because it communicates progress; the track and thumb stop resizing and fading.
- **Phases.** The satellite dot and the card button both paint `--orb-gradient`, so the four phase gradients (Day, Dawn, Dusk, Night) come from the same token as the nav orb.

- `src/components/home/now-playing-card.tsx` — `NowPlayingCard` (status) and `NowPlayingTimebar` (playhead)
- `src/components/home/now-playing-card.css` — card press, icon fade, music-mode art dissolve (`--art-fade`), slider track, fill and thumb, hit targets, reduced motion
- `src/components/player/player.css` — shared orb-gradient button press 0.95
- `src/components/home/now-playing-card.css` — card play button hover `scale(1.06)` (fine pointer, motion allowed, not while pressed or disabled); same transition as press, glyph and gradient untouched. Chosen over glyph-only, ring and gradient angle/slide variants (gradient stop drift darkened the orb)
- `src/components/player/orb-player.css` — satellite dot/glyph/grow, pulse, 40px target, fine-pointer gate, reduced motion

## Music fade on pause and play (2026-12-08, pf-3x9.103)

Pausing the music fades it to silence; playing fades it back in. One primitive, `createFader` in `src/components/player/audio-fade.ts`, owned by the self-hosted backend handle (`audio-backend.ts`), so the nav orb, the now-playing card, drawers and keyboard all get it through `store.play()` / `store.pause()` with no per-button logic.

| Token (`AUDIO_FADE`) | Value | Why |
| --- | --- | --- |
| `outMs` | 400 | Long enough that the stop is not heard as a cut, short enough to feel like the press. Audio leads the 1200ms `--horizon-listen-out` background dissolve, so the sound stops first and the picture follows |
| `inMs` | 220 | Quick, so pressing play never feels laggy; the gain is already above 0.75 at 150ms |
| `tauFraction` | 0.2 | `setTargetAtTime` time constant = length x 0.2, reaching 99.3% (about -43 dB) at the end. Exponential gain is linear in dB, which is how loudness is heard: ease-out both ways, no linear-to-0 click |

- **Web Audio, not `element.volume`.** The element feeds `source -> gain -> analyser -> destination` (`audio-bands.ts`); the gain param is ramped. iOS Safari ignores `volume`. The ramp lives on the audio clock, so a hidden tab (throttled timers) still fades; the JS timer only calls `element.pause()` afterwards.
- **UI flips first.** The store sets `paused` / `playing` (and so `html[data-listening]` and the dot) on the click; the real `element.pause()` runs after the fade. Measured: `data-listening` and the first gain change land in the same 25ms sample.
- **Interrupts.** Every ramp starts with `cancelScheduledValues` + `setValueAtTime(current)`, so reversing mid-fade continues from the current gain with no jump. A fade-in from a fully paused element starts at 0; a reversed fade-out never paused, so it resumes from where it is.
- **No fade possible** (no Web Audio, suspended or blocked context, external pause from a media key or unplugged headphones, track end): pause cuts at once, the pending fade is dropped, and the next play starts from gain 0 and fades in, so it is never silent. A `pause` event that lost a race with a newer `play()` is ignored.
- **Reduced motion:** fades are kept. They are sound, not movement.
- **Gap:** not tested on real iOS Safari hardware. The graph is standard Web Audio and avoids `volume`; `setTargetAtTime` and `AudioParam.value` reads are supported in current Safari.
- **Sampled (Chromium, test tone):** fade-out gain 1 -> 0.37 -> 0.12 -> 0.05 -> 0.006 over about 400ms; fade-in 0 -> 0.79 at about 150ms; reverse mid-fade 0.035 -> 0.90 -> 1 with no step; rapid x5 ends on the UI state.

## Daily painting card (2026-11-26)

The top-right card is a standard ring host. No pointer spotlight and no tilt remain; the motion is the image placeholder fade, the full-view dialog, the shared card hover ring, and the dialog close control. Tokens are from `src/app/globals.css`.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Painting bytes load | LQIP `opacity` | 400ms (`--duration-long-1`) | 0 | `linear` (`--ease-linear`) | 1 → 0 when `.art-image[data-loaded="true"]`; the LQIP keeps its static `blur(16px) saturate(0.9)` and `scale(1.08)`; the `<img>` itself has no opacity transition |
| Card hover / leave | ring surface `inset`, `border-radius` | 800ms (`--duration-long-3`, `--ring-grow`) | 0 | `cubic-bezier(0.165, 0.84, 0.44, 1)` (`--ease-spring-grow`) | rest `inset: 0`, radius 12px → `inset: calc(var(--ring-grow) * -1 + 1px)`, radius 11px, and back |
| Card hover / leave | ring frame `inset` | 800ms (`--duration-long-3`, `--ring-grow`) | 0 | `cubic-bezier(0.165, 0.84, 0.44, 1)` (`--ease-spring-grow`) | `-1px` → `-grow`, and back; the frame stays exactly 1px wider than the surface |
| Card hover / leave | ring frame `opacity` | 100ms (`--duration-short-1`) | 0 | `linear` (`--ease-linear`) | 0 → 1 on entry, 1 → 0 on leave |
| Fine pointer over the card | ring glow `opacity` | 250ms (`--duration-medium-2`, `--ring-fade`) | 0 | `linear` (`--ease-linear`) | 0 → 1 while the pointer is in the host |
| Fine pointer over the card | ring glow `transform` | 1000ms (`--duration-long-4`, `--ring-follow`) | 0 | `cubic-bezier(0.16, 1, 0.3, 1)` (`--ease-spring-follow`) | follows the pointer's `--ring-mx` / `--ring-my` offset; the 614px glow is masked to the host |
| Full view opens | dialog `transform` | 700ms (`--duration-medium-8`) | 0 | `cubic-bezier(0.22, 1, 0.36, 1)` (`--ease-out-quint`) | `translateY(200px)` → `translateY(0)` (`data-status` `initial` → `open`, one frame after `showModal()`) |
| Full view opens | dialog `opacity` and backdrop `opacity` | 250ms (`--duration-medium-2`) | 0 | `ease` (`--ease-default`) | 0 → 1; dialog and `::backdrop` share the timing; the `rgb(0 0 0 / 0.55)` fill and `blur(3px)` are static |
| Full view opens | `.art-dialog-stage` (painting) `opacity`, `transform` | 600ms (`--duration-long-2`) | 0 | `cubic-bezier(0.2, 0, 0, 1)` (`--ease-reveal`) | opacity 0 + `translate3d(0, 30px, 0)` → rest (`art-dialog-reveal`, `both`) |
| Full view opens | `.art-dialog-copy` (text) `opacity`, `transform` | 600ms (`--duration-long-2`) | 100ms (`.art-dialog-reveal--delay`) | `cubic-bezier(0.2, 0, 0, 1)` (`--ease-reveal`) | same as the stage; ends at 700ms, so the whole open fits the 700ms budget |
| Full view image handoff | `.art-image-main` `opacity` | 220ms (`--duration-short-7`) | 0 | `ease` (`--ease-default`) | 0 → 1 when `.art-image[data-loaded="true"]`, over the cached card-size image (`?width=843`) that sits underneath as an `alt=""`, `aria-hidden` underlay with the same `cover` fit; none under `prefers-reduced-motion`. Card hover/focus prefetches the full file (`?width=1686`) so it is usually cached on open |
| Full view closes (Close, Esc, backdrop) | dialog `transform`, `opacity`; backdrop `opacity` | 300ms (`--duration-medium-5`) | 0 | `ease` (`--ease-default`) | `translateY(0)`, 1 → `translateY(100px)`, 0 (`data-status="close"`); content does not reverse; native `close()` and unmount only after `getAnimations().finished` (1.5s backstop); focus returns to the opener |
| Close control hovered | `background-color` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | 88% `surface-container-low` → `surface-container-high` |
| Close control pressed | `transform` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | `scale(1)` → `scale(0.94)` |

The card has no spotlight, tilt, frame-button press scale or label motion. Its only hover motion is the shared ring above; its only press motion is the dialog close control.

**Reduced motion.** The LQIP `transition` is removed, so the placeholder disappears on the loaded frame. The ring keeps the state change without growth: surface and frame snap to rest, frame `opacity` fades in 100ms (`--duration-short-1`) `linear`, and the glow fades in 250ms (`--duration-medium-2`) `linear` with no transform. The dialog open and close become an opacity crossfade of dialog and backdrop, 150ms (`--duration-short-3`) `linear`, with `transform: none` in every `data-status` and no content reveal (the reveal animation lives inside `prefers-reduced-motion: no-preference`); the close control has `transform: none` and `transition: none`. Focus return and the native modal semantics are unchanged.

**Full view enter/exit source (2026-11-28, pf-enl.19).** Copied from Stripe's bento dialog (`hds-dialog` on stripe.com/en-ca): panel `translateY(200px)` → 0 on `cubic-bezier(.22,1,.36,1)`, overlay fade 250ms in / 300ms out, close `translateY(100px)` 300ms `ease`, content `bento-dialog-reveal` 30px rise with a 100ms stagger on `cubic-bezier(.2,0,0,1)`. Stripe runs the panel 800ms and the reveal 750ms; both are trimmed (700ms / 600ms) so the open ends by 700ms. Kept from ours: the dark scrim and 3px blur (Stripe uses a light tint, no blur). Not ported: Stripe's mobile bottom sheet with drag-to-dismiss. Transitions, not keyframes, drive the panel so a close mid-open retargets from where the panel is; a second close request during the exit is ignored.

### Painting click: shred (2026-11-27, pf-enl.14)

The painting button is the shredder; the card around it opens the full view. State machine `idle → shredding → shredded → exiting → idle`; clicks during `shredding` and `exiting` are ignored, and the button is disabled until the image has loaded. All motion is WAAPI (`fill: both`) with the end state also in CSS (`[data-shred-phase]`), so a re-render or a cancelled animation cannot undo it. Everything is `transform` only. `SHRED_MS` = 120 + 2400 + 200 = 2720ms; the canvas and every strip track share one timeline and are as tall as the whole painting, so the ribbon below the rod is exactly the part that has passed through.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Painting click: catch | canvas + strip tracks `transform` | 120ms (`CATCH_MS`; 40ms down, 80ms back) | 0 | down `cubic-bezier(0.23, 1, 0.32, 1)`, back `cubic-bezier(0.55, 0, 1, 0.45)` | `translateY(0)` → `3px` → `0` (tracks: `-100%` → `calc(-100% + 3px)` → `-100%`) |
| Painting click: catch | `.painting-frame` `transform` | 600ms per cycle × 4 cycles | 120ms | `linear` | juddering `0` → `1.5px` → `0` → `-1.5px` → `0` (`art-card-shake`) |
| Painting click: descent | canvas `transform` | 2400ms (`DESCENT_MS`) | 120ms | `linear` (a motor, not a spring) | `0` → `calc(50% + 4px)` |
| Painting click: descent | strip track `transform` | 2400ms | 120ms | `linear` | `-100%` → `calc(-50% + 4px)`; the slot clips the top only |
| Painting click: descent | each segment's `rotate` | 2400ms | 120ms | `linear`, then the jam ease | `0deg` → its joint angle (curls in as the strip emerges) |
| Painting click: jam | canvas, track | 200ms (`JAM_MS`) | 2520ms | `cubic-bezier(0.23, 1, 0.32, 1)` | rebound `calc(50% + 4px)` → `50%` (tracks `calc(-50% + 4px)` → `-50%`); the jam holds at 50% |

**Ribbon geometry** (`shredStripMotion`, `shred-strips.tsx`). 18 strips (`SHRED_STRIP_COUNT`), each a chain of 24 nested segments (`SHRED_SEGMENTS`) that together cover the painting's height; every segment hangs off its parent's bottom edge (1px overlap hides the seam) and rotates around its own top, so the rotations accumulate into a curve. Only the lower 12 segments (11 joints) are below the slot when the shred jams, so only they bend and darken; the upper half stays straight and is what comes out when the shred finishes. Curl is outward: left-half strips swing left, right-half right, growing with distance from the centre, to `MAX_OUTWARD_BEND` 21deg at the outermost tip (weights `(joint + 1)^0.15`, about 2deg per joint) plus seeded jitter (±1.2deg total, ±0.08deg per joint). Static outward drift up to `MAX_OUTWARD_SWAY` 3px (±0.8px jitter). Tip shade up to `MAX_TIP_SHADE` 0.13 black, blended continuously per segment. The slot is `--shred-bleed` 24px wider than the window each side so outer strips can curl past the painting edge. Ribbons take pointer events only in `shredded`.

**Hover sway** (`use-ribbon-sway.ts`). Off under reduced motion and on `(hover: none)`. Pointer speed is low-passed (`POINTER_TAU` 60ms, EMA) and fades with an 80ms time constant (`POINTER_FADE_TAU`) once 60ms (`POINTER_IDLE`) pass without events. It is applied as a gaussian-weighted force over time, never a per-event kick: `force = −FORCE × tanh(speed / 1500) × exp(−½((i − pointerStrip) / σ)²)`, with `FORCE` 1200deg/s² and `SIGMA` 1.75 strips.

| Part | Setting |
| --- | --- |
| Root spring (each strip) | stiffness 32 (`STIFFNESS`), ±15% seeded variation, damping ratio 0.42; about 0.9Hz, settles in about 2s |
| Lower joints | each follows its parent's angle with stiffness 420 at the first joint → 720 at the tip (`FOLLOW_STIFFNESS_ROOT/TIP`), damping ratio 0.75 (`FOLLOW_RATIO`), `TIP_GAIN` 1.4 spread over the joints, so the wave travels to the tip with a lag |
| Integration | fixed 1/120s step, catch-up capped at 1/30s (frame-rate independent) |
| Limits | root angle soft-clamped by tanh at 14deg (`MAX_ANGLE`) |
| Settle | rAF runs only while there is energy (\|angle\| > 0.01deg or \|velocity\| > 0.1deg/s); then inline `rotate` is cleared and the CSS joint angles resume |

It writes only the `rotate` property (strip root and each lower segment); no React state per frame.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Second click: finish | canvas + strip track `transform` | 1000ms (`FINISH_MS`) | 0 | 12% ramp `cubic-bezier(0.5, 0, 1, 1)` then `linear` | canvas `50%` → `53%` → `100%`; track `-50%` → `-47%` → `0` |
| Second click: ribbons fall | `.shred-strips` `transform`, `opacity` | 650ms (`FALL_MS`) | 1000ms | `cubic-bezier(0.55, 0, 1, 0.45)` | `translateY(0)`, 1 → `translateY(140%)`, 0 |
| Second click: ribbons fall | each strip `transform` | 650ms | 1000ms + 0–60ms stagger from the centre out | `cubic-bezier(0.55, 0, 1, 0.45)` | its sway → extra seeded drift (±8px) and tilt (±6deg) (`shredExitDrift`) |
| Second click: fresh copy | `.art-card-fresh` `transform` | 3150ms (`PRINT_MS`) | 1000ms | `linear` steady feed + `cubic-bezier(0.2, 0, 0, 1)` lurch | `translateY(-100%)` → `0`, ends exactly at 0 |

**Printer feed.** `printFeedKeyframes()` is 21 line feeds (`PRINT_STEP_MS` 150ms). Each step starts 1.5px behind the steady line (`PRINT_PULSE_PX`), lurches onto it over 30% of the step (45ms, `PRINT_PULSE_SHARE`), then follows the linear feed to the next step. The pulse is zero at every step boundary, so the feed never drifts. The fresh copy is the same cached 843w file, then swaps for the real image with no visible change. The exit takes 1000 + 3150 = 4150ms before `idle`.

**Card click.** Clicking the card (anywhere outside the painting button, which calls `stopPropagation`) opens the same full-view dialog as above (700ms open, 300ms close). The keyboard path is the "View full screen" button, visible on focus only, which also receives focus when the dialog closes. The painting has `cursor: pointer`.

**Reduced motion.** No catch shake, descent, curl, sway, fall or printer feed. The click is a 150ms (`REDUCED_CROSSFADE_MS`) `linear` opacity crossfade: the intact canvas fades out in place and jumps to the halfway position (1ms transform, delayed 150ms) once invisible while the jammed ribbons fade in (`art-card-shred-fade-in`, 150ms); the second click fades the ribbons out (150ms) and the canvas jumps back while invisible and fades in; there is no fresh-copy element. A shred already running when the preference flips lands on `shredded` immediately.

**Persistent `will-change: transform`.** While the phase is anything but `idle` (`shredded` included), the canvas, every strip track and every segment (18 × 24 = 432 segments, about 216 in the lower half) keep `will-change: transform` (commit 2458b76). Dropping the promotion when the descent ends makes Chrome re-rasterise the painting and ribbons at pixel-snapped positions: a visible pop of sharpness and a sub-pixel shift exactly as the jam settles, although every transform value is identical. The cost is memory (about 76MB at 2x DPR); a follow-up issue tracks limiting it to the swaying lower-half joints. Under reduced motion `will-change` is `auto` for the animated phases. While a shred is out the card also lifts to `z-index: 2` (and its entrance cell) so the hanging ribbons paint above the rows below; the nav dock stays at 60.

- `src/components/home/art-card/art-card.css` — LQIP opacity, dialog `data-status` transitions, content reveal, close-control hover/press, reduced-motion block
- `src/components/home/art-card/art-card.tsx` — the dialog mounts only while open; it unmounts after the exit finishes
- `src/components/home/art-card/art-dialog.tsx` — `data-status` driver and `requestClose` (all close paths); focus moves to Close on open and returns to the opener on close
- `src/components/home/ring-hover.css` — shared ring surface/frame/glow, pointer follow and reduced-motion path

## Drag canvas - Motion & Stills (2026-11-23)

The live `/work/work-playground` study (Motion & Stills until it was renamed) is the approved canvas prototype inside the WorkDrawer, with the dev panel removed and the locked defaults fixed in `canvas-reader.tsx`. Source: `src/components/canvas/*` and `src/components/work/canvas-reader.tsx`.

### Physics

| Value | Setting |
| --- | --- |
| Momentum decay | `0.95` per 60fps frame; `minVelocity = 0.01` px/frame |
| Pointer to velocity | mouse `0.1`, touch `0.3`; release adds `2×` the last pointer delta |
| Wheel | `0.05` per normalised pixel |
| Click / pan lock | tap within `5px` and `300ms`; clicks blocked for `100ms` after a drag |
| Held keys | acceleration `3.4` px/frame per 60fps frame; cruise `25` px/frame; reduced step `120px` |
| Camera | `CAMERA_Z = 500`; drag zoom to `475`, easing at `0.975` per 60fps frame |
| Parallax | limit `0.025`; easing at `0.82` per 60fps frame |
| Plane crop | texture zoom `1.06` (cover), `1.0` at the viewer focus |
| Video budget | 24 playing on desktop, 6 on mobile (`VIDEO_TUNING`, `video-textures.ts`); visible check every `80ms`; `160px` margin; starts freeze above `3` px/frame, resume below `0.4` after `220ms` |

### Intro timeline

Times are from the first frame with posters ready (or 2.5s in, when they are late). The choreography is the
reference playground's, 3500ms long; ours plays all of it in **2500ms**, chosen by Dat on 2026-12-26 after the 1900
of pf-3x9.164 felt too fast (pf-9cv.33). `INTRO_MS` in `intro.ts` is the one dial: every beat is the reference's time
scaled to it, so the order and the overlaps stay the same at any length. The eases are the power curves in `intro.ts`.

| Beat | Delay | Duration | Ease | Value | Reference |
| --- | --- | --- | --- | --- | --- |
| Plane opacity | 357-893ms stagger | 1429ms | power3.out | 0 -> 1 | 500-1250, 2000 |
| Gray to colour | per-plane opacity delay | 643ms | power3.out | `uGray 1 -> 0` | 900 |
| Texture zoom | 893ms | 1607ms | power3.inOut | `1.3 -> 1` | 1250, 2250 |
| Camera push | 929ms | 1429ms | power4.inOut | z `700 -> 500` | 1300, 2000 |
| Grid spread | 1071ms | 1429ms | power4.inOut | gap `8 ->` measured pitch | 1500, 2000 |
| Intro end | - | 2500ms | - | - | 3500 |
| Videos join | 0 | - | - | they start with the clock | - |
| Reduced motion | - | 200ms | linear | opacity only | - |

The gray reveal is per plane: it starts on that plane's opacity delay, so a tile is grey when it first becomes visible and is in colour before its longer opacity fade ends. Reduced motion pins `uGray` to 0. Input is ignored until the intro ends; an exit can interrupt it at any moment. A slow frame counts for 48ms at most, so on a slow machine the intro stretches instead of skipping.

- `src/components/canvas/intro.ts` — `INTRO_MS`, `INTRO`, `introGray(elapsed, delay)` per plane
- `src/components/canvas/infinite-canvas.tsx` — `updateIntro`, the clock; each plane writes its own `uGray`

### Chrome entrance (pf-h2p.14)

The bottom chrome (the breadcrumb and hint pill) waits for the canvas intro clock, so it never appears over a grid that has not started: `translateY(7px)`, `opacity: 0` and `blur(8px)` to rest over **700ms** (`--duration-medium-8`) on `--ease-calm`. These were the index rows' own values when the pill took them; the rows have since moved to the index entrance (800ms, 10px, `--ease-step-quick`) and the pill has not, on a phone either. The rise settles the pill upward into place, the same direction as the rows. This surface has one chrome cluster, so there is nothing to stagger. Reduced motion: nothing animates (the pill is held at 0 until the intro starts, then is simply there). A 3s fallback reveals it if WebGL cannot start. It runs once per canvas mount with the intro, not on tile opens or viewer closes. Dat kept these values on 2026-12-26 (pf-5lp.71): the pill plays with the 2500ms canvas intro, not with a list, so it does not follow the rows.

| Trigger | Property | Duration | Delay | Easing | From -> to |
| --- | --- | --- | --- | --- | --- |
| Intro clock starts | chrome pill `opacity`, `transform`, `filter` | 700ms | 0 | `--ease-calm` | `0`, `translateY(7px)`, `blur(8px)` -> `1`, none, none |
| Reduced motion | chrome pill | none | | | appears |

- `src/components/work/canvas-reader.css` — `cv-chrome-in`, the 700ms rise and defocus
- `src/components/work/canvas-reader.tsx` — `markIntroStarted`, `data-chrome` pending/in
- `src/components/canvas/infinite-canvas.tsx` — `onIntroStart` fires when the intro clock starts

### Viewer swipe on touch (pf-h2p.45, awaiting Dat's approval)

With a tile open, a finger (or pen) drags the open work and the next one comes in beside it. One model: every work has a fixed place on a strip and one number moves it, so a commit only changes which work is current and a drag can catch the strip at any moment.

| Phase | Value |
| --- | --- |
| Lock | 8px, sideways only (`SWIPE.LOCK_PX`); vertical pans and pinches stay the browser's (`touch-action: pan-y pinch-zoom`) |
| Track | 1:1, no easing. Past the first or last work: iOS rubber band, 0.55 and falling |
| Commit | half the way to the neighbour, or a flick of 0.5px/ms in the drag's own direction (`VIEWER_SWIPE`). Flicking back cancels. A finger still for 90ms before it lifts has no flick |
| Finish | spring, stiffness 320, damping 36, mass 1 (critically damped, 0.35s response), seeded with the release speed; no bounce |
| Spacing | half the screen + half the wider of the two frames + 16px, so no neighbour shows at rest at any mix of ratios |
| Not claimed | 24px at each screen edge (the browser's back swipe), links and buttons, a second finger, a page that is pinch-zoomed in |
| Claimed | once locked, `touchmove` is prevented. Otherwise Chrome times a fling for a fast swipe and spends the next tap on stopping it: that tap sends no click (pf-3x9.173) |
| Clip | the poster stays up; the file loads and plays when the strip stops, and shows on its first presented frame |
| Reduced motion | nothing follows the finger; 40px or a flick swaps the work in place |

- **Hand-over.** The opened piece is a WebGL plane. When a swipe locks, its frame is copied to a 2D canvas in the DOM slide and the plane is dropped in the same commit; the DOM media loads under that still and carries on from the same time.
- **Close mid-swipe.** The flight starts where the strip is drawn; the neighbour fades over `--duration-short-3`.
- **Two pixel spaces.** The drawer is fitted with `zoom` (fit-scale.md): 0.89 on a phone on its side. Pointers and rects are screen px, the strip is layout px; `viewScale()` in `focus-viewer.tsx` is the one crossing.
- **Cost (Chromium, 4x CPU, 390x844):** swipes 17ms a frame; one 50ms frame at the hand-over, one of 33 to 83ms as the clip mounts after the strip has stopped.
- Source: `viewer-swipe.ts` (numbers and decisions, unit tested), `bind-viewer-swipe.ts` (gesture, shared with the case-study lightbox), `strip-media.tsx` (what a neighbour loads), `focus-viewer.tsx`.

### Viewer step by key (pf-5lp.73, awaiting Dat's approval)

ArrowLeft / ArrowRight (and the Previous / Next buttons) use the shared switch, [lightbox-switch.md](./lightbox-switch.md): the
frame glides to the next work's size in 300ms while the two crossfade in the first 180ms. It replaces a box that snapped to the
new size under a 180ms crossfade.

- **The first step leaves the WebGL plane** the way a swipe does: the plane's last frame, copied to a 2D canvas, stands in the
  DOM slide, and the plane is dropped in the same commit. The plane has square corners: the step starts from them and rounds
  them to `--radius-lg` on its way, so they do not pop.
- **One size for every work.** All are fitted to one room (`measureArea`, [lightbox-switch.md](./lightbox-switch.md)), as the
  opened plane and the swiped ones are. A stepped work was fitted to the window before, so two works of one shape differed (1235 and 1253px wide at 1440x900).
- **A clip** comes in as its poster and starts when the step is over; the one that leaves stops at the key.
- **During the open** a key is ignored until the tile has landed (1450ms), as before. A held key is one step.
- **During a swipe** a step goes along with the strip. Round an end, where the strip does not go, it waits for the landing.
- **Close mid-step:** the frame on screen shrinks to the tile with both pictures in it, on the usual 600ms; a click on it takes
  that back.
- `src/components/canvas/focus-viewer.tsx` — `takeOver`, `fromPlane`, `joinSwipe`

### Keyboard (approved 2026-11-27)

The canvas is one focusable region, not one tab stop per tile. A Tab focus, or the focus returned by a keyboard viewer close, selects the centre tile (or the tile the viewer closed on) and gives it the same 1.08x hover lift. While a tile is selected, ArrowLeft/Right/Up/Down glide the selection one grid cell at **700ms power3.inOut** (`cubic-bezier(0.65, 0, 0.35, 1)`), wrapping at both edges and retargeting from the current scroll if another key lands mid-glide. Enter opens the selected tile. Escape clears the selection and returns the surface to continuous pan; a pointer press, wheel or pointer move also clears it. With no tile selected, held arrows keep the existing acceleration/cruise pan (`3.4` px/frame per 60fps frame, cruise `25`). The viewer's own ArrowLeft/ArrowRight slide stepping is unchanged because it runs on the open viewer, not the grid. Reduced motion snaps the scroll and ticks the selection with no glide.

- `src/components/canvas/keyboard-nav.ts` — `KEYBOARD_GLIDE_MS` 700 and the power3.inOut progress
- `src/components/canvas/infinite-canvas.tsx` — `onGridKeyDown`, the capture handler for the focused tile
- `src/components/canvas/tile-hover.ts` — `updateHover`, which gives the focused tile the lift, and `closeTarget`, which keeps the closed tile above siblings

### Open and close (retuned 2026-11-27)

Open and close are each one timeline, owned by `TRANSITION` in `transition.ts`; the DOM viewer is chrome around a WebGL plane, so the media is not swapped mid-flight. On the live study the canvas-owned open still starts from the hover/breath-lifted mesh, so the click does not snap the tile down. The canvas-owned close lands on the resting tile (`plane.tileWidth`/`tileHeight`), not on that lifted mesh: the idle handoff clears hover and starts the breath at 0, so a snapshot of the lifted size would leave the tile a few percent too big until the first idle frame.

Open: the clicked plane's periodic copy glides to the centre for **1000ms power3.inOut** (`glideMs` / `glideProgress`). `centrePlaneScroll` targets `nearestPeriodic(-base, scroll, 2 × halfPeriod)`, so a panned canvas opens the copy nearest the current scroll instead of flying back to the first-load slot. The camera travels to `CAMERA_Z` on the same progress, and the other planes fade over **900ms power3.inOut** (`fadeOutMs` / `fadeOutProgress`). The grow starts **150ms before the glide ends** (`growDelayMs` 850ms) and runs **600ms power3.out** (`growMs` / `growProgress`) to the picture's size in the lightbox's room (`fitArea`, `focusBox`; at most 0.88 × 0.8 of the panel). The glide's target is the middle of that room, not of the canvas: `focusY` px below it, while the crop goes `1.06 -> 1` (`TEXTURE_ZOOM`). The canvas reports opened at **1450ms** (`growDelayMs + growMs`); the close button joins 200ms later and fades in over 180ms. The title chip does not wait for that: it starts with the grow (`growDelayMs` 850ms) and lands with the tile over `growMs` 600ms, `opacity` + a 6px `translate` rise on `--ease-decelerate` (reduced motion: no transition).

Close, first the tile: the viewer holds the focus rect through the **200ms cross-fade window** (`closeCrossFadeMs`) while its caption and close button leave over **150ms** (`closeCaptionMs`; the CSS uses the same literal on `opacity` with `--ease-decelerate`). The featured plane then shrinks focus -> resting tile over **600ms power3.inOut** (`closeShrinkMs` / `closeShrinkProgress`), 200-800ms. Every other plane stays at **opacity 0 until 710ms**, so the grid is not visible under the shrinking media. The grid scroll (`closeScrollOffset`) and lens warp (`closeFadeProgress` on `uStrength`) return on that same 200-800ms clock.

Close, then the grid: the sibling planes are the tail. Their fade starts at **710ms** (`closeSiblingFadeDelayMs`, 85% of the shrink; the featured plane is at 109.5x71 against its 97x64 resting slot) and runs **300ms** (`closeSiblingFadeMs` / `closeSiblingFadeProgress`). The featured tile lands at **800ms** with only the first **10.8%** of the sibling fade visible, and the grid finishes at **1010ms** (`closeTotalMs`). The viewer chrome waits for that tail, so the close hands back an idle, fully painted grid.

The featured plane holds `renderOrder = 2` for the whole close while every sibling stays at 0, so a sibling whose plane overlaps the large focus rect can never paint over the media being closed. The 0/1 hover ordering only applies when idle. `closeTotalMs` is 1010ms, not 800ms: the shrink, scroll and lens all land at 800ms, and the 210ms after that is the intentional sibling fade behind the landed tile. The viewer-owned Arrow close is unchanged.

| Trigger | Property | Duration | Delay | Easing | From -> to |
| --- | --- | --- | --- | --- | --- |
| Tile clicked | grid `scroll` | 1000ms (`glideMs`) | 0 | power3.inOut (`glideProgress`) | current scroll -> `centrePlaneScroll(base, scroll, halfPeriod)` |
| Tile clicked | camera `z` | 1000ms (same) | 0 | power3.inOut | current -> `CAMERA_Z` 500 |
| Tile clicked | other planes `opacity` | 900ms (`fadeOutMs`) | 0 | power3.inOut (`fadeOutProgress`) | 1 -> 0 |
| Tile clicked | plane `scale`, `uPlaneSizes`, `uZoom` | 600ms (`growMs`) | 850ms (`growDelayMs`) | power3.out (`growProgress`) | tile -> `fitArea`, crop `1.06 -> 1` |
| Close | caption + close `opacity` | 150ms (`closeCaptionMs`) | 0 | `ease-out` (`--ease-decelerate`) | 1 -> 0 |
| Close | target plane `scale` | 600ms (`closeShrinkMs`) | 200ms (`closeCrossFadeMs`) | power3.inOut (`closeShrinkProgress`) | focus -> `restWidth` × `restHeight`, crop `1 -> 1.06` |
| Close | grid `scroll` | 600ms (same) | 200ms (`closeCrossFadeMs`) | power3.inOut (`closeScrollOffset`) | focus offset -> pre-open `fromScrollX`/`fromScrollY` |
| Close | lens `uStrength` | 600ms (`closeFadeMs`) | 200ms (`closeCrossFadeMs`) | power3.inOut (`closeFadeProgress`) | 0 -> resting warp (0.23) |
| Close | other planes `opacity` | 300ms (`closeSiblingFadeMs`) | 710ms (`closeSiblingFadeDelayMs`) | power3.inOut (`closeSiblingFadeProgress`) | 0 -> 1 |
| Close | featured plane `renderOrder` | instant | 0 | - | 2 for the whole close; siblings 0 |
| Close, tile lands | target plane at rest | 0 | 0 | - | `tileWidth` x `tileHeight` at 800ms; siblings at 10.8% |
| Close completes | viewer unmount, grid tail done | 0 | 0 | - | sibling fade 1 at `closeTotalMs` 1010ms |
| Reduced motion, open | scroll + plane pose | 0 | 0 | - | one frame: focus pose, canonical `-base` scroll, other planes 0 |
| Reduced motion, close | other planes `opacity` | 200ms (`reducedFadeMs`) | 0 | linear (`reducedOpacity`) | 0 -> 1, then the target is restored at rest on the same 200ms |

After an Arrow step the DOM viewer owns the media and the frame, not the WebGL plane. That close still uses `closeShrinkMs` **600ms**, but it is a WAAPI FLIP from the frame's current transform to the landing tile rect on `cubic-bezier(0, 0, 0.58, 1)`, starting immediately (no 200ms hold); the canvas grid stays hidden and `landClose` reveals the target tile when both the FLIP and the media prep finish. That path's easing is not power3.inOut.

Reduced motion lands directly. The open writes the focus pose, the canonical `-base` scroll, and the other planes at 0 in one frame (`openPlane` reduced branch), with no glide or grow. The close writes the pre-open scroll in one frame, puts the target tile back at rest immediately, and fades the other planes in over **200ms** (`reducedFadeMs` / `reducedOpacity`, linear); there is no shrink, scroll-reverse or lens animation, so the canvas-owned close takes 200ms instead of 1010ms.

### Close invariant (2026-11-25, retimed 2026-11-27)

Dat approved the original invariant on 2026-11-25 (bd pf-9cv.13, PR #121); the 800ms landing and 1010ms grid tail were approved on 2026-11-27 (bd pf-9cv.19, PR #132, `6763810`).

- **Landing then tail.** At **800ms** the shrink, scroll and lens restore all read 1, the target plane is at `tileWidth` x `tileHeight`, and the sibling fade is 10.8% through. At `closeTotalMs` **1010ms** the sibling fade also reads 1, every plane is at rest, and the viewer unmounts. The 210ms between them is the intentional grid tail, not a frozen landing.
- **Within 0.5px.** The target plane's projected rect at the **800ms** landing frame equals the tile's resting rect within **0.5px**, and it holds that rect on the first idle frame and after. Measured: canvas-owned paths **0.0px** (Escape, close button, outside click; video and image; after a resize); the viewer-owned Arrow path **0.5px** on x, **0** on y.
- **Breathing clock.** `landClose` resets `breathIdleSince` to 0 and clears `breathLevel`/`breathActive`/`breathAmplitude`, so the first idle frame restarts the 1s delay and 1.2s fade instead of applying the pre-open idle time in one frame. The canvas-owned close never pauses, so its non-idle frames already reset the clock.

- `src/components/canvas/transition.ts` — `TRANSITION`: `glideMs` 1000, `fadeOutMs` 900, `growDelayMs` 850, `growMs` 600, `closeCaptionMs` 150, `closeCrossFadeMs` 200, `closeShrinkMs` 600, `closeFadeDelayMs` 0, `closeFadeMs` 600, `closeSiblingFadeDelayMs` 710, `closeSiblingFadeMs` 300, `closeTotalMs` 1010, `reducedFadeMs` 200
- `src/components/canvas/transition.ts` — `glideProgress`, power3.inOut over `glideMs`
- `src/components/canvas/transition.ts` — `growProgress`, power3.out after `growDelayMs`
- `src/components/canvas/transition.ts` — `closeFadeProgress`, the lens return on the 200-800ms shrink clock
- `src/components/canvas/transition.ts` — `closeSiblingFadeProgress`, 710-1010ms
- `src/components/canvas/transition.ts` — `closeShrinkProgress`
- `src/components/canvas/transition.ts` — `closeScrollOffset`, the open's scroll run in reverse
- `src/components/canvas/transition.ts` — `resizeOpenScroll`, the retarget used when the grid is rebuilt
- `src/components/canvas/transition.ts` — `closeComplete` at `closeTotalMs`
- `src/components/canvas/wrap.ts` — `nearestPeriodic`
- `src/components/canvas/wrap.ts` — `centrePlaneScroll`
- `src/components/canvas/infinite-canvas.tsx` — the open targets `centrePlaneScroll(...)`
- `src/components/canvas/infinite-canvas.tsx` — `restWidth`/`restHeight` from `plane.tileWidth`/`tileHeight`; `tileWidth`/`tileHeight` from the lifted mesh
- `src/components/canvas/infinite-canvas.tsx` `InfiniteCanvas` — reduced open writes the focus pose in one frame
- `src/components/canvas/tile-hover.ts` — `CLOSE_TARGET_RENDER_ORDER` 2, `closeTarget`, every sibling 0 while closing
- `src/components/canvas/infinite-canvas.tsx` — the lens returns on `closeFadeProgress`
- `src/components/canvas/infinite-canvas.tsx` `InfiniteCanvas` — the close's shrink and reduced fade
- `src/components/canvas/infinite-canvas.tsx` — siblings fade on `closeSiblingFadeProgress`
- `src/components/canvas/infinite-canvas.tsx` — the close lands on `restWidth`/`restHeight`
- `src/components/canvas/infinite-canvas.tsx` `InfiniteCanvas` — the scroll reverse on the shrink timeline
- `src/components/canvas/infinite-canvas.tsx` `InfiniteCanvas` — the close completes at `closeTotalMs`
- `src/components/canvas/infinite-canvas.tsx` — `landClose`
- `src/components/canvas/infinite-canvas.tsx` `InfiniteCanvas` — the breathing clock reset after a DOM close
- `src/components/canvas/infinite-canvas.tsx` — `rebindTransitionAfterResize`
- `src/components/canvas/infinite-canvas.tsx` `InfiniteCanvas` — the rebuilt-grid close also uses the sibling fade
- `src/components/canvas/focus-viewer.tsx` — a canvas-owned close waits `closeTotalMs` before unmounting
- `src/components/canvas/focus-viewer.tsx` — the viewer-owned FLIP, `closeShrinkMs` 600ms
- `src/components/canvas/focus-viewer.tsx` `FocusViewer` — that FLIP's `cubic-bezier(0, 0, 0.58, 1)`, not power3.inOut
- `src/components/canvas/focus-viewer.css` — chrome out 150ms `--ease-decelerate`
- `src/components/canvas/focus-viewer.css` `.cv-viewer[data-ready] .cv-viewer__close` — close button in 180ms after a 200ms delay; the title chip is inline in `focus-viewer.tsx`, on `growDelayMs`/`growMs`

### Exit (approved 2026-11-28; 550ms since pf-9cv.33)

Leaving the study plays an exit before the route changes. Triggers: Esc on the idle grid and browser Back/Forward (the Navigation API holds the traverse, the exit plays, then the same entry is traversed to again; where the traverse cannot be cancelled the drawer's own close plays). The breadcrumb and the project chip play the quick exit instead ("Work canvas - pill quick exit and bottom-pill ring"). Camera, gap and grey hold: the bottom chrome leaves first, then each visible tile fades in place on its own start time, ordered mostly top to bottom with per-cell jitter. With the viewer open, the viewer chrome leaves with the pill and only the open tile fades (the grid behind stays hidden). An open popover (theme row or menu) takes Esc first. A 1.2s cap moves the route on if frames stop. If the study is no longer active when the exit ends (Back landed elsewhere, or it unmounted), the held action is dropped. The GPU release is deferred past the next route's entrance so it never lands on its first frames.

The whole exit takes **550ms** at most, chosen by Dat on 2026-12-26 after 430ms felt too fast (pf-9cv.33; 670ms
before pf-3x9.164). `EXIT_MS` in `exit.ts` is the one dial: every beat is scaled from its place on the 430ms timeline
it was tuned on, so the order and the overlaps stay the same.

| Trigger | Property | Duration | Delay | Easing | From -> to |
| --- | --- | --- | --- | --- | --- |
| Esc / Back | chrome pill `opacity`, 4px drop, `blur(4px)` | 153ms | 0 | `cubic-bezier(0.55, 0, 1, 0.45)` | 1 -> 0 |
| Same | each tile's opacity | 256ms | `77 + 217 × (0.55 × yFrac + 0.45 × cellJitter)` | `cubic-bezier(0.4, 0, 1, 1)` | 1 -> 0 (max end 550ms) |
| Viewer open | viewer caption, title chip, close + pill | 153ms | 0 | `cubic-bezier(0.55, 0, 1, 0.45)` | 1 -> 0 |
| Viewer open | open tile (canvas plane or DOM slide) | 256ms | 77ms | `cubic-bezier(0.4, 0, 1, 1)` | current -> 0 |
| Frames stop | route hand-off | cap 1200ms | — | — | — |
| Reduced motion | grid and chrome `opacity` | 180ms | 0 | linear | 1 -> 0 |
| Unmount | WebGL context loss | idle | 1200ms, then `requestIdleCallback` (timeout 1000ms) | — | — |

- `src/components/canvas/exit.ts` `EXIT_MS` 550, `EXIT` — chrome 153, tile delay 77, spread 217, jitter 0.45, fade 256, reduced 180, cap 1200
- `src/components/canvas/exit.ts` — `exitTileDelay`, the per-tile start time `escapeDecision`
- `src/components/canvas/infinite-canvas.tsx` — `startExit` `startOpenLeave`, the open tile's fade
- `src/components/work/canvas-reader.tsx` `chromeOut` — chrome and tile-fade curves; `CanvasReader` `leave`, the hand-off and cap
- `src/components/work/canvas-reader.tsx` `CanvasReader` — the Esc guard; `CanvasReader` the Navigation API hold and replay
- `src/components/work/drawer-actions.tsx` — `useEscToClose`: one window (bubble) listener runs the study's guard before the drawer's Esc, after any popover's document listener
- `src/components/canvas/teardown.ts` `TEARDOWN` — `TEARDOWN`, the deferred context loss

### Resize during an animation (pf-3x9.189)

Any canvas resize must apply the current animation state and draw in the same task as the size change. A resize
clears the drawing buffer, so a frame left to the next rAF shows an empty or un-posed canvas. Here `resize()` runs
the loop's own pose step, `updatePlanes(0, now)` (`dt` 0 advances no clock), before its one paint.

### Breathing

| Value | Setting |
| --- | --- |
| Amplitude | **±6%** of the plane's resting size (default `0.06`) |
| Period | **5s**, shared by every tile |
| Wave | `0.6` radians of phase per `col + row` grid step, so the ripple runs diagonally; the phase uses the grid index, not the wrapped screen position |
| Curve | `1 + amplitude × sin(2π·t/period - (col + row)·wave)`; the phase is absolute `performance.now` time |
| Idle delay | **1s** after the canvas settles; after a DOM close, counted from `landClose` |
| Fade in | **1.2s** smoothstep amplitude envelope |
| Fade out | **300ms** exponential amplitude ease when a drag, wheel or key glide starts |
| Settle threshold | `0.1` px/frame |
| Render cadence | every rAF; the phase is sampled at native refresh, no frame skipping. Stops when the document or route is hidden |

The amplitude is 0 during the intro, open/close transitions, the viewer and reduced motion. Only the amplitude is enveloped; the phase never resets. On the DOM/viewer-owned close the canvas has been paused behind the viewer, so `landClose` resets `breathIdleSince` and the level to 0; otherwise the first idle frame would apply the pre-open idle time and jump to the full 6% in one frame. The canvas-owned close never pauses, and each non-idle frame already resets the idle clock. The scale is the whole mesh multiplied by the breathing scale, then by the hover scale; the texture crop (`uZoom`) is not touched. Plane edges use analytic 1px coverage (`fwidth`) on top of the render target's 4x MSAA where the target is at or below 10M pixels; the lens pass samples the target linearly.

### Hover

| Value | Setting |
| --- | --- |
| Lift | **1.08×** (slider 1.00-1.20), multiplied on top of the breath |
| In | **280ms**, power3.out |
| Out | **400ms**, power3.inOut |
| Retarget | each plane's tween restarts from the value it had reached, so fast passes and interruptions never jump |
| Pick | one inverse-lens raycast per frame at the last pointer position, idle only (not intro, drag/glide, transition or viewer) |
| Intent | the cursor and the label wait **200ms** on the same tile; leaving or changing tiles cancels the wait. The 1.08x lift is not delayed |
| Label | a pointer-following pill that names the tile's project, clamped inside the canvas; `opacity` 150ms, reduced motion 0ms |
| Cursor | pointer over a tile after the intent, grab in the gaps, grabbing while dragging; no hover on touch |
| Order | idle only: the hovered/tweening plane raises `renderOrder` to 1; the closing featured plane takes 2 above every sibling |
| Reduced motion | cursor change after the same intent, no scale; the label appears without a fade |

- `src/components/canvas/hover.ts` — `intentMs` 200
- `src/components/canvas/tile-hover.ts` — `updateHover`, the intent clock and the cursor/label commit
- `src/components/canvas/infinite-canvas.css` — `.cv-hover-tag`, the label

### Globe lens

Full-screen post-pass: the scene renders into a **1.6×** render target (30% source margin each side) at the canvas DPR capped at 2, and one quad samples it through the aspect-corrected barrel map `t = q × (1/1.6) × (1 + k·r²)`. The centre stays 1:1 with the flat view; the 30% margin keeps edge samples inside the target. One sRGB encode happens in the post pass; the scene target stays linear premultiplied. MSAA is 4x up to 10M target pixels; larger targets use the analytic plane-edge AA. The lens sample is LinearFilter.

| Value | Setting |
| --- | --- |
| Default mode | **globe** |
| Strength | **0.23** (max 0.50) |
| Drag boost | **+0.30** at a fast drag, on top of the base (max 0.30); speed threshold `8` px/frame |
| Vignette | **0.25** (max 0.25), smoothstep rim fade |
| Easing | `0.08` per 60fps frame |
| Flat comparison | `?lens=flat` on the dev route |

### Runtime and performance

The live study pauses the canvas when the route is not active, which stops the rAF and pauses every canvas video; the InfiniteCanvas effect disposes its renderer, render target, textures and video elements on unmount. The capability probe is cached and its context released, so the three open/close cycle test returns to the same context baseline (no leaked canvas contexts). When the desktop budget was 12 videos (it is 24 now, not re-measured), production idle + hover at 1440×900 measured **p95 8.1ms, max 8.9ms**, 0 frames over 17ms and 0 long tasks; GPU WebGL work was ~75ms per 10s with videos and ~23ms per 10s breathing + hover only.

## Work reader — Lenis smooth scroll (2026-11-27)

Approved 2026-11-27 (bd pf-9cv.18; trial merged in PR #133). The case-study reader inside the work drawer is the only surface with Lenis. The window, the index, the canvas and every overlay keep native scrolling. One `SmoothScroll` component is mounted inside the drawer shell (`src/components/work/drawer-shell.tsx`, since pf-5lp.15.2; it used to sit in the root layout and observe the whole body on every page), and it binds a single Lenis to the live `#wd-reader-scroll` element: `wrapper`, `content` (`.wd-reader-column`) and `eventsTarget` are all the reader, so Lenis never sees a wheel outside it. The classes land on the reader, not `<html>`.

| Setting | Value | Why |
| --- | --- | --- |
| Version | `lenis` 1.3.29 | the current stable 1.3.x |
| `lerp` | 0.1 | the reference's smoothing; same value in the trial |
| `autoRaf` | true | Lenis owns one rAF loop; no second clock |
| `wheelMultiplier` | 1 | raw wheel delta, no acceleration |
| `syncTouch` | false | touch is the browser's; no touch preventDefault path |
| `allowNestedScroll` | false | never discover or adopt another nested scroll box |
| Reduced motion | no instance; `.lenis` absent | native scrolling, not a slower lerp |

- **Scope and binding.** `READER_SELECTOR` is `.wd-expand-layer:not([data-phase="closed"]) .wd-drawer-view:not([data-leave]) #wd-reader-scroll`. A `MutationObserver` watches child-list changes and the `data-phase` / `data-leave` attributes, then rebinds: a study swap destroys the old instance and binds the new reader; the index (`#wd-index-scroll`, not matched), the canvas (no `#wd-reader-scroll`) and a closing shell (phase `closed`) get no instance. This is the fix for the trial's `allowNestedScroll: "smooth"` caveat, which auto-adopted the index if it ever overflowed.
- **Exclusions.** The WebGL canvas, its focus viewer and the art dialog carry `data-lenis-prevent` and sit outside this scoped instance. The attributes keep the exclusion explicit if a page-level instance is ever added. Drag, wheel zoom and pan in the canvas keep their own handlers.
- **Native scroll wins.** A pointerdown or keydown inside the reader stops Lenis inertia before its next write (`scrollTo(actualScroll, { immediate: true, force: true })`). A native `scroll` event whose position leaves Lenis' last written value by 2px or more also yields. Without this, the reader's "↑ Top" clicked 120ms into a wheel was pulled back to the wheel's target; measured after the fix it lands at 0.
- **Reduced motion.** The instance is destroyed and `.lenis` is removed; the reader keeps the browser's native scroll. The effect reads `matchMedia("(prefers-reduced-motion: reduce)")` directly as well as the `useReducedMotion` hook, so a reduced-motion load never constructs Lenis while the hook is still on its server snapshot.
- **Hydration.** The first bind is deferred one animation frame and the live preference is checked first. Lenis adds its class to a server-rendered element; doing that during hydration produced an attribute mismatch before the deferral.
- **Rebind evidence.** Live at 1440x900: reader 632 → 1398 over 17 sampled frames; an index forced to 2400px scrolls natively in one frame with no `.lenis`; the injected unrelated scroller never gets `.lenis`; reduced motion jumps 607 in one frame; a study swap leaves the new reader `.lenis` and top 0; the nav top stays 43.52px.
- **Trial history.** The draft trial (PR #133, `fe51dec`) used `allowNestedScroll: "smooth"` on a window instance; reviewer pf-9cv.18 caught that it could adopt any nested scroller. This section records the shipped scoped form.

- `src/components/motion/smooth-scroll.tsx` — the reader selector, one-frame first bind, MutationObserver rebind, the Lenis options, native-scroll yield and pointer/key inertia stop
- `src/components/motion/smooth-scroll.css` — the standard Lenis rules and the `html.lenis` overscroll lock
- `src/components/work/reader.tsx` — the reader scroller and `.wd-reader-column` the instance binds to
- `src/components/canvas/infinite-canvas.tsx` / `focus-viewer.tsx`, `src/components/home/art-card/art-dialog.tsx` — `data-lenis-prevent` on the excluded surfaces
- `src/components/work/drawer-shell.tsx` — the single `SmoothScroll` mount (drawer-scoped; no longer in `src/app/layout.tsx`)
- `src/components/motion/smooth-scroll.test.tsx` — scope, rebind, reduced-motion, pointer/key stop, native-yield, CSS and exclusion coverage

### Widened to every scroll box (2026-12-18)

Dat asked for Lenis everywhere. The shipped routes never scroll the window, so "everywhere" is every scroll box: `TARGETS` in `smooth-scroll.tsx` lists them, one Lenis instance each, bound and destroyed by the same MutationObserver rebind. Bound: the reader (`#wd-reader-scroll`: studies, About, Play), the Work index (`#wd-index-scroll`, which also carries the design-system page) and the art dialog's text (`.art-dialog-copy`). Same options as above. Still native: the WebGL canvas and focus viewer (`data-lenis-prevent`), and the design-system TOC rail. A new scroller gets smoothing by adding a row to `TARGETS`, not a second provider. Known gap: no window-level instance, because nothing scrolls the window.

## Horizon listening swell (2026-11-27)

While "Door to the Cosmos" plays, the home horizon swells and the viewport edge blur deepens; pausing settles both back. `ListeningSync` mirrors the player onto `<html data-listening="true">` when `usePlayerStatus()` is `playing`, and both renderers read that attribute. A dev-only `?listen=1` seeds the same force store without playback; the `?tune=1` tuning panel is a dev tool (dev builds show it by default, production opens it only on that query), and production ships the preset below.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Playback starts | horizon listening value, edge blur radius and height | 3500ms (`--horizon-listen-in`) | 0 | `cubic-bezier(0.4, 0, 0.2, 1)` (`--ease-calm`) | resting horizon → the listening target |
| Playback pauses | same | 1200ms (`--horizon-listen-out`) | 0 | same | current value → the resting horizon |
| Pause mid-ramp | same | remaining travel | not re-armed | same | retargeted from the current value, no jump |
| Reduced motion | the same states, one crossfade | 400ms (`--horizon-listen-reduced`) | 0 | `ease-in-out` (`--ease-standard`) | resting ↔ listening, no per-frame ramp |

The ramp is deliberately asymmetric: the 3.5s in is the calm swell, the 1.2s out makes a pause feel immediate. Both ends rebase from the value on screen, so a pause mid-swell reverses continuously instead of restarting. Reduced motion keeps the brighter state and only crossfades it.

Final `HORIZON_HOME_LISTENING` values (the shipping preset at the panel's default Immersion 1.5):

| Field | Value |
| --- | --- |
| `intensityBoost` | 1.9 |
| `breathePeriod` | 6 |
| `intensityAmp` | 0.95 |
| `blobScale` | 1.8 |
| `blobLift` | 12.6 |
| `blurScale` | 1.5 |
| `edgeBlurMax` | 32 |
| `edgeBlurHeight` | 400 |
| `inDuration` | 3.5 |
| `outDuration` | 1.2 |
| `reducedDuration` | 0.4 |

- **The shader owns the ramp.** A 0..1 `listen` value chases its target on the shader's rAF clock, on `inDuration` / `outDuration` with `--ease-calm` (or one `reducedDuration` crossfade with `--ease-standard`). Nothing transitions a `--horizon-*` token in CSS: the shader observes the attribute and integrates its own clock, so the swell survives a route change and a retarget keeps the current value.
- **The blob blur is a crossfade, not a rebuild.** A second coverage texture is baked once at `blurScale` (`softTexture`); each frame mixes the two samples by `uListen`. The per-frame cost is one extra texture sample, not a filter over the viewport.
- **The edge blur animates the radius.** `--edge-blur-frame-max` and `--edge-blur-frame-height` are registered `<length>` properties, transitioned 3.5s in / 1.2s out on `--ease-calm` (400ms under reduced motion). Do not crossfade two edge stacks: Chrome renders a `backdrop-filter` inside an opacity group against an empty backdrop, so the incoming stack paints nothing until opacity reaches 1 and the blur pops in at the end of the ramp. Interpolating the registered lengths keeps all six band filters live on every frame.
- **The CSS floor stops once the shader owns the picture.** After the shader canvas has fully faded in over the CSS horizon (it is opaque, `alpha: false`) it sets `html[data-horizon-shader-ready]`, and `horizon-motion.css` pauses the drift, breathe and intensity animations (`animation-play-state: paused`; `src/components/horizon/horizon-shader.tsx` `HorizonShader`, `horizon-motion.css`). The flag is removed when the shader unmounts, so the floor animates again after a context loss (a small phase jump is possible in that rare case).
- **The CSS fallback agrees.** `HorizonBackground` paints a second pre-styled blob layer and transitions only its `opacity`; its in/out/reduced durations come from the same preset (`--horizon-listen-in/out/reduced`), so the fallback and the shader match without a token transition.

- `src/components/horizon/listening-sync.tsx` — mirrors the player status onto `<html data-listening="true">`
- `src/components/horizon/listening-sync.tsx` `ListeningSync` — dev-only `?listen=1` override
- `src/components/horizon/horizon-shader.tsx` `HorizonShader` — the in/out ramp: curve, duration and re-base from the current value
- `src/components/horizon/horizon-shader.tsx` — reads the `data-listening` attribute
- `src/components/horizon/horizon-shader.tsx` — mixes the two coverage samples by `uListen`
- `src/components/horizon/horizon-shader.tsx` — bakes the second coverage at `blurScale`
- `src/components/horizon/horizon-preset.ts` — `HORIZON_HOME_LISTENING`
- `src/components/horizon/horizon-motion.css` `.horizon-listen-layer` — the CSS fallback's opacity crossfade and preset durations
- `src/components/edge-blur/viewport-edge-blur.css` `--edge-blur-frame-max` — the registered `<length>` properties
- `src/components/edge-blur/viewport-edge-blur.css` `:root[data-listening="true"] .wd-edge-blur` — 3.5s in / 1.2s out on the edge stack
- `src/components/edge-blur/viewport-edge-blur.css` `:root[data-listening-ramp] .wd-edge-blur` — 400ms reduced-motion edge transition


## Cosmic sky (music mode) (2026-11-27)

Approved 2026-11-27 (bd pf-ixo.3). While the horizon is listening, the top 450px of the viewport (the top half at 1440x900) gains a sky: faint stars at night, a pale aurora by day, dusk and dawn borrowing one of them. Dat chose D3 stars (night) and a D6-style aurora (day, dawn, dusk). It is decorative (`aria-hidden`, `pointer-events-none`) and mounts in `SharedHorizon`, so it survives route changes.

| Layer | Element | z-index | Paints |
| --- | --- | --- | --- |
| The aurora's light on the sky | `.cosmic-sky[data-cosmic-sky-glow]` (fixed, top, 648px), first in the DOM so it is under the curtain | under the edge blur (40) | one small canvas, a cell per 36px, upscaled (see "Cosmic sky — the aurora in the sky") |
| Aurora + stars below the blur | `.cosmic-sky` (fixed, top, 450px: the fixed scene height) | under the edge blur (40) | quarter-res aurora canvas upscaled, then the star canvas |
| Stars in the edge-blur band | `.cosmic-sky--top` | 41 | stars above `--edge-blur-frame-height`, so the 32px blur cannot erase them |
| Reader / nav dock | existing | 50 / 60 | stay above the sky |

The curtain and star roots carry a bottom-fading eased mask (`skyMaskAt`: opaque to 20%, gone by the bottom); the light's root has none, since its pixels are weighted by the same mask and ease out on their own. The band is clamped to the empty content margin, so the z-41 canvas never covers a card or the nav. Stars inside the band are drawn as soft radial glows (local blur = max * (1 - y/h)^2) so the backdrop blur leaves soft points instead of dissolving them.

| Phase | Stars | Aurora | Notes |
| --- | --- | --- | --- |
| night | 1 | 0 | stars only |
| dusk | 0.9 (star gain 1.8) | 0.5 | OKLab colour mix, no white wash |
| dawn | 0 | 0.6 | pale aurora; `dawnAuroraGain` 3 |
| day | 0 | 0.75 | wash 0.58 toward white; the sky stays bright; `dayAuroraGain` 3 |

The two gains multiply the phase's aurora strength (`SKY_TUNING_DEFAULTS`); Dusk and Night have none.

A phase change is a snap, repainted inside the theme view-transition crossfade; palettes re-read from the phase tokens.

| Trigger | Property | Duration | Easing |
| --- | --- | --- | --- |
| Playback starts | opacity of the three sky roots (CSS transition) | 3500ms (`--horizon-listen-in`) | `--ease-calm` |
| Playback pauses | same | 1200ms (`--horizon-listen-out`) | `--ease-calm` |
| Reduced motion | same, one crossfade | 400ms (`--horizon-listen-reduced`) | `--ease-standard` |

The canvases draw at full strength; nothing inside ramps, so the sky cannot drift from the horizon swell. The same preset tokens feed both.

- **Ambient motion.** Star twinkle period 4-9s per star (rest depth 0.4); drift a full lap in about 13 min (far 0.2x, mid 0.5x, near 1x); the aurora's lower edge sways in about 19s and 14s cycles (0.33 and 0.45 rad/s) with brightness pulses every 16s and 23s, while folds and smooth stretches wander (see "The aurora curtain"); a shooting star every 40-75s, night and dusk only.
- **Audio bands** (smoothed, from `audioBands`): bass sways the aurora (x1 + 0.7 bass, eased over 0.25s by `AURORA_SWAY_EASE_S`: a hanging sheet has weight, and the raw 60ms attack made the crisp edge twitch); mid brightens it (x1 + 0.4 mid) and deepens twinkle (+0.3); high adds shimmer and twinkle (+0.15, gain 3 by default); energy lifts overall brightness (x1 + 0.22 energy). All zeros give the resting values, so the time-driven motion is the whole picture. The track is self-hosted on R2 (`audioUrlFor`, `now-playing-track.ts`; [media.md](./media.md)) and falls back to YouTube, whose bands read 0, only with no media base configured. Not checked against the live site: whether R2's headers let the analyser read real bands there.
- **Progressive aurora blur.** The sharp aurora is composed through 5 blur levels crossfaded by height: 1px from the upper curtain's lower edge down (42% of the layer, `AURORA_FOLDS.blurFrom`), so both lower edges stay crisp, up to 28px at the top, curve exponent 1.4. The raster draws 32 columns of real sky past both sides, so the blur never fades or smears the rim. Falls back to the unblurred aurora if the 2D context has no `filter`.
- **Budget.** About 30fps (30ms frames), DPR capped at 1.5, aurora at 1/3+ resolution, rAF stops when not listening, fully faded, the tab is hidden or the work drawer covers it (only while a drawer rests landed over a narrow viewport (`ambient-hold.ts`); wide it keeps running at 15fps and the flights never hold it, pf-3x9.126; `html[data-overlay-open="true"]`, the same flag the horizon shader holds on; `src/components/horizon/cosmic-sky-layer.tsx`), and resumes on close. Resize repaints in the same frame, and the sky is a fixed scene the window crops (see "Cosmic sky — a fixed scene, cropped by the window").
- **Music toggled under a drawer (pf-3x9.126).** State never waits: `ListeningSync` (`src/components/horizon/listening-sync.tsx`) writes `data-listening` the moment the player changes, whatever the drawer is doing. What a drawer changes is rendering only, decided in one place, `src/components/horizon/ambient-hold.ts` (`isAmbientHeld`, `ambientFrameMs`, `subscribeAmbientHold`; layers never read `data-overlay-open` or the 768 query themselves). **Wide (>= 768):** the layers keep running behind the landed drawer at `AMBIENT_COVERED_FRAME_MS` (15fps; one setting for the shader, the sky and the scenes), so the swell plays live in the strip around the panel. **Narrow (< 768, fully covered):** frames are held, and a state change jumps the shader ramp to its end (`settleListen`) so closing shows the current state with no replay; the CSS fades finish invisibly on their own clock. Crossing 768 while open re-evaluates through the same subscription. Perf (headless Chromium, software GL, drawer open, music on, main thread per second): running 123ms script / 269ms task at 1x, 747 / 937 at 4x; held 2 / 49 at 1x, 10 / 159 at 4x. The cost then was the sky aurora's `drawImage` calls (since pf-5lp.77 one buffer upload draws the rays); the 15fps throttle caps it on real GPUs, a software GL box saturates either way.
- **Reduced motion.** Frozen clock (t = 11), no drift, no shooting star, no band reactivity, no per-frame loop once the 400ms fade lands.
- **No 2D context.** `.cosmic-sky-fallback` paints a static CSS version of the same two looks.
- **Tune panel (`?tune=1`, Cosmic sky section).** Star density (default 3.5), star brightness, aurora opacity, aurora speed, blur min 1 / max 28 / curve 1.4, gain bass / mid / high (3) / energy, and a phase override (auto, day, dawn, dusk, night). Stored in `horizon-sky-tuning:v3`. The panel is dev-only: `ListeningTunerDev` mounts it behind `process.env.NODE_ENV !== "production"` (`src/components/horizon/listening-tuner-dev.tsx`), so `?tune=1` does nothing in a production build and production reads the defaults only.

- `src/components/horizon/cosmic-sky.ts` - `AURORA_FADE`, `AURORA_FOLDS`, `walkAuroraSheet`, `SKY_PHASE_PRESET`, `SKY_TUNING_DEFAULTS`, `mapBands`, star pool, `maskGradient`, `edgeBlurAt`
- `src/components/horizon/cosmic-sky-layer.tsx` - the canvases, rAF loop, aurora blur, cleanup
- `src/components/horizon/aurora-raster.ts` - the aurora's pixel buffer: sums the rays' light, one upload per frame
- `src/components/horizon/aurora-glow.ts` - the aurora's light on the sky, made from the raster's pixels
- `src/components/horizon/aurora-color.ts` - OKLab hue turn, chroma gain and mixing
- `src/components/horizon/cosmic-sky.css` - fade timing, z-index, fallback
- `src/components/horizon/sky-tuner-section.tsx` / `sky-tuning.ts` - panel and live store
- `src/components/horizon/cosmic-sky.test.ts` - phase, band, pool, mask and edge-blur coverage
- `src/components/horizon/cosmic-sky-scene.test.ts` - the scene model below

### Cosmic sky — the aurora curtain (pf-5lp.75, pf-5lp.77, pf-5lp.78)

Approved 2026-12-29. Each of the two curtains is one thin sheet hanging in space, seen from the front. Some stretches fold back on themselves and glow, others hang smooth, and the top dissolves into the sky.

- **Fade.** Rays are dense at the lower edge and thin to fully clear at the top of the window (`auroraFade`, a smoothstep in the cached ray). A ray's length scales with the height of its lower edge, so a loud crest still dissolves before the window's top.
- **Folds.** Walking along the sheet, three `bends` with unrelated wavelengths push it sideways. Where they add up past a full turn the sheet doubles back and a column looks through several layers. A layer's brightness is 1 / slope (how edge-on it is) up to `limit`, so folds are bright because of the geometry and move with it.
- **Mix.** One slow field scales the bends from 0 to 1 along the sheet. Smooth is the same sheet with no bend, not a second look, so there is no seam. The field's three waves (`MIX_WAVES`) run in opposite directions, so a stretch grows, shrinks and changes state in place. At rest about 41% of columns hang nearly flat; a 155px side strip at 1440 holds one state for about 17s (median, up to a minute).
- **Lower edge.** 5px soft in a fold, 20px where the sheet is flat or stretched, plus whatever the edge drops inside a raster column so a steep edge never steps.
- **Light adds up.** Rays are summed in `aurora-raster.ts` and one soft shoulder per pixel turns the sum into opacity. Do not clip or stack rays one by one: folds then pop for a frame as they cross a raster column.

| `AURORA_FOLDS` | Value | Turn it to |
| --- | --- | --- |
| `mix.amount` | 0.5 | fold more (1 is all folds) or less (0 is all smooth) |
| `mix.patch` | 640px | make each folded or smooth stretch longer |
| `mix.drift` | 11px/s | make the stretches change sooner |
| `mix.ease` | 0.8 | soften the change from smooth to folded |
| `bends` (`wave`, `lean`, `drift`) | 540 / 337 / 211px, 1 / 0.8 / 0.5, 0.05 / -0.07 / 0.1 rad/s | space folds, deepen them (they need leans adding up past 1), move them |
| `tilt` | 0.3 | hang a fold's layers further apart |
| `sideSoft` | 7px | soften a fold's upright sides |
| `strength` | 1.8 | brighten the whole curtain, smooth parts included |
| `limit` | 2.4 | brighten folds only |
| `edge` (`soft`, `crisp`, `crispAt`) | 20px, 5px, 1.6 | shape the lower edge |
| `blurFrom` | 0.42 | start the blur lower or higher |

`AURORA_FADE` holds the top fade: `clearAt` 0 (the scene height where it is gone) and `curve` 1 (above 1 thins sooner). These are constants, not `?tune=1` sliders; every phase, curtain and width reads them.

- **Cost.** 4x CPU throttle, headed Chromium, 1440 wide, median script time per second against the fade alone: day 236 vs 238ms, dusk 297 vs 304ms, with the same p95 frame time.
- **Known gaps.** The home cards cover most of the sky (about 158px stays open per side at 1440, 390px at 1920, 16px on a phone), so at 1440 the mix shows over time rather than at a glance. The CSS fallback without a 2D canvas has no folds. Brightness steps slightly to the current music level on return from a hidden tab. Below 768px the home music card is hidden, so music, and with it the aurora, cannot be started there. Not yet checked on a real phone, Safari or Firefox (pf-5lp.79).

### Cosmic sky — the aurora in the sky (pf-5lp.81)

Approved 2026-12-30. The curtain used to read as a separate layer: the sky under it did not react and its hue was unrelated to the sky beside it. Three things tie them together; the sky itself is not darkened.

- **Light on the sky.** Made from the curtain's own pixels of the same frame (`aurora-glow.ts`): averaged into cells of 36 scene px (every 2nd raster column and 4th row), spread sideways and downward, pushed below the lower edge, and painted under the curtain. It moves, brightens and changes colour with the curtain, fades on the same CSS transition and is cleared with it. Pixels the sky's mask hides cast none, and it eases to nothing over the last third of its 648px. Cells sit on the scene grid, so a resize only slides it.
- **Hue turned to the sky.** Each curtain's colours turn in OKLab toward the hue the sky shows on that side: `--horizon-base` with that corner's glow over it at its listening alpha (for the left corner `--horizon-1-alpha` x `intensityBoost` x `--horizon-1-listen-damp`; the right corner reads its own), not the glow token alone, which overshoots. Left hands over to right between 10% and 90% of the window. 48 rays per curtain are baked once per phase, and each raster column picks one.
- **Richer chroma.** After the turn, chroma is multiplied at the same lightness, held inside sRGB (`enrich`): the curtain stands out by colour, not by being darker than the sky.

| `AURORA_BLEND` (`cosmic-sky.ts`) | Value | Turn it to |
| --- | --- | --- |
| `follow.amount` | 0.75 | match the sky more (1 takes the glow's hue) or keep the curtain's own (0) |
| `follow.from`, `follow.to` | 0.1, 0.9 | move where left hands over to right (shares of the window) |
| `chroma` | 1.6 | make the curtain's colour richer or paler (1 is the washed phase tokens) |
| `light.strength` | 0.7 | tint the sky more or less |
| `light.spreadX`, `light.spreadY` | 66px, 85px | widen or soften the light (keep above 0; the cell is 36px) |
| `light.drop` | 55px | carry the light further below the lower edge |
| `light.height` | 648px | end the light lower or higher |

The other two numbers for visible strength are `AURORA_FOLDS.strength` (curtain brightness, smooth parts included) and `SKY_PHASE_PRESET[phase].aurora` (one phase; dusk is 0.5 because its turned, richer colours are stronger). The first version of the blend also lightened the lower edge toward white; it was removed because it cost visible strength.

- **Cost.** 4x CPU throttle, 7 alternating runs, before the blend against this one, median script time per second: day 230 to 272ms, dusk 296 to 305ms, p95 frame time 8.1ms for both.
- **Known gaps.** Flicker rose: reversals of 10 or more out of 255 in 30s went day 1 to 11, dawn 2 to 5, dusk 0 to 0 (worst 15). At the loudest passages up to 1.3% of the curtain's pixels are almost fully opaque, so detail inside the brightest folds flattens a little. Dusk's step across the lower edge is above what it was before the blend. The curtain is still darker than the pale sky; true light would need a darker sky. The light is not dithered like the horizon canvas (row steps of at most 1 of 255). The CSS fallback without a 2D canvas has no light and no hue turn. Below 768px the sky is almost grey, so the hue match is loose there. Dusk stars are drawn over the curtain. Not yet checked on a real phone, Safari or Firefox (pf-5lp.79).

### Cosmic sky — a fixed scene, cropped by the window (pf-5lp.43)

Before, every star and aurora column was a fraction of the window (`star.x * width`, `u = x / w`, a `50vh` layer, an aurora raster of `width / round(width / 640)` columns), so a resize stretched the aurora, re-spread the stars and changed their count (49, 67 and 116 detected stars at 1000, 1440 and 1900 wide). Now the sky is a fixed scene and the window is a crop over it. Shrinking hides the edges, growing reveals more, and nothing stretches, re-randomizes or pops.

- **Scene space.** CSS px, origin at the left edge of a 1440px-wide window (`SKY_REF_WIDTH`), y down from the top of the viewport. The scene is `SKY_SCENE_HEIGHT` = 450px tall (`SKY_REF_HEIGHT / 2`: the layer was 50vh at the reference 1440x900), and the layer's mask, the two curtains' lower edges (62% and 42% of 450) and the blur ramp are fractions of that fixed height, not of the window. When this landed, the sky at 1440x900 was pixel-identical to the one before it; the aurora has changed since (below).
- **Anchor.** Horizontally centred: the scene's middle stays under the window's middle (`sceneOffsetX = (width - 1440) / 2`), so a drag crops or reveals both sides equally. Vertically the sky is top-anchored, where the aurora was composed (curtains hang from the top edge and fade out downward under the viewport edge blur); the horizon glow stays at the bottom and responsive. Dev only: `?skyAnchor=left` pins the scene's left edge to the window's (`src/components/dev/sky-anchor-script.ts`, `data-sky-anchor` on `<html>`, kept in `sessionStorage`; `?skyAnchor=center` or `reset` clears it). The layout mounts the script only when `NODE_ENV === "development"` and the sky reads the attribute only behind the same test, so production is always centred and the script, the key and the attribute name are absent from the build.
- **Stars.** Generated in tiles of 1440x450 scene px, a fixed set, tiles -1..2 (scene x -1440..4320), so the star field is periodic with `SKY_PERIOD` 5760px. A star's scene x depends only on its seed and the time: drift is a scene-space scroll that wraps within that fixed period, never within a range that follows the window. The window only decides which copies of the periodic sky are drawn (`starSceneXs`: every copy of a star, one period apart, inside the visible scene range plus the 4px cull), so a resize cannot move a star and windows wider than 4320 (5120, 7680) have no bare strip (tested for both anchors, widths 400..8000, drift times 0s to 24h). The wrap is seamless: a star leaving the period's right edge re-enters as the copy one period to the left. History (pf-5lp.44): the earlier `skyTiles(width, anchor)` widened the wrap range at 4320 wide and above (2880 and above for the dev-only left anchor), so drifted stars jumped when a drag crossed those widths; below 4320 with the centre anchor nothing ever moved. Known gap: a window wider than 5760px sees the same star pattern repeat every 5760px (about one star per 9000px2, not recognisable as a pattern). Tile 0 uses the original seed, so the reference window shows the same stars as before; the other tiles use `seed + tile * 7919`. Every tile has the same star count (`starCount(density)`, 252 at density 3.5: about one per 9000px2), so density per area is constant. Drift is 1.8px/s at drift 1 (the old 13 minute lap per 1440px); shooting stars are drawn in scene px too.
- **Aurora.** Rasterised at one scale, 3 scene px per column (`AURORA_SCALE`; main used `max(3, round(width / 640))`, which is also 3 at the reference). Columns sit on a scene grid and the canvas is placed by `left` (`auroraGrid`), so sliding the scene is a translation of the same picture. The curtain maths takes `u = place on the sheet / 1440`, and the sheet is walked on the scene grid; the side fade is `0.65 + 0.35 |sin(pi u)|` and the brightness pulse repeats every 1.8 reference widths (`wrapDelta`), so any window width has the same pulses and fades as the reference had in 0..1. A crop at another width sees the same layers in the same place (unit tested).
- **Time.** The clock never resets on a resize (`draw(0)` adds nothing), so twinkle, drift, folds and pulses continue.
- **Measured, composited frames (headed Chromium, window bounds; 3440 and the DPR 1.25 runs use viewport emulation).** Stars tracked across 768, 1023, 1024, 1279, 1280, 1920, 2560, 3440 wide and 600 and 1300 tall, reduced motion, centre anchor: 99 to 100% of the stars in the overlap are found again, worst position error 0.5px (0.36px at even widths; a half-pixel offset at odd widths), so spacing and size hold to well under 1px. DPR 1.25 the same (0.37px). Back at 1440 after a slow drag with a music exit and re-entry, a 200-step fast drag, and maximise/restore (3440 wide): 217 of 217 again, 0.00px.
- **Known behaviour.** Stars inside the viewport edge blur band take their softening from `--edge-blur-frame-height`, which follows the page layout, so stars in the top few dozen px can soften differently at another width. A vertical scrollbar narrows the layer (innerWidth 1440, layer 1425), and the scene recentres on the layer. The CSS fallback (no 2D context) is still window-relative: it paints static gradients in percent. Taller windows keep the same 450px sky, so on 3840x2160 it is the top 21%, where it was the top half stretched.

## Motion & Stills - canvas edge blur (2026-11-27)

Approved 2026-11-27 (bd pf-9cv.20; PR #137). The Motion & Stills drag canvas blurs progressively toward its four edges: the centre stays fully sharp and the rim reaches a 16px CSS blur. It lives inside the canvas's three.js render, not in a CSS `backdrop-filter` overlay. The lens pass draws into a linear screen-space target; a half-resolution horizontal Gaussian pass feeds the vertical half in the composite; the composite mixes the blurred copy back by an eased screen-space mask, adds the theme tint, then does the one sRGB encode and the vignette. That is two extra draws, and no compositor layer is added over the WebGL surface.

| Tunable | Value | Uniform |
| --- | --- | --- |
| Band depth | `clamp(56px, 9vw, 160px)`, the same on all four edges | `uEdgeDepth` |
| Peak blur | 16px CSS at the very edge, DPR-aware | `uEdgeRadius` |
| Tint | 8% of `--surface`, in linear space | `uEdgeTint` / `uEdgeTintStrength` |
| Viewer fade | 200ms out while a tile is open or closing, back after the close lands | `uEdgeAmount` |

- The mask is a smoothstep of the normalized distance to the nearest edge, so it is 1 on every edge and corner and 0 at the inner boundary. `edge-blur.test.ts` pins the centre, edges, corners and half-depth values.
- Reduced motion: the blur is static and stays; the 200ms viewer dip snaps with no fade instead.
- `?edgeblur=off`: the work page reads the query and passes `edgeBlur={false}`; the canvas draws the lens straight to the canvas and skips the screen and blur targets. The A/B view is a real no-effect path, not a zeroed uniform.
- Resize and DPR: the screen target is canvas device pixels, the blur target is half of that, the depth is in screen UV and the radius is in blur-target pixels. All re-derive in the resize handler, so a live window resize needs no JS measuring.
- Performance: at 165Hz on the RTX 4090, p50/p95 is 6.1/6.2ms with and without the effect at 1920x1080, 2560x1440 and 2560x1440 DPR2. With Chrome CPU 4x and live video at 2560 DPR2, it is 24.3/42.5ms on vs 24.2/42.5ms off; the 165Hz CPU4 frozen runs are frame-pacing limited and sit within one 6ms cadence step.

- `src/components/canvas/edge-blur.ts` - `EDGE_BLUR`: depth clamp, 16px peak, 8% tint, 200ms fade
- `src/components/canvas/edge-blur.ts` - `edgeBlurDepthPx`, the band depth
- `src/components/canvas/edge-blur.ts` - `edgeBlurRadiusPx`, the DPR-aware peak radius
- `src/components/canvas/edge-blur.ts` - `edgeBlurMask`, the eased mask the shaders mirror
- `src/components/canvas/shaders.ts` - `EDGE_H_FRAGMENT_SHADER`, the horizontal half and the 2x2 downsample
- `src/components/canvas/shaders.ts` - `COMPOSITE_FRAGMENT_SHADER`, vertical half, mask, tint, sRGB encode and vignette
- `src/components/canvas/infinite-canvas.tsx` - `renderScene`: scene, screen target, horizontal pass, composite
- `src/components/canvas/infinite-canvas.tsx` - `edgeBlurTarget` and the viewer suppression
- `src/components/canvas/infinite-canvas.tsx` - `updateEdgeBlur`, the 200ms fade and the reduced-motion snap
- `src/components/canvas/infinite-canvas.tsx` `InfiniteCanvas` - `resize`: screen and blur target sizes, depth and radius
- `src/components/work/canvas-reader.tsx` - passes `edgeBlur` / `edgeBlurSuppressed` to the canvas
- `src/app/(site)/(drawer)/work/[slug]/page.tsx` `?edgeblur` - `?edgeblur=off` maps to `edgeBlur={false}`

## Work index — Motion/3D filter

Approved 2026-11-28 (pf-3x9.9), re-timed 2026-12-25 (pf-3x9.164). Rows leave by rising then fading, and return on a
short rise out of the same blur. Leaving is quicker than arriving. The lengths are `--wd-filter-*` in `entrance.css`, a
phone's in the same block (motion-tokens.md "Filter"); the look and the curves are the approved ones.

| Trigger | Property | Desktop | Phone | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- | --- |
| Rows leave | transform | 240ms | 160ms | i × 16ms, bottom-up over visible rows, cap 6 (phone 4) | `--ease-exit-in` | `translateY(0)` → `translateY(-10px)` |
| Rows leave | opacity, filter | the same, held to 30% | the same, no filter | same | same | 1, none → 0, `--wd-defocus-out` (`blur(8px)`) |
| Rows arrive | opacity, transform, filter | 400ms | 220ms, no filter | i × 40ms, top-down, cap 6 (phone 4) | `--ease-calm` | 0, `translateY(7px)`, `blur(8px)` → rest |
| Reduced motion | opacity | 150ms | 150ms | 0 | ease-out | fade only |

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Pill on/off | `background-color`, `border-color`, `color` | 160ms (`--duration-short-4`) | 0 | `--ease-decelerate` | outlined ↔ filled ink |
| Pill hover, on | `background-color`, `border-color` 8% toward `--surface` | 160ms | 0 | `--ease-decelerate` | `--on-surface` → `color-mix(in oklab, var(--on-surface) 92%, var(--surface))` |
| Pill hover, off | `border-color`, `color` | 160ms | 0 | `--ease-decelerate` | `--outline-variant`, `--on-surface-variant` → `--outline`, `--on-surface` |
| Reduced motion, pill | `background-color`, `border-color`, `color` crossfade | 120ms | 0 | `linear` | — |

### How the rows move (pf-3x9.75, pf-3x9.76)

The motion is played by the Web Animations API (`work-filter-motion.ts`), not by CSS keyframes, because a running
keyframe cannot be retargeted and every interrupt must continue from what is on screen. The timing is read from the
stylesheet on the click and kept for that change.

**One model.** Each row is `in` (moving to rest), `present` or `out` (moving to gone)
(`work-filter-model.ts`). A click only changes the target set. Staying rows keep their phase; a
leaving row turns `out` (even one still entering); a wanted row that was `out` turns back `in`;
a target row with no mounted row mounts `in`, but only while no row is `out` (a swap plays exit,
then entrance). Rows change phase when their motion reports it, not on a timer.

**Handoff rule (every pair of states).** The row's opacity, translateY and blur are read as
painted now, the running animation is cancelled in the same task, and a new one runs from there to
the new target. Entering to leaving, leaving to wanted again, mid-glide to a new glide, rapid
chains: the same rule. Nothing restarts from a keyframe's start.

| Rule | Value |
| --- | --- |
| Remaining duration | full duration x share of the range still to cover: max of opacity (of 1), translateY (of 17px, 7px down to 10px up) and blur (of 8px); a nearly finished fade that reverses is short; under 1% there is nothing to play |
| Stagger | only for a row that starts from rest, judged by what is painted; a row already moving continues at once. The first change after the page opens staggers like any other (until pf-3x9.164 it did not: a landed row still carries `data-work-enter`) |
| Leaving from rest | hold to 30%, then rise 10px, fade and blur; from a painted state, one segment from there to the exit |
| Reduced motion | opacity only, 150ms ease-out, the same handoff and scaling; no transform, blur or glide |
| Drawer entrance rows | `data-work-enter` is removed as the filter takes a row over, after its painted state is read |

**Glide (pf-3x9.76).** Rows that stay when the mounted set changes (leavers unmount, arrivals
mount) FLIP on the row's `translate` (composes with the `transform` above): the viewport corners
(left too: in the grid view a tile changes column), divided by the drawer's `--fit` zoom, are read before the commit, so a running glide, a scroll clamp and scroll anchoring are all in the
measure, and the row plays from where it was to rest. A grid tile whose row changes length also changes size
(`playResize`): its picture starts at the old size over the new one (`scale`) and the caption at the matching distance under
it (`translate`), both on the tile's own clock, 600ms. Text never scales, and the ratio is the same in both rows, so
nothing is stretched.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Survivors after leavers unmount or arrivals mount | `translate` | 600ms (`--wd-filter-glide-duration`; phone 360ms) for a move of 96px or more, else the same share, 200ms floor | 0 | `--ease-expo-out`, the row geometry curve | `<old - new>px <old - new>px` → `0 0` |
| Row off screen before and after | none | | | | |
| Row off screen before, on screen after | as above, from just past the view edge | | | | |
| Reduced motion | none (instant) | | | | |

Arrivals mount at the moment the glide starts and run their entrance on its clock: the space opens
as the entrance begins, and the entrance is staggered after it.

- `src/components/work/work-filter-model.ts` — the phases and transitions (pure)
- `src/components/work/work-filter-motion.ts` — keyframes, handoff, remaining-duration scaling
- `src/components/work/work-index.tsx` — routes every change through the model; snapshot before commit
- `src/components/work/row-glide.ts`, `use-row-glide.ts` — the glide
- `src/components/work/work-filter.ts` — `readFilterTiming`, the timing in force; `src/components/work/entrance.css` holds the values
- `src/components/work/work-index.css` — the pill's fill and hover

## Index pages — List / Grid (pf-3x9.178; the blur pf-3x9.182)

The whole view fades, the layout is swapped while nothing shows, the other view enters row by row on the page entrance's
own rule, blur included (motion-tokens.md "Row stagger", "View change"). No tile travels to its row. `view-change.ts` plays the
exit and the turn-round on the view; the rows' entrance is CSS on the rows (`[data-view-enter]`, `work-list.css`), so the
two never meet on one element. Values: motion-tokens.md "View change".

| Trigger | Property | Duration | Easing | From → to |
| --- | --- | --- | --- | --- |
| Switch, leaving | `opacity`, `filter` | 120ms | ease-out | painted → 0, `blur(8px)` (`--wd-defocus-out`, as a study that leaves) |
| Switch, entering, each tile or row | `opacity`, `transform`, `filter` | 400ms, after its place in the row stagger (80ms a row of tiles, 40ms a list row) | `--ease-emphasized-decelerate` | 0, `translateY(10px)`, `blur(10px)` (`--wd-defocus`; none out of view) → rest |
| Turned round before the swap | the same | the share still to cover | the same | painted → rest, no swap |
| Reduced motion | `opacity` | 120ms each way | ease-out | fade only |
| Switch capsule | path `d` | 180ms, then 220ms after a 120ms hold | the theme picker's | stretches to the other half and closes on it; hover and interruptions too ([segment-highlight.md](./segment-highlight.md)) |
| Switch labels | `color` | `--duration-short-4` | `--ease-decelerate` | as the filter pills |
| Switch, reduced motion | `background-color` | `--duration-short-2` | linear | the fill crossfades, no capsule |
| Tile clip in; out and in at the blank ends of its loop | `opacity` | `--duration-short-9` | `--ease-decelerate` | still ↔ clip |
| Tile clip left, and hovered again | none: a cut between the clip and its own held frame | | | the same picture |
| Other rows of the list, while one is current | `opacity` | `--duration-short-9` | `--ease-emphasized-decelerate` | 1 → 0.4 (tiles: only with reduced motion, 0.6) |

- The swap finishes a filter that is still running (`RowMotionEngine.land`), while nothing shows: the rows that enter are
  the final ones. A filter clicked during the entrance takes each row over from what is painted, as it does on a page load.
- A change during the page's entrance fades the view as it is painted; the breadcrumb, pills and switch play on.
- The exit blurs too: a sharp page that goes and a soft one that comes read as two effects. It is one filter on the
  view, for 7 frames, and turning back plays it down from what is painted.

## Index pages: focus wall (pf-3x9.182; pace and card growth pf-3x9.187)

In the grid a hovered or keyboard-focused tile opens to its whole picture and its neighbours in the row yield. Sizes:
drawer-grid.md "Index grid view". `focus-row.ts` is the arithmetic, `focus-wall.ts` the intent and the frames,
`use-focus-wall.ts` the hook `IndexList` runs; another grid gets it by rendering `IndexList`.

| What | Value | Why |
| --- | --- | --- |
| Open | critically damped spring that is there, bar 1%, after `--wd-wall-open` (`--duration-medium-5`, 300ms): half way in 76ms, 90% in 176ms | no overshoot, so nothing leaves the row |
| Close | the same after `--wd-wall-close` (`--duration-long-1`, 400ms): 90% in 235ms | leaving is calm |
| Card of the open tile | its outline goes `--hover-grow-y` (5px) up and down and `--hover-grow-x` (2.5px) out on each side, on the window's own spring: 300ms in, 400ms out | the home carousel's main card ("Home card hover ring"), as one movement with the window |
| Entering a tile | the frame the pointer enters it, at any speed | Dat, 2026-12-30: waiting for the pointer to slow (1.2px/ms, 40ms) felt dead. A sweep now runs through the row as one movement: at 4000px/s a tile gets about 65% open, at 2000 about 90% |
| Between tiles, captions, rows | the 12px gap is half each tile's; between two rows the open one holds until the next row's edge | crossing never closes anything |
| Leaving | the frame the pointer is more than a gap (12px) outside the grid | that gap keeps a pointer on the outer edge from flickering it |
| Page scrolling under the pointer | waits while the page goes faster than 0.25px/ms (`PAGE_FAST_PX_PER_MS`) and faster than the pointer; asks again 80ms after the last scroll event | rows do not open one after another as they pass; the slow end of a smooth scroll already opens. A pointer that is itself moving faster is answered at once |
| Page loaded, reopened, filtered, resized or changed view under a still pointer | at once | how the pointer got there does not matter |
| Clip | `--duration-medium-5` (300ms, when the window is open) after the tile is chosen, `--duration-short-1` (100ms) for one already loaded to its end; from `thumb.at`, faded in on its first painted frame over `--duration-short-9` | only the download waits: a sweep of 2000px/s or more loads next to nothing. Left before it shows, it is dropped at once |
| Clip, left | stops on its frame; `--duration-short-9` later that frame is on a canvas and the video is dropped | a clip never jumps back (pf-3x9.191), and a quick return finds the same video |

- **A clip goes on from the picture the tile shows** (`tile-clip.tsx`, pf-3x9.191; before, the still faded back and every hover
  started over). The still: from `thumb.at`. A held frame: from its second, which travels as `#t=`; the canvas covers the new
  video until it has painted. Left over the blank ends of its loop, the still is up, so it starts from the still. The place and
  the frame are kept per clip, outside the tile, so a filter, a view change, a resize and Back need nothing of their own.
- **Why not paused videos.** 19 of them, 9MB each: 550MB more memory, each goes on downloading and keeps its connection, and over
  HTTP/1.1 the 7th clip waited 5.4s for its first frame instead of 0.35s. A canvas is 1.6MB and one video plays at a time.
- **Tokens give the length, a spring gives the curve** (pf-3x9.187; before, the rates 14 and 10 belonged to nothing).
  `rateFor(ms)` turns a duration into the rate. A cubic-bezier would jump in speed each time the pointer changes its mind half
  way; the spring carries on from the speed it has. To retune, change the two tokens in `entrance.css`, nothing else.
- **The card grows, over its box** (Dat, 2026-12-30: "grow slightly like the main card on the homepage carousel"; before, the
  picture swelled inside a fixed frame). `grownWindow()` (focus-row.ts) gives one `transform` and one `clip-path` for the frame:
  the outline is the window plus the growth, and the picture, still and clip in one box, scales evenly with the height about the
  window's middle (1.028 on a large tile, 1.042 on a small one at 1440). There is no second zoom. The 12px corners stay 12px.
  Cells, neighbours' slots, captions and the page stay where they are: 9.5px are left to a neighbour, 31px to the next row, and
  the outer edges go 2.5px past the column. A row of one, with no window to open, has this alone.
- **It runs on the window's spring, not on the carousel's 800ms.** The top and the sides have to arrive together, or the card
  opens and then swells. It also shows on a quick pass: 3px of the 5 at 4000px/s, 4.4 at 2000.
- **The caption stays put**, 7px under the open card (12 at rest). Moved along, it would drop out of line with the other captions
  of its row and shift text being read.
- **Hover does not see the growth.** `pointedAt()` and `rowAt()` go by the windows and the rows. The 5 and 2.5px lie inside what the
  open tile holds anyway (12px past the grid, half a gap beside a neighbour), so the grown edge cannot flicker.
- **One rule holds the row.** All windows of a row run on one linear spring at one rate and their targets add up to the row, so
  the sum, the gaps and the edges hold in every frame, however often it is retargeted (measured: within 0.13px).
- **The hover rule: a tile answers to where the pointer is, not to the event that brought it.** `wanted()` (focus-wall.ts) is
  the one answer, from `PointerSpot.over()` (`src/lib/pointer-spot.ts`: the last place on screen, whether something covers the
  view there, and `:hover` for a pointer that has not moved since the page came up). What it says is opened there and then. A new
  way for tiles to get under the pointer only calls `look()`; never add a timer, a speed check or a guard of its own. Any other hover surface that scrolls or changes under the pointer starts from
  `PointerSpot`. The growth never waits for the clip.
- **The pointer decides, not the device.** A mouse or a pen counts on a laptop that reports its touch screen first; a finger,
  and the mouse event a browser makes up after a tap, never do.
- **No oscillation, by geometry, not time** (`pointedAt()`, focus-row.ts). The tile is the one seen under the pointer, with one
  exception: an edge that passes under the pointer changes nothing. While the pointer is inside the window the open tile is
  heading for, another tile takes over only when the pointer itself has gone more than a gap towards it since the open one was
  chosen. A row in motion is always a mix of its own layouts, so a tile's window never reaches past the one it has when open:
  a tile chosen where it is seen ends up covering that point, and a still or trembling pointer gets at most one change. Measured
  on 294 resting places on and beside every kind of edge: at most one change. A click goes to the tile seen at the press.
- **Nothing dims.** The 60% dim said the same thing as the yielding neighbours, on 19 tiles, ahead of the growth; the two
  competed. With reduced motion nothing moves, so the dim is the signal there.
- **Cost.** Written per frame on two or three tiles: `transform` and `clip-path`, straight on the elements. A custom property on
  the link did the same at three times the style cost, because everything under it inherits. No layout, no `will-change`
  (measured: no gain). At 1x CPU the p95 frame is 9ms; at 4x the median is 12 to 24ms while a row moves. The
  growing card costs what the growing picture did (4x: median 7.6ms for both, p95 12.5 and 13.5ms, measured in turns).
  Answering every tile of a constant sweep costs no more than the version that ignored them (4x: median 8.0ms, p95 15ms for both);
  a scroll does, because tiles now open in its slow end (4x p95 9.6 to 15ms).
- **Filter and resize.** `measure()` reads the layout again; a window that was showing something sets off from there. A tile left
  alone opens in place.
- **Keyboard** opens at once and wins until the pointer moves; when the pointer leaves, the focused tile opens again.

## Work drawer — breadcrumb title ticker (2026-11-30, pf-3x9.19)

The shared ticker. A current-page title wider than its 240px box becomes a seamless one-way ticker; a title
that fits stays still. Approved 2026-11-30.

| Item | Value |
| --- | --- |
| Copies | The title twice, 32px apart; the second copy is `aria-hidden` |
| Hold | 1.5s, only before the first run |
| Run | `transform: translateX(0)` → `translateX(-(textWidth + 32px))`, `linear`, `iterations: Infinity` |
| Speed | 30px/s (duration = distance / 30, ~10s for the 266px Tribeca title) |
| Wrap | The second copy lands where the first began, so the cycle reset has no jump |
| Fade | Mask, both edges 24px; `--fade-end` fixed, `--fade-start` 0 → 24px over 300ms `ease-out` as the run starts |
| Resize | A text-width change cancels and rebuilds the run (fresh 1.5s hold) |
| Hidden tab | Both animations pause on `visibilitychange` and resume on return |
| Reduced motion | No run, clip or fade: the whole title shows, on its own line and wrapped if it needs to (pf-h2p.41). On the canvas, one line with the right fade while a tile is open |

- Only `transform` and the registered `--fade-start` animate; no layout property moves.
- The distance is `layoutWidth(text) + 32`: the fractional computed width (`getComputedStyle().width`),
  not the rounded `offsetWidth` and not a bounding rect, so the drawer's entrance scale on a parent
  does not change the loop and it is not half a pixel off (pf-3x9.20).
- First paint (before JS measures): the right fade comes from CSS alone. The clip is a scroll
  container; `animation-timeline: scroll(self inline)` is active only when the title overflows, and
  holds `--fade-end` at 24px. A fitting title never runs it. After measuring, `data-measured` hands
  over to `data-overflow` with no visual change. Without scroll-driven animations: hard clip until measured.
- `src/components/work/ticker.tsx` — `Ticker`: measure, ResizeObserver, the WAAPI pair; pauses in a hidden tab (facts also off screen)
- `src/components/work/ticker.css` — `.wd-ticker-clip` / `-track` / `-text`, the mask and `@property`
- Users: the footer's Previous / Next titles (pf-h2p.48, `project-nav.css`; below 768 in a 10ch window, still and faded under reduced motion), the breadcrumb title (`breadcrumb.css` adds the underline) and a study's Type / Year / Client (pf-h2p.48,
  `project-nav.css`): same values, only on overflow. The client gives way first; the second copy is positioned so it
  never widens its cell. Reduced motion wraps the value. No hover or focus behaviour beyond the `title` tooltip.

## Home carousel — left edge peek hover intent (2026-11-30, pf-3x9.21)

The home carousel's left edge peek (the one-column shift that brings the previous card in) opens
only after a fine pointer has rested in the left-edge band for 300ms, so a pointer crossing the
edge on its way to the featured card never shifts the row. Approved 2026-11-30.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Pointer enters the left band, closed | hover intent timer | 300ms (`--duration-medium-5`) | 0 | — | scheduled → the peek's own reveal, only if the pointer is still in the band |
| Pointer leaves before 300ms | hover intent timer | — | — | — | cancelled, the row never moves |
| Pointer leaves the open zone | peek retract | unchanged: `leaveMs` 120ms then the 350ms retract | 0 | — | open → rest |

- Enter-only: once open, the band widens over the previous card and moves inside it need no wait; leaving keeps the existing 120ms `leaveMs` and retract.
- Re-checked before opening: the timer asks `hoverWant()` again, so a leave, scroll, resize, a step in flight or a frozen row cannot open it late.
- Cancelled on leave, close, a step's close, the reader's freeze and unmount; the timer is cleared in one `clearIntent` helper.
- Fine pointers only, through the existing `(hover: hover) and (pointer: fine)` gate; touch never gets the peek. Reduced motion keeps the intent delay and only the reveal becomes the 120ms fade.
- `HOVER_INTENT_MS = 300` is a TS constant so it runs before CSS loads.
- `src/components/home/carousel/hover-peek.ts` — `HOVER_INTENT_MS = 300`
- `src/components/home/carousel/home-carousel.tsx` — `clearIntent`, the one cancel path
- `src/components/home/carousel/home-carousel.tsx` — the intent timer and its `hoverWant()` re-check
- `src/components/home/carousel/hover-peek.test.tsx` `HomeCarousel` — pass-through does not open, a 300ms rest does

## Overlay scrollbar (2026-11-30, pf-3x9.22)

The drawer's scrollers (reader, index, section panels) and the home art dialog's text column hide the
native bar and draw a thumb in a sibling layer above the blur bands, so the top blur never touches it
and its fade is ours to time. Approved 2026-11-30.

| Trigger | Property | Duration | Easing | From → to |
| --- | --- | --- | --- | --- |
| Content starts overflowing | opacity + translateX | 180ms | `--ease-decelerate` (ease-out) | 0, 4px → 1, 0 |
| Content stops overflowing | opacity + translateX | 120ms | `--ease-accelerate` (ease-in) | 1, 0 → 0, 4px |
| Thumb length changes after a filter settles | height + transform | 240ms | `--ease-decelerate` | old → new |
| Thumb hover / drag | width, colour | 150ms | `--ease-default` | 6px → 8px |

- Frozen geometry: while there is no overflow the thumb keeps its last size and position, so the exit
  fades a thumb of the same length instead of snapping to the full track.
- Scroll intent at click time: a caller that is about to change the content height sends
  `wd:scroll-intent` (`announceScrollIntent`). The /work filter sends the predicted height (current
  height minus the leaving rows) so the fade starts on the click's own frame, not when the rows finally
  drop out of layout; arriving rows trigger a synchronous re-measure on commit. The prediction only
  drives show/hide; geometry stays frozen until the exit ends, then eases (240ms) to the new length.
- Reduced motion: opacity only (no slide), and no thumb length or hover easing.
- No layout shift: the bar overlays the panel (the native gutter is gone). Touch keeps this bar visible.
- `src/components/ui/overlay-scrollbar.tsx` — measure, intent, drag; `.css` — timings above

## Drawer — "↑ Top" scroll-linked fade (2026-12-01, pf-3x9.25)

"↑ Top" fades with the scroll instead of popping on at a cut-off. Dat approved on 2026-12-01.

- Opacity is `--top-fade`, written by `useShowTop` from `scrollTop` on one rAF per scroll burst (no React render per frame): 0 → 1, linear, and back on the way up. No CSS transition: the value already moves with the scroll.
- Threshold: it starts after one panel height of scroll and is full 0.35 of a height later (`topFade`), on every page. Both are clamped to what the page can scroll, so on a short page it still reaches 1 at the very bottom.
- At 0: `visibility: hidden` and `pointer-events: none`, so it leaves the tab order and the accessibility tree.
- Reduced motion: unchanged (opacity only, driven by the user's own scroll).
- Where: every width but the phone layout's (`--wd-rail-display`, pf-3x9.169). Hover colour is for a mouse only.
- `src/components/work/use-show-top.ts`, `reader-rail.tsx`; `reader.css` (`.wd-rail-top`); `work-index.css` (`.wd-index-rail`)

## Shared scroll tween (2026-12-04, pf-90n; curve pf-5lp.28, length pf-3x9.164)

Every programmatic back-to-top scroll, and the About "Show less" scroll, runs one rAF tween of the panel's
`scrollTop` (`tweenScrollTop`) instead of native `scrollTo({ behavior: "smooth" })`, whose fixed near-linear curve read
as robotic.

| Trigger | Property | Duration | Easing | From -> to |
| --- | --- | --- | --- | --- |
| "↑ Top" in the rail, any panel, every width but a phone's | scroller `scrollTop` | 600ms, plus up to 300ms by distance: 675ms at 1000px, 900ms from 4000px | `--ease-scroll-settle`, `cubic-bezier(0.55, 0, 0.1, 1)`, solved in JS (Newton plus bisection) | current -> 0 |
| About "Show less" | scroller `scrollTop` | the panel's own, 850ms | the panel's own, `cubic-bezier(0.77, 0, 0.175, 1)` | start -> `min(start, max after collapse)` |

- **Callers.** Those two are all of them. A phone has no "↑ Top". The scroll ruler uses the browser's own scroll, and no page mounts it.
- **History.** 900-1200ms on `(0.77, 0, 0.175, 1)` (pf-90n), then 1100-1500ms on today's curve (pf-5lp.28), whose short
  ease-in and long tail fixed a stop that read as abrupt. The curve is what fixed it, so the length could come down.
- The length is TS constants (`SCROLL_DURATION_MIN`, `_MAX`, `SCROLL_FULL_PX`): it is worked out per jump and no
  stylesheet plays it. The curve is a token, read when the tween starts.
- One tween per scroller: a second click restarts from the current position, no stacking. Wheel, touch, key or
  pointer input cancels it where it is; the About scroll is handed over instead ("Scroll on collapse"). Reduced motion
  jumps at once.
- The tween writes `scroll-behavior: auto` on the scroller for its length, so a CSS `scroll-behavior: smooth` rule
  cannot make each write lag. None exists today. No `scroll-snap`.
- Focus still moves to the panel's title on "↑ Top", with `preventScroll: true`, so it never scrolls or shifts layout.
- Rejected curves (live A/B): `cubic-bezier(0.65, 0, 0.35, 1)` and `cubic-bezier(0.37, 0, 0.63, 1)` at 600 to
  1000ms, and 0.77 at 600 to 1000ms (it held still about 50ms and braked sharply over its last 17%).
- Measured (1440x900, Chromium): 300px in 590ms, 1000px in 659ms, 3445px in 847ms, 9212px in 899ms; every one lands on
  exactly 0. The curve and the lengths are covered by `scroll-tween.test.ts`.
- `src/components/motion/scroll-tween.ts` (constants, `tweenScrollTop`), `src/components/work/reader-rail.tsx`
  (`scrollToTop`), `src/components/about/read-more.tsx` (`followCollapse`)

## Case-study media zoom (2026-12-02, pf-2qb.5; retuned pf-3x9.33)

Clicking an image or video in a case study opens it in a native modal `<dialog>` lightbox. The picture FLIPs between the thumbnail's rect and its fitted rect (the room between the nav and the dots, at most 92% by 90% of the screen: [lightbox-switch.md](./lightbox-switch.md)) with `transform` only, on the daily painting's full-view timing, retuned to a 450ms in-out cubic. WAAPI in `media-zoom.tsx`; the backdrop is CSS keyed on `data-status` (`initial` → `open` → `close`), as in `.art-dialog`.

| Trigger | Property | Duration | Delay | Easing | Values |
| --- | --- | --- | --- | --- | --- |
| Zoom opens | picture `transform` | 450ms | 0 | `cubic-bezier(0.65, 0, 0.35, 1)` (in-out cubic) | thumbnail pose (`translate` + `scale`, origin top left) → `none` |
| Zoom opens | `::backdrop` `opacity` | 250ms (`--duration-medium-2`) | 0, on the flight's first frame | `ease` (`--ease-default`) | 0 → 1; the `--scrim-lightbox` fill (55% black, 80% in the phone layout) is static, no blur |
| Zoom opens | close button and position dots `opacity` | 250ms (`--duration-medium-2`) | 0, on the flight's first frame | `ease` (`--ease-default`) | 0 → 1 |
| Zoom closes (Close, Esc, click) | picture `transform` | 300ms (`--duration-medium-5`) | 0 | `cubic-bezier(0.65, 0, 0.35, 1)` (in-out cubic) | the pose it is showing (mid-flight if closed early) → the thumbnail pose; the dialog closes after it finishes (1.5s backstop) |
| Zoom closes | `::backdrop`, close button and position dots `opacity` | 300ms (`--duration-medium-5`) | 0 | `ease` (`--ease-default`) | 1 → 0 |
| A step by key or dot | the frame, both pictures' `transform` and `clip-path` | 300ms (`--lightbox-step`, `--duration-medium-5`) | until the new picture is decoded, 250ms at most | `ease` (`--lightbox-step-ease`, `--ease-default`) | the frame on screen → the new piece's fitted rect, 12px corners throughout |
| A step by key or dot | the picture on top (the new one), `opacity` | 180ms (`--lightbox-step-fade`, `--duration-short-6`) | with the frame | `--ease-step-quick` (`--lightbox-step-fade-ease`) | 0 → 1; the old one below stays at 1 and goes 1 → 0 in the 120ms after, covered |
| A step by key or dot | a clip's transport bar, `opacity` | 100ms (`--duration-short-1`) out, 170ms back | out at the key, back when its clip has arrived | `ease-out` (`--ease-decelerate`) | 1 → 0, 0 → 1 |
| A step | the position dots | 220ms (`--duration-short-7`) | 0, at the key | `--ease-step-quick` | "Position dots", below |
| Close control pressed | `transform` | 150ms (`--duration-short-3`) | 0 | `ease-out` (`--ease-decelerate`) | `scale(1)` → `scale(0.94)` |

The open waits for the full-res picture's `decode()` (or the clip's seeded `seeked`) before it hides the thumbnail and starts the 450ms flight, capped at 250ms; the thumbnail stays visible until then and only `data-flying` hides it. `data-status` flips to `open` in that same `fly()` call, so the scrim, the close button and the dots fade in with the flight instead of dimming the page during the decode wait. The backdrop is opacity only: no `backdrop-filter` blur, so the drawer is not re-composited each frame. A video keeps its time: the lightbox is seeded from the thumbnail's `currentTime`, the thumbnail pauses on the lightbox's `playing`, and on close it seeks to the lightbox time + 300ms and plays hidden until the return flight and that seek land.

The frame clips to its `--radius-lg` (12px) corners and the inner `.wd-lightbox-media` carries no background or radius of its own: a second clip let the grey `.media` surface show through the antialiased corner as a light hairline. The frame draws no shadow in any phase.

A video plays on as a muted loop with no controls (`loopMuted`). Esc is taken on `document`, ahead of the drawer's window listener, so one Esc closes the lightbox and the next steps the drawer. **Reduced motion:** the flight becomes a 150ms linear opacity crossfade of the picture, the frame/close transitions and the backdrop use 160ms (`--duration-short-4`) `linear`. A step is a 160ms crossfade of the two pictures where they stand; the frame does not change size.

**Stepping, in reading order.** ArrowLeft/ArrowRight step through the study inside the open lightbox, wrapping at both ends like the canvas viewer. The group is in reading order, not DOM order: a masonry row deals its figures into columns, so each cell carries the index it had in the source and a step follows the order the figures were written in rather than down column 1, then column 2. Non-masonry studies keep DOM order, which is the Tab order. The dots at the foot of the screen show it ("Position dots", next).

**A step in place: one frame that changes size.** The arrow keys and the dots use the switch every lightbox shares:
[lightbox-switch.md](./lightbox-switch.md) has its model, its interruption rules and its numbers. What is this lightbox's own:

- **A step during the opening flight** takes over the flight's frame. A step before the flight has begun (the decode wait)
  puts the new piece in the frame that is about to fly.
- **A close mid-step** flies to the thumbnail of the piece that shows the most; to one off screen it fades as one.
- **Clips.** The new one comes in as its poster, already loading, and plays when the step is over (about 320ms after the
  key). The old one stops at the key, on its frame. The transport bar leaves at the key and comes back at rest, so it is
  never seen scaled. Once a clip with sound has been shown, the page's own clips stay quiet until the lightbox closes
  (`audio-state.ts`).
- **On the frame and the page, not the strip:** the strip's `transform` is the swipe's.

**Room for the dots.** One rule at every size: a band at the foot of the screen (`--zoom-band`), `max(5dvh, 44px + home
indicator)`. No picture reaches into it, and the row is in the middle of what is above the home indicator, so it stands half
way between the lowest a picture can reach and the bottom edge. **It never moves with the picture**, on a step or a swipe:
the rule reads the screen only (22 to 30px from the foot to the dots' centre). Only a resize, a turn of the phone or the
address bar moves it. Tried and dropped: a row centred under each picture (round 1); it travelled between pieces.

Above, the picture starts 12px under the nav, or under the X where there is no nav, and it stands in the middle of what is
left between that and the band (pf-5lp.73; it was 5dvh from the top, over the nav). A tall piece is 498px high at 1366x650
and 736 at 1440x900. A study with one piece has no band, only 5dvh. The row lies under the picture (`z-index`), which flies over it.

**Layers of their own.** The X and each dot carry `will-change` for good. Without it Chrome paints them into a screen-sized
layer with whatever the moving pictures do not overlap, and builds that layer anew two or three times in a swipe; each dot
got a new layer for the length of a step. On a phone's tile budget a new layer is on screen before it has pixels, so the X
and the dots blinked while their DOM never changed. Reproduced with Chrome's `force-gpu-mem-available-mb=12`
and `num-raster-threads=1` switches and 4x slow CPU at 412x915: missing from 22 of 30 composited frames, and from none with the layers.
Anything else that stands still over the pictures needs the same.

**Dim.** `--scrim-lightbox`: the dialog's 55%, and 80% where the nav is a dock (`mq.phoneNav`). The bar was under the scrim
all along (white 255 → 115, as the page): it read strongly because on a phone it lies next to the dots, and 55% leaves its
labels 4.2:1. At 80% they have 1.6:1, by day and at night, and the smallest dot has 3.2:1 on the bar (1.9:1 at 55%).

**The phone's nav bar fades out** (`mq.phoneNav`; `nav-dock.css`). The dots stand where the bar is, so it goes while the
lightbox is open: `opacity` only, on the scrim's clock both ways (250ms `--duration-medium-2` out, 300ms
`--duration-medium-5` back, `ease`; 160ms linear under reduced motion), a head that is out of the nav with it. The rule reads
the open dialog (`:root:has(.wd-lightbox[data-status="open"])`), so whatever takes the dialog away brings the bar back, also
from halfway. No layout change; the modal dialog keeps the bar from focus and touch. Elsewhere the nav stays under the scrim.

**Focus.** On open it goes to the dialog, not to the close button: a script-focused button gets its ring on the first key
press, whatever the key. An arrow step puts it back on the dialog.

**Swipe on touch (pf-3x9.173).** The playground viewer's gesture and numbers ("Viewer swipe on touch"), so a finger learns
one thing: 8px lock, 1:1, commit at half the way or a 0.5px/ms flick, the same critically damped spring seeded with the
release speed. What differs:

- **It goes round.** The first piece follows the last, as for the keys and the dots, so there is no end to resist at. The
  strip model takes this as an option (`openStrip(…, { loop: true })`): a piece then has a *place* on the strip next to its
  index, and places go on past the last index and below 0. From the last piece to the first is one screen like any other
  step, not a race back across the set. In a study of two the other piece stands on both sides, as two frames. A study of
  one does not swipe. The playground viewer does not ask for it and keeps its rubber band.
- **A screen apart.** Each piece stands on a screen of its own, 100vw + 16px from the next, in CSS units: a resize or a
  turn of the phone keeps every piece in place with nothing to measure, and one piece's height never moves another.
- **One writer.** The strip is `transform` only, written by the finger or the spring, never by React. A commit adds one
  screen to the offset and changes which piece is current, so nothing jumps and the next finger can catch it.
- **A key or a dot during a swipe joins it.** The strip gets one more screen to travel and keeps its speed, as for a next
  swipe. Within 8px of rest it is a step in place. A finger never gets that second animation at the end of its swipe.
- **Two flights apart.** The open and close fly the picture's own `transform`; the swipe moves the strip round it. A swipe
  waits for the open to land. A close mid-swipe flies from where the picture is drawn; the other piece fades in 150ms.
- **What a neighbour costs.** An image in its drawn size (already on the page as a rule: no request measured) and a clip's
  poster. The full image is a second element that takes over once decoded: changing the source of the first one blanks it
  in Chrome until the new file is in. Without a touch screen no neighbour is mounted.
- **Reduced motion:** nothing follows the finger; 40px or a flick changes the piece in place.
- **Measured** (Chromium, 412x915, dev server): median frame 6ms, worst 12ms; at 4x slow CPU median 12ms with one frame of
  60 to 110ms at the release, where React renders the new current piece (a development build).

- `src/components/work/media-zoom.tsx`, `media-zoom.css`, `use-zoom-swipe.ts`, `zoom-piece.tsx`; slots wired in `media-parts.tsx` (`MediaSlot`); the step is `src/components/lightbox/`

## Position dots (2026-12-26, pf-3x9.173)

Where you are in a set, like the dots under an Instagram carousel. `PositionDots` (count, index, onStep) draws nothing
for one piece. The case-study lightbox uses it; the playground viewer and the painting dialog can.

| Dot | Size | Opacity | On the light phases' 55% scrim (`#737373` over a white page) | On the phone's 80% (`#333`) | At night |
| --- | --- | --- | --- | --- | --- |
| current | 8px | 1 | 4.7:1 | 12.6:1 | 19.7:1 |
| any other | 8px | 0.65 | 3.0:1 | 6.2:1 | 8.4:1 |
| last but one, more beyond | 6px | 0.5 | 2.4:1 | 4.3:1 | 5.3:1 |
| last, more beyond | 4px | 0.4 | 2.1:1 | 3.2:1 | 3.8:1 |

16px centre to centre, `--on-scrim` (white in every phase, because the scrim is black in every phase). The two taper dots
are under 3:1 by day on a wide screen on purpose: they say "more this way", not where you are.

- **Window.** Seven dots at most. The current one stays in the fourth place until the row reaches an end of the set, so
  it is never on a small dot. The taper is only on a side with pieces beyond the row: up to seven pieces have none.
- **A step** changes looks and, in the middle of a long set, slides the row one place: `transform` and `opacity`, 220ms
  (`--duration-short-7`) on `--ease-step-quick`, the carousel step's curve. CSS transitions, so a quick run of steps
  carries on from what is drawn. Four hidden dots stay mounted past each end so that one sliding out finishes its fade.
  Each dot keeps a layer of its own ("Layers of their own", above).
- **The wrap holds still.** From the last piece to the first (or back) the row does not slide: 26 pieces would race 19
  places past in 220ms. The seven dots stay and take their new looks: the light goes out at one end and on at the other,
  and the taper changes sides. It is what a short set does anyway, so every length wraps the same way.
- **Pressing it.** Two buttons, 44px high, meet at the current dot and reach 44px past the ends. Left of the current dot
  steps back, right of it forward, so pressing one spot again walks to that dot and stops. The current dot does nothing.
- **Reduced motion:** no slide and no scaling; the light fades across in 150ms.
- **Not animated:** the first paint. The row appears in place and its host fades it.
- Sizes, spacing and timing: `src/components/ui/position-dots.css`. Counting: `position-dots-model.ts`.

## Drawer dividers - draw-in (2026-12-02, pf-3x9.27)

The hairlines of the drawer grid join the content entrance instead of appearing with it. Applies to the `/work`
list row rules, `GridRow` rules (About, Play), the case-study header rule (`.wd-cells`) and the section hairlines
(`.wd-h2`). Layout: `drawer-grid.md`.

| Trigger | Property | Duration | Delay | Easing | From → to |
| --- | --- | --- | --- | --- | --- |
| Drawer content entrance | rule `transform` | 900ms (`--wd-enter-duration`); an index row's 800ms (`--wd-index-enter-duration`) | its row's delay (list/GridRow: `--work-enter-delay`; section and header hairlines: none, they start with their block on the panel's first frame) | `--wd-enter-ease` `cubic-bezier(0.25, 0.8, 0.25, 1)` | `scaleX(0)` → none, `transform-origin: left center` |

- Transform only. The rule is a `::before` inside the row, so it cannot show before the row's own fade; it starts
  with the row and finishes with it. It cannot lead the text (the row is still at opacity 0), so no negative delay.
- A section rule below the fold is not drawn: it comes in with its block, on the scroll ("Reveal on scroll").
- `backwards` fill: the base style is the end state, so a replay or an interrupted open leaves nothing to unwind.
  Rows being filtered (`data-work-filter`) and rows after `clearEntrance` do not draw.
- Reduced motion: no draw. The rules are present with their row (rows themselves follow their existing reduced
  behaviour).
- `src/components/work/entrance.css` — `wd-rule-draw`, reader rules; `work-list.css` — list and GridRow rules

## Drawer dividers - header rule blur entrance (2026-12-02, pf-3x9.28)

**Blur entrance.** The section, GridRow and list rules are children of a row that already fades and defocuses, so they
inherit that opacity and blur and only add the `wd-rule-draw` scale. The case-study header rule (`.wd-cells::before`) is
not inside a cascade block, so it had the draw but no blur. It now runs `wd-rule-enter`: opacity 0 to 1, `--wd-defocus`
to none and `scaleX(0)` to none in one animation, on `--wd-enter-duration` / `--wd-enter-ease`.

**No beats.** The rule, the header labels (`.wd-cell .wd-kicker`), their values, the body blocks and the next-study link
(`.wd-reader-main > .wd-projnav`), where they are on screen, all start together, on the panel's first frame (motion-tokens.md "With-panel
entrance"). The `↑ Top` rail is a state-driven control (hidden at the top), so it has no entrance. Reduced motion: no
per-item animation.

- `src/components/work/entrance.css` (`wd-rule-enter`)

## Case-study rule spotlight (2026-12-02, pf-3x9.31)

The case study's horizontal hairlines - the header rule (`.wd-cells`), each section label (`.wd-prose > .wd-h2`), the
notes rule (`.wd-notes`) and the next-link rule (`.wd-projnav`) - take the homepage frame-line hover: a primary-coloured
pool follows the pointer along the rule while it is within 80px. It reuses the frame-line tokens and timings:
`--frame-spot-color` / `--frame-spot-opacity`, `--duration-short-4`, `--ease-emphasized-standard`, and
`--frame-spot-falloff`, the one 21-stop mask both pages read, at a 200px radius ([color.md](./color.md)).

- `rule-spotlight.tsx` writes `--rule-x` and `--rule-light` on the host; the pool is an `::after` (reader.css, end).
  One rAF-batched `pointermove` on the reader, plus scroll, blur and pointer-leave; fit zoom is divided out so the
  pool and its position stay in layout px.
- No layout shift: the pool is absolute and `pointer-events: none`. Gated at `min-width: 768px` with
  `(hover: hover) and (pointer: fine)`; no listener otherwise.
- Reduced motion: no travelling pool, the whole rule fades at 0.4 strength over `--duration-short-3`.
- Not covered: `.wd-hr`, table row borders, the canvas and play readers.

## Work canvas - pill quick exit and bottom-pill ring (2026-12-02, pf-3x9.30)

The Motion & Stills canvas reader leaves through its content, not the panel: a plain click on the
project chip (`.cv-viewer__chip`) or a breadcrumb Home/Work holds the link while each content layer
- `.cv-reader__stage`, the bottom pill, and with the viewer up its caption, close and frame - fades
and defocuses on its own, then re-clicks the link. The transparent WebGL canvas therefore leaves
over the panel surface, which stays put. Esc, browser Back and the per-tile exit are unchanged.

| Trigger | Property | Duration | Delay | Easing | From -> to |
| --- | --- | --- | --- | --- | --- |
| Project chip / breadcrumb Home or Work, plain click | content-layer `opacity`, `filter` | 160ms (`--duration-short-4`) | 0 | `ease-in` (`--ease-accelerate`) | 1, `blur(0)` -> 0, `blur(16px)` |
| Same, reduced motion | - | 0 | 0 | - | the link follows at once |
| Modified or middle click | - | - | - | - | the browser follows the link, no exit |

- 16px, not `wd-view-out`'s 8px: the dark, low-frequency photo tiles barely read at 8px. Applied per
  layer because a filter on `.cv-reader` would become the containing block of the fixed viewer.
- The end state (`data-leaving="quick"` + `data-left`) holds the layers at 0 for the drawer's swap copy.
- The bottom pill is a `.ring-host` with the home cards' `RingLayers`: the frame grows 6px/3.5px on
  `--ring-grow`, the glow trails the pointer, and `data-ring-scale` shrinks the glow to
  `min(1, sqrt(w*h)/275)` so a 42px pill lights about 335px, not 614px.
- `src/components/work/canvas-reader.tsx` - `quickOut`, `leave(..., quick)`, `leaveQuick`
- `src/components/work/canvas-reader.css` - the quick layers and the pill's ring host
- `src/components/canvas/focus-viewer.tsx` - `ProjectChip` holds and re-clicks the link
- `src/components/home/ring-pointer.tsx` - `scaleGlow`; `ring-hover.css` - `--ring-glow-scale`

## About - "If you're interested" disclosure (2026-12-04, pf-ofr, pf-wsz)

The long version on /about is a disclosure behind one toggle. Approved by Dat after rounds of preview
(`feat/about-disclosure-polish`); it replaces the earlier entry that recorded the 700ms height and 900ms
entrance. Tokens come from `globals.css`; the literal values are noted where no token matches.

### Toggle

The label is "If you're interested" collapsed and "Show less" expanded, in one grid cell. The button's
box is as wide as the visible text plus the chevron, so the focus ring and the hit area hug what is shown
(pf-3x9.194); it is alone on its line, so nothing beside it shifts. Hover applies only under
`(hover: hover) and (pointer: fine)`; `:focus-visible` gets the same bright state plus the 2px `--primary` outline.

| Part | Property | Duration | Easing | Spec |
| --- | --- | --- | --- | --- |
| Rest colour | `color` | 180ms (`--duration-short-6`) | `--ease-decelerate` | `--on-surface-variant` mixed 75% into `--surface` (oklab): 5.02:1 on day/dawn/dusk, 4.70:1 on night. `--outline` was rejected (2.85:1 on the light phases). Hover and focus-visible: `--on-surface`. The underline and chevron are `currentColor` |
| Press | `transform` | 160ms (`--duration-short-4`) | `--ease-decelerate` | `:active` `scale(0.97)`, origin left, on the button (the chevron and underline carry their own transforms inside) |
| Letters | `opacity`, `transform`, `filter` | 150ms (`--duration-short-3`) | `--ease-decelerate` | Per-letter spans, delay `i * 100ms / n` (stagger spread over 100ms, so the swap ends by 250ms). Hidden state: opacity 0, `blur(4px)`, 0.4em shift. **Expanding goes down**: the old letters sink out (+0.4em), the new ones drop in from above (-0.4em). **Collapsing mirrors it, going up** |
| Chevron | `transform` | 250ms | `--ease-decelerate` | One element for both labels, at the box's right end, 6px (`--rm-gap`) after the text. `rotate(0)` collapsed (down) to `rotate(180deg)` expanded (up); the box carries it to the end of the visible text while it turns |
| Box | `width` | 250ms (`--duration-medium-2`) | `--ease-decelerate` | `--rm-text + --rm-gap (6px) + --rm-chevron (16px)`; `--rm-text` is the visible label's measured width (131 to 70px at the 14px label). The only part that travels: the chevron, the underline and the focus ring all ride it. Do not give them a translate or scale of their own for the switch: on the compositor it runs a frame ahead of the width after a reversal, 6px off. The height stays the 44px target |
| Underline hover | `transform` | 200ms (`--duration-short-9`) | `--ease-emphasized-decelerate` | `scaleX(0)` to `scaleX(1)`, origin left; hover-out retracts to the same left point; one transition, so a reversal mid-way is smooth |
| Underline morph | the box's `width` | 250ms | `--ease-decelerate` | The line spans the box less the chevron and its gap, so switching while it is showing stretches or shrinks the same line |

- Widths come from `getComputedStyle(...).width` (CSS px) in a `useLayoutEffect`, re-run by `ResizeObserver` and
  `document.fonts.ready`, written as `--ul-w0/1`. Do not use `getBoundingClientRect`: the
  drawer sits under a fit zoom (about 0.989 at 1440) and rects are in screen px. Without JS the box falls
  back to `auto`, the collapsed label's width.
- The accessible name is read once from a visually-hidden span; the per-letter spans are `aria-hidden`.
  `aria-expanded` carries the state.
- Reduced motion: letters fade on opacity only (120ms, `--duration-short-2`; no shift, no blur), the box, the
  chevron and the underline's length change instantly, the underline fades instead of drawing (120ms), the press
  scale is off.

### Disclosure

| Trigger | Property | Duration | Delay | Easing | From -> to |
| --- | --- | --- | --- | --- | --- |
| Open | panel `grid-template-rows` | 400ms (`--duration-long-1`) | 0 | `--ease-emphasized-standard` | `0fr` -> `1fr` |
| Open | block `opacity`, `transform`, `filter` | 900ms (`--wd-enter-duration`; phone 220ms) | 80ms per block (`--wd-enter-step`; phone 40ms), 5 at most | `cubic-bezier(0.25, 0.8, 0.25, 1)` (`--wd-enter-ease`) | 0 / `translateY(10px)` / `--wd-defocus` -> 1 / none / none |
| Open | divider line `transform` | 200ms (`--duration-short-9`) | 0 | `--ease-decelerate` | `scaleX(0)` -> 1, origin left |
| Close | block `opacity` | 850ms (`--rm-collapse-duration`) | 0 | `cubic-bezier(0.77, 0, 0.175, 1)` (`--rm-collapse-ease`) | 1 -> 0, every block together |
| Close | block `transform`, `filter` | 0 | 850ms | - | snapped back once invisible |
| Close | panel `grid-template-rows` | 850ms (`--rm-collapse-duration`) | 0 | `cubic-bezier(0.77, 0, 0.175, 1)` (`--rm-collapse-ease`) | `1fr` -> `0fr` |
| Close | reader `scrollTop` | the panel's own duration, read from its computed transition | starts on the same frame | the panel's own curve | start -> `min(start, max after collapse)`, see "Shared scroll tween" |
| Close | divider (`.read-more__rule`, line and glow) `opacity`, `filter` | 850ms (`--rm-rule-dur`) | 51ms (`--rm-rule-delay`, 0.06 of the collapse) | `cubic-bezier(0.77, 0, 0.175, 1)` (`--rm-rule-ease`) | 1 -> 0, `none` -> `blur(4px)` |
| Close | divider box `grid-template-rows` | 170ms (`--rm-rule-close`, 0.2 of the collapse) | 731ms (`--rm-rule-end` 901ms minus 170ms) | `ease-out` | `1fr` -> `0fr`, ending with the divider |
| Expand | divider | line draws in (`scaleX`, `--duration-short-9`, decelerate) | with the reveal | - | opacity and blur reset at once, so no blur-in |
| Either way, while the panel moves | `mask-image` on the panel's foot | the panel's own | 0 | worked out from the edge, not timed | see "The moving edge" |
| Reduced motion | block `opacity` | 120ms (`--duration-short-2`) | 0 | `ease-out` | 0 <-> 1; no rise, defocus, beat, height animation, draw-in or mask |
| Reduced motion | divider `opacity` | 120ms (`--wd-fade-reduced`) | 51ms on collapse (box closes at 171ms) | `ease-out` | plain fade, no blur or scale; expand fades in over `--duration-short-2` |

- **The close is slower than the open, on purpose.** 850ms (901 with the divider) against the 400ms expand: Dat's pick,
  2026-12-25 (pf-3x9.164). It was 1000ms; 300ms on the site's close was tried and rejected as much too fast. One number
  tunes all of it, `--rm-collapse-duration` in `read-more.css`; `read-more.test.ts` pins it. The exception is recorded in
  motion-tokens.md, "Exits". Do not align it with the other closes.
- **The moving edge (pf-3x9.164, round 2).** The panel clips with a straight line, and on the close that line ran through
  copy still at 98 to 40% opacity: it read as a hard cut. While the panel moves (`data-moving`: from the click to the end of
  its height transition) its foot is masked to a smoothstep, up to `--rm-feather` (72px) deep. The depth is
  `min(--rm-feather, half the box, the copy already cut off)`, computed in the gradient from the box's own height (`100%`)
  and the copy's (`--rm-body`, written by `read-more.tsx` when the copy resizes). So it grows out of nothing as the edge
  starts to cut, shrinks to nothing as the box shuts, has no clock to fall out of step, and a reversal runs it back. The
  expand uses the same rule; there the edge mostly runs ahead of the blocks and shows only on a phone. The masked box is
  `--rm-spill` wider each side (32px, a phone's gutter below 768) so the arriving blur and the focus rings are not cut. The
  divider has its own box and is not touched. Nothing is left at rest: no mask, no margin, no `will-change`.
  - **Not used:** a defocus on the leaving copy, and an earlier fade. With the feather no line is sliced, a blur on five
    paragraphs added nothing visible and cost a phone about a fifth of its frames, and an earlier fade would change the
    approved timing. So no stacked `backdrop-filter` either.
  - **Cost:** the mask is within the noise at 4x CPU (40 frames in the close with it, 39 without, at 1440). The first
    close in a freshly started browser drops one longer frame while the GPU builds its shaders: about 110ms on a phone
    size against 45 without a mask, none after that. A painted gradient instead of a mask was longer (136 to 175ms).
- **Scroll on collapse.** The browser's max-scroll clamp would end a scroll tied to the panel height early, so
  `followCollapse()` runs its own: `scrollTop` goes to `min(start, max after collapse)` for the full collapse. A page the
  closed layout can still hold does not move at all.
  - **The max is measured, not worked out (pf-3x9.167).** The height that leaves the panel is not the height that leaves
    the page: beside a taller photo the page gives up less. `closedScrollMax()` takes the panel and the divider's box out
    of the flow with a negative margin for one synchronous layout and reads the column, in the click, before anything is
    painted. No breakpoint is involved, and nothing that transitions is touched. A resize or a reflow on the way
    measures again.
  - **The pin.** `.wd-reader-column` keeps its height at the click (`min-height`) so the clamp cannot fall under the
    scroll, and lets go once the panel and the divider are shut (the final `scrollTop` is within the new max, so nothing
    moves, and the overlay scrollbar re-measures and hides).
  - **Input takes the scroll over.** After a wheel, touch, key or press the tween stops writing `scrollTop`, and the pin
    comes down on the tween's own position: the reader scrolls freely above it and is eased back below it, never dropped
    in one step. A reopen ends the tween where it is, and the pin waits for the panel to rest. A panel open at rest
    drops any pin still there ("↑ Top" ended the follow, then a reopen cancelled its wait). Known limit: a single wheel
    notch landing mid-close can be absorbed by smooth scrolling, and the page just carries on to its closed position.
  - Reduced motion has no panel transition, so the clamp is already the instant result and nothing runs.
- Expand (pf-3x9.43): an in-page reveal, not a drawer open, so it is a transition, not the drawer's armed keyframes, but it runs the drawer entrance's shared values (a study's, not the index pages'): 900ms on `cubic-bezier(0.25, 0.8, 0.25, 1)`, 10px rise, 10px defocus (`--wd-defocus`), one beat (80ms) per block, 5 at most; a phone's shorter values reach it through the same tokens. Only text blocks defocus (`.read-more__item:has(> .wd-p)`). Figures and the p5
  canvas fade and rise with no filter, because blurring a canvas repaints it every frame.
- The body mounts hidden and flips `data-revealed` two frames later, so the first open has a closed style to
  transition from; a click mid-flight reverses from the current values. `data-settled` (open and no longer
  `data-moving`) releases `overflow-y: clip` to `visible` once the height has finished opening.
- **Divider.** A 1px `--outline-variant` hairline between the toggle and the long story. The host is the
  case-study rule-spotlight host (`.read-more__rule` is in `RuleSpotlight`'s host list and in the `::after` and
  reduced-motion selectors of `reader.css`; `AboutReader` mounts `RuleSpotlight`), so hovering it lights the same
  primary pool as the case-study rules (opacity 0.8465 at the pointer, 160ms `--ease-emphasized-standard` fade;
  reduced motion: no pool, 0.4 strength, 150ms). The host stays still on expand; the line is an inner span, so the
  draw-in scale never moves the glow. **Structure:** the divider lives in its own `.read-more__rulebox` >
  `.read-more__rulebox-in` (grid `0fr`/`1fr`, clipped on y), a sibling before the panel, so the panel's clip never
  reaches it. On collapse it is the next step of the copy's exit: the host (line plus `::after` glow as one unit)
  fades and defocuses 4px one 51ms beat after the blocks, on the same 850ms ease; the line span stays full
  length and snaps back unseen. `followCollapse()` counts the box's height in what leaves the page and waits for
  both the panel and the box to close. Spacing: [spacing-layout.md](./spacing-layout.md) "About page".

Measured (headless Chromium, 1440 and 390): collapse underline start 41-46ms after the click, no long tasks, max
frame gap 33ms.

- `src/components/about/read-more.css` - toggle, letters, chevron, underline, panel, blocks, divider, reduced motion
- `src/components/about/read-more.tsx` - label markup, measurement hook, two-frame reveal, `data-settled`
- `src/components/work/rule-spotlight.tsx`, `src/components/work/reader.css` (rule spotlight) - the divider's glow


## Feature cards: main-slot settle (2026-12-05, pf-3x9.44)

Shipped on `/` (`src/components/home/feature-cards/feature-cards.css`, pf-3x9.45), Continuity role per motion-tokens.md.

| Property | Value |
| --- | --- |
| Clip inset, bottom strip, radius (`--fc-i`, `--fc-bottom`, `--fc-r`, registered `@property`) | `--duration-medium-8` (700ms) on `--ease-emphasized-decelerate`, entering and leaving main |
| Title in | opacity on `--duration-medium-8` / `--ease-emphasized-decelerate`, same timeline as the clip |
| Title out | opacity on `--duration-short-2` / `--ease-accelerate` |
| Edge glow (ring, surface fill, `--shadow-card` hairline) | off on non-main cards (bleed); fades in on entering main on `--duration-medium-8` / `--ease-emphasized-decelerate`; hover ring and glow stay off on non-main |
| Reduced motion | all of the above `transition: none`; the featured video does not play |

Nothing animates on mount. Unverified: Safari (`@property` needs 17.5+), phones.

## About links - a hovered link opens letter by letter (2026-12-31, pf-3x9.192)

Approved by Dat; it replaces the highlight pill. Every number is in `src/components/about/link-swell/config.ts`
(`LINK_SWELL`), in em of the paragraph.

| Part | Value |
| --- | --- |
| Trigger | a mouse moving onto a link (`LINK_SWELL_QUERY`: hover, fine pointer, motion allowed, no forced colours). A scroll that brings a link under a still cursor does not open it |
| Wave | starts at the hovered letter and runs both ways until the whole link is open: `spread` 0.2s for a far end 6em away (longer links by the square root), its edge `softness` 2.5em long. Moving about inside an open link changes nothing |
| Letter | one spring each, following the wave: stiffness 900, damping ratio 1, no overshoot |
| Open | `size` 1.35, `weight` 500 (from 400, in steps of 20), `tracking` -0.02em |
| Underline | fades with the link's most open letter, gone at 80% (`underline` 0.8); whole again only as the link comes to rest. It never stretches |
| Colour | text `--on-surface-variant` -> `--on-surface`, 150ms (`--duration-short-3`) `--ease-decelerate`; the underline rests at `--outline` |
| Leave | the link shrinks from its far ends back to the last hovered letter, on the same wave and springs. Re-entry or a reversal goes on from where each letter is |

- **Column bounds.** Nothing leaves the text column and no line re-breaks. A line starts where it rests and grows
  right, into its own empty end; then its spaces tighten, all alike, never below 70% (`minGap`); past that the link
  opens to a smaller size, at full weight. So on a nearly full line a link stops short of 1.35. `LinkRoom` is the way
  out ([components.md](./components.md), "Inline text links in the about copy").
- **Tracking** replaces whatever spacing `EvenRag` gave the line, on the same wave: scaled up with the letters, that
  spacing read as too wide.
- **Keyboard:** no motion. The focus ring, full ink and a full-ink underline; a link with the ring does not open under
  the mouse either, and one the mouse already holds open shuts when the ring arrives. **Touch:** no hover state. **Reduced motion, forced colours, no custom highlights:** nothing grows;
  a mouse hover darkens the text and the underline (120ms, `--duration-short-2`, in reduced motion; in forced
  colours the text keeps the system's link colour).
- **How.** The paragraph is never split. While a link is open a CSS custom highlight paints its lines transparent and
  copies of their words, in a shadow root, move by transform. The real link stays the one that is pointed at and
  pressed. One rAF loop, only while something moves. Selecting text, a resize or a font change puts the real lines back.

- `link-swell/wave.ts` - the front and the springs; `solve-line.ts` - the column rule, pure
- `link-swell/measure.ts`, `stage.ts`, `runner.ts` - resting places, the copies, events and the loop

## About photo - hand-drawn face annotations (2026-12-06, pf-3x9.63)

Shipped on `/about` (`src/components/about/family-photo-annotations.tsx`, `annotation-timeline.ts`). Hover, focus-visible or tap on a face draws a marker arrow, circles the face and writes a label ("me", "mah wife", "mini-me"). Editorial job: posterised, no easing.

| Property | Value |
| --- | --- |
| Clock | one rAF loop quantised to 12fps (`ANNOTATION_FPS`); stops when every face is idle; no React state per frame |
| Draw-on | stroke `stroke-dashoffset` 1 to 0 on `pathLength=1`: shaft frames 0-2, head frame 3, circle frames 4-6; letters one per frame from frame 4 |
| Draw-off | dashoffset 0 to -1 (erases from the stroke's start toward its tip), shaft frames 0-1, head 2, circle 3-4; letters drop out front to back, one per frame. Not a reverse of the draw-on |
| Boil | 3 seeded path variants per stroke, swapped every 3 frames (`BOIL_EVERY_FRAMES`); letters re-tilt with them; continues while held (ADR 0005) |
| Re-entry | entering a face mid-erase resumes drawing from the matching ink; faces run independently |
| Touch | tap toggles a face (one at a time); a tap elsewhere clears. Mouse leave is ignored while `isPhaseSwitching()` |
| Colour | `var(--annotation)`, a brighter step than `--primary` in the light phases (color.md); normal blending in every phase, because multiply over the photo darkened the ink |
| Lettering | Permanent Marker via `next/font/google`, imported only by this component |
| Reduced motion | fully drawn, variant 0, no boil; removed instantly |

Tune: `family-faces.ts` (coordinates, check with `/about?faces`), frame spans in `annotation-timeline.ts`, stroke width and font size in the CSS. Unverified: Safari, real touch devices.

## Case-study prev/next - root-out underline (2026-12-06, pf-3x9.72)

The Previous / Next footer links lost their arrows; the title alone is the link. Hover draws a hairline under the title (`.wd-projlink-title::after`, `reader.css`).

| Property | Value |
| --- | --- |
| Animated | `transform: scaleX(0 -> 1)` on a 1px `currentColor` line, `inset: auto 0 1px 0`; transform only |
| Timing | 250ms, `cubic-bezier(0.23, 1, 0.32, 1)`, as a transition so a mid-hover reversal continues from the current scale |
| Origin | the edge the title is anchored to: `left` for Previous and for Next below 768; `right` for Next from 768 (right-aligned). Grows from and retracts toward that root |
| Gating | hover only under `(hover: hover) and (pointer: fine)`; `:focus-visible` also shows it (no pointer needed) |
| Wrapped titles | one underline spans the title block, at the last line bottom |
| Reduced motion | transition removed; the line appears and disappears instantly |

## Work drawer — one close choreography (pf-3x9.88–.92, shipped, approved by Dat)

This is the shipped close, with no toggle and no old variant. Every way out of the drawer runs one procedure, `src/components/work/close-choreography.ts`, so a retune lands on all of them and a new close path gets the behaviour by calling it. The real close (`use-morph.ts` `close()`) and the Browser Back ghost (`playBackExit`) both call `planClose` -> `stageContent` -> `startFlight`; nothing is timed per path. Paths covered: button, Esc, backdrop, home link / breadcrumb, Work capsule, close during the open, Browser Back/Forward (ghost), rapid repeats, reopen during close.

The model: a close mirrors the open it follows. Overlap what can overlap; never cut. Where the panel goes, and the numbers, are in "Work drawer — panel and backdrop"; this is the order.

| Stage | Starts | What | Timing |
| --- | --- | --- | --- |
| Content out | t=0 | `wd-view-out` (opacity, 7px down, 8px blur) with the panel, scrim and nav still | 160ms, `--ease-accelerate`; skipped when the drawer is still opening (the content leaves with the flight) |
| Flight | t=100ms (`CLOSE.leadMs`) | from 768 the panel sinks below the viewport carrying the nav, and the home cards fade back in; below 768 it returns to the capsule and dissolves over the last 110ms. The scrim fades with it | `CLOSE.flight` (300ms, `ease`) |
| Settled | flight end | route leaves, phase `closed` | |

Rules the procedure guarantees:

- One set of values, `CLOSE` in `close-choreography.ts` (`leadMs`, `dissolveMs`, `flight`, `fadeS`).
- The scrim reverses from its live opacity: `seedScrim` writes `--wd-scrim-from` before the phase flips, and `wd-backdrop-out` starts there (a close at 65% scrim no longer jumps to 100%).
- A close during the open reverses from the current pose at once; the nav flight is replaced in the same tick, so it does not overshoot toward the drawer row first.
- The Back ghost flies the nav home with the ghost panel (`startFlight` calls `moveNav`); the dock only falls back to a fade if a ghost never flies.
- A close interrupted while the panel is fading resumes with its current opacity and fades it back to 1 (120ms) instead of snapping.
- Reduced motion is unchanged: no content stage, no flight, 120ms panel and nav fades.
- The viewport edge blur is mounted by the site layout (not `/` alone), so its bands stay constant through every open and close. Never fade it with opacity (a `backdrop-filter` inside an opacity group paints empty in Chrome).

## Home carousel - one retarget model + position-driven edge mask (2026-12-07, pf-3x9.65)

Every path that re-aims a carousel run in flight (arrow, click, held key, the peek turning round, a cut-short run settling) goes through the same functions in `carousel-math.ts`; there are no per-path curves.

- **Retarget curve** (`retargetEase(rate)`): a critically damped spring, `progress(x) = 1 - (1 + (w - v) x) e^(-w x)`, `x` = elapsed / duration, stiffness `w = RETARGET_STIFFNESS = 8`, renormalised to land on 1. It opens at exactly `v`, the lead card's drawn speed toward its new target (`leadRate`: the visible card edge with the furthest to go; drawn speed read from the run in flight, in travel per run-duration, capped at `RETARGET_MAX_RATE = 6`). From a standstill (`v = 0`) it builds up as a smooth bell (peak about 2.9x the average speed) instead of the old fixed quint-out that opened at about 4.5x and jumped the velocity at every click. Played as CSS `linear()` (96 samples) so the compositor runs the exact curve; browsers without `linear()` use `FALLBACK_EASE` (`home-carousel.tsx`). Run duration is unchanged (`stepDuration`, 900ms), a held key stays linear 360ms, a step from rest keeps the configured ease (`quick`, 0.25 0.8 0.25 1).
- **Reversal:** a card drawn moving away from its new target cannot be continued without overshooting into its neighbours, so `rate` is 0 and it starts from a standstill on the bell. A velocity flip on a reversal is therefore intrinsic (documented gap, below).
- **Drawn time:** the next run is planned from the poses on screen, read at the run's own clock animation's `currentTime` (`elapsedOf`), not `performance.now() - t0`. Under main-thread load the animation timeline lags the wall clock, and the wall clock plans from poses a frame or more ahead of what is painted.
- **Row mask** (`leftMaskKeys`): the strength of `--car-rm` is `min(1, overhang / edgeWidth) * min(1, visible / MASK_SLIVER)` (28px, 16px) of the card most past the column's left edge, keyed at the exact crossings and played on the run's own easing. It is 0 while every card is inside the column and falls to 0 as the arriving card gets home. It replaced the time envelope (ease in, hold full from 35% to 65%, ease out), which dimmed the first ~26px of the arriving card while the leaving card's last sliver still overlapped it.
- **Evidence (1440px, `?speed` 0.25x, headless, per frame):** arriving card inside the column within 14px of its edge while the mask is on: forward 331 to 0 virtual ms (peak strength 1.00 to 0), back 231 to 17 ms (0.96 to 0.12). Lead-card speed jump at a same-direction click 150ms apart: 34-125% before, 0-17% after; at 4x CPU throttle 34-65% before, 4-12% after (the clock-lag fix).
- **No snap on a reversal:** when the plan from the drawn poses would stack cards (a reversal after several in-flight same-direction steps), `step()` no longer jumps them to rest (`planStep`'s old fallback). The run in flight glides home from where it is drawn, at the speed it is drawn at (`glideToRest`, `SETTLE_MS` 350 on the retarget spring; see "one plan to rest" below), and the step plays from rest when it lands (`pendingStep`). A press during that glide joins the queued step (two forwards are one step of two, a reversal cancels it). Probed per frame at 100ms gaps (LR, LLR, LLLR, LLLLLR, LLLRR, LLLRRR, RRRL, RRRRRL, RRRLL, LRLRLR, RLLLR; wrap ends included; 4x CPU; 1024px): the old path teleported four cards 300-500px. (The first version of the glide still popped and crossed cards; pf-3x9.144 replaced its plan.)
- **Known gaps:** a reversal flips the lead card's velocity (intrinsic, it starts from a standstill on the bell) and costs the 350ms glide before the new step starts. A window resize mid-slide lands every card at rest in one frame (`sync()`); the final layout is correct and nothing overlaps. Reduced motion is untouched (crossfade).
- **Source:** `carousel-math.ts` (`retargetEase`, `retargetSpec`, `leadRate`, `leftMaskKeys`), `home-carousel.tsx` (`step`, `glideTo`, `settle`, `elapsedOf`), tests `carousel-retarget.test.ts`.

## Home carousel - one plan to rest (2026-12-24, pf-3x9.144)

Every run that is cut short ends through one function, `glideToRest` (`home-carousel.tsx`), on one plan, `restPlan` (`carousel-math.ts`), on both axes. Callers only say where it lands (rest or peek) and how fast the cards are moving.

| Who cuts a run short | Lands | Speed handed over |
| --- | --- | --- |
| A reversal that cannot be re-aimed (`step`) | rest / peek of the offset it was heading to | the run's (`motionOf`) |
| A caught slide let go before it commits (`dragEnd`) | the offset before the slide | the finger's (`fingerMotion`) |
| The peek turning round (`glideTo`) | peek or rest | the run's |
| A frozen step released (`releaseGently`) | rest | none, it starts still |

- **The rule: nobody changes places.** The cards on screen are a strip in a fixed order. `restPlan` finds the neighbours in the strip that are also neighbours in the arrangement and lands them, sends what is left of them out through the left end and what is right of them out through the right, and fills empty slots from queues past the ends. If nothing on screen can stay, the whole strip leaves through one end and the arrangement follows it in from the other.
- **Why cards cannot cross:** neighbours start in order and end in order, and all cards share one progress, so they are in order on every frame between.
- **Seam copies are real cards here.** Whichever copy of an item is drawn in the right place lands; the other keeps leaving. The old settle hid the copies and re-aimed the real cards from their parked place, which flew them across the row.
- **Drawn pose:** the run's entities sampled at its own clock (`drawnEntities`, `elapsedOf`, `heldAt` for a frozen run), never the element's box alone (that skips the crop `--car-r`, so a 91px card popped to 580px) and never the computed `--car-x` (Firefox returns it zoomed inside the home's fit zoom).
- **Same dressing as a step:** faces (`playFaces`), row mask (`playMask`) and edge fades (`playEdges`) are the players a step uses, so nothing switches off when a run is cut short.
- **Finger scale:** `dragTravel` counts seam copies. A slide that caught a wrap could have only copies left to move, and 20px of finger threw them half the stack.
- **Adding a path that ends a run early:** call `settle(false, peekTo, moving)`. Do not plan poses in the caller.
- **Tests:** `carousel-rest.test.ts` (the plan, 400 random sequences on both axes), `home-carousel-rest.test.tsx` (the component on a small Web Animations stand-in: no input or landing changes what is drawn, no two cards overlap on any frame).
- **Known gaps:** a list with no more items than slots is not covered by the random test. A step back taken while the peek is still opening starts from the peek copy's drawn pose, which can overlap the row by up to ~60px for a few frames. A step back that lands peeking brings the 4th card and the one leaving behind it to within ~20px of each other at the right edge, inside the fade (an ordinary step, left as it was).

## Home carousel - the right edge is one primitive (2026-12-08, pf-3x9.97)

- **One rule, two users.** The peek gives its right-most card (slot 2, and the card leaving on a peek click) a frame mask: `to left` ramp over `--peek-fade-right`, strength `--car-fade * --car-rf`, on a frame padded by `--car-shadow-pad`, plus the `.car-peek-blur[data-edge="right"]` copy. A normal step reuses that exact rule for every card whose drawn end crosses the column edge (`data-edge-right`), with `--car-fade: var(--car-re)`.
- **Why it does not pop:** the mask node stays on the card for the whole run and only a number moves (`--car-re`, keyed by `edgeRightKeys`: how far the drawn end is past the edge over the fade width, on the run easing). It is 0 at rest, where a mask is all solid, so removing the node at the settle changes nothing. The old per-card melt switched a gate and a blur copy at the end.
- **Column anchor:** the ramp sits on the column edge, not the card end (which is clipped away while arriving): `--car-ov = max(0, --car-x + --car-box - --car-r - --car-row-w)`. `--car-box` is the card box for the run (its wider end, inline width), written per run and cleared at rest; `--car-row-w` is the row width in local (pre-zoom) px, written in `sync()` with `--car-wide`. Measuring from `--car-wide` instead of the box made the ramp start ~670px in and entering cards pop in.
- **Responsive:** all lengths are local px inside the home frame zoom, so the fade width (a share of slot 2) scales with it. Below `md` (768px) this row is `display: none` and the vertical stack shows instead, with the same primitive turned to its top edge; there is no peek on touch. Live resize runs `sync()`, which cancels the run and rewrites `--car-row-w`; no `data-edge-right` or `--car-box` survives.
- **Matrix (pf-3x9.97):** 768, 1024, 1280, 1440, 1920, 2560 at DPR 1; 1440 at DPR 2; reduced motion; light theme; touch at 768; live resize 1440 and 1024 (anchor error 0.01px, row var always equals the row width after the observer).

## Home carousel - what a step costs (2026-12-24, pf-3x9.159)

The cards move on the main thread on purpose (`carousel-dom.ts`: move and crop stay in one frame), so every frame of a step restyles the cards. Measured on production builds, that style work is about half of a frame at 4x CPU; script, layout, paint and compositing are about a tenth each. Its size is the number of elements restyled per frame, so keep that number down:

- **Only cards that move get an animation.** A run writes the cards that stay parked at rest (`restStill`, `home-carousel.tsx`). An animation that goes nowhere still costs its card a style pass every frame. The real card behind a seam copy is the exception: it is the main card already, so it stays visible to a screen reader.
- **A per-frame property stops where its last reader is.** `--car-r` inherits from the slide to the host, which is sized by it, and is pinned to `0px` on the host's parts (`.car-host > :is(.ring-frame, .car-clip)`). The step's other inherited properties are pinned at `.car-content`. A part that starts to read one must leave the pin.
- **Tried, no gain:** `--car-r` as a non-inheriting property with explicit `inherit` (fewer elements, slower style), no size container on `.car-clip` (slower), and hiding the row mask, the face transitions, the clips or the row's edge blur copies. Hiding the phone stack's edge blurs won about a tenth more frames at 4x CPU, but it is a visible change.

## Home carousel - phone slide + touch-action (2026-12-19)

- **Slide constants** (`SWIPE`, `carousel-swipe.ts`): `LOCK_PX` 8, `CLICK_PX` 6, `COMMIT_PROGRESS` 0.28 (share of a one-slot step), `FLICK_PX_PER_MS` 0.3, `STILL_MS` 90, `CATCH_PX` 8, `FLIP_PX` 2 (turn-round past the lock point), `MIN_TRAVEL_PX` 16 (shorter steps are not followed). Progress is linear with the finger; release continues on the retarget spring from the drawn poses.
- **Top edge blur:** the vertical stack reuses the right-edge primitive (`AXIS.edgeSlot` = 2); fade width is 40% of the top slot (peek fade rule), blur strength from the peek blur setting.
- **Decision: touch-action.** `claimsAxis` lets the whole stack claim vertical drags (`touch-action: pan-x pinch-zoom`) because a stack that only claims on its cards leaves dead strips that scroll the page. A short viewport (`mq.shortStack`, `max-height: 467.98px`, landscape phones) opts out so the page can scroll; `overscroll-behavior: none` on the phone home stops pull-to-refresh. Reduced motion: crossfade, no tracking. Known gap: real iOS Safari unverified.

### Phone feel (2026-12-24, pf-3x9.145, preview awaiting Dat)

Every number is in `SWIPE` (`carousel-swipe.ts`). Distances are on a 412x915 stack, where a step is 592px, and include the 8px axis lock.

| | Before | Now |
| --- | --- | --- |
| Slow drag commits at | 0.5 of the step, 304px | 0.28 of the step, 174px |
| Flick commits at | 0.5px/ms | 0.3px/ms |
| Flick back after a long drag | commits past half | cancels from anywhere |
| Finger rests, then lifts | kept the speed of its last moves | no speed after 90ms still |
| Tap on the main card during a step | ignored until the run ends (900ms) | opens once the card is drawn within 8px of home (about 650ms; about 770ms for a two-slot step) |

- **Landed is measured, not timed:** `mainAway` reads the arriving card's drawn pose off the run. The second tap of a double-tap on a small card comes while that card is still far out, so it stays a catch and opens nothing.
- **One guard for every pointer (pf-3x9.149).** A press on the main card does not open it when it caught the cards moving (above, now the mouse too) or when it is the second click of a double-click: `event.detail > 1`, the browser's own count, so it follows the reader's OS speed with no number of ours. A double-click on the main card at rest has already opened it on the first click. Keys (`detail` 0) and modified clicks are untouched. A hover peek opening or closing under a card that had landed is not a catch (`Tween.landed`).
- A second click that lands on another small card still steps: it cannot be told from quick clicking along the row.
- **Opening on a landing card pauses the run** (`freezeMotion`) instead of cancelling it with its values written down, which would leave a face stuck half main.
- The landscape row is the same slide since pf-3x9.147 (below). The canvas viewer keeps its own commit values (`VIEWER_SWIPE`, 0.5 and 0.5px/ms).

## Work drawer carries the nav (2026-12-11, pf-3x9.110, pf-3x9.111)

- **Rule:** the nav has no timing of its own while the drawer moves. Open: it stays at its home spot until the opening panel's top edge reaches the settled-open gap G (nav to panel top), then rides the edge up. Exit mirrors it: the nav rides the edge from the first frame down to its home spot, stops dead there, and the panel runs on.
- **Gap source of truth:** G is not a constant. It is the nav's reader-rest offset to the panel's settled top edge, measured from layout (the `span` in `startCarry`); x and scale (laptop widths only) follow the remaining-distance fraction.
- **Primitive:** `startCarry` (nav-dock.tsx) reads the panel's live translateY each frame (`carryFrom` in morph.ts, from the computed transform, no layout) and writes the nav transform: open `min(span, y)`, close `min(0, y - span)`. `NavCarry` (nav-flight.ts) is the one input, so resume, reversal and springs need no case. Taken only when it starts where the rule puts it (within 1.5px); otherwise the ordinary flight runs.
- **Ends:** the frame loop stops when the panel's flight settles, when the next flight interrupts it, or on resize (completes it); then the inline transform is cleared.
- **Known gap:** a close with no landing box has no panel edge to follow, so the nav flies home on its own timing. Safari and real devices untested; the loop is main-thread.
- **Debug tool:** the time warp maps `Animation.startTime` between the virtual and real clocks (docs/motion-debugging.md); this fixed the instant 0.1x close flight (pf-3x9.73).

### The landscape row follows the finger (pf-3x9.147)

Touch on the horizontal row (a landscape phone, and a touch screen from 768px up) is the same slide: same
`SWIPE`, same plan, same release through `dragEnd` / `restPlan`. A mouse drag still does nothing.

- **Threshold.** Was 40px on release. Now the shared rule: 0.28 of a step (about 114px plus the lock at
  915x412, a step being 406px there) or a flick of 0.3px/ms, and a flick back cancels. The 40px
  `COMMIT_PX` still applies where nothing follows (reduced motion).
- **Direction.** Finger left is forward. The slide keeps the finger's direction and asks for the step
  through one function (`stepFor`, `carousel-swipe.ts`).
- **Units.** Travel is planned in the frame's px and the home's fit zoom paints it smaller, so it is
  converted to the finger's px once (`rectZoom`, in `step`).
- **Faces.** The row's faces normally change on css transitions, which a finger cannot scrub. From a slide
  until the row is at rest it carries `data-scrub`, the same `--fc-m` rule the stack always has. Taps,
  clicks and keys from rest are untouched.
- **Scrolling.** `touch-action: pan-y pinch-zoom` on coarse pointers: a vertical drag is the page's.
- Verified in Chromium touch emulation only (915x412).

## Work Playground — drag release glide (pf-9cv.28)

One release rule for mouse, trackpad click-drag and touch (`use-pan.ts` `releaseGlide`, `pan-physics.ts` `releaseHandVelocity`).

- **Release event.** On a Mac trackpad Chrome fires `lostpointercapture` (`buttons` 0) before `pointerup`, in the same millisecond (10 of 11 recorded drags). A capture lost with `buttons` 0 is the release: it runs the same path as `pointerup`, and whichever event comes second no-ops because the pointer id is cleared, so the release runs once. A capture lost with the button still down, and `pointercancel`, `halt()`. Before this, `halt()` zeroed the velocity and every trackpad drag stopped dead.
- **Velocity.** The hand's speed is displacement over time across the last `windowMs` of coalesced pointer samples, faded linearly to zero across `holdMs` of stillness. The glide velocity is lifted to that hand speed times `handoffGain`, never lowered, so a flick glides and a pause before letting go does not.
- **Tuning (`PAN_TUNING.release`).** `windowMs` 100, `maxDwellMs` 50 (press-to-first-move wait is dwell), `minSpanMs` 24, `holdMs` 150, `maxSpeed` 6 px/ms, `maxSamples` 16, `handoffGain` 1 (the glide-length knob: distance = gain x hand speed px/frame / (1 - decay 0.95)), `grabSpeed` 0.5 px/frame, `wheelTakeoverPx` 12.
- **Interruptions.** A press that grabs a glide faster than `grabSpeed` stops it and is not a tap. A wheel smaller than `wheelTakeoverPx` leaves a drag glide alone; larger takes over. Reduced motion never glides.
- **Tests.** `gesture-replay.test.tsx` replays Dat's real traces (`gesture-traces.fixture.ts`, numeric events only); `release-glide.test.tsx`. Untested: Safari, real touch devices, 120Hz.

## Home edge pull (pf-3x9.166)

Scroll past the top or the bottom of the homepage and the composition gives, then snaps home. At most window sizes home does not scroll, so any wheel is past the end; on a window shorter than the composition the browser scrolls first and the pull starts with the first event after the end.

- **One primitive.** `src/components/motion/edge-pull.ts` holds the model and every number (`EDGE_PULL`); `src/components/home/home-pull.tsx` binds it to the homepage.
- **The model is Apple's.** Input holds a point and moves it by distance, through a rubber band that gives less the further out it is. Let go, the point falls home as `e^(-12.5 t)`: fastest at the first instant, a long soft landing, never past home. The page follows the point on a stiff critically damped spring (`stepEdge`, `glide-spring.ts`) that is never reset, so position and speed carry through a release, a reversal or a new push. 12.5 is macOS' own rate (stiffness 20 / period 1.6 in Chromium's `elastic_overscroll_controller_exponential.cc`).
- **What moves:** what native scroll moves here, by the same amount: `[data-home-frame]` (cards and hairlines) and the nav dock, which sits in the composition's last row from 768 up. A pinned nav would let the cards slide under it, 12px away. The sky and the edge blur stay still. The vertical hairlines carry on past both window edges by `maxPx`, so their ends never show.

| Value | Number | What it does |
| --- | --- | --- |
| `maxPx`, `follow` | 80px, 0.6 | the size: `x / (1 + x / 80)` of 0.6 of the input. One notch gives 29px, a flick 66px, a hard flick 72px |
| `release` | 12.5 per second | the way home |
| `track` | response 0.15s, damping ratio 1 | how closely the page follows; it rounds a notch into a movement |
| `quiet` | 35 to 90ms | with no input, the hold is whole until the first and gone at the second |
| `inertia` | whole from 0.82 of the recent peak speed, gone at 0.72 | see "Letting go" |
| `FULL_HEIGHT_PX` (home-pull.tsx) | 900px, cubed | see "Short windows" |

Measured from the furthest point (1440x900, Chromium, generated events), round 2 against now:

| | 50% home | 90% home | settled | overshoot |
| --- | --- | --- | --- | --- |
| One notch | 170 → 97ms | 321 → 230ms | 473 → 497ms | 0.03 → 0px |
| Flick | 377 → 200ms | 692 → 350ms | 940 → 680ms | 0 → 0px |
| Hard flick | 449 → 164ms | 746 → 309ms | 983 → 646ms | 0 → 0px |

- **Letting go.** A wheel never says when the fingers left, and a trackpad sends inertia for a second or more. Inertia only ever slows down, so the hold loosens as the speed falls away from its recent peak and is whole again when it speeds up. Letting go sooner snaps a little earlier after a flick and makes an uneven drag shake: the current values keep that shake under 3px. A wheel's notches come far apart, so each is a push of its own; once events have come as a stream, a late one is not.
- **Short windows.** Travel is multiplied by `min(1, height / 900)^3`, live: 800px gets 70%, 700px 47%, 600px 30%. Plain proportion was not enough, because a short window keeps its nav under 20px from the bottom edge. macOS scales its rubber band by the window too.
- **Rounds.** Round 1 (36px) was too tight. Round 2 set the size Dat liked, on a spring that input only gave speed to: a slow drag stalled at 16px while the fingers kept going, and a flick took 0.7s to come 90% home.
- **Compare the feel (dev only).** Open `/?pull`, `/?pull=before` or `/?pull=tight`, then switch live with the buttons or the keys 1 (round 2), 2 (new), 3 (tighter: release 18, response 0.12s, 90% home in 0.17s after a notch). `src/components/dev/pull-compare.tsx`, loaded behind a `NODE_ENV` test; a production build does not contain it.
- **It never competes for input.** The carousel reads no wheel at any width. The listener is passive and never cancels anything. Touch is not read: below 768 the stack steps on every vertical drag, and from 768 the browser has its own answer (pull-to-refresh, the iOS bounce). ctrl+wheel, pinch, shift+wheel, sideways scrolls, a wheel turned with a button held and a box that scrolls by itself are left alone.
- **Off:** below 768 and on a phone on its side (not `mq.topNav`), until the entrance has played, while the page's scroll is locked (`body` overflow hidden: the drawer from first frame to last, the painting's dialog), on a pinch-zoomed page, and under reduced motion. Off means no new input: a pull already out goes home. A new overlay needs no code here if it locks the page's scroll.
- **No scrollbar flash.** The nav is the body's child, so nothing clips it: pushed below the window's edge it makes the page taller. Where the page has nothing to scroll, `<html>` holds `overflow: hidden` for the length of the pull. The page's scroll range is never read while a pull is out.
- **At rest nothing is left:** `translate`, `will-change` and that hold are inline and removed. One `scroll` event is sent on `window`, because the cards moved under a still pointer and whatever caches their boxes (ring glow, hover peek, hairline light, orb gaze) already re-reads on it.
- **macOS:** `home-pull.css` turns the browser's own vertical bounce off where the pull runs (`overscroll-behavior-y: none`, mouse or trackpad only), so there is one bounce, not two.
- **What goes past the window's edge** at the peak of a hard flick up: 8px of the nav's 63px at 1440x900, none at 1440x800 and 1024x768, 16px of 57px at 1440x700. One notch hides none, except on a window so short that the nav is already cut off.
- **Known gaps:** checked with generated wheel events only: fully in Chromium, one notch in Firefox and WebKit builds on Windows. A real trackpad and macOS (Safari included) are untested. A wheel sends no "fingers left" event, so fingers resting on the trackpad, or slowing a lot while still pushing, let the page start home.

## Covered home (pf-3x9.115.1)

"Home is covered" means a drawer (case study, index, About) has landed and rests over the
homepage, so nobody can see, reach or measure it. One flag, `data-home-covered` on `<html>`,
held by `useOverlayBehaviour({ hideHome: phase === "open" })` through
`src/components/home/home-cover.ts`. It is the same boundary as `data-overlay-open` since pf-3x9.126 (both are `phase === "open"`), but two flags: the first
hides layout, the second holds ambient frames; the flights need the home laid out and animating.
The flag is off in `opening` and `closing` and on again once the drawer has landed.

- CSS (`home-cover.css`): `html[data-home-covered] [data-home-root] { content-visibility: hidden }`
  with `contain-intrinsic-block-size: auto 100dvh`. The root stays mounted (carousel pose, clips,
  entrance state survive); it just drops out of style and layout. It also leaves the tab order and
  the accessibility tree.
- JS: every home resize, scroll, ResizeObserver or rAF handler wraps itself in `guardHome(fn)` (or
  reads `isHomeCovered()`). Covered, the call is dropped and remembered; when the close starts the
  skipped handlers run once at the current size, and one window `resize` is dispatched if the
  viewport changed while covered. This happens before the exit reveals the page.
- Rule: a new home component that listens to resize or scroll, observes sizes, or runs a rAF loop
  MUST use `guardHome` and call `.dispose()` in its cleanup. Never add a private covered flag.
- Not guarded on purpose: the nav (`glide-capsule`, `nav-dock`) and the reader (breadcrumb,
  overlay-scrollbar, scroll-ruler) are visible while covered; they got cheaper because the forced
  layouts they trigger no longer include the home layer.

## Scroll handlers never read layout per frame (pf-3x9.115.3)

A scroll (or pointer-over-scroll) handler must not call `getBoundingClientRect`,
`getComputedStyle`, `offsetWidth` or `querySelectorAll` per event or frame.
Procedure:

1. Measure once with `createScrollGeometry(root, selector, onChange)`
   (`src/lib/scroll-geometry.ts`): box offsets relative to the scroller, the
   scroller's `scrollTop` at measure time, and the fit-zoom factor.
2. It re-measures (rAF-coalesced) only when layout changes: ResizeObserver on
   the scroller and its children, window resize, `load`/`loadedmetadata`
   (late images and video), `document.fonts.ready`. Callers add one re-measure
   on pointer entry to pick up a settled panel transform.
3. Per frame: `top = rootTop + box.top - (scrollTop - measuredScrollTop) * zoom`.
   `scrollTop` is the only read, and it is layout-clean in a scroll frame.
4. Detached views (drawer swap) cannot be read: store `target.scrollTop` per
   scroll event (`trackScrollOffsets`, `work/view-snapshot.ts`) and compose the
   list at swap time.

Used by `work/rule-spotlight.tsx` and `work/drawer-shell.tsx`. The later
resize-scheduler chunk can reuse `createScrollGeometry` as its measure source.

## Reader resize: one read-then-write step (pf-3x9.115.4)

Reader components never handle resize themselves. A window drag used to wake
four independent handlers (breadcrumb, overlay scrollbar, back-to-top, scroll
ruler), each with its own ResizeObserver or `resize` listener, and each read
layout after another had written, so one frame paid for several forced layouts
(breadcrumb `layoutWidth` -> `setState` -> ruler `getBoundingClientRect` ->
scrollbar `clientHeight` ...). The ruler was not coalesced at all.

`lib/resize-step.ts` is the one primitive: `registerResizeStep({ targets, read,
write, fonts })` returns `{ request, runNow, observe, destroy }`.

- **One trigger set.** One shared ResizeObserver (the registered `targets`) and
  one window `resize` listener mark steps dirty; `fonts.ready` re-requests once.
  `request()` is for other events (scroll, `load`, `animationend`, a mutation).
- **One frame.** Everything dirty flushes in a single rAF: every `read` first,
  then every `write`. `read` touches layout and returns a plain snapshot (it may
  not write the DOM or set state); `write` applies it (it may not read layout).
  Returning `undefined` from `read` skips `write`.
- **`runNow()`** is the synchronous path for first paint and committed events
  (the scrollbar's scroll-intent); it still reads before it writes.
- **Unmount safe.** `destroy()` removes the step; a step destroyed mid-frame
  (including by an earlier write) never reads or writes, so a late
  `fonts.ready` or a queued frame cannot touch a dead component.
- **Built on `createScrollGeometry`.** Its measure is a registered step: boxes
  are the read, `onChange` the write, an optional `onMeasure` joins the read.

Users: `work/breadcrumb.tsx` (ticker widths, one batched write of three
states), `ui/overlay-scrollbar.tsx`, `work/use-show-top.ts`,
`work/scroll-ruler.tsx` (read = geometry and tick math, write = `--wd-ruler-right`,
heading ids, layout state, indicator), `lib/scroll-geometry.ts`,
`about/read-more.tsx`, `about/lead-align.tsx`. A new reader component that
measures on resize registers a step; it does not add an observer or listener.
Ids that the ruler plans in `read` are written in `write`, so lookups inside
`read` use the planned id, not the DOM attribute.

## Open / close / switch: one layout pass in the commit (pf-3x9.115.8)

Opening a study, closing it, and switching between studies are one React commit
(`DrawerShell`: the route's new view in, a DOM copy of the old view placed for
the cross-fade). A stack-annotated trace (cellixir, 4x CPU) showed that commit
running **five to six serial forced style/layout passes**: each a synchronous
read that followed the previous one's write, so the same freshly inserted DOM
was styled and laid out again and again before the first frame. The layout of
the new view and the copy is real work (about 100ms at 4x, 25ms at 1x) and still
happens, once; everything else was repetition.

The sources, and the rule each one now follows:

1. **`removeChild` of a focused node.** Removing the focused element makes the
   browser settle focus with a synchronous style update. `releaseFocusIn`
   (`DrawerShell`) takes focus off the old view on the link click and on the
   Esc step-back, before the router swaps it; `focusTitle` refocuses as before.
2. **Next's scroll handler.** `InnerScrollHandler` reads `clientHeight` and a
   rect after every route commit for a scroll-to-top the fixed drawer never
   needs. Every drawer navigation passes `DRAWER_NAV` (`lib/drawer-routes.ts`,
   `{ scroll: false }`): `<Link {...DRAWER_NAV}>` and `router.push/replace(href,
   DRAWER_NAV)`. A new drawer link must spread it. Back/forward and
   `history.go` never ran the handler.
3. **Scroll offsets.** `trackScrollOffsets` read `scrollTop` of every scroller
   on mount (a fresh view is at 0 and a restored one fires a scroll event);
   `writeScrollOffsets` wrote 0 to a fresh copy; `WorkList` wrote its saved
   offset even when it was 0. All three now skip the no-op, and
   `tagPlaces` (`entrance-stagger.ts`) skips its rect reads for a list at the top; the grid reads `offsetTop` once.
4. **Mount-time measures.** Each measurer's mount `runNow()` read after the
   previous one's write (scrollbar, rule-spotlight geometry, back-to-top, ruler,
   breadcrumb, About's lead-align/read-more). They call `step.runInitial()`
   now: every `runInitial` of one task flushes in one microtask (still before
   paint), all reads then all writes. `runNow()` stays for committed events
   that need the answer synchronously (the scrollbar's scroll-intent).
5. **`document.fonts.ready`.** The getter forces a style update; the resize
   step listens to `fonts.loadingdone` instead.
6. **`copy.getAnimations()`** (the study -> index exit) flushes style; the
   copy now waits for its `animationend` (the 600ms timer is the backstop).
7. **`document.getAnimations()` at cover start** (`listening-sync.tsx`) looked
   for a running music fade on every open; it now runs only inside a ramp
   window (`rampTimer`), the only time such a fade exists.
8. **Cosmic sky first repaint.** `drawnKey` started empty, so the first drawer
   open of a session repainted the whole sky on its first flight frame; it
   starts at the current picture key.

No timing, easing or choreography changed. New code in the reader mount path
must not read layout after a write: register a resize step and call
`runInitial()`, never `getBoundingClientRect`/`scrollTop`/`getAnimations`/
`document.fonts.ready` in a layout effect.

Known costs that remain, named so they are not rediscovered:
- The single style + layout of the new view and the copy (inherent to showing
  them in that frame; `content-visibility: auto` on prose measured no gain: the
  views are 100-300 elements with sized media).
- The card open still starts its flight after that commit. Starting the WAAPI
  flight at click, before the route commit, would hide the wait but changes
  when the panel exists relative to its content; not done here.
- At 1x the first close and the first card open pay a one-time ~100ms GPU stall
  (`FinishPaintRenderPass`: blur-defocus children under the rounded panel
  clip; `filter:none` or `border-radius:0` removes it; gone on the second
  cycle). It is not main-thread work.
- (Both held-frame and scrollbar-gutter costs that were listed here are handled
  below, pf-3x9.115.10.)

## Card / About open: no frame copy, no gutter read in the commit (pf-3x9.115.10)

Two synchronous costs sat in the home card and About open commit (production
build, 4x CPU, DPR 2, 1440).

**Held frame (`feature-cards/face.tsx`, `feature-cards.tsx`).** A drawer
covering the cards unmounted every card whose clip was only playing for the
hover or the warm-up, and each unmount drew its frame into the held canvas
(`holdFrame`) and then copied that canvas into the face's own (`HeldFrame`).
The first canvas-to-canvas copy flushes the source canvas's queued GPU draw:
36-100ms at 4x, for four faces, in the click task. Two rules replace it:

1. **A clip that never left its first frame holds nothing.** The poster is the
   clip's own first frame (pf-3x9.101), so a warmed card (mounted paused at
   0:00) drawing it was a copy of the poster. `holdFrame` returns when nothing
   is held and `currentTime < FIRST_FRAME_S`.
2. **Covering the cards only pauses their clips; it never unmounts one**
   (pf-3x9.184). Whether a clip is mounted (`playing` in `feature-cards.tsx`)
   does not read `covered`; only `paused` does (`suspended`). So each card's own
   `<video>` is the held picture, front and side alike, from the open to the end
   of the close, on every path in or out: nothing is copied when the drawer
   opens, and nothing reloads, seeks or fades when it leaves. The drawer no longer
   sends side cards back to their start (that was pf-3x9.101): they return on the
   frame they stopped on. The old way kept two records, a saved time and a held
   frame, and reset both at the landing; the unmount that followed wrote the time
   back but not the frame, so the return showed the poster and then jumped. Cost:
   up to three more paused clips stay mounted under a drawer (five in all, the
   same as at home). Do not add a reset or an unmount on cover.

Not changed: the stopping front card (already mounted paused, nothing drawn),
the carousel step's hold (a clip that really played still draws its frame when
it leaves). Tried and dropped: `willReadFrequently` canvases (software canvas:
the draw got slower, +20ms median), and drawing the video into each face's
canvas directly (the flush just moved into the style pass).

**Scrollbar gutter (`work/page-scrollbar-gutter.ts`).** `lockPageScroll`
read `innerWidth - clientWidth` mid-commit, a forced style + layout of
everything React had just dirtied (20-40ms at 4x). The gutter changes only when
the <html> box's width changes (resize, zoom/DPR, the page gaining or losing its
scrollbar), so one `ResizeObserver` on <html> keeps the number, read where
layout is already clean. It is not updated while a lock holds the page, and
`pageScrollbarGutter()` falls back to a live read before the first report. One
shared cache: every scroll lock reads it, none measures. Measured honestly: the
removed read is a forced layout the next reader pays instead (About: layout
passes 4 -> 3, task time within noise), so this is hygiene and a one-fewer-pass
cleanup, not a headline saving. The rule for new code is the same as above:
never read geometry in the open commit; keep a cached value fed by an observer.

Remaining in the About open (4x): one style + layout of the new view
(~120ms layout) and a ~150ms style pass in the `runInitial` microtask.

## Root attributes: no universal-subject selectors (pf-3x9.115.15)

What the "~150ms style pass in the `runInitial` microtask" was. `runInitial`
(lib/resize-step.ts) only batches the first measure of each reader step
(lead-align, read-more, overlay scrollbar, scroll ruler); its first
`getComputedStyle` read is where the browser pays for a style pass that was
already owed. The size of that pass was the bug: the open commit sets
`data-overlay-open` on `<html>`, and faux-ui.css had
`:root[data-overlay-open] main .fu-shot [data-mode="loop"] *`. A selector whose
subject is `*` has an invalidation set of "the whole subtree", so toggling that
one attribute restyled all ~1,000 elements of the page (home plus the new
reader) even though no `.fu-shot` was on screen. Trace: the third
UpdateLayoutTree of the open task had `elementCount` 1015; after the fix, 211.

Procedure (one primitive): a flag on `<html>`, `<body>` or any high ancestor
may only be matched by selectors whose subject is a class or tag of a named
element. Never a rule that ends in `*` behind a root attribute. To reach
descendants, push the flag down onto the few owners that need it:
`useScenePause` (faux-ui) now reads `data-overlay-open` through one shared
`MutationObserver` and sets the shot's own `data-paused`, the same attribute the
offscreen hold already used. The CSS has one hold rule, keyed on the shot. Check
a new root-keyed rule with a trace: `UpdateLayoutTree` `elementCount` right
after the attribute write must stay near the owner count, not near
`document.querySelectorAll("*").length`.

Numbers (prod, 4x CPU, DPR 2, 1440, interleaved A/B, n=10): About open task
446 -> 331ms median, style 234 -> 113ms. 1x (n=8): 59 -> 51ms. Case-study opens
set the same attribute, so they pay the same pass. Tried and dropped: moving the
About route's Permanent Marker `@font-face` into the root layout (removes a
"Fonts changed" invalidation of the page, but no measurable gain).

## About/card open: the forced layout is the first layout, not waste (pf-3x9.115.16)

The open commit's `laidOut(capsule)` (`getClientRects`) is the first read after
React mounts the reader, so it pays the reader's first full layout (about 650
layout objects, ~55ms at 4x in a fast regime, ~120ms in a slow one). It is not
a redundant read. `drawerBox` (`.wd-expand-layer` rect) and `layoutBox(panel)`
in `flyOpen` need that same layout to pose the panel, so any one of them forces
it. Removing the `laidOut` check only moves the cost to the next reader.

Measured (prod, 4x, DPR 2, 1440, interleaved A/B n=10, `laidOut` removed vs
main): About task 333 -> 329ms, layout 120 -> 118ms; 1x 45 -> 46ms; card 4x
111 -> 113ms. No gain, so the check stays. Deferring the pose to a frame would
paint the panel unposed for one frame (a flash), and below-fold
`content-visibility` does not apply: About is one prose column with no heavy
below-fold sections. Remaining style is the nav dock state flip (~148 elements)
and the reader's data attrs (~211 elements), ~8ms each at 1x.

## Nav head slingshot (pf-5lp.47)

The nav head can be pulled and fired. Spec: specs/nav-head-launch.md. One config source: `SLING_DEFAULTS` in `src/components/nav/head-slingshot.ts`; the host (`head-slingshot-host.tsx`) and the prototype knobs read it, nothing is hard-coded elsewhere. Production ships the defaults only; the knob/readout panel exists only on `/dev/proto/nav-head-launch`.

- Thresholds: drag starts past 5px (`dragThreshold`); a pull under 14px (`minPull`) cancels and springs back. Click or Enter under the threshold is the link's own navigation.
- Pull: 1:1 up to `maxPull` 150px, then a rubber band (`rubberSoft` 60). Launch velocity = pull x `launchPower` 16/s, opposite the pull, capped at `maxSpeed` about 4267px/s (the longest real pull, 210px, fires at 3360px/s, so the cap never clips it).
- Flight: gravity 3200px/s2, wall restitution 0.72 with `wallFriction` 0.06 per impact, air drag 0.2/s, rolling drag 0.6/s viscous plus about 124px/s2 constant (never reverses), bounce cutoff about 35px/s, sleep under 1.5px/s. Fixed 240Hz substeps, dt clamped to 1/30s, so it is frame-rate independent and slows with the time-scale panel. No auto-return.
- Tempo (pf-5lp.76): `FLIGHT_TEMPO` 4/3 (same file) sets how fast the whole flight plays, relative to the first tuning (launch 12/s, cap 3200, gravity 1800, air 0.15/s, floor 0.45/s, constant 70, cutoff 26, squash ref 1400, flatten ref 200). The flight had felt floaty because gravity was too weak for the launch speed; more gravity alone cuts the reach (about 44%) and more launch power alone lengthens the hang. So the rates scale together as one change of clock: speeds and per-second drags x tempo, accelerations x tempo squared, giving the same reach, arc and bounces in 1 / tempo of the time (25% less; a full straight-up pull at 412x915 first hits the floor at 1.42s, was 1.90s). Not scaled: restitution and `wallFriction` (per impact), sleep speed, `rollLock`, the spin gate, the shape and impact springs, the return spring and the expression speed thresholds. Retune by changing `FLIGHT_TEMPO` only (1 = first tuning, 1.5 = a third less time than it). Stay under about 1.7: two heads meeting at full pull must close less than one 36px diameter per 1/240s substep. The knob panel edits the resulting values, not the tempo.
- Return (click or Esc): spring stiffness 180, damping ratio 0.78, starting from the head's current velocity and spin.
- Stretch: along the velocity angle, 1 + `stretchAmount` 0.3 x strength x (speed / ref)^0.9, ref = min(maxPull x launchPower, maxSpeed) = 2400px/s; tight spring (stiffness 4500, damping 0.95, about 1-2 frames) so it tracks speed.
- Squash: on a wall hit, along the normal, up to `squashAmount` 0.22 x strength at `squashRefSpeed` about 1867px/s, on a softer underdamped spring (stiffness 700, damping 0.4) so it wobbles and relaxes into the outgoing stretch. Rolling flattens 5% x strength, full from `rollFlattenSpeed` about 267px/s. The shape is one volume-preserving matrix (determinant 1).
- Spin gate (pf-5lp.54): physically a spinning ball does not smear. The speed stretch and the roll flatten are scaled by `spinGate = 1 - smoothstep(spinStart, spinFull, |omega|)` with `spinStart` 2 and `spinFull` 8 rad/s (shared config, `shapeTarget`). Flight spin is `vx / (radius x 6)`; rolling spin locks to `vx / radius`. Above `spinFull` the head is a perfect circle apart from the pull stretch and impact squash (both ungated; the impact axis is the world-space wall normal). The ramp is continuous and the tight shape spring carries the change, so there is no pop when spin starts or stops. Over simulated launches (random pull 14-150px, any angle) |omega| in the air had median 5.4, p75 9.3, max 16 rad/s: about a third of air frames fully round, a quarter fully stretchy (weak or near-vertical throws), the rest partial.
- Strength: `deformStrength` multiplies stretch, squash and flatten before the caps. Shipped at 0.4x per Dat; the prototype slider spans 0-2.5x from the same default.
- Reduced motion: pull capped at `reducedMaxPull` 14px, no band, no launch, critically damped return, no deformation.
- Mounting: `HeadSlingshot` is the nav dock element (`.wd-nav-dock > nav` CSS still holds). The flying head is a fixed, portaled clone (z-index 79) and the real orb dims in its 36px slot.
- Slot marker (pf-5lp.51): the dashed ring never caches the slot. `createSlotTracker` (`head-slingshot-slot.ts`) re-queries `.orb-shell` in the host when woken (route change, resize, scroll, ResizeObserver, MutationObserver on the dock) and each frame only until the slot holds still (zero rAF at rest), and moves the ring when the slot moves, is replaced (route change swaps the nav layout) or disappears (ring hidden). Head home: no ring. Head away: ring exactly in the current slot. Head stays away across routes until click, Esc or slot click.

### Empty-slot reset and hover (pf-5lp.48)

While the head is away, the real `.nav-logo` in the slot is the "bring it back" control (pointer-events re-enabled on the link only, the shell stays dimmed and 36px). One primitive, `sendHome()` in `head-slingshot-host.tsx`, serves Esc and the slot: drag cancels (`release(true)`), flight and rest call `startReturn()`, return, press and idle do nothing, so rapid or repeated triggers never restart the spring. The click handler sits on `window` (capture) so it runs before the dock's React `onClickCapture`: no navigation, no drawer close. `onHostDown` ignores presses while away, so the slot is never slung. Space is handled on keydown (links only answer Enter). The link gets `aria-label` "Bring the head back" and `role="button"` while away and its original label back at home; focus never leaves the element.

Floor contact (pf-5lp.57): the floor is checked against the final drawn shape, not the physics circle. `shapeFloorOffset(body, bounds, cfg, scale)` in `head-slingshot.ts` returns the y offset (<= 0) that keeps the lowest point of the deformed ellipse (`r * scale * hypot(b, d)` below the centre) on the floor; `draw()` in the host applies it as the matrix `ty`. `scale` is the grab lift. `--sling-grab-scale` (1.1, on `.head-sling-clone` in `head-slingshot.css`) is the single source for that lift: the CSS `scale` on `.head-sling-inner` and the host's `liftScale()` both read it (held: the token; released: the live eased computed scale). Change the token, never a copy. Test: `head-slingshot-floor.test.ts` (<= 0.5px over a throw sweep, grab 1/1.05/1.1). Known gaps: reduced motion has no shape matrix, so the grab dip is not offset; the lift side is not anchored (squash can float <= 0.5px).

Hover tokens (custom properties atop `head-slingshot.css`, the only place the numbers live): ring stroke `--slot-ring-rest` 0.3 to `--slot-ring-hover` 0.75; ghost fill `--slot-ghost-hover` 0.07; `--slot-hover-scale` 1.05 and `--slot-press-scale` 0.95 (press 100ms); `--slot-dash-period` -7px (dasharray 3+4, so one turn lands on identical pixels) over `--slot-turn-ms` 520ms; `--slot-hover-ms` 180ms; ease `--ease-emphasized-decelerate`. Hover is gated `(hover: hover) and (pointer: fine)`, focus-visible shares it, `:active` stays on touch for tap feedback. Reduced motion keeps only the stroke and fill opacity change (linear), no scale or turn.

### Tap vs drag on an away head (pf-5lp.53)

One classifier, `classifyPress(start, now, cfg)` in `head-slingshot.ts`, reads `dragThreshold` (5px) for every press: the home head (`onMove`), the away head (same `onMove`; a caught head waits in phase `press`) and the empty slot (`onSlotMove`, because the browser still fires a click after a drag that ends on the slot). Tap goes home through `sendHome`/`startReturn`; a drag never does, and never turns back into a tap.

- Anchor: an away head is tied where it hangs at the grab (`anchor`, its centre), not at the press point (the press may be 18px off-centre, which would jump the head or root the band off it) and not at the slot (the old model folded the gap into a decaying residual and teleported the head). Pull = pointer travel through `pullOffset`, so it follows the pointer 1:1 and the ring stays at the live slot (route changes mid-drag cannot move it). The home head stays tied to the live slot. `grabCatchUpMs` and the residual are gone.
- Catch: pressing a flying head stops the loop and zeroes velocity and spin; it holds until release.
- Release (`release("up" | "esc")`): launch if the displayed pull is at least `minPull`; otherwise an away head drops in place (`dropInPlace`: falls under gravity and settles, or stays put under reduced motion); a home head still springs back to its slot. Esc mid-pull goes home. pointercancel, a hidden tab, blur and a lost button release as "up": a pull at least `minPull` still launches, a shorter one drops in place; a pull is never thrown away. Drag back to the start then release is a zero pull: drops in place.
- Expression: pull = cower, launch hands to wince, a drop falls scared and relaxes once it has been fast and slows (phase driver, unchanged).
- Edge drag (pf-5lp.53): the pull does not stop at the viewport edge. Pointer capture keeps the events coming outside the window, the head and band clamp to the viewport, and release launches when the pull is at least `minPull`. Blur, pointercancel and a lost button (`buttons === 0` on move) release as "up" (launch if at least `minPull`, else drop in place), so there is no stuck pulling state. Listeners are removed on every exit path.
- Dusk orb colors: see color.md, "Horizon, orb, play"; baked tokens shared by the nav orb and the flying head.

### Orb expressions and the scared combo (pf-5lp.50)

One system for the orb's emotions; the first is "scared". Files: `src/components/home/orb-expression.ts` (names, phase maps, driver, `setOrbExpression`) and `orb-expression.css` (pose tokens). Prototype with all variations and the picker: `/dev/proto/orb-scared`.

- Procedure: an expression is a name on the orb (`data-expression`). Its CSS block sets unitless pose tokens (`--tx --ty --rot --sx --sy`, `--eye-sx/sy`, `--face-x/y`, `--pupil-o/s`, `--brow-o/y/rot`, `--veil`, `--sweat-o`, loop amplitudes `--jit-x/y/rot`, `--dart`). Generic rules read them, so a new emotion is one `ORB_EXPRESSIONS` entry plus one token block. Lengths are face units (`--orb-u` = 1px at the 36px head), so the 4x zoom is the same face.
- Properties: transform family and opacity only. Pose = `transform` on the orb; loop = the individual `translate`/`rotate` properties (one `orb-jitter` keyframe shaped by the amplitudes); eyes and parts use `translate`/`scale`/`rotate` too, so the gaze spring's inline transform and the hover "^" bend still compose. Squash and stretch lives on the ancestor `.head-sling-shape`, so pose, loop and deformation never share an element.
- Timing: `--orb-enter-dur` 130ms (cower 220ms) in, `--orb-exit-dur` 420ms out, ease `--ease-emphasized-decelerate`, switched by the presence of `data-expression`. Loop amplitudes are `@property` numbers, so they transition: on exit they ramp to 0 while `data-loop` outlives the pose by `ORB_EXIT_MS` 480ms, and on a hand-off one expression's amplitude blends into the next's.
- Phase map (config, not calls): `ORB_PHASE_MAPS.combo` = pull cower, flight wince, everything else neutral. `createPhaseDriver` turns (phase, speed) into the name; the host calls it from `setPhase` and the draw it already runs (no rAF, timer or React state of its own, one attribute write on change). A flight starts scared whatever the stale speed reads (cower to wince, no neutral frame); wince relaxes under `CALM_SPEED` 60px/s after it has been fast, re-scares over `WAKE_SPEED` 140.
- Scope: only the flying clone is expressive (`OrbExpressiveContext` inside the host's portal); the slot orb stays neutral and renders no extra parts. Pupils, brows and the sweat bead are hidden at neutral and live inside the fixed clone, so they never touch layout. The host takes an optional `phaseExpressions` prop (default combo) that only the prototype picker overrides.
- Reduced motion: poses stay (cower on the capped pull), every transition and loop is off.

## Gesture-scrubbed step: one progress value (pf-ay5.26)

A step that a finger can drag (the phone stack, `carousel-swipe.ts`) has ONE clock. Everything that differs between the "from" and "to" state rides it.

- **Rule.** While the finger is down, every changing property is a function of the drag progress `p` (0 to 1). On release the same run carries on from `p` to 1 (commit) or 0 (cancel), on one curve and duration. A cancel therefore returns every property exactly; nothing has a timer of its own.
- **How.** The step is planned once and held paused. Each property is a keyframe of a WAAPI animation created in the same task with the same `duration`/`easing`; the swipe sets `currentTime = p * duration` on all of them (`dragScrub`), release re-times them (`dragEnd`). Tap and keyboard play the same animations without the pause.
- **Per-card states go through one registered number.** A card's face (media inset, caption strip, corner radius, title opacity) is derived in css from `--fc-m` (0 small, 1 main; `feature-cards.css`, phone stack block). `--fc-m` is animated on the face in the run (`home-carousel.tsx`, "Every property of a card's face"), seeded from its drawn value so an interrupt carries on. `data-main` only sets the resting value.
- **No css transition on anything a step touches.** A transition on `data-main` was a second clock: it started when the state flipped at drag start (not when the cards moved), ran 700 ms regardless of the finger, and replayed backwards after a cancel. Transitions out-rank animations in the cascade, so the face and title are `transition: none` on the phone stack.
- **New per-card property?** Add it to the derivation from `--fc-m` (or add one more number on the same run). Never a class/attribute flip with a transition.
- Desktop row keeps its time-based face transitions (nothing there is dragged).
- **Insets are measured from the visible edges.** On the phone stack a card is revealed by cropping its top (`--car-r`), and the face is laid out at the full length. A top inset measured from the face's own top sits inside the crop, so the media ran flush into the crop line while the other three sides grew (pf-ay5.27). The frame's top cut is `--fc-top` = `--fc-crop` + `--fc-i`; `--fc-crop` is `max(0, --car-wide - 100cqh)` (read from layout, because the card content pins `--car-r` to 0). Any new inset on a face that the stack crops adds `--fc-crop` the same way. No new clip-path: the existing `.fc-frame` clip only changes its top value.
- **Every card that moves has a main-ness on the run, including a card whose face does not exist yet (pf-ay5.28).** A backward step brings its card in as a seam copy (ghost); the feature cards mount that copy's face a beat AFTER the step is built, so `faceOf` found nothing, the face mounted at `data-main` (`--fc-m: 1`) and the card arrived with no inset, strip, radius or title animation (forward steps were fine: their card is a real, already-mounted face). Procedure: `mainOf(key)` in `home-carousel.tsx` is the one lookup. A real card animates its face's `--fc-m`; a seam copy animates `--fc-sm` on its SLIDE (exists from the first commit), and its face follows it in css (`.car-slide[data-ghost] .fc-face { --fc-m: var(--fc-sm) }`, beats `data-main`). Reads for interrupts (`drawnFaces`) use the same lookup, so a retarget carries a copy on from where it is drawn. Direction is just which card is the lead; there is no per-direction code. Any new per-card value on the run: put it behind `mainOf`, not on an element that may not be mounted yet.
- **A pseudo-element does not get a non-inheriting registered property.** `--car-rm` is `inherits: false` (so a ramp does not restyle every card), and the row's old `::after` step fade (#383) read its initial 0 and never painted; it was removed in favour of the blur box (pf-ay5.29). A pseudo that reads such a property must declare `--car-rm: inherit`.

### Phone stack edge blur: strength rides the step (pf-ay5.31, top edge pf-ay5.32)

The bottom-edge blur (`.car-stack-blur`) used to be on/off: `[data-stepping]` set a `--car-bm` transition (160 ms) on the blur radius, so it sat at full strength for the whole step and only began fading after the cards had landed (the title stayed blurred, then went sharp in about 80 ms because the ease-out is front-loaded), and the per-frame radius change is costly on Android.

Both ends are one primitive (pf-ay5.32): `.car-stack-blur[data-edge="top|bottom"]`, the same BlurStack, masks and rest rules, the side only flipping `--car-eb-dir` and the pinned end; one `playBlur` call drives all twelve bands, so top and bottom are the same value every frame. The top is symmetric with the bottom (same 8px peak, same bands and curve); only its tail differs. The tail mask reaches full strength where the cards' drawn content ends, not at the row's end: the cut plus `--car-bc`, the step clip's overhang (`--car-step-overhang-top`, 6px, the same variable the row's `clip-path` reads; 0 at the bottom). The top's tail is the page's top padding (`--car-bt-top`, 16px), so the feather runs over the last 10px and ends at the viewport's top. Root cause of the first top band's flat line (Android, every phase): its 8px tail ramped to full at the row's top while the step clip let the leaving card 6px past it, so that clip line sat under a quarter-strength blur. Rule: an edge blur's full strength must cover the content's own hard edge; only the bleed beyond it may fade. The backward-step top-edge fade mask on `.car-slide[data-edge-right] .car-frame` (a video ancestor) is gone: the blur replaces it (part of pf-ay5.25).

The procedure, for any edge effect that should exist only while cards move:
- **One value, the run's own animations.** `playBlur` (home-carousel.tsx) adds the strength to the run's `animations` next to `playFace`: same duration and easing, so a drag scrubs it with the finger (`dragScrub`), a release re-times it (`dragEnd`), and a cancel returns it to 0. Keyframes in progress space: `from` (the drawn strength, so a grab mid-settle or a rapid second step carries on), 1 at progress 0.5, 0 at progress 1. A glide home (`settle`) is `from` to 0 on the glide's easing.
- **Strength is the six bands' own `opacity`, over a radius held at its peak (8 px).** Never animate the radius per frame; never put opacity on the box (an opacity below 1 on an ancestor of a `backdrop-filter` makes it a backdrop root and empties the blur).
- **Exactly 0 at rest, hidden only once it is 0.** Base `opacity: 0`; `visibility` follows `[data-stepping]` with no delay or transition, because the run's animation has already reached 0 when the step ends.
- **Reduced motion: `display: none`.** No video ancestor gets a mask or clip.
- Verified (headless Chromium, 390x844 touch, per-frame band opacity): key step, swipe commit, partial then cancel, grab mid-settle, rapid swipes, fling, wrap both ends, 667x375, resize across 768: no frame where the box turns hidden while opacity is above 0.02.

## Media parallax (2026-12-25, pf-3x9.165)

A picture drifts inside its own frame as the reader scrolls. The frame, the layout and the text do not move.
It is on case-study figures (images and clips) and the About photo; not on the study header, home cards, step
figures or contact sheets.

**The primitive** (`src/components/media/parallax.css`, `parallax.ts`). Two classes, one token:

| Part | Rule |
| --- | --- |
| `.parallax-frame` | the window: clips, never moves, owns the named view timeline `--parallax` |
| `.parallax-layer` | the picture, the frame's direct child: `100% x (1 + travel)` tall, sliding by exactly `travel` |
| `--parallax-travel` (`globals.css`) | `0.1`: the travel as a share of the frame's height, and so also the overscan. `0` turns it off |

The layer is flush with the frame's foot as the frame enters at the bottom of the scroll box and flush with its
head as it leaves at the top, so no scroll position can show an edge, whatever the token. It trails the page (the
picture reads as behind its window). `transform` only, `linear`, on the compositor: no listener, no React
render, nothing to bind to Lenis. A share of the frame, not px, so every size crops the same and a live resize
needs nothing.

**Why 0.1.** Dat chose it on 2026-12-25 over a 0.35 in-frame drift (too zoomed in) and a whole-block drift
(pf-3x9.171); do not turn it up to make the movement louder. It crops 4.5% off each side of a figure that is fully in view (inside the usual 5% title-safe
margin), and drifts 2 to 4% slower than the page. Lower stops reading on a phone, where a 16:9 figure is about
210px tall; higher starts to cut type in pieces that otherwise need no opt-out.

**New media.** `<Figure media>` drifts by itself. Anything else: `PARALLAX_FRAME` on a box with its own size,
`PARALLAX_LAYER` on its direct child, and whatever must hold still (a transport bar, a button) as the layer's
sibling. Marks that must stay on the picture go inside the layer: the About photo and its annotations are one.

**Opt out** when something to read (type, UI, a mark) sits within 5% of a side or 9% of the top or bottom, and
opt out its row-mate with it: `"parallax": false` in the manifest. A clip on native controls (HLS) opts itself
out. Out today, judged from the pieces: Eroxon (legal line, badge and mark at the edges), Linksys loop, cloud, web
and both phones (type and a mark at the edge, UI mock-ups), and the three Cash App snippets (UI cards about 7%
from the top).

**Around it.**

- Reduced motion: none, and no crop. Neither the overscan nor the timeline exists outside
  `prefers-reduced-motion: no-preference`.
- Fallback: the same, for a browser without view timelines (`@supports`). The page is what it was; no script
  stands in.
- Zoom: the lightbox flight carries a second part on the same clock, from the thumbnail's crop to the whole
  picture and back (`pose.ts`), so neither hand-off jumps.
- Leaving pages: the snapshot of a view stops every animation in it but this one (`drawer-shell.css`). The copy
  keeps the scroll position, so it keeps the pose.
- Reveal on scroll: the figure around the frame scales, the frame inside it does not know. A view timeline ignores
  transforms, so the drift is the same mid-reveal.
- Placeholder: the layer inherits the frame's blur, so a late picture replaces it in place.

**To remove it:** set `--parallax-travel: 0`, or drop `parallax` in `media-parts.tsx` `Figure` and the two classes
in `about/page.tsx` (keep `overflow: hidden` and `position: relative` on `.about-photo-crop`).

## Reveal on scroll (2026-12-30, pf-5lp.80)

On case studies, play studies and About, a block below the fold clears as it climbs the foot of the scroll box and
fades back as it sinks. It is locked to the scroll: it stops where the reader stops, part-faded if that is where the
block is. Dat chose it over a timed fade that played once ("go with this version"). Only the foot of the box does this;
nothing fades at the top. The items of `/work` and `/play`, as rows or
tiles, reveal the same way ("Index pages" below, pf-3x9.195). Not on `/`, the design-system page or the canvas study.

**The primitive** (`src/components/motion/scroll-reveal.{ts,css}`, worn through `ScrollRevealBox`). The motion is a
CSS view timeline; the script only marks which blocks are on it, so nothing runs per frame.

| Token (`entrance.css`, `.wd-reader-panel`) | Value | What it sets |
| --- | --- | --- |
| `--wd-scrub-start` | `0%` | where a block starts: its top this far above the foot of the box |
| `--wd-scrub-end` | `30%` | where it is clear. A share of the box, never of the block, so a tall block clears as early as a short one |
| `--wd-scrub-scale` | `0.9` | from this scale, from the top centre, so side-by-side figures keep one top line |
| `--wd-scrub-rise` | `10px` | the entrance's rise |
| `--wd-scrub-blur` | `var(--wd-defocus)` | 10px; none on a phone or any touch screen |
| `--wd-scrub-end-row` | `12%` | where a row of a list is clear (`.wd-work-list` sets `--wd-scrub-end` to it) |
| `--wd-scrub-settle` | `0ms` | how long a block on screen takes to clear off the scroll: at once on a text page; the index pages override it |

Opacity runs 0 to 1 and all of it is `linear`. `--wd-scrub-short` is not a token: the script sets it on a block.

| `data-scroll-reveal` | The block |
| --- | --- |
| none | was on screen at the open: the with-panel entrance's (motion-tokens.md "With-panel entrance") |
| `scrub` | on the timeline |
| `clear` | at rest, whatever the scroll position |

**The rules** the script keeps:

- A block whose top is on the first screen never scrubs. At the top of the page it could not be scrolled clear.
- A block joins the timeline only while it is below the foot, so joining never shows. One on screen is cleared when a
  new layout changes its `--wd-scrub-short` (a disclosure near the page's end). Any other layout change that moves it
  re-poses it: late media above a half-clear figure pushes it down, and it fades back some.
- The last blocks cannot climb 30%. Each takes its shortfall off its range, so the page's end is always clear.
- Focus clears the block it lands in until that block has sunk below the foot. A figure therefore keeps one pose while
  its zoom opens. Ctrl or Cmd with F or G, and F3, clear the page until the next wheel or touch scroll.
- Blocks are placed by offsets, not rects: the panel's flight scales every rect.

**A new block.** A child of `.wd-prose` or `.about-text`, and a `Figure` in a `Row`, reveals by itself. Anything else
joins `REVEAL_BLOCKS`: pick the outer block, never `.parallax-layer`. A wrapper whose parts should come in one by one
joins `REVEAL_WRAPPERS`, and its parts `REVEAL_BLOCKS`.

**A new page.** Wear `wd-enter-with-panel` on a `ScrollRevealBox` as the scroll box. It must sit in the drawer layer.

**Opt out.** A block: exclude it in `REVEAL_BLOCKS`; it is then simply there. A page: scroll in a plain `div`.
A block with a video or a canvas in it loses only the blur, by itself.

**Around it.**

- Reduced motion and print: none, everything is clear.
- Fallback: no view timelines (before Chrome and Edge 115, Safari 26, Firefox 159), no script or a script error:
  everything is clear. A bundle later than 3s still arms it (`playLate`, `use-drawer-entrance.ts`).
- Leaving pages: the keyframes are named `wd-enter-*`, so a copy keeps each block part-faded as it was
  (`view-snapshot.ts`). A close and a reopen leave the states alone; a closed drawer drops them.
- Read more: its block reveals as one; the blocks inside keep their own timed reveal.
- The dev speed slider does not slow it: there is no clock to slow.

**To retune,** edit the tokens. **To remove it,** swap `ScrollRevealBox` for a `div` in `reader.tsx`,
`play-reader.tsx` and `about-reader.tsx`: every block then enters with the panel again.
`scroll-reveal.test.ts` pins the rules, `use-index-reveal.test.tsx` the index pages'.

### Index pages: rows and tiles (2027-01-01, pf-3x9.195)

Dat approved the grid and the list on every screen size, phones included. Same primitive, look and trigger as a
study's blocks; `work/use-index-reveal.ts` arms it for `IndexList`.

| | Grid (tiles) | List (rows) |
| --- | --- | --- |
| Clear at (`--wd-scrub-end`) | the page's `30%` (`index-grid.css` sets `inherit`) | `--wd-scrub-end-row`, `12%`: rows are short |
| Settle (`--wd-scrub-settle`) | `--wd-wall-open` (300ms), with the window opening | `--duration-short-9` (200ms), with the hover fill |
| Settle curve | `--wd-enter-ease` | `--wd-enter-ease` |

- **The wrapper.** `div.wd-work-tile` sits between `li.wd-work-row-item` and the row's link. The `li` is the
  entrance's, the filter's and the glide's; the link is the focus wall's. Each keeps its own transform and opacity.
  The list's hairline is on the wrapper, so none shows over a row still to come.
- **First screen.** Items whose top is on it keep the index entrance. An item that joins the timeline is taken out
  of the entrance, so nothing enters twice. A short `/play` index that does not scroll shows no reveal.
- **Clears on screen**, over the settle: the row of the open tile, whole; in the list, the row under a mouse (never
  a finger); and after a filter, everything on screen, from its painted pose. Focus and find in page are at once.
- **Filter and List / Grid.** A filter calls `relaid()` before paint. A view change arms afresh under the faded view.
- **Opting in.** A new index page renders `IndexList` and has it all. Another list scrolls in `#wd-index-scroll` in
  the drawer layer, sits in `.wd-work-list-column`, wraps each item's content in `.wd-work-tile` and calls
  `useIndexReveal(viewRef, items, grid, current)`; its items are `.wd-work-row-item`. A list sets its own
  `--wd-scrub-end` and `--wd-scrub-settle` if the defaults (30%, at once) are wrong for it.
- **Phones.** On, with the same values and no blur. The list is the only view below 1024.

**Known cost on a phone.** Production build, 412x915, simulated in desktop Chromium: six touch swipes, medians of
7 interleaved runs, without -> with the reveal. Not measured on a real phone or Safari (pf-5lp.83).

| CPU | Frames over 18.5ms (of about 600) | Frames over 34ms | Main thread, of 5.8s |
| --- | --- | --- | --- |
| 1x | 0 -> 0 | not recorded | 525 -> 701ms |
| 4x | 34 -> 72 | 1 -> 13 | 3735 -> 4790ms |
| 6x | 84 -> 138 | 17 -> 39 | not recorded |
