# Radii, shadows and borders — as built (2026-11-18)

## Intent

Depth comes from one shadow ring and a short radius scale, not from strokes. A card is a rounded
rectangle with a ring; the ring is its edge. Borders are for dividers inside a surface, and an outline
is for focus.

## Mental model

| Thing | Edge | Radius |
| --- | --- | --- |
| Card, menu, reader panel | `shadow-card` ring, no border | `--radius-lg` (12px) |
| Nav item, theme menu row, tooltip | none | `--radius-md` (8px) |
| Divider inside a surface | `1px solid var(--outline-variant)` | none |
| Focused control | `var(--focus-ring-w) solid var(--primary)` outline (paints 2px) | its own radius |
| Forced-colours mode | `1px solid CanvasText` replaces the ring | unchanged |

## How the scale works

Four radius tokens in `@theme`: `--radius-xs` 2px, `--radius-sm` 4px, `--radius-md` 8px and
`--radius-lg` 12px. Nested surfaces subtract the parent's edge: the ring's inner radius is
`--radius-lg - 1px`. `--shadow-card` is a three-layer shadow in Day, Dawn and Dusk and a single 1px
white ring in Night, so one token covers every phase. The literal radii the code uses (6px, 4px,
999px, 50%) are recorded below. Source columns name the file; find a token with `rg -n "<token>" src`.

## Radius tokens

| Token | Value | Source | Consumers |
| --- | --- | --- | --- |
| `--radius-xs` | `2px` | `src/app/globals.css` | the video controls' track (`src/components/media/video-controls.css`) |
| `--radius-sm` | `0.25rem` (4px) | `src/app/globals.css` | the focus ring of the position dots (`position-dots.css`); the `/design-system` page and `/dev` controls |
| `--radius-md` | `0.5rem` (8px) | `src/app/globals.css` | nav items, glyph, theme menu rows, tooltips, message CTA |
| `--radius-lg` | `0.75rem` (12px) | `src/app/globals.css` | cards, nav bar, menus, reader panel, media and its lightbox, index rows, code blocks, hover thumbnails, the art dialog on a phone, ruler card, ring surface |

Radius literals that are not the tokens:

| Value | Where | Source |
| --- | --- | --- |
| `6px` | theme segment, selection pill, shape layer, step tab, replay chip | `src/components/theme/theme-toggle.tsx` `segmentClasses`, `StretchHighlight`; `src/components/theme/theme-toggle.css` `.shape-layer`; `src/components/work/reader.css` `.wd-step-tab` |
| `4px` | inline code, reader focus radii (rail, margin note) | `src/components/work/reader.css` `.wd-code`, `.wd-rail-top:focus-visible`, `.wd-code` |
| `3px` | ruler section-tick row | `src/components/work/scroll-ruler.css` `.wd-ruler-tick-section` |
| `2px` | footnote focus radius | `src/components/work/reader.css` `.wd-fnref a:focus-visible` |
| `1px` | ruler tick and indicator | `src/components/work/scroll-ruler.css` `.wd-ruler-tick`, `.wd-ruler-tick-section::after` |
| `999px` | faux-UI pills | `src/components/faux-ui/faux-ui.css` `.fu-bar` |
| `50%` | nav orb, faux-UI circles | `src/components/home/gaze-orb.tsx`; `src/components/faux-ui/faux-ui.css` `.fu-light` |
| `--radius-md` (`8px`) | card-fade inner box (`rounded-md`), faux-UI card/dialog (literal `8px`) | `src/components/home/home-cards.tsx`; `src/components/home/carousel/home-carousel.tsx`; `src/components/faux-ui/faux-ui.css` `.fu-stage > .fu-card` |
| `12px` | faux-UI pieces only, drawn in fixed px like the scene round them | `src/components/faux-ui/faux-ui.css` `.fu-thumb`, `.fu-panel` |
| `10px` / `7px` / `5px` / `14px` | faux-UI pieces | `src/components/faux-ui/faux-ui.css` `.fu-window`, `.fu-nav-row`, `.fu-chart-pill`, `.fu-phone__hl` |

Nested radii: the ring surface uses `--radius-lg` outside and `calc(var(--radius-lg) - 1px)` for the
fill inside the 1px edge (`src/components/home/ring-hover.css` `--ring-radius`). On hover the surface clip is
`inset(1px round var(--ring-inner-radius))`; at rest it is `inset(6px 3.5px round var(--radius-lg))`,
which is the card box (`ring-hover.css` `@media (prefers-reduced-motion: no-preference)`). Reduced motion keeps the rest clip and
reveals the ring inside the card (`ring-hover.css` `.ring-frame`).

## Shadows

| Token / element | Day / Dawn / Dusk | Night | Source |
| --- | --- | --- | --- |
| `--shadow-card` | `0 0 0 1px rgb(0 0 0 / 0.06), 0 1px 2px -1px rgb(0 0 0 / 0.06), 0 2px 4px 0 rgb(0 0 0 / 0.04)` | `0 0 0 1px var(--palette-white-a8)` | `src/app/globals.css` |
| `shadow-card` utility | `box-shadow: var(--shadow-card)` | same | `src/app/globals.css` |
| Reader panel, ≥768 | `var(--shadow-card), var(--shadow-ambient-panel)` (`0 30px 70px -30px rgb(0 0 0 / 0.45)`) | same shadow pair | `src/components/work/drawer-shell.css` |
| Reader panel, closing | `var(--shadow-card)` only, transitioned over `var(--duration-medium-5) var(--ease-default)` | same | `drawer-shell.css` |
| Ruler hover card | `var(--shadow-card), 0 14px 34px -14px rgb(0 0 0 / 0.5)` | same | `src/components/work/scroll-ruler.css` |

The 1px ring inside `--shadow-card` is the card edge; cards and menus carry no border
(`src/app/globals.css` header comment). The ring surface sets `background-color: transparent` and keeps the shadow
on the host box (`ring-hover.css` `.ring-host`). That is where the featured card's shadow comes from, at rest
and during most carousel states: `.ring-host` carries `box-shadow: var(--shadow-card)`. Only a card
crossing the right edge mid-step (not peeking, no edge blur) moves it onto the frame's `::before`, so
the drawn box crops it and the melt never fades it (`src/components/home/carousel/home-carousel.css` `.car-slide[data-edge-right]`).

Forced colours replaces the shadow, and therefore the edge, with a real border:

| Selector | Replacement | Source |
| --- | --- | --- |
| `.shadow-card` | `1px solid CanvasText` | `src/app/globals.css` |
| `.ring-host` | `1px solid CanvasText` | `src/components/home/ring-hover.css` |
| `.wd-reader-panel`, `.wd-step-tab`, `.wd-step-replay` | `1px solid CanvasText` | `src/components/work/reader.css` |
| `.wd-ruler-card-inner` | `1px solid CanvasText` | `src/components/work/scroll-ruler.css` |

## Borders

| Use | Value | Source |
| --- | --- | --- |
| Vertical frame lines | `1px` wide, `bg-frame-line`, from 768 (`md:block`), on the frame's left and right edges | `src/components/home/home-layout.tsx` `HomeLayout` |
| Horizontal frame lines | `1px` high, `bg-frame-line`, from 768 (`md:block`), `inset-x-0` | `home-layout.tsx` `HomeLayout` |
| Reader blockquote | `2px solid var(--outline-variant)` inline start | `src/components/work/reader.css` |
| Reader `hr` | `border-top: 1px solid var(--outline-variant)` | `reader.css` |
| Reader table cells | `1px solid var(--outline-variant)` top; last row also bottom | `reader.css` |
| Notes block | `1px solid var(--outline-variant)` top | `reader.css` |
| Next-link block | `1px solid var(--outline-variant)` top | `reader.css` |
| Nav divider | `1px` wide, `20px` high, `bg-outline-variant` | `src/components/home/nav-items.tsx` `NavItems` |
| Ring edge | 1px `--frame-line` painted as a background, held one pixel outside the fill | `src/components/home/ring-hover.css` |
| Spotlight strips | 1px frame-line hosts, pool clipped to the strip | `src/components/home/frame-line-spotlight.css` `.frame-spot-line` |

### Focus outlines

All focus rings are `var(--focus-ring-w) solid var(--primary)`, painted 2px; the offset is the only value
that varies. `--focus-ring-w` is `2.02px / --fit-min` (`globals.css`): a zoomed surface multiplies an
outline by its fit and Chrome floors it to a whole px, so a literal `2px` painted 1px below
1440x910 (pf-h2p.60). Under `scale` (the reader dock) it paints `2px * --fit`. A base-layer
`:focus-visible` rule gives this ring to any control without its own, so none shows the browser's.

| Element | Offset | Radius before the ring | Source |
| --- | --- | --- | --- |
| Ring hosts (cards, nav bar) | `2px` | host's own | `src/components/home/ring-hover.css` `.ring-host:focus-visible` |
| Nav labels and glyph | `0` | `--radius-md` | `src/components/home/nav-item-class.ts` `NAV_ITEM_CLASS`; `home-nav.tsx` `HomeNav` |
| Reader rail links | `2px` | `4px` | `src/components/work/reader.css` `.wd-rail-top:focus-visible` |
| Margin notes / footnote refs | `2px` | `4px` / `2px` | `reader.css` `.wd-margin-note:focus-visible`, `.wd-fnref a:focus-visible` |
| Step chips and replay | `2px` | `6px` | `reader.css` `.wd-step-tab:focus-visible`, `.wd-step-replay:focus-visible` |
| Next link | `3px` | `2px` | `reader.css` `.wd-projlink-link:focus-visible` |
| Ruler section tick | `1px` | row's own | `src/components/work/scroll-ruler.css` `.wd-ruler-tick-section:focus-visible` |
| Art card painting button, fullscreen trigger, dialog close and link | `2px` | `2px` or host's own | `src/components/home/art-card/art-card.css` `.art-card-painting-button:focus-visible`, `.art-card-fullscreen:focus-visible`, `.art-dialog-close:focus-visible`, `.art-dialog-link:focus-visible` |
| Message CTA | `2px` | `--radius-md` | `src/components/system/message-screen.tsx` `MESSAGE_BUTTON` |
| Now-playing link and scrubber | `2px` | own | `src/components/home/now-playing-card.css` `.now-playing-link:focus-visible`, `.now-playing-scrub:focus-visible::before` |
| Orb player | `2px` | round | `src/components/player/orb-player.css` `.orb-focus-ring:focus-visible`; `src/components/player/player.css` `.player-orb-button:focus-visible` |
| Video controls' sliders | `2px` | own | `src/components/media/video-controls.css` `.video-controls-slider:focus-visible` |
| Index row, filter pill | `2px` | `12px` / pill | `src/components/work/work-list.css` `.wd-work-row:focus-visible`; `src/components/work/work-index.css` `.wd-work-pill:focus-visible` |
| Canvas viewer: linked title chip, step, close | `2px` | own | `src/components/canvas/focus-viewer.css` |
| Lightbox close | `2px` | own | `src/components/work/media-zoom.css` `.wd-lightbox-close:focus-visible` |
| Media play button, media zoom target | `3px` | the media's | `src/components/media/media.css` `.media-play:focus-visible`; `src/components/work/media-zoom.css` `.wd-zoom-hit:focus-visible` |
| About "If you're interested" toggle | `4px` | own | `src/components/about/read-more.css` `.read-more__toggle:focus-visible` |
| Theme segments / trigger / menu rows | `0` / `2px` / `-2px` | own | `src/components/theme/theme-toggle.tsx` |

## Notes

- `--radius-sm` (4px) has one consumer on a public page, the position dots' focus ring; the reader writes `4px` directly.
- Every 12px corner outside the faux-UI scenes reads `--radius-lg` (`rounded-lg` in a class list), so they all follow the browser's
  font size together: 15px at a 20px font, 18px at 24px (pf-5lp.71). A box that must match one reads the token too: the
  canvas strip's clip is the panel's own corner (`canvas-reader.css` `.cv-viewer__slot`), and the lightbox's size
  morph draws the frame's (`zoom-morph.ts` `restRadius`).
- The ring's 1px edge is not a border: it is `background-color: var(--ring-line)` on an oversized
  frame, clipped to leave exactly 1px visible (`ring-hover.css` `.ring-frame`).

## Decisions worth knowing

- We chose shadows for cards and menus, not strokes (pf-5lp.6). A ring in the shadow flips with the
  phase and needs no second token for Night.
- We chose a 2px `--primary` focus ring with the offset as the only variable, and kept it current
  across surfaces (pf-5lp.9). One ring reads as one system.
- We chose to leave literal radii (6px chips, 999px pills) as documented exceptions, not to force
  them onto the four tokens.
- We chose a real border in forced-colours mode, because a box-shadow ring does not paint there.
- We chose to paint the ring edge as a clipped 1px background on the ring host (`ring-hover.css`),
  not a border, so the hover glow can sit behind it.

## Usage

- Card or menu: `rounded-lg shadow-card`, no `border-*`.
- Control inside a card: `rounded-md`.
- Box nested in a card: the parent radius minus its inset or ring width.
- Divider: `border-t border-outline-variant`.
- Focus: use the shared rule; if you write one, `outline: var(--focus-ring-w) solid var(--primary)`
  (Tailwind: `focus-visible:outline-(length:--focus-ring-w)`).
- Add a forced-colours `1px solid CanvasText` to anything whose only edge is the ring.

## Avoid / Prefer

Avoid: `className="rounded-lg border border-outline-variant"` on a card
Prefer: `className="rounded-lg shadow-card"`
Why: cards carry no stroke; the ring is the edge and already handles Night.

Avoid: `box-shadow: 0 0 0 1px rgb(0 0 0 / 0.06), 0 1px 2px -1px rgb(0 0 0 / 0.06);`
Prefer: `box-shadow: var(--shadow-card);`
Why: the literal is Day's value; Night would keep a black ring on a black page.

Avoid: `outline: 1px solid #3687d9;`
Prefer: `outline: var(--focus-ring-w) solid var(--primary); outline-offset: 2px;`
Why: one focus ring in the phase accent, never a hex.

Avoid: `border-radius: var(--radius-lg);` on a box nested in a `--radius-lg` card
Prefer: `border-radius: calc(var(--radius-lg) - 1px);` (or `rounded-md` for a deeper inset)
Why: equal radii make the gap look thicker at the corners.

Avoid: `outline: none;`
Prefer: keep the outline and change its offset.
Why: keyboard users lose their place.

## Review checklist

- [ ] Cards and menus have `shadow-card` and no border.
- [ ] Radius is a token or a documented literal.
- [ ] Nested radii are the parent's minus the inset.
- [ ] Every interactive element shows the `--focus-ring-w` `--primary` ring on keyboard focus.
- [ ] Forced-colours mode still shows an edge.
- [ ] Night shows the white ring, not a black one.
