# 0001. Phases remap roles; components never branch

- Status: accepted
- Date: 2026-11-29 (records a decision shipped earlier)
- Issues: pf-5lp, pf-5lp.7

## Context

The site changes with the time of day: dawn, day, dusk and night (`PHASE_STARTS` in
`src/lib/theme.ts`: 05, 08, 17, 20). A light/dark toggle forks components into two styles. We have
four phases, and a visitor can pin Day or Night or follow the clock.

## Decision

A phase is an axis, not a theme. Each phase block in `src/app/globals.css` sets the same role
tokens (`--surface`, `--on-surface`, `--primary` and the rest) to its own primitives. Components read
roles through the Tailwind `--color-*` bridge and never test the phase. `@custom-variant dark`
matches Night only.

## Consequences

- A new phase is one block of values and no component edits.
- A role added to one phase block must be added to all four, and to the `@theme inline` bridge.
- A component that needs "if night" is a signal that a role is missing.
- The phase change is a whole-page crossfade, not a transition per property.

Related: [color.md](../color.md), [motion-tokens.md](../motion-tokens.md).
