# Breadcrumb

Shared drawer chrome: `src/components/work/breadcrumb.tsx` + `breadcrumb.css`. It renders
`nav[aria-label="Breadcrumb"] > ol` in the work reader, the canvas reader, the work index,
the section panels and the play reader. Not on 404 or error: the phone dock leads home there.

## Segments

- `Home / <Section>` and, when a `title` is passed, `Home / <Section> / <title>`.
- The canvas draws no title, so its trail is whole at every width.

## Phone (below 768, prototype awaiting Dat's approval, pf-ay5.34)

- `titled` (the page draws its own h1) drops the trail. Index and section pages show nothing; a study
  shows one link, "← Work" or "← Play": the trail's own section link, same action, read as "Back to Work".
- 32px row, 44px target, no fill at rest, arrow ink on the title's left edge. Title capitals at 60px + safe top
  on a study, 24px on an index page (`docs/design-system/responsive.md`, "Phone page header").
- CSS only, so the server paints it right. Hidden segments are `display: none`: no tab stop, not read out.
- By width: a phone on its side at 768 or wider keeps the full trail (its index pages draw no title).

## Actions

- Home closes the drawer in a reader and exits on the index; the section link steps back to
  its index. Modified clicks follow the href instead of running the drawer action.
- A double tap is one step back, and on a phone its tail opens nothing on the index (350ms, `drawer-shell.tsx`).
- The current segment is not a link: `aria-current="page"`, `on-surface` ink and a 1px
  underline 4px below the baseline. The ticker copy is `aria-hidden`, so the title reads once.

## Long titles

- The ticker is the shared `Ticker` (`ticker.tsx`, `ticker.css`), also used by a study's facts (`work-case-study.md`).
- Box: 240px max in the 32px row, or less: the title is the one item that shrinks, so on a phone
  it takes what the row has left and ticks instead of running off the screen (pf-h2p.32). A title that fits stays one text, with no mask and no motion.
- An overflowing title becomes a seamless ticker: two copies 32px apart slide left by one copy
  plus the gap at 30px/s after a 1.5s hold, both edges fading 24px. Motion values: `motion.md`.
- It rebuilds when the text width changes on resize and pauses while the tab is hidden.
- First paint: before JS measures, CSS alone fades the right edge of an overflowing title (scroll
  timeline on the clip); a fitting title is untouched. Loop width is the fractional layout width.
- Reduced motion: no ticker, clip or fade. The whole title shows: the 240px cap goes, and a title
  wider than the rest of the row takes its own line and wraps. The canvas pill grows with it, and
  goes back to one line (right fade) while a tile is open. Toggling the setting switches at once.

## States

- Route change swaps the title and rebuilds the run at the new width.
- Leaving the drawer cancels the run with the component.
