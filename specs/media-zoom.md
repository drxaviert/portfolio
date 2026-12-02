# Case-study media zoom

**Where:** every `Figure`, `ContactSheet` and `StepFigure` slot that takes a `media="<id>"` on a `/work/<slug>` study (`media-parts.tsx`, `MediaSlot`). Not the bare `<Media>` tag in MDX.

**What:** a button covers the thumbnail (`aria-label` "Enlarge image|video: <alt>"). Click opens a modal `<dialog>` with the picture fitted to 92vw × 90dvh; a video plays as a muted loop, no controls.

**Actions:** click the thumbnail to open; click anywhere on the lightbox, the × button or Esc to close. A double-click is one open, not an open and a dismiss. Esc closes only the lightbox; the next Esc steps the drawer. Focus goes to × on open and back to the thumbnail on close.

**States:** thumbnail hidden while open; opening FLIPs from the thumbnail, closing flies back to its current rect (from wherever the flight is if the close lands mid-open). Reduced motion: 150ms crossfade, no flight.

**Motion:** see `docs/design-system/motion.md`, "Case-study media zoom".

**Tests:** `src/components/work/media-zoom.test.tsx`.
