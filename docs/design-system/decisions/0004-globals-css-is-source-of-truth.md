# 0004. `globals.css` is the source of truth

- Status: accepted
- Date: 2026-11-29 (records a decision shipped earlier)
- Issues: pf-5lp.3, pf-5lp.15.4

## Context

Tokens were first sampled from Figma on 2026-11-14 (`tokens.md`). The code then moved: tokens were
added, and a few values changed. Two sources drift.

## Decision

`src/app/globals.css` and `src/lib/theme.ts` are the source of truth. Figma and the docs follow
them. The docs record current values, including ones that are not on a tidy scale. We document, we
do not bulk-snap (pf-5lp.3, and the rejected scale-snap, pf-5lp.4).

## Consequences

- A value that disagrees with the code is a bug in the doc.
- `tokens.md` stays as a historical Figma record and is not updated.
- New tokens go into `globals.css` first, then the foundation page in the same change.
- Line numbers in the docs can lag; token names do not, and are what a reader should search for.
