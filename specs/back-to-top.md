# Back to top ("↑ Top")

Routes: every drawer page — `/work`, `/work/<slug>`, `/play`, `/play/<slug>`, `/about`, `/design-system`.

## What's on it

- A quiet text button, "↑ Top" (the margin notes' type, no surface), sticky at the foot of the panel in
  the right margin of the column.
- Reader pages: `.wd-rail` beside the 12-column grid (`ReaderRail`). Index-style pages: `IndexRail`, the same rail
  past the rows' edge.
- Shows on every width but a phone's, upright or on its side: `--wd-rail-display` (`globals.css`) is the one switch,
  turned off in the phone-layout block (`mq.phoneNav`: below 768, or landscape and at most 500px tall).
- Gap to the content: 64px (`--reader-note-gap`) from 1024, where the grid gives up 76px a side for it. On a tablet
  the grid gives up nothing and the gap is what the margin leaves: about 23px at 768, 37px at 1023, with 16px clear to
  the panel's edge (`reader.css` `.wd-rail`, measured off the column's own box).
- Target: 44px on the glass at every width. It grows into the gap, never past the panel.

## Actions

- Click or tap: scroll to the top on the `--ease-scroll-settle` curve, 600 to 900ms by distance (instant under reduced
  motion), and focus the page title. A wheel, touch, key or pointer press stops it where it is.

## States

- Hidden until scrolled; opacity follows the scroll (`--top-fade`, see motion.md
  "Drawer — ↑ Top scroll-linked fade"). Fades in over the 0.35 screen after the first one, sooner on a
  short page. A page that does not scroll never shows it.
- At 0 opacity: hidden, not focusable, not clickable.
- Phones: not shown. `ReaderMobileActions`, a round thumb button for them, is in the markup but hidden at every width.
- Hover (mouse only, so a tap leaves nothing behind): colour eases in 150ms (`--duration-short-3`); opacity stays scroll-linked, no transition.
