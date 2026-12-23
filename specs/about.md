# /about

Route: `src/app/(site)/(drawer)/about/page.tsx`, rendered in `AboutReader` (`src/components/about/about-reader.tsx`), the /work case study frame: BlurStack, scroll container `#wd-reader-scroll`, breadcrumb back row (Home / About; just Home below 768), rail, `PageHeader`, `.wd-prose`, mobile reach-to-top. No next-study link.

## Structure

- Title: the bio headline in the shared `PageHeader`, no facts row; it names the dialog and takes focus on open (`work-drawer.md`). Below 768 the order is title (32px, 28px at 320), portrait, copy at 16px; from 768 the portrait is on columns 1-6 and the title and copy on 7-12.
- The title, prose and GridRow rules read the shared drawer grid (`--wd-grid-cols`, `drawer-grid.md`): breadcrumb, title, Year/labels and body copy all start on the same left edge, and the disclosure's sketch and stills run the full row. Below 768 it is the reader's single column.
- Sections are `GridRow`s on that grid (`src/components/work/grid-row.tsx`): Bio and Story sit under the intro, their hairlines draw in with the entrance. The breadcrumb uses the reader back row (`.wd-reader-back-row`), so it shares the title's left edge at every width.

## Entrance

- Rides the /work index entrance clock (`work-list.css`, `SectionEntrance`): armed at `opening`, 300ms lead, 900ms rise + defocus, 80ms slots. Breadcrumb 300ms, headline 380ms, photo, paragraphs. Phones: 60ms lead, 40ms slots, 220ms, no blur (`motion-tokens.md` "Phone entrance"). Reduced motion: no animation. Case studies keep the reader cascade.

## On the page

- Every body paragraph is an `EvenRag`: line breaks are chosen on the client to even the right edge.
  Plain paragraph from the server, and whenever unsupported; visible text never re-breaks by itself
  (`docs/design-system/typography.md`, "Even rag").
- Short bio (default): title line, three paragraphs, mailto link.
- "Read the long version" arrow toggle (`src/components/about/read-more.tsx`) expands the long
  bio: grid-rows height transition, chevron rotates, `inert` while closed, body mounts on first
  open. The p5.js sketch and the 3D stills placeholder are removed from the page for now (to return
  later); `P5Sketch` and `about-sketch.ts` stay in the repo.
- Collapse: copy fades together over 1000ms; the divider (line and glow, own `.read-more__rulebox`)
  fades and blurs 4px one 60ms beat later, its box closing 860-1060ms. Reduced motion: plain fades.
  Photo top aligns with the heading cap-top. Motion detail: `docs/design-system/motion.md`.
- Canvas and code sit side by side when the column fits two 20rem panes, stacked below that
  (CSS grid `auto-fit`, so it reflows on live resize).

## Family photo annotations (pf-3x9.63)

- Below 768 the photo is cropped to 4:5 (it was its own 2:3) on the manifest's focal point; the overlay
  slides with it (`.about-photo-crop`, pf-h2p.38). From 768 it is the full 2:3 frame.
- `FamilyPhotoAnnotations` wraps the photo: an SVG overlay (viewBox 1706x2559, so it stays on the faces at any width) plus one labelled button per face (`family-faces.ts`).
- Hover, keyboard focus or a tap draws a marker arrow, circles the face and writes "me" / "mah wife" / "mini-me" in `var(--primary)`. Tap toggles; a tap elsewhere clears. Leave draws it off.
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
