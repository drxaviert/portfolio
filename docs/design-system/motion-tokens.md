# Motion tokens — as built (2026-12-25)

## Intent

Motion is feedback, not decoration. Every animation has a job, and the job decides its curve, its
duration and whether it may exist at all. If we cannot name the job, we do not animate.

## Mental model

Four jobs, plus one editorial exception ([ADR 0005](./decisions/0005-editorial-boil-exception.md)). Pick one before you
pick a curve; nothing new takes the editorial row.

| Job | What it tells the visitor | Curves | Durations | Example |
| --- | --- | --- | --- | --- |
| Feedback | "I heard you." A response to a pointer or key | `--ease-decelerate`, `--ease-emphasized-decelerate`, `--ease-spring` for a settle | `--duration-short-*`, up to `--duration-medium-5` | nav hover, segment press, icon settle |
| Continuity | "This is the same thing, now somewhere else." State change, enter or exit | `--ease-emphasized-decelerate` in, `--ease-accelerate` or `--ease-default` out, `--ease-calm` for the long ones | `--duration-medium-*` to `--duration-long-*`; entrances stay within `--duration-medium-8` (700ms) | drawer open and close, work-list entrance |
| Attention | "Look here." One moment that guides the eye, then rests | `--ease-emphasized-standard`, `--ease-spring-follow` | `--duration-short-*` to `--duration-long-*` | frame-line spotlight, ring glow follow |
| Ambient | "The world is alive." Background light that moves on its own | `--ease-standard` | `--duration-ambient-1` (16s) and up | horizon breathe (16s) and drift (110s) |
| Editorial (the exception) | "Hand-made." Posterised strokes on a 12fps clock | stepped (no easing) | no token: `ANNOTATION_FPS` 12, `BOIL_EVERY_FRAMES` 3 (250ms) in `annotation-timeline.ts` | /about photo annotations |

Ambient has four rules. It runs for at least `--duration-ambient-1` per cycle. It never blocks input
or moves anything a visitor must read or click. It is paused or static under
`prefers-reduced-motion`. A view has at most one ambient layer.

Exception: the /about family-photo annotations boil (swap seeded stroke variants every
3 frames at 12fps) for as long as a face is hovered. That is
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
| `--ease-accelerate` | `ease-in` | `globals.css` | exits: phase-row close (`theme-toggle.css`) |
| `--ease-linear` | `linear` | `globals.css` | opacity-only fades: ring edge and glow (`src/components/home/ring-hover.css`) |
| `--ease-emphasized-decelerate` | `cubic-bezier(0.23, 1, 0.32, 1)` | `globals.css` | phase-row entrance, row segments, work-list fades (`src/components/work/work-list.css`) |
| `--ease-emphasized-standard` | `cubic-bezier(0.32, 0.72, 0, 1)` | `globals.css` | frame-line spotlight opacity (`src/components/home/frame-line-spotlight.css`) |
| `--ease-spring` | `cubic-bezier(0.34, 1.3, 0.64, 1)` | `globals.css` | icon settle (`theme-toggle.css`) |
| `--ease-spring-grow` | `cubic-bezier(0.165, 0.84, 0.44, 1)` | `globals.css` | ring grow (`ring-hover.css`) |
| `--ease-spring-follow` | `cubic-bezier(0.16, 1, 0.3, 1)` | `globals.css` | ring glow follow (`ring-hover.css`) |
| `--ease-step` | `steps(1)` | `globals.css` | z-index raise (`ring-hover.css`, `feature-cards.css`) |
| `--ease-default` | `ease` (= `cubic-bezier(0.25, 0.1, 0.25, 1)`) | `globals.css` | the site's close: the drawer's backdrop and content out (`drawer-shell.css`), desktop shadow crossfade |
| `--ease-expo-out` | `cubic-bezier(0.19, 1, 0.22, 1)` | `globals.css` | read only through a TS twin: the rows that stay through a /work filter change (`GLIDE_EASE`, `row-glide.ts`) |
| `--ease-exit-in` | `cubic-bezier(0.4, 0, 1, 1)` | `globals.css` | read only through TS twins: /work filter exit (`EASE_OUT`, `work-filter-motion.ts`), the canvas tiles' exit (`easeFade`, `canvas/exit.ts`), the moon's exit (`MOON_EXIT_EASING`, `theme-toggle.tsx`) |
| `--ease-out-quint` | `cubic-bezier(0.22, 1, 0.36, 1)` | `src/app/globals.css` (motion-scale block) | painting full-view panel rise (`src/components/home/art-card/art-card.css`, Stripe dialog) |
| `--ease-reveal` | `cubic-bezier(0.2, 0, 0, 1)` | `src/app/globals.css` (motion-scale block) | painting full-view content reveal (`art-card.css`, `art-dialog-reveal`) |
| `--ease-scroll-settle` | `cubic-bezier(0.55, 0, 0.1, 1)` | `src/app/globals.css` (motion-scale block) | back to top (`scroll-tween.ts` reads it at runtime) |
| `--ease-step-quick` | `cubic-bezier(0.25, 0.8, 0.25, 1)` | `src/app/globals.css` (motion-scale block) | the carousel step (`STEP_QUICK_BEZIER` in `carousel-math.ts`; `step-ease.test.ts` keeps CSS and TS equal) and the drawer content entrance (`entrance.css`, `work-list.css`, `read-more.css`) |
| `--ease-calm` | `cubic-bezier(0.4, 0, 0.2, 1)` | `globals.css` | shipped home entrance (`home-entrance.css`), listening swell (`cosmic-sky.css`, `horizon-motion.css`), edge blur ramp (`viewport-edge-blur.css`), rows a /work filter brings in (`EASE_IN`, `work-filter-motion.ts`), the canvas pill's rise (`canvas-reader.css`) |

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
| `--duration-stagger-1` | `40ms` (`globals.css`, a phone's content beat, a filtered row's step in; defined in the phase-independent block with the card sizes, not the scale block) | | |
| `--duration-stagger-2` | `80ms` (`globals.css`, the content entrance's shared beat: the read-more; the index rows have their own, "Index entrance") | | |

Main consumers, at token level: `short-1` ring edge fade/z-index, `short-2` warm tooltip/segment 2, the
scrollbar's exit and reduced motion, `short-3` pointer chrome, `short-4` spotlight opacity and a study's exit
(`--wd-swap-out`), `short-5`/`short-7` entrance stagger (`short-7` is also the phone's one block length),
`short-6`/`short-8` entrance stagger, `short-9` work-list hover and thumb fades
(`work-list.css` `.wd-work-row`, `.wd-work-tile::before`, `@media (hover: hover) and (pointer: fine)`) and the
focus-viewer chrome delay (`focus-viewer.css` `.cv-viewer[data-ready] .cv-viewer__close`),
`medium-1` a filtered row's exit (`--wd-filter-out-duration`), `medium-2` ring glow fade and the underlines,
`medium-5` the usual close: drawer, backdrop, media zoom, painting full view; also tooltip delay and shader fade-in,
`medium-7` row segment entrance and the phone drawer open, `medium-8` the canvas pill's rise
(`canvas-reader.css` `--cv-chrome-duration`) and the feature cards' main slot, `long-1` phase row, theme crossfade,
the About expand and a filtered row's entrance (`--wd-filter-in-duration`), `long-2` icon settle and the filter's
glide (`--wd-filter-glide-duration`), `long-3` ring grow, `long-4` ring glow follow and the drawer's rise,
`extra-long-1` clock-driven crossfade, `extra-long-2`/`-3`/`-4` the drawn interface in one case study only
(`faux-ui.css`), `ambient-1`/`ambient-2` horizon breathe/drift, `stagger-1` the phone's
beat and a filtered row's step in (40ms); `stagger-2` the 80ms content beat
(`entrance.css` `--wd-enter-step`, which the read-more runs on).

### Hover growth

How a hovered card grows, in one place (`src/app/globals.css`, pf-3x9.187). The home cards read it through `--ring-*`
(`ring-hover.css`, `feature-cards.css`), the index grid's tiles directly (`focus-wall.ts`, `index-grid.css`). A tile takes the
two lengths only: it grows on its window's spring (`--wd-wall-open`, `--wd-wall-close`), as one movement. Another card that
grows under the pointer takes these, never a scale of its own.

| Token | Value | What it is |
| --- | --- | --- |
| `--hover-grow-y` / `--hover-grow-x` | `5px` / `2.5px` | how far, per side, whatever the card's size |
| `--hover-grow-duration` | `var(--duration-long-3)` (800ms) | in and out; 90% is there after about 350ms |
| `--hover-grow-ease` | `var(--ease-spring-grow)` | starts at speed, long soft end |

### Calm exception: entrances over 700ms

The usual entrance budget is 700ms. Four surfaces run longer on purpose. The first two are on `--ease-calm`
(`cubic-bezier(0.4, 0, 0.2, 1)`), which leaves at zero velocity so nothing launches:

- The shipped home entrance settles at 1650ms: eleven 150ms beats (`--entrance-beat`, `BEAT_MS`), the
  horizon and veil from 0, the frame lines from beat 2, the cards and nav together from beat 4 for 7 beats
  (`home-entrance.css`, `SHIPPED_ENTRANCE_TOTAL_MS`). Chosen by Dat on 2026-11-14 after tuning twelve
  variants; the beat went from 220 to 150ms on 2026-12-25 (pf-5lp.66, motion.md).
- The listening swell runs 3500ms in / 1200ms out, on three tokens ("Music mode" below) that every surface of it reads.
- The drawer opening, one surface: the panel rises for 1000ms (`--duration-long-4`) and its content enters for
  900ms (`--wd-enter-duration`, `entrance.css`), 800ms on an index page (`--wd-index-enter-duration`), on the
  carousel step's own curve.
- The Work Playground intro runs 2500ms (`INTRO_MS`, `src/components/canvas/intro.ts`), once per visit, on the
  power curves of the reference it is taken from. Its exit takes 550ms (`EXIT_MS`, `src/components/canvas/exit.ts`).
  Dat chose both on 2026-12-26, after 1900ms in and 430ms out felt too fast (pf-9cv.33).

### Music mode

One set of lengths on `:root` for everything that swells while the track plays. The shader runs the same numbers on its
own clock (`HORIZON_HOME_LISTENING`, `src/components/horizon/horizon-preset.ts`); the drift test keeps the two equal, so
retune both together. The dev tuning panel writes its own values over them, on the glow's CSS fallback only.

| Token | Value | Use |
| --- | --- | --- |
| `--horizon-listen-in` | `3500ms` | the swell, on `--ease-calm` |
| `--horizon-listen-out` | `1200ms` | the settle, on `--ease-calm` |
| `--horizon-listen-reduced` | `400ms` | the one crossfade under reduced motion, on `--ease-standard` |

Readers: `cosmic-sky.css`, `horizon-motion.css` (`.horizon-listen-layer`), `viewport-edge-blur.css` and
`now-playing-card.css` (the art's dissolve and its glow).

### Exits

An exit is not slower than its entrance, with one exception that Dat chose. As built:

| Surface | In | Out |
| --- | --- | --- |
| Drawer | 1000ms rise, 900ms content | 300ms, content 260ms |
| Drawer content, study to index | 800ms rows | 160ms |
| /work filter | 400ms a row, 40ms step | 240ms a row, 16ms step |
| About "If you're interested" (the exception) | 400ms height, 900ms blocks | 850ms, the divider 51ms behind |
| Work Playground | 2500ms | 550ms |
| Media zoom, painting full view | 450ms, 700ms | 300ms |

A hover that ends is not an exit: a home card goes back over the 800ms it came in on, and a tile of the index grid closes in
400ms after opening in 300ms, so that leaving stays calm.

**The exception: the About collapse.** It closes a tall column of text and scrolls the page back with it, so it is
read as one slow fold, not as a dismissal. Dat tried 300ms on the site's close and rejected it as much too fast
(2026-12-25, pf-3x9.164), and picked the original 1000ms fold "only a tad faster": **850ms** on
`cubic-bezier(0.77, 0, 0.175, 1)`, on a desktop and a phone alike. Do not align it with the other closes. To retune
it, change the one number, `--rm-collapse-duration` in `read-more.css`: the copy, the divider's beat, its box and the
scroll all follow.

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
| `--ring-grow-y`, `--ring-grow-x` | `calc(var(--hover-grow-y) + 1px)`, `calc(var(--hover-grow-x) + 1px)` | `src/components/home/ring-hover.css` |
| `--ring-grow` | `var(--hover-grow-duration)` = `--duration-long-3` | `src/components/home/ring-hover.css` |
| `--ring-follow` | `var(--duration-long-4)` | `ring-hover.css` |
| `--ring-fade` | `var(--duration-medium-2)` | `ring-hover.css` |
| `--ring-ease` | `var(--hover-grow-ease)` = `--ease-spring-grow` | `ring-hover.css` |
| `--ring-follow-ease` | `var(--ease-spring-follow)` | `ring-hover.css` |
| `--entrance-ease` | `var(--ease-emphasized-decelerate)`, then `var(--ease-calm)` when shipped | `src/components/home/home-entrance.css` |
| `--entrance-beat`, `--entrance-duration` | `150ms`; 6 beats = `900ms` | `home-entrance.css` |
| `--soft-duration`, `--soft-card-delay`, `--soft-card-duration`, `--soft-stagger` | 6, 4, 7 and 0 beats when shipped | `home-entrance.css` `[data-entrance-shipped]` |
| `--entrance-reduced-duration` | `var(--duration-short-2)` | `home-entrance.css` |
| `--wd-enter-ease`, `--wd-enter-blur-ease` | `var(--ease-step-quick)` | `src/components/work/entrance.css` |
| `--wd-enter-duration` | `900ms` (literal); `var(--duration-short-7)` on a phone ("Entrance stagger") | `entrance.css` `.wd-reader-panel` |
| `--wd-scrub-start`, `-end`, `-scale`, `-rise`, `-blur` | `0%`, `30%`, `0.9`, `10px` (literals), `var(--wd-defocus)`: the reveal on scroll. No duration and no curve, it is locked to the scroll (motion.md "Reveal on scroll") | `entrance.css` `.wd-reader-panel` |
| `--wd-scrub-end-row` | `12%`: where a row of the index list is clear | `entrance.css` `.wd-reader-panel`; `work-list.css` `.wd-work-list` |
| `--wd-scrub-settle` | `0ms`; list `--duration-short-9`, grid `--wd-wall-open`: how long a block on screen takes to clear off the scroll | `entrance.css`, `work-list.css`, `index-grid.css` |
| `--wd-index-enter-lead`, `-step`, `-cap`, `-duration` | `100ms`, `60ms`, `6`, `800ms` (literal); a phone's in "Index entrance" | `entrance.css` `.wd-reader-panel` |
| `--wd-filter-out-duration`, `-out-step`, `-in-duration`, `-in-step`, `-glide-duration` | `medium-1`, `16ms` (literal), `long-1`, `stagger-1`, `long-2`; a phone's in "Filter" | `entrance.css` `.wd-reader-panel`, read by `work-filter.ts` |
| `--wd-wall-open`, `--wd-wall-close` | `--duration-medium-5` 300ms, `--duration-long-1` 400ms: a tile of the index grid opening and closing under the pointer, as the length of a spring (motion.md, "Index pages: focus wall") | `entrance.css` `.wd-reader-panel`, read by `focus-wall.ts` |
| `--rm-collapse-duration`, `--rm-collapse-ease` | `850ms`, `cubic-bezier(0.77, 0, 0.175, 1)` (literals: Dat's pick, "Exits") | `src/components/about/read-more.css` |
| `--rm-rule-delay`, `--rm-rule-close` | 0.06 and 0.2 of `--rm-collapse-duration`: `51ms`, `170ms` | `read-more.css` |
| `--wd-fade-reduced` | `var(--duration-short-2) var(--ease-decelerate)` | `src/components/work/drawer-shell.css` `.wd-expand-layer`; every drawer page inherits it |
| `--wd-actions-reduced` | `var(--duration-short-2) var(--ease-decelerate)` | `src/components/work/reader.css` (the ruler) |
| `--wd-ruler-out` | `var(--duration-short-4) var(--ease-decelerate)` | `reader.css` |
| `--wd-ruler-enter-delay` | `calc((var(--wd-enter-cap, 9) + 1) * var(--wd-enter-step, 80ms))`: 800ms, or 80ms on a with-panel page (cap 0). No page mounts the ruler | `reader.css` |
| `--wd-backdrop-in` | `320ms var(--ease-decelerate)` (literal `320ms`) | `src/components/work/drawer-shell.css` |
| `--wd-backdrop-out` | `var(--duration-medium-5) var(--ease-default)` (the drawer close) | `drawer-shell.css` |
| `--wd-content-out` | `260ms var(--ease-default)` (~86% of the 300ms close; literal `260ms`) | `drawer-shell.css` |
| `--phase-row-exit-ms` | `240` (registered default `240`) | `src/components/theme/theme-toggle.css` |
| `--pd-duration` / `--pd-ease` | `var(--duration-short-7)` / `var(--ease-step-quick)` | `src/components/ui/position-dots.css` |
| `--lightbox-step` / `--lightbox-step-ease` | `var(--duration-medium-5)` / `var(--ease-default)`: every lightbox frame's change of size in a step; `--duration-short-4` / `--ease-standard` under reduced motion | `src/components/lightbox/lightbox-switch.css`, read by `use-lightbox-switch.ts` |
| `--lightbox-step-fade` / `--lightbox-step-fade-ease` | `var(--duration-short-6)` / `var(--ease-step-quick)`: the two pictures' change in the first part of it; `--duration-short-4` under reduced motion | `src/components/lightbox/lightbox-switch.css`, read by `use-lightbox-switch.ts` |
| `--cv-chrome-duration` / `--cv-chrome-ease` | `var(--duration-medium-8)` / `var(--ease-calm)` | `src/components/work/canvas-reader.css` |
| `--phase-enter-delay` | `0ms`, raised to `var(--horizon-transition-duration)` while a phase is switching | `theme-toggle.css` |

## Reading a token from a script

A timing a script plays, but a stylesheet could own, is read from the stylesheet: `readMs`, `readToken`,
`parseEase` in `src/lib/motion-tokens.ts`. A length is read the same way with `readPx`, which gives a rem token in px at
the browser's own font size (the lightbox morph's corner, `--radius-lg`). Today: the /work filter (`readFilterTiming`), back to top's curve, the
About scroll that follows the panel (its computed transition), and the canvas pills' quick exit. The drawer's
rise has its own reader (`riseTiming`, `rise.ts`).

- Read on the user's action, once, and keep the values for that motion. Never per frame, never inside a React
  commit: `getComputedStyle` flushes style.
- Read from the element, not the root, when the token has a phone value: the panel re-times it, so the script
  gets the phone's for free.
- A reader returns null when the token is missing. The fallback is the desktop's value, and a test pins it to
  the CSS (`work-filter.test.ts` is the pattern).

## Literal curves in TS

These own their values: they run before CSS loads, inside a commit, or on a clock no stylesheet plays (WebGL).
Each is repeated here as the shipped number, not as a proposal to tokenise.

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
| `DRAWER_CLOSE_S`, `DRAWER_CLOSE_EASE` | `0.3` s, `cubic-bezier(0.25, 0.1, 0.25, 1)` | `carousel-step.ts` |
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
| `TRAIL_HOLD_MS` | `100` ms | `src/components/home/glide-capsule.tsx` |
| `GLIDE_LEAD_SPRING` | stiffness `1100`, dampingRatio `0.9` | `src/components/home/glide-spring.ts` |
| `GLIDE_TRAIL_SPRING` | stiffness `900`, dampingRatio `0.9` | `glide-spring.ts` |
| `LINK_SWELL.spread` (About links) | `0.2` s for the wave to reach a letter 6em away (`REACH`); farther ones by the square root of the distance | `src/components/about/link-swell/config.ts` |
| `LINK_SWELL.spring` (About links) | stiffness `900`, dampingRatio `1` (no overshoot) | `config.ts`; [motion.md](./motion.md) "About links" |
| `hover peek` timing | reveal `450ms`, retract `350ms`, leave `120ms` | `src/components/home/carousel/hover-peek.ts` `DEFAULT_HOVER_PEEK` |
| `PEEK_EASING` | `cubic-bezier(0.22, 1, 0.36, 1)` | `hover-peek.ts` |
| `TURN_EASING` | `cubic-bezier(0.4, 0, 0.2, 1)` | `hover-peek.ts` |
| `PEEK_FADE_MS` | `120` ms | `hover-peek.ts` |
| `INTRO_MS` | `2500` ms; every intro beat is the reference's, scaled to it | `src/components/canvas/intro.ts` |
| `EXIT_MS` | `550` ms at most; every exit beat is scaled to it | `src/components/canvas/exit.ts` |
| `EXIT` | chrome `153`, tile delay `77`, spread `217`, fade `256` ms | `src/components/canvas/exit.ts` |
| `TRANSITION` | tile open `1450` ms, close `1010` ms | `src/components/canvas/transition.ts` |
| `KEYBOARD_GLIDE_MS` | `700` ms | `src/components/canvas/keyboard-nav.ts` |
| `SCROLL_DURATION_MIN` / `_MAX` / `SCROLL_FULL_PX` | `600` ms, up to `900` ms from `4000` px | `src/components/motion/scroll-tween.ts` |
| `OPEN_MS` / `CLOSE_MS` (media zoom) | `450` / `300` ms | `src/components/work/media-zoom.tsx` |
| `OPEN_EASE`, `CLOSE_EASE` (media zoom); `POWER3_IN_OUT_EASE` (canvas) | `cubic-bezier(0.65, 0, 0.35, 1)` | `media-zoom.tsx`; `src/components/canvas/transition.ts` |
| `CATCH_UP_EASE`, `FALL_EASE` (the shred); `CHROME_OUT_EASE` (canvas chrome out) | `cubic-bezier(0.55, 0, 1, 0.45)` | `src/components/home/art-card/art-card.tsx`; `src/components/work/canvas-reader.tsx` |

## Literal curves in CSS

| Curve | Occurrences | Source |
| --- | --- | --- |
| `cubic-bezier(0.23, 1, 0.32, 1)` | the token `--ease-emphasized-decelerate`; still literal in the drawer's content swap WAAPI call, which runs inside a commit | `src/components/work/drawer-shell.tsx` `DrawerShell`; `src/components/faux-ui/faux-ui.css` (comment) |
| `ease` = `cubic-bezier(0.25, 0.1, 0.25, 1)` | the whole drawer close: panel and nav flight (`DRAWER_CLOSE_EASE`, TS literal), backdrop out, desktop shadow crossfade, content out (CSS via `--ease-default`) | `src/components/work/carousel-step.ts`; `src/components/work/drawer-shell.css` |
| `cubic-bezier(0.34, 1.3, 0.64, 1)` | icon settle in CSS transitions | `src/components/theme/theme-toggle.css` `[data-sun]` |
| `cubic-bezier(0.2, 0.9, 0.3, 1)` | the orb's darting pupils (`orb-dart`) | `src/components/home/orb-expression.css` |
| `cubic-bezier(0.77, 0, 0.175, 1)` | `--rm-collapse-ease`, Dat's pick for the About collapse ("Exits") | `src/components/about/read-more.css` |
| `ease-in-out` / `ease-out` / `ease-in` / `linear` | keyword literals in component rules | e.g. `src/components/home/carousel/edge-blur.ts` `DEFAULT_BLUR`, `src/components/work/drawer-shell.css` `--wd-backdrop-in` |

## Recurring duration literals

Recorded because they appear in more than one file and are not all a scale step:

| Value | Appears in |
| --- | --- |
| `900ms` | `entrance.css` `--wd-enter-duration` (drawer content), `carousel-settings.ts` `DEFAULT_SETTINGS` (carousel step / drawer open) |
| `480ms` | `morph.ts` `MORPH_OPEN_S` (nav default open) |
| `320ms` | `drawer-shell.css` `--wd-backdrop-in` (backdrop in) |
| `300ms` | `carousel-step.ts` `DRAWER_CLOSE_S` (drawer close: panel and nav), `drawer-shell.css` (backdrop out) (desktop shadow crossfade), both via `--duration-medium-5`, `morph.ts` `MORPH_CLOSE_S` (nav default close), `media-zoom.tsx` `CLOSE_MS`, `theme-toggle.css` (tooltip delay, via `--duration-medium-5`) |
| `260ms` | `drawer-shell.css` `--wd-content-out` (drawer content out; also `drawer-shell.css` comment) |
| `240ms` | `theme-toggle.css` (row exit); `reader.css` reads it as `--duration-medium-1` |
| `160ms` | `reader.css` (ruler exit, via `--duration-short-4`) |
| `120ms` | reduced-motion fades, `use-morph.ts`, `nav-items.tsx` reduced transitions, `hover-peek.ts` `PEEK_FADE_MS` |
| `100ms` | ring edge fade and z-index step, `glide-capsule.tsx` trail hold, `theme-toggle.tsx` `PHASE_ROW_CLOSE_DELAY_MS` |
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
| `320ms`, `260ms` | `drawer-shell.css` | single-use, component-owned (`--wd-*`) variables; no other consumer |
| home-entrance choreography vars | `--entrance-beat: 150ms` (`home-entrance.css`) | one-off choreography stays in the component (comment at `globals.css` `:root`) |
| `100ms`, `60ms`, `800ms`, `16ms` | `entrance.css` (`--wd-index-enter-*`, `--wd-filter-out-step`) | the index's and the filter's own beats, in the block that owns them; the filter's exit step is tighter than `--duration-stagger-1` (40ms) on purpose |
| `1ms` transform, `0s` visibility | `art-card.css` `.art-card-canvas`, `.art-card-painting-button[data-shred-phase="exiting"] .art-card-canvas`; `smooth-scroll.css` `.lenis.lenis-autoToggle`; `theme-toggle.css` `.phase-row[data-visible="false"]` | not durations: a 1ms transform is a transition-end trigger hack, and `0s` is a visibility step that flips after an exit |
| `--phase-row-exit-ms` as a number | `theme-toggle.css` | registered as a unitless number so JS and CSS share it |

The TS-owned constants in "Literal curves in TS" above also stay literal; they run before CSS loads.

## Decisions worth knowing

- We chose four jobs, and ambient is the fourth, not a variant of continuity. Ambient is the only job
  that runs with no trigger, so it needs its own limits ([ADR 0003](./decisions/0003-motion-four-jobs-incl-ambient.md)).
- We chose one whole-page crossfade for a phase change, not per-element colour transitions. Every
  node changes on the same frame because it is one image pair.
- We chose a 700ms entrance budget (`--duration-medium-8`) and recorded the four surfaces that exceed
  it ("Calm exception").
- We chose to keep close faster than open ("Exits"). The drawer closes in 300ms on `ease`. The one exception is
  the About collapse, 850ms against a 400ms open: Dat's pick after trying it at 300ms.
- We chose one clock per surface, in CSS, that scripts read. The /work filter kept its own numbers in
  TypeScript, so it stayed at 700ms with a blur on a phone after the phone entrance went to 220ms without one.
- We chose to keep the state change under reduced motion and drop the movement: one opacity fade,
  no icon motion, no press scale.
- We chose a token per distinct value, not a rounded scale. Two curves that differ by a few percent
  stay two tokens (`--ease-out-quint` is not `--ease-emphasized-decelerate`), so a visual no-op refactor stays a no-op.
- We chose that hover never restarts an entrance. It replays the icon settle once and ends at rest.

## Entrance stagger (content beat)

Only the index pages stagger: "Index entrance" below. Text studies, under `/work` or `/play`, and About do
not: see "With-panel entrance". Nothing hand-writes a delay in ms.

- **Shared step:** `--wd-enter-step` on `.wd-reader-panel` (`entrance.css`): `--duration-stagger-2`
  (80ms), or `--duration-stagger-1` (40ms) on a phone. The read-more's reveal
  runs on it, not the index pages. `--wd-enter-cap` is read only by the scroll ruler's stylesheet, and no
  page mounts the ruler.

### Index entrance (`/work`, `/play`)

Dat's pick, 2026-12-25 (pf-3x9.161, "slower still"), over the 300ms lead, 80ms beat, 900ms and no cap it
had. The cap replaces the earlier "no cap" decision (pf-h2p.15): with a beat for every row, row 20 stayed
blank until 1.9s, so scrolling early showed empty rows.

Rows and tiles below the first screen do not play it: they reveal on scroll (motion.md "Reveal on scroll",
"Index pages", pf-3x9.195).

- **Four tokens, one place:** on `.wd-reader-panel` (`entrance.css`), read by the one set of list rules in
  `work-list.css`. Both pages take them by being a `.wd-work-column`; `/design-system` does too, through the
  same `SectionPanel` (its copy is slot 1; below 768 it opens the page, so it goes on the lead).

  | Token | Desktop | Phone | What it is |
  | --- | --- | --- | --- |
  | `--wd-index-enter-lead` | 100ms | 60ms | the wait when armed as the drawer opens, so the panel is visibly growing first; 0 on a direct load, a swap, or a list restored scrolled down |
  | `--wd-index-enter-step` | 60ms | `--duration-stagger-1` 40ms | one beat |
  | `--wd-index-enter-cap` | 6 | 4 | beats before the rest of the list shares the last one |
  | `--wd-index-enter-duration` | 800ms | `--duration-short-7` 220ms | each row, and its hairline |

- **Delay:** `lead + hold + (the row's beats, capped + its place in the row) * step`: "Row stagger" below. The
  breadcrumb, the phone title, the pills and the List / Grid switch go together on `lead + hold`. Below 768 there is no breadcrumb (responsive.md, "Phone page header"):
  the title and pills keep that beat, and on `/design-system`, where the breadcrumb had it alone, the copy takes it
  instead of following an empty one (`work-list.css`).
- **From home at 1440:** first content at 100ms, the last row starts at 460ms and all is at rest at 1260ms, for any
  number of rows; `/play`, with two, 1020ms. A direct load is 100ms sooner.
- **In the grid, at 1440:** rows of tiles start at 160, 280, 400 and 520ms, the last tile at 560ms.
- **Unchanged:** the curve, the 10px rise, `--wd-defocus`, reduced motion (none).
- **Close, reopen, swap:** the entrance is never dropped or restarted: "Interruptions" below.

### Row stagger (`/work`, `/play`, any grid)

The visual row is the step; the items of a row follow left to right inside one fixed spread. Dat's feedback on
pf-3x9.178: row by row, smooth whatever the row holds. `placeItems` (`src/components/work/entrance-stagger.ts`, pure)
turns the items' tops into places in beats; each clock multiplies by its own step.

| In beats | Tiles | List (one column) | What it is |
| --- | --- | --- | --- |
| Row to row | 2 (`GRID_ROW_BEATS`) | 1 | a row of several has to read as one row |
| First to last item of a row | 2/3 (`ROW_SPREAD_BEATS`) | 0 | the same for 2, 3 or more items; under the row step, so a row is on its way before the next starts |
| Cap | 6 (four rows start apart, the rest with the fourth) | 5 | `--wd-index-enter-cap` − 1, up to a whole row |

| Clock | Step | Tiles: row, spread | List: row |
| --- | --- | --- | --- |
| Page entrance | `--wd-index-enter-step` 60ms, after one beat for the heading | 120ms, 40ms | 60ms (as approved) |
| View change | `--wd-view-step` 40ms, no wait | 80ms, 27ms | 40ms |
| Filter arrivals | `--wd-filter-in-step` 40ms, no wait | 80ms, 27ms | 40ms (as approved; six steps) |

- Rows come from `offsetTop`, once, as the entrance is armed: columns, a filter and a short last row need no case, and
  a resize mid-entrance does not re-time it. A list is one column by definition and reads no layout.
- **Another grid takes it** by rendering `IndexList`. A grid of its own calls `placeItems` with its items' tops and
  gives each item `(i + x) * step` as its delay, capped at a whole row. Never `nth-child`, a column count or a delay per item.
- No layout, no script or reduced motion: nothing is tagged, so the content is simply there.

### Filter (`/work`)

A change inside the open page, so shorter than opening it (pf-3x9.164). Leaving rows go first, then the arriving
ones enter while the ones that stay glide to their new place. Choreography: motion.md "Work index — Motion/3D
filter".

| Token on `.wd-reader-panel` | Desktop | Phone |
| --- | --- | --- |
| `--wd-filter-out-duration` | `--duration-medium-1` 240ms | `--duration-short-4` 160ms |
| `--wd-filter-out-step` | 16ms | 16ms |
| `--wd-filter-in-duration` | `--duration-long-1` 400ms | `--duration-short-7` 220ms |
| `--wd-filter-in-step` | `--duration-stagger-1` 40ms | the same |
| `--wd-filter-glide-duration` | `--duration-long-2` 600ms | `--duration-medium-7` 360ms |

- The rows share `--wd-index-enter-cap` (6, a phone 4), and `--wd-defocus-out`: 8px, none on a touch screen.
- At most 336ms out and 640ms in (224 and 380 on a phone); the glide lands with the last arrival.
- `readFilterTiming` (`work-filter.ts`) reads them on each click. `work-filter.test.ts` checks that the exit is the
  shorter half and that the whole change stays under a second.

### View change (`/work`, `/play`)

List to grid and back (pf-3x9.178), from 1024 only, so there is no phone set. `view-change.ts` reads them.

| Token on `.wd-reader-panel` | Value | What it is |
| --- | --- | --- |
| `--wd-view-out` | `--duration-short-2` 120ms | the view that leaves: opacity and `--wd-defocus-out` (8px), ease-out |
| `--wd-view-in` | `--duration-long-1` 400ms | each row or tile that enters: the page entrance's own fade, 10px rise and `--wd-defocus` (10px) |
| `--wd-view-step` | `--duration-stagger-1` 40ms | one beat ("Row stagger"): 667ms in all for tiles, 600ms for rows |
| `--wd-view-ease` | `--ease-emphasized-decelerate` | the entrance's curve |

- **One entrance (pf-3x9.182, Dat: the switch lacked the blur).** The rows match the page entrance's rule in
  `work-list.css`; `[data-view-enter]` only gives it this clock. The filter's rows leave and arrive in the 8px of
  `--wd-defocus-out` too, so whatever comes or goes on an index page does it through a blur.
- **Only what can be seen blurs:** rows more than 120px out of view fade (`data-work-enter="far"`), 7 or 8 of 20 blur. At
  rest no filter and no running animation is left.
- **Interrupted:** the view turns round from its painted opacity and blur. A touch screen (both tokens `none`) and reduced
  motion have no blur.
- **Cost**, production build, median and p95 frame, without blur to with it. 1x CPU: 7.6 / 8.4 to 7.6 / 8.4ms. 4x: 10 to 14 / 58 to 78 to
  11 to 16 / 70 to 77ms, on a machine with other work running; the long frames are the layout swap's and are there without it.

The grid's own entrance is the index entrance above, row by row, on the same tokens.

### Phone

- **Phone entrance (pf-h2p.35):** one block in `entrance.css` re-times the same tokens below 768 and
  on a landscape phone. No page has a phone timing of its own.

  | Token on `.wd-reader-panel` | Desktop | Phone |
  | --- | --- | --- |
  | `--wd-open-duration` (read by `use-morph.ts` and `rise.ts`) | unset: 1000ms rise | `--duration-medium-7` 360ms (was 900ms) |
  | `--wd-enter-step` | 80ms | 40ms |
  | `--wd-enter-duration` | 900ms | `--duration-short-7` 220ms |
  | `--wd-index-enter-*` | "Index entrance" | the same table; the cap is 4 because a phone shows about five blocks |
  | `--wd-filter-*` | "Filter" | the same table |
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
content just arrives with it. What is below the fold at the open does not play it: it reveals on scroll (motion.md
"Reveal on scroll").

- **One source:** the class `wd-enter-with-panel` on the page's scroll column
  (`src/components/work/enter-with-panel.ts`). `use-morph.ts` (`releaseMs`) releases the content in the same
  commit as the flight. The blocks have no lead and no beat to begin with; those are the index pages'. A new
  page takes the entrance by wearing the class, and the reveal on scroll by scrolling in `ScrollRevealBox`.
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
  (`data-work-pending`, released by `data-js-late` after 3s, and then it does not enter when the bundle comes; the reveal on scroll still arms, as it touches only what is off screen, `playLate`): `EvenRag` breaks its paragraphs there, and
  text that is already visible never re-breaks.
- `enter-with-panel.test.tsx` pins all of this, and that no other page wears the class;
  `use-drawer-entrance.test.tsx` pins the close and the reopen.

## Usage

- Name the job first. Then take the curve and duration from the table in "Mental model".
- Animate `transform` and `opacity`. Do not animate layout.
- Enter on `--ease-emphasized-decelerate`, exit on `--ease-accelerate` or `--ease-default`, and make
  the exit shorter than the entrance.
- A study or a page of text enters with the panel (see "With-panel entrance") and reveals the rest on scroll; an index list staggers on `--wd-index-enter-*` (see "Index entrance"), always capped. A close leaves together; only a list the visitor changes (the /work filter) staggers its exit.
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
- [ ] Exits are shorter than entrances, or listed as the exception under "Exits".
- [ ] Under `prefers-reduced-motion`, the state change remains and the movement is gone.
- [ ] Ambient motion is slow, never blocks input, is paused when reduced, and is the only ambient layer in the view.
- [ ] The approved result is recorded in `motion.md`.
