# Spacing and layout — as built (frame set and laptop tier 2026-12-10, pf-5lp.35, .36)

## Intent

Space and layout stay in CSS. A composition (the home page frame, the carousel) is built once at a
reference size and scaled; a reading page (the reader, the work list) flows and clamps. We document
the values the code actually runs, including the ones that do not sit on a tidy scale.

## Mental model

| Kind of page | Strategy | Mechanism |
| --- | --- | --- |
| Composition | Fixed geometry scaled to fit | `--home-fit` zoom; the drawer layer and reader dock use `--fit` with `scale` ([fit-scale.md](./fit-scale.md)): `max(--fit-min, min(1, 100vw / 1440, 100dvh / 910))`, see "Scale floor" |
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

## Inner-page gutter (`--wd-gutter`, `--wd-nav-w`; pf-3x9.121)

One token chain sizes the nav bar and the content column on /work, /play, /about and the case studies, so
the bar is always wider than the list below it and both keep a proportional gap to the window:

```
--wd-gutter  = 5vw / --fit                                   (design px; paints as 5% of the window)
--wd-nav-w   = min(--wd-nav-max 1136, 100vw / --fit - 2 * --wd-gutter)
--wd-grid-w  = min(100cqi - 96 - 2 * --wd-rail-room, --wd-nav-w - 2 * --wd-nav-outset 40 - 32)
column box   = --wd-grid-w + 96   (index: .wd-index-column);  reader: --wd-grid-w + 2 * --reader-gutter
```

The list, breadcrumb and filter row are `--wd-grid-w + 32` wide, so the nav is at least that plus 80 (40 each
side) at every width; the nav's gap to the window is `5vw` (38px at 768, 64px at 1280) until the 1136 cap
takes over (then centred). Change the gutter, cap or outset in `globals.css` only; nothing is per page.
Tests: `src/components/nav/nav-gutter.test.ts`. The home dock is separate (home frame table).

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
| Horizontal | Never overflows. Every frame's fit is also capped by its own width ratio (`min(max(--fit-min, ...), 100vw / designW)`, `homeFitExpr`), so a floor raised in dev still cannot overflow. The tablet (768) and laptop (1120) artboards hold the floor on width alone (`minWidth / designW` is 1.0 and 0.914); the 1440 desktop one relies on the cap (0.889 at 1280). The drawers (fixed layer, fluid 12-column grid) are the one case where width < floor (768-1281): they reflow into the available design width (1151 at 1024, 863 at 768) instead of scrolling sideways. From 1024 the reader's and the index's "Top" rail is kept by reserving its room (see Breakpoints, laptop tier); below 1024 it steps out. | Reflow keeps every line inside the window; sideways scroll breaks the composition and keyboard reading. |

Why not drop height entirely: 1440x900 and every laptop (1366x768) would then scroll the home page
for a 10-142px sliver. Height-with-a-floor keeps those windows one-screen and only scrolls below
~0.89 (about 810px at xl, 858px at the tablet frame, 733px at the laptop frame). 1024x768 used to scroll
90px in the tablet frame; the laptop frame (824 tall) fits it at fit 0.914 with no scroll. The tablet frame
still scrolls below 1024 (1023x768: 90px), by design: the composition scrolls as one unit.

The xl home frame is width-capped (`--home-fit`), so the floor may exceed 1280 / 1440 = 0.889 without horizontal overflow (home and its dock scale by `--home-fit`, so they stay locked together). New compositions get the floor free by using
`max(var(--fit-min), min(1, tan(atan2(100vw, Wpx)), tan(atan2(100dvh, Hpx))))`.

### The 1x cap on wide screens (pf-5lp.36)

Compositions cap at 1x and centre on wide and ultrawide screens: at 1600, 1920, 2560 and 3840 the home
frame, the drawers and the other fixed compositions stay at their design size (fit never exceeds 1; the
`1` in the fit formula, asserted in `src/lib/home-frames.test.ts`) and the horizon fills the rest. This is
intentional, not a gap. A composition is fixed (one correct proportion), so scaling it past 1 only
enlarges and blurs it; the drawer grid is capped at 1024px (`--wd-grid-w`, via the nav's 1136px cap) for the same reason. Material 3's
large (1600+) and extra-large tiers exist for content-dense apps that gain columns from the width; this
site is a composed portfolio, so its extra width is margin. Revisit only if a design needs a new
composition above 1440 (add a frame row, see "Home frame set").

Dev only: `?fitMin=0.7` (any route) overrides the token on `<html>` before first paint and keeps it
in sessionStorage for the tab; `?fitMin=reset` clears it. Range 0.3-1.5. It exists only when
`NODE_ENV === "development"` (`src/components/dev/fit-min-script.ts`, mounted in `layout.tsx`
beside the motion-debug time warp), so it never ships. `?fitMin=0.3` approximates the old
behaviour for before/after comparison.

## Breakpoints

Three site breakpoints, defined once: **md 768** (mobile gate ends, desktop composition and `--fit`
start, the tablet home frame), **lg 1024** (the laptop tier, pf-5lp.35) and **xl 1280** (the desktop
1440 home frame).

| Where | How it reads the value |
| --- | --- |
| Tailwind (`md:`, `lg:`, `xl:`) | `--breakpoint-md` / `-lg` / `-xl` in `@theme` (`src/app/globals.css`) |
| TypeScript | `BP` and `mq` in `src/lib/breakpoints.ts`: `matchMedia(mq.lg)`, `BP.lg` |
| Home frames | `minWidth` of each row in `FRAMES` (`src/lib/home-frames.ts`) is a `BP` value; the media blocks are generated |
| Plain CSS `@media` | The px literal (`768px`, `1024px`, `1280px`). CSS cannot read a token in `@media`; keep it in step with the sources above |

Rules: below md is `(max-width: 767.98px)`, never `767px`, so a fractional viewport (zoom) lands on
one side in CSS and in JS. Write widths in px, not rem. Read the live query (`matchMedia(...).matches`),
never a one-time `innerWidth` capture, so a window drag across the step flips behaviour.
`src/lib/breakpoints.test.ts` fails if `BP` and the `@theme` tokens drift or a stylesheet uses an
off-list width.

To add a breakpoint: add `--breakpoint-<name>` in `@theme`, add it to `BP` (and `mq` if JS needs it),
extend the test, and add a row here. Do not add an off-scale literal unless it is page-specific and
named: `--breakpoint-ds-rail: 56rem` (896) is the design-system-only step where the `/design-system`
TOC becomes a right rail. Known off-scale rules below 768 (640, 560, 480, 360) are mobile and out of
scope.

### The laptop tier (1024-1279, pf-5lp.35)

1024 now carries a real layout (Material 3's "expanded" tier: more side by side, less stacked) instead of
the tablet composition stretched up. Everything that moves at 1024 reads `BP.lg` / the `lg` token:

| What | Below 1024 | 1024 and up |
| --- | --- | --- |
| Home frame | tablet 768x964 (portrait, 560px band) | laptop 1120x824 (the desktop composition, 256px cards, 384px band) |
| Masonry media row | 2 columns | 3 columns (`MASONRY_QUERIES`, `mq.lg`) |
| Reader and index "Top" rail | hidden (index and reader hide it under a 1280 container) | drawn at every width: `--wd-rail-room` (76px a side) shrinks the grid and the index column instead of hiding the rail |
| Daily-painting stage | follows `--card-h` (220) | follows `--card-h` (256) |
| Horizon blur step | 0.5333 | 0.7111 (`BP.lg` in `horizon-shader.tsx`, `lg:` in `horizon-background.tsx`) |

The rail's room costs grid width where the old step hid it: `--wd-grid-w = min(100cqi - 96px -
2 * --wd-rail-room, --wd-nav-w - 2 * --wd-nav-outset - 32px)` (the second term is 1024 at 1136 nav; see "Inner-page gutter"), so the reader grid is 870 (design px) at 1024, 956 at 1100, full 1024 from about a
1272px container (viewport about 1139). Decision for review: the rail at 1024-1138, at the cost of up to
152px of grid. Compare with the dev toggle below.

Dev compare: `?tier1024=off` (any route, kept in sessionStorage for the tab; `?tier1024=on` clears it)
sets `data-tier1024="off"` on `<html>` before first paint (`src/components/dev/tier-script.ts`, mounted
beside `?fitMin` only when `NODE_ENV === "development"`). With it the laptop frame's rules and the
drawer's rail room switch off, so 1024-1279 renders as before (tablet frame stretched, no rail at 1024-1138).
The gates are `:not(:where(...))` or `html:not([data-tier1024="off"])` selectors that match everything
when the attribute is absent; in production the attribute is never set and `homeFramesCss` emits no gate on
the home frames. The daily-painting stage keeps the card-height fix under the toggle.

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
| Frame padding | `16px` below `md`; from `md` the frame's own `padX` / `padY` (tablet `48 32`, laptop `48 32`, desktop `60 32`), written by the frame set | `home-layout.tsx` (`px-4 py-4`), `src/lib/home-frames.ts` |
| Frame box | `box` frames (tablet, laptop): `width` / `max-width: designW`, `height: designH`, `margin-block: auto`, `flex: 0 0 auto`; `fluid` frame (desktop): `width: 100%`, `max-width: 1200px`, `height: auto`, `flex: 1 1 0%` | generated, `frameBlock` in `src/lib/home-frames.ts` |
| Frame scale | `zoom: var(--home-fit)` on `[data-home-frame]` from `md` | `src/app/globals.css` (`[data-home-frame]` in the `md` block) |
| Content column | `max-width: 1136px` (never wider than the frame's content box: 704 tablet, 1056 laptop, 1136 desktop), `gap: 12px` | `home-layout.tsx` |
| Vertical frame lines | `1px`, on the frame's left/right edges, from `md`; `top: var(--frame-line-v-top)`, `height: var(--frame-line-v-height)` | `home-layout.tsx:137-154` |
| Horizontal frame lines | `1px`, `inset-x-0`, from `md`; top at `var(--frame-line-top)`, bottom at `calc(var(--frame-line-top) + var(--frame-line-height) - 1px)` | `home-layout.tsx:155-168` |
| Nav slot | `h-16` (64px) | `home-layout.tsx:234` |

`--frame-gap` no longer exists. The frame lines are placed by four custom properties on
`[data-home-frame]`; the two `--frame-line-v-*` are static (`globals.css`), the two `--frame-line-top` /
`--frame-line-height` come from the frame set:

| Property | desktop (`fluid`) | tablet, laptop (`box`) | Source |
| --- | --- | --- | --- |
| `--frame-line-top` | `calc((100% - 910px) / 2)` | `0px` | `homeFramesCss` |
| `--frame-line-height` | `909px` (designH - 1) | `designH` (964, 824) | `homeFramesCss` |
| `--frame-line-v-top` | `calc((100% - var(--frame-line-v-height)) / 2)` | same | `globals.css` |
| `--frame-line-v-height` | `max(100%, calc(100dvh / var(--home-fit)))` | same | `globals.css` |

The desktop box is the 910px ink frame (780px content + 64px bottom gap + 65px top gap including the 1px
top line, plus 1px of centring slack; comment at `globals.css:297-308`). The tablet box is the
768 × 964 artboard. The verticals run the full viewport height in both, or the whole frame when the floor makes it taller.

### Home frame set (`FRAMES`, `src/lib/home-frames.ts`)

The home page has three composed frames, all written once as rows of data. The root layout inlines the
CSS `homeFramesCss()` generates from them (one `<style id="home-frames">` in `<head>`, server-rendered, no
flash). Nothing per-frame is hand-written elsewhere.

| Frame | From | Artboard (design px) | Column | Cards (w x h) | Card band (h; slots) | Dock slot top | Source row |
| --- | --- | --- | --- | --- | --- | --- | --- |
| tablet | `BP.md` 768 | 768 x 964, pad 48 / 32 | 704 | 220 x 220 | 560; 444 / 120 / 52 / 52 | 852 | `FRAMES[0]` |
| laptop | `BP.lg` 1024 | 1120 x 824, pad 48 / 32 | 1056 | 256 x 256 | 384; 698 / 167 / 77 / 78 | 712 | `FRAMES[1]` |
| desktop | `BP.xl` 1280 | 1440 x 910 (fluid, 1200 box, pad 60 / 32) | 1136 | 275 x 276 | 416; 753 / 180 / 83 / 84 | 776 | `FRAMES[2]` |

What a row drives (one `@media (min-width: minWidth)` block each, ascending; a wider frame overrides the
narrower, so there are no max-width ranges):

| Output | Formula (from the row) |
| --- | --- |
| `--home-fit` | `min(max(--fit-min, min(1, 100vw / designW, 100dvh / designH)), 100vw / designW)`, `homeFitExpr` |
| `--card-w`, `--card-h` | `card` (now-playing, tracker, daily-painting stage) |
| `--home-band-h`, `--home-c0..c3`, `--home-cols` | `band` (read by `.car-row` and the non-carousel band) |
| `[data-home-frame]` box, padding, `--frame-line-top/height` | `kind`, `designW`, `padX`, `padY` |
| `.wd-nav-dock[data-nav-state="home"]` | `zoom: --home-fit`; `top: max(padY + above, 50dvh / fit + above - contentH / 2)`; `left: max(padX, 50% - columnW / 2)`; `width: min(columnW, 100% - 2 padX)`. `above` = card h + 12 + band h + 12; `contentH` = above + 64 |
| `--edge-blur-height / -max / -margin / -fit` | `contentH` and `--home-fit` (the band never covers a card) |

Why laptop is 1120: the widest artboard that holds the floor at its own minWidth, 1024 / 1120 = 0.914 >=
0.89, so it needs no width cap. Its numbers are the desktop's scaled by 1056 / 1136 = 0.93 and rounded
(256 card, 384 band, slots 753 / 180 / 83 / 84 scaled to the 1020 left after three gutters). The featured
slot's aspect (698 / 384 = 1.82) matches the desktop's (1.81), so card art and the faux-ui scenes keep their
proportion. At 1024x768 the fit is 0.914 and the frame fits with no scroll.

To add a frame: add one row to `FRAMES` (`minWidth` a `BP` value; the test requires ascending order, the slot
widths to fill the column exactly, no overflow at any width and the floor on width for non-capped frames).
No CSS, nav-dock, carousel or test edit; add the row to the table above.

The other fixed compositions (drawer, play lab, message screens) keep `--fit` (1440 x 910): they are still
the desktop composition at every desktop width. The dock takes `--home-fit` on the home route and `--fit`
in the reader.

Measured (Chromium, DOM, `/`, painted px; fit, 16px text painted, and the gap from the card band's bottom to
the dock in design px, identical at scroll top / mid / end; dock vs `[data-nav-slot]` within 0.03px
unless noted):

| Viewport | Frame | fit | 16px text | band-to-dock gap | Scroll |
| --- | --- | --- | --- | --- | --- |
| 1023x768 | tablet | 0.89 | 14.2 | 11.99 | 90px |
| 1024x768 | laptop | 0.914 | 14.6 | 11.98 | none |
| 1024x600 | laptop | 0.89 | 14.2 | 11.99 | 133px |
| 1100x768 | laptop | 0.93 | 14.9 | 12.00 | none |
| 1152x900, 1279x900 | laptop | 1.00 | 16.0 | 12.00 | none |
| 1280x900 | desktop | 0.89 | 14.2 | 11.99 | none |
| 1440x900 | desktop | 0.99 | 15.8 | 11.99 | none |
| 1920x900 | desktop | 0.99 | 15.8 | 11.99 | none |

No horizontal overflow at 1023, 1024, 1100, 1152, 1200, 1279, 1280, 1440, 1920 x heights 600, 768, 900.
Known gap: at some heights (1024x800: 50dvh / fit lands on .5) Chromium rounds the dock's `top` to a whole
design px, so the dock sits up to 0.5 design px (0.45 painted) off its slot. Invisible, not fixable in CSS.

## Nav dock

| Item | Value | Source |
| --- | --- | --- |
| Frame pad (below `md`) | `--wd-frame-pad-top` / `-bottom`: `16px + var(--safe-top / --safe-bottom)` (the home frame's own padding, globals.css) | `nav-dock.css` |
| Top | Below `md` (pf-h2p.32.2, replaces the 824px literal of pf-h2p.7): `pad-top + max(0, (100dvh - pad-top - pad-bottom - (--home-stack-h + 12px + nav)) / 2) + --home-stack-h + 12px`, the slot's own position, so the nav paints in place without JS. Landscape phone (`(orientation: landscape) and (max-height: 500px)`): home dock `position: fixed; bottom: (12px + --safe-bottom) / --home-fit`. From `md` in the home state, per frame: `max(padY + above, 50dvh / var(--home-fit) + above - contentH / 2)` (the dock is absolute, never pinned): 852 / 370 (tablet), 712 / 300 (laptop), 776 / 326 (desktop) | `nav-dock.css`; `homeFramesCss` |
| Left | Below `md`: `max(var(--page-gutter), calc(50% - 568px))`. Home from `md`: `max(padX, 50% - columnW / 2)`. Reader from `md`: `50% - var(--wd-nav-w) / 2` (centred) | `nav-dock.css`; `homeFramesCss` |
| Width | Below `md`: `min(1136px, 100% - var(--page-gutter) * 2)`. Home from `md`: `min(columnW, 100% - 2 * padX)`. Reader from `md`: `var(--wd-nav-w)`, the inner pages' shared token (see "Inner-page gutter"). The reader nav is deliberately NOT the home dock's slot: it must stay wider than the list below it (pf-3x9.121, reverting pf-3x9.118) | `nav-dock.css`; `globals.css` |
| Zoom | `zoom: var(--fit)` from `md` (reader); the home state `zoom: var(--home-fit)` (generated) | `nav-dock.css`; `homeFramesCss` |
| Home slot per frame | generated, one rule per frame (see Home frame set) | `homeFramesCss` |
| z-index | `60` | `nav-dock.css:30` |
| Reader position | `position: fixed; top: calc(var(--wd-panel-inset) + var(--wd-nav-inset))` | `nav-dock.css:86-89` |
| Nav box | `h-16`, `px-4`, `rounded-lg` | `src/components/home/home-nav.tsx:38` |

The home slot is derived from the same row that sizes the frame: padding + card height + 12px + band
height + 12px (`above`), and its centred offset is `above - contentH / 2` (the column is centred in the
frame, so the slot sits that far below the viewport centre at fit 1). `homeFramesCss` writes it per frame,
so the dock cannot drift from the cards: measured dock-to-slot 0.03px and band-to-dock 12.00 design px at
every size (Home frame set). Below `md` the top is the phone stack's own sum (pf-h2p.32.2), measured
equal to `[data-nav-slot]` with JS off at 320x640, 375x667, 390x844 and 430x932, and with a simulated
47/34px safe area. The dock still corrects any
drift against `[data-nav-slot]` at runtime when it is over `0.5px` (`src/components/nav/nav-dock.tsx`,
`SNAP_PX`).

## Viewport edge blur

Fixed progressive blur at the top and bottom of the viewport on the homepage only
(`src/components/edge-blur/viewport-edge-blur.tsx`, mounted by `<ViewportEdgeBlur />` in
`src/app/(site)/layout.tsx:51`, not in the root layout; `/work*` composes the home screen from its own layout and
gets no bands): content scrolling under an edge blurs more the closer it gets to it. PR #81 scoped it
to the homepage and raised the band from `64px` to `172px`.

| Item | Value | Source |
| --- | --- | --- |
| Band height | `172px` on `:root` (`--edge-blur-height`; the CSS falls back to `172px`); from `md` per frame `min(172px, (100dvh - contentH * var(--home-fit)) / 2)`, never negative (contentH 868 tablet, 728 laptop, 780 desktop) | `src/app/globals.css` (default); `homeFramesCss`; `viewport-edge-blur.css` |
| Bottom band | `172px + env(safe-area-inset-bottom)` | `viewport-edge-blur.css:68-73` |
| Peak band blur | `8px` (`--edge-blur-max`; from `md` `8px * var(--home-fit)`); ramp `0.5/1/2/4/6/8px` | `globals.css` (default); `homeFramesCss`; `viewport-edge-blur.css` |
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
| Tracker card | `160×160`, `padding-block: 22px` | `220×220`, `26px` top | `256×256` | `275w × 276h` | `src/components/home/tracker-widget.tsx` (`h-(--card-h) w-(--card-w)`) |
| Now-playing card | same size as the tracker card | same | same | same | `src/components/home/now-playing-card.tsx:95` (`h-(--card-h) w-(--card-w)`) |
| Tracker grid | `98px` wide (7×7) | `165px` (two 7×16 bands) | same | `223px` | `tracker-widget.tsx:54`, `:65`, `:85` |
| Tracker cell gap | `3px` | `3px` | `3px` | `3px` | `tracker-widget.tsx:54`, `:65` |
| Gap between tracker bands | — | `9px` | `9px` | `9px` | `tracker-widget.tsx:85` |
| Tracker pager dot | `6px` (`size-1.5`), `6px` gap | same | same | same | `tracker-widget.tsx:90-93` |
| Featured card band | `420px` | `560px` | `384px` | `416px` | `home-cards.tsx` (420, below `md`); `--home-band-h` per frame (`home-frames.ts`) |
| Empty-work band | `420px` | `560px` | `384px` | `416px` | `home-layout.tsx` (`md:h-(--home-band-h)`) |
| Featured card padding | `20px` (`p-5`) | `32px` (`md:p-8`) | same | same | `src/components/home/home-cards.tsx:62` |
| Play card (home) | `849×276` at 1440 | `472×220` | `788×256` | `849×276` | the home `PlayCard` is `flex-1` (`home-cards.tsx`); its stage is `--card-h` tall (`daily-painting-embed.css`) |
| Nav orb | `36px` | same | same | same | `src/components/home/gaze-orb.tsx:28` (`BASE = 36`); `src/components/player/nav-orb.tsx:29` (`size-9`) |
| Orb eyes | `3.4×8px` at `top: 10.5px`, `left: 13.5px` / `20.6px`; hover/focus bends the same bar into a `6.7×4.5` dome | same | same | same | `gaze-orb.tsx:29-32`, `:258-264`, `:285-290`, `nav-items.css` |
| Nav item | `h-8` (32px), `px-2` | same | same | same | `src/components/home/nav-item-class.ts:7` |
| Nav divider | `mx-3` + 12px flex gap (24px each side), `h-5` (20px), `w-px` | visible | visible | visible | `src/components/home/home-nav.tsx:49-53` |

The two cards share `--card-w` / `--card-h`: `160px` / `160px` below 768, then the home frame's card
(`220` tablet, `256` laptop, `275` x `276` desktop), written by the frame set (`src/lib/home-frames.ts`). The
`--card-*-xl` pair no longer exists; the dock's slot is derived from the frame row, not from a card token.

## Carousel

| Item | 375–767 | tablet (768-1023) | laptop (1024-1279) | desktop (1280+) | Source |
| --- | --- | --- | --- | --- | --- |
| Layout | stacked card + slivers | carousel | carousel | carousel | `home-layout.tsx` |
| Row height | — | `560px` | `384px` | `416px` | `--home-band-h` (`home-frames.ts`), read by `.car-row` in `home-carousel.css` |
| Slot 0 | — | `444fr` | `698fr` | `753fr` | `--home-c0` |
| Slot 1 | — | `120fr` | `167fr` | `180fr` | `--home-c1` |
| Slot 2 | — | `52fr` | `77fr` | `83fr` | `--home-c2` |
| Slot 3 | — | `52fr` | `78fr` | `84fr` | `--home-c3` |
| Gap | — | `12px` | `12px` | `12px` | `home-carousel.css`; `GAP = 12` in `carousel-math.ts` and `FRAME_GAP` in `home-frames.ts` |
| Card shadow pad | `8px` | `8px` | `8px` | `8px` | `home-carousel.css` (`--car-shadow-pad`) |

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

### Phone stack frame (<768px, vertical carousel)

Source: `MOBILE_STACK` in `src/lib/home-frames.ts`, written to `--home-stack-h`, `--home-s0..2` by `mobileStackCss()`. Spec: `specs/home-carousel.md`.

Edge blur, bottom (pf-ay5.29) and top (pf-ay5.32, mirrored by `--car-eb-dir`; top tail `--car-bt-top` 16px, the page's top padding, with full strength at the step clip's 6px overhang `--car-step-overhang-top` and the feather in the 10px above; on a short screen it runs off the viewport top, which is the page's own overflow clip): a 64px blur band (`.car-stack-blur`): the row's last 40px plus a 24px tail below its bottom (`--car-bt`), 16px wider than the card each side (`--car-bs`). A backdrop-filter paints only inside its box and a blur spills a radius past a card edge, so each band is masked on all three open sides (ramp, tail, side feather); a box the card's size clipped the spill into a hard rectangle. The row's bottom is already 12px above the nav dock (z 60) and clear of the safe area, so the band never reaches the dock or the home-indicator strip: it is z 4 inside the section, the viewport bands stay hidden under 768. Peak blur 8px (`--car-bb`), the desktop band ramp, on while a step runs only.

- Slots 3, bottom (main) first, weights `753 : 180 : 83`, gap `12px` (same `GAP` as the row).
- Stack length `clamp(360px, 100dvh - 108px, 900px)` (`minH`, `maxH`, `reserve` 108).
- Top band and viewport edge-blur bands are hidden under `md` on the home page.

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
| Column max width | `582px` (550 measure + 2 × `--reader-gutter` 16px), one centred column | `min(1024px, 100cqi - 96px - 2 * --wd-rail-room)` grid + 2 × `--reader-gutter`; 12 columns, 24px gutter, 63.33px each at 1440, scaled by `--fit` | `reader.css` `.wd-reader-column`; `globals.css` `--wd-grid-w`, `--wd-rail-room`, `--wd-grid-cols`, `--wd-col-gap` |
| Back row | the column's own box (same max-width, same centre line), no inline padding, so the breadcrumb's first letter (8px overhang + 8px item padding) sits on column 1, the title's left edge | same | `reader.css` `.wd-reader-back-row` |
| Column padding | inline `--reader-gutter` (16px), top `--wd-intro-gap` (40px; 52px to first content with the breadcrumb's 12px margin), bottom `64px`; the back row owns the nav clearance | same | `reader.css` `.wd-reader-column` |
| Rail | hidden | drawn from a 1024 viewport at every width (`--wd-rail-room` reserves its 76px a side, `drawer-grid.css`); below 1024 shown while the reader container is >=1280 (`@container (max-width: 1279.98px)` hides it), in the right margin: `left: calc(100% - gutter + --reader-note-gap)`, `width: max-content`, `min-width: 44px` | `reader.css` `.wd-rail` |
| Margin note / caption | in the flow | note: c10-12 (`grid-column: 10 / span 3`), top `2px`; caption: the same cells, width `--wd-aside-col` (238px at 1440) at `left: calc(100% + var(--wd-col-gap))`, top `4px` | `reader.css` `.wd-note`, `.wd-caption-margin` |
| Body / figures | blocks stack in one column | body and plain figures: c3-9; wide figure, media row and contact sheet: 1-12; 2-up row 6+6, 3-up row 4+4+4 (`--wd-col-gap` between) | `reader.css` `.wd-prose > *`, `.wd-fig-*`, `.wd-contact` |
| Masonry media row (`<Row masonry>`) | one column | 3 columns from 1024, 2 from 768: each figure, in source order, into the currently shortest column at its manifest aspect (no crop); `--wd-col-gap` between columns and between the figures in one column | `masonry.ts`, `masonry-columns.tsx`; `reader.css` `.wd-fig-row[data-masonry]`, `.wd-masonry-col` |
| Reader gaps | the five `--gap-*` phone gaps, see "Phone reading rhythm" below | `--reader-gap-2xs/-heading/-meta/-xs/-pre/-fig/-sm/-contact/-lg/-xl` (8, 12, 14, 16, 20, 24, 28, 32, 48, 56); `--reader-gutter`, `--reader-note-gap` at every width | `reader.css` `.wd-reader-column`; `globals.css` `:root` |
| Header band | the shared phone header: title, then Type / Year / Client in one row (responsive.md) | title and hairline across 1-12; Year c1, Client c2-5, Type c11-12 right (tracked uppercase label over its value) | `reader.css` `.wd-band`, `.wd-cells`; `page-header.css`; `IntroBand` in `parts.tsx` |
| Header to first block | `32px` (`--gap-section`) on every page, from the shared header: its margin collapses with the first block's own | case study `56px`, equal to figure to Previous / Next (`--reader-gap-xl`): band margin `xl - fig` (32px) + the figure's 24px | `page-header.css` `.wd-page-header`; `reader.css` `.wd-band` |
| Previous / Next | Previous, the next study's still, Next: two equal sides (`7.625rem` at least) around a centred still (72 to 112px), `12px` gaps; under `23.25rem` the still has its own row, `16px` above the titles (`project-nav.css`) | subgrid across 1-12: Previous c1-4, Next c9-12, Next's right edge on the column 12 line; tracks are the main grid's `minmax(0, 1fr)` | `reader.css` `.wd-projnav` |
| Contact grid | 4 columns, `--reader-gap-2xs` gap, `4/3` cells | 4 columns, `--wd-col-gap` gap, `4/3` cells | `reader.css` `.wd-contact-grid` |
| Step media | `16 / 9` | same | `reader.css:1173-1176` |
| Step bar inset | `12px`, `12px` gap | same | `reader.css:1178-1188` |
| Step tab | `30×30`, radius `6px`, `4px` gap | same | `reader.css:1190-1209` |
| Replay chip | `5px 9px` padding, radius `6px`, 44px target | same | `reader.css:1221-1245` |
| Thumb targets (`.wd-reader-actions`) | `44×44`, `999px` radius, `16px` minimum inset | hidden (`display: none`; the rail is the way to the top) | `reader.css:253-257` |
| Blur stack | height `calc(var(--wd-nav-inset) + var(--wd-nav-height))`, six bands 1/2/4/8/16/32px | same | `src/components/work/blur-stack.tsx:8-11`; `src/components/work/reader.tsx:34`; `src/components/work/blur-stack.css:60-95` |
| Blur band stops | `83.33/100`, `66.67/83.33`, `50/66.67`, `33.33/50`, `16.67/33.33`, `0/16.67` | same | `blur-stack.css:60-95` |

### Phone reading rhythm (pf-h2p.39)

Below 768 the reader (case studies, Play studies, About) has five gaps, named for what they separate.
They are `calc(var(--spacing) * n)` in `globals.css`, so they grow with the reader's text size.

| Token | Value | Between | Reader steps it stands in for |
| --- | --- | --- | --- |
| `--gap-label` | 8px | a caption, label or heading and the thing it names | `2xs`, `heading` |
| `--gap-text` | 16px | paragraph and paragraph; a rule and its heading | `meta`, `xs` |
| `--gap-figure` | 24px | figure and figure (alone, or in a stacked row); a quote, table or code block and the copy | `pre`, `fig`, `sm` |
| `--gap-section` | 32px | the header and the first block; the Play card and its hairline; a section's rule | `contact` |
| `--gap-page` | 56px | the last block and the end matter (Previous / Next, notes) | `lg`, `xl` |

Procedure for a new block on a phone: ask what the gap separates, use that token, and put it on
`margin-top`. Never add a number.

- **A stacked row is not a row.** `.wd-fig-row` (two-up, three-up, masonry) takes the figure gap once it
  is one column, so the source grouping never shows as an uneven rhythm. Its side-by-side gutter from
  768 is `--wd-col-gap`.
- **The header gap is one rule.** `.wd-page-header` (page-header.css, every page) has the section gap
  below it and `.wd-prose` is a plain block, so the margins collapse and the larger wins whatever comes first: a figure, a row, a card, a
  paragraph, or nothing (the end gap then stands alone, 56px). Do not make `.wd-prose` a `flow-root`
  or a flex column on a phone; the two would add up again.
- From 768 the reader keeps its ten steps. `reader-spacing.test.ts` checks the mapping covers them all.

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
| Gap under the title | 24px to the copy from 768; 32px to the portrait below | `--reader-gap-fig`; `--gap-section` | `about-reader.css`; `page-header.css` |
| Paragraph spacing, bio and long story | 16px | `.wd-p` margin-top (`--reader-gap-xs`) | `reader.css` |
| Figure spacing in the long story | 24px | `.wd-fig` margin-top (`--reader-gap-fig`) | `reader.css` |
| Gap above the toggle | 28px, 24px below 768 | `--reader-gap-sm` | `read-more.css` |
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
| `min-width: 768px` | `md`: tablet home frame, home carousel, `--fit` zoom, 16px panel inset, rail absent |
| `min-width: 1024px` | `lg`: laptop home frame, 3-column masonry (`masonry.ts`, `mq.lg`), the rail's room (`drawer-grid.css`, `reader.css`, `work-index.css`), the daily-painting stage follows `--card-h` from 768 |
| `min-width: 1280px` | `xl`: the 1440 desktop home frame (`--home-fit` capped by its width ratio), 416px carousel, 753/180/83/84 slots, `275×276` cards |
| `min-width: 768px` | frame lines (`src/components/home/home-layout.tsx:137-168`) and, with `(hover: hover) and (pointer: fine)`, the spotlight (`src/components/home/frame-line-spotlight.css:25`) |
| `@container (max-width: 1279.98px)` | the reader's "Top" rail steps out below a 1024 viewport (from 1024 its room is reserved instead; `src/components/work/reader.css`) |
| `(hover: hover) and (pointer: fine)` | hover states: ring, glide, peek, spotlight, ruler |
| `(orientation: landscape) and (max-height: 500px)` | landscape phone: the home nav dock is pinned (`nav-dock.css`, responsive.md) |
| below 768 | `--page-gutter` (16px or the notch inset) for every phone page; home frame pads by 16px + safe areas (responsive.md) |
| `(pointer: coarse)` | `.touch-hit` 44px target (`globals.css`); +6px invisible hit area on the theme segments (`src/components/theme/theme-toggle.css:386-394`). Nav items and the orb get theirs on every pointer (`src/components/home/nav-items.css:204-232`) |
| `height` (`dvh`) | nav top (`50dvh`), `--fit` / `--home-fit` (`100dvh` term), `--edge-blur-height`, panel max height |
| `prefers-reduced-motion` / `prefers-reduced-transparency` | motion drops / blur-stack fallback |

`--breakpoint-md` / `-lg` / `-xl` are written out in `@theme` (same as Tailwind's defaults) and tested
against `BP`; home frames are generated, not written as `@media` here.

## Mobile gate

Below `768px` the root layout paints one full-screen dialog instead of the pages while the mobile
layouts are being built; `/dev/*` and the phone-ready routes (`PHONE_READY`, currently `/` only, exact match) are the exclusions. It reuses the boundary screens' column
(`MessageColumn`); the gate's block is centered as a whole with an auto margin (not
`justify-content`, which clips tall content), with its text left-aligned. A wide load never mounts
its horizon.

| Item | Value | Source |
| --- | --- | --- |
| Breakpoint | `max-width: 767.98px`; visibility follows the viewport only | `src/components/system/mobile-gate.css` |
| Exclusion | OFF for everyone on every route (`GATE_DEFAULT_ON = false`, pf-3x9.141): the component renders nothing and the pre-paint script marks `<html data-gate-off>`; `?gate=on` forces it back for the tab in any environment (never on `/dev`), `?gate=off` clears. Flip `GATE_DEFAULT_ON` to true to restore the older rule: the component returns `null` when `usePathname()` starts with `/dev` or is in `PHONE_READY` (exact), off on `next dev`/Vercel non-production, and in production only the owner's `?gate=off` tab flag (`GATE_REVIEW_KEY`). One rule, `resolveGate`, run by the component and serialized into the pre-paint script | `src/components/system/mobile-gate-routes.ts`; `mobile-gate.tsx` |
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
| Home dock slot per frame | `padY + card h + 12 + band h + 12` (tablet 852, laptop 712, desktop 776) | `homeFramesCss`, `frameGeometry` in `src/lib/home-frames.ts` |
| Nav dock width | below 768 `min(1136, 100% − 2·pad)`; from 768 `--wd-nav-w` | `nav-dock.css`; `globals.css` |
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

- The home band heights (`420` below `md`; `560/384/416` per frame) are frame data, not one scale; the nav offset
  below `md` (`824`) is a literal, while from `md` the dock slot is derived per frame.
  as it is. From `md` the home slot is derived from the frame row.
- Below 768 the reader is one 582px column (550px of measure plus two 16px gutters); from 768 it is the shared
  12-column drawer grid (1024px at 1440, 24px gutter, scaled by `--fit`) and the 582px cap no longer applies.
  Body text is still capped at `68ch`.

## Decisions worth knowing

- We chose to document current values and not bulk-snap them to a 4/8px grid. A scale-snap pass was
  tried and rejected (pf-5lp.3, pf-5lp.4): the values were tuned by eye and snapping moved them.
- We chose zoom-to-fit for compositions and `clamp()` for reading pages. A composition has one
  correct proportion; a reading page has a correct measure.
- We chose Tailwind's default breakpoint values, written out as three `--breakpoint-*` tokens that the tests tie to `BP`. The explicit
  arbitrary variants (`min-[1440px]`) are listed under "Breakpoints and media conditions".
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
