# Typography — as built (2026-11-18)

## Intent

One family, a short size scale and three weights. Type carries hierarchy through size and weight
alone, so a page stays calm when the colours change under it. We add a step only when live UI already
runs at that size.

## Mental model

| Question | Answer | Token or rule |
| --- | --- | --- |
| Which family? | Work Sans, everywhere | `--font-sans` stack, `--font-work-sans` |
| Which size? | A named step | `--text-xs` to `--text-4xl`, plus `--text-title` and `--text-title-sm` |
| Which weight? | 400, 500 or 600 | `font-normal`, `font-medium`, `font-semibold` |
| Which leading? | Unitless, from the shared tokens | `--leading-display` 1.25 for titles, `--leading-display-sm` 1.3 for 18-24px titles, `--leading-prose` 1.7 for reading copy, `--leading-caption` 1.42 for captions and notes; UI chrome sets its own |
| Smaller than 12px? | No; 12px is the floor, painted: fit surfaces divide the token by their fit ([fit-scale.md](fit-scale.md#the-12px-label-floor-pf-h2p72)) | `--text-xs` |

## How the scale works

Sizes are rem tokens declared in `@theme` in `src/app/globals.css`, so Tailwind's `text-*` utilities
read them. The scale is not geometric: it has `--text-xs-plus` (13px) because live chrome already ran
at 13px and we recorded it as a step rather than snapping it to 12 or 14. The two title steps carry
their own leading (`--leading-display`, `1.25`) and tracking (`-0.01em`) through `--text-title--line-height` and
`--text-title--letter-spacing`. Source columns name the file; find a token with
`rg -n "<token>:" src/app/globals.css`.

## Families

| Family | Definition | Where | Consumers |
| --- | --- | --- | --- |
| Work Sans | `next/font/google`, subset `latin`, styles `normal` + `italic`, `display: "swap"`, variable `--font-work-sans` | `src/app/layout.tsx` | the whole app; `<html class={workSans.variable}>` at `layout.tsx` |
| Sans stack | `var(--font-work-sans), ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"` | `src/app/globals.css` (`--font-sans` in `@theme inline`) | default via Tailwind's `font-sans`; `body` inherits |
| Mono stack | `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` | `src/components/work/reader.css` | `.wd-code`, `.wd-pre`, `.wd-brief pre` |

`body` sets `font-synthesis: none` and `-webkit-font-smoothing: antialiased` /
`-moz-osx-font-smoothing: grayscale` (`src/app/globals.css` `body`).

## Scale

Defined in `@theme` (`src/app/globals.css` `@theme static`); Tailwind's `text-*` utilities read these names.

**Units: rem, on purpose.** Every size token is in `rem` (`--text-xs: 0.75rem` ... `--text-4xl: 2.25rem`).
The px figures in the table are the values at the default 16px root only. Dat chose to keep rem on
2026-11-28 (pf-5lp.15.4), accepting that a user who raises the browser's default font size scales the
type: an intentional accessibility deviation from "pixel-identical to the Figma frames". Do not
convert a token to px to "match Figma". Canvas-px type (faux-UI, the art
card's container-query text) is the one exception, listed below.

| Token | Value | Line-height | Letter-spacing | Source | Consumers |
| --- | --- | --- | --- | --- | --- |
| `--text-xs` | `0.75rem` (12px) | inherited / set per use | — | `globals.css` | reader rail, captions, margin notes, table head, tooltips (`text-xs`), ruler card, step chips |
| `--text-xs-plus` | `0.8125rem` (13px) | per use | — | `globals.css` | canvas hover tag (`src/components/canvas/infinite-canvas.css`), canvas empty state, focus-viewer caption (`src/components/canvas/focus-viewer.css`). Live chrome is 13px, not 12 or 14, so it has its own step rather than being snapped |
| `--text-sm` | `0.875rem` (14px) | inherited | — | `globals.css` | reader code, pre, table |
| `--text-base` | `1rem` (16px) | inherited | — | `globals.css` | nav labels (`text-base`), theme menu rows, next-link |
| `--text-body` | `1rem` (16px) | `--leading-prose` 1.7 | — | `@theme static` | **body copy, every page and width** (`text-body`): reader paragraphs, lists and meta values, About bio and long story, section-panel, message-screen and design-system prose. No page sets its own body size (pf-h2p.35; About's 14px phone override is gone) |
| `--text-lg` | `1.125rem` (18px) | inherited | — | `globals.css` | reader `h2` below 768, the daily painting's title on a phone (`art-card.css`, `daily-painting-embed.css`) |
| `--text-xl` | `1.25rem` (20px) | inherited | — | `globals.css` | index row title on `/work` and `/play` (`work-list.css` `.wd-work-title`), 1.3, weight 500 |
| `--text-2xl` | `1.5rem` (24px) | inherited | — | `globals.css` | home card titles (`feature-cards.css`), art dialog title (`src/components/home/art-card/art-card.css`); dev pages |
| `--text-3xl` | `1.875rem` (30px) | inherited | — | `globals.css` | no shipped consumer found |
| `--text-4xl` | `2.25rem` (36px) | inherited | — | `globals.css` | no shipped consumer found |
| `--text-title` | `2.5rem` (40px) | `1.25` | `-0.01em` | `globals.css` | no shipped consumer; page titles use `text-title-fluid`, which reaches the same 2.5rem from 768 |
| `--text-title-sm` | `2rem` (32px) | `1.25` | `-0.01em` | `globals.css` | the About title from 768 (`about-reader.css` `.about-lead`) |
| `--text-title-xs` | `1.75rem` (28px) | `1.1` | from `text-title-fluid`, -0.02em | `globals.css` `@theme static` | the About title below 768, a sentence rather than a name (`about-reader.css` `.about-header`) |

Every page title, the case study, Play, the index pages, messages, is `text-title-fluid` (`page-header.tsx`): size
`--title-fluid`, leading `--leading-display`, tracking `--title-fluid-tracking`. The home cards' titles
(`feature-cards.css` `.fc-title`) are `--text-2xl` on `--leading-display`, -0.01em, 600.

Display steps are documented in place as Figma 40/44 at ≥768 and 32/35.2 at 375
(comment at `src/app/globals.css`): those frames drew 1.1 (44 and 35.2); the site now leads them at `--leading-display` 1.25 (50 and 40).

## Weights in use

| Weight | Where | Source |
| --- | --- | --- |
| 400 (default) | body copy, nav labels' inherited weight is overridden, most reader text | `src/app/globals.css` `@layer base` |
| 500 | nav labels, theme menu rows, reader kicker, table head, tooltips (`font-medium`) | `src/components/home/nav-items.tsx`, `src/components/theme/theme-toggle.tsx` `ThemeToggle`, `src/components/work/reader.css` `.wd-kicker`, `.wd-table thead th` |
| 600 | home card title, reader `h2` below 768, reader `strong`, ruler card title, message-screen `h1` (`font-semibold`), About lead | `src/components/home/home-cards.tsx`, `src/components/work/reader.css`, `.wd-projlink-link`, `src/components/work/scroll-ruler.css` `.wd-ruler-card-inner` |
| 700 | the About title below 768 only (`--text-title-xs--font-weight`); 600 from 768 | `src/components/about/about-reader.css` `.about-lead` |

That title is the only 700 (pf-ay5.37). Work Sans loads as one variable file, 100 to 900, so no weight adds a download.

## Line-heights

| Value | Where | Source |
| --- | --- | --- |
| `--leading-display` (1.25) | title tokens, home card titles and `text-title-fluid` (case study, Play and message-screen titles; size `--title-fluid`: `clamp(1.75rem, 0.15rem + 8vw, 2rem)` below 768, 32px from 370px up, 2.5rem from 768; responsive.md) | `src/app/globals.css` |
| `--leading-display-sm` (1.3) | small titles, 18-24px: art dialog title, reader `h2` below 768, work-list title | `art-card.css`, `reader.css`, `work-list.css` |
| `--leading-caption` (1.42) | captions and small notes: reader rail, captions, margin notes, notes list, focus-viewer caption, art dialog day note, ruler card body, a phone index row's year | `reader.css`, `focus-viewer.css`, `art-card.css`, `scroll-ruler.css`, `work-list.css` |
| `--leading-prose` (1.7) | reader paragraphs, subtitle, lists, quotes; work-list summary; art dialog synopsis and note; credit block; message-screen, section-panel and design-system prose (`leading-prose`) | `reader.css`, `work-list.css`, `art-card.css` |
| `5` (= `1.25rem` on `text-base`) | nav labels, theme menu rows (`leading-5`) | `src/components/home/nav-item-class.ts` `NAV_ITEM_CLASS`; `src/components/theme/theme-toggle.tsx` `ThemeToggle` |
| `--text-title-xs--line-height` (1.1) | the About title below 768: a three-line sentence, where 1.25 and 1.15 read too loose (pf-ay5.37) | `about-reader.css` `.about-lead` |
| `1.15` | faux-UI headline | `src/components/faux-ui/faux-ui.css` `.fu-phone__title` |
| `1.2` | art card kicker, title and artist lines | `src/components/home/art-card/art-card.css` |
| `1.3` | faux-UI small line | `src/components/faux-ui/faux-ui.css` `.fu-shot` |
| `1.35` | ruler card title | `src/components/work/scroll-ruler.css` `.wd-ruler-card-title` |
| `1.4` | reader next-link | `src/components/work/reader.css` `.wd-projlink-link` |
| `1.4` / `1.45` | single-line and short UI metadata (list year and role, grid labels, bar pill, art dialog artist and facts, art card lines) | `work-list.css`, `drawer-grid.css`, `canvas-reader.css`, `art-card.css` |
| `1.5` | intro meta, tables, About toggle, canvas hover tag | `reader.css`, `design-system.css`, `read-more.css`, `infinite-canvas.css` |
| `1.6` | reader `pre` | `src/components/work/reader.css` `.wd-brief pre` |
| `0` | footnote reference (superscript) | `src/components/work/reader.css` `.wd-fnref` |

All leading is unitless except `leading-5`, so a size change and its line can move independently.

## Letter-spacing

| Value | Where | Source |
| --- | --- | --- |
| `-0.02em` below 768, `-0.01em` from 768 (`--title-fluid-tracking`) | the page title, `text-title-fluid` | `src/app/globals.css` `:root` |
| `-0.01em` | `--text-title`, `--text-title-sm` | `src/app/globals.css` |
| `0.12em` (`--tracking-label`) | art card and art dialog uppercase labels | token at `src/app/globals.css`; used at `src/components/home/art-card/art-card.css` |
| `-0.02em` | art dialog title | `src/components/home/art-card/art-card.css` `.art-dialog-title` |
| `0.09em` | reader kicker (`.wd-kicker`), uppercase; in the phone's Previous / Next row it gives way first, `clamp(0em, (100vw - 18rem) / 32, 0.09em)` | `src/components/work/reader.css`; `project-nav.css` |
| `0.08em` | page-header kicker (the 404's code), uppercase | `src/components/work/page-header.css` `.wd-page-kicker` |
| `0.06em` | reader table head, uppercase | `src/components/work/reader.css` `.wd-table thead th` |
| `-0.1px` | faux-UI 12–13px labels | `src/components/faux-ui/faux-ui.css` `.fu-nav-row`, `.fu-title`, `.fu-new`, `.fu-tile__label`, `.fu-panel__title` |
| `-0.2px` | faux-UI 15px label | `src/components/faux-ui/faux-ui.css` `.fu-status` |
| `-0.6px` | faux-UI 26px headline | `src/components/faux-ui/faux-ui.css` `.fu-phone__title` |

## Reader role map

Sizes are tokens; leading is the literal listed.

| Role | Size | Leading | Other | Source |
| --- | --- | --- | --- | --- |
| Kicker | `--text-xs` 12px | — | weight 500, `0.09em`, uppercase | `src/components/work/reader.css` |
| Title | `text-title-fluid`: 28-32px / 40px from 768 | `--leading-display` 1.25 | `text-balance`, `--title-fluid-tracking` | `src/components/work/page-header.tsx` |
| Subtitle, meta value | `--text-body` 16px | `--leading-prose` 1.7 | `text-wrap: pretty` | `src/components/work/reader.css` |
| Meta | `--text-xs` 12px | `1.5` | — | `globals.css` |
| Body | `--text-body` 16px | `--leading-prose` 1.7 | `max-width: 68ch`, `text-wrap: pretty` | `globals.css` |
| `h2`, below 768 | `--text-lg` 18px | `--leading-display-sm` 1.3 | weight 600, `text-wrap: balance` | `reader.css` `.wd-h2` |
| `h2`, from 768 (a section label over a hairline; no study has an `h2` today) | `--text-sm` 14px | `1.4` | weight 400, `on-surface-variant`, `text-wrap: pretty` | `reader.css` `.wd-prose > .wd-h2` |
| Lists | `--text-body` 16px | `--leading-prose` 1.7 | `max-width: 68ch`, `padding-inline-start: 1.35em` | `globals.css` |
| Quote | inherits body | — | `padding-inline-start: 16px`, 2px inline border | `.wd-quote` |
| Inline code | `--text-sm` 14px | — | mono stack, `padding: 1px 4px` | `globals.css` |
| `pre` | `--text-sm` 14px | `1.6` | mono stack, `padding: 16px` | `globals.css` |
| Table | `--text-sm` 14px | `1.5` | `tabular-nums` | `globals.css` |
| Table head | `--text-xs` 12px | — | weight 500, `0.06em`, uppercase | `globals.css` |
| Caption / margin note | `--text-xs` 12px | `--leading-caption` 1.42 | — | `globals.css` |
| Rail | `--text-xs` 12px | `--leading-caption` 1.42 | — | `globals.css` |
| Step chip | `--text-xs` 12px | — | `tabular-nums` | `globals.css` |
| Ruler card | `--text-xs` 12px | `1.35` title / `--leading-caption` body | title weight 600 | `src/components/work/scroll-ruler.css` |

## About page

Sizes are tokens; leading is the literal listed unless it is a token.

| Role | Below 768 | 768 and up | Other | Source |
| --- | --- | --- | --- | --- |
| Title (`h1.about-lead`) | `text-title-fluid` at `--text-title-xs` 28px, `--text-title-xs--line-height` (1.1), weight 700 (`--text-title-xs--font-weight`), above the portrait (was 24px under it, pf-h2p.35) | `--text-title-sm` 32px, `--text-title-sm--line-height` (1.25), `--text-title-sm--letter-spacing` (-0.01em) | weight 600, `text-wrap: balance`. "Toronto-based" never splits: a word joiner (U+2060) follows the hyphen, because Work Sans has no non-breaking hyphen. **Top alignment, from 768:** the portrait's top edge meets the cap height of the lead's first line (the H, D, T), not the line box. The line box carries half-leading plus the ascent-above-cap gap (about 5.5px at 32px), so `text-box-trim: trim-start` with `text-box-edge: cap alphabetic` removes it; measured in Chromium, Firefox and WebKit the "H" cap top lands within 0.5px of the image top (pixel-scanned at 1257x700, 1257x1000, 1440 and 1024). Where `text-box-trim` is unsupported, `lead-align.tsx` measures the same gap from the drawn font on a canvas (`(line-height - (ascent + descent)) / 2 + (ascent - cap height)`) and sets a negative `margin-top` on the h1, re-run on resize and font load (within about 1.25px when forced on). A fixed em constant was tried and rejected: the gap depends on each engine's font metrics | `src/components/about/about-reader.css`, `src/components/about/lead-align.tsx` |
| Bio and long-story body | `--text-body` 16px, `--leading-prose` (1.7) | the same | about 41 characters per line at 390, 35 at 320 (was 14px, pf-h2p.35); 53-65 at 1440 | `about-reader.css`, `reader.css` (`.wd-p`) |
| Toggle label | `--text-sm` 14px, `1.5` | the same | weight 400; one step below the body at both sizes so the control sits back | `src/components/about/read-more.css` |

## Even rag (About, pf-h2p.51)

`EvenRag` (`src/components/about/even-rag/`) evens the right edge of a paragraph. Use
`<EvenRag className="wd-p">` where you would use `<p>`.

- **Breaking** (`break-lines.ts`, pure): scores the whole paragraph for targets from the column down
  to 86% of it; penalises a short last line, a line ending in a lone letter or a short word, and more
  lines than first-fit. At most 1% em tracking and 5% word spacing per line; never past the column.
- **Rendering**: React re-renders the same children with one span per line run and an empty break
  span (`::after { content: "\A" }`). No `<br>`, so copy and screen readers get the plain sentence.
  Elements keep their DOM node. Children other than text and inline elements leave the paragraph plain.
- **Measuring**: canvas word widths and the computed column width, both free of the `--fit` zoom,
  through the reader's resize step. The server sends the plain paragraph (`text-wrap: pretty`), and it
  stays plain if the browser wraps somewhere unplanned.
- **Visible text never re-breaks by itself**: a paragraph already on screen as plain text when the
  script or a font is ready (reduced motion direct load, slow device) stays plain until its column
  changes width or it is mounted again. A paragraph already evened is re-measured if a late font
  changes its glyph widths, since the font swap moves the text anyway.
- **Known limits**: such a held paragraph keeps the plain right edge; line spacing differs a little
  from line to line.

## Nav and controls

| Element | Type | Source |
| --- | --- | --- |
| Nav label | `text-base` (16px) / `leading-5` / `font-medium` (500) | `src/components/home/nav-items.tsx` `NAV_LABEL_EM` |
| Nav tooltip / segment tooltip | `text-xs` (12px) | `src/components/home/nav-items.tsx` `NavItems`; `src/components/theme/theme-toggle.tsx` `Tooltip` |
| Theme menu row | `text-base` / `leading-5` / `font-medium` | `src/components/theme/theme-toggle.tsx` `ThemeToggle` |
| Message-screen CTA | `text-base` / `font-medium` | `src/components/system/message-screen.tsx` `MESSAGE_BUTTON` |
| Message-screen body | `text-body` | `src/components/system/message-screen.tsx` `MessageColumn` |

### Reserved nav label widths

The fallback font is wider than Work Sans, so nav items sized by their text
moved 1-3px when the font swapped in. Each desktop nav item now has a fixed
width of `calc(<label em> + 1rem)` (label plus the `px-2` padding), read from
the `NAV_LABEL_EM` map in `src/components/home/nav-items.tsx`. Em units follow
the `--fit` zoom. The ellipsis clip check waits for Work Sans (`document.fonts`),
and opens once `fonts.ready` settles so a failed font cannot disable it.

- Measure a new or renamed label: render it at `font: 500 1000px "Work Sans"`
  in the browser and divide its width by 1000; add that number to the map.
- `nav-items.test.tsx` fails when a label has no entry or an entry is stale.

## Faux-UI canvas type

The work-card scene is drawn on a fixed 753 × 416 canvas and scaled as one image
(`src/components/faux-ui/faux-ui.css` `.fu-stage > .fu-card`), so its sizes are **canvas px**, not rem tokens: 10, 11, 12,
13, 15 and 26px, with `-0.1px` / `-0.2px` / `-0.6px` tracking and one `0.06em` uppercase label
(`.fu-shot`, `.fu-nav-row`, `.fu-title`, `.fu-new`, `.fu-status`, `.fu-phone__title`, `.fu-tile__label`, `.fu-panel__title`, `.fu-field__label`, `.fu-seg__item`).

## Canvas type

The Work Playground canvas chrome uses the token scale, not canvas px:

| Element | Size | Source |
| --- | --- | --- |
| Hover tag (`.cv-hover-tag`) | `--text-xs-plus` (13px) | `src/components/canvas/infinite-canvas.css` |
| Empty state (`.cv-empty`) | `--text-xs-plus` | `infinite-canvas.css` |
| WebGL fallback note (`.cv-fallback__note`) | `--text-xs` | `infinite-canvas.css` |
| Focus-viewer caption (`.cv-viewer__caption`) | `--text-xs-plus` | `src/components/canvas/focus-viewer.css` |
| Bottom-bar pill (`.cv-reader__pill`) | `--text-xs` | `src/components/work/canvas-reader.css` |
| Bottom-bar actions | `--text-base` | `canvas-reader.css` |

## Art card: container-query text

The art card's "image unavailable" text is sized from the container (`container-type: size` at
`src/components/home/art-card/art-card.css` `.art-card` and `.art-dialog-stage`) and is held at the 12px floor (pf-5lp.15.6):

| Element | Size | Source |
| --- | --- | --- |
| `.art-image-unavailable-title` | `clamp(var(--text-xs), 2.6cqw, 14px)`, weight 500 | `art-card.css` |
| `.art-image-unavailable-copy` | `var(--text-xs)` (was `clamp(9px, 2.2cqw, 12px)`; its max equalled the floor) | `art-card.css` |

Dat approved lifting both from their 9-10px minimums on 2026-11-28. The title still scales from 12px up to 14px.

## Notes

- 12px is the reader's floor: every readable and interactive element in the reader resolves to `--text-xs`
  or above (`tokens.md`, "Type"). The art
  card's container-query text is at the floor.
- `text-wrap: pretty` is used on body, subtitle and margin notes; `text-wrap: balance` on `h2` and card
  titles.
- The message-screen kicker uses `0.08em`, not the reader's `0.09em`.

## Decisions worth knowing

- We chose Work Sans and kept it. Alternatives were tried and rejected (pf-5lp.5).
- We chose rem for every size token, not px. A visitor who raises the browser default font size
  scales the type. We accept that over pixel parity with the Figma frames (decided 2026-11-28,
  pf-5lp.15.4). Canvas-px type is the one exception.
- We chose to document odd sizes (`--text-xs-plus`, 13px) as steps, not to snap them. A bulk snap
  was tried and rejected (pf-5lp.4); the audit rule is to document current values.
- We chose three weights: regular, medium for labels, semibold for titles. 700 has one exception, Dat's pick: the
  About title on a phone, a sentence at 28px (pf-ay5.37). Do not spread it.
- We chose unitless line-heights so a size change carries its leading with it. `leading-5` on nav and
  menu rows is the one fixed value, because those rows need a fixed 20px line.
- We chose a 12px floor for anything readable or interactive in the reader.

## Usage

- Body and UI text: `text-base` or `text-sm`. Captions, rail, margin notes, tooltips: `text-xs`.
- Labels and menu rows: `font-medium`. Card titles, reader `h2`, ruler card title: `font-semibold`.
- Page title: `text-title-fluid`. Home card title: `--text-2xl` on `--leading-display`. `text-title` and `text-title-sm`
  title no card; the About title is the one public reader of `text-title-sm`.
- Uppercase kickers take a tracking value from the Letter-spacing table; art surfaces use
  `--tracking-label` (`0.12em`).
- Long measures use `text-wrap: pretty`; headings and card titles use `text-wrap: balance`.

## Avoid / Prefer

Avoid: `className="text-[13px]"`
Prefer: `className="text-xs-plus"`
Why: 13px is already a token; an arbitrary value hides it from every later audit.

Avoid: `font-size: 14px;`
Prefer: `font-size: var(--text-sm);`
Why: px ignores the visitor's browser font setting; the token is rem.

Avoid: `className="font-bold"`
Prefer: `className="font-semibold"`
Why: titles are 600; the About title on a phone is the one 700, through its token.

Avoid: `line-height: 20px;` on running text
Prefer: `line-height: var(--leading-prose);`
Why: a fixed line breaks when the size token changes.

Avoid: `className="text-[10px] text-on-surface-variant"` on a control
Prefer: `className="text-xs text-on-surface-variant"`
Why: 12px is the floor for readable and interactive text.

## Review checklist

- [ ] Every size is a `--text-*` token or a documented exception; no raw px.
- [ ] Weights are 400, 500 or 600 only.
- [ ] Line-height is unitless, except the documented `leading-5` rows.
- [ ] Nothing readable or interactive is below 12px.
- [ ] Uppercase text has tracking from the table.
- [ ] The text holds up when the browser default font size is raised.
