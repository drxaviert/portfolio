# Sliding indicator (nav active pill)

One primitive, `GlideCapsule` (`src/components/home/glide-capsule.tsx`), draws every moving pill in the
nav run and the drawer breadcrumb. Two instances share one run:

| Kind | Marks | Shown | Weight |
| --- | --- | --- | --- |
| `current` | the active route's item | always (touch too) when an item is current | full `--surface-container` |
| `hover` (default) | the pointer's item | fine pointer inside the run | `--nav-hover-fill` at `0.55` |

The `current` capsule is first in the DOM, so the hover capsule stacks over it, the same as the phase
picker's faint hover over its selected segment.

## Motion

- Two spring edges (`glide-spring.ts`: lead stiffness 1100, trail 900, damping 0.9, trail held 100ms from rest).
  They are calibrated to the phase picker's stretch-and-snap (180ms lead ease-out cubic, 220ms trail after a
  120ms lag), so the picker and nav pills read as one motion. Retargeting keeps position and velocity, so a
  reversal mid-slide never restarts.
- The pill is a `clip-path` on a run-wide layer: paint only, no layout.
- Appearing is instant (first load, or a route that gains an item); leaving fades in 150ms
  (`--duration-short-3`). First load never slides in from 0: the first placement snaps.
- A resize re-places the capsule; labels have reserved Work Sans widths (`NAV_LABEL_EM`), so a font swap does not shift items.

## Routes and fallbacks

- `/work` and `/work/*` -> Work; `/play`, `/about` -> own item; `/` and others -> no capsule (fade out).
- Until the capsule has placed (server render, first frame) and under `prefers-reduced-motion` (capsule hidden), the
  current item paints its own `bg-surface-container`; `nav-items.css` clears it once `data-visible` is set.

## Adding an indicator

Give the run a ref list of items, render `<GlideCapsule kind="current" items target visible />`, and drop the
per-item fill. Do not add a new timing.
