# Responsive and phone layout (pf-h2p.32, 2026-12-21)

## Intent

Every page works on a phone from 320px up, in landscape, and while the window is dragged. Text never
runs out of its box: long titles wrap (or, where a design decision says so, tick), long words and URLs
break, and nothing pushes a page sideways. The behaviour comes from a few shared rules, so a new page
gets it without writing any.

## Mental model

| Width | Layout | Scaling |
| --- | --- | --- |
| below 768 (`mq.belowMd`) | reflow: one column on the phone gutter | type is rem; display titles clamp (below) |
| 768 and up | the composition: home frames, the 1440 drawer | `--home-fit` / `--fit` zoom ([fit-scale.md](./fit-scale.md)) |
| wider than tall and at most 500 tall | a landscape phone: the page scrolls, the nav is the phone dock | same as its width |

Compositions use `--fit` zoom; reading pages below 768 use clamp and reflow. There are no other
breakpoints, so a live resize never lands on an unhandled width.

## The shared rules

| Rule | What it does | Source |
| --- | --- | --- |
| `body { overflow-wrap: break-word }` | breaks only a word that would overflow (a URL, a long compound); ordinary text wraps as before. Inherited by every page | `globals.css`, `@layer base` |
| `:where(h1-h6, p, dt, dd, figcaption, blockquote) { min-width: 0 }` | a text block inside a flex or grid row can shrink below its longest word, so the break above can happen there (the default `min-width: auto` widened the row instead) | `globals.css`, `@layer base` |
| `:where(h1-h4) { text-wrap: balance }`, `:where(p, li, dd, figcaption, blockquote) { text-wrap: pretty }` | balanced headings, no lone last word. Zero specificity: a component's own `text-wrap` wins | `globals.css`, `@layer base` |
| `--title-fluid: clamp(1.75rem, 0.15rem + 8vw, 2rem)` below 768 | the one page title (`text-title-fluid`, drawn by `PageHeader`) is 32px from 370px up and eases to 28px at 320. 2.5rem from 768 | `globals.css` `:root` |
| `--safe-top/right/bottom/left` | `env(safe-area-inset-*, 0px)`; non-zero only with `viewport-fit=cover` (set in `layout.tsx`) on a notched phone | `globals.css` `:root` |
| `--page-gutter: max(16px, --safe-left, --safe-right)` | where text starts on every phone page. Equal both sides, so the column stays centred with a notch in landscape. `--reader-gutter` is this token | `globals.css` `:root` |
| `.touch-hit` | on a coarse pointer a control under 44px gets an invisible 44px `::after` target, centred; nothing moves | `globals.css` |
| `.segment-coarse-hit-area` | theme segments on a coarse pointer: 44 painted px tall (`44px / --fit-min`), end segments also 44 wide, middle ones 34 design px (their pitch). 4px of the reach towards the Day phase row, the rest away from it | `theme-toggle.css`, `nav-dock.css` |
| `:where(button, [role=button], summary)` and `.nav-item` | `user-select: none` and no long-press callout on controls; prose and prose links stay selectable | `globals.css`, `nav-items.css` |

## Nav position (pf-h2p.36)

The nav has two layouts and one condition. No page knows which one it is in.

| Condition (`breakpoints.ts`) | Nav | Source |
| --- | --- | --- |
| `mq.phoneNav`: below 768, or a landscape phone | one bottom dock on **every** page, 404 included: same box in both dock states, so a navigation cannot move it | `nav-dock.css` |
| `mq.topNav`: everything else (the exact complement) | home: the slot in the composition. Drawer: the panel's top row. Message screens: none | `home-frames.ts`, `nav-dock.css` |

The dock sits 16px above the bottom edge and the home indicator. On its side it is 12px, or 8px inside
the inset sheet from 768 (22px at 844). Below 768 it takes the phone gutter; above, the home column.

**What a page reads** (`globals.css`, `:root`; both conditions set all three):

| Token | Meaning | Use it for |
| --- | --- | --- |
| `--nav-top-space` | where content starts | a page's top padding |
| `--nav-top-clear` | bottom edge of a nav at the top | `top` of a sticky header |
| `--nav-bottom-space` | clears the dock, 24px gap included; 0 with the nav on top | the least bottom padding, `scroll-padding-bottom`, anything pinned to the foot |

They count from the drawer panel's edges, in its zoomed px. Outside the panel (a message screen, a
fixed layer) add `--wd-panel-inset`.

**A new page:** `padding-top: var(--nav-top-space)`, `padding-bottom: max(<your foot>, var(--nav-bottom-space))`,
and `scroll-padding-bottom: var(--nav-bottom-space)` on its scroll box. If it brings its own scroll box, add
that box to `pageScroller` (`nav-autohide.ts`) or the landscape nav will not hide on it.

**Auto-hide, landscape phone only** (`nav-autohide.ts`): hides after 24px down, shows after 12px up, both
counted from the last turning point. Always shown within 8px of either end (rubber band included), on a
page with under 120px of scroll, on arrival at a page, on keyboard focus, and while the theme row or menu
is open or the head is out of its slot. JS only sets `data-nav-hidden` on `<html>`; the look and the landscape
scope are CSS. An open Work Playground tile hides it the same way. Motion: motion.md, "Landscape nav auto-hide".

## Phone gutters, page by page

All text starts 16px (`--page-gutter`) from the edge below 768:

- Reader (case studies, Play studies, About): the column pads by `--reader-gutter`.
- Index pages (`/work`, `/play`): the column pads by `--page-gutter - --wd-row-pad`, and each row's
  own 16px inset puts the text on the same line (`work-index.css`). It was 48px before.
- Design system: no rows, so `.ds-layout` takes the row inset itself (`design-system.css`).
- Work Playground viewer: an opened tile is the viewport less the gutter a side, and 88% of the panel from 768 (never
  narrower than just below it). Its height is what is free between the breadcrumb pill and the caption, or the nav and the
  caption from 768: the room every lightbox uses (`lightbox/area.css`, [lightbox-switch.md](./lightbox-switch.md)).
- Home: the frame pads by 16px plus the safe areas (`globals.css`, `[data-home-frame]` below 768);
  the stack length (`--home-stack-h`, `home-frames.ts`) reserves the same.
- Messages (404, error): the message column's own 16px.

## Phone page header (pf-h2p.35, pf-ay5.34)

Every page with a title opens the same way below 768, from two shared pieces:

1. `<Breadcrumb titled />` (`breadcrumb.tsx`): **no trail**. An index or section page (`/work`, `/play`,
   `/about`, the design system) shows nothing: its h1 names it and the bottom dock leads everywhere else. A study
   keeps one link to its section, "← Work" or "← Play". The full trail returns at 768.
2. `<PageHeader title meta />` (`src/components/work/page-header.tsx`, `page-header.css`): the page's
   one h1, then an optional row of facts.

A study's facts (pf-h2p.48): Type stays at the start, Year and Client sit at the end with right-aligned
labels and values, on the edge of the footer's Next project. One rule serves both (`project-nav.css`), at every width. A fact too long for its
space ticks on one line (the shared `Ticker`, `motion.md`); under reduced motion it wraps.

| Part | Value | Source |
| --- | --- | --- |
| Title | `text-title-fluid`: 32px, 28px at 320; 1.25; weight 600; `--title-fluid-tracking` -0.02em (-0.01em from 768) | `globals.css` |
| Title, `/about` | `--text-title-xs` 28px at every phone width, on its own 1.1 leading (30.8px); same weight and tracking. Line 2 has about 6px to spare at 360, so a wider setting takes a fourth line | `about-reader.css` `.about-header`, `.about-lead` |
| Screen top to title, index page | 24px + safe top: `--nav-top-space` 16 + `--wd-intro-gap` 8 | `globals.css` "The phone page header" |
| Screen top to title, `/about` | 48px + safe top: 16 + `--wd-intro-gap` re-set to `--gap-section` 32 | `about-reader.css` |
| Screen top to title, study | 60px + safe top: 16 + the 32px back row + `--wd-crumb-gap` 4 + `--wd-intro-gap` 8 (12 under the row) | the same |
| Back link | the trail's own section link: the nav item's 16px / 500 `on-surface-variant`, a 32px row with the 44px target, the "↑ Top" arrow turned left, 6px to the label. The arrow's ink starts on the title's left edge. No fill at rest | `breadcrumb.css`, `arrow-icon.tsx` |
| Title to facts | 16px; label to value 4px | `page-header.css` |
| Header to content | `--gap-section`, 32px, on every page but `/about`: `--page-header-gap` re-set to `--gap-figure`, 24px from the last baseline to the portrait | `page-header.css` `.wd-page-header`; `about-reader.css` |
| Facts | one row, never stacked. Type and Year hug their text (at most 36%); the last cell takes the rest and is the one that wraps. Gap 24px, down to 12px on a narrow row. A study differs: every cell hugs its own text (label or value, the wider), gap 24px, 16 at 320, at every width (`project-nav.css`) | `page-header.css` `.wd-cells` |

- **Counted to the capitals.** Those distances are to the top of the title's capitals, not its line box: the
  header's first line (title, or the 404's kicker) gives up the air above them, `--cap-air` = `0.5lh - 0.3165em`,
  from Work Sans's metrics. It follows any size, leading or browser font size.
- **`/about` is a title and its picture** (pf-ay5.37). Its title introduces the portrait, so there is twice the space
  above it as below: 48 and 24. The gap below counts from the last baseline (`--baseline-air` = `0.5lh - 0.3435em`,
  the twin of `--cap-air`), so it is also the one you see. The title is a sentence, so it is 28px
  (`--title-fluid` re-set to `--text-title-xs`): three lines from 360 up, where 32px took four at 360 and 390. Check
  360 first: Dat's phone appears to have a 360px viewport (inferred from a screenshot). A page that opens on a list or a study's facts keeps 24 and 32.
- **CSS only.** The markup is the same at every width (`data-phone` on `.wd-breadcrumb`), so the server's first
  paint is right, nothing shifts on hydration and a live resize across 768 just switches. What is hidden is
  `display: none`: not a tab stop, not read out. The back link is read as "Back to Work".
- **A phone on its side keeps the breadcrumb from 768** (844x390), though its nav is the bottom dock. There the page is
  the desktop composition: `/work` and `/play` draw no title, so the trail is the only thing that names the page.
  The switch is therefore the width (`mq.belowMd`), not `mq.phoneNav`. A landscape phone under 768 (667x375)
  gets the phone header.
- A fact with no value drops its cell and the others close up; no facts, no row.
- Who uses it: case studies and Play studies (`IntroBand`), `/work` and `/play` (`hiddenFromMd`: drawn on
  phones, read out only from 768), `/about`, the design system, 404 and error (`MessageScreen`,
  which has no breadcrumb at any width).
- On `/work` the filter pills come after the title and belong to the list: 32px under the title, 24px
  (`--gap-figure`) above the first row's text (`work-index.css`).
- Who does not: the canvas draws no title, so its trail keeps its last segment.
- From 768 each page still places the same markup on its own desktop grid.

New page: `<Breadcrumb section titled />`, then `<PageHeader title meta />`. Pass text, never a
size or a margin: a page never sets its own distance from the top. The title names the drawer and takes focus with no id to pass (`specs/work-drawer.md`,
"Name and focus"). If the first block has space of its own above it (an index row's padding), cancel it
there, as `.wd-index-header ~ .wd-work-group` does; never change the header's gap.

## Long content

| Element | Long content | Source |
| --- | --- | --- |
| Breadcrumb title (from 768, and the canvas) | the item shrinks to the room left in the row (at most 240px); past that it becomes the existing ticker | `breadcrumb.css` |
| Home card title | wraps to a second line; the caption strip grows one line for that card only (`data-fc-lines`, measured by `Face`) | `feature-cards.css`, `face.tsx` |
| `/work` filter pills | one line from 320 (side padding 14 to 12px, gap 8 to 6px between 360 and 320); longer labels or a 125% font wrap to a second line, left on the text line, 12px apart so the 44px targets never overlap | `work-index.css` |
| Page header facts | the last cell wraps to 2-3 lines beside the others; the row never breaks up | `page-header.css` |
| Index rows (`/work`, `/play`) | title wraps in full, summary clamps at 2 lines; the year is a meta line above, never a column | `index-row.tsx`, `work-list.css` |
| Headings, prose, captions, definition values | wrap; long words break | the shared rules |
| Code blocks, the design-system TOC strip | scroll sideways inside their own box (intentional) | `reader.css`, `design-system.css` |

## Phone home

- The nav is the phone dock ("Nav position" above). It is placed by CSS alone, so it paints in place
  before JS. On a screen over ~1008 tall the stack stops growing and the column centres;
  `--nav-dock-slack` lifts the dock with it, on every page.
- Landscape phone: the in-flow nav slot keeps the last cards clear of the dock at the end of the scroll.
- Swipe (decision, Dat 2026-12-21, pf-h2p.32.8): the portrait stack steps on up/down only and leaves
  sideways drags to the browser (`touch-action: pan-x pinch-zoom`). The landscape row steps on a
  sideways touch swipe (left forward, right back) and leaves vertical drags to the page
  (`pan-y pinch-zoom`). Mouse drags on the desktop row do nothing (`carousel-swipe.ts`).
- A tap that lands while a step or a spring-back is running only catches it: nothing opens
  (`home-carousel.tsx` `onActivate`).
- Hidden band images load lazily (never fetched while `display: none`); stack posters load only for
  cards near the visible slots (`band-image-loading.tsx`; `posterNear` in `face.tsx`).
- `theme-color` follows the site phase, not the OS scheme (`THEME_COLOR`, `theme.ts`).

## How a new page opts in

1. Put text in normal flow: headings, `p`, lists. The shared rules apply with no class.
2. Below 768, pad the column with `var(--page-gutter)` (or, if it has 16px rows, the difference).
3. Title: `PageHeader` with a `titled` breadcrumb (above). Never a page-private title size.
4. A control under 44px: add `touch-hit` (or its own `::before`/`::after` hit area).
5. A sideways scroller (code, chips): `overflow-x: auto` on that box only.
6. Check it: no horizontal overflow at 320, 360, 375, 390, 430 and 844x390, with a 70-character word
   and a long URL in its headings and paragraphs.

## Avoid / Prefer

| Avoid | Prefer | Why |
| --- | --- | --- |
| `white-space: nowrap` on a title | wrap, or a design-decided ticker | a fixed-width title overflows a phone |
| `-webkit-line-clamp: 1` on a card title | 2 lines and room for them | an ellipsis hides the name of the work |
| a private `padding: 0 16px` on a phone page | `var(--page-gutter)` | the notch inset and the shared line come for free |
| `width: 240px` on a row item | `max-width` plus `min-width: 0` in a shrinking flex row | a fixed box cannot give way |
| a page padding from `--wd-nav-inset` / `--wd-nav-height` | `--nav-top-space`, `--nav-bottom-space` | the nav is not at the top on a phone |
| `touch-action: none` on a surface with one gesture axis | `pan-x` / `pan-y` for the other axis | the browser keeps the axis you do not use |

## Known gaps

- Real iOS/Android not tested: safe areas (simulated by overriding `--safe-*`), sticky hover,
  toolbar `dvh`, long-press callout and theme-color were checked in Chromium emulation only.
- Landscape auto-hide on real iOS (toolbar collapse, momentum bounce) is unverified; the logic clamps
  overscroll and ignores height-only resizes.
- Playground, landscape: an open tile runs under the breadcrumb pill (about 30px) and the caption.
- Landscape small text: 12px labels on fit surfaces now paint at 12px (the 12px label floor,
  fit-scale.md); 14px and larger text still paints at size x the 0.89 `--fit-min` floor.
- Nav labels truncate at 320 with a 125% browser font (the designed ellipsis fallback).

## Skip link

The first tab stop on every public route is "Skip to navigation" (`src/components/nav/skip-link.tsx`,
pf-h2p.60): the nav comes after the page in the DOM and is painted at the top. It shows only while
focused and moves focus to the dock's logo, leaving the URL alone. An overlay's focus trap counts it
first (skip link, panel, nav), and the first Tab after a landing goes to it. Message screens have no
nav from 768 and hide it. A new trap must include `[data-skip-link]`.
