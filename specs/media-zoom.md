# Case-study media zoom

**Where:** every `Figure`, `ContactSheet` and `StepFigure` slot that takes a `media="<id>"` on a `/work/<slug>` study (`media-parts.tsx`, `MediaSlot`). Not the bare `<Media>` tag in MDX.

**What:** a button covers the thumbnail (`aria-label` "Enlarge image|video: <alt>"). Click opens a modal `<dialog>` with the picture fitted to the room between the nav and the dots, in the middle of it, at most 92% × 90% of the screen (`docs/design-system/lightbox-switch.md`, "The room for the picture"); a video plays as a muted loop (silent, no bar) unless its manifest has `controls: true`; then it opens with the inline clip's mute/volume and the same transport bar as the page (play/pause, scrubber with time, mute plus a volume slider when the clip has audio; `controls` on `MediaVideo`). The bar stops click, pointer and key events, so it never closes the lightbox or steps the gallery; Escape still closes it.

**Dots** (pf-3x9.173, `src/components/ui/position-dots.tsx`): one per piece in the study, seven at most; none for a study with one piece. The current one is white, the others dimmer; the row shrinks away only on a side with more pieces. The row has one place, the middle of a band at the foot of the screen (above the home indicator) that every picture is fitted above. It does not move between pieces or during a swipe; only a resize, a turn of the phone or the address bar moves it.

**Dim:** 55% black, and 80% where the nav is a dock at the foot of the screen (below 768, or a phone on its side): `--scrim-lightbox` in `media-zoom.css`.

**Nav:** where it is that dock, it fades out as the lightbox opens and back as it closes (`nav-dock.css`).

**Actions:** click the thumbnail to open; click anywhere on the lightbox, the × button or Esc to close. ArrowLeft / ArrowRight, or a click left / right of the current dot, step through the study's media in reading order and wrap at both ends; a held key is one step. Touch or pen: swipe left for the next piece, right for the previous; the picture follows the finger, and the first piece follows the last. The transport bar, the 24px at each screen edge, vertical drags and pinches are not swipes. A click on the dots or close by them never closes, nor does a press on a control that is let go beside it. A double-click or a double tap is one open, not an open and a dismiss, and one close, not a close and a reopen (`docs/design-system/input-layers.md`). Esc closes only the lightbox; the next Esc steps the drawer.

**Focus:** on the dialog itself on open, back on the thumbnail on close. The arrow keys leave it on the dialog, so × shows no ring while stepping, also when the reader had tabbed to it. Tab goes to the transport bar, if any, then × (with its ring; Enter and Space close). Arrow keys on the scrubber or the volume slider work the slider.

**Screen readers:** the dialog is "Media viewer" (its alt in a study with one piece); the live region says "3 of 7: <alt>" once the open has landed and on each step; the dots are hidden from them. Previous and Next buttons lie over the row for a phone's screen reader, outside the Tab order (the arrow keys do the same).

**States:** the thumbnail stays visible until the full-res picture decodes (250ms cap), then `data-flying` hides it and the open FLIPs from the thumbnail. Closing flies back to its current rect (from wherever the flight is if the close lands mid-open) and re-shows the thumbnail only after the flight and the seek land. A video keeps time across the flight: seeded from the thumbnail, the thumbnail pauses once the lightbox plays, and on close it seeks to the lightbox time + 300ms. Reduced motion: 150ms crossfade, no flight.

A drifting thumbnail (parallax, pf-3x9.165) shows a cropped, slid picture: the picture inside the lightbox flies from that crop to whole and back on the same clock (`pose.ts`), so neither end jumps.

**A step by key or dot** (the switch every lightbox shares, `docs/design-system/lightbox-switch.md`): one frame goes from the old picture's size to the new one's in 300ms, 12px corners throughout, while the pictures crossfade inside it in the first 180ms; none is stretched, none shows outside the frame, and nothing slides. Two of one size just crossfade. The old one holds until the new one is decoded (250ms cap). Steps during a step go on from the frame on screen, never queue and end on the piece asked for; during a swipe they join its motion. A clip comes in as its poster and plays when the step is over, its transport bar with it; the one that leaves stops at once, and the page's own clips stay quiet until the lightbox closes. Closing mid-step flies the frame on screen home. A resize lands the step. Reduced motion: a 160ms crossfade, no change of size.

**Swipe:** `use-zoom-swipe.ts`, on the playground viewer's gesture (`bind-viewer-swipe.ts`, `viewer-swipe.ts`; its strip opened with `loop`, which the viewer does not use). With a touch screen the pieces either side are mounted once the open has landed: images in the size they are drawn (the file the page already has), clips as posters. A piece that is swiped in gets its full image, or its clip, when it stops (`zoom-piece.tsx`).

**Motion:** see `docs/design-system/motion.md`, "Case-study media zoom".

**Tests:** `media-zoom.test.tsx` in `src/components/work`; `turn.test.ts`, `morph.test.ts`, `pose.test.ts` and `one-switch.test.ts` in `src/components/lightbox`; `position-dots.test.tsx` and `position-dots-model.test.ts` in `src/components/ui`; `src/components/canvas/bind-viewer-swipe.test.ts`.
