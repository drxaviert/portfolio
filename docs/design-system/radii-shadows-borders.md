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
999px, 50%) are recorded below. Line numbers below date from 2026-11-18; find a token with
`rg -n "<token>" src`.

## Radius tokens

| Token | Value | Source | Consumers |
| --- | --- | --- | --- |
| `--radius-xs` | `2px` | `src/app/globals.css:776` | tracker cells (`rounded-xs`, `src/components/home/tracker-widget.tsx:45`) |
| `--radius-sm` | `0.25rem` (4px) | `src/app/globals.css:777` | small chips; play/dev controls |
| `--radius-md` | `0.5rem` (8px) | `src/app/globals.css:778` | nav items, glyph, theme menu rows, tooltips, message CTA |
| `--radius-lg` | `0.75rem` (12px) | `src/app/globals.css:779` | cards, nav bar, menus, reader panel, media, ruler card, ring surface |

Radius literals that are not the tokens:

| Value | Where | Source |
| --- | --- | --- |
| `6px` | theme segment, selection pill, shape layer, step tab, replay chip | `src/components/theme/theme-toggle.tsx:571`, `:289`; `src/components/theme/theme-toggle.css:447`; `src/components/work/reader.css:899`, `:923` |
| `4px` | inline code, reader focus radii (rail, margin note) | `src/components/work/reader.css:575`, `:166`, `:680` |
| `3px` | ruler section-tick row | `src/components/work/scroll-ruler.css:90` |
| `2px` | footnote focus radius | `src/components/work/reader.css:741` |
| `1px` | ruler tick and indicator | `src/components/work/scroll-ruler.css:68`, `:132` |
| `999px` | thumb targets, faux-UI pills | `src/components/work/reader.css:235`; `src/components/faux-ui/faux-ui.css:101` |
| `50%` | nav orb, faux-UI circles | `src/components/home/gaze-orb.tsx:258`; `src/components/faux-ui/faux-ui.css:154` |
| `--radius-md` (`8px`) | card-fade inner box (`rounded-md`), faux-UI card/dialog (literal `8px`) | `src/components/home/home-cards.tsx:90`; `src/components/home/carousel/home-carousel.tsx:299`, `:333`; `src/components/faux-ui/faux-ui.css:62` |
| `12px` | reader panel (written as a literal, not `--radius-lg`) | `src/components/work/reader.css:25` |
| `10px` / `7px` / `5px` / `14px` | faux-UI pieces | `src/components/faux-ui/faux-ui.css:128`, `:192`, `:386`, `:547` |

Nested radii: the ring surface uses `--radius-lg` outside and `calc(var(--radius-lg) - 1px)` for the
fill inside the 1px edge (`src/components/home/ring-hover.css:25-26`). On hover the surface clip is
`inset(1px round var(--ring-inner-radius))`; at rest it is `inset(6px 3.5px round var(--radius-lg))`,
which is the card box (`ring-hover.css:120-122`, `:143-145`). Reduced motion keeps the rest clip and
reveals the ring inside the card (`ring-hover.css:225-250`).

## Shadows

| Token / element | Day / Dawn / Dusk | Night | Source |
| --- | --- | --- | --- |
| `--shadow-card` | `0 0 0 1px rgb(0 0 0 / 0.06), 0 1px 2px -1px rgb(0 0 0 / 0.06), 0 2px 4px 0 rgb(0 0 0 / 0.04)` | `0 0 0 1px rgb(255 255 255 / 0.08)` | `src/app/globals.css:457-459`, `:697` |
| `shadow-card` utility | `box-shadow: var(--shadow-card)` | same | `src/app/globals.css:737-739` |
| Reader panel, ≥768 | `var(--shadow-card), 0 30px 70px -30px rgb(0 0 0 / 0.45)` | same shadow pair | `src/components/work/reader.css:26-28` |
| Reader panel, closing | `var(--shadow-card)` only, transitioned over `350ms cubic-bezier(0.22, 1, 0.36, 1)` | same | `reader.css:40-48` |
| Ruler hover card | `var(--shadow-card), 0 14px 34px -14px rgb(0 0 0 / 0.5)` | same | `src/components/work/scroll-ruler.css:164-166` |
| Play card (`/play`) | `shadow-card` | same | `src/components/play/play-card.tsx:30` |

The 1px ring inside `--shadow-card` is the card edge; cards and menus carry no border
(`src/app/globals.css:8`). The ring surface sets `background-color: transparent` and keeps the shadow
on the host box (`ring-hover.css:40-47`). That is where the featured card's shadow comes from, at rest
and during most carousel states: `.ring-host` carries `box-shadow: var(--shadow-card)`. Only a card
crossing the right edge mid-step (not peeking, no edge blur) moves it onto the frame's `::before`, so
the drawn box crops it and the melt never fades it (`src/components/home/carousel/home-carousel.css:614-615`,
`:645-657`).

Forced colours replaces the shadow, and therefore the edge, with a real border:

| Selector | Replacement | Source |
| --- | --- | --- |
| `.shadow-card` | `1px solid CanvasText` | `src/app/globals.css:748-752` |
| `.ring-host` | `1px solid CanvasText` | `src/components/home/ring-hover.css:56-60` |
| `.wd-reader-panel`, `.wd-reader-action`, `.wd-step-tab`, `.wd-step-replay` | `1px solid CanvasText` | `src/components/work/reader.css:1035-1042` |
| `.wd-ruler-card-inner` | `1px solid CanvasText` | `src/components/work/scroll-ruler.css:223-227` |

## Borders

| Use | Value | Source |
| --- | --- | --- |
| Vertical frame lines | `1px` wide, `bg-frame-line`, `min-[1440px]` | `src/components/home/home-layout.tsx:108-117` |
| Horizontal frame lines | `1px` high, `bg-frame-line`, `-inset-x-8`, `min-[1440px]` | `home-layout.tsx:122-133` |
| Reader blockquote | `2px solid var(--outline-variant)` inline start | `src/components/work/reader.css:565` |
| Reader `hr` | `border-top: 1px solid var(--outline-variant)` | `reader.css:599-603` |
| Reader table cells | `1px solid var(--outline-variant)` top; last row also bottom | `reader.css:828-835`, `:856-859` |
| Notes block | `1px solid var(--outline-variant)` top | `reader.css:760-764` |
| Next-link block | `1px solid var(--outline-variant)` top | `reader.css:981-985` |
| Nav divider | `1px` wide, `20px` high, `bg-outline-variant` | `src/components/home/nav-items.tsx:539` |
| Ring edge | 1px `--frame-line` painted as a background, held one pixel outside the fill | `src/components/home/ring-hover.css:62-85`, `:119-122` |
| Spotlight strips | 1px frame-line hosts, pool clipped to the strip | `src/components/home/frame-line-spotlight.css:25-29` |

### Focus outlines

All focus rings are `var(--focus-ring-w) solid var(--primary)`, painted 2px; the offset is the only value
that varies. `--focus-ring-w` is `2.02px / --fit-min` (`globals.css`): a zoomed surface multiplies an
outline by its fit and Chrome floors it to a whole px, so a literal `2px` painted 1px below
1440x910 (pf-h2p.60). Under `scale` (the reader dock) it paints `2px * --fit`. A base-layer
`:focus-visible` rule gives this ring to any control without its own, so none shows the browser's.

| Element | Offset | Radius before the ring | Source |
| --- | --- | --- | --- |
| Ring hosts (cards, nav bar) | `2px` | host's own | `src/components/home/ring-hover.css:213-216` |
| Nav labels and glyph | `0` | `--radius-md` | `src/components/home/nav-items.tsx:27-28`, `:39-40`; `home-nav.tsx:33-34`, `:52` |
| Reader rail links | `2px` | `4px` | `src/components/work/reader.css:164-169` |
| Reader thumb buttons | `2px` | `999px` (unchanged) | `reader.css:176-179` |
| Margin notes / footnote refs | `2px` | `4px` / `2px` | `reader.css:678-683`, `:739-744` |
| Step chips and replay | `2px` | `6px` | `reader.css:914-917`, `:948-951` |
| Next link | `3px` | `2px` | `reader.css:1023-1027` |
| Ruler section tick | `1px` | row's own | `src/components/work/scroll-ruler.css:115-118` |
| Art card painting button, fullscreen trigger, dialog close and link | `2px` | `2px` or host's own | `src/components/home/art-card/art-card.css:88-91`, `:115-127`, `:503-506`, `:633-637` |
| Message CTA | `2px` | `--radius-md` | `src/components/system/message-screen.tsx:11` |

## Notes

- `--radius-sm` (4px) has no consumer in shipped component CSS outside the play/dev surfaces; the
  reader writes `4px` directly.
- The reader panel writes `12px` directly where the rest of the app uses `--radius-lg`
  (`reader.css:25`).
- The ring's 1px edge is not a border: it is `background-color: var(--ring-line)` on an oversized
  frame, clipped to leave exactly 1px visible (`ring-hover.css:66-80`).

## Decisions worth knowing

- We chose shadows for cards and menus, not strokes (pf-5lp.6). A ring in the shadow flips with the
  phase and needs no second token for Night.
- We chose a 2px `--primary` focus ring with the offset as the only variable, and kept it current
  across surfaces (pf-5lp.9). One ring reads as one system.
- We chose to leave literal radii (6px chips, 999px thumbs) as documented exceptions, not to force
  them onto the four tokens. The reader panel writes `12px` directly where the app uses
  `--radius-lg`; same value, noted so a later change moves both.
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

Avoid: `border-radius: 12px;` on a box nested in a 12px card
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
