# Home carousel

Route `/` (desktop, `md` and up). The Selected work row: one wide featured card and three narrow ones; the rest wait off the right end. Source: `src/components/home/carousel/`.

## Inputs (every one goes through `step()` in `home-carousel.tsx`)

- ArrowRight / ArrowLeft with focus on a card: one step. Holding the key glides at 360ms linear (`holdStep`).
- Click a narrow card: steps to it (1-3 slots). Click the hover-peek card on the left edge: one step back.
- Pointer entering/leaving the left edge opens/closes the peek (`glideTo` re-aims a run in flight).

## Motion

- Step from rest: 900ms (`stepDuration`, +15% per extra slot) on `quick` (0.25 0.8 0.25 1). All cards share one progress, so they never cross.
- A step while one runs retargets from the drawn poses on the retarget spring, opening at the lead card's drawn speed (no velocity jump). See `docs/design-system/motion.md`, "Home carousel - one retarget model".
- Left edge: the row mask follows how far a card is past the column's edge, so the arriving card is never dimmed once it is home.
- Right edge: a card crossing the column's right end reuses the peek's right-edge fade and blur copy, strength by how far its end is past the edge (0 at rest), ramp anchored to the column edge. Nothing is switched at the settle (`docs/design-system/motion.md`, "the right edge is one primitive").

## States

- Reduced motion: nothing moves; the changed slots crossfade (`CROSSFADE_MS`).
- Live resize: `sync()` re-measures and lands every card at rest. Returning from the drawer restores the offset (`carousel-memory.ts`).
- Wrap at both ends uses seam copies (ghosts) that fly in from the far end.
- A reversal that cannot be re-aimed without stacking cards glides the run home (350ms), then plays the step from rest; further presses join it. Cards never jump.
