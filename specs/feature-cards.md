# Feature cards

Route: `/` (the homepage carousel: a row, and a vertical stack below 768). Shipped in pf-3x9.45 from the pf-3x9.44 prototype (route removed in pf-3x9.48); the homepage is the reference.
Code: `src/components/home/feature-cards/` (feature-cards.tsx, face.tsx, feature-cards.css), a copy of the prototype's own code; covers resolved in `home-screen.tsx`.

## Content

- Cover media in the carousel cards, variant C (bleed), chosen by Dat. A (overlay), B (hover reveal) and the inset small-card mode were rejected.
- Same architecture as the prototype: the faces are portaled into the carousel's empty `.car-content` boxes, so a step never re-renders them and the carousel's step-mode `transition: none` does not reach them. Before hydration each slide server-renders a static stand-in face (poster + title, no video, `face.tsx` FaceFallback); the portal faces replace it in the same commit.
- Covers: from `workCardMedia(work, "card")` (src/lib/work.ts), the drawer's rule (thumb clip, else thumb still, else cover still). The poster is the full-size jpg; the main card plays the full `mp4` encode (1920x1080), not the 480p canvas clip the drawer rows use, because the main card is ~745x411 CSS px at 1440 (~1490 wide at DPR 2) and the 480p clip upscaled soft over its sharp poster (pf-3x9.50). Muted, inline; a drawn-scene cover is a flat dark frame.
- Work Playground and Personal are not cards (`CAROUSEL_HIDDEN` in home-screen.tsx); they stay in the /work drawer. 18 cards, looping.
- Main card: media inset 12px (7px below 768) on top and sides, plus a 78px caption strip with the title
  (24px). A title that needs two lines at the card's width wraps (balanced) and that card's strip
  grows by one line (`data-fc-lines`, pf-h2p.32); no ellipsis. Media radius 8px at 1440 (5px at 390).
- Non-main slim and peek cards: full-bleed media, no title, no ring, glow or shadow.
- The carousel loops natively; there is no "More work soon" card.

## Actions

- ArrowLeft / ArrowRight step the carousel once focus is inside it (a card link); body focus does nothing.
- Click a peek to step to it.

## States

- Entering main: clip inset, title and edge glow fade in on `--duration-medium-8` /
  `--ease-emphasized-decelerate`.
- Title leaving main: `--duration-short-2` / `--ease-accelerate`.
- Resume (pf-3x9.51): a clip remembers where it stopped (per src, face.tsx `resumeAt`). Once its card has been away from the front slot and the video unmounts, the clip seeks back to that time when it plays again. The card keeps its last frame while away (pf-3x9.59, below), not the poster. A drawer never unmounts a clip, it only pauses it (pf-3x9.184).
- Backward steps (ArrowLeft) move every card one slot, also when interrupted mid-glide: the entering seam copy leads over a main parked at the right end, a card still leaving left returns straight to its slot, and one already past the left edge keeps leaving instead of sweeping across the row (carousel-math.ts `landingEntity`, `retarget`).
- Resume on a remote clip (pf-3x9.54): the remembered time rides in the `<video>` src as `#t=<s>` (applied by the engine while loading, so the first frame is the resumed one), and a seek is re-checked on `loadedmetadata`/`loadeddata`/`canplay`/`playing` (4 tries) in case the engine dropped it. The time is also kept on `timeupdate`, and an unmount before the seek held keeps the older saved time. R2 serves `Accept-Ranges: bytes` + 206, so seeking needs no hosting change; a host without ranges cannot resume at all.
- Rapid arrows (pf-3x9.54): a backward interrupt lines its entering copies up left of the card ahead (`leftChainFrom`) and the cards it pushes out right leave as one group, so none share a spot; `planStep` simulates the plan and, if two visible cards would still overlap or one would cross the row, finishes the run in flight and plans from rest. The seam copies are hidden in the settle itself, so none draws at its start pose for the frame before it unmounts.
- Clips pause as they leave (pf-3x9.54, pf-3x9.62): the front card (seam copy included) mounts its clip as the step starts, from its saved time. The card that left the front keeps its `<video>` element for its run plus 200 ms (`holdFor`: 1.1 s after a one-card step, 1.37 s after a three-card one; one former card kept) but is paused in the commit that follows the step's slot change (feature-cards.tsx flushes it synchronously; face.tsx `Video` `paused`), so it stops on the first frame of the glide instead of playing through it. A card brought back inside that time plays on in the same element (no remount, no seek, no blank frame); after it, the element unmounts and the held frame (below) shows. 2-3 `<video>`s exist mid-slide, one of them running (4 at most while a backward step's incoming card is both seam copy and parked main). While the front changes faster than every 260 ms (a held key) new clips wait until it settles. feature-cards.tsx `active`/`kept`/`holdFor`/`MOUNT_QUIET_MS`; cards are matched to their study by slug (`data-item`), never by a label; the hover peek's copy and blur layers never play.
- Seam copy into main (pf-3x9.62): the copy that carries a card in through the seam on a backward step is the card in slot 0 for the glide, so it is `lead` (main). It mounts non-main, and `Face` `enter` flips it to main after the style is computed, so its inset, caption strip and title run the same 700 ms `--fc-*` transitions as the real card behind it. Before this the copy stayed non-main and the real card's transitions ran off screen, so the inset, caption and title snapped in when the copy hid at settle.
- Held arrow key (pf-3x9.54): a repeating keydown is a glide, not an interrupt per repeat. Steps run 360 ms linear and the next starts once the run in flight is 60% through and the plan from the drawn poses is clean (else that repeat is skipped, never a snap); home-carousel.tsx `holdStep`. Under reduced motion repeats cross-fade at most every 160 ms. The first press and release keep the normal 900 ms ease.
- Held frame (pf-3x9.59): when a clip’s element goes (keep-alive end; a drawer opening is not one, pf-3x9.184) the unmounting `<video>` draws its current frame to a canvas (face.tsx `holdFrame`, one per clip, sized to the card at DPR, max 960 wide; released by `clearFrames` on unmount). `HeldFrame` shows it over the poster and the video, so the card holds the frame it stopped on, also under `/work`, `/about`, `/play`. On return the resumed clip plays under it from the saved time and the canvas hides once the clip has painted a frame at that time (`requestVideoFrameCallback`, or 120 ms after `playing`; 2 s at most). A cross-origin clip taints the canvas, which still displays; nothing reads it back, so no CORS change. A clip with no loaded frame holds nothing (poster). Blur copies and the hover peek hold nothing.
- Inset media centering (pf-3x9.60): `.fc-media` is shifted `translateY((--fc-i - --fc-bottom) / 2)` so the inset media centers in the clip-path window (the caption strip makes the bottom cut deeper than the top). 0 on non-main cards; the tokens animate with the clip.
- Reduced motion: the transitions are off and the video does not play.
- Drawer open (`/work`, `/about`, `/play`): clips already mounted on the cards stay mounted but paused (no decode, so they never compete with the open flight); a page loaded straight into a drawer mounts none. They play again from the first frame of the close flight (`wd:overlay-closing`), not after the route lands, so the card is moving as it returns (pf-3x9.71; pf-3x9.49/.50 unmounted them and remounted at landing, freezing ~0.5 s). A direct navigation off `/` stays paused.
- 390: the carousel's vertical stack (`specs/home-carousel.md`), 7px inset on the main card.

## Not verified

- Safari, phones, the light phase, live-drag resize, reduced motion.
- First-load entrance (pf-3x9.77): the card body fades from 0.01 (so the title counts for LCP), but the media frame holds at 0.001 (unseen) for the card's own delay (`entrance-soft-hold`, `home-entrance.css`) so no faint preview ghost shows before the card; first entrance only, reduced motion unaffected.
