# Components — key dimensions and tokens (2026-11-22)

The shipped geometry of the nav, the theme toggle, the home cards, and the work drawer and
carousel, plus the stacking order they share. Values are the ones in the source; the detailed tables
for spacing, radii, shadows and type live in [spacing-layout.md](./spacing-layout.md),
[radii-shadows-borders.md](./radii-shadows-borders.md) and [typography.md](./typography.md), and motion
lives in [motion.md](./motion.md).

## Nav

The same `HomeNav` is the home bar and the reader's top row; one dock in the root layout positions it.

| Item | Value | Source | Tokens |
| --- | --- | --- | --- |
| Bar height | `64px` (`h-16`) | `src/components/home/home-nav.tsx` `HomeNav` | `--wd-nav-height: 4rem` (`src/app/globals.css`) |
| Bar inline padding | `16px` (`px-4`) | `home-nav.tsx` `HomeNav` | — |
| Bar radius | `12px` (`rounded-lg`) | `home-nav.tsx` `HomeNav` | `--radius-lg` |
| Bar fill | `surface-container-low` | `home-nav.tsx` `HomeNav` | `--surface-container-low` |
| Bar edge and shadow | 1px `frame-line` ring + `shadow-card` on the host | `src/components/home/ring-hover.css` | `--frame-line`, `--shadow-card` |
| Gap, item run → toggle | `12px` (`gap-3`) | `home-nav.tsx` `HomeNav` | — |
| Nav slot on the home page | `64px` (`h-16`) | `src/components/home/home-layout.tsx` `HomeLayout` | — |
| Orb | `36px`, `50%` radius | `src/components/home/gaze-orb.tsx` | `--orb-gradient` |
| Orb eyes | `8 × 3.4px`, top `10.5px`, left `13.5px` / `20.6px`, white; hover/focus bends the same bar into a `6.7 × 4.5` dome (no crossfade) | `gaze-orb.tsx` `BASE`, `nav-items.css` | `--duration-short-9`, `--ease-emphasized-decelerate` |
| Orb gaze | Eye pair travel `4.5 × 2.8px` at 36px; full look at `60px`; closed-form spring `ω²=566.7`, `ζ=0.91` (`glide-spring`, no Motion in first load); fine pointer only; rests under reduced motion; ignores the theme crossfade's synthetic leave | `gaze-orb.tsx` `LOOK_X`, `BASE`, `GazeOrb` | — |
| Orb link | `/`, `aria-label="Home"`, `scroll` default; no hover fill (the gradient stays unfiltered, hover only smiles the eyes); press `scale(0.96)` | `home-nav.tsx` `HomeNav`, `nav-items.css` | `--duration-short-3` |
| Orb tooltip | `Home`, `aria-hidden`, above the orb on `/` and below it in the drawer; 150ms fade after the group's 300ms delay | `home-nav.tsx`, `nav-items.css` | `--duration-short-3`, `--duration-medium-5` |
| Item | `32px` high (`h-8`), `8px` inline padding (`px-2`), `8px` radius (`rounded-md`) | `src/components/home/nav-item-class.ts` `NAV_ITEM_CLASS` | `--radius-md` |
| Item type | `16px` / `20px` (`leading-5`) / `500` | `nav-item-class.ts` `NAV_ITEM_CLASS` | `--text-base` |
| Divider | `1 × 20px`, `24px` each side (`mx-3` plus the 12px flex gap) | `home-nav.tsx` `HomeNav` | `--outline-variant` |

### Nav dock

| Item | Value | Source |
| --- | --- | --- |
| Home slot per frame | generated from `FRAMES` (tablet 852/370, laptop 712/300, desktop 776/326; see spacing-layout.md, Home frame set) | `src/lib/home-frames.ts` |
| Phone (below `md`, or on its side) | `fixed` at the foot of the viewport on every page, `--nav-dock-bottom` above the edge | `nav-dock.css`; `globals.css` |
| Left, width (home and phone) | `--home-dock-left`, `--home-dock-width` | `globals.css`; `home-frames.ts` |
| z-index | `60` | `nav-dock.css` |
| Reader from `md` | `fixed`, `top: calc(var(--fit) * (var(--wd-panel-inset) + var(--wd-nav-inset)))`, width `--wd-nav-w`, centred | `nav-dock.css` |

From `md` the home dock corrects against `[data-nav-slot]` at runtime when it is off by more than `0.5px`
(`src/components/nav/nav-dock.tsx`). Geometry: spacing-layout.md, "Nav dock".

## Theme toggle

The toggle is `Day · Night · Auto`. A four-segment Day-phase row (`Clock · Dawn · Midday · Dusk`) is
rendered for every mode and opens above the toggle; switching to Day applies the pin
(`src/components/theme/theme-toggle.tsx`, `src/lib/theme.ts` `phaseForHour`). Below 768 the toggle is
one button and the menu carries both sets.

| Item | Value | Source | Tokens |
| --- | --- | --- | --- |
| Modes | `Day`, `Night`, `Auto` (3 segments) | `src/components/theme/theme-toggle.tsx` `OPTIONS` | — |
| Day phases | `Clock`, `Dawn`, `Midday`, `Dusk` (4 segments) | `theme-toggle.tsx` `PHASE_OPTIONS` | — |
| Segment width constant | `34px`; track inset `4px` | `theme-toggle.tsx` `SEGMENT_WIDTH` | — |
| Track width | `segments × 34px + 4px` → `106px` (3), `140px` (4) | `theme-toggle.tsx` `trackWidth` | — |
| Track height | `32px` (`h-8`), `2px` padding (`p-0.5`) | `theme-toggle.tsx` `SegmentTrack` | — |
| Track radius | `8px` (`rounded-md`) | `theme-toggle.tsx` `SegmentTrack` | `--radius-md` |
| Track fill / selected fill | `toggle-track` / `toggle-selected` | `theme-toggle.tsx` `segmentClasses` | `--toggle-track`, `--toggle-selected` |
| Segment | `28px` high (`h-7`), `6px` radius | `theme-toggle.tsx` `segmentClasses` | — |
| Selection pill | `28px` high, `6px` radius, `2px` inside the track | `segment-highlight.tsx` `capsulePath`, sized by `theme-toggle.tsx` `highlightFrame` | — |
| Phase-row gap | `4px` | `src/app/globals.css` | `--wd-phase-row-gap` |
| Phase row anchor (home) | absolute, `right: 0`, `bottom: 100%`, `shadow-card` | `theme-toggle.tsx` `ThemeToggle` | `--shadow-card` |
| Compact trigger (<768) | `32 × 32px` (`size-8`), `8px` radius, `toggle-track` fill, `shadow-card` | `theme-toggle.tsx` `ThemeToggle` | `--toggle-track`, `--shadow-card` |
| Menu (<768) | `168px` wide, `4px` padding (`p-1`), `2px` row gap (`gap-0.5`), `12px` radius, `surface-container-low`, `shadow-card`, `z-index: 3`, max-height `calc(100dvh - 4rem)` | `theme-toggle.tsx` `ThemeToggle` | `--surface-container-low`, `--shadow-card` |
| Menu row | `44px` high (`h-11`), `12px` inline padding (`px-3`), `8px` gap, `8px` radius | `theme-toggle.tsx` `ThemeToggle` | `--radius-md` |
| Menu row, phase | `44px` high, `32px` start padding (`pl-8`) | `theme-toggle.tsx` `ThemeToggle` | `--radius-md` |
| Row fill | selected `surface-container-high`; hover `surface-container` | `theme-toggle.tsx` `ThemeToggle` | `--surface-container-high`, `--surface-container` |
| Icons | `16 × 16px`, stroke `1.4` | `theme-toggle.tsx` `GlyphIcon` | — |
| Focus ring | `--focus-ring-w` (paints 2px) `primary`, offset `0` (track) / `2px` (trigger) / `-2px` (rows) | `theme-toggle.tsx` `segmentClasses` | `--primary` |

The `34px` segment is the Figma `104px` track (3 × 33.33px) rounded up so every segment centre lands
on an integer and the `106px` and `140px` tracks right-align (`theme-toggle.tsx` `SEGMENT_WIDTH`).
`34px` also makes the track `2px` wider than the Figma frame; the `2px` inset is what the pill sits in.

## Home cards and top band

| Item | 375 | `md` (768) | `lg` (1024) | `xl` (1280) | Source |
| --- | --- | --- | --- | --- | --- |
| Now-playing card | `160 × 160` | `220 × 220` | `256 × 256` | `275w × 276h` | `src/components/home/now-playing-card.tsx` (`h-(--card-h) w-(--card-w)`); `FRAMES` in `src/lib/home-frames.ts` |
| Featured card / band height | `420px` (no carousel; the phone stack is `--home-stack-h`) | `560px` | `384px` | `416px` | `src/components/home/home-layout.tsx` `HomeLayout` |
| Featured card padding | `20px` (`p-5`) | `32px` (`md:p-8`) | same | same | `src/components/home/home-cards.tsx` `CARD_CLASS` |
| Featured card radius | `12px` (`rounded-lg`) | same | same | same | `home-cards.tsx` `CARD_CLASS` |
| Sliver heights | `72px`, `56px`, `56px` | auto (`md:h-auto`) | auto | auto | `home-cards.tsx` `WORK_SLIVERS`, `WorkSlivers` |
| Nav slot | `64px` | same | same | same | `home-layout.tsx` `HomeLayout` |
| Play card (home) | `849 × 276px` at 1440 | same | same | same | the home `PlayCard` is `flex-1` (`src/components/home/home-cards.tsx` `PlayCard`; cell `min-w-0 flex-1` at `src/components/home/home-layout.tsx` `HomeLayout`), so its width is `1136 − 275 − 12 = 849` at 1440 and the height `276` follows the now-playing card (`src/components/home/now-playing-card.tsx`) |

| Item | Value | Source | Tokens |
| --- | --- | --- | --- |
| Featured card fill | `surface-container-low` | `home-cards.tsx` `ProjectCard` | `--surface-container-low` |
| Sliver fills | `surface-container`; `surface` / `surface-container-high` / `surface-container-highest` in Night | `home-cards.tsx` `WORK_SLIVERS` | surface roles |
| Top band | now-playing card + `12px` gap + play shell at `275 + 12 + 849` in the 1440 frame | `home-layout.tsx` `HomeLayout` | — |
| Empty-work band | `420 / 560 / 384 / 416px` | `home-layout.tsx` `HomeLayout` | — |

### Feature cards (prototype, pf-3x9.44)

Cover media in the home carousel, variant C (bleed). Shipped on `/` in pf-3x9.45 (`src/components/home/feature-cards/feature-cards.css`; the numbers below were measured in the since-removed prototype, pf-3x9.44). Spec: [specs/feature-cards.md](../../specs/feature-cards.md).

| Item | Value | Source |
| --- | --- | --- |
| Main card inset (top, left, right) | `12px` at `md`+, `7px` below 768 (phone stack) | `src/components/home/feature-cards/feature-cards.css` |
| Main card caption strip | `78px` at the bottom, holds the title (`24px`, one line) | `feature-cards.css` (`--fc-b`) |
| Main media radius | `8px` at `md`+, `5px` below 768 (matches the now-playing art, not concentric) | `feature-cards.css` (`--fc-feature-radius`) |
| Non-main (slim, peek) cards | full bleed: inset `0` on all sides, radius `--radius-lg` (12px), no title | `feature-cards.css` |
| Non-main edge treatment | no ring, glow, surface fill or `--shadow-card` hairline; the same properties fade back in on entering main | `feature-cards.css` |
| Face layout | laid out at the wide card width (`100cqw` frame), `object-position: center`, so a peek crops the same composition | `feature-cards.css` |

### Today's painting art card (home)

Layout rules for the art card (`src/components/home/art-card/art-card.css`). Approved 2026-12-05 (pf-ot7).

| Item | Value |
| --- | --- |
| Frame position | Always left of the text, at every card width and aspect ratio |
| DOM order | The painting button comes first, so it takes focus first |
| Frame width | `--art-frame-share = max(40px, min(frame-max, 100cqw - 2*pad - gap - label-min))` |
| Frame max share | `44cqw` below 460px, `42cqw` at 460px and up |
| Label min width | `84px` below 460px, `180px` from 460px, `220px` from 780px |
| Gap | `10px` below 460px, `clamp(20px, 3cqw, 36px)` at 460px and up |
| Label line gap (kicker / title / artist) | `4px` below 460px (kicker and artist hidden), `2px` at 460px and up (was 6px; tightened so the three lines read as one block) |
| Title block → blurb | `12px` at 460px and up (2px label gap + `10px` margin-top on `.art-card-synopsis`) |
| Title clamp | 3 lines below 460px |
| Dialog copy (`.art-dialog-*`) | kicker → title → artist `2px` apart; title block → blurb `24px` (wider than the card's 12px: the dialog copy is larger and needs more air) |
| Artwork | Never cropped or distorted |
| Phone card on `/play/daily-art` (card under 460px, pf-h2p.46) | stacked: painting centred on top, label under it across the card. Padding `16px`, painting to label `20px`. Painting `min(card width, 276px / 34svh high)`; the frame's edge and mount follow that height through `--art-cqh` (the card has no height of its own). Title `--text-lg` 2 lines, artist `--text-sm` 2 lines, synopsis `--text-sm` / 1.6, 5 lines (the rest is in the full view), about 45 characters a line at 390. `daily-painting-embed.css`; `painting-frame.css` `--frame-cqh` |

The home cards in `home-cards.tsx` are empty surfaces. The old title, title clamp and cover fade were
removed.

## Work drawer and carousel

A control's role follows what activating it does, from the same function that does it. In the carousel that is `clickAction` (`carousel-math.ts`): "open" is a link named for the study, "step" is a button named "Show <study>", in every layout. Never key a role or a name to the orientation or breakpoint (pf-3x9.155).

The carousel remembers its position in memory for the life of the document (`sharedOffset` in `src/components/home/carousel/home-carousel.tsx`). The drawer does not remount the homepage (`src/app/(site)/layout.tsx` mounts one `HomeScreen`); the remembered offset is what the other orientation adopts when the window or phone crosses 768, so the same work stays in front. A reload starts from the default card. Nothing is persisted to storage.

| Item | Value | Source | Tokens |
| --- | --- | --- | --- |
| Drawer layer | `fixed`, `inset: 0`, `z-index: 50` | `src/components/work/drawer-shell.css` `.wd-expand-layer` | — |
| Backdrop | `var(--scrim)`: `rgb(8 8 8 / 0.4)`, Night `rgb(0 0 0 / 0.62)` | `drawer-shell.css` | `--scrim` |
| Panel at `md`+ | `--radius-lg` (12px); `shadow-card` + `var(--shadow-ambient-panel)` (`0 30px 70px -30px rgb(0 0 0 / 0.45)`) | `src/components/work/drawer-shell.css` `.wd-reader-panel` | `--shadow-card`, `--shadow-ambient-panel` |
| Panel inset | `0px`; `md` `16px` | `src/app/globals.css` | `--wd-panel-inset` |
| Nav inset | `16px`; `md` `28px` | `globals.css` | `--wd-nav-inset` |
| Nav height | `64px` (`4rem`) | `globals.css` | `--wd-nav-height` |
| Nav → content gap | `24px`; `md` `32px` | `globals.css` | `--wd-nav-content-gap` |
| Column | below 768 `max-width: 582px` (`550px` measure + `2 × 16px` gutters); from 768 the shared 12-column drawer grid (`--wd-grid-w`, 1024px at 1440, + `2 × 16px` gutters; 24px gutter, 63.33px columns at 1440), scaled by `--fit` | `reader.css`; `drawer-grid.md` | `--wd-grid-w`, `--wd-grid-cols`, `--wd-col-gap` |
| Back row | the column's own box (same `max-width`, same centre), no inline padding; top `nav inset + nav height + content gap` (`--nav-top-space`); the reading column below starts with `--wd-intro-gap` (40px; 8px below 768, responsive.md "Phone page header") | `reader.css` | `--wd-nav-inset`, `--wd-nav-height`, `--wd-nav-content-gap`, `--wd-intro-gap` |
| Column padding | inline `16px`, top `--wd-intro-gap` (40px; 52px to first content including the breadcrumb's 12px `--wd-crumb-gap`; 8px and 4px below 768), bottom `64px` | `reader.css` | `--wd-intro-gap`, `--wd-crumb-gap` |
| Body measure | `68ch` | `reader.css` | `--text-base` |
| Header band (`IntroBand`) | title, hairline across 1-12; Type at the start, Year and Client flush right on Next project's edge at every width (kicker label over value). A `PageHeader` underneath; below 768 the shared phone header, facts in one row (responsive.md) | `parts.tsx`, `page-header.tsx`; `reader.css` `.wd-band`, `page-header.css` | `--reader-gap-*` |
| Previous / Next (`ProjectNav`) | one row across 1-12 shared by content, titles on one line, ticking past their share from 768; below it capped at `10ch` (a name over by under the fade's length shows whole) ticking inside that window (still with a `--wd-ticker-fade` (24) fade under reduced motion), half the row per side (pf-h2p.48); hover or focus shows the study's thumbnail (`useHoverThumb`) | `parts.tsx`; `project-nav.css` | `--wd-col-gap` |
| Rail (every width but a phone's) | right margin past column 12: one `--reader-note-gap` (`64px`) past the content, less where the margin is narrower (about `23px` at 768, `37px` at 1023, `64px` from 1024), `width: max-content`, `min-width: 44px`, `z-index: 1`; the reach-to-top control only | `reader.css` | `--wd-rail-display`, `--wd-rail-air` |
| Blur stack | from 768 at the top, height `nav inset + nav height`; on a phone at the foot, `min-height: --nav-bottom-space`; six bands `1/2/4/8/16/32px`; `z-index: 1` | `src/components/work/reader.tsx`; `src/components/work/blur-stack.css` `.wd-blur-stack` | `--wd-nav-inset`, `--wd-nav-height` |
| Blur stack props | `edge="bottom"` sets `data-edge="bottom"` and flips the band masks to build toward the bottom edge (default top); `tint={false}` sets `data-tint="none"` and drops the panel-surface gradient under the bands (the homepage edge bands use it so the glow keeps its colour); `--wd-blur-height` sets the stack height, falling back to `100%` of the containing block | `src/components/work/blur-stack.tsx`; `blur-stack.css` | `--wd-blur-height` |
| Drawer name and first focus | the page's h1, `DRAWER_TITLE_ID`; `PageHeader` carries it by default, `titleId={null}` or another id for a header outside the drawer (pf-h2p.40) | `src/components/work/drawer-title.ts`; `drawer-shell.tsx`; `page-header.tsx` | — |
| Drawer return focus | after the drawer closes, focus returns to the nav item of the section being closed (Work, Play or About; the study card for /work when the nav is off screen), never always Work (pf-3x9.129) and the focus ring shows only if the last input was keyboard navigation (Tab, Enter, Space, arrows, Home/End, PageUp/PageDown); a pointer press, or Esc or modifiers alone, counts as pointer, so a mouse close leaves no ring (PR #78) | `src/components/nav/input-modality.ts` `navigatingByKeyboard`; `src/components/work/drawer-shell.tsx` `DrawerShell` | none |
| Ruler | `18px` wide, `z-index: 2` | `src/components/work/scroll-ruler.css` `--wd-ruler-width`, `.wd-ruler` | — |
| Carousel row height | `560px`; `lg` `384px`; `xl` `416px`; `lg` and `xl` give way down to `260px` on a short window | `--home-band-h` (`src/lib/home-frames.ts`), read by `src/components/home/carousel/home-carousel.css` `.car-row` | — |
| Carousel slots | `444/120/52/52`; `lg` `698/167/77/78`; `xl` `753/180/83/84` | `FRAMES` `band.cols` (`src/lib/home-frames.ts`) | — |
| Carousel gap | `12px` | `home-carousel.css` `.car-guide` | — |
| Carousel unit | `calc((100% - 36px) / (c0 + c1 + c2 + c3))`; `36px` is three `12px` gaps | `home-carousel.css` `--u` | — |
| Card shadow pad | `8px` | `home-carousel.css` `--car-shadow-pad` | — |
| Edge mask | `28px` fade starting `12px` in; mask `24px` larger, at `-12px -12px` | `home-carousel.css` `.car-row[data-stepping]` | — |
| Edge blur | `2.5px` | `src/components/home/carousel/edge-blur.ts` `DEFAULT_BLUR` | — |
| Hover peek | reach `32px` / outside `24px`; reveal `450ms`, retract `350ms`, leave `120ms`; fade `40%` of card (min `8px`); max blur `8px` | `src/components/home/carousel/hover-peek.ts` `DEFAULT_HOVER_PEEK`; `src/components/home/carousel/home-carousel.tsx` `HomeCarousel` | — |
| Hovered slide | `z-index: 2` | `home-carousel.css` `.car-slide:hover` | — |

The `36px` taken off the carousel row is three `12px` gaps (`home-carousel.css` `.car-row`); the edge
mask's `28px` fade starts `12px` in from the row's edge (`.car-row[data-stepping]`). The `60px` frame pad at `xl` is a
term in the nav's top calculation (`nav-dock.css` `.wd-nav-dock`).

## Work index (/work)

The index lives in the drawer panel, under the same nav, in the reader's own column geometry. It is one list of studies: while a row is hovered — or keyboard-focused with no pointer — one 480x360 thumbnail follows or parks, the other rows drop to 40%, and the dividers around the current row fade. There is no grid, no layout switch and no per-row preview.

| Item | Value | Source | Tokens |
| --- | --- | --- | --- |
| Column | `max-width: calc(var(--wd-grid-w) + 96px)` (1120px at 1440); top `--nav-top-space`; inline `32px`, below 768 `--page-gutter` less the rows' own `--wd-row-pad`; bottom `96px` + safe area, or `--nav-bottom-space` when larger | `work-index.css` `.wd-index-column` | `--wd-grid-w`, `--nav-top-space`, `--nav-bottom-space` |
| Filter pill | `32px` high, `9999px` radius, `0 14px` padding (easing to 12px on a phone at 320), `1px` `--outline-variant` border; pressed: `--on-surface` fill and border, `--surface` ink. No icon | `work-index.css` `.wd-work-pill` | `--outline-variant`, `--on-surface`, `--surface`, `--text-sm` |
| Filter pill, hover and state | hover (fine pointer): border `--horizon-ring-accent` (the nav edge hover's phase colour), ink `--on-surface`; a pressed pill takes no tint, its fill and border `color-mix(in oklab, var(--on-surface) 92%, var(--surface))`; colours cross in 160ms `--ease-decelerate`; press `scale(0.97)` in 120ms | `work-index.css` | `--horizon-ring-accent`, `--ease-decelerate`, `--duration-short-4`, `--duration-short-2` |
| Row | 12-column grid: year c1, title + summary c2-10, tag c11-12 right (`c1-10` without a year); `24px` gutter, `18px 16px` padding, `--radius-lg` (12px) corners; hover fill `--surface-container` over 200ms | `work-list.css`, `work-list.tsx`; `drawer-grid.md` | `--wd-grid-cols`, `--wd-col-gap`, `--wd-list-row-pad-y`, `--text-xl`, `--text-sm`, `--surface-container`, `--on-surface-variant` |
| Divider | `1px` `--outline-variant`, `16px` in from the row's text edges; none above the first row; the current row and the row after fade theirs over 200ms | `work-list.css` | `--outline-variant` |
| Row dim | non-current row child `opacity: 0.4`, 200ms with an 80ms grace between rows; the divider stays at full opacity | `work-list.tsx`, `work-list.css` | `--ease-emphasized-decelerate` |
| Thumbnail (shared: /work rows and a study's Previous / Next, `useHoverThumb`) | `480 × 360`, `--radius-lg`, `--shadow-card`, no border; the inner layer enters from `opacity: 0.6` and `scale(0.96)` | `hover-thumb.tsx`, `hover-thumb.css` | `--radius-lg`, `--shadow-card` |
| Thumbnail layer | fixed `inset: 0`, viewport clip only, `z-index: 70` above the nav, `pointer-events: none`, portalled to `<body>`; eases after the cursor, 0.2 of the remaining distance per frame (`FOLLOW_EASE`), one `translate3d` write per frame | `hover-thumb.tsx`, `hover-thumb.css` | none |
| Cursor | always the normal one; the thumbnail sits clear of it (`FOLLOW_OFFSET`) | `hover-thumb.tsx` | none |
| Reduced motion | thumbnail opacity only over 120ms, row dim and divider fades 120ms, no entrance; the thumbnail is placed at once, with no easing | `work-list.css`, `hover-thumb.tsx` | none |
| Touch | no thumbnail | `hover-thumb.css` | none |
| Forced colours | thumbnail gets a `1px CanvasText` border | `hover-thumb.css` | none |

Motion: in `motion.md`, "Work index — hover thumbnail list".

### Ways home

Both sides of the drawer use one `Breadcrumb` (`src/components/work/breadcrumb.tsx`), built from the home nav's items and its shared Glide capsule. It sits at the same rectangle — the top-left of the content area, below the nav, with the first segment on the list's year-column edge — so the control does not move when a study opens or the index comes back. Below 768 a page that draws its own title shows no trail: an index page nothing, a study one "← Work" link (`titled`, below; pf-ay5.34).

| Item | Value | Source | Tokens |
| --- | --- | --- | --- |
| Position | index: first child of the list column (1120px at 1440), with its inline padding; reader: a back row on the reading column's own box (582px below 768; the 1024px grid + gutters from 768), no inline padding, so the 8px wrapper margin + 8px item padding land on column 1; both with the same top clearance | `src/components/work/breadcrumb.css`, `work-index.css`, `reader.css` | `--wd-nav-inset`, `--wd-nav-height`, `--wd-nav-content-gap`, `--reader-gutter` |
| Alignment | wrapper `margin-left: 8px` + item `padding-left: 8px`; the first segment's ink lands on the year column's x | `breadcrumb.css`, `work-list.css` | — |
| Row | `32px` high, no vertical padding; the same row as the nav item | `breadcrumb.css`, `nav-item-class.ts` | — |
| Item | `32px` high, `0 8px` padding, `8px` radius, `16px` / `500` / `on-surface-variant`; hover → `on-surface` (the current segment stays grey) | `nav-item-class.ts`, `nav-items.css` | `--text-base`, `--radius-md`, `--on-surface-variant`, `--on-surface` |
| Current | the `aria-current="page"` segment stays at the links' `500` and keeps Home's `on-surface-variant` ink and is marked only by a `1px` underline in `currentColor`, `4px` below the baseline, with `text-decoration-skip-ink: auto`; it is static, so it stays grey on hover (`.breadcrumb-list [aria-current="page"]:hover`). Links carry no underline | `breadcrumb.css` | `--text-base`, `--on-surface-variant` |
| Hover motion | the nav's `GlideCapsule` unchanged: the same two spring edges, leading/trailing timing and `0.55` `--nav-hover-fill` capsule; focus is the nav item's `2px` `primary` ring at offset `0` | `src/components/home/glide-capsule.tsx`, `nav-items.css` | `--nav-hover-fill`, `--primary` |
| Reduced motion | no capsule travel; the hovered item crossfades the same `--nav-hover-fill` at `0.55` in `120ms` | `nav-items.css` | `--nav-hover-fill`, `--duration-short-2` |
| Separator | `/` at `16px` / `400` in `on-surface-variant` (the resting "Home" ink; `8.59:1` Day / `8.29:1` Night); the items' own `8px` padding leaves the nav's `16px` gap on either side | `breadcrumb.css` | `--text-base`, `--on-surface-variant` |
| Index content | Home / Work (nothing below 768, where the h1 names the page and the dock leads home); Home is a link, Work is static with `aria-current="page"` | `breadcrumb.tsx` | — |
| `titled` | the page draws its own title. Below 768 an index hides the whole trail (`data-phone="none"`) and a study hides all but the section link (`data-phone="back"`), all `display: none`; from 768 nothing changes. Not passed by the canvas | `breadcrumb.tsx`, `breadcrumb.css` | — |
| Phone back link | the same section link, so the same row, 44px target, press and action, plus a left `ArrowIcon` (`arrow-icon.tsx`, shared with "↑ Top") 6px before the label and a read-out-only "Back to". Values in responsive.md "Phone page header" | `breadcrumb.css`, `arrow-icon.tsx` | `--wd-crumb-gap` |
| Reader content | Home / Work / the study title (from 768); the title is static with `aria-current="page"`; past `240px` it becomes the ticker with the `24px` fade on both edges, a title that fits shows no mask | `breadcrumb.tsx`, `breadcrumb.css` | — |
| Index action | Home runs the drawer's `exit` (step-back-or-close, generation + 350ms burst guards); a plain click is prevented, a modified click follows the `/` href | `breadcrumb.tsx`, `drawer-shell.tsx` | — |
| Reader actions | Home closes the whole drawer to `/`; Work runs `stepBack`: history back when the index is the entry behind, else `/work`, with the panel and the list's scroll kept; modified clicks follow the hrefs. A burst of taps is one step back, and its tail does not open the row that lands under the finger ([input-layers.md](./input-layers.md)) | `breadcrumb.tsx`, `use-morph.ts` | — |
| Index entrance | `opacity: 0` while `data-phase="opening"`, then `wd-enter-fade` + `wd-enter-defocus` (800ms, 10px rise, 10px blur) after a 100ms lead; rows follow a 60ms `--work-enter-i` stagger, 6 beats at most (motion-tokens.md "Index entrance"); a phone's shorter values are in motion-tokens.md "Phone entrance". Shared by /work, /play and /design-system; /about arms the same entrance with no lead and no stagger (motion-tokens.md "With-panel entrance") | `work-list.css` | `cubic-bezier(0.25, 0.8, 0.25, 1)` |
| Reader entrance | rides the scroll column's reveal; the component has no animation of its own | `entrance.css`, `reader.css` | — |
| Landmark | `<nav aria-label="Breadcrumb"><ol>`; separators are `aria-hidden`; Home and Work are links, the current segment is not | `breadcrumb.tsx` | — |
| Orb on `/work*` | clicking it runs the drawer close (the dock captures the link) and lands on `/` | `src/components/nav/nav-dock.tsx` | — |
| Orb on `/` | a no-op link: no history entry and no scroll jump | `nav-dock.tsx` | — |

The current segment is marked by an underline, not by weight or colour: it
keeps the links' `font-medium` (`500`) and Home's grey, and gains a `1px`
underline in `currentColor` (`on-surface-variant`) at a `4px` offset, with
`text-decoration-skip-ink: auto` so descenders stay clear. It is static, so it
has no hover response; links carry no underline and keep the glide capsule
hover unchanged. The underline adds no box, so the row stays `32px` and Home
does not move.

The reader's title is the one moving part: past `240px` it is rendered twice and
slides as a seamless ticker with a `24px` fade at both edges (`motion.md`); a
title that fits stays still, and reduced motion keeps one static text with the
right fade.

The index Breadcrumb's Home link is the panel's first focusable from 768: Tab from the focused `Work` title goes to the skip link, then to it. Below 768 it is not drawn, so the page's own first control is (`/work`: the All pill). In the reader the first focusable is Home, or below 768 the back link. The trap (`use-overlay-behaviour.ts`) counts drawn controls only, so it needs no rule for this. The reader keeps its reach-to-top control, the rail's `↑ Top` (not on a phone); only the way back moved.

### List / Grid switch and tile (/work, /play, from 1024)

| Item | Value | Source |
| --- | --- | --- |
| Switch | `32px` tray in `--toggle-track`, `8px` radius, no outline (the theme switch's track), `2px` padding and gap, 16px after the filter pills | `view-switch.css` |
| Option | `12px` inline padding, `--text-sm` 500; selected `--on-surface`; 44px touch target | `view-switch.css` |
| Highlight | the theme picker's raised tile in `--toggle-selected`, 28px high, `6px` radius: [segment-highlight.md](./segment-highlight.md) | `segment-highlight.tsx`, `view-switch.css` |
| Semantics | `role="group"` "View", two buttons with `aria-pressed`, as the filter pills | `view-switch.tsx` |
| Tile | drawer-grid.md, "Index grid view"; opens on hover and keyboard focus: motion.md, "Index pages: focus wall" | `index-grid.css`, `focus-wall.ts` |

## Layering (z-index)

Which layer gets a press or a Tab is [input-layers.md](./input-layers.md); this is only what is painted
over what.

Only the values that are written, and that stack inside one component or page. Page-level overlays (`10` and up)
are in one table, spacing-layout.md "Layer order": pick a new overlay's number there. The ring layers use negative
indices inside an `isolation: isolate` host, so they stay under their own card rather than under the page.

| Layer | z-index | Source |
| --- | --- | --- |
| Ring frame / ring surface | `-2` / `-1` inside the host | `src/components/home/ring-hover.css` `.ring-frame`, `.ring-surface` |
| Nav item (above the glide pill) | `1` | `src/components/home/nav-items.css` `.nav-item` |
| Nav glide pill | `0` | `nav-items.css` `.nav-glide` |
| Blur stack (over reader content, under nav) | `1` | `src/components/work/blur-stack.css` `.wd-blur-stack` |
| Reader rail (every width but a phone's) | `1` | `src/components/work/reader.css` `.wd-rail` |
| Ruler | `2` | `src/components/work/scroll-ruler.css` `.wd-ruler` |
| Overlay scrollbar (over the blur stack) | `3` | `src/components/ui/overlay-scrollbar.css` `.wd-scrollbar` |
| Phone card stack's blur bands | `4` | `src/components/home/carousel/home-carousel.css` `.car-stack-blur` |
| Hovered / focused ring host (card, nav bar) | `1` (transitioned `100ms steps(1)`) | `ring-hover.css` `.ring-host`, `.ring-host:hover`, `.ring-host:focus-visible` |
| Nav raised while the phase row is open | `2` | `src/components/theme/theme-toggle.css` `.ring-host:has()` |
| Theme menu (<768) | `3` | `src/components/theme/theme-toggle.tsx` `ThemeToggle` |
| Hovered / focused carousel slide | `2` | `home-carousel.css` `.car-slide:hover` |
| Carousel peek blur copy | `2` | `home-carousel.css` `.car-peek-blur` |
| View-transition old root | `1` | `src/app/globals.css` `::view-transition-old(root)` |
| Faux-UI cursor / panel (inside the 753 × 416 scene) | `6` / `50` | `src/components/faux-ui/faux-ui.css` `.fu-cursor` |

Reduced motion drops the ring host's raise to `auto` (`ring-hover.css` `.ring-host:hover`); the ring still opens
inside the card's box.

## Tokens each component reads

| Component | Tokens |
| --- | --- |
| Nav | `--surface-container-low`, `--surface-container` (hover fill base, current item), `--on-surface` (hover ink, label hover), `--shadow-card`, `--frame-line`, `--outline-variant`, `--orb-1/2/3`, `--orb-2-at`, `--orb-gradient`, `--radius-md`, `--radius-lg`, `--text-base`, `--primary` (focus) |
| Theme toggle | `--toggle-track`, `--toggle-selected`, `--surface-container-low`, `--surface-container`, `--surface-container-high`, `--on-surface`, `--on-surface-variant`, `--primary`, `--shadow-card`, `--radius-md`, `--radius-lg`, `--text-base`, `--wd-phase-row-gap` |
| Home cards | `--surface-container-low`, `--surface-container`, `--surface-container-high`, `--surface-container-highest`, `--radius-md`, `--radius-lg`, `--shadow-card`, `--frame-line`, `--card-w`, `--card-h` |
| Work drawer and carousel | `--surface-container-low`, `--surface-container-highest`, `--shadow-card`, `--shadow-ambient-panel`, `--frame-line`, `--outline-variant`, `--primary`, `--radius-lg`, `--text-xs` … `--text-xl`, `--title-fluid`, `--wd-panel-inset`, `--wd-nav-inset`, `--wd-nav-height`, `--wd-nav-content-gap` |

### Inline text links in the about copy

A link opens letter by letter under the mouse and pushes its line aside. Motion, values and fallbacks:
[motion.md](./motion.md), "About links". It replaced the highlight pill. Case-study `.wd-link` is unchanged.

| State | Text | Underline |
| --- | --- | --- |
| Rest | `--on-surface-variant` | `--outline`, `from-font` thick, 2px below, skips descenders |
| Mouse over | `--on-surface`, 1.35x at weight 500 where the line has room | fades out |
| Mouse over, where nothing grows (reduced motion, forced colours) | `--on-surface`; the system's link colour in forced colours | `--on-surface` |
| `:focus-visible` | `--on-surface` | `--on-surface`, plus a `--focus-ring-w` `--primary` ring, 2px off |

- **Add a link:** put `<a className="wd-link">` in an `EvenRag` paragraph of the About copy (`CompanyLink` in
  `page.tsx` for one that opens a new tab). Nothing else: `LinkSwell`, around the copy in `about-reader.tsx`, finds it.
- **Make sure it opens fully:** on a nearly full line a link opens to less than 1.35x. To send it to the next line at
  rest instead, wrap the link and the punctuation joined to it in `LinkRoom`, with the link's own words as `text`:
  `<LinkRoom text={EMAIL}><a …>{EMAIL}</a>.</LinkRoom>`. The browser breaks the line itself, from the first paint, and
  `EvenRag` counts the same room. The wrapped words never break, so keep it to a short name. It can add a line to the
  paragraph, so it is opt-in; only the email uses it.
- **Use it in other copy:** wrap the block in `<LinkSwell links="…">`, inside a positioned parent that scrolls with it
  and sets the five `--link-swell-*` variables (listed in `link-swell.css`; `.about-copy` in `about-reader.css` is the
  pattern). The real links and their copies read the same variables, so the swap cannot be seen.
