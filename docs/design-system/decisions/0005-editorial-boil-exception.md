# 0005. Editorial boil is an exception to the ambient 16s rule

- Status: accepted
- Date: 2026-12-06
- Issues: pf-3x9.63

## Context

The /about photo annotations are drawn in a Vox-style editorial manner: posterised to 12fps, with strokes that "boil" by swapping hand-drawn variants every few frames. Boil only reads while it keeps moving, so a held annotation must keep cycling. Cycles are 250ms, far under the `--duration-ambient-1` (16s) floor in ADR 0003.

## Decision

We chose to treat boil as an editorial feedback exception, not an ambient layer. It starts and stops with the pointer, so it is not trigger-less, and its clock is its own (`ANNOTATION_FPS` and `BOIL_EVERY_FRAMES` in `annotation-timeline.ts`) rather than a short ambient duration.

## Consequences

Boil may run only while a face is hovered, focused or tapped, and only on the annotation strokes and label. It must stop when idle (the rAF loop ends), end instantly under reduced motion, and never carry text a visitor has to read. Reviewers should reject boil on anything else.

Update, 2026-12-26 (pf-5lp.71): the decision first added two CSS tokens for the clock. No stylesheet read them, so they were deleted; the two constants are the only definition.

## Beads

Recorded on pf-3x9.63.
