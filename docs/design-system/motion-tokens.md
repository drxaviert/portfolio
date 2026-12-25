# Motion tokens — as built (2026-11-18)

## Intent

Motion is feedback, not decoration. Every animation has a job, and the job decides its curve, its
duration and whether it may exist at all. If we cannot name the job, we do not animate.

## Mental model

Four jobs. Pick one before you pick a curve.

| Job | What it tells the visitor | Curves | Durations | Example |
| --- | --- | --- | --- | --- |
| Feedback | "I heard you." A response to a pointer or key | `--ease-decelerate`, `--ease-emphasized-decelerate`, `--ease-spring` for a settle | `--duration-short-*`, up to `--duration-medium-5` | nav hover, segment press, icon settle |
| Continuity | "This is the same thing, now somewhere else." State change, enter or exit | `--ease-emphasized-decelerate` in, `--ease-accelerate` or `--ease-default` out, `--ease-calm` for the long ones | `--duration-medium-*` to `--duration-long-*`; entrances stay within `--duration-medium-8` (700ms) | drawer open and close, work-list entrance |
| Attention | "Look here." One moment that guides the eye, then rests | `--ease-emphasized-standard`, `--ease-spring-follow` | `--duration-short-*` to `--duration-long-*` | frame-line spotlight, ring glow follow |
| Editorial | "Hand-made." Posterised strokes on a 12fps clock | stepped (no easing) | `--fps-editorial` 12, `--boil-interval-frames` 3 (`--boil-interval` 250ms) | /about photo annotations |
| Ambient | "The world is alive." Background light that moves on its own | `--ease-standard` | `--duration-ambient-1` (16s) and up | horizon breathe (16s) and drift (110s) |

Ambient has four rules. It runs for at least `--duration-ambient-1` per cycle. It never blocks input
or moves anything a visitor must read or click. It is paused or static under
`prefers-reduced-motion`. A view has at most one ambient layer.

Exception: the /about family-photo annotations boil (swap seeded stroke variants every
`--boil-interval-frames` frames at `--fps-editorial`, 12fps) for as long as a face is hovered. That is
holdable feedback to a pointer, not an ambient layer, so the 16s floor does not apply. It stops when the
pointer leaves, ends instantly under reduced motion, and never moves anything a visitor must read or
click ([ADR 0005](./decisions/0005-editorial-boil-exception.md)).

## How the scale works

`--ease-*` names a curve by role, M3 style: standard, decelerate, accelerate, emphasized and a few
named springs. `--duration-*` names a step: `short`, `medium`, `long`, `extra-long` and `ambient`.
The numbers inside a family are not evenly spaced. Each token is one value the app already ran
(`--duration-short-6` is 180ms and `--duration-short-9` is 200ms; they stayed separate). New work
uses an existing token. The scale grows only when a surface needs a value no token holds, and then
it is added in `src/app/globals.css` first, then recorded here. Component CSS may alias a token under
its own name, but only as an alias.

The curve and duration tables below are the registry. [motion.md](./motion.md) holds the
choreography for each shipped component: which property moves, on which trigger, at which beat.

This file is the value registry: every curve and duration token exactly as defined, plus the aliases
and literals that recur. The choreography (which property, on which trigger, at which beat) lives in
[motion.md](./motion.md); it is not duplicated here.

## Easing tokens

Defined in the motion-scale block, `src/app/globals.css` `--ease-standard`. Keywords stay keywords. Every token
below is phase-independent. Since pf-5lp.15.4 the scale also holds the values that used to be literals
in component CSS; each new token carries exactly the value it replaced (strict visual no-op).

| Token | Value | Source | Main consumers |
| --- | --- | --- | --- |
| `--ease-standard` | `ease-in-out` | `src/app/globals.css` | whole-page crossfade, horizon drift/breathe (`src/components/horizon/horizon-motion.css`) |
| `--ease-decelerate` | `ease-out` | `globals.css` | interaction feedback everywhere: nav colour/scale (`src/components/home/nav-items.css`), segment feedback (`src/components/theme/theme-toggle.css`), ruler ticks, drawer backdrop in (`src/components/work/drawer-shell.css`) |
| `--ease-accelerate` | `ease-in` | `globals.css` | exits: phase-row close (`theme-toggle.css`), reader thumbs out (`src/components/work/reader.css`) |
| `--ease-linear` | `linear` | `globals.css` | opacity-only fades: ring edge and glow (`src/components/home/ring-hover.css`) |
| `--ease-emphasized-decelerate` | `cubic-bezier(0.23, 1, 0.32, 1)` | `globals.css` | phase-row entrance, row segments, work-list fades (`src/components/work/work-list.css`), reader actions in (`reader.css`) |
| `--ease-emphasized-standard` | `cubic-bezier(0.32, 0.72, 0, 1)` | `globals.css` | frame-line spotlight opacity (`src/components/home/frame-line-spotlight.css`) |
| `--ease-spring` | `cubic-bezier(0.34, 1.3, 0.64, 1)` | `globals.css` | icon settle (`theme-toggle.css`) |
| `--ease-spring-grow` | `cubic-bezier(0.165, 0.84, 0.44, 1)` | `globals.css` | ring grow (`ring-hover.css`) |
| `--ease-spring-follow` | `cubic-bezier(0.16, 1, 0.3, 1)` | `globals.css` | ring glow follow (`ring-hover.css`) |
| `--ease-step` | `steps(1)` | `globals.css` | z-index raise (`ring-hover.css`) |
| `--ease-default` | `ease` (= `cubic-bezier(0.25, 0.1, 0.25, 1)`) | `globals.css` | the drawer close: backdrop out and content out (`drawer-shell.css`), desktop shadow crossfade |
| `--ease-expo-out` | `cubic-bezier(0.19, 1, 0.22, 1)` | `globals.css` | work-list row geometry (`work-list.css`) |
| `--ease-exit-in` | `cubic-bezier(0.4, 0, 1, 1)` | `globals.css` | work-list filter exit (`EASE_OUT`, `work-filter-motion.ts`) |
| `--ease-canvas-chrome` | `cubic-bezier(0.45, 0, 0.55, 1)` | `globals.css` | canvas bottom-bar chrome rise (`src/components/work/canvas-reader.css` `.cv-reader[data-chrome="pending"] .cv-reader__bottom-bar`). Not `ease-in-out`: `ease-in-out` is `0.42, 0, 0.58, 1`, so this stayed a token of its own rather than being snapped |
| `--ease-out-quint` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/app/globals.css` (motion-scale block) | painting full-view panel rise (`src/components/home/art-card/art-card.css`, Stripe dialog) |
| `--ease-reveal` | `cubic-bezier(0.2, 0, 0, 1)` | `src/app/globals.css` (motion-scale block) | painting full-view content reveal (`art-card.css`, `art-dialog-reveal`) |
| `--ease-scroll-settle` | `cubic-bezier(0.55, 0, 0.1, 1)` | `src/app/globals.css` (motion-scale block) | back-to-top scroll tween (`scroll-tween.ts` reads it at runtime) |
| `--ease-step-quick` | `cubic-bezier(0.25, 0.8, 0.25, 1)` | `src/app/globals.css` (motion-scale block) | the carousel step (`STEP_QUICK_BEZIER` in `carousel-math.ts`; `step-ease.test.ts` keeps CSS and TS equal) and the drawer content entrance (`entrance.css`, `work-list.css`, `read-more.css`) |
| `--ease-calm` | `cubic-bezier(0.4, 0, 0.2, 1)` | `globals.css` | shipped home entrance (`home-entrance.css`), listening swell (`cosmic-sky.css`, `horizon-motion.css`), edge blur ramp (`viewport-edge-blur.css`), work-list entrance (`work-list.css`) |

## Duration tokens

| Token | Value | Token | Value |
| --- | --- | --- | --- |
| `--duration-short-1` | `100ms` | `--duration-medium-4` | `280ms` |
| `--duration-short-2` | `120ms` | `--duration-medium-5` | `300ms` |
| `--duration-short-3` | `150ms` | `--duration-medium-6` | `330ms` |
| `--duration-short-4` | `160ms` | `--duration-medium-7` | `360ms` |
| `--duration-short-5` | `170ms` | `--duration-medium-8` | `700ms` |
| `--duration-short-6` | `180ms` | `--duration-long-1` | `400ms` |
| `--duration-short-7` | `220ms` | `--duration-long-2` | `600ms` |
| `--duration-short-8` | `230ms` | `--duration-long-3` | `800ms` |
| `--duration-short-9` | `200ms` | `--duration-long-4` | `1000ms` |
| `--duration-medium-1` | `240ms` | `--duration-extra-long-1` | `4000ms` |
| `--duration-medium-2` | `250ms` | `--duration-extra-long-2` | `7800ms` |
| `--duration-medium-3` | `270ms` | `--duration-extra-long-3` | `8000ms` |
| | | `--duration-extra-long-4` | `8200ms` |
| | | `--duration-ambient-1` | `16s` |
| | | `--duration-ambient-2` | `110s` |
| `--duration-stagger-1` | `40ms` (`globals.css`, the home ring and step stagger; defined in the phase-independent block with the card sizes, not the scale block) | | |
| `--duration-stagger-2` | `80ms` (`globals.css`, the content entrance's shared beat: the read-more; the index rows have their own, "Index entrance") | | |

Main consumers, at token level: `short-1` ring edge fade/z-index, `short-2` warm tooltip/segment 2 and
reduced motion, `short-3` pointer chrome, `short-4` spotlight opacity, `short-5`/`short-7` entrance
stagger, `short-6`/`short-8` entrance stagger, `short-9` work-list hover and thumb fades
(`work-list.css` `.wd-work-row`, `.wd-work-row-item::before`, `@media (hover: hover) and (pointer: fine)`), the focus-viewer chrome delay (`focus-viewer.css` `.cv-viewer[data-ready] .cv-viewer__close`) and
`--step-marker-fade` (`home-entrance.css`), `medium-1` ring fill, `medium-2` ring glow fade,
`medium-5` tooltip delay, shader fade-in and drawer backdrop out, `medium-7` row segment entrance and
work-list filter exit, `medium-8` the canvas chrome rise (`canvas-reader.css` `--cv-chrome-duration`) and the work-list
entrance (`work-list.css` `@media (prefers-reduced-motion: no-preference)`), `long-1` phase row and theme crossfade, `long-2` icon settle, `long-3` ring grow,
`long-4` ring glow follow and work-list row geometry, `extra-long-1` clock-driven crossfade,
`ambient-1`/`ambient-2` horizon breathe/drift, `stagger-1` ring and step stagger (40ms)
(`home-entrance.css` `--ring-stagger`, `--step-stagger`); `stagger-2` the 80ms content beat (`entrance.css`, `work-list.css` row delay).

### Calm exception: entrances over 700ms

The usual entrance budget is 700ms. Three surfaces run longer on purpose, all on `--ease-calm`
(`cubic-bezier(0.4, 0, 0.2, 1)`), which leaves at zero velocity so nothing launches:

- The shipped home entrance settles at 1710ms (veil 1400ms `--soft-duration`, cards `250 + item × 60` ms
  plus 1100ms `--soft-card-duration`; `home-entrance.css`). Chosen by Dat on
  2026-11-14 after tuning twelve variants.
- The listening swell runs 3500ms in / 1200ms out (`--horizon-listen-in` / `--horizon-listen-out`;
  `cosmic-sky.css` `.cosmic-sky`, `horizon-motion.css` `.horizon-listen-layer`) and the edge blur radius ramp reads the
  same two variables (`viewport-edge-blur.css`; `HORIZON_HOME_LISTENING` is the source).
- The drawer content entrance runs 900ms (`--wd-enter-duration`, `entrance.css`), 800ms on an index page
  (`--wd-index-enter-duration`), on the carousel step's own curve, not `--ease-calm`; it is the drawer
  opening, one surface.

The canvas chrome rise and the work-list rows run exactly `--duration-medium-8` (700ms), the budget
itself.

## Component aliases

These are component-owned variables that point at a scale token. Recording them keeps the alias chain
visible; the token is the value.

| Alias | Value | Source |
| --- | --- | --- |
| `--horizon-transition-duration` | `var(--duration-long-1)` | `src/app/globals.css` |
| `--horizon-transition-ease` | `var(--ease-standard)` | `globals.css` |
| `--phase-auto-transition-duration` | `var(--duration-extra-long-1)` | `globals.css` |
| `--phase-auto-transition-ease` | `var(--ease-standard)` | `globals.css` |
| reduced-motion crossfade durations | `var(--duration-short-3) !important` | `globals.css` |
| `--ring-grow` | `var(--duration-long-3)` | `src/components/home/ring-hover.css` |
| `--ring-follow` | `var(--duration-long-4)` | `ring-hover.css` |
| `--ring-fade` | `var(--duration-medium-2)` | `ring-hover.css` |
| `--ring-ease` | `var(--ease-spring-grow)` | `ring-hover.css` |
| `--ring-follow-ease` | `var(--ease-spring-follow)` | `ring-hover.css` |
| `--entrance-ease` | `var(--ease-emphasized-decelerate)`, then `var(--ease-calm)` when shipped | `src/components/home/home-entrance.css` |
| `--scale-duration` | `var(--duration-medium-7)` | `home-entrance.css` |
| `--ring-fill-duration` | `var(--duration-medium-1)` | `home-entrance.css` |
| `--sky-glow-duration` | `var(--duration-medium-5)` | `home-entrance.css` |
| `--sky-delay` | `var(--duration-short-2)` | `home-entrance.css` |
| `--sky-duration` | `var(--duration-medium-7)` | `home-entrance.css` |
| `--step-duration` | `var(--duration-short-6)` | `home-entrance.css` |
| `--step-marker-hold` | `var(--duration-short-1)` | `home-entrance.css` |
| `--grain-rate` | `var(--duration-short-1)` | `home-entrance.css` |
| `--grain-delay` | `var(--duration-short-4)` | `home-entrance.css` |
| `--dawn-content-duration` | `var(--duration-long-2)` | `home-entrance.css` |
| `--soft-card-delay` | `var(--duration-medium-2)` | `home-entrance.css` |
| `--entrance-reduced-duration` | `var(--duration-short-2)` | `home-entrance.css` |
| `--wd-enter-ease`, `--wd-enter-blur-ease` | `var(--ease-step-quick)` | `src/components/work/entrance.css` |
| `--wd-enter-duration` | `900ms` (literal); `var(--duration-short-7)` on a phone ("Entrance stagger") | `entrance.css` `.wd-reader-panel` |
| `--wd-index-enter-lead`, `-step`, `-cap`, `-duration` | `100ms`, `60ms`, `6`, `800ms` (literal); a phone's in "Index entrance" | `entrance.css` `.wd-reader-panel` |
| `--wd-fade-reduced` | `120ms ease-out` (literal in `entrance.css`); `var(--duration-short-2) var(--ease-decelerate)` in `src/components/work/drawer-shell.css` | same value, two spellings |
| `--wd-actions-in` | `var(--duration-medium-1) var(--ease-emphasized-decelerate)` | `src/components/work/reader.css` |
| `--wd-actions-out` | `140ms var(--ease-accelerate)` (literal `140ms`) | `reader.css` |
| `--wd-actions-reduced` | `var(--duration-short-2) var(--ease-decelerate)` | `reader.css` |
| `--wd-ruler-out` | `var(--duration-short-4) var(--ease-decelerate)` | `reader.css` |
| `--wd-ruler-enter-delay` | `calc((var(--wd-enter-cap, 9) + 1) * var(--wd-enter-step, 80ms))`: 800ms, or 80ms on a with-panel page (cap 0). No page mounts the ruler | `reader.css` |
| `--wd-backdrop-in` | `320ms var(--ease-decelerate)` (literal `320ms`) | `src/components/work/drawer-shell.css` |
| `--wd-backdrop-out` | `var(--duration-medium-5) var(--ease-default)` (the drawer close) | `drawer-shell.css` |
| `--wd-content-out` | `260ms var(--ease-default)` (~86% of the 300ms close; literal `260ms`) | `drawer-shell.css` |
| `--phase-row-exit-ms` | `240` (registered default `240`) | `src/components/theme/theme-toggle.css` |
| `--cv-chrome-duration` / `--cv-chrome-ease` | `var(--duration-medium-8)` / `var(--ease-canvas-chrome)` | `src/components/work/canvas-reader.css` |
| `--ring-stagger`, `--step-stagger` | `var(--duration-stagger-1)` | `home-entrance.css` |
| `--step-marker-fade` | `var(--duration-short-9)` | `home-entrance.css` |
| `--phase-enter-delay` | `0ms`, raised to `var(--horizon-transition-duration)` while a phase is switching | `theme-toggle.css` |

## Literal curves in TS

These own their values so they run before CSS loads (`motion.md`, "Tokens"). Each is repeated here as
the shipped number, not as a proposal to tokenise.

| Constant | Value | Source |
| --- | --- | --- |
| `DEFAULT_SETTINGS.duration` | `900` ms | `src/components/home/carousel/carousel-settings.ts` |
| `DEFAULT_SETTINGS.ease` | `"quick"` → `cubic-bezier(0.25, 0.8, 0.25, 1)` | `carousel-settings.ts`; `src/components/home/carousel/carousel-math.ts` `BEZIERS` |
| `smooth` | `cubic-bezier(0.5, 0, 0.1, 1)` | `carousel-math.ts` `BEZIERS` |
| `glide` | `cubic-bezier(0.65, 0, 0.35, 1)` | `BEZIERS` |
| `quint-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | `BEZIERS` |
| `sheet` | `cubic-bezier(0.32, 0.72, 0, 1)` | `BEZIERS` |
| `RETARGET_BEZIER` | `quint-out` = `cubic-bezier(0.22, 1, 0.36, 1)` | `carousel-math.ts` |
| `FAR_STEP_STRETCH` | `0.15` (run × 1.15 per extra slot) | `carousel-math.ts` |
| `MORPH_EASE` | `[0.32, 0.72, 0, 1]` | `src/components/work/morph.ts` |
| `MORPH_OPEN_S` / `MORPH_CLOSE_S` | `0.48` s / `0.3` s | `morph.ts` |
| `CLOSE_SCALE` | `0.95` | `morph.ts` |
| `CAROUSEL_OPEN_S` | `DEFAULT_SETTINGS.duration / 1000` = `0.9` s | `src/components/work/carousel-step.ts` |
| `CAROUSEL_CLOSE_S` | `0.35` s | `carousel-step.ts` |
| `holdFor(run)` (feature-card clips) | the run's own length, never under the usual 900 ms step's, + `HOLD_MARGIN_MS` `200` ms (`1100` after a one-card step, `1235` after two, `1370` after three): the card that left the main slot keeps its `<video>` element this long, paused from the first frame of the glide (not playing through it); `KEEP_FORMER` = 1 | `src/components/home/feature-cards/feature-cards.tsx`, pause in `face.tsx` `Video` |
| Seam copy into main | the copy entering slot 0 on a backward step mounts non-main and flips to `data-main` after its style is computed, so `--fc-i`/`--fc-bottom`/`--fc-r` run `--duration-medium-8` (700 ms) / `--ease-emphasized-decelerate` inside the 900 ms glide; no snap when the copy hides at settle | `face.tsx` `Face` `enter`; `feature-cards.css` |
| `FADE_S` (drawer) | `0.12` s | `src/components/work/use-morph.ts` |
| `REVEAL_LEAD_S` | `0.3` s | `use-morph.ts` |
| `FADE_S` (nav dock) | `0.06` s (half of 120ms) | `src/components/nav/nav-dock.tsx` |
| `SNAP_PX` | `0.5` px | `nav-dock.tsx` |
| `JUMP_HOLD_MS` | `1200` ms | `src/components/work/scroll-ruler.tsx` |
| `ICON_SETTLE_DURATION` | `600` ms | `src/components/theme/theme-toggle.tsx` |
| `ICON_SETTLE_EASING` | `cubic-bezier(0.34, 1.3, 0.64, 1)` | `theme-toggle.tsx` |
| `TRAILING_DELAY_MS` / `LEADING_DURATION_MS` / `TRAILING_DURATION_MS` | `120` / `180` / `220` ms | `src/components/motion/stretch-flight.ts` |
| `PHASE_ROW_CLOSE_DELAY_MS` | `100` ms | `theme-toggle.tsx` |
| `PHASE_ROW_EXIT_MS` | `240` ms | `theme-toggle.tsx` |
| `ROW_ENTER_SETTLE_MS` | `990` ms | `theme-toggle.tsx` |
| `FADE_DURATION_MS` (glide) | `150` ms | `src/components/home/glide-capsule.tsx` |
| `TRAIL_HOLD_MS` | `100` ms | `nav-items.tsx` |
| `GLIDE_LEAD_SPRING` | stiffness `1100`, dampingRatio `0.9` | `src/components/home/glide-spring.ts` |
| `GLIDE_TRAIL_SPRING` | stiffness `900`, dampingRatio `0.9` | `glide-spring.ts` |
| `hover peek` timing | reveal `450ms`, retract `350ms`, leave `120ms` | `src/components/home/carousel/hover-peek.ts` `DEFAULT_HOVER_PEEK` |
| `PEEK_EASING` | `cubic-bezier(0.22, 1, 0.36, 1)` | `hover-peek.ts` |
| `TURN_EASING` | `cubic-bezier(0.4, 0, 0.2, 1)` | `hover-peek.ts` |
| `PEEK_FADE_MS` | `120` ms | `hover-peek.ts` |
| `LAYOUT_SWITCH_MS` | `200` ms (not a scale step; the outgoing layout fades over `200 - 20` = `180` ms = `--duration-short-6`) | `src/components/work/work-index.tsx` |
| `LAYOUT_SWITCH_EASE` | `cubic-bezier(0.23, 1, 0.32, 1)` = `--ease-emphasized-decelerate` (WAAPI cannot read the variable) | `globals.css` |

## Literal curves in CSS

| Curve | Occurrences | Source |
| --- | --- | --- |
| `cubic-bezier(0.23, 1, 0.32, 1)` | the token `--ease-emphasized-decelerate`; still literal in the drawer's content swap WAAPI call and `LAYOUT_SWITCH_EASE` | `src/components/work/drawer-shell.tsx` `DrawerShell`; `src/components/work/work-index.tsx`; `src/components/faux-ui/faux-ui.css` (comment) |
| `ease` = `cubic-bezier(0.25, 0.1, 0.25, 1)` | the whole drawer close: panel and nav flight (`DRAWER_CLOSE_EASE`, TS literal), backdrop out, desktop shadow crossfade, content out (CSS via `--ease-default`) | `src/components/work/carousel-step.ts`; `src/components/work/drawer-shell.css` |
| `cubic-bezier(0.34, 1.3, 0.64, 1)` | icon settle in CSS transitions | `src/components/theme/theme-toggle.css` `[data-sun]` |
| `ease-in-out` / `ease-out` / `ease-in` / `linear` | keyword literals in component rules | e.g. `src/components/home/carousel/edge-blur.ts` `DEFAULT_BLUR`, `src/components/work/drawer-shell.css` `--wd-backdrop-in` |

## Recurring duration literals

Recorded because they appear in more than one file and are not all a scale step:

| Value | Appears in |
| --- | --- |
| `900ms` | `entrance.css` `--wd-enter-duration` (drawer content), `carousel-settings.ts` `DEFAULT_SETTINGS` (carousel step / drawer open) |
| `480ms` | `entrance.css` `.wd-reader-panel` (last content beat), `reader.css` `.wd-ruler` (ruler beat), `morph.ts` `MORPH_OPEN_S` (nav default open) |
| `320ms` | `drawer-shell.css` `--wd-backdrop-in` (backdrop in), `home-entrance.css` (`--grain-item-duration`), `entrance.css` (first prose beat delay) |
| `300ms` | `carousel-step.ts` `DRAWER_CLOSE_S` (drawer close: panel and nav), `drawer-shell.css` (backdrop out) (desktop shadow crossfade), both via `--duration-medium-5`, `morph.ts` `MORPH_CLOSE_S` (nav default close), `theme-toggle.css` (tooltip delay, via `--duration-medium-5`) |
| `260ms` | `drawer-shell.css` `--wd-content-out` (drawer content out; also `drawer-shell.css` comment) |
| `240ms` | `theme-toggle.css` (row exit); `reader.css` reads it as `--duration-medium-1` |
| `160ms` | `reader.css` (ruler exit, via `--duration-short-4`) |
| `140ms` | `reader.css` `--wd-actions-out` (actions out) |
| `120ms` | reduced-motion fades, `use-morph.ts`, `nav-items.tsx` reduced transitions, `hover-peek.ts` `PEEK_FADE_MS` |
| `100ms` | ring edge fade and z-index step, `nav-items.tsx` trail hold, `theme-toggle.tsx` `StretchHighlight` row close delay |
| `0.06s` | `nav-dock.tsx` `FADE_S` (half the 120ms reduced-motion crossfade) |

## Drawer curves as built

The drawer is two different curves, not one (`motion.md` "Drawer curves" states the same):

| Part | Duration | Curve | Source |
| --- | --- | --- | --- |
| Open (768+): panel rise, grow, nav carry, cards fade | `--duration-long-4` = `1000ms` | `--ease-emphasized-decelerate` = `cubic-bezier(0.23, 1, 0.32, 1)` (timing B, pf-3x9.124); read from the tokens at run time | `src/components/work/rise.ts` (`riseTiming`) |
| Open under 768, and the desktop fallback (no home row for the nav): panel and nav flight out of the capsule | phone `--wd-open-duration` = `360ms`; fallback `DEFAULT_SETTINGS.duration` = `900ms` | `cubic-bezier(0.25, 0.8, 0.25, 1)` (the carousel step's `quick`); this was the capsule open, archived at `archive/drawer-capsule-open` | `src/components/work/carousel-step.ts`; `carousel-settings.ts` |
| Open: content move and defocus | `900ms` (`--wd-enter-duration`); an index page `800ms` (`--wd-index-enter-duration`) | `cubic-bezier(0.25, 0.8, 0.25, 1)` | `src/components/work/entrance.css` |
| Close: panel sink and nav flight (the rise reversed, from the live pose) | `300ms` (`DRAWER_CLOSE_S`) | `ease` = `cubic-bezier(0.25, 0.1, 0.25, 1)` (`DRAWER_CLOSE_EASE`, Stripe's dialog close) | `carousel-step.ts` |
| Close: backdrop, shadow | `300ms` | `var(--ease-default)` | `drawer-shell.css` |
| Close: content out | `260ms` | `var(--ease-default)` | `drawer-shell.css` |
| Open: backdrop in | `320ms` | `var(--ease-decelerate)` | `drawer-shell.css` |
| Content swap inside an open drawer | `160ms` out, `240ms` in | `cubic-bezier(0.23, 1, 0.32, 1)` | `drawer-shell.css` `.wd-expand-layer` (comment); `drawer-shell.tsx` `DrawerShell` |
| Nav default flight (no drawer behind it) | `MORPH_OPEN_S` `0.48` s / `MORPH_CLOSE_S` `0.3` s | `cubic-bezier(0.32, 0.72, 0, 1)` | `src/components/work/morph.ts` |

`cubic-bezier(0.32, 0.72, 0, 1)` is therefore not the drawer's panel curve; it is the nav's own flight
when no drawer is open. An earlier version of this file recorded a disagreement with the principles
paragraph in `motion.md`; that paragraph now matches the code.

## Literal exceptions left after pf-5lp.15.4

The token pass replaced every literal that equalled an existing or newly named step. These remain
literal on purpose, because tokenising them would either change the rendered value or add a one-use
step to the global scale:

| Literal | Where | Why it stays |
| --- | --- | --- |
| `320ms`, `260ms`, `140ms` | `drawer-shell.css`; `reader.css`; `home-entrance.css` (`--grain-item-duration`) | single-use, component-owned (`--wd-*`) variables; no other consumer |
| home-entrance choreography vars | `--sky-stagger: 36ms`, `--grain-stagger: 32ms`, `--grain-duration: 460ms`, `--dawn-content-delay: 650ms`, `--soft-*` (`home-entrance.css`, `home-entrance.css`) | one-off choreography stays in the component (comment at `globals.css` `:root`) |
| `calc(480ms + 80ms)` | `reader.css` `.wd-ruler` (ruler enter delay) | compound of the last content beat plus a fixed gap |
| `24ms` stagger | `work-filter-motion.ts` (`FILTER_OUT_STEP_MS`, `i * 24ms`) | the filter-out stagger is tighter than `--duration-stagger-1` (40ms) on purpose |
| `1ms` transform, `0s` visibility | `art-card.css` `.art-card-canvas`, `.art-card-painting-button[data-shred-phase="exiting"] .art-card-canvas`; `smooth-scroll.css` `.lenis.lenis-autoToggle`; `theme-toggle.css` `.phase-row[data-visible="false"]` | not durations: a 1ms transform is a transition-end trigger hack, and `0s` is a visibility step that flips after an exit |
| `--phase-row-exit-ms` as a number | `theme-toggle.css` | registered as a unitless number so JS and CSS share it |

The TS-owned constants in "Literal curves in TS" above also stay literal; they run before CSS loads.

## Decisions worth knowing

- We chose four jobs, and ambient is the fourth, not a variant of continuity. Ambient is the only job
  that runs with no trigger, so it needs its own limits ([ADR 0003](./decisions/0003-motion-four-jobs-incl-ambient.md)).
- We chose one whole-page crossfade for a phase change, not per-element colour transitions. Every
  node changes on the same frame because it is one image pair.
- We chose a 700ms entrance budget (`--duration-medium-8`) and recorded the three surfaces that exceed
  it on `--ease-calm`, which leaves at zero velocity so nothing launches. The home entrance settles
  at 1710ms, chosen by Dat on 2026-11-14 after twelve variants.
- We chose to keep close faster than open. The drawer closes in 300ms on `ease`; opening takes
  longer and cascades.
- We chose to keep the state change under reduced motion and drop the movement: one opacity fade,
  no icon motion, no press scale.
- We chose a token per distinct value, not a rounded scale. Two curves that differ by a few percent
  stay two tokens (`--ease-canvas-chrome` is not `ease-in-out`), so a visual no-op refactor stays a no-op.
- We chose that hover never restarts an entrance. It replays the icon settle once and ends at rest.

## Entrance stagger (content beat)

Only the index pages stagger: "Index entrance" below. Text studies, under `/work` or `/play`, and About do
not: see "With-panel entrance". Nothing hand-writes a delay in ms.

- **Shared step:** `--wd-enter-step` on `.wd-reader-panel` (`entrance.css`): `--duration-stagger-2`
  (80ms), or `--duration-stagger-1` (40ms, also the home rings and steps) on a phone. The read-more's reveal
  runs on it, not the index pages. `--wd-enter-cap` is read only by the scroll ruler's stylesheet, and no
  page mounts the ruler.

### Index entrance (`/work`, `/play`)

Dat's pick, 2026-12-25 (pf-3x9.161, "slower still"), over the 300ms lead, 80ms beat, 900ms and no cap it
had. The cap replaces the earlier "no cap" decision (pf-h2p.15): with a beat for every row, row 20 stayed
blank until 1.9s, so scrolling early showed empty rows.

- **Four tokens, one place:** on `.wd-reader-panel` (`entrance.css`), read by the one set of list rules in
  `work-list.css`. Both pages take them by being a `.wd-work-column`; `/design-system` does too, through the
  same `SectionPanel` (its copy is slot 1).

  | Token | Desktop | Phone | What it is |
  | --- | --- | --- | --- |
  | `--wd-index-enter-lead` | 100ms | 60ms | the wait when armed as the drawer opens, so the panel is visibly growing first; 0 on a direct load, a swap, or a list restored scrolled down |
  | `--wd-index-enter-step` | 60ms | `--duration-stagger-1` 40ms | one beat |
  | `--wd-index-enter-cap` | 6 | 4 | beats before the rest of the list shares the last one |
  | `--wd-index-enter-duration` | 800ms | `--duration-short-7` 220ms | each row, and its hairline |

- **Counter:** `tagStagger` (`src/components/work/entrance-stagger.ts`). A *beat* is the elements
  that land together; beats are numbered 0, 1, 2... in reading order into a custom property.
  `markEntranceRows` (work list) calls it.
- **Delay:** `lead + hold + min(--work-enter-i + 1, cap) * step`. The breadcrumb, the phone title and the
  pills go together on `lead + hold`.
- **From home at 1440:** first content at 100ms, the last row starts at 460ms and all is at rest at 1260ms, for any
  number of rows; `/play`, with two, 1020ms. A direct load is 100ms sooner.
- **Unchanged:** the curve, the 10px rise, `--wd-defocus`, reduced motion (none).
- **Close, reopen, swap:** the entrance is never dropped or restarted: "Interruptions" below.

### Phone

- **Phone entrance (pf-h2p.35):** one block in `entrance.css` re-times the same tokens below 768 and
  on a landscape phone. No page has a phone timing of its own.

  | Token on `.wd-reader-panel` | Desktop | Phone |
  | --- | --- | --- |
  | `--wd-open-duration` (read by `use-morph.ts` and `rise.ts`) | unset: 1000ms rise | `--duration-medium-7` 360ms (was 900ms) |
  | `--wd-enter-step` | 80ms | 40ms |
  | `--wd-enter-duration` | 900ms | `--duration-short-7` 220ms |
  | `--wd-index-enter-*` | the table above | the table above; the cap is 4 because a phone shows about five blocks |
  | `--wd-swap-out` (study to index: the exit and the index's hold) | 160ms | `--duration-short-1` 100ms |
  | `--wd-defocus`, `--wd-defocus-out` | `blur(10px)`, `blur(8px)` | `none`, and `none` on any `(pointer: coarse)` screen |

  Whole window: 60 + 160 + 220 = 440ms from the tap, 380ms on a direct load, 480ms study to index.
  Curves, the 10px rise, the order and reduced motion are the desktop's. To retune it, edit that block
  only (`entrance.test.ts` checks the sum and that no page sets its own).
  A study and About take only the block length from it: 220ms in all.
- **New block type in a study:** a child of `.wd-prose` enters by itself; anything else joins the `:is(...)`
  rules in `entrance.css`. Do not add a delay.

## With-panel entrance

Text studies, under `/work` (`Reader`) and `/play` (`PlayReader`, pf-3x9.160), and About enter all at once, on
the first frame of the panel's rise (Dat's pick over "stagger" and "all at once after the lead", 2026-12-24,
pf-3x9.150). The panel is the choreography; the
content just arrives with it.

- **One source:** the class `wd-enter-with-panel` on the page's scroll column
  (`src/components/work/enter-with-panel.ts`). `use-morph.ts` (`releaseMs`) releases the content in the same
  commit as the flight. The blocks have no lead and no beat to begin with; those are the index pages'. A new
  page takes the entrance by wearing the class.
- **Unchanged:** 900ms on `--ease-step-quick`, the 10px rise, `--wd-defocus`; a phone's 220ms and no blur;
  reduced motion; `--wd-enter-step` (the read-more's own beat); the swap-out wait, `--wd-swap-out`.
- **No panel rise** (direct load, or a swap inside the open drawer): everything starts together, at 0.
- **Interruptions (every drawer page, the index pages included, pf-3x9.151):** an entrance starts with the
  open, so most closes land inside it. It is never dropped or restarted: it plays on under the exit and
  through a reopen (`use-drawer-entrance.ts`, `setSettledRoute` in `use-morph.ts`) and is undone once the
  drawer is closed. What is not the entrance, the list's hover preview and row dim, goes the moment a close
  starts (`onClosing`). A leaving copy is frozen at what each block, drawn
  rule and the view itself show (`freezeEntrance`, `view-snapshot.ts`). Back and a swap share that one
  path: both copy the live page, a swap through `BeforeSwap` (`before-swap.ts`), which runs before React
  removes it.
- **Direct load:** a study is not held for the bundle. With no beats there is nothing for a script to
  number, so the server markup enters from first paint and hydration, early or late, changes nothing. That
  needs the markup to survive hydration: never put state that changes on load in a context above the
  route (`theme-provider.tsx`, pf-3x9.154). (Held,
  its title was readable 2.9s later on Slow 4G at 4x CPU.) About is held until hydration
  (`data-work-pending`, released by `data-js-late` after 3s, and then it does not enter when the bundle comes): `EvenRag` breaks its paragraphs there, and
  text that is already visible never re-breaks.
- `enter-with-panel.test.tsx` pins all of this, and that no other page wears the class;
  `use-drawer-entrance.test.tsx` pins the close and the reopen.

## Usage

- Name the job first. Then take the curve and duration from the table in "Mental model".
- Animate `transform` and `opacity`. Do not animate layout.
- Enter on `--ease-emphasized-decelerate`, exit on `--ease-accelerate` or `--ease-default`, and make
  the exit shorter than the entrance.
- A study or a page of text enters with the panel (see "With-panel entrance"); an index list staggers on `--wd-index-enter-*` (see "Index entrance"), always capped; the home rings and steps use the tighter `--duration-stagger-1` (40ms). Exits leave together.
- Wrap movement in `prefers-reduced-motion: no-preference`, or provide a `reduce` block that keeps the
  state change and drops the movement. Prefer the wrap: a `reduce` reset must be at least as specific
  as every rule it undoes, and one that is not fails silently (the study breadcrumb rose and blurred
  for 900ms, pf-h2p.41). Content entrances (`wd-enter-*`, `wd-rule-*`) must use the wrap;
  `entrance.test.ts` checks every stylesheet.
- Ambient: one layer per view, period at or above `--duration-ambient-1`, paused under reduced motion.
- Record a shipped, approved animation in [motion.md](./motion.md) only (no Figma).

## Avoid / Prefer

Avoid: `transition: all 0.3s;`
Prefer: `transition: opacity var(--duration-medium-5) var(--ease-decelerate);`
Why: `all` animates properties we did not mean to, and a bare duration has no job.

Avoid: `transition: transform 200ms cubic-bezier(0.23, 1, 0.32, 1);`
Prefer: `transition: transform var(--duration-short-9) var(--ease-emphasized-decelerate);`
Why: the literal copies a token's value, and the copy will not follow a retune.

Avoid: `animation: drift 6s ease-in-out infinite;` on a second background layer
Prefer: reuse the horizon layer; one ambient layer per view, `var(--duration-ambient-1)` or longer.
Why: faster or stacked ambient motion competes with the content the visitor came to read.

Avoid: `.card:hover { animation: pulse 1s infinite; }`
Prefer: `.card:hover { transform: scale(1.02); transition: transform var(--duration-short-3) var(--ease-decelerate); }`
Why: feedback answers one hover once and ends at rest.

Avoid: an entrance with no `prefers-reduced-motion` handling.
Prefer: `@media (prefers-reduced-motion: reduce) { .panel { transform: none; transition: opacity var(--duration-short-2) var(--ease-decelerate); } }`
Why: the state change must survive; the movement must not.

## Review checklist

- [ ] The animation has a named job from the four.
- [ ] Curve and duration are `--ease-*` and `--duration-*` tokens, not copied literals.
- [ ] Only `transform` and `opacity` animate (plus documented exceptions).
- [ ] Entrances are within `--duration-medium-8`, or listed under "Calm exception".
- [ ] Exits are shorter than entrances.
- [ ] Under `prefers-reduced-motion`, the state change remains and the movement is gone.
- [ ] Ambient motion is slow, never blocks input, is paused when reduced, and is the only ambient layer in the view.
- [ ] The approved result is recorded in `motion.md`.
