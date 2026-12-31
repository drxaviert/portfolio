# Colour — tokens as built (2026-12-26)

## Intent

Colour answers one question for a component: what role does this surface or text play? It never
answers which phase we are in. We name roles (`--surface`, `--on-surface`, `--primary`) and let each
phase decide the value. A component written once reads right at dawn, day, dusk and night.

## Mental model

Colour resolves through four layers. Each layer only reads the one before it.

| Layer | Tokens | Who may read it |
| --- | --- | --- |
| Primitive | `--palette-<hue>-<step>`, raw hex or rgba | phase blocks only |
| Role | `--surface`, `--on-surface`, `--primary`, `--outline-variant`, `--shadow-card`, set per phase block | the Tailwind bridge, and CSS that needs a raw var |
| Bridge | `--color-<role>` in `@theme inline` | Tailwind utilities (`bg-surface`, `text-on-surface-variant`) |
| Recipe | a component's class list or CSS | nothing reads it |

A phase is an axis, not a theme. Dawn, day, dusk and night are four value sets for the same role
names. Day, Dawn and Dusk share the same neutral surfaces and differ in `--primary`, `--secondary`
and the horizon colours. Night remaps the surfaces and text to the dark end of `--palette-neutral-*`.

## How the scale works

The primitives are a hue ramp per colour with numeric steps (`neutral-50` white to `neutral-800`
black). A phase block picks a step for each role. Reading the tables below: section 1 lists the
primitives, section 2 lists the role-to-primitive map per phase, sections 3 to 5 list what sits
outside the roles and why.

Source columns name the file. The token or symbol name in the row is what to search for, for example
`rg -n "<token>:" src/app/globals.css`. No line numbers: lines drift. The value tables are checked
against source by `src/lib/design-docs.test.ts`.

All colour lives in `src/app/globals.css`. Three layers, in order:

1. **Primitives** — `--palette-<hue>-<step>` on `:root` (`src/app/globals.css`). Raw hex, never a
   role.
2. **Semantic roles** — per phase block; every role points at a primitive or a mix of primitives
   (Day block `:root, [data-phase="day"]` at `src/app/globals.css`, Dawn `globals.css`,
   Dusk `[data-phase="dusk"]`, Night `[data-phase="night"]`).
3. **Tailwind bridge** — `@theme inline` maps each role to `--color-<role>`
   (`src/app/globals.css` `@theme inline`), so utilities such as `bg-surface` and `text-on-surface-variant`
   read the phase value. `@custom-variant dark` is `[data-phase="night"]` only
   (`src/app/globals.css`).

`src/lib/theme-script.ts` writes `data-mode` / `data-phase` before paint; `:root` is the no-script
fallback and holds the Day values.

## 1. Primitive palette

| Token | Value | Source |
| --- | --- | --- |
| `--palette-neutral-50` | `#ffffff` | `src/app/globals.css` |
| `--palette-neutral-100` | `#f2f2f2` | `globals.css` |
| `--palette-neutral-150` | `#f2f1f0` | `globals.css` |
| `--palette-neutral-200` | `#e5e5e5` | `globals.css` |
| `--palette-neutral-250` | `#d9d9d9` | `globals.css` |
| `--palette-neutral-300` | `#b2b2b2` | `globals.css` |
| `--palette-neutral-350` | `#999999` | `globals.css` |
| `--palette-neutral-400` | `#666666` | `globals.css` |
| `--palette-neutral-450` | `#4c4c4c` | `globals.css` |
| `--palette-neutral-500` | `#404040` | `globals.css` |
| `--palette-neutral-550` | `#333333` | `globals.css` |
| `--palette-neutral-600` | `#262626` | `globals.css` |
| `--palette-neutral-650` | `#191919` | `globals.css` |
| `--palette-neutral-700` | `#0d0d0d` | `globals.css` |
| `--palette-neutral-750` | `#090909` | `globals.css` |
| `--palette-neutral-800` | `#000000` | `globals.css` |
| `--palette-blue-50` | `#f3f8fc` | `globals.css` |
| `--palette-blue-100` | `#f1f3f6` | `globals.css` |
| `--palette-blue-150` | `#eef1f6` | `globals.css` |
| `--palette-blue-200` | `#ecf0f6` | `globals.css` |
| `--palette-blue-250` | `#e4eff9` | `globals.css` |
| `--palette-blue-300` | `#e5edf6` | `globals.css` |
| `--palette-blue-350` | `#cde2f4` | `globals.css` |
| `--palette-blue-450` | `#aed0ed` | `globals.css` |
| `--palette-blue-500` | `#8fb0f0` | `globals.css` |
| `--palette-blue-550` | `#81b6e2` | `globals.css` |
| `--palette-blue-600` | `#60a8e2` | `globals.css` |
| `--palette-blue-650` | `#7f9bea` | `globals.css` |
| `--palette-blue-700` | `#3093f8` | `globals.css` |
| `--palette-blue-750` | `#3687d9` | `globals.css` |
| `--palette-blue-800` | `#0071c1` | `globals.css` |
| `--palette-violet-50` | `#fdfbff` | `globals.css` |
| `--palette-violet-100` | `#fbf6fe` | `globals.css` |
| `--palette-violet-150` | `#eef0ff` | `globals.css` |
| `--palette-violet-200` | `#f5eafe` | `globals.css` |
| `--palette-violet-250` | `#efe7ff` | `globals.css` |
| `--palette-violet-300` | `#edd8fc` | `globals.css` |
| `--palette-violet-350` | `#c9ccff` | `globals.css` |
| `--palette-violet-400` | `#e1c0fb` | `globals.css` |
| `--palette-violet-450` | `#d19ef9` | `globals.css` |
| `--palette-violet-500` | `#b49ae6` | `globals.css` |
| `--palette-violet-550` | `#cb83ff` | `globals.css` |
| `--palette-violet-600` | `#9b8be0` | `globals.css` |
| `--palette-violet-650` | `#6670e0` | `globals.css` |
| `--palette-violet-700` | `#6763e4` | `globals.css` |
| `--palette-violet-750` | `#0d0d12` | `globals.css` |
| `--palette-violet-800` | `#0b0b0f` | `globals.css` |
| `--palette-rose-100` | `#e7a6e0` | `globals.css` |
| `--palette-rose-150` | `#f2a0c8` | `globals.css` |
| `--palette-rose-200` | `#ff90b9` | `globals.css` |
| `--palette-red-50` | `#fd6850` | `globals.css` |
| `--palette-red-100` | `#e9786f` | `globals.css` |
| `--palette-red-150` | `#f73131` | `globals.css` |
| `--palette-red-200` | `#9d4739` | `globals.css` |
| `--palette-red-250` | `#6b352d` | `globals.css` |
| `--palette-red-300` | `#4b2a25` | `globals.css` |
| `--palette-red-350` | `#342220` | `globals.css` |
| `--palette-red-400` | `#241d1c` | `globals.css` |
| `--palette-amber-50` | `#fffdf4` | `globals.css` |
| `--palette-amber-100` | `#fff8f4` | `globals.css` |
| `--palette-amber-150` | `#fef8f2` | `globals.css` |
| `--palette-amber-200` | `#fff8d4` | `globals.css` |
| `--palette-amber-250` | `#fceee1` | `globals.css` |
| `--palette-amber-300` | `#f2f0ec` | `globals.css` |
| `--palette-amber-350` | `#f2ede5` | `globals.css` |
| `--palette-amber-400` | `#ffe3d6` | `globals.css` |
| `--palette-amber-450` | `#ffe97a` | `globals.css` |
| `--palette-amber-500` | `#f9e0c8` | `globals.css` |
| `--palette-amber-550` | `#f5cca6` | `globals.css` |
| `--palette-amber-600` | `#f3c46b` | `globals.css` |
| `--palette-amber-650` | `#ffb451` | `globals.css` |
| `--palette-amber-700` | `#f0b075` | `globals.css` |
| `--palette-amber-750` | `#d6b49d` | `globals.css` |
| `--palette-green-50` | `#a9d98b` | `globals.css` |
| `--palette-teal-50` | `#afffea` | `globals.css` |
| `--palette-teal-100` | `#8fc3c9` | `globals.css` |
| `--palette-black-a8` | `rgb(0 0 0 / 0.08)` | `globals.css` |
| `--palette-white-a8` | `rgb(255 255 255 / 0.08)` | `globals.css` |

Steps are ordered by lightness **inside** a family; the same step number is not the same lightness
across families (e.g. `neutral-600` `#262626` vs `blue-600` `#60a8e2`).

## 2. Semantic roles per phase

Resolved values are the primitive the role points at. Each column is one phase block in `globals.css`:
`:root, [data-phase="day"]`, `[data-phase="dawn"]`, `[data-phase="dusk"]` and `[data-phase="night"]`.

| Role | Day | Dawn | Dusk | Night |
| --- | --- | --- | --- | --- |
| `--surface` | `neutral-200` `#e5e5e5` | `neutral-200` | `neutral-200` | `neutral-700` `#0d0d0d` |
| `--surface-dim` | `neutral-250` `#d9d9d9` | `neutral-250` | `neutral-250` | `neutral-800` `#000000` |
| `--surface-bright` | `neutral-50` `#ffffff` | `neutral-50` | `neutral-50` | `neutral-550` `#333333` |
| `--surface-container-low` | `neutral-50` `#ffffff` | `neutral-50` | `neutral-50` | `neutral-650` `#191919` |
| `--surface-container` | `neutral-100` `#f2f2f2` | `neutral-100` | `neutral-100` | `neutral-600` `#262626` |
| `--surface-container-high` | `neutral-200` `#e5e5e5` | `neutral-200` | `neutral-200` | `neutral-550` `#333333` |
| `--surface-container-highest` | `neutral-250` `#d9d9d9` | `neutral-250` | `neutral-250` | `neutral-500` `#404040` |
| `--on-surface` | `neutral-700` `#0d0d0d` | `neutral-700` | `neutral-700` | `neutral-100` `#f2f2f2` |
| `--on-surface-variant` | `neutral-450` `#4c4c4c` | `neutral-450` | `neutral-450` | `neutral-300` `#b2b2b2` |
| `--outline` | `neutral-350` `#999999` | `neutral-350` | `neutral-350` | `neutral-400` `#666666` |
| `--outline-variant` | `black-a8` `rgb(0 0 0 / .08)` | `black-a8` | `black-a8` | `white-a8` `rgb(255 255 255 / .08)` |
| `--primary` | `blue-750` `#3687d9` | `violet-450` `#d19ef9` | `amber-700` `#f0b075` | `red-50` `#fd6850` |
| `--annotation` | `blue-700` `#3093f8` | `violet-550` `#cb83ff` | `amber-650` `#ffb451` | `red-50` `#fd6850` |
| `--on-primary` | `neutral-700` `#0d0d0d` | `neutral-700` | `neutral-700` | `neutral-700` |
| `--secondary` | `blue-700` `#3093f8` | `violet-300` `#edd8fc` | `amber-500` `#f9e0c8` | `red-150` `#f73131` |
| `--toggle-track` | `neutral-200` `#e5e5e5` | `neutral-200` | `neutral-200` | `neutral-700` `#0d0d0d` |
| `--toggle-selected` | `neutral-50` `#ffffff` | `neutral-50` | `neutral-50` | `neutral-550` `#333333` |
| `--media-edge` | `rgb(0 0 0 / 0.1)` | `rgb(0 0 0 / 0.1)` | `rgb(0 0 0 / 0.1)` | `rgb(255 255 255 / 0.1)` |
| `--nav-hover-fill` | `color-mix(in oklab, var(--on-surface) 5%, var(--surface-container))` | as Day | as Day | as Day |
| `--slider-track` | `color-mix(in oklab, var(--on-surface) 14%, transparent)` | as Day | as Day | `color-mix(in oklab, var(--on-surface) 20%, transparent)` |
| `--on-orb` | `neutral-50` `#ffffff` | `neutral-50` | `neutral-50` | `neutral-50` |
| `--scrim` | `rgb(8 8 8 / 0.4)` | `rgb(8 8 8 / 0.4)` | `rgb(8 8 8 / 0.4)` | `rgb(0 0 0 / 0.62)` |
| `--frame-line` | `oklch(89% 0.0138 247.97)` | `oklch(89% 0.0138 247.97)` | `oklch(89% 0.0138 247.97)` | `white-a8` |
| `--frame-spot-color` | `oklch(64% 0.147 251.74)` | `oklch(64% 0.147 309.23)` | `oklch(64% 0.146 63.06)` | `var(--primary)` |
| `--frame-spot-opacity` | `1` | `1` | `1` | `0.85` |

`--frame-line` resolves to `var(--palette-white-a8)` in Night, not a literal.

`--annotation` is the family-photo annotation ink (`src/components/about/family-photo-annotations.css`):
a brighter step than `--primary` in the light phases, painted with normal blending. Night uses the same
step as `--primary`.

What the smaller roles are for, and who reads them:

| Role | For | Readers |
| --- | --- | --- |
| `--media-edge` | the 1px inset ring that keeps a white or black picture's edge | `src/components/home/feature-cards/feature-cards.css` `.fc-frame`, `src/components/media/media-thumb.css` `.media-thumb` |
| `--nav-hover-fill` | the hover pill, revealed at `0.55` | the nav and breadcrumb capsule (`src/components/home/nav-items.css` `.nav-glide`), links in the About copy (`src/components/about/about-reader.css`) |
| `--slider-track` | the empty part of a slider | the now-playing bar (`src/components/home/now-playing-card.css`), and the case-study clip's progress and volume bars (`src/components/media/video-controls.css` `.video-controls-track`) |
| `--on-orb` | the face and glyphs on `--orb-gradient`; white in every phase, Dat's choice | `gaze-orb.tsx`, `orb-expression.css`, `src/components/player/player.css`, `src/components/player/orb-player.css` |
| `--scrim` | the dim behind the drawer | `src/components/work/drawer-shell.css` `.wd-expand-backdrop` |

The browser's own chrome repeats `--surface` as two hex literals, because a `<meta>` cannot read a
token: `THEME_COLOR` (`src/lib/theme.ts`) and the pre-paint copy in `src/lib/theme-script.ts`. The
drift test pins both to `--surface`.

### Tracker ramp

`tracker/0` is the empty cell; 1 and 2 are `color-mix(in oklab, …)` steps between it and the fixed
stops at 3 and 4. The percentages are literal arguments of the mix.

| Role | Day | Dawn | Dusk | Night |
| --- | --- | --- | --- | --- |
| `--tracker-0` | `blue-50` `#f3f8fc` | `violet-100` `#fbf6fe` | `amber-150` `#fef8f2` | `red-400` `#241d1c` |
| `--tracker-1` | mix `blue-250`, `blue-350 65%` | mix `violet-200`, `violet-300 85%` | mix `amber-250`, `amber-550 45%` | mix `red-350`, `red-300 50%` |
| `--tracker-2` | mix `blue-350`, `blue-450 45%` | mix `violet-300`, `violet-400 35%` | mix `amber-500`, `amber-550 50%` | mix `red-300`, `red-250 35%` |
| `--tracker-3` | `blue-450` `#aed0ed` | `violet-400` `#e1c0fb` | `amber-550` `#f5cca6` | `red-250` `#6b352d` |
| `--tracker-4` | `blue-550` `#81b6e2` | `violet-450` `#d19ef9` | `amber-700` `#f0b075` | `red-200` `#9d4739` |

Consumers: `bg-tracker-0…4` swatches in `/dev/system` only; the home tracker widget was removed
(pf-h2p.57). The ramp is kept on purpose.

### Horizon, orb, play

| Role | Day | Dawn | Dusk | Night |
| --- | --- | --- | --- | --- |
| `--horizon-base` | `blue-100` `#f1f3f6` | `blue-100` | `blue-100` | `neutral-750` `#090909` |
| `--horizon-mid` | `blue-200` `#ecf0f6` | `neutral-150` `#f2f1f0` | `blue-150` `#eef1f6` | `violet-800` `#0b0b0f` |
| `--horizon-mid-at` | `82%` | `82%` | `80%` | `90%` |
| `--horizon-3` | `blue-300` `#e5edf6` | `amber-350` `#f2ede5` | `amber-300` `#f2f0ec` | `violet-750` `#0d0d12` |
| `--horizon-1` | `blue-600` `#60a8e2` | `rose-200` `#ff90b9` | `rose-200` `#ff90b9` | `violet-700` `#6763e4` |
| `--horizon-1-alpha` | `0.06` | `0.06` | `0.12` | `0.06` |
| `--horizon-1-listen-damp` | not set | not set | `0.65` | not set |
| `--horizon-2` | `blue-800` `#0071c1` | `violet-550` `#cb83ff` | `amber-650` `#ffb451` | `teal-50` `#afffea` |
| `--horizon-2-alpha` | `0.06` | `0.06` | `0.06` | `0.03` |
| `--orb-1` | `blue-600` | `rose-200` | `#a2c7f0` (`#b4d8ff` nudged, see below) | `amber-750` `#d6b49d` |
| `--orb-2` | `blue-800` | `violet-550` | `#e8afc9` (`#f7c1d9` nudged) | `red-50` |
| `--orb-2-at` | `100%` | `100%` | `50%` | `45%` |
| `--orb-3` | `blue-800` | `violet-550` | `#f1a332` (amber-650 nudged) | `red-50` |
| `--play-bg-top` | `amber-450` `#ffe97a` | `rose-150` `#f2a0c8` | `violet-600` `#9b8be0` | `blue-650` `#7f9bea` |
| `--play-bg-mid` | `green-50` `#a9d98b` | `red-100` `#e9786f` | `violet-500` `#b49ae6` | `violet-650` `#6670e0` |
| `--play-base` | `blue-500` `#8fb0f0` | `amber-600` `#f3c46b` | `teal-100` `#8fc3c9` | `rose-100` `#e7a6e0` |
| `--play-bg-bottom` | `var(--play-base)` | `var(--play-base)` | `var(--play-base)` | `var(--play-base)` |
| `--play-strand` | `amber-50` `#fffdf4` | `amber-100` `#fff8f4` | `violet-50` `#fdfbff` | `violet-150` `#eef0ff` |
| `--play-glow` | `amber-200` `#fff8d4` | `amber-400` `#ffe3d6` | `violet-250` `#efe7ff` | `violet-350` `#c9ccff` |

Dusk orb (pf-5lp.53): the original stops (`#b4d8ff`, `#f7c1d9`, amber-650) were 1.1 to 1.3:1 against the pale dusk sky, so the orb and the flying head vanished. Each stop is nudged in OKLCH, lightness x0.94 and chroma x1.06 (halfway to a darker x0.88 / x1.12 that Dat judged too dark), baked into `--orb-1/2/3` in the Dusk block. The nav orb and the flying clone read the same tokens. Dawn is unchanged.

`--horizon-1-listen-damp` is set in Dusk only: while music plays, the left blob keeps 65% of its boosted
alpha. Both readers (`horizon-shader.tsx`, `listenTint` in `horizon-background.tsx`) fall back to 1, so
the other phases need no value.

`--horizon-ring-glow` is written as literal `rgb()` stops, so it stays valid below Safari 18. Every phase
has the same shape: 45deg, three stops at 0%, 45% and 100%, the last two the same colour. The light
phases run at 60% alpha, Night at 55%.

| Phase | `--horizon-ring-glow` | Mirrors |
| --- | --- | --- |
| Day | `linear-gradient(45deg, rgb(96 168 226 / 0.6) 0%, rgb(0 113 193 / 0.6) 45%, rgb(0 113 193 / 0.6) 100%)` | `blue-600`, `blue-800` |
| Dawn | `linear-gradient(45deg, rgb(255 144 185 / 0.6) 0%, rgb(203 131 255 / 0.6) 45%, rgb(203 131 255 / 0.6) 100%)` | `rose-200`, `violet-550` |
| Dusk | `linear-gradient(45deg, rgb(240 176 117 / 0.6) 0%, rgb(224 128 48 / 0.6) 45%, rgb(224 128 48 / 0.6) 100%)` | `amber-700` and `#e08030`, used only here: the accent, not the blobs, for contrast on the pale surface |
| Night | `linear-gradient(45deg, rgb(214 180 157 / 0.55) 0%, rgb(253 104 80 / 0.55) 45%, rgb(253 104 80 / 0.55) 100%)` | `amber-750`, `red-50`: the orb, not the blobs |

`--horizon-ring-accent` sits beside each glow token: its main stop (the 45% and 100% colour) at the same alpha, the one solid hue for things that cannot take a gradient (the work filter pill hover border).

Consumers: the `--horizon-*` base and blob tokens in `src/components/horizon/horizon-background.tsx` and
`horizon-shader.tsx`; `--horizon-ring-glow` in `src/components/home/ring-hover.css`; `--orb-*`, through
`--orb-gradient`, in `src/components/home/gaze-orb.tsx`.

### Horizon blob geometry

The same in every phase, on `:root`. Percentages are of the viewport and come from the Figma 1440 frame.
Read by `blobBox` (`horizon-background.tsx`) and by `horizon-shader.tsx`.

| Token | Value |
| --- | --- |
| `--horizon-blob-1-top` | `84%` |
| `--horizon-blob-1-left` | `-14%` |
| `--horizon-blob-1-width` | `63%` |
| `--horizon-blob-1-height` | `41%` |
| `--horizon-blob-2-top` | `80%` |
| `--horizon-blob-2-left` | `49%` |
| `--horizon-blob-2-width` | `69%` |
| `--horizon-blob-2-height` | `45%` |
| `--horizon-blob-blur` | `180px` |

`--horizon-blob-blur` is the 1440 value; narrower windows scale it by one continuous factor
(`src/components/horizon/glow-blur.ts`).

### Registered `@property` initial values

`syntax` descriptors cannot take `var()`, so these stay literal and mirror Day (comment at
`src/app/globals.css` `@property --horizon-base`):

| Property | Initial value | Source |
| --- | --- | --- |
| `--horizon-base` | `#f1f3f6` | `src/app/globals.css` |
| `--horizon-mid` | `#ecf0f6` | `globals.css` |
| `--horizon-mid-at` | `82%` | `globals.css` |
| `--horizon-1` | `#60a8e2` | `globals.css` |
| `--horizon-1-alpha` | `0.06` | `globals.css` |
| `--horizon-2` | `#0071c1` | `globals.css` |
| `--horizon-2-alpha` | `0.06` | `globals.css` |
| `--horizon-3` | `#e5edf6` | `globals.css` |
| `--orb-1` | `#60a8e2` | `globals.css` |
| `--orb-2` | `#0071c1` | `globals.css` |
| `--orb-3` | `#0071c1` | `globals.css` |
| `--orb-2-at` | `100%` | `globals.css` |

`--orb-gradient` composes the three registered stops (`src/app/globals.css`).

## 3. Colour literals outside the tokens

| Where | Value | Source | Consumers |
| --- | --- | --- | --- |
| Text selection | `color-mix(in oklab, var(--primary) 30%, transparent)` | `src/app/globals.css` | `::selection` |
| Reader blur tint | `color-mix(in oklch, var(--surface-container-low) 60%, transparent)` | `src/components/work/blur-stack.css` | `.wd-blur-stack` gradient |
| Entrance veil | `color-mix(in oklab, var(--surface-bright) calc(var(--soft-veil) * 100%), transparent)` | `src/components/home/home-entrance.css` | `.entrance-soft` |
| Frame spotlight pool | `var(--frame-spot-color, var(--primary))`; fallback opacity `0.85` | `src/components/home/frame-line-spotlight.css` | `.frame-spot-pool`, `.frame-spot-glow` |
| Scrubber thumb shadow | `0 1px 2px` of `--palette-neutral-800` at 25%: the one primitive a component reads | `src/components/home/now-playing-card.css` | `.now-playing-progress-thumb` |
| Card placeholders | bright `linear-gradient(160deg, #fff, #e9e9e9)`, dark `linear-gradient(160deg, #3a3a3a, #141414)`; they stand in for a picture, so they do not follow the phase | `src/components/home/feature-cards/feature-cards.css` | `.fc-frame[data-placeholder]` |
| Orb face | pupils `#1c1233`, sweat bead `#bfe6ff`; the white parts are `--on-orb`. One drawn face, the same in every phase | `src/components/home/orb-expression.css` | `.orb-pupil`, `.orb-sweat` |
| Sky fallback stars | points of `rgb(214 226 255)` at 35 to 50% and `rgb(235 240 255)` at 40 to 50% | `src/components/horizon/cosmic-sky.css` | `.cosmic-sky-fallback` in Night and Dusk |

## 4. Where `tokens.md` differs from the code

`tokens.md` was sampled from Figma on 2026-11-14. The colour roles it lists resolve to the same
primitives as the code, with these differences:

| Item | `tokens.md` | Code today | Source |
| --- | --- | --- | --- |
| Theme toggle width | 104×32 | track width is `segments * 34 + 4` → **106px** for 3 segments (32px tall) | `src/components/theme/theme-toggle.tsx` `SEGMENT_WIDTH`, `SegmentTrack` |
| Theme menu row height | 40px | `h-11` = **44px** | `src/components/theme/theme-toggle.tsx` `ThemeToggle` |
| Theme menu height | 132px | 168px wide; three 44px rows + 2×2px gaps + 2×4px padding = **144px** (max-height is `calc(100dvh - 4rem)`) | `src/components/theme/theme-toggle.tsx` `ThemeToggle` |
| Theme menu name | "Theme menu" | the row in code is the `phase-row` (Clock · Dawn · Midday · Dusk); the menu is the under-768 `role="menu"` popover | `src/components/theme/theme-toggle.tsx` `ThemeToggle`, `PHASE_OPTIONS` |

`tokens.md` cites no source lines (it is a Figma record), so the comparison above is by value and by
component description. Role values, elevation, radius, type, and the horizon/orb/play stops all match
the source at the time of writing.

## 5. Exceptions / domain token sets

These sets live in `:root` of `src/app/globals.css` (`:root`, the "phase-independent tokens that were
raw literals" block, added by pf-5lp.15.4) and do **not** follow the theme phase. Use them in their own
surface; do not reach for them elsewhere, and do not add hex values back to the components that read
them. Every value is exactly the literal it replaced.

### `--art-*` (art card, painting frame, art dialog)

The daily-painting card is dark by design in every phase.

| Token | Value | Source |
| --- | --- | --- |
| `--art-ground` | `#16120e` | `globals.css` |
| `--art-lqip` | `#2a241c` | `globals.css` |
| `--art-plate` | `#211e19` | `globals.css` |
| `--art-plate-fg` | `#ece4d4` | `globals.css` |
| `--art-plate-fg-dim` | `rgb(236 228 212 / 0.72)` | `globals.css` |
| `--art-stage-glow` | `rgb(255 255 255 / 0.08)` | `globals.css` |
| `--art-dialog-shadow` | `0 2px 6px rgb(0 0 0 / 0.18), 0 40px 100px -24px rgb(0 0 0 / 0.6)` | `globals.css` |
| `--art-frame-shadow-near` | `rgb(0 0 0 / 0.22)` | `globals.css` |
| `--art-frame-shadow-far` | `rgb(0 0 0 / 0.6)` | `globals.css` |
| `--art-fallback-sky-0` | `#d8c7a3` | `globals.css` |
| `--art-fallback-sky-1` | `#c9b78f` | `globals.css` |
| `--art-fallback-sky-2` | `#b9a77e` | `globals.css` |
| `--art-fallback-water-0` | `#7f8d7c` | `globals.css` |
| `--art-fallback-water-1` | `#5d6c61` | `globals.css` |
| `--art-fallback-sun` | `#edd9a7` | `globals.css` |
| `--art-fallback-hill-far` | `#8d9478` | `globals.css` |
| `--art-fallback-hill-near` | `#6f7a63` | `globals.css` |
| `--art-fallback-ripple` | `#c8c6a4` | `globals.css` |
| `--art-fallback-reed-0` | `#3f4a3b` | `globals.css` |
| `--art-fallback-reed-1` | `#4a5544` | `globals.css` |
| `--art-fallback-edge` | `#000` | `globals.css` |

Consumers: `src/components/home/art-card/art-card.css`, `painting-frame.css`, and the SVG fills in
`fallback-painting.tsx` (`style={{ stopColor: "var(--art-fallback-…)" }}`). `painting-frame.css`
keeps `rgb(0 0 0 / var(--seg-shade-*))`: its alpha is computed per segment, so it stays a literal.

### `--play-*`

`--play-bg-top`, `--play-bg-mid`, `--play-base`, `--play-bg-bottom`, `--play-strand` and
`--play-glow` are **phase** tokens, set per phase block (values in section 2). The play card fan and lab
that read them were removed (pf-h2p.57); the tokens are kept on purpose.

### Painting-frame material (`--frame-*`)

The daily painting's ornate frame, in two sets: gilt for Day, Dawn and Dusk, walnut for Night.
`src/components/home/art-card/painting-frame.css` owns the frame's structure (widths, bevel and lip
offsets); `globals.css` owns these colours only.

| Token | Day / Dawn / Dusk | Night | Paints |
| --- | --- | --- | --- |
| `--frame-bevel-top` | `rgb(255 248 220 / 0.55)` | `rgb(255 231 190 / 0.18)` | top inner highlight |
| `--frame-bevel-bottom` | `rgb(45 27 6 / 0.55)` | `rgb(0 0 0 / 0.55)` | bottom inner shade |
| `--frame-lip-color` | `rgb(255 239 186 / 0.42)` | `rgb(176 138 74 / 0.65)` | the 2px inner lip |
| `--frame-lip-inner` | `rgb(77 49 10 / 0.5)` | `rgb(36 21 13 / 0.55)` | ring inside the lip |
| `--frame-lip-outer` | `rgb(255 240 190 / 0.25)` | `rgb(176 138 74 / 0.22)` | ring outside the lip |
| `--frame-window-edge` | `rgb(43 27 8 / 0.9)` | `rgb(36 21 13 / 0.9)` | 1px edge of the window on the picture |
| `--frame-face` | grain over an eight-stop gilt gradient | grain over an eight-stop walnut gradient | the moulding |
| `--frame-mount` | five-stop gilt gradient | `#21150e` | the mount round the picture |

`--frame-line`, `--frame-line-v-*` and `--frame-spot-*` share the prefix but belong to the home frame's
hairlines, not to this material.

### `--scrim-dialog` and `--shadow-ambient-*`

| Token | Value | Source | Consumers |
| --- | --- | --- | --- |
| `--scrim-dialog` | `rgb(0 0 0 / 0.55)` | `globals.css` | art dialog overlay (`art-card.css`), the media lightbox (`media-zoom.css`, through `--scrim-lightbox`) |
| `--scrim-lightbox` | `var(--scrim-dialog)`; `rgb(0 0 0 / 0.8)` in the phone layout (`mq.phoneNav`) | `media-zoom.css` | case-study lightbox. There the nav is a dock under the dots: at 55% its labels keep 4.2:1 on the bar, at 80% 1.6:1 |
| `--on-scrim` | `var(--palette-neutral-50)` (white), every phase | `globals.css` | what is drawn straight on a scrim: the position dots (`position-dots.css`). `--on-surface` is ink by day and is lost there |
| `--shadow-ambient-panel` | `0 30px 70px -30px rgb(0 0 0 / 0.45)` | `globals.css` | drawer panel (`drawer-shell.css`) |
| `--shadow-ambient-popover` | `0 14px 34px -14px rgb(0 0 0 / 0.5)` | `globals.css` | scroll-ruler hover card (`scroll-ruler.css`) |

The two ambient shadows are separate tokens because their values differ.

### `--frame-spot-falloff`

How the pointer's light fades from its centre to the rim of its 200px pool, as mask stops: `exp(-3x²) ·
smoothstep(1 - x)`, sampled every 5% (21 stops). The same in every phase; the colour and strength are the phase
roles `--frame-spot-color` and `--frame-spot-opacity`. The home frame lines (`.frame-spot-pool`) and a case
study's hairlines (the `::after` in `reader.css`) read this one list, so the light cannot differ between them
(pf-5lp.71).

### Perf HUD (dev-only)

The canvas perf HUD (`src/components/canvas/perf-hud.tsx`) is a development tool and is not part of
the design system: it only runs with `?perf=1` on a non-production build (`perfEnabled` at
`src/components/canvas/perf.ts` `perfEnabled`), and the shipped bundle omits it (`PerfHud` is behind
`process.env.NODE_ENV !== "production"` in `src/components/work/canvas-reader.tsx`). Its colours are
not tokens and need none.

## Notes

- `--tracker-1` and `--tracker-2` have no hex value of their own; their rendered colour depends on the
  `color-mix` percentages above.
- `--frame-spot-opacity` is the only role whose value is a number rather than a colour.
- The phase blocks repeat the light shell (`surface`, `on-surface`, `outline`, `toggle`) rather than
  inheriting it; each block is written out in full.

## Decisions worth knowing

- We chose roles that remap per phase, not a second stylesheet per theme. Components never branch on
  phase, so a new phase costs one block of values and zero component edits
  ([ADR 0001](./decisions/0001-phase-model-as-role-remap.md)).
- We chose Material-style role names (`surface-container-high`, `on-surface-variant`) over inventing
  our own, because the elevation and contrast pairing is already worked out and agents know them
  ([ADR 0002](./decisions/0002-material-style-role-names.md)).
- We chose one whole-page crossfade for a phase change, not a transition on each custom property.
  Transitioning inherited custom properties re-resolved every node on every frame (see the header
  comment on the horizon tokens in `src/app/globals.css`).
- We chose a shadow ring for card edges, not a border. Cards and menus never get a stroke; they use
  `--shadow-card` (rule at the top of `globals.css`, pf-5lp.6). Forced-colours mode swaps the ring for
  a real `1px solid CanvasText`.
- We chose `@custom-variant dark` to match Night only, not "any dark-ish phase". Dusk is light.
- We chose a per-phase `--primary` (blue, violet, amber, red) over one brand colour. The accent is how
  a visitor reads the time of day.

## Usage

- Surfaces: `bg-surface` for the page, `bg-surface-container` for a card on it,
  `bg-surface-container-high` for a control on a card.
- Text: `text-on-surface` for body, `text-on-surface-variant` for secondary copy.
- Accent: `text-primary` or `bg-primary` with `text-on-primary` on top. Focus rings use
  `var(--primary)`. `--on-primary` is ink in every phase (Day 5.21:1, Dawn 9.23, Dusk 10.34, Night
  6.73; pf-h2p.35): the accents are mid or pastel tones, so white on them fails AA. Do not fade text on
  a primary fill (`opacity-70` drops Day under 4.5:1).
- Hairlines: `--outline-variant` for dividers inside a surface, `--frame-line` for the home frame.
- Edges: `shadow-card` on any card or menu.
- A colour that has no role (art card, play card) goes in its own domain token set
  (`--art-*`, `--play-*`, section 5) before it goes in a component.

## Avoid / Prefer

Avoid: `className="bg-[#e5e5e5] text-[#0d0d0d]"`
Prefer: `className="bg-surface text-on-surface"`
Why: the hex is Day's value only; Night would show a light card on a dark page.

Avoid: `className={phase === "night" ? "bg-neutral-700" : "bg-white"}`
Prefer: `className="bg-surface-container-low"`
Why: a component that knows the phase has to be edited for every new phase.

Avoid: `className="rounded-lg border border-outline"`
Prefer: `className="rounded-lg shadow-card"`
Why: cards carry no stroke; the ring in `--shadow-card` is the edge and already flips for Night.

Avoid: `.card { transition: background-color 400ms; }`
Prefer: no transition on the element.
Why: the phase change is one compositor crossfade of the page; a per-element transition fights it and costs frames.

Avoid: `color: var(--palette-blue-750);`
Prefer: `color: var(--primary);`
Why: primitives are for phase blocks; `--primary` is blue only in Day.

## Review checklist

- [ ] No hex, rgb or `--palette-*` outside a phase block, a domain token set or a documented exception.
- [ ] Text and its surface come from a matching pair (`on-surface` on `surface*`, `on-primary` on `primary`).
- [ ] The component reads right with `data-phase` set to each of dawn, day, dusk and night.
- [ ] Cards and menus use `shadow-card`, not a border.
- [ ] Forced-colours still shows an edge on anything that relies on the ring.
- [ ] Any new role is added to all four phase blocks and to the `@theme inline` bridge.
