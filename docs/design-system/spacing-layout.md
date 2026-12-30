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
goes in the source value, not the result. Source columns name the file; find a token with `rg -n "<token>" src`.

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

One procedure sizes every composition (home frame, drawers, message screens):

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
for a 10-142px sliver. Height-with-a-floor keeps those windows one-screen. The laptop and desktop frames
reach the floor at about 733px and 810px of height; under that they give up block padding, then card band
height, and scroll only below about 566px and 584px ("Short desktop windows"). The tablet frame has no such
give: it scrolls below about 858px (1023x768: 90px), by design, as one unit.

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

Three site breakpoints, defined once: **md 768** (phone layout ends, desktop composition and `--fit`
start, the tablet home frame), **lg 1024** (the laptop tier, pf-5lp.35) and **xl 1280** (the desktop
1440 home frame).

| Where | How it reads the value |
| --- | --- |
| Tailwind (`md:`, `lg:`, `xl:`) | `--breakpoint-md`, `--breakpoint-lg` and `--breakpoint-xl` in `@theme` (`src/app/globals.css`) |
| TypeScript | `BP` and `mq` in `src/lib/breakpoints.ts`: `matchMedia(mq.lg)`, `BP.lg` |
| Home frames | `minWidth` of each row in `FRAMES` (`src/lib/home-frames.ts`) is a `BP` value; the media blocks are generated |
| Phone home's scroll height | `mq.shortStack` (`(max-height: 467.98px)`): `MOBILE_STACK` `minH + reserve`, repeated once in `home-carousel.css`; the test holds the three together |
| Plain CSS `@media` | The px literal (`768px`, `1024px`, `1280px`). CSS cannot read a token in `@media`; keep it in step with the sources above |

Rules: below md is `(max-width: 767.98px)`, never `767px`, so a fractional viewport (zoom) lands on
one side in CSS and in JS. Write widths in px, not rem. Read the live query (`matchMedia(...).matches`),
never a one-time `innerWidth` capture, so a window drag across the step flips behaviour.
`src/lib/breakpoints.test.ts` fails if `BP` and the `@theme` tokens drift or a stylesheet uses an
off-list width.

To add a breakpoint: add `--breakpoint-<name>` in `@theme`, add it to `BP` (and `mq` if JS needs it),
extend the test, and add a row here. Do not add an off-scale literal unless it is page-specific and
named: `--breakpoint-ds-rail: 56rem` (896) is the design-system-only step where the `/design-system`
TOC becomes a right rail. Known off-scale rules below 768 (560, 480, 360) are mobile and out of
scope.

### The laptop tier (1024-1279, pf-5lp.35)

1024 now carries a real layout (Material 3's "expanded" tier: more side by side, less stacked) instead of
the tablet composition stretched up. Everything that moves at 1024 reads `BP.lg` / the `lg` token:

| What | Below 1024 | 1024 and up |
| --- | --- | --- |
| Home frame | tablet 768x964 (portrait, 560px band) | laptop 1120x824 (the desktop composition, 256px cards, 384px band) |
| Masonry media row | 2 columns | 3 columns (`MASONRY_QUERIES`, `mq.lg`) |
| Reader and index "Top" rail | tablet: drawn in the margin the grid already leaves, with a shorter gap (about 23px at 768, 37px at 1023); a phone has none | the full 64px gap: `--wd-rail-room` (76px a side) shrinks the grid and the index column for it |
| Daily-painting stage | follows `--card-h` (220) | follows `--card-h` (256) |

The horizon's blur does not step at 1024: it is continuous in width (`glow-blur.ts`; [motion.md](./motion.md)
"Horizon glow blur").

The rail shows on every width but the phone layout's (`--wd-rail-display`, `globals.css`; pf-3x9.169). From 1024 its
room costs grid width: `--wd-grid-w = min(100cqi - 96px -
2 * --wd-rail-room, --wd-nav-w - 2 * --wd-nav-outset - 32px)` (the second term is 1024 at 1136 nav; see "Inner-page gutter"), so the reader grid is 871 (design px) at 1024, 956 at 1100 and 1000 at 1139, and reaches the full 1024 at a
1272px container, a viewport of about 1161. Decision for review: the rail at 1024-1160, at the cost of up to
152px of grid. Compare with the dev toggle below.

Dev compare: `?tier1024=off` (any route, kept in sessionStorage for the tab; `?tier1024=on` clears it)
sets `data-tier1024="off"` on `<html>` before first paint (`src/components/dev/tier-script.ts`, mounted
beside `?fitMin` only when `NODE_ENV === "development"`). With it the laptop frame's rules and the
drawer's rail room switch off, so 1024-1279 renders as before (tablet frame stretched; the rail takes the tablet's
narrower gap).
The gates are `:not(:where(...))` or `html:not([data-tier1024="off"])` selectors that match everything
when the attribute is absent; in production the attribute is never set and `homeFramesCss` emits no gate on
the home frames. The daily-painting stage keeps the card-height fix under the toggle.

## Base unit

`--spacing: 0.25rem` (`src/app/globals.css`) is Tailwind's 4px step. The utilities actually used:

| Utility | px | Where |
| --- | --- | --- |
| `p-0.5` | 2 | theme toggle track (`src/components/theme/theme-toggle.tsx` `SegmentTrack`) |
| `gap-0.5` | 2 | theme menu rows (`src/components/theme/theme-toggle.tsx` `ThemeToggle`) |
| `p-1` | 4 | theme menu padding (`ThemeToggle`) |
| `gap-2` | 8 | theme menu icon → label (`ThemeToggle`) |
| `gap-3` | 12 | home column, nav item group, top band horizontally (`src/components/home/home-layout.tsx` `HomeLayout`, `src/components/home/home-nav.tsx` `HomeNav`) |
| `p-3` / `px-3` | 12 | theme menu row inline padding (`src/components/theme/theme-toggle.tsx` `ThemeToggle`) |
| `p-4` / `px-4` / `inset-4` | 16 | nav bar, home frame, dev panels (`src/components/home/home-nav.tsx` `HomeNav`) |
| `p-5` | 20 | featured card at 375 (`src/components/home/home-cards.tsx` `CARD_CLASS`) |
| `mx-3` | 12 | nav divider margin; with the 12px flex gap on each side it is 24px of air (`src/components/home/home-nav.tsx` `HomeNav`) |
| `p-8` | 32 | featured card at `md`+ (`src/components/home/home-cards.tsx` `CARD_CLASS`) |
| `h-11` | 44 | theme menu row (`src/components/theme/theme-toggle.tsx` `ThemeToggle`) |

## Home page frame

| Item | Value | Source |
| --- | --- | --- |
| Outer frame max width | `1200px` | `src/components/home/home-layout.tsx` `HomeLayout` |
| Frame padding | below `md` `16px` plus the safe areas (`--page-gutter` inline); from `md` `--home-pad-y` and the frame's `padX` (tablet `48 32`, laptop `48 32`, desktop `60 32`), written by the frame set. Laptop and desktop shrink `--home-pad-y` to 16 on a short window | `globals.css`, `src/lib/home-frames.ts` |
| Frame box | `box` frames (tablet, laptop): `width` / `max-width: designW`, `height`: the artboard with the live band and padding (`designH` at full height), `margin-block: auto`, `flex: 0 0 auto`; `fluid` frame (desktop): `width: 100%`, `max-width: 1200px`, `height: auto`, `flex: 1 1 0%` | generated, `frameBlock` in `src/lib/home-frames.ts` |
| Frame scale | `zoom: var(--home-fit)` on `[data-home-frame]` from `md` | `src/app/globals.css` (`[data-home-frame]` in the `md` block) |
| Content column | `max-width: 1136px` (never wider than the frame's content box: 704 tablet, 1056 laptop, 1136 desktop), `gap: 12px` | `home-layout.tsx` |
| Vertical frame lines | `1px`, on the frame's left/right edges, from `md`; `top: var(--frame-line-v-top)`, `height: var(--frame-line-v-height)` | `home-layout.tsx` |
| Horizontal frame lines | `1px`, `inset-x-0`, from `md`; top at `var(--frame-line-top)`, bottom at `calc(var(--frame-line-top) + var(--frame-line-height) - 1px)` | `home-layout.tsx` |
| Nav slot | `h-16` (64px) | `home-layout.tsx` `HomeLayout` |

`--frame-gap` no longer exists. The frame lines are placed by four custom properties on
`[data-home-frame]`; the two `--frame-line-v-*` are static (`globals.css`), the two `--frame-line-top` /
`--frame-line-height` come from the frame set and follow the card band, which shrinks on a short window
(`H` below is the artboard height with the live band: 910, 964 and 824 at full height):

| Property | desktop (`fluid`) | tablet, laptop (`box`) | Source |
| --- | --- | --- | --- |
| `--frame-line-top` | `calc((100% - H) / 2)` | `0px` | `homeFramesCss` |
| `--frame-line-height` | `H - 1px` | `H` | `homeFramesCss` |
| `--frame-line-v-top` | `calc((100% - var(--frame-line-v-height)) / 2)` | same | `globals.css` |
| `--frame-line-v-height` | `max(100%, calc(100dvh / var(--home-fit)))` | same | `globals.css` |

The desktop box is the 910px ink frame (780px content + 64px bottom gap + 65px top gap including the 1px
top line, plus 1px of centring slack; comment at `globals.css` `:root`). The tablet box is the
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
| `--card-w`, `--card-h` | `card` (now-playing, daily-painting stage) |
| `--home-band-h`, `--home-c0..c3`, `--home-cols` | `band` (read by `.car-row` and the non-carousel band). With `minBandH` (laptop, desktop) the band gives way on a short window ("Short desktop windows") |
| `--home-pad-y` | `padY`; the same frames shrink it to 16 first on a short window |
| `[data-home-frame]` box, padding, `--frame-line-top/height` | `kind`, `designW`, `padX`, `--home-pad-y` |
| `--home-dock-left`, `--home-dock-width` | `max(padX, 50% - columnW / 2)`; `min(columnW, 100% - 2 padX)`. Below 768 `globals.css` sets both to the phone gutter's column |
| `.wd-nav-dock[data-nav-state="home"]` | `zoom: --home-fit`; `top: max(--home-pad-y + above, 50dvh / fit + above - contentH / 2)`; left and width from the two tokens above. `above` = card h + 12 + `--home-band-h` + 12; `contentH` = above + 64 |
| `--edge-blur-height / -max / -margin / -fit` | the live content height and `--home-fit` (the band never covers a card) |

Why laptop is 1120: the widest artboard that holds the floor at its own minWidth, 1024 / 1120 = 0.914 >=
0.89, so it needs no width cap. Its numbers are the desktop's scaled by 1056 / 1136 = 0.93 and rounded
(256 card, 384 band, slots 753 / 180 / 83 / 84 scaled to the 1020 left after three gutters). The featured
slot's aspect (698 / 384 = 1.82) matches the desktop's (1.81), so card art and the faux-ui scenes keep their
proportion. At 1024x768 the fit is 0.914 and the frame fits with no scroll.

To add a frame: add one row to `FRAMES` (`minWidth` a `BP` value; the test requires ascending order, the slot
widths to fill the column exactly, no overflow at any width and the floor on width for non-capped frames).
No CSS, nav-dock, carousel or test edit; add the row to the table above.

The other fixed compositions (drawer, message screens) keep `--fit` (1440 x 910): they are still
the desktop composition at every desktop width. The dock takes `--home-fit` on the home route and `--fit`
in the reader.

Measured (Chromium, DOM, `/`, painted px; fit, 16px text painted, and the gap from the card band's bottom to
the dock in design px, identical at scroll top / mid / end; dock vs `[data-nav-slot]` within 0.03px
unless noted):

| Viewport | Frame | fit | 16px text | band-to-dock gap | Scroll |
| --- | --- | --- | --- | --- | --- |
| 1023x768 | tablet | 0.89 | 14.2 | 11.99 | 90px |
| 1024x768 | laptop | 0.914 | 14.6 | 11.98 | none |
| 1024x600 | laptop | 0.89 | 14.2 | 12.0 | none (card band 298, was 133px of scroll before pf-h2p.72) |
| 1440x560 | desktop | 0.89 | 14.2 | 12.0 | 24px (card band at its 260 minimum) |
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
| Phone dock (below `md`, or a phone on its side): one place on every page | `position: fixed; bottom: var(--nav-dock-bottom) / var(--home-fit)`, zoomed by `--home-fit`. `--nav-dock-bottom` = `--nav-dock-gap` (16px; on its side 12px, or 8px inside the sheet) + `--safe-bottom` + `--nav-dock-slack` (the home column's centring slack, only over about 1008px tall). All CSS, so the nav paints in place without JS; on home it lands in the slot under the stack | `nav-dock.css`; `globals.css` |
| Top (home from `md`) | per frame: `max(--home-pad-y + above, 50dvh / var(--home-fit) + above - contentH / 2)` (the dock is absolute, never pinned): 852 / 370 (tablet), 712 / 300 (laptop), 776 / 326 (desktop) at full height | `homeFramesCss` |
| Left | Home and phone: `var(--home-dock-left)`. Reader from `md`: `50% - var(--wd-nav-w) / 2` (centred) | `nav-dock.css`; `homeFramesCss`; `globals.css` |
| Width | Home and phone: `var(--home-dock-width)`. Reader from `md`: `var(--wd-nav-w)`, the inner pages' shared token (see "Inner-page gutter"). The reader nav is deliberately NOT the home dock's slot: it must stay wider than the list below it (pf-3x9.121, reverting pf-3x9.118) | `nav-dock.css`; `homeFramesCss`; `globals.css` |
| Fit | reader from `md`: `scale: var(--fit)` about its top centre ([fit-scale.md](./fit-scale.md)); the home state `zoom: var(--home-fit)` (generated) | `globals.css`; `homeFramesCss` |
| z-index | `60` | `nav-dock.css` `.wd-nav-dock` |
| Reader position from `md` | `position: fixed; top: calc(var(--fit) * (var(--wd-panel-inset) + var(--wd-nav-inset)))` | `nav-dock.css` |
| Nav box | `h-16`, `px-4`, `rounded-lg` | `src/components/home/home-nav.tsx` `HomeNav` |

The home slot is derived from the same row that sizes the frame: padding + card height + 12px + band
height + 12px (`above`), and its centred offset is `above - contentH / 2` (the column is centred in the
frame, so the slot sits that far below the viewport centre at fit 1). `homeFramesCss` writes it per frame,
so the dock cannot drift from the cards: measured dock-to-slot 0.03px and band-to-dock 12.00 design px at
every size (Home frame set). The desktop dock still corrects any
drift against `[data-nav-slot]` at runtime when it is over `0.5px` (`src/components/nav/nav-dock.tsx`,
`SNAP_PX`).

## Viewport edge blur

Fixed progressive blur at the top and bottom of the viewport on the homepage only
(`src/components/edge-blur/viewport-edge-blur.tsx`, mounted by `<ViewportEdgeBlur />` in
`src/app/(site)/layout.tsx` `SiteLayout`, not in the root layout; it stays mounted under an open drawer, whose panel and
scrim cover it): content scrolling under an edge blurs more the closer it gets to it. PR #81 scoped it
to the homepage and raised the band from `64px` to `172px`.

| Item | Value | Source |
| --- | --- | --- |
| Band height | `172px` on `:root` (`--edge-blur-height`; the CSS falls back to `172px`); from `md` per frame `min(172px, (100dvh - contentH * var(--home-fit)) / 2)`, never negative (contentH 868 tablet, 728 laptop, 780 desktop) | `src/app/globals.css` (default); `homeFramesCss`; `viewport-edge-blur.css` |
| Bottom band | `172px + env(safe-area-inset-bottom)` | `viewport-edge-blur.css` `.wd-edge-blur--bottom` |
| Peak band blur | `8px` (`--edge-blur-max`; from `md` `8px * var(--home-fit)`); ramp `0.5/1/2/4/6/8px`, fractions of one peak (`--wd-band-peak`) shared with the phone card stack | `globals.css` (default); `homeFramesCss`; `blur-stack.css` |
| While music plays | peak `32px` × `--edge-blur-fit` (the frame's `--home-fit`, 1 below `md`), height `400px` clamped to `--edge-blur-margin` (the empty margin above and below the composition, so the band never covers a card) | `viewport-edge-blur.css`; `HORIZON_HOME_LISTENING` (`horizon-preset.ts`); `homeFramesCss` |
| Bands per edge | six, the reader's stops (percentages of the band) | `src/components/work/blur-stack.css` |
| z-index | `40` | `viewport-edge-blur.css` `.wd-edge-blur` |

## Layer order (fixed overlays)

Every value that competes at page level, lowest first. Each is used once, so the table is the source and there
are no z-index tokens. A new overlay takes a free number between its neighbours and gets a row here in the same
change. Layers that only stack inside one component (`0` to `6`) are in components.md, "Layering".

| Layer | z-index | Source |
| --- | --- | --- |
| Entrance veil | `10` | `src/components/home/home-entrance.css` `.entrance-soft` |
| Home frame lines, only while the entrance runs | `11` | `home-entrance.css` `[data-frame-line]` |
| Viewport edge blur (homepage only) | `40` | `src/components/edge-blur/viewport-edge-blur.css` |
| Music-mode stars inside the edge blur's band | `41` | `src/components/horizon/cosmic-sky.css` `.cosmic-sky--top` |
| Reader (drawer) layer | `50` | `src/components/work/drawer-shell.css` `.wd-expand-layer` |
| Nav dock | `60` | `nav-dock.css` `.wd-nav-dock` |
| Hover thumbnail | `70` | `src/components/work/hover-thumb.css` `.wd-work-thumb-clip` |
| Head slingshot: its layer, then the flying head | `79`, `80` | `src/components/nav/head-slingshot.css` `.head-sling-layer`, `.head-sling-clone` |
| Skip link | `100` | `src/components/nav/skip-link.css` `.skip-link` |

Lightboxes and dialogs are native modal `<dialog>`s in the browser's top layer, above all of these, and need no
number. Inside the canvas study's own page (all under the drawer's `50`): the open work's viewer is `20`
(`focus-viewer.css` `.cv-viewer`) and the bottom pill `30` (`canvas-reader.css` `.cv-reader__bottom-bar`).

On the homepage the edge blur sits between the content and the reader, so the nav stays sharp where it passes over
the top band, and an open study's panel covers both bands rather than stacking under them.

Inside a drawer view the order is page content < reader blur stack (`z-index: 1`) < overlay scrollbar (`3`) < nav. The scroll boxes
`.wd-reader-scroll` and `.wd-index-scroll` are `isolation: isolate`, so nothing inside them, whatever its
`z-index`, can paint over the blur; the overlay scrollbar and nav are siblings outside the box
(`src/components/work/blur-stack.css`, `blur-stack.test.tsx`, pf-3x9.87).

## Home bands and cards

| Element | 375 | `md` (768) | `lg` (1024) | `xl` (1280) | Source |
| --- | --- | --- | --- | --- | --- |
| Now-playing card | `160×160` | `220×220` | `256×256` | `275w × 276h` | `src/components/home/now-playing-card.tsx` (`h-(--card-h) w-(--card-w)`) |
| Featured card band | `420px` | `560px` | `384px` | `416px` | `home-cards.tsx` (420, below `md`); `--home-band-h` per frame (`home-frames.ts`) |
| Empty-work band | `420px` | `560px` | `384px` | `416px` | `home-layout.tsx` (`md:h-(--home-band-h)`) |
| Featured card padding | `20px` (`p-5`) | `32px` (`md:p-8`) | same | same | `src/components/home/home-cards.tsx` `CARD_CLASS` |
| Play card (home) | `849×276` at 1440 | `472×220` | `788×256` | `849×276` | the home `PlayCard` is `flex-1` (`home-cards.tsx`); its stage is `--card-h` tall (`daily-painting-embed.css`) |
| Nav orb | `36px` | same | same | same | `src/components/home/gaze-orb.tsx` `BASE` (`BASE = 36`); `src/components/player/nav-orb.tsx` `NavOrb` (`size-9`) |
| Orb eyes | `3.4×8px` at `top: 10.5px`, `left: 13.5px` / `20.6px`; hover/focus bends the same bar into a `6.7×4.5` dome | same | same | same | `gaze-orb.tsx` `EYE_LEFT`, `GazeOrb`, `Eye`, `nav-items.css` |
| Nav item | `h-8` (32px), `px-2` | same | same | same | `src/components/home/nav-item-class.ts` `NAV_ITEM_CLASS` |
| Nav divider | `mx-3` + 12px flex gap (24px each side), `h-5` (20px), `w-px` | visible | visible | visible | `src/components/home/home-nav.tsx` `HomeNav` |

The two cards share `--card-w` / `--card-h`: `160px` / `160px` below 768, then the home frame's card
(`220` tablet, `256` laptop, `275` x `276` desktop), written by the frame set (`src/lib/home-frames.ts`). The
`--card-*-xl` pair no longer exists; the dock's slot is derived from the frame row, not from a card token.

## Carousel

| Item | 375–767 | tablet (768-1023) | laptop (1024-1279) | desktop (1280+) | Source |
| --- | --- | --- | --- | --- | --- |
| Layout | vertical stack (`--home-stack-h`, below) | carousel | carousel | carousel | `home-layout.tsx` |
| Row height | — | `560px` | `384px` | `416px` | `--home-band-h` (`home-frames.ts`), read by `.car-row` in `home-carousel.css` |
| Slot 0 | — | `444fr` | `698fr` | `753fr` | `--home-c0` |
| Slot 1 | — | `120fr` | `167fr` | `180fr` | `--home-c1` |
| Slot 2 | — | `52fr` | `77fr` | `83fr` | `--home-c2` |
| Slot 3 | — | `52fr` | `78fr` | `84fr` | `--home-c3` |
| Gap | — | `12px` | `12px` | `12px` | `home-carousel.css`; `GAP = 12` in `carousel-math.ts` and `FRAME_GAP` in `home-frames.ts` |
| Card shadow pad | `8px` | `8px` | `8px` | `8px` | `home-carousel.css` (`--car-shadow-pad`) |

- Unit: `--u: calc((var(--car-len) - 36px) / (var(--c0) + var(--c1) + var(--c2) + var(--c3)))`
  (`home-carousel.css` `--u`). The `36px` is three 12px gaps. `--car-len` is the run's length: `100%` on the
  row, `--home-stack-h` on the phone stack.
- Pre-measure placement, one table for both orientations (`home-carousel.css`): slot *n* starts at `--slot-x` =
  `--c-off + --u * (sum of earlier columns) + 12px * n` and is `--slot-w` = `--u` times its own column long
  (`--c0` to `--c3`). The row reads them as `left` / `width`, the stack as `--car-x` / `height`.
- Short runs centre their own columns: `--c-off` is `(--car-len − u·Σc) / 2` for 1 slot, with `+12px` /
  `+24px` for 2 and 3 slots (`home-carousel.css` `.car-row[data-slots="1"]`).
- Row clip: rest `inset(-12px -6px)`; stepping `inset(-12px -4px -12px 0)`; peeking `inset(-12px 0 -12px -6px)`
  (`home-carousel.css` `.car-row`, `.car-row[data-stepping]`, `.car-row[data-peeking]`).
- Edge mask (`edgeWidth`): `28px` fade starting `12px` in; mask image is 24px larger on every side and
  positioned `-12px -12px` (`home-carousel.css` `.car-row[data-stepping]`; default `src/components/home/carousel/edge-blur.ts` `DEFAULT_BLUR`).
- Edge blur: `2.5px` (`src/components/home/carousel/edge-blur.ts` `DEFAULT_BLUR`).
- Hover peek defaults: reach `32px` inside the column, `24px` outside, reveal `450ms`, retract `350ms`,
  leave delay `120ms`, fade strength `0.5`, progressive-blur ramp `100%`, max blur `8px`, fade width
  `40%` of the card (`src/components/home/carousel/hover-peek.ts` `DEFAULT_HOVER_PEEK`).
- Peek fade is derived: `Math.max(8, Math.round(cardWidth * 40 / 100))` — `34px` for the 84px last slot
  and `33px` for the 83px slot 2 at `xl` (`src/components/home/carousel/home-carousel.tsx` `HomeCarousel`).
- Peek shift: last slot width + 12px gap → `96px` at `xl` (`hover-peek.ts` `peekLayout`).
- Slim-card content fade: `28px`, `clamp(0px, var(--car-wide) − 100cqw, 28px)`
  (`home-carousel.css` `.car-clip`).

### Phone stack frame (<768px, vertical carousel)

Source: `MOBILE_STACK` in `src/lib/home-frames.ts`, written to `--home-stack-h`, `--home-s0..2` by `mobileStackCss()`. Spec: `specs/home-carousel.md`.

Edge blur, bottom (pf-ay5.29) and top (pf-ay5.32, mirrored by `--car-eb-dir`; top tail `--car-bt-top` 16px, the page's top padding, with full strength at the step clip's 6px overhang `--car-step-overhang-top` and the feather in the 10px above; on a short screen it runs off the viewport top, which is the page's own overflow clip): a 64px blur band (`.car-stack-blur`): the row's last 40px plus a 24px tail below its bottom (`--car-bt`), 16px wider than the card each side (`--car-bs`). A backdrop-filter paints only inside its box and a blur spills a radius past a card edge, so each band is masked on all three open sides (ramp, tail, side feather); a box the card's size clipped the spill into a hard rectangle. The row's bottom is already 12px above the nav dock (z 60) and clear of the safe area, so the band never reaches the dock or the home-indicator strip: it is z 4 inside the section, the viewport bands stay hidden under 768. Peak blur 8px (`--wd-band-peak`), the desktop band ramp (`blur-stack.css`), on while a step runs only.

- Slots 3, bottom (main) first, weights `753 : 180 : 83`, gap `12px` (same `GAP` as the row).
- Stack length `clamp(360px, 100dvh - 108px, 900px)` (`minH`, `maxH`, `reserve` 108).
- Every face is laid out at the main slot's length, `--car-wide` = `--u * --c0`. CSS has it from the first paint; the
  script then writes the same number in px (pf-h2p.81, "Nothing moves on load").
- Top band and viewport edge-blur bands are hidden under `md` on the home page.

## Reader (drawer)

Since pf-7mp the reader reads the shared 12-column drawer grid ([drawer-grid.md](./drawer-grid.md): 24px gutter, 1024px at 1440, scaled by `--fit`). The table below records the reader's own geometry and gaps.

| Item | Below 768 | 768+ | Source |
| --- | --- | --- | --- |
| `--wd-panel-inset` | `0px` | `16px` | `src/app/globals.css` |
| `--wd-nav-inset` | `16px` | `28px` | `globals.css` |
| `--wd-nav-height` | `4rem` | `4rem` | `globals.css` |
| `--wd-nav-content-gap` | `24px` | `32px` | `globals.css` |
| `--wd-phase-row-gap` | `4px` | `4px` | `globals.css` |
| Panel radius / elevation | none | `--radius-lg` (12px), `--shadow-card` + ambient shadow | `src/components/work/drawer-shell.css` |
| Column max width | `--reading-column` = `582px` (550 measure + 2 × `--reader-gutter` 16px), one centred column | `--wd-grid-w` ("Inner-page gutter": `min(100cqi - 96px - 2 * --wd-rail-room, --wd-nav-w - 2 * --wd-nav-outset - 32px)`, 1024px at 1440) + 2 × `--reader-gutter`; 12 columns, 24px gutter, 63.33px each at 1440, scaled by `--fit` | `reader.css` `.wd-reader-column`; `globals.css` `--wd-grid-w`, `--wd-rail-room`, `--wd-grid-cols`, `--wd-col-gap` |
| Back row | the column's own box (same max-width, same centre line), no inline padding, so the breadcrumb's first letter (8px overhang + 8px item padding) sits on column 1, the title's left edge | same | `reader.css` `.wd-reader-back-row` |
| Column padding | inline `--reader-gutter` (16px), top `--wd-intro-gap` (8px; with the back row's 4px foot, 12px to the title's capitals), bottom `64px` or the dock's room; the back row owns the clearance above | inline the same, top `--wd-intro-gap` (40px; 52px to first content with the breadcrumb's 12px margin), bottom `64px` | `reader.css` `.wd-reader-column` |
| Rail | hidden, and on a phone on its side (`--wd-rail-display`) | in the right margin, past the content by `--reader-note-gap` (64px) or, on a tablet, by what the margin leaves after the 44px label and `--wd-rail-air` (16px); the margin is measured off the column's box, not `cqi`, which WebKit gives in painted px inside the drawer's `zoom`; `width: max-content`, `min-width: 44px` | `reader.css` `.wd-rail`; `globals.css`; `drawer-grid.css` |
| Margin note / caption | in the flow | note: c10-12 (`grid-column: 10 / span 3`), top `2px`; caption: the same cells, width `--wd-aside-col` (238px at 1440) at `left: calc(100% + var(--wd-col-gap))`, top `4px` | `reader.css` `.wd-note`, `.wd-caption-margin` |
| Body / figures | blocks stack in one column | body and plain figures: c3-9; wide figure, media row and contact sheet: 1-12; 2-up row 6+6, 3-up row 4+4+4 (`--wd-col-gap` between) | `reader.css` `.wd-prose > *`, `.wd-fig-*`, `.wd-contact` |
| Masonry media row (`<Row masonry>`) | one column | 3 columns from 1024, 2 from 768: each figure, in source order, into the currently shortest column at its manifest aspect (no crop); `--wd-col-gap` between columns and between the figures in one column | `masonry.ts`, `masonry-columns.tsx`; `reader.css` `.wd-fig-row[data-masonry]`, `.wd-masonry-col` |
| Reader gaps | the five `--gap-*` phone gaps, see "Phone reading rhythm" below | `--reader-gap-2xs/-heading/-meta/-xs/-pre/-fig/-sm/-contact/-lg/-xl` (8, 12, 14, 16, 20, 24, 28, 32, 48, 56); `--reader-gutter`, `--reader-note-gap` at every width | `reader.css` `.wd-reader-column`; `globals.css` `:root` |
| Header band | the shared phone header: title, then Type / Year / Client in one row (responsive.md) | title and hairline across 1-12; Year c1, Client c2-5, Type c11-12 right (tracked uppercase label over its value) | `reader.css` `.wd-band`, `.wd-cells`; `page-header.css`; `IntroBand` in `parts.tsx` |
| Header to first block | `32px` (`--gap-section`) on every page but `/about` (24px), from the shared header: its margin collapses with the first block's own | case study `56px`, equal to figure to Previous / Next (`--reader-gap-xl`): band margin `xl - fig` (32px) + the figure's 24px | `page-header.css` `.wd-page-header`; `reader.css` `.wd-band` |
| Previous / Next | titles only, no image: Previous left, Next right, one row (phone: two halves), `16px` minimum gap, one hairline, titles on one line (ticker past their share, on a phone capped at 10ch, half the row each) | the same row across 1-12, `--wd-col-gap` minimum, Next's right edge on the column 12 line | `project-nav.css` |
| Contact grid | 4 columns, `--reader-gap-2xs` gap, `4/3` cells | 4 columns, `--wd-col-gap` gap, `4/3` cells | `reader.css` `.wd-contact-grid` |
| Step media | `16 / 9` | same | `reader.css` `.wd-step-media` |
| Step bar inset | `12px`, `12px` gap | same | `reader.css` `.wd-step-bar` |
| Step tab | `30×30`, radius `6px`, `4px` gap | same | `reader.css` `.wd-step-tabs` |
| Replay chip | `5px 9px` padding, radius `6px`, 44px target | same | `reader.css` `.wd-step-replay` |
| Blur stack | at the panel's foot, building toward the bottom, `min-height: var(--nav-bottom-space)` (it follows the bottom dock) | at the top, height `calc(var(--wd-nav-inset) + var(--wd-nav-height))`; six bands 1/2/4/8/16/32px at every width | `src/components/work/blur-stack.tsx`; `src/components/work/reader.tsx`; `src/components/work/blur-stack.css` `.wd-blur-stack` |
| Blur band stops | `83.33/100`, `66.67/83.33`, `50/66.67`, `33.33/50`, `16.67/33.33`, `0/16.67` | same | `blur-stack.css` `.wd-blur-band:nth-child(1)` |

### Phone reading rhythm (pf-h2p.39)

Below 768 the reader (case studies, Play studies, About) has five gaps, named for what they separate.
They are `calc(var(--spacing) * n)` in `globals.css`, so they grow with the reader's text size.

| Token | Value | Between | Reader steps it stands in for |
| --- | --- | --- | --- |
| `--gap-label` | `calc(var(--spacing) * 2)` = 8px | a caption, label or heading and the thing it names | `2xs`, `heading` |
| `--gap-text` | `calc(var(--spacing) * 4)` = 16px | paragraph and paragraph; a rule and its heading | `meta`, `xs` |
| `--gap-figure` | `calc(var(--spacing) * 6)` = 24px | figure and figure (alone, or in a stacked row); a quote, table or code block and the copy | `pre`, `fig`, `sm` |
| `--gap-section` | `calc(var(--spacing) * 8)` = 32px | the header and the first block; the Play card and its hairline; a section's rule | `contact` |
| `--gap-page` | `calc(var(--spacing) * 14)` = 56px | the last block and the end matter (Previous / Next, notes) | `lg`, `xl` |

Procedure for a new block on a phone: ask what the gap separates, use that token, and put it on
`margin-top`. Never add a number.

- **A stacked row is not a row.** `.wd-fig-row` (two-up, three-up, masonry) takes the figure gap once it
  is one column, so the source grouping never shows as an uneven rhythm. Its side-by-side gutter from
  768 is `--wd-col-gap`.
- **The header gap is one rule.** `.wd-page-header` (page-header.css, every page) has the section gap
  below it (`/about` alone names a closer one, `--page-header-gap`) and `.wd-prose` is a plain block, so the margins collapse and the larger wins whatever comes first: a figure, a row, a card, a
  paragraph, or nothing (the end gap then stands alone, 56px). Do not make `.wd-prose` a `flow-root`
  or a flex column on a phone; the two would add up again.
- From 768 the reader keeps its ten steps. `reader-spacing.test.ts` checks the mapping covers them all.

### Ruler

| Item | Value | Source |
| --- | --- | --- |
| Gap from column | `40px`, grows to `max(40px, (room − width) / 2)` | `src/components/work/scroll-ruler.tsx` `RULER_GAP`, `ScrollRuler` |
| Clearance from panel edge | `16px`; ruler hides when `room < 40 + width + 16` | `scroll-ruler.tsx` `RULER_CLEARANCE`, `ScrollRuler` |
| Width | `18px` (JS fallback `18`) | `src/components/work/scroll-ruler.css` `--wd-ruler-width`; `scroll-ruler.tsx` `RULER_WIDTH_FALLBACK` |
| Tick row | `13px` | `scroll-ruler.css` `--wd-ruler-step` |
| Vertical padding | `10px` | `scroll-ruler.css` `--wd-ruler-pad` |
| Right offset | `var(--wd-ruler-right, 22px)`, written back in px | `scroll-ruler.css`; `scroll-ruler.tsx` |
| Tick | `13×1px`, `scaleX(0.46)` → 6px at rest, radius `1px` | `scroll-ruler.css` `.wd-ruler-tick` |
| Section tick | `15×1px`, `scaleX(0.73)` → 11px at rest, radius `3px` row | `scroll-ruler.css` `.wd-ruler-tick-section` |
| Indicator | `2px` tall, radius `1px` | `scroll-ruler.css` `.wd-ruler-indicator` |
| Hover card | `280px` wide, `12px` from the ruler, padding `10px 12px 11px` | `scroll-ruler.css` `.wd-ruler-card` |
| Jump hold | `1200ms` | `scroll-ruler.tsx` `JUMP_HOLD_MS` |

## About page

The portrait sits on columns 1-6 and the copy on 7-12 of the shared drawer grid; the intro line's box top
(trimmed to cap height) shares the portrait's top. The portrait figure also carries `.wd-fig` (reader.css,
`margin-top: 24px`), so its margin rule is `.about-photo .about-photo-fig` (two classes) and wins regardless of
stylesheet order; the photo top equals the heading's cap-top.

| Item | Value | Token | Source |
| --- | --- | --- | --- |
| Gap under the title | 24px to the copy from 768; below, 24px from the title's last baseline to the portrait, with 48px + safe top above its capitals (responsive.md, "Phone page header") | `--reader-gap-fig`; `--gap-figure` (`--page-header-gap`) | `about-reader.css`; `page-header.css` |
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
| Theme toggle track | `segments × 34px + 4px` → `106px` (3 segments), `140px` (4) | `src/components/theme/theme-toggle.tsx` `SEGMENT_WIDTH` |
| Track height | `32px`, padding `2px` | `theme-toggle.tsx` `SegmentTrack` (`h-8 p-0.5`) |
| Segment | `28px` high (`h-7`), `flex-1`, radius `6px` | `theme-toggle.tsx` `segmentClasses` |
| Selection pill | `28px` high, radius `6px`, `2px` inside the track | `segment-highlight.tsx` `capsulePath`, sized by `theme-toggle.tsx` `highlightFrame` |
| Phase toggle button | `32×32` (`size-8`), radius `8px` | `theme-toggle.tsx` `ThemeToggle` |
| Theme menu | `168px` wide, `4px` padding, `2px` row gap, rows `44px` | `theme-toggle.tsx` `ThemeToggle` |
| Menu icons | `16px` | `GlyphIcon` `width/height="16"` at `theme-toggle.tsx` |

## Breakpoints and media conditions

| Condition | Where |
| --- | --- |
| `375px` | design reference for the phone |
| `min-width: 768px` | `md`: tablet home frame, home carousel, `--fit` zoom, 16px panel inset, the "↑ Top" rail (not on a phone on its side) |
| `min-width: 1024px` | `lg`: laptop home frame, 3-column masonry (`masonry.ts`, `mq.lg`), the rail's room (`drawer-grid.css`), the daily-painting stage follows `--card-h` from 768 |
| `min-width: 1280px` | `xl`: the 1440 desktop home frame (`--home-fit` capped by its width ratio), 416px carousel, 753/180/83/84 slots, `275×276` cards |
| `min-width: 768px` | frame lines (`src/components/home/home-layout.tsx`) and, with `(hover: hover) and (pointer: fine)`, the spotlight (`src/components/home/frame-line-spotlight.css` `.frame-spot-root`) |
| `(hover: hover) and (pointer: fine)` | hover states: ring, glide, peek, spotlight, ruler |
| `mq.phoneNav`: below 768, or `(orientation: landscape) and (max-height: 500px)` | the nav is one bottom dock on every page (`nav-dock.css`, responsive.md) |
| below 768 | `--page-gutter` (16px or the notch inset) for every phone page; home frame pads by 16px + safe areas (responsive.md) |
| `(pointer: coarse)` | `.touch-hit` 44px target (`globals.css`); +6px invisible hit area on the theme segments (`src/components/theme/theme-toggle.css` `@media (pointer: coarse)`). Nav items and the orb get theirs on every pointer (`src/components/home/nav-items.css` `.nav-item::before`) |
| `height` (`dvh`) | nav top (`50dvh`), `--fit` / `--home-fit` (`100dvh` term), `--edge-blur-height`, panel max height |
| `prefers-reduced-motion` / `prefers-reduced-transparency` | motion drops / blur-stack fallback |

`--breakpoint-md` / `-lg` / `-xl` are written out in `@theme` (same as Tailwind's defaults) and tested
against `BP`; home frames are generated, not written as `@media` here.

## Phones: no gate

Phones get the real pages at every width and orientation; the root layout mounts no "best viewed on a
computer" screen (pf-ay5.33, guarded by `src/app/layout.test.tsx`). The old `?gate=on` parameter and
stored gate session flags do nothing.

## Nothing moves on load (pf-h2p.81)

The home layout is mounted under every route, so a jump in it counts on all of them. One rule: **the server's HTML and
CSS already are the final geometry, written the way the script will write it.** The script measures; it does not correct.

- **The column knows its height.** `--home-column-h` (`home-frames.ts`, every frame and the phone) is the column's
  `min-height`. It is centred, so a first paint that came before the rest of the HTML stood too low, then jumped: 0.02-0.04 without
  the nav slot, up to 0.23 without the cards.
- **Centred with a neighbour? Hold the neighbour's place.** The Daily Art painting and its text are centred together, so
  the painting slid as the text arrived. An empty box keeps the text column open at the synopsis's own width
  (`data-text-fills`, `art-card.css`).
- **A length comes from the frame table, not from JS.** `--car-wide` once existed only after the script ran, and the
  peek pictures visibly re-cropped.
- **Same place is not enough: use the same properties.** The peeks stood at `bottom: X` and were switched to
  `bottom: 0` plus a transform. No pixel moved, but Chrome scored it 0.16.
- **Opacity 0 hides a shift from the score, 0.001 does not.** The entrance starts at 0.001 (motion.md), so its first
  frame has to be right. Going back to 0 would only hide the jump.

Check it on a production build with local media: `pnpm check:shift --url http://localhost:3282` (`scripts/layout-shift.mjs`;
`--quick` for two cases). It loads five routes at ten sizes on a slow device, plus HTML that stops halfway, late and failed
fonts, pictures and scripts, a return visit, the phases, the toolbar, a live resize and Back / Forward. It fails at a score of 0.01, or when a
card's picture changes size. Run it after changing the home layout, the carousel or the entrance. It is not in CI,
which has no browser.

Known gap, under 0.01: HTML that stops inside the nav moves its right-aligned links and theme toggle as the rest arrives, and
HTML that stops inside a painting's text moves that text, whose height only the words decide.

## Derived relationships present in the code

| Derived value | Expression | Source |
| --- | --- | --- |
| Carousel unit | `(--car-len − gaps) / Σc`: 36px and four columns on the row, 24px and three on the stack | `home-carousel.css` `--u` |
| Carousel slot start/length | `--slot-x` = `c-off + u·Σc + 12n`, `--slot-w` = `u·cn` | `home-carousel.css` `.car-row:not([data-ready]) .car-slide[data-slot="0"]` |
| Home column height | `--home-column-h`: card h + 12 + `--home-band-h` + 12 + 64; phone `--home-stack-h` + 12 + 64 | `homeFramesCss` in `src/lib/home-frames.ts` |
| Peek shift | `lastSlot.w + gap` | `src/components/home/carousel/hover-peek.ts` `peekLayout` |
| Peek fade widths | `max(8, round(slot.w · 40 / 100))` | `src/components/home/carousel/home-carousel.tsx` `HomeCarousel` |
| Phone dock's distance from the bottom edge | `--nav-dock-bottom = --nav-dock-gap + --safe-bottom + --nav-dock-slack` | `globals.css` |
| The nav's edge on screen, for a lightbox | `--nav-edge-top = --fit × (--wd-panel-inset + --nav-top-clear)`; phone dock `--nav-edge-bottom = --nav-dock-bottom + --wd-nav-height × --home-fit`. Painted px, no gap; the other one is 0 (or the safe area) | `globals.css` |
| Room for a lightbox's picture | from the nav's edge + `--lightbox-gap` (12px) to the lightbox's own controls; the picture is fitted to it and centred in it ([lightbox-switch.md](./lightbox-switch.md)) | `src/components/lightbox/area.css` |
| Home dock slot per frame | `--home-pad-y + card h + 12 + --home-band-h + 12` (tablet 852, laptop 712, desktop 776 at full height) | `homeFramesCss`, `frameGeometry` in `src/lib/home-frames.ts` |
| Nav dock width | home and phone `--home-dock-width`; reader from 768 `--wd-nav-w` | `nav-dock.css`; `globals.css`; `homeFramesCss` |
| Frame fit | drawers `--fit = max(--fit-min, min(1, 100vw / 1440, 100dvh / 910))`; home per frame, `homeFitExpr` | `globals.css`; `src/lib/home-frames.ts` |
| Column top / rail top / scroll margin | `nav inset + nav height + content gap` | `reader.css` `.wd-rail`; `scroll-ruler.css` `.wd-prose > *` |
| Ring inner radius | `--radius-lg − 1px` | `ring-hover.css` |
| Ruler gap | `max(40, (room − width)/2)`, then `room − gap − width` written to `--wd-ruler-right` | `scroll-ruler.tsx` |
| Blur stack height from 768 | `nav inset + nav height` | `src/components/work/reader.tsx` `Reader` |
| Toggle track width | `segments · 34 + 4` | `theme-toggle.tsx` `SEGMENT_WIDTH` |
| Faux-UI scale | container width / 753; the work-index cover uses `max(w/753, h/416)` | `src/components/faux-ui/faux-ui.css` `--fu-scale` |

## Derived in JS

| Case | What is measured | Source |
| --- | --- | --- |
| Carousel after first measure | the same slot boxes in px, then `data-ready` stops the CSS ratios applying | `home-carousel.css`; `src/components/home/carousel/carousel-dom.ts` |
| Nav dock home position | `[data-nav-slot]` top, corrected when off by > `0.5px` | `src/components/nav/nav-dock.tsx` |
| Ruler right offset | available room beside the column | `scroll-ruler.tsx` `ScrollRuler` |
| Blur stack height | passed as a `calc()` string, not a number | `src/components/work/reader.tsx` `Reader` |

## Notes

- The home band heights (`420` below `md`; `560/384/416` per frame) are frame data, not one scale. From `md` the
  dock's slot is derived per frame; below it the dock is fixed to the viewport's foot.
- `--page-gap` (16px, 44px from 768) is the margin above a reader `h2` below 768 only, and no study has an `h2`
  today.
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
Prefer: `width: min(1136px, 100% - var(--page-gutter) * 2)` (the phone dock's `--home-dock-width`)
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

## Short desktop windows (pf-h2p.72)

`--home-fit` stops at `--fit-min`, so under about 810px of height the home
artboard no longer fits. The laptop and desktop frames (`minBandH` in
`src/lib/home-frames.ts`) then give up height in this order, keeping the nav
above the fold and in its composed slot:

1. Block padding (`--home-pad-y`), from the frame's `padY` down to 16.
2. Card band (`--home-band-h`), from `band.h` down to `minBandH` (260).
3. Below that (a window under about 566px in the laptop frame, 584px in the desktop one) the page scrolls, as before.

Card widths, top-row height, gaps and type are unchanged. Not applied to the
tablet frame or to a phone on its side. Chosen over shrinking the whole
composition under the floor, which keeps proportions but breaks the text and
focus-ring floor (pf-5lp.33).

Cost: the card band gets wider than the 16:9 posters (`object-fit: cover`,
centred), so a poster loses more of its top and bottom the shorter the band is
(at 280 about a third to a half of its height is cut, against 10 to 20% at
1440 x 900). Keep a poster's subject in its middle band.
