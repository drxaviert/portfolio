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
| wider than tall and at most 500 tall | a landscape phone: the page scrolls, the home nav is pinned | same as its width |

Compositions use `--fit` zoom; reading pages below 768 use clamp and reflow. There are no other
breakpoints, so a live resize never lands on an unhandled width.

## The shared rules

| Rule | What it does | Source |
| --- | --- | --- |
| `body { overflow-wrap: break-word }` | breaks only a word that would overflow (a URL, a long compound); ordinary text wraps as before. Inherited by every page | `globals.css`, `@layer base` |
| `:where(h1-h6, p, dt, dd, figcaption, blockquote) { min-width: 0 }` | a text block inside a flex or grid row can shrink below its longest word, so the break above can happen there (the default `min-width: auto` widened the row instead) | `globals.css`, `@layer base` |
| `:where(h1-h4) { text-wrap: balance }`, `:where(p, li, dd, figcaption, blockquote) { text-wrap: pretty }` | balanced headings, no lone last word. Zero specificity: a component's own `text-wrap` wins | `globals.css`, `@layer base` |
| `--title-fluid: clamp(1.75rem, 0.15rem + 8vw, 2rem)` below 768 | the display title (`text-title-fluid`: case study, Play, messages) is 32px from 370px up and eases to 28px at 320. 2.5rem from 768 | `globals.css` `:root` |
| `--safe-top/right/bottom/left` | `env(safe-area-inset-*, 0px)`; non-zero only with `viewport-fit=cover` (set in `layout.tsx`) on a notched phone | `globals.css` `:root` |
| `--page-gutter: max(16px, --safe-left, --safe-right)` | where text starts on every phone page. Equal both sides, so the column stays centred with a notch in landscape. `--reader-gutter` is this token | `globals.css` `:root` |
| `.touch-hit` | on a coarse pointer a control under 44px gets an invisible 44px `::after` target, centred; nothing moves | `globals.css` |
| `:where(button, [role=button], summary)` and `.nav-item`, `.nav-glyph` | `user-select: none` and no long-press callout on controls; prose and prose links stay selectable | `globals.css`, `nav-items.css` |

## Phone gutters, page by page

All text starts 16px (`--page-gutter`) from the edge below 768:

- Reader (case studies, Play studies, About): the column pads by `--reader-gutter`.
- Index pages (`/work`, `/play`): the column pads by `--page-gutter - --wd-row-pad`, and each row's
  own 16px inset puts the text on the same line (`work-index.css`). It was 48px before.
- Design system: no rows, so `.ds-layout` takes the row inset itself (`design-system.css`).
- Work Playground viewer: an opened tile is the viewport less 16px a side (`FIT.phoneGutter`,
  `transition.ts`, the one number the canvas flight and the DOM frame share); 88% of it from 768.
- Home: the frame pads by 16px plus the safe areas (`globals.css`, `[data-home-frame]` below 768);
  the stack length (`--home-stack-h`, `home-frames.ts`) reserves the same.
- Messages (404, error): the message column's own 16px.

## Long content

| Element | Long content | Source |
| --- | --- | --- |
| Breadcrumb title | the item shrinks to the room left in the row (at most 240px); past that it becomes the existing ticker | `breadcrumb.css` |
| Home card title | wraps to a second line; the caption strip grows one line for that card only (`data-fc-lines`, measured by `Face`) | `feature-cards.css`, `face.tsx` |
| `/work` filter pills | wrap to a second line, left on the text line | `work-index.css` |
| Headings, prose, captions, definition values | wrap; long words break | the shared rules |
| Code blocks, the design-system TOC strip | scroll sideways inside their own box (intentional) | `reader.css`, `design-system.css` |

## Phone home

- The nav dock's place below 768 is computed in CSS from the stack's own numbers (16px + safe area,
  centring slack, `--home-stack-h`, 12px gap), so it paints in place before JS (`nav-dock.css`).
  NavDock only corrects drift.
- Landscape phone (`(orientation: landscape) and (max-height: 500px)`): the home dock is
  `position: fixed`, 12px above the bottom edge and the home indicator, on the cards' column. The
  in-flow nav slot keeps the last cards clear of it at the end of the scroll.
- Swipe (decision, Dat 2026-12-21, pf-h2p.32.8): the portrait stack steps on up/down only and leaves
  sideways drags to the browser (`touch-action: pan-x pinch-zoom`). The landscape row steps on a
  sideways touch swipe (left forward, right back) and leaves vertical drags to the page
  (`pan-y pinch-zoom`). Mouse drags on the desktop row do nothing (`carousel-swipe.ts`).
- A tap that lands while a step or a spring-back is running only catches it: nothing opens
  (`home-carousel.tsx` `onActivate`).
- Hidden band images load lazily (never fetched while `display: none`); stack posters load only for
  cards near the visible slots (`band-image-loading.tsx`, `posterNear` in `face.tsx`).
- `theme-color` follows the site phase, not the OS scheme (`THEME_COLOR`, `theme.ts`).

## How a new page opts in

1. Put text in normal flow: headings, `p`, lists. The shared rules apply with no class.
2. Below 768, pad the column with `var(--page-gutter)` (or, if it has 16px rows, the difference).
3. Display title: `text-title-fluid`. Never a fixed px title size.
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
| `touch-action: none` on a surface with one gesture axis | `pan-x` / `pan-y` for the other axis | the browser keeps the axis you do not use |

## Known gaps

- Real iOS/Android not tested: safe areas (simulated by overriding `--safe-*`), sticky hover,
  toolbar `dvh`, long-press callout and theme-color were checked in Chromium emulation only.
- Landscape small text: kickers and the art/now-playing card paint at about 10.7px (12px x the 0.89
  `--fit-min` floor, a recorded decision).
- Nav labels truncate at 320 with a 125% browser font (the designed ellipsis fallback).
