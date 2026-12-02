# /about

Route: `src/app/(site)/(drawer)/about/page.tsx`, rendered in `AboutReader` (`src/components/about/about-reader.tsx`), the /work case study frame: BlurStack, scroll container `#wd-reader-scroll`, breadcrumb back row (Home / About), rail, `IntroBand`, `.wd-prose`, mobile reach-to-top. No next-study link.

## Structure

- Intro band: title (the bio headline) plus Role and Type cells; no Year.
- From 768 the band and prose sit in the middle six of the 12 grid columns (`about-reader.css`, scoped by `.about-reader`); the p5 sketch and the stills figure break out to all 12. Below 768 it is the reader's single column.
- The breadcrumb is indented to the same column (3 columns + gaps, derived from the back row's width) so its first letter lands on the title's left edge, as on every reader page. Y and type match all other drawer pages.

## On the page

- Short bio (default): title line, three paragraphs, mailto link.
- "Read the long version" arrow toggle (`src/components/about/read-more.tsx`) expands the long
  bio: grid-rows height transition, chevron rotates, `inert` while closed, body mounts on first
  open. Inside: the live p5.js sketch beside its code (wide figure) and a neutral wide `Figure` placeholder for 3D stills.
- Canvas and code sit side by side when the column fits two 20rem panes, stacked below that
  (CSS grid `auto-fit`, so it reflows on live resize).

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
