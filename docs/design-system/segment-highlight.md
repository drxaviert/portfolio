# Segment highlight (segmented controls)

The moving highlight of a control where one of several segments is chosen: the theme picker (mode track and Day phase
row) and the List / Grid switch. One primitive, `src/components/motion/segment-highlight.tsx`, for any number of segments
of any width. The flight itself (180ms, 120ms hold, 220ms) is the site's one sliding motion,
[sliding-indicator.md](./sliding-indicator.md).

**Use it** for a small set (2 to 5) of sibling choices in one track, always one selected. **Do not** use it for filter pills
(each has its own box), tabs that change route (the nav's `StretchCapsule`), or a single on/off button.

## What it does

There is no goo filter and no blur. The metaball look is two capsules of one colour, drawn as SVG paths:

| Part | Behaviour |
| --- | --- |
| Selected capsule | Stretch and snap: the leading edge leaves at once, the trailing edge holds, so it covers both segments, then closes on the new one. Fully opaque, no overshoot. |
| Hover capsule (the "magnet") | The same shape at 0.55 opacity, beneath the selected one. It fades in (150ms) where the pointer is, stretches with the same flight from segment to segment, and fades out where it was. Mouse only. |
| Press | Moves nothing in the highlight. The control scales its own label (picker 0.96, switch 0.97). |
| Interrupted | A new target starts from the two edges as painted, at any moment. |
| Placed, no travel | First draw, a remembered choice on load, a track that comes back after `display: none`, a segment that changed size, a track with `active` false. |
| Theme crossfade | The browser reports a leave for a mouse that did not move; it is held until the fade ends, then `:hover` decides (pf-5lp.38). |
| Reduced motion | The layers are hidden; the control crossfades its segments' own fill. |

The clock is `requestAnimationFrame` time, so the time-scale panel slows it. A frame writes one `d` attribute and lays out
nothing. A click reads no layout.

## API

| Export | Job |
| --- | --- |
| `SegmentHighlight` | Both capsules. `boxes` (edges in px, or null: draw nothing), `frame` (`width`, `height`, `inset`, `radius`), `selectedIndex`, `hover`, `active`, `ready` (false while the selection is the server's guess). |
| `useSegmentHover` | `{ index, layerRef, onPointerOver, onPointerLeave }` for a track. `segment` is a selector; `onEnter` / `onLeave` are for the control's own extras (the picker's icon settle). |
| `useSegmentBoxes` | Measures segments whose width comes from their text, in a `ResizeObserver`, free of `zoom` and transforms. Segments of a fixed width pass numbers instead, as the picker does. |

CSS on the track: `--segment-highlight-fill` (a surface role, opaque; default `--toggle-selected`) and
`--segment-highlight-clip` (the track's radius; default 6px).

## Adopting it

1. The track is `position: relative`, `box-sizing: border-box`; the segments are `position: relative`, with no fill of their own.
2. Render `SegmentHighlight` first in the track, then the segments. Put the two pointer handlers on the track.
3. Labels must be legible on the page, on the fill, and on both at once, in all four phases: a capsule passes under them.
4. Choice remembered in the browser: paint the first look in CSS from `<html>`, and drop that fill only behind
   `.shape-layer[data-placed] ~ segment`, within `(prefers-reduced-motion: no-preference) and (forced-colors: none)`. The
   capsule then takes over in place. Pass `ready={false}` while hydrating.
5. Reduced motion and forced colours: the segment paints its own selected fill, and forced colours hide `.shape-layer`.

`view-switch.tsx` and `view-switch.css` are the shortest complete example.

## Limits

- The path is drawn on the main thread. A long task during a flight makes the capsule skip ahead; it never ends late.
- A capsule is drawn at the segment's exact fractional edge, where a CSS background snaps to whole pixels, so an edge
  can look softer by less than a pixel.
