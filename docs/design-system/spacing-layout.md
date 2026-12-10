# Spacing and layout — as built (refs re-verified 2026-12-10)

## Intent

Space and layout stay in CSS. A composition (the home page frame, the carousel) is built once at a
reference size and scaled; a reading page (the reader, the work list) flows and clamps. We document
the values the code actually runs, including the ones that do not sit on a tidy scale.

## Mental model

| Kind of page | Strategy | Mechanism |
| --- | --- | --- |
| Composition | Fixed geometry scaled to fit | `--fit` / `--home-fit` zoom: `max(--fit-min, min(1, 100vw / 1440, 100dvh / 910))`, see "Scale floor" |
| Reading page | Fluid | `clamp()` widths and Tailwind breakpoints |
| Fixed overlay | Anchored to a named layer | the z-index order under "Layer order" |

Either way the page must stay right while the window is dragged, not only at the four test widths.

## How the scale works

`--spacing: 0.25rem` is Tailwind's 4px step, so `gap-3` is 12px and `p-8` is 32px. Most values
are on that step. The ones that are not (the 36px carousel allowance, the 753 and 416 slot widths,
the 6px gap) are recorded in the tables below with their source. Derived values are written as
`calc()`/`var()` chains; "Derived relationships present in the code" lists each chain so a change
goes in the source value, not the result. Line numbers below were re-verified on 2026-12-10; find a token with
`rg -n "<token>" src`.

Geometry is CSS first: nothing on the home page or in the reader is positioned by measurement except
the two cases named in "Derived in JS". Values below are the ones in the source, including ones that
do not sit on a single scale.

## Scale floor (`--fit-min`)

One procedure sizes every composition (home frame, drawers, play lab, message screens):

```
fit = max(--fit-min, min(1, 100vw / W, 100dvh / H))      W, H = the composition's design frame
```

`--fit-min: 0.89` (`globals.css`, `:root`, declared once). A 16px paragraph never paints under 14.2px
and a 14px label never under 12.5px. Width drives the scale; height only shrinks it down to the
floor. Below the floor the page does the cheap thing instead of shrinking:

| Axis | What happens at the floor | Why |
| --- | --- | --- |
| Vertical | The page grows taller than the window and scrolls (home: `main` is `min-h-dvh`, the frame stops stretching). The nav dock stays in its composed slot and scrolls with the cards as one unit (never pinned). The edge-blur band clamps at 0 and the frame's vertical hairlines span the whole frame (`max(100%, 100dvh / fit)`). | Scrolling is free and everyone knows it; a smaller scale is not recoverable. |
| Horizontal | Never overflows. A fixed composition cannot reach the floor on width (tablet frame: width ratio >= 1 from 768; xl frame: >= 0.889 from 1280), and the xl home frame is also capped by `tan(atan2(100vw, 1440px))`, so a floor above 0.889 still cannot overflow. The drawers (fixed layer, fluid 12-column grid) are the one case where width < floor (768-1281): they reflow into the available design width (1151 at 1024, 863 at 768) instead of scrolling sideways. The reader's margin "Top" rail steps out below a 1280 container (same step as the index rail). | Reflow keeps every line inside the window; sideways scroll breaks the composition and keyboard reading. |

Why not drop height entirely: 1440x900 and every laptop (1366x768) would then scroll the home page
for a 10-142px sliver. Height-with-a-floor keeps those windows one-screen and only scrolls below
~0.89 (about 810px at xl, 858px at the tablet frame). Known edge: 1024x768 (the tablet frame needs
858px at 0.89) scrolls 90px, by design: the composition scrolls as one unit.

The xl home frame is width-capped (`--home-fit`), so the floor may exceed 1280 / 1440 = 0.889 without horizontal overflow (home and its dock scale by `--home-fit`, so they stay locked together). New compositions get the floor free by using
`max(var(--fit-min), min(1, tan(atan2(100vw, Wpx)), tan(atan2(100dvh, Hpx))))`.

Dev only: `?fitMin=0.7` (any route) overrides the token on `<html>` before first paint and keeps it
in sessionStorage for the tab; `?fitMin=reset` clears it. Range 0.3-1.5. It exists only when
`NODE_ENV === "development"` (`src/components/dev/fit-min-script.ts`, mounted in `layout.tsx`
beside the motion-debug time warp), so it never ships. `?fitMin=0.3` approximates the old
behaviour for before/after comparison.

## Breakpoints

Two site breakpoints, defined once: **md 768** (mobile gate ends, desktop composition and `--fit`
start) and **xl 1280** (tablet frame 768-1279 ends).

| Where | How it reads the value |
| --- | --- |
| Tailwind (`md:`, `xl:`) | `--breakpoint-md` / `--breakpoint-xl` in `@theme` (`src/app/globals.css`) |
| TypeScript | `BP` and `mq` in `src/lib/breakpoints.ts`: `matchMedia(mq.belowMd)`, `BP.md` |
| Plain CSS `@media` | The px literal (`768px`, `1280px`). CSS cannot read a token in `@media`; keep it in step with the two sources above |

Rules: below md is `(max-width: 767.98px)`, never `767px`, so a fractional viewport (zoom) lands on
one side in CSS and in JS. Write widths in px, not rem. Read the live query (`matchMedia(...).matches`),
never a one-time `innerWidth` capture, so a window drag across the step flips behaviour.
`src/lib/breakpoints.test.ts` fails if `BP` and the `@theme` tokens drift.

To add a breakpoint: add `--breakpoint-<name>` in `@theme`, add it to `BP` (and `mq` if JS needs it),
extend the test, and add a row here. Do not add an off-scale literal unless it is page-specific and
named: `--breakpoint-ds-rail: 56rem` (896) is the design-system-only step where the `/design-system`
TOC becomes a right rail. Known off-scale rules below 768 (640, 560, 480, 360) are mobile and out of
scope; 1024 is a half-used step (see pf-5lp.35).

## Base unit

`--spacing: 0.25rem` (`src/app/globals.css:1138`) is Tailwind's 4px step. The utilities actually used:

| Utility | px | Where |
| --- | --- | --- |
| `gap-1.5` | 6 | tracker pager dots (`src/components/home/tracker-widget.tsx:90`) |
| `p-0.5` | 2 | theme toggle track (`src/components/theme/theme-toggle.tsx:887`) |
| `gap-0.5` | 2 | theme menu rows (`src/components/theme/theme-toggle.tsx:1769`) |
| `p-1` | 4 | theme menu padding (`:1769`) |
| `gap-2` | 8 | theme menu icon → label (`:1789`) |
| `gap-3` | 12 | home column, nav item group, tracker bands horizontally (`src/components/home/home-layout.tsx:170`, `:175`, `src/components/home/home-nav.tsx:47`) |
| `p-3` / `px-3` | 12 | theme menu row inline padding (`src/components/theme/theme-toggle.tsx:1789`) |
| `p-4` / `px-4` / `inset-4` | 16 | nav bar, home frame, dev panels (`src/components/home/home-nav.tsx:38`) |
| `p-5` | 20 | featured card at 375 (`src/components/home/home-cards.tsx:62`) |
| `mx-3` | 12 | nav divider margin; with the 12px flex gap on each side it is 24px of air (`src/components/home/home-nav.tsx:49-53`) |
| `p-8` | 32 | featured card at `md`+ (`src/components/home/home-cards.tsx:62`) |
| `h-11` | 44 | theme menu row (`src/components/theme/theme-toggle.tsx:1789`) |

## Home page frame

| Item | Value | Source |
| --- | --- | --- |
| Outer frame max width | `1200px` | `src/components/home/home-layout.tsx:130` |
| Frame padding | `16px`; from `md` `32px` inline and `60px` block (`md:py-15`, no `xl` step) | `home-layout.tsx:130` (`px-4 py-4 md:px-8 md:py-15`) |
| 768-1279 frame override | `width` / `max-width: 768px`, `height: 964px`, `padding: 48px 32px`, `margin-block: auto` | `src/app/globals.css:368-406` |
| Frame scale | `zoom: var(--home-fit)` on `[data-home-frame]` from `md` | `globals.css:355` |
| Content column | `max-width: 1136px`, `gap: 12px` | `home-layout.tsx:170` |
| Vertical frame lines | `1px`, on the frame's left/right edges, from `md`; `top: var(--frame-line-v-top)`, `height: var(--frame-line-v-height)` | `home-layout.tsx:137-154` |
| Horizontal frame lines | `1px`, `inset-x-0`, from `md`; top at `var(--frame-line-top)`, bottom at `calc(var(--frame-line-top) + var(--frame-line-height) - 1px)` | `home-layout.tsx:155-168` |
| Nav slot | `h-16` (64px) | `home-layout.tsx:234` |

`--frame-gap` no longer exists. The frame lines are placed by four custom properties set on
`[data-home-frame]` in `globals.css`:

| Property | `>=1280` (xl) | `768-1279` (tablet) | Source |
| --- | --- | --- | --- |
| `--frame-line-top` | `calc((100% - 910px) / 2)` | `0px` | `src/app/globals.css:348`, `:404` |
| `--frame-line-height` | `909px` | `964px` | `:349`, `:405` |
| `--frame-line-v-top` | `calc((100% - var(--frame-line-v-height)) / 2)` | same | `globals.css` |
| `--frame-line-v-height` | `max(100%, calc(100dvh / var(--home-fit)))` | same | `globals.css` |

The xl box is the 910px ink frame (780px content + 64px bottom gap + 65px top gap including the 1px
top line, plus 1px of centring slack; comment at `globals.css:297-308`). The tablet box is the
768 × 964 artboard. The verticals run the full viewport height in both, or the whole frame when the floor makes it taller.

### Home fit (`--home-fit`)

`--home-fit: 1` on `:root` (`globals.css:238`); `zoom: var(--home-fit)` scales the frame
(`globals.css:355`). It never grows past 1.

| Viewport | Value | Source |
| --- | --- | --- |
| below 768 | `1` | `globals.css:238` |
| `768-1279` | `max(var(--fit-min), min(1, tan(atan2(100vw, 768px)), tan(atan2(100dvh, 964px))))` | `globals.css` `--home-fit` in the 768-1279 block |
| `>=1280` | `min(var(--fit), tan(atan2(100vw, 1440px)))`, with `--fit` = `max(var(--fit-min), min(1, tan(atan2(100vw, 1440px)), tan(atan2(100dvh, 910px))))` | `globals.css` `--fit`, `--home-fit` |

The other fixed compositions (drawer, play lab, message screens) keep `--fit`: they are still the xl
composition at every desktop width (comment at `globals.css:219-229` and `:232-236`). The nav dock takes `--home-fit`
on the home route at 768-1279 and `--fit` otherwise (`nav-dock.css:53-61`, `:74-82`).

## Nav dock

| Item | Value | Source |
| --- | --- | --- |
| `--wd-frame-pad` | `16px`; from `md` `60px` | `src/components/nav/nav-dock.css:18`, `:41` |
| `--wd-nav-offset` | `824px` below `md` (literal); from `md` `calc(var(--card-h-xl) + 12px + 416px + 12px)` = `716px` | `nav-dock.css:19`, `:42` |
| Top | `max(calc(var(--wd-frame-pad) + var(--wd-nav-offset)), calc(50dvh + var(--wd-nav-offset) / 2 - 2rem))`; from `md` in the home state the `50dvh` term is `50dvh / var(--fit)`, using `--home-fit` for both zoom and that term (the dock is absolute, never pinned); the 768-1279 slot `top` is `max(852px, 50dvh / fit + 370px)` | `nav-dock.css:21-25`, `:53-58` |
| Left | `max(var(--wd-frame-pad), calc(50% - 568px))` | `nav-dock.css:26`, `:59` |
| Width | `min(1136px, 100% - var(--wd-frame-pad) * 2)` | `nav-dock.css:27`, `:60` |
| Zoom | `zoom: var(--fit)` from `md` | `nav-dock.css:43` |
| 768-1279 home slot | `zoom: var(--home-fit)`, `top: max(852px, calc(50dvh / var(--home-fit) + 370px))`, `left: max(32px, calc(50% - 352px))`, `width: min(704px, 100% - 64px)` | `nav-dock.css:74-82` |
| z-index | `60` | `nav-dock.css:30` |
| Reader position | `position: fixed; top: calc(var(--wd-panel-inset) + var(--wd-nav-inset))` | `nav-dock.css:86-89` |
| Nav box | `h-16`, `px-4`, `rounded-lg` | `src/components/home/home-nav.tsx:38` |

The xl offset is derived from the shared card-size token: tracker card `--card-h-xl` (276px) + 12px
gap + 416px card band + 12px gap = 716px (`nav-dock.css:42`; `--card-h-xl` at `globals.css:594`). The
768-1279 slot is its own rule: 48px frame inset + 220px top band + 12px + 560px band + 12px = 852px
from the frame's top, which is 370px below the 482px frame centre at fit 1 (370 = 852 - 964 / 2, the 964px frame's half height; this is the `370px` in the `top` formula) (`nav-dock.css:64-73`
comment). The below-`md` `824px` is left as a literal: it does not equal the same sum for the 160px
card (160 + 12 + 420 + 12 = 604px) and its derivation is unclear; the dock corrects any drift against
`[data-nav-slot]` at runtime when it is over `0.5px` (`src/components/nav/nav-dock.tsx:250-276`; `SNAP_PX` at `:40`).

## Viewport edge blur

Fixed progressive blur at the top and bottom of the viewport on the homepage only
(`src/components/edge-blur/viewport-edge-blur.tsx`, mounted by `<ViewportEdgeBlur />` in
`src/app/(site)/layout.tsx:51`, not in the root layout; `/work*` composes the home screen from its own layout and
gets no bands): content scrolling under an edge blurs more the closer it gets to it. PR #81 scoped it
to the homepage and raised the band from `64px` to `172px`.

| Item | Value | Source |
| --- | --- | --- |
| Band height | `172px` on `:root` (`--edge-blur-height`; the CSS falls back to `172px`); from `md` `min(172px, (100dvh - 780px * var(--fit)) / 2)`, at 768-1279 `min(172px, (100dvh - 868px * var(--home-fit)) / 2)` | `src/app/globals.css:283`, `:329-332`, `:382-385`; `viewport-edge-blur.css:41-42` |
| Bottom band | `172px + env(safe-area-inset-bottom)` | `viewport-edge-blur.css:68-73` |
| Peak band blur | `8px` (`--edge-blur-max`; from `md` `8px * var(--fit)`, at 768-1279 `8px * var(--home-fit)`); ramp `0.5/1/2/4/6/8px` | `globals.css:284`, `:333`, `:386`; `viewport-edge-blur.css:106-127` |
| Bands per edge | six, the reader's stops (percentages of the band) | `src/components/work/blur-stack.css` |
| z-index | `40` | `viewport-edge-blur.css:37` |

## Layer order (fixed overlays)

| Layer | z-index | Source |
| --- | --- | --- |
| Entrance veil | `10` | `src/components/home/home-entrance.css:44` |
| Viewport edge blur (homepage only) | `40` | `src/components/edge-blur/viewport-edge-blur.css` |
| Reader (drawer) layer | `50` | `src/components/work/drawer-shell.css:31` |
| Nav dock | `60` | `nav-dock.css:30` |

On the homepage the edge blur sits between the content and the reader, so the nav stays sharp where it passes over
the top band, and an open study's panel covers both bands rather than stacking under them.

Inside a drawer view the order is page content < reader blur stack (`z-index: 1`) < nav. The scroll boxes
`.wd-reader-scroll` and `.wd-index-scroll` are `isolation: isolate`, so nothing inside them, whatever its
`z-index`, can paint over the blur; the overlay scrollbar and nav are siblings outside the box
(`src/components/work/blur-stack.css`, `blur-stack.test.tsx`, pf-3x9.87).

## Home bands and cards

| Element | 375 | `md` (768) | `lg` (1024) | `xl` (1280) | Source |
| --- | --- | --- | --- | --- | --- |
| Tracker card | `160×160`, `padding-block: 22px` | `220×220`, `26px` top | `220×220` | `275w × 276h` | `src/components/home/tracker-widget.tsx:78` (`h-(--card-h) w-(--card-w)`) |
| Now-playing card | same size as the tracker card | same | same | same | `src/components/home/now-playing-card.tsx:95` (`h-(--card-h) w-(--card-w)`) |
| Tracker grid | `98px` wide (7×7) | `165px` (two 7×16 bands) | same | `223px` | `tracker-widget.tsx:54`, `:65`, `:85` |
| Tracker cell gap | `3px` | `3px` | `3px` | `3px` | `tracker-widget.tsx:54`, `:65` |
| Gap between tracker bands | — | `9px` | `9px` | `9px` | `tracker-widget.tsx:85` |
| Tracker pager dot | `6px` (`size-1.5`), `6px` gap | same | same | same | `tracker-widget.tsx:90-93` |
| Featured card band | `420px` | `560px` | same | `416px` | `src/components/home/home-cards.tsx:62` (420), `src/components/home/carousel/home-carousel.css:31`, `:50` (416, 560), `src/components/home/home-layout.tsx:216` |
| Empty-work band | `420px` | `560px` | same | `416px` | `home-layout.tsx:197` |
| Featured card padding | `20px` (`p-5`) | `32px` (`md:p-8`) | same | same | `src/components/home/home-cards.tsx:62` |
| Play card (home) | `849×276` at 1440 | same | same | same | the home `PlayCard` is `flex-1` (`src/components/home/home-cards.tsx:169-173`; cell `min-w-0 flex-1` at `src/components/home/home-layout.tsx:183-190`), so its width is `1136 − 275 − 12 = 849` at 1440 and the height `276` follows the tracker card (`src/components/home/tracker-widget.tsx:78`); `/play` has its own fixed 849×276 at `src/components/play/play-card.tsx:31` |
| Nav orb | `36px` | same | same | same | `src/components/home/gaze-orb.tsx:28` (`BASE = 36`); `src/components/player/nav-orb.tsx:29` (`size-9`) |
| Orb eyes | `3.4×8px` at `top: 10.5px`, `left: 13.5px` / `20.6px`; hover/focus bends the same bar into a `6.7×4.5` dome | same | same | same | `gaze-orb.tsx:29-32`, `:258-264`, `:285-290`, `nav-items.css` |
| Nav item | `h-8` (32px), `px-2` | same | same | same | `src/components/home/nav-item-class.ts:7` |
| Nav divider | `mx-3` + 12px flex gap (24px each side), `h-5` (20px), `w-px` | visible | visible | visible | `src/components/home/home-nav.tsx:49-53` |

The two cards share `--card-w` / `--card-h`: `160px` / `160px` by default, `220px` / `220px` from
`48rem`, and `var(--card-w-xl)` / `var(--card-h-xl)` = `275px` / `276px` from `80rem`
(`src/app/globals.css:591-594`, `:631-632`, `:638-639`). The xl pair stays defined separately because
the nav dock's offset is derived from `--card-h-xl` (see Nav dock).

## Carousel

| Item | 375–767 | `md` (768-1279) | `lg` (1024) | `xl` (1280+) | Source |
| --- | --- | --- | --- | --- | --- |
| Layout | stacked card + slivers | carousel | carousel | carousel | `src/components/home/home-layout.tsx:205-216` |
| Row height | — | `560px` | same | `416px` | `src/components/home/carousel/home-carousel.css:31`, `:50` |
| Slot 0 | — | `444fr` | same | `753fr` | `home-carousel.css:15`, `:45` |
| Slot 1 | — | `120fr` | same | `180fr` | `home-carousel.css:16`, `:46` |
| Slot 2 | — | `52fr` | same | `83fr` | `:17`, `:47` |
| Slot 3 | — | `52fr` | same | `84fr` | `:18`, `:48` |
| Gap | — | `12px` | `12px` | `12px` | `home-carousel.css:60`; `GAP = 12` at `src/components/home/carousel/carousel-math.ts:12` |
| Card shadow pad | `8px` | `8px` | `8px` | `8px` | `home-carousel.css:28` |

- Unit: `--u: calc((100% - 36px) / (var(--c0) + var(--c1) + var(--c2) + var(--c3)))`
  (`home-carousel.css:20-23`). The `36px` is three 12px gaps.
- Pre-measure placement: slot *n* left is `--c-off + --u * (sum of earlier columns) + 12px * n`, width
  `--u * --cn` (`home-carousel.css:207-230`).
- Short runs centre their own columns: `--c-off` is `(100% − u·Σc) / 2` for 1 slot, with `+12px` /
  `+24px` for 2 and 3 slots (`home-carousel.css:71-93`).
- Row clip: rest `inset(-12px -6px)`; stepping `inset(-12px -4px -12px 0)`; peeking `inset(-12px 0 -12px -6px)`
  (`home-carousel.css:35`, `:528`, `:548`).
- Edge mask (`edgeWidth`): `28px` fade starting `12px` in; mask image is 24px larger on every side and
  positioned `-12px -12px` (`home-carousel.css:309-310`; default `src/components/home/carousel/edge-blur.ts:15-18`).
- Edge blur: `2.5px` (`src/components/home/carousel/edge-blur.ts:17`).
- Hover peek defaults: reach `32px` inside the column, `24px` outside, reveal `450ms`, retract `350ms`,
  leave delay `120ms`, fade strength `0.5`, progressive-blur ramp `100%`, max blur `8px`, fade width
  `40%` of the card (`src/components/home/carousel/hover-peek.ts:33-43`).
- Peek fade is derived: `Math.max(8, Math.round(cardWidth * 40 / 100))` — `34px` for the 84px last slot
  and `33px` for the 83px slot 2 at `xl` (`src/components/home/carousel/home-carousel.tsx:1980-1981`).
- Peek shift: last slot width + 12px gap → `96px` at `xl` (`hover-peek.ts:116-120`).
- Slim-card content fade: `28px`, `clamp(0px, var(--car-wide) − 100cqw, 28px)`
  (`home-carousel.css:748-765`).

## Reader (drawer)

Since pf-7mp the reader reads the shared 12-column drawer grid ([drawer-grid.md](./drawer-grid.md): 24px gutter, 1024px at 1440, scaled by `--fit`). The table below records the reader's own geometry and gaps.

| Item | Below 768 | 768+ | Source |
| --- | --- | --- | --- |
| `--wd-panel-inset` | `0px` | `16px` | `src/app/globals.css:208`, `:293` |
| `--wd-nav-inset` | `16px` | `28px` | `:209`, `:294` |
| `--wd-nav-height` | `4rem` | `4rem` | `:210` |
| `--wd-nav-content-gap` | `24px` | `32px` | `:211`, `:295` |
| `--wd-phase-row-gap` | `4px` | `4px` | `:214` |
| Panel radius / elevation | none | `12px`, `--shadow-card` + ambient shadow | `src/components/work/drawer-shell.css:72-73` |
| Column max width | `582px` (550 measure + 2 × `--reader-gutter` 16px), one centred column | `min(1024px, 100cqi - 96px)` grid + 2 × `--reader-gutter`; 12 columns, 24px gutter, 63.33px each at 1440, scaled by `--fit` | `reader.css` `.wd-reader-column`; `globals.css` `--wd-grid-w`, `--wd-grid-cols`, `--wd-col-gap` |
| Back row | the column's own box (same max-width, same centre line), no inline padding, so the breadcrumb's first letter (8px overhang + 8px item padding) sits on column 1, the title's left edge | same | `reader.css` `.wd-reader-back-row` |
| Column padding | inline `--reader-gutter` (16px), top `--wd-intro-gap` (40px; 52px to first content with the breadcrumb's 12px margin), bottom `64px`; the back row owns the nav clearance | same | `reader.css` `.wd-reader-column` |
| Rail | hidden | shown while the reader container is ≥1280 (`@container (max-width: 1279.98px)` hides it, `reader.css:167-171`), in the right margin: `left: calc(100% - gutter + --reader-note-gap)`, `width: max-content`, `min-width: 44px` | `reader.css` `.wd-rail` |
| Margin note / caption | in the flow | note: c10-12 (`grid-column: 10 / span 3`), top `2px`; caption: the same cells, width `--wd-aside-col` (238px at 1440) at `left: calc(100% + var(--wd-col-gap))`, top `4px` | `reader.css` `.wd-note`, `.wd-caption-margin` |
| Body / figures | blocks stack in one column | body and plain figures: c3-9; wide figure, media row and contact sheet: 1-12; 2-up row 6+6, 3-up row 4+4+4 (`--wd-col-gap` between) | `reader.css` `.wd-prose > *`, `.wd-fig-*`, `.wd-contact` |
| Masonry media row (`<Row masonry>`) | one column | 3 columns from 1024, 2 from 768: each figure, in source order, into the currently shortest column at its manifest aspect (no crop); `--wd-col-gap` between columns and between the figures in one column | `masonry.ts`, `masonry-columns.tsx`; `reader.css` `.wd-fig-row[data-masonry]`, `.wd-masonry-col` |
| Reader gaps | `--reader-gutter`, `--reader-gap-2xs/-meta/-heading/-xs/-sm/-fig/-pre/-contact/-lg/-xl`, `--reader-note-gap` | same | `reader.css` `.wd-reader-column` |
| Header band | title, then Year / Client / Type cells stacked | title and hairline across 1-12; Year c1, Client c2-5, Type c11-12 right (tracked uppercase label over its value) | `reader.css` `.wd-band`, `.wd-cells`; `IntroBand` in `parts.tsx` |
| Case-study header to first figure | `56px` | same; equals figure to Previous / Next (`--reader-gap-xl`): band margin `xl - fig` (32px) + the figure's 24px | `reader.css` `.wd-band:has(+ .wd-prose-case)` |
| Previous / Next | stacked, one hairline | subgrid across 1-12: Previous c1-4, Next c9-12, Next's right edge on the column 12 line; tracks are the main grid's `minmax(0, 1fr)` | `reader.css` `.wd-projnav` |
| Contact grid | 4 columns, `--reader-gap-2xs` gap, `4/3` cells | 4 columns, `--wd-col-gap` gap, `4/3` cells | `reader.css` `.wd-contact-grid` |
| Step media | `16 / 9` | same | `reader.css:1173-1176` |
| Step bar inset | `12px`, `12px` gap | same | `reader.css:1178-1188` |
| Step tab | `30×30`, radius `6px`, `4px` gap | same | `reader.css:1190-1209` |
| Replay chip | `5px 9px` padding, radius `6px`, 44px target | same | `reader.css:1221-1245` |
| Thumb targets (`.wd-reader-actions`) | `44×44`, `999px` radius, `16px` minimum inset | hidden (`display: none`; the rail is the way to the top) | `reader.css:253-257` |
| Blur stack | height `calc(var(--wd-nav-inset) + var(--wd-nav-height))`, six bands 1/2/4/8/16/32px | same | `src/components/work/blur-stack.tsx:8-11`; `src/components/work/reader.tsx:34`; `src/components/work/blur-stack.css:60-95` |
| Blur band stops | `83.33/100`, `66.67/83.33`, `50/66.67`, `33.33/50`, `16.67/33.33`, `0/16.67` | same | `blur-stack.css:60-95` |


### Ruler

| Item | Value | Source |
| --- | --- | --- |
| Gap from column | `40px`, grows to `max(40px, (room − width) / 2)` | `src/components/work/scroll-ruler.tsx:85`, `:354` |
| Clearance from panel edge | `16px`; ruler hides when `room < 40 + width + 16` | `scroll-ruler.tsx:87`, `:356` |
| Width | `18px` (JS fallback `18`) | `src/components/work/scroll-ruler.css:18`; `scroll-ruler.tsx:91` |
| Tick row | `13px` | `scroll-ruler.css:16` |
| Vertical padding | `10px` | `scroll-ruler.css:17` |
| Right offset | `var(--wd-ruler-right, 22px)`, written back in px | `scroll-ruler.css:22`; `scroll-ruler.tsx:357` |
| Tick | `13×1px`, `scaleX(0.46)` → 6px at rest, radius `1px` | `scroll-ruler.css:64-75` |
| Section tick | `15×1px`, `scaleX(0.73)` → 11px at rest, radius `3px` row | `scroll-ruler.css:84-91` |
| Indicator | `2px` tall, radius `1px` | `scroll-ruler.css:143-152` |
| Hover card | `280px` wide, `12px` from the ruler, padding `10px 12px 11px` | `scroll-ruler.css:163-189` |
| Jump hold | `1200ms` | `scroll-ruler.tsx:89` |

## About page

The portrait sits on columns 1-6 and the copy on 7-12 of the shared drawer grid; the intro line's box top
(trimmed to cap height) shares the portrait's top. The portrait figure also carries `.wd-fig` (reader.css,
`margin-top: 24px`), so its margin rule is `.about-photo .about-photo-fig` (two classes) and wins regardless of
stylesheet order; the photo top equals the heading's cap-top.

| Item | Value | Token | Source |
| --- | --- | --- | --- |
| Gap under the lead | 24px | `--reader-gap-fig` (`.about-lead + .wd-p`) | `about-reader.css` |
| Paragraph spacing, bio and long story | 16px | `.wd-p` margin-top (`--reader-gap-xs`) | `reader.css` |
| Figure spacing in the long story | 24px | `.wd-fig` margin-top (`--reader-gap-fig`) | `reader.css` |
| Gap above the toggle | 28px | `--reader-gap-sm` | `read-more.css` |
| Toggle box | min-height 44px, padding 8px 0 | the 44px target | `read-more.css` |
| Toggle label to divider | about 25.7px | 16px `--reader-gap-xs` margin plus the toggle's own padding | `read-more.css` |
| Divider to first long-story paragraph | about 23.7px | 8px `--reader-gap-2xs` margin plus the 16px paragraph margin | `read-more.css` |
| Chevron gap and size | 6px, 16px | `--rm-gap`, `--rm-chevron` (the label cell's padding is derived from them) | `read-more.css` |

- **One spacing rule for paragraphs.** Every block carries its own margin-top, in the bio and in the long story.
  The long story's body is a flex column with no `gap`: an earlier `gap: 1rem` on top of each paragraph's 16px
  margin put the paragraphs 32px apart (measured 31.6px).
- Divider structure: toggle, then a 1px `--outline-variant` hairline, then the long story; the line draws in and
  carries the rule-spotlight glow (see [motion.md](./motion.md) "About").

## Controls

| Element | Value | Source |
| --- | --- | --- |
| Theme toggle track | `segments × 34px + 4px` → `106px` (3 segments), `140px` (4) | `src/components/theme/theme-toggle.tsx:455-460` |
| Track height | `32px`, padding `2px` | `theme-toggle.tsx:887` (`h-8 p-0.5`) |
| Segment | `28px` high (`h-7`), `flex-1`, radius `6px` | `theme-toggle.tsx:757` |
| Selection pill | `28px` high, radius `6px`, `2px` inside the track | `theme-toggle.tsx:465-467` |
| Phase toggle button | `32×32` (`size-8`), radius `8px` | `theme-toggle.tsx:1757` |
| Theme menu | `168px` wide, `4px` padding, `2px` row gap, rows `44px` | `theme-toggle.tsx:1769`, `:1789` |
| Menu icons | `16px` | `GlyphIcon` `width/height="16"` at `theme-toggle.tsx:316-317` |

## Breakpoints and media conditions

| Condition | Where |
| --- | --- |
| `375px` | design reference for `--text-title-sm`, tracker and card sizes |
| `min-width: 768px` | `md`: home carousel, 32px inline / 60px block frame pad, `--fit` zoom, 16px panel inset, rail absent |
| `min-width: 1024px` | `lg`: 3-column masonry media row (`src/components/work/masonry.ts:25`), daily-painting embed (`src/components/play/daily-painting-embed.css:14`) |
| `min-width: 1280px` | `xl`: `--home-fit` returns to `--fit`, 416px carousel, 753/180/83/84 slots, `275×276` cards |
| `min-width: 768px` | frame lines (`src/components/home/home-layout.tsx:137-168`) and, with `(hover: hover) and (pointer: fine)`, the spotlight (`src/components/home/frame-line-spotlight.css:25`) |
| `@container (max-width: 1279.98px)` | the reader's "Top" rail steps out (`src/components/work/reader.css:167-171`) |
| `(hover: hover) and (pointer: fine)` | hover states: ring, glide, peek, spotlight, ruler |
| `(pointer: coarse)` | +6px invisible hit area on the theme segments (`src/components/theme/theme-toggle.css:386-394`). Nav items and the orb get theirs on every pointer (`src/components/home/nav-items.css:204-232`) |
| `height` (`dvh`) | nav top (`50dvh`), `--fit` / `--home-fit` (`100dvh` term), `--edge-blur-height`, panel max height |
| `prefers-reduced-motion` / `prefers-reduced-transparency` | motion drops / blur-stack fallback |

No `@theme` overrides of `--breakpoint-*` exist; these are Tailwind's defaults plus the explicit
arbitrary variants above.

## Mobile gate

Below `768px` the root layout paints one full-screen dialog instead of the pages while the mobile
layouts are being built; `/dev/*` is the only exclusion. It reuses the boundary screens' column
(`MessageColumn`); the gate's block is centered as a whole with an auto margin (not
`justify-content`, which clips tall content), with its text left-aligned. A wide load never mounts
its horizon.

| Item | Value | Source |
| --- | --- | --- |
| Breakpoint | `max-width: 767.98px`; visibility follows the viewport only | `src/components/system/mobile-gate.css` |
| Exclusion | the component returns `null` when `usePathname()` starts with `/dev` | `src/components/system/mobile-gate.tsx` |
| Layer | `fixed`, `inset: 0`, `z-index: 70` — above the drawer (`50`) and nav dock (`60`) | `mobile-gate.css` |
| Lock | `html`/`body` get `overflow: hidden`, `.wd-nav-dock` is hidden; the gate scrolls itself | `mobile-gate.css` |
| Safe area | `padding: env(safe-area-inset-*)` | `mobile-gate.css` |
| Horizon | client-only `HorizonLive`, mounted once `matchMedia("(max-width: 767.98px)")` matches | `mobile-gate.tsx` |
| Bypass | click stores `sessionStorage["mobile-gate:desktop"] = "1"`, sets `data-desktop-view` on `<html>` and the viewport meta to `width=1280`; the pre-paint script restores both on reload | `mobile-gate.tsx`; `src/app/layout.tsx` |
| Narrow desktop | desktop browsers ignore the meta, so the next frame still matches under 768: the flag and marker are cleared and the button becomes a "window is too narrow" line; widening past 768 hides the gate by CSS | `mobile-gate.tsx`; `mobile-gate.css` |

## Derived relationships present in the code

| Derived value | Expression | Source |
| --- | --- | --- |
| Carousel unit | `(100% − 36px) / (c0+c1+c2+c3)` | `home-carousel.css:20-23` |
| Carousel slot left/width | `c-off + u·Σc + 12n`, `u·cn` | `home-carousel.css:207-230` |
| Peek shift | `lastSlot.w + gap` | `src/components/home/carousel/hover-peek.ts:118` |
| Peek fade widths | `max(8, round(slot.w · 40 / 100))` | `src/components/home/carousel/home-carousel.tsx:1980-1981` |
| Nav dock top | `max(pad + offset, 50dvh + offset/2 − 2rem)` | `nav-dock.css:21-25` |
| Nav dock xl offset | `--card-h-xl + 12 + 416 + 12` = `716px` | `nav-dock.css:42` |
| Nav dock width | `min(1136, 100% − 2·pad)` | `nav-dock.css:27` |
| Frame fit | `max(--fit-min, min(1, 100vw / 1440, 100dvh / 910))`; tablet `max(--fit-min, min(1, 100vw / 768, 100dvh / 964))` | `globals.css:309-316`, `:370-377` |
| Column top / rail top / scroll margin | `nav inset + nav height + content gap` | `reader.css:43-45`; `scroll-ruler.css:224-228` |
| Ring inner radius | `--radius-lg − 1px` | `ring-hover.css:37` |
| Ruler gap | `max(40, (room − width)/2)`, then `room − gap − width` written to `--wd-ruler-right` | `scroll-ruler.tsx:354-357` |
| Blur stack height | `nav inset + nav height` | `src/components/work/reader.tsx:34` |
| Toggle track width | `segments · 34 + 4` | `theme-toggle.tsx:455-460` |
| Faux-UI scale | container width / 753; the work-index cover uses `max(w/753, h/416)` | `src/components/faux-ui/faux-ui.css:41-49` |

## Derived in JS

| Case | What is measured | Source |
| --- | --- | --- |
| Carousel after first measure | slot boxes in px, then `data-ready` stops the CSS ratios applying | `home-carousel.css:4-10`; `src/components/home/carousel/carousel-dom.ts` |
| Nav dock home position | `[data-nav-slot]` top, corrected when off by > `0.5px` | `src/components/nav/nav-dock.tsx:40`, `:248-276` |
| Ruler right offset | available room beside the column | `scroll-ruler.tsx:339-357` |
| Blur stack height | passed as a `calc()` string, not a number | `src/components/work/reader.tsx:34` |

## Notes

- The home band heights (`420/560/416`) are independent literals, not one scale; the nav offset
  below `md` (`824`) is a literal too, while from `md` it is derived from `--card-h-xl`.
- `--wd-nav-offset` below `md` (824px) is the one term that does not equal its own sum; recorded above
  as it is. From `md` it is derived from `--card-h-xl`.
- Below 768 the reader is one 582px column (550px of measure plus two 16px gutters); from 768 it is the shared
  12-column drawer grid (1024px at 1440, 24px gutter, scaled by `--fit`) and the 582px cap no longer applies.
  Body text is still capped at `68ch`.

## Decisions worth knowing

- We chose to document current values and not bulk-snap them to a 4/8px grid. A scale-snap pass was
  tried and rejected (pf-5lp.3, pf-5lp.4): the values were tuned by eye and snapping moved them.
- We chose zoom-to-fit for compositions and `clamp()` for reading pages. A composition has one
  correct proportion; a reading page has a correct measure.
- We chose Tailwind's default breakpoints and no `--breakpoint-*` override. The explicit arbitrary
  variants (`min-[1440px]`) are listed under "Breakpoints and media conditions".
- We chose a `dvh` term in the fit calculation so mobile browser chrome does not clip the frame.
- We chose one z-index order for fixed overlays and recorded it ("Layer order (fixed overlays)") so a
  new overlay picks a slot instead of inventing a number.
- We chose a `(pointer: coarse)` +6px invisible hit area on nav items, the orb and segments (coarse pointers only for the segments), not larger
  visible controls.

## Usage

- Spacing: a Tailwind step (`gap-3`, `p-4`, `p-8`). Use an arbitrary value only when the tables
  already record that exact value.
- A composition: set its reference size, derive the rest with `calc()` from `--fit`, and test by
  dragging the window.
- A reading page: `clamp()` the width, let the height follow, keep the measure readable.
- A new fixed overlay: add it to "Layer order" in the same change.
- A new derived value: add its expression to "Derived relationships".

## Avoid / Prefer

Avoid: `style={{ width: 1136 }}`
Prefer: `width: min(1136px, 100% - 2 * var(--pad))` (the nav dock's `min(1136, 100% - 2*pad)`)
Why: a fixed width breaks the moment the window narrows.

Avoid: `className="mt-[13px]"`
Prefer: `className="mt-3"`
Why: arbitrary pixel gaps drift from the base step and hide from the next audit.

Avoid: a media query per width that re-lays out a composition.
Prefer: one reference size scaled by `--fit`.
Why: the composition stays proportional through every width of a live drag.

Avoid: `z-index: 9999;`
Prefer: the next slot in "Layer order".
Why: one ordered list keeps overlays from fighting.

Avoid: measuring in JS to position something CSS can derive.
Prefer: a `calc()` chain from the source token.
Why: only two cases are measured (see "Derived in JS"); the rest stay CSS so they never lag a resize.

## Review checklist

- [ ] Spacing is a Tailwind step or a value already recorded in these tables.
- [ ] The layout is right at 390, 700, 1000 and 1440 and while dragging between them.
- [ ] A composition scales by `--fit`; a reading page clamps.
- [ ] No fixed pixel width on anything that can narrow.
- [ ] Any new overlay has a slot in "Layer order".
- [ ] Touch targets are at least 44px on coarse pointers (the +6px pad counts).
- [ ] Any new derived value is listed under "Derived relationships".
