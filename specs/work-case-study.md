# Work case study

Route: `/work/[slug]` (`Reader`), in the drawer panel. `/play/[slug]` reuses the same frame (`PlayReader`, same header).

## Content

- Footer with a mouse (pf-h2p.48): hover and click are the label text and each title line over its own width (focus ring: one box around both), not the half-width cell; phones keep the cell.
- Back row: Breadcrumb ("Home / Work / <title>"; one "← Work" link below 768), then the header band (`IntroBand` over the shared
  `PageHeader`: title, hairline, Type / Year / Client; below 768 one row, Type at the start, Year and Client hugging their text at the end edge Next project uses, a missing fact closes up), the MDX body, and a Previous / Next footer (`ProjectNav` in `parts.tsx`; `prevWork` / `nextWork`). No hero image.
- Body: prose (`.wd-p`, 68ch cap), figures, media rows, contact sheet, notes/footnotes, brief, table. Masonry rows server-render the 3- and 2-column deals (CSS picks one; <768 stacks); hydration keeps only the live deal.
- Figures, contact-sheet tiles and step-figure slots open the media zoom (`specs/media-zoom.md`); bare MDX `<Media>` tags do not.
- Parallax (pf-3x9.165): figure images and clips drift inside their own frames as the reader scrolls (`--parallax-travel` 0.1); frame, layout and text hold still. Not the header, step figures, contact sheets, native-control clips, or a manifest with `"parallax": false`. Reduced motion or no view timelines: whole and still (`motion.md`, "Media parallax").

## Geometry (layout v4; see `docs/design-system/spacing-layout.md`, Reader)

- From 768 the reader is the drawer's shared grid (`--wd-grid-cols`: meta 80 | content | aside 200; `docs/design-system/drawer-grid.md`),
  scaled by `--fit`. Breadcrumb, Year, title, media, body and h2 labels share one left edge. Below 768: one column.
- Header cells: Type at the start, Year and Client flush right on Next project's edge, each as wide as its own text so the visible Year to Client gap is 24px (16 at 320) at every width. A value too long for its space stays one line and ticks like the breadcrumb (`Ticker`; `motion.md`); the client gives way first. Reduced motion wraps it. Prose cols 1-2 (68ch cap), h2 `1 / -1` above its block,
  margin notes and captions in the aside. Figures and contact sheet `1 / -1`. "Top" rail sits in the right margin (44px min).
- All spacing comes from the `--reader-*` tokens; type from the `--text-*` scale. Header to first figure equals last figure to footer (56px);
  below 768 it is 32px, figures sit 24px apart (stacked rows too) and the footer keeps 56px (`spacing-layout.md`, Phone reading rhythm).

## Actions and states

- Footer: one row across 1-12 under one hairline, shared by content (pf-h2p.48): a short title keeps its width, two
  long ones split it, Previous flush left and Next flush right. Titles and labels stay on one line; from 768 a title over its
  share ticks (`Ticker`), and wraps under reduced motion. Below 768 a name's window is about a word and a half (10ch);
  a longer name ticks inside it (same `Ticker`; under reduced motion it stays still and faded, never wraps); one over the cap by less than the fade (24px) shows whole,
  Next's box sits at the end edge and starts at the name's first letter, and each side takes half the row
  (pf-h2p.48). First's Previous is the last study, last's Next the first.
  Titles only at every width, no arrows and no image in the phone footer (Dat, 2026-12-22). Below 768 (`project-nav.css`) each side's
  whole box is its target. Hover (fine pointer) or focus-visible shows the study's thumbnail (`specs/work-list-preview.md`) and draws a 1px underline from the anchored edge (left; Next right from 768). aria-labels "Previous project: X" / "Next project: X".
- Breadcrumb Home closes and Work steps back; Esc closes; "↑ Top" rail, except on a phone (`specs/back-to-top.md`); scroll ruler beside the column.
- Case-study media: click an image or video to open the zoom dialog; click it, the × button or Esc to close (the next Esc steps the drawer).
  Open FLIPs 450ms in-out cubic, close 300ms the same curve; the scrim, frame shadow and close button start with the flight, not the decode wait (250ms cap; video keeps its time). Night draws no frame shadow: on the near-black scrim it reads as a halo.
- Zoom gallery: ArrowLeft / ArrowRight step through the study's media in reading order and wrap at both ends; the dialog
  names the current figure for assistive tech. Close returns focus to the opener. After a step, close fades in place (the
  opener's thumbnail may be out of view); from the opener it still flies back to that thumbnail.
- Close to the homepage: the study content exits first (opacity 0, 7px down, 8px blur, 160ms accelerate) with the panel, scrim and nav holding still, then the 300ms panel flight runs (sequenced, pf-3x9.56); playing videos freeze on their frame at close start and resume on a re-open; reduced motion keeps the plain fade. The homepage card the panel lands on holds its face under the flight and fades it in (240ms, 7px up, 8px blur) as the panel goes (pf-3x9.58). The work index closes the same way (pf-3x9.57). Firefox Back has no exit (pf-3x9.53).
- Drawer clips and sound: only clips still inside the open panel resume after an interrupted close; a landed close drops the held list, so a closed study's unmuted video never replays under the next drawer (pf-3x9.79).
- Exit snapshots (study → index, Back ghost) freeze each `<video>` on its current frame instead of snapping to frame 0 (pf-3x9.55).
- Hover (>=768, fine pointer): the header, section, notes and Prev/Next hairlines light under the cursor like the
  homepage frame lines — one primary pool within 80px, 160ms fade; reduced motion fades the whole rule.
- Open morph targets the panel (`use-morph.ts`). Every block, the header rule and the breadcrumb enter at once, on the first
  frame of the panel's rise (Dat's pick, pf-3x9.150): no lead, no stagger, 900ms, 10px rise, 10px defocus; the header rule also
  draws scaleX 0 to 1 and h2 rules draw with their block. One class, `wd-enter-with-panel` (`motion-tokens.md`, "With-panel
  entrance"). Direct load and Previous / Next: the same, with no panel to follow. Closing or reopening mid-entrance carries it on.
- A direct load enters from first paint, without waiting for the bundle; hydration, early or late, replays nothing. Body blocks fade from 0.01, not 0, so the opening media counts for LCP.
- Phones: the same in 220ms, no blur; the panel opens in 360ms.
- `/play/<slug>` enters the same way, through the same class (pf-3x9.160). Not the canvas study: it has its own intro.
- Reduced motion: opacity-only, no per-item animation, no line draw.

## Video controls (pf-2qb.9)

- Opt-in per clip: `"controls": true` in `content/media/<id>.json` (Growth Factors, NIOD main film, Oceanly | Attitude, Metaview, Eroxon). Every other clip stays a muted loop with no bar. Every clip with controls (bar or native) starts muted (pf-3x9.105); an unmute carries to the lightbox and the study's other clips, and is forgotten once the study unmounts. If the browser refuses autoplay the clip stays paused on the poster with the bar forced visible. Starting one inline clip that has sound pauses the others.
- Case-study video slots (`Figure`, `MediaSlot`) draw a transport bar over opted-in clips: play/pause, current time, scrubber, total, and mute when `hasAudio`. HLS clips keep native controls.
- Intro (pf-3x9.107): the bar is up from the clip's first frame and enters with it, then fades 3s after the clip is playing and at rest; once per open, the 3s restarts if scrolled away before the end. Native (HLS) controls excluded.
- Otherwise hidden at rest; fades in on hover (`.wd-zoom:hover`, the enlarge button covers the clip) or keyboard focus inside (`:has(:focus-visible)`, never `:focus-within`: a mouse click leaves the button focused and would pin the bar open); always visible under `(hover: none)` and reduced motion; held visible while scrubbing.
- Scrubber: pointer-capture drag or click, pauses during drag and resumes if it was playing; arrows seek 5s, Page keys 10%, Home/End. A user pause stays paused through scroll in/out until the reader plays.
- Volume: the mute button opens a 0-100% slider on hover/focus (arrows 5%, Home/End); 0 mutes, raising unmutes, unmute restores the last level; hidden on touch (OS owns volume) and under 360px. Clicks on the bar do not open the lightbox.
