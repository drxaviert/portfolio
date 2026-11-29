# 0003. Motion has four jobs, including ambient

- Status: accepted
- Date: 2026-11-29
- Issues: pf-5lp, pf-5lp.18

## Context

Our motion principles named three jobs: feedback to input, continuity across a state change, and
attention. The horizon runs two long background loops (`--duration-ambient-1` 16s breathe,
`--duration-ambient-2` 110s drift) that fit none of them. They have no trigger and they never end.

## Decision

Ambient is a fourth job with its own limits: a cycle of at least `--duration-ambient-1`, never
blocks or moves input targets, paused or static under `prefers-reduced-motion`, and at most one
ambient layer per view.

## Consequences

- Reviewers can fail ambient motion on a stated rule, not taste.
- A new decorative loop must reuse the existing ambient layer or replace it.
- Ambient tokens stay in the `ambient` family of the duration scale; short and medium tokens are
  for the other three jobs.

Related: [motion-tokens.md](../motion-tokens.md).
