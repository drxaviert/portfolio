# Adding or changing a token (pf-5lp.70)

One path for every token, so a new component gets its values the same way as the last one.
`src/app/globals.css` is the source of truth ([ADR 0004](./decisions/0004-globals-css-is-source-of-truth.md)); these docs
describe it, and `src/lib/design-docs.test.ts` fails when the two part.

## First: do you need one?

| You have | Do |
| --- | --- |
| A value a token already holds | Use the token. Same meaning, same value: do not add a second name. |
| A colour that differs per phase, or a component that wants to know the phase | Add a role. A component never selects on `[data-phase]`, `.dark` or `dark:`. |
| A value two components share for the same reason | Add a token named for the reason. |
| A value one component uses once | Keep it in the component, as a literal or a component variable (`--wd-*`, `--ring-*`). |
| A value that is almost a token's | Keep both. We document values, we do not round them (pf-5lp.3). |

## Add a colour role

1. Name what it is for, not what it looks like: `--annotation`, not "bright blue".
2. Set it in **all four** phase blocks in `globals.css` (`:root, [data-phase="day"]`, dawn, dusk, night), even when three
   are the same. Do not define it once on `:root` from another role: a `var()` resolves where it is declared, so a
   phase preview on part of a page would keep the page's phase.
3. Read a primitive (`--palette-*`) in the phase blocks only. An overlay may be a plain `rgb()`.
4. If a Tailwind class needs it, add `--color-<role>: var(--<role>)` to `@theme inline`.
5. Read it in the component with no fallback. A fallback hides a missing token.
6. Add its row to the role table in [color.md](./color.md), section 2, and to a colour group in
   `src/lib/design-system-content.ts` so `/design-system` shows it. A cell is a primitive (`blue-600`), a value, "as Day"
   or "not set"; the test understands all four.

## Add any other token

Put it where its family lives. A type or leading token that only a component's stylesheet reads goes in
`@theme static`: Tailwind leaves a plain `@theme` token out of the build when no class uses it. Then add one row,
`| --token | value |` with both in backticks, to the page that owns the family.

| Family | Block in `globals.css` | Page |
| --- | --- | --- |
| Type, leading, radius, breakpoints, spacing | `@theme` | [typography.md](./typography.md), [radii-shadows-borders.md](./radii-shadows-borders.md), [spacing-layout.md](./spacing-layout.md) |
| Curves and durations | the motion scale | [motion-tokens.md](./motion-tokens.md) |
| Nav, drawer and page geometry | the geometry `:root` block | [spacing-layout.md](./spacing-layout.md), [drawer-grid.md](./drawer-grid.md) |
| The dialog scrim, ambient shadows, art card | the phase-independent `:root` block | [color.md](./color.md), section 5 |

## Change a value

1. Change it in `globals.css`. That is a visible change: Dat picks it.
2. Run the test. It names every table row that still has the old value.
3. Search `docs/design-system` and `specs` for the old number and the old mechanism. The test reads tables, names
   and file references; it cannot read prose.
4. Prove a change that should not be visible: compare the computed styles of every element that reads the token,
   before and after, in the four phases, at a phone, a tablet and a desktop width, in each state (hover, focus, playing).

## Keep a value in TypeScript

Only when a script needs it before the stylesheet loads, inside a React commit, or on a clock no stylesheet plays.
Otherwise read the token (`src/lib/motion-tokens.ts`). A value kept twice gets a line in the test's last group, "values
written in TypeScript and in CSS", so the two cannot part.

## What the test checks

- Every `| --token | value |` row, and every phase column, equals `globals.css`.
- Every token named in the docs and specs exists, and every token in `globals.css` is named on a living page.
- The four phase blocks set the same names.
- No component reads a primitive or the phase. The exceptions are listed in the test (`EXEMPT`), each with its reason.
  An entry is one declaration, one rule or one class, not a file: a second use in the same file fails.
- Every token has a reader on a public page. The exceptions are listed the same way.
- No doc cites a line number, and every `file` + `symbol` pair exists.
- Values kept in TypeScript equal their tokens.

When it fails, fix the side that is wrong. Add to a list in the test only with a reason that would convince a reviewer.
