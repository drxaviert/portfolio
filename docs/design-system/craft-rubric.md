# Craft rubric

A review gate for any UI change. A reviewer scores seven criteria from 1 to 3 and writes the
evidence next to each score. We use it once per branch, after Dat approves the look and before the
PR; we do not run it after every iteration round.

## How to score

| Score | Meaning |
| --- | --- |
| 1 | Fails. The criterion is broken or ignored. |
| 2 | Acceptable. Meets the rule with small, named gaps. |
| 3 | Exemplary. Meets the rule and a later change would not weaken it. |

**Pass:** no criterion scores 1. A 2 is a pass; list its gap as a follow-up issue.

**Evidence must be specific.** Cite a class, token, value or measured width. "Rows use `py-3` and
`gap-3`" is evidence. "Feels balanced" is not, and a criterion with no evidence scores 1.

Foundation pages hold the rules these criteria check. Each criterion names the page to read.

## Criteria

### 1. Hierarchy

One thing leads on each screen, and the order of the rest is readable without colour. Read
[typography.md](./typography.md) and [radii-shadows-borders.md](./radii-shadows-borders.md).

- 1: two elements compete for first read, or primary and secondary share a size and weight.
- 2: the order is clear; one secondary element is slightly heavy.
- 3: size, weight and surface step down in order, and removing colour keeps the order.
- Evidence example: "title `text-title-fluid` / `font-semibold`; body `text-body`; meta `text-xs text-on-surface-variant`".

### 2. Rhythm and spacing

Spacing comes from the 4px step and repeats. Related items sit closer than unrelated ones. Read
[spacing-layout.md](./spacing-layout.md).

- 1: arbitrary pixel values, or equal gaps between related and unrelated groups.
- 2: on the step; one gap is inconsistent with its siblings.
- 3: one gap per level, the same in every instance, derived from tokens.
- Evidence example: "rows use `py-3`, groups `gap-8`, card inset `p-8` at md and up, `p-5` below".

### 3. Type

Sizes, weights and leading come from the scale. Nothing readable is below 12px. Read
[typography.md](./typography.md).

- 1: raw px sizes, a 700 weight, or readable text under 12px.
- 2: all tokens; one line-height or tracking value is ad hoc.
- 3: tokens throughout, unitless leading, balanced or pretty wrapping where lines break.
- Evidence example: "`text-body` reading copy at `--leading-prose`, labels `font-medium`, kicker `0.09em` uppercase".

### 4. Colour and phase fidelity

Every colour is a role. The surface reads right in dawn, day, dusk and night. Read
[color.md](./color.md).

- 1: a hex or `--palette-*` in a component, a phase check in component code, or a border on a card.
- 2: roles throughout; one phase shows weak contrast.
- 3: roles throughout, checked in all four phases, `shadow-card` for edges, forced-colours edge present.
- Evidence example: "`bg-surface-container` + `text-on-surface`, `shadow-card`; checked at `data-phase` dawn/day/dusk/night".

### 5. Motion job-fit

Each animation has one of the four jobs and uses its tokens. Read
[motion-tokens.md](./motion-tokens.md).

- 1: `transition: all`, a copied literal curve, no reduced-motion handling, or an ambient layer that blocks input.
- 2: tokens and a job; one duration is longer than the job needs.
- 3: job named, tokens used, exit shorter than entrance, reduced motion keeps the state change.
- Evidence example: "feedback: `--duration-short-3` + `--ease-decelerate`; reduced: opacity only at `--duration-short-2`".

### 6. States and accessibility

Every interactive element has hover (fine pointers), focus, active and disabled states where they
apply, and a hit area of at least 44px on coarse pointers. Read
[radii-shadows-borders.md](./radii-shadows-borders.md) and [components.md](./components.md).

- 1: no visible focus ring, a target under 44px on touch, or text below contrast.
- 2: all states present; one state is plain.
- 3: all states, `var(--focus-ring-w) solid var(--primary)` focus ring with offset, +6px coarse hit area, correct labels and roles.
- Evidence example: "focus `outline: var(--focus-ring-w) solid var(--primary)` offset 2px; `(pointer: coarse)` pad 6px".

### 7. Responsive live resize

The layout is right at 390, 700, 1000 and 1440 px, and at every width while the window is dragged.
Read [spacing-layout.md](./spacing-layout.md).

- 1: horizontal scroll, clipped content or a layout that only works at the four test widths.
- 2: fine through the drag; one breakpoint shows a visible jump.
- 3: compositions scale by `--fit`, reading pages clamp, nothing jumps through a continuous drag.
- Evidence example: "frame `max(--fit-min, min(1, 100vw / 1440, 100dvh / 910))`; reader width `clamp()`; checked by dragging 1440 to 390".

## Score sheet

Copy this block into the issue. Fill every line.

```text
Branch / URL / widths checked:
1 Hierarchy          [1|2|3]  evidence:
2 Rhythm and spacing [1|2|3]  evidence:
3 Type               [1|2|3]  evidence:
4 Colour and phase   [1|2|3]  evidence:
5 Motion job-fit     [1|2|3]  evidence:
6 States and a11y    [1|2|3]  evidence:
7 Responsive resize  [1|2|3]  evidence:
Result: PASS if no 1. Follow-ups for each 2:
```

## Using it in a reviewer brief

A reviewer-worker brief says: score the branch against `docs/design-system/craft-rubric.md`, paste
the score sheet into the issue, and list the per-PR URL, widths and interactions to check with the
expected result for each. The orchestrator reads the issue verdict, not the diff.
