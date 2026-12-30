# Sliding indicator (nav active pill)

One motion, `stretch-flight.ts` (`src/components/motion/`), moves every sliding highlight: the phase picker
and the List / Grid switch ([segment-highlight.md](./segment-highlight.md)), the scroll ruler and the nav's active pill (`stretch-capsule.tsx`). Timing and easing live
only there; `segment-highlight.tsx` and the nav both call `createStretchFlight` / `sampleStretchFlight`.

## What the picker does (and so does the nav)

Stretch and snap. The pill is two edges. The leading edge leaves at once and arrives in 180ms on
`1 - (1 - t)^3`; the trailing edge holds 120ms, then closes in 220ms on `1 - (1 - t)^5`. The pill elongates over
both items and contracts onto the target with no overshoot. It is one fully opaque shape the whole way: no opacity
change while it moves. Both edges start from where the shape is now, so a reversal mid-flight continues from the
current edges. The clock starts on the first painted frame.

## Nav specifics

- The pill is a `clip-path` on a run-wide layer (`.nav-glide--current`): paint only, no layout.
- Placement without travel: first load, and a route that gains an item after none had one. Leaving (home) fades
  out in 150ms; appearing is instant.
- A primary click claims the clicked item immediately (`nav-items.tsx`), so the slide starts at the click and not
  when the route resolves (hundreds of ms in dev). The claim is dropped when the pathname changes.
- The hover pill (`GlideCapsule`, springs, 0.55 weight) is hidden on the current item, so it never reads as a
  second active pill at the destination. It still follows the pointer over the other items.
- Resize re-places the pill on its item. Labels have reserved Work Sans widths, so a font swap does not shift them.
- Reduced motion: the layer is hidden, no `data-visible`, and the current item paints its own fill instead.
- Routes: `/work` and `/work/*` -> Work; `/play`, `/about` -> own item; `/` and others -> no pill.

## Adding an indicator

A segmented control uses [segment-highlight.md](./segment-highlight.md) and writes none of this. Anything else:
Keep the shape as two edges, call `createStretchFlight(edgeLeft, edgeRight, targetLeft, targetRight)` on retarget
and `sampleStretchFlight(flight, now)` in the frame loop. Do not add a new timing or an opacity crossfade.
