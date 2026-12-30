# /about

Route: `src/app/(site)/(drawer)/about/page.tsx`, rendered in `AboutReader` (`src/components/about/about-reader.tsx`), the /work case study frame: BlurStack, scroll container `#wd-reader-scroll`, breadcrumb back row (Home / About; none below 768), rail, `PageHeader`, `.wd-prose`. No next-study link.

## Structure

- Title: the bio headline in the shared `PageHeader`, no facts row; it names the dialog and takes focus on open (`work-drawer.md`). Below 768 the order is title (28px on 1.1, `--text-title-xs`: three lines from 360), portrait, copy at 16px, with 48px + safe top above the title and 24px between it and the portrait, so the two read as one group (pf-ay5.37, `responsive.md`); from 768 the portrait is on columns 1-6 and the title and copy on 7-12.
- The title and the copy read the shared drawer grid (`--wd-grid-cols`, `drawer-grid.md`). The breadcrumb uses the reader back row (`.wd-reader-back-row`), so it shares the reader's left edge at every width. Below 768 it is the reader's single column.
- No section rows and no hairlines: the page is the title, the portrait, the copy and the disclosure.
- The portrait drifts inside its frame on scroll, like a case-study figure (pf-3x9.165); the annotations are part of the drifting layer, so they stay on the faces. Reduced motion or no view timelines: still.

## Entrance

- Everything on screen enters at once, on the first frame of the panel's rise: breadcrumb, title, portrait, copy (Dat's pick, pf-3x9.150). No lead and no stagger; 900ms, 10px rise and 10px defocus. The same entrance as a case study, from one class, `wd-enter-with-panel` (`motion-tokens.md`, "With-panel entrance").
- Direct load, or arriving inside the open drawer: the same, with no panel to follow. A direct load is held until hydration, because `EvenRag` breaks the paragraphs then. Phones: 220ms, no blur. Reduced motion: no animation.
- Closing or reopening mid-entrance carries it on; it never snaps to full or restarts. Copy below the fold (phones, short windows) reveals on scroll, both ways, as in a case study (pf-5lp.80; `motion.md`, "Reveal on scroll").

## On the page

- Every body paragraph is an `EvenRag`: line breaks are chosen on the client to even the right edge.
  Plain paragraph from the server, and whenever unsupported; visible text never re-breaks by itself
  (`docs/design-system/typography.md`, "Even rag").
- Short bio (default): title line, three paragraphs, mailto link.
- "If you're interested" arrow toggle (`src/components/about/read-more.tsx`; "Show less" when open) expands the long
  bio (five paragraphs): grid-rows height transition, chevron rotates, `inert` while closed, body mounts
  on first open and staggers in on its own 80ms beat. No sketch or stills on the page; `P5Sketch` and
  `about-sketch.ts` stay in the repo, unused.
- Collapse: 850ms strong ease-in-out for the height, the copy (together) and the scroll that follows; the divider
  (line and glow, own `.read-more__rulebox`) fades and blurs 4px one 51ms beat later. Slower than the 400ms expand on
  purpose (Dat's pick, pf-3x9.164). The scroll goes only as far as the closed page needs: a page that can still hold it
  does not move; wheel, touch or a key takes it over (pf-3x9.167). While the panel moves, either way, its bottom edge is feathered (up to 72px), so the
  copy dissolves into it. Reduced motion: plain fades.
  Photo top aligns with the heading cap-top. Motion detail: `docs/design-system/motion.md`.

## Family photo annotations (pf-3x9.63)

- Below 768 the photo is cropped to 4:5 (it was its own 2:3) on the manifest's focal point; the overlay
  slides with it (`.about-photo-crop`, pf-h2p.38). From 768 it is the full 2:3 frame.
- `FamilyPhotoAnnotations` wraps the photo: an SVG overlay (viewBox 1706x2559, so it stays on the faces at any width) plus one labelled button per face (`family-faces.ts`).
- Hover, keyboard focus or a tap draws a marker arrow, circles the face and writes "me" / "mah wife" / "mini-me" in `var(--annotation)`. Tap toggles; a tap elsewhere clears. Leave draws it off.
- 12fps clock, 3-variant boil while held, draw-off erases start to tip. Reduced motion: drawn instantly, no boil. `?faces` outlines the hit areas. Detail: `motion.md`, ADR 0005.

## Reusable component

- `src/components/sketch/p5-sketch.tsx`: `<P5Sketch source caption? />`.
- `source` is one string, a function expression `(p, env) => {...}`. The canvas evaluates it
  and the code block prints it, so they cannot drift.
- `env.width()`, `env.height()` give the container size; `env.css("--primary")` reads a CSS var
  each call, so colours follow the site phase. Draw with `p.drawingContext.fillStyle`.
- The About sketch lives in `src/components/sketch/about-sketch.ts`. To swap in another
  sketch, replace that string.

## Behaviour

- p5 loads by dynamic import in `useEffect` (SSR-safe), instance mode, `remove()` on unmount.
- ResizeObserver resizes the canvas to its container; IntersectionObserver pauses offscreen.
- `prefers-reduced-motion: reduce` draws one still frame and stays paused.
- `data-ready` and `data-playing` on `.p5-sketch__canvas` expose state for tests.
- Copy button writes the exact source to the clipboard and reads "Copied" for 1.6s.
- No syntax highlighting (the repo has no highlighter); plain monospace on `--surface-container`.
