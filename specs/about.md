# /about

Route: `src/app/(site)/(drawer)/about/page.tsx`, in `AboutReader` (`src/components/about/about-reader.tsx`), the case-study frame: BlurStack, `#wd-reader-scroll`, breadcrumb (from 768), rail, `PageHeader`, `.wd-prose`. No next-study link, section rows or hairlines.

## On the page

- Title: the bio headline; it names the dialog and takes focus on open (`work-drawer.md`).
- Portrait on columns 1-6, title and copy on 7-12 of the drawer grid (`drawer-grid.md`); photo top on the title's cap-top. Below 768: title (28px), portrait (4:5 on its focal point), copy at 16px (`responsive.md`, `spacing-layout.md`).
- Short bio: three paragraphs, each an `EvenRag` (line breaks chosen to even the right edge; the server sends a plain paragraph; `typography.md`), four company links (new tab) and a mailto link.
- "If you're interested" toggle (`read-more.tsx`; "Show less" when open): the long bio, five paragraphs, `inert` while closed, mounted on first open.
- `P5Sketch` and `about-sketch.ts` stay in the repo, unused; their source documents them.

## Actions and states

- **Link hover** (mouse): the link opens letter by letter from the hovered one to 1.35x and weight 500, its underline fades out, and its line makes room without leaving the column or re-breaking. On leave it shrinks back to the last hovered letter. On a nearly full line it opens to less; the email is in `LinkRoom`, so it moves to its own line instead.
- Link, other input: keyboard gets the ring and full ink, no motion; touch has no hover; reduced motion and forced colours only change colour. Links stay whole for screen readers, copying and no JS. (`motion.md` "About links"; `components.md` to add one.)
- **Toggle:** expands in 400ms with the paragraphs staggered 80ms; collapses in 850ms, on purpose slower (pf-3x9.164), with a feathered edge. The scroll goes only as far as the closed page needs, and wheel, touch or a key takes it over (pf-3x9.167). Reduced motion: plain fades. (`motion.md`, disclosure.)
- **Faces** (pf-3x9.63): hover, focus or tap draws a marker arrow, a circle and "me" / "mah wife" / "mini-me" in `var(--annotation)`; tap toggles, a tap elsewhere clears. 12fps, boils while held; reduced motion: drawn at once, no boil. One SVG (viewBox 1706x2559) plus a button per face (`family-faces.ts`; `?faces` shows the hit areas). ADR 0005.
- The portrait drifts in its frame on scroll with its annotations (pf-3x9.165); still in reduced motion or without view timelines.

## Entrance

- Everything on screen enters at once on the panel's first frame (pf-3x9.150): 900ms, 10px rise and defocus, `wd-enter-with-panel` (`motion-tokens.md`). Phones: 220ms, no blur. Reduced motion: none.
- A direct load is the same, held until hydration, because `EvenRag` breaks the paragraphs then. Closing or reopening mid-entrance carries it on.
- Copy below the fold reveals on scroll, both ways (pf-5lp.80; `motion.md`, "Reveal on scroll").
