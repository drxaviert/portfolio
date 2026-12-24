# Back to top ("↑ Top")

Routes: every drawer page — `/work`, `/work/<slug>`, `/play`, `/play/<slug>`, `/about`, `/design-system`.

## What's on it

- A quiet text button, "↑ Top" (the margin notes' type, no surface), sticky at the foot of the panel in
  the right margin of the column.
- Reader pages: `.wd-rail` beside the 12-column grid (`ReaderRail`).
- Index-style pages: `IndexRail` in the 1120px column's right margin, 64px past its content edge (`--reader-note-gap`, defined once in `globals.css` `:root`). Drawn
  only when the scroller is at least 1280px wide (always true at >=768 under the drawer's `--fit` zoom).

## Actions

- Click: smooth scroll to the top on the `--ease-scroll-settle` curve (instant under reduced motion), then focus the page title.

## States

- Hidden until scrolled; opacity follows the scroll (`--top-fade`, see motion.md
  "Drawer — ↑ Top scroll-linked fade"). Reader: fades in over 0.5–1 screen. Index pages: over
  0.25–0.5 screen. Short pages that cannot scroll that far (Play, About collapsed) never show it.
- At 0 opacity: hidden, not focusable, not clickable.
- Below 768: not shown (no margin).
- Rail "↑ Top" hover: colour eases in 150ms (`--duration-short-3`); opacity stays scroll-linked, no transition.
