# 0002. Material-style role names

- Status: accepted
- Date: 2026-11-29 (records a decision shipped earlier)
- Issues: pf-5lp.7

## Context

Tokens first came from Figma with ad hoc names. We needed names that say what a colour is for, and
a surface ladder that already pairs elevation with contrast.

## Decision

We chose Material 3 role names: `surface`, `surface-dim`, `surface-bright`,
`surface-container-low`, `surface-container`, `surface-container-high`, `surface-container-highest`, `on-surface`, `on-surface-variant`, `outline`,
`outline-variant`, `primary`, `on-primary`, `secondary`. Phase values are our own; only the names
and pairing come from Material. We chose these over our own vocabulary because agents and
designers already know them.

## Consequences

- An `on-*` role always pairs with the role it is named after.
- We do not use Material's tonal-palette generator. Primitives are hand-picked in
  `--palette-*`.
- There is no separate "dim" theme; `surface-dim` is a role that is darker in Night.
- Tokens that fit no Material role (`--frame-line`, `--tracker-*`, `--horizon-*`) keep their own
  names and are listed in [color.md](../color.md).
