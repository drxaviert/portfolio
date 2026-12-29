# Home carousel

Route `/`. Desktop (`md` and up) is a horizontal row; the phone (<768px) section is at the end. The Selected work row: one wide featured card and three narrow ones; the rest wait off the right end. Source: `src/components/home/carousel/`.

## Inputs (every one goes through `step()` in `home-carousel.tsx`)

- ArrowRight / ArrowLeft with focus on a card: one step. Holding the key glides at 360ms linear (`holdStep`).
- A card is announced as what activating it does (`clickAction`, the same rule `onActivate` follows, every layout): the front one is a link named for its study, the others are buttons named "Show <study>" (pf-3x9.155). It is one `<a href>` throughout, only its role and name change, so focus, the crawlable link and ctrl/middle-click are kept. Enter and Space both step, once per press; the key's repeats neither open the study nor scroll (`onPressKey`). Parked cards, wrap copies and the peek are not exposed.
- Click a narrow card: steps to it (1-3 slots). Click the hover-peek card on the left edge: one step back.
- Pointer entering/leaving the left edge opens/closes the peek (`glideTo` re-aims a run in flight).

## Motion

- Step from rest: 900ms (`stepDuration`, +15% per extra slot) on `quick` (0.25 0.8 0.25 1). All cards share one progress, so they never cross.
- A step while one runs retargets from the drawn poses on the retarget spring, opening at the lead card's drawn speed (no velocity jump). See `docs/design-system/motion.md`, "Home carousel - one retarget model".
- Left edge: the row mask follows how far a card is past the column's edge, so the arriving card is never dimmed once it is home.
- Right edge: a card crossing the column's right end reuses the peek's right-edge fade and blur copy, strength by how far its end is past the edge (0 at rest), ramp anchored to the column edge. Nothing is switched at the settle (`docs/design-system/motion.md`, "the right edge is one primitive").

## States

- Reduced motion: nothing moves; the changed slots crossfade (`CROSSFADE_MS`).
- Live resize: `sync()` re-measures and lands every card at rest. The offset is kept in `sharedOffset` (`home-carousel.tsx`), so when the other orientation comes into view it shows the same work. The drawer does not remount the homepage.
- Under a drawer: every card keeps its mounted clip, only paused, however the drawer opens or closes, so a side card comes back on the frame it stopped on, with no poster in between (pf-3x9.184). The front clip plays again from the first frame of the close; a side card only if the pointer is still on it. `docs/design-system/motion.md`, "Card / About open".
- Wrap at both ends uses seam copies (ghosts) that fly in from the far end.
- A reversal that cannot be re-aimed without stacking cards glides the run home (350ms), then plays the step from rest; further presses join it.
- Any run cut short (that reversal, a caught slide let go, the peek turning round, a frozen step released) goes home on one plan, `restPlan` through `glideToRest`: cards keep their order, so none jump or cross. See `docs/design-system/motion.md`, "one plan to rest" (pf-3x9.144).

## Phone (<768px): vertical stack

One engine, orientation-parametrised (`AXIS` in `carousel-math.ts`); the phone uses `AXIS.vertical`. The horizontal row slides too, by touch only (`AXIS.horizontal.drag`, pf-3x9.147).

- Layout: 3 slots stacked, main card at the bottom, two narrow ones above; ratios 753:180:83, 12px gaps, stack length `clamp(360, 100dvh - 108, 900)` (`MOBILE_STACK`, `src/lib/home-frames.ts`). Top band (now-playing + Play) and the viewport edge-blur bands are hidden under `md`. Short lists (n <= 3) fill fewer slots; peek is off on touch.
- Tap: a small card jumps by its slot distance; the main card opens the work. A tap runs no hover logic (no hover-to-play, warm-up or peek; `src/lib/hover-capable.ts`) and does not re-stack the tapped card: the slide raises its z-index on keyboard focus only (`.car-slide:has(:focus-visible)`), not on a tap focus (pf-ay5.24).
- Peek cards show the work's poster (the clip's first frame) cropped to the card, from the same `<img>` the card keeps as it becomes the main card; no video mounts in a peek, titles stay hidden (opacity 0) on non-main cards. Missing poster: flat placeholder.
- Keyboard: Up/Right forward, Down/Left back.
- Vertical only (decision, Dat 2026-12-21, pf-h2p.32.8): up/down swipes step; a sideways drag is ignored and left to the browser (`stepAxis: "y"`, `touch-action: pan-x pinch-zoom`).
- A tap or a mouse click on the main card while a step or a spring-back is running only catches it, until the card is drawn within 8px of home; from there it opens (`mainAway`, pf-h2p.32.1, pf-3x9.145). The second click of a double-click never opens: double-clicking a side card only brings it forward (pf-3x9.149). Keyboard activation and modified clicks are unaffected.
- Slide (`carousel-swipe.ts`): the stack follows the finger on linear progress. Axis lock 8px; click suppression past 6px; commit at progress >= 0.28 or a flick >= 0.3px/ms, and a flick back cancels (`SWIPE`, pf-3x9.145); release continues on the retarget spring from the drawn poses; a new touch grabs it mid-step, and if that slide is let go early the cards go home from where they are, at the finger's speed.
- Step progress (pf-ay5.26): the card poses, frame size, media inset / caption strip / corner radius and title opacity are all one progress value. A card face's main-ness is `--fc-m` (0 to 1, `feature-cards.css`), animated on the step's own run, so the finger scrubs it 1:1 and a cancel returns it exactly; no css transition on the phone stack's faces. Procedure: `docs/design-system/motion.md` "Gesture-scrubbed step".
- Inset on all four sides while a card is revealed (pf-ay5.27): the stack reveals a card from its bottom (the face is laid out at the main card's length, the crop comes off the top). The face's clip top is `--fc-top` = crop + `--fc-i`, the crop read from layout (`--car-wide` minus the slot, `--fc-crop`), so the top inset opens from the card's visible top edge with the left, right and bottom on the same `--fc-m`. At rest the crop is 0.
- Touch: `claimsAxis` makes the whole stack claim vertical drags (`touch-action: pan-x pinch-zoom`) unless the viewport is short (`mq.shortStack`, max-height 467.98px), where the page scrolls (`manipulation`).
- Landscape phone (pf-h2p.29.4): the horizontal row follows a sideways touch drag 1:1, left forward and right back, committing or springing back on the stack's own numbers (`stepAxis: "x"`, touch only, also a touch screen from 768px up; `touch-action: pan-y pinch-zoom` on coarse pointers), and the home nav is pinned to the bottom of the screen on the cards' column (`nav-dock.css`, pf-h2p.29.1).
- Cards before JS: the server CSS already is the final stack, faces at the main card's length and cards placed by `--car-x` as the script does, so nothing moves or re-crops when it takes over (pf-h2p.81). `pnpm check:shift` measures it; `docs/design-system/spacing-layout.md`, "Nothing moves on load".
- Nav before JS: the phone dock's place is CSS alone, the same on every page (`nav-dock.css`, `--nav-dock-bottom` in `globals.css`), so it paints in place without JS (pf-h2p.7).
- Loading: posters for cards near the visible slots with the page (`posterNear`), then, once the front one is in, for every card within one step (`posterAhead`, every layout; not on Save-Data); the hidden top band's images are lazy, so a phone never fetches them. Procedure: `docs/design-system/responsive.md`. `overscroll-behavior: none` on the phone home.
- Edge blur (pf-ay5.29 bottom, pf-ay5.32 top): both ends of the stack melt through the desktop `BlurStack` in a sibling box (`.car-stack-blur[data-edge="top|bottom"]`): on while a step runs, hidden at rest, above the cards, below the dock, no taps. Not a `mask-image` on the row, so no mask sits over the playing `<video>` (Android blink, pf-ay5.24; media.md "No masks or clips over video"), and not a surface-coloured gradient, which showed as a bar over the horizon glow.
- Backward steps enter as a seam copy whose face mounts late: its main-ness is `--fc-sm` on its slide, run on the step like every card's `--fc-m` (`mainOf`), so down and up scrub the same inset, strip, radius and title (pf-ay5.28).
- Backward steps: focus parks on the section while the ghost card enters, then moves to the real card at settle (every backward step).
- Reduced motion: crossfade, no finger tracking.
- Phones: no gate (pf-ay5.33); the root layout mounts none, so `?gate=on` and old session flags do nothing. The listening tuner is hidden under 768.
- Known gaps: real phone / iOS Safari unverified. Phone visitors reach every route (/about, /work/<slug>, /play), each with its phone layout (`docs/design-system/responsive.md`); tapping the main card opens the drawer, browser back returns to the stack. The phone-only home rules (`overscroll-behavior: none`, hidden edge-blur bands) apply to the home page only: scoped with `:not([data-home-covered])`, so a drawer at rest keeps normal overscroll and its bands.
