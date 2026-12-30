# Design system

We build this site from tokens in `src/app/globals.css` and `src/lib/theme.ts`. These docs record
what the code does today and the rules for changing it. Where a doc and the code disagree, the code
wins and the doc is a bug ([ADR 0004](./decisions/0004-globals-css-is-source-of-truth.md)).

## Layers

```text
--palette-<hue>-<step>      primitives: raw hex / rgba. Read by phase blocks only.
        |
        v
phase blocks                dawn | day | dusk | night. Each sets the same roles.
--surface  --on-surface  --primary  --outline-variant  --shadow-card ...
        |
        v
--color-<role>              Tailwind bridge, @theme inline. bg-surface, text-on-surface-variant.
        |
        v
component recipe            class list or component CSS. Reads roles. Never reads the phase.
```

Type, radius, spacing and motion have the same shape on a smaller scale: a token scale in `@theme`
or `:root`, a utility or `var()` that reads it, and a component that uses the utility.

## Principles

1. **Phases are axes, not themes.** Dawn, day, dusk and night remap the same roles. Adding a phase
   is a block of values, not a fork of components ([ADR 0001](./decisions/0001-phase-model-as-role-remap.md)).
2. **Components don't branch on phase.** If a component needs `if (night)`, a role is missing. Add the role
   ([changing-tokens.md](./changing-tokens.md)).
3. **Roles over values.** We name what a thing is for (`surface-container`, `on-surface-variant`), not what
   it looks like ([ADR 0002](./decisions/0002-material-style-role-names.md)).
4. **Motion has four jobs.** Feedback, continuity, attention and ambient. If we cannot name the job, we do not animate
   ([ADR 0003](./decisions/0003-motion-four-jobs-incl-ambient.md)).
5. **Cards use shadows, not strokes.** One ring in `--shadow-card` is the edge.
6. **Document, don't snap.** We record the values the code runs, even when they are not tidy.
7. **The window is always being dragged.** Layouts hold at every width, not only at 390, 700, 1000 and 1440.

## Foundations

Every foundation page has the same seven sections, in this order:

1. Intent
2. Mental model
3. How the scale works (the value tables)
4. Decisions worth knowing ("we chose X, not Y")
5. Usage
6. Avoid / Prefer pairs, each with a one-line reason
7. Review checklist

| Page | Covers |
| --- | --- |
| [color.md](./color.md) | `--palette-*` primitives, per-phase roles, tracker, horizon and orb tokens, the horizon's blob geometry, colour literals outside the tokens, domain sets (`--art-*`, `--frame-*`, `--play-*`). |
| [typography.md](./typography.md) | Work Sans, `--text-*` scale, weights, line-height, tracking, reader role map, canvas and card type. |
| [responsive.md](./responsive.md) | Phone and responsive layout: the shared wrap rules, fluid display title, `--page-gutter` and safe areas, long-content behaviour, landscape nav, how a new page opts in. |
| [spacing-layout.md](./spacing-layout.md) | Base unit, home frame and `--fit`, nav dock, layer order, carousel, reader geometry, breakpoints, derived values. |
| [radii-shadows-borders.md](./radii-shadows-borders.md) | `--radius-*`, `--shadow-card` and other shadows, borders, focus outlines, forced colours. |
| [fit-scale.md](./fit-scale.md) | How surfaces are fit by `--fit`: `scale` for the reader dock and other non-scrolling surfaces, `zoom` for the drawer layer that scrolls; layout rules, reading the fit back. |
| [drawer-grid.md](./drawer-grid.md) | The drawer pages' shared 12-column grid: `--grid-*` / `--wd-*` tokens, `.wd-grid` + spans, the per-page span map, the breadcrumb gap, collapse, when to use. |
| [motion-tokens.md](./motion-tokens.md) | The four motion jobs, `--ease-*` and `--duration-*`, aliases, literals, the calm exception. |

## Reference

- [components.md](./components.md): nav, theme toggle, home cards, tracker, work drawer and carousel; key dimensions, the tokens each reads, the shared z-index order.
- [input-layers.md](./input-layers.md): which layer a press or a key belongs to; the shared rules for double-clicks, outside taps and Tab. Read it before building an overlay.
- [media.md](./media.md): the `<Media>` frame and manifest, aspect ratios, video and reduced motion, posters, alt text, audio, build failures.
- [lightbox-switch.md](./lightbox-switch.md): the one step between two items in every lightbox. Read it before building a lightbox.
- [segment-highlight.md](./segment-highlight.md): the stretching capsule of segmented controls (theme picker, List / Grid switch). Read it before building one.
- [sliding-indicator.md](./sliding-indicator.md): the shared Glide capsule for nav active and hover pills.
- [motion.md](./motion.md): the record of shipped motion, choreography by component.
- [changing-tokens.md](./changing-tokens.md): how to add or change a token, step by step, and what the drift test checks. Start here for a new role.
- [tokens.md](./tokens.md): historical. The 2026-11-14 Figma sample, not updated.

## Review and decisions

- [craft-rubric.md](./craft-rubric.md): seven criteria scored 1 to 3. Passing means no 1, and every score cites a class, token or value. A reviewer-worker brief names this file, asks for the score sheet in the issue, and lists the per-PR URL, widths, interactions and expected results.
- [decisions/](./decisions/): short ADRs (context, decision, consequences). Start from [0000-template.md](./decisions/0000-template.md). Record a decision with `bd label add <id> decision` and a rejected option with `rejected`. Run `bd list --label decision` and `bd list --label rejected` before proposing a direction.

## How this was produced

Values were read from `src/app/globals.css`, the component CSS under `src/components`, and the TS
constants that own timings and geometry (`carousel-settings.ts`, `carousel-math.ts`, `carousel-swipe.ts`,
`hover-peek.ts`, `edge-blur.ts`, `edge-pull.ts`, `home-frames.ts`, `home-entrance.tsx`, `horizon-preset.ts`, `morph.ts`,
`carousel-step.ts`, `close-choreography.ts`, `theme-toggle.tsx`, and the canvas's `intro.ts`, `exit.ts` and
`transition.ts`). Source references name a file
plus a token or symbol, with no line numbers, because lines drift. Token names are authoritative; find
one with `rg -n "<token>:" src/app/globals.css`.
Token values in the foundation tables were re-checked against source on 2026-12-26 (pf-5lp.69), and
`src/lib/design-docs.test.ts` checks them on every test run.

## Scope

- Shipped UI only. The `/dev/*` prototype routes and their CSS (`src/app/dev/proto/…`) are not
  recorded.
- WebGL/GLSL is out of scope, except the Work Playground edge-blur pass recorded in `motion.md`.
  The horizon shader source is the inline `FRAGMENT_SOURCE` in
  `src/components/horizon/horizon-shader.tsx`; the CSS fallback it sits over is recorded in
  `color.md` (horizon tokens and blob geometry).
- `tokens.md` came from Figma and `motion.md` from an earlier reading of the code. Where either
  disagrees with today's source, the disagreement is listed in `color.md` (Figma-sampled values) and
  `motion-tokens.md` (motion).

## Phase model

`src/lib/theme.ts` defines `Mode = "day" | "night" | "auto"` and
`Phase = "dawn" | "day" | "dusk" | "night"`, with clock starts at 05 / 08 / 17 / 20
(`PHASE_STARTS`). The pre-paint script sets `data-mode` and `data-phase` on `<html>`; `:root` alone
is the no-script fallback and carries the Day values. There is no separate "dim" theme:
`surface-dim` is a colour role that resolves darker in Night.
