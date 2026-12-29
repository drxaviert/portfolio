# Lightbox switch

One motion, `useLightboxSwitch` (`src/components/lightbox/`), steps between two items in every lightbox: one frame glides from
the old picture's size to the new one's while the two crossfade inside it, each in its own proportions. It reads as one object,
not as two pictures of different sizes crossing. Live on `/design-system` (development only), "Lightbox switch".

## When to use it

In every surface that shows one item large and steps to the next one in place (keys, dots, buttons). Not for a dialog with one
item, inline tabs or a carousel.

| Surface | Steps | How |
| --- | --- | --- |
| Case-study lightbox (`media-zoom.tsx`; `/work/<slug>`, `/play/<slug>`) | keys, dots; a swipe has its own strip | the switch |
| Work Playground viewer (`focus-viewer.tsx`) | keys, screen-reader buttons; a swipe has its own strip | the switch |
| The example (`lightbox-demo.tsx`; `/design-system`) | keys, dots | the switch |
| Daily painting (`art-dialog.tsx`), the drawer (`drawer-shell.tsx`) | no: one item | not applicable |

## Timing

Set once, in `lightbox-switch.css`, on `[data-lightbox-switch]`, and read when a step is asked for.

| Part | Token | Value | Reduced motion |
| --- | --- | --- | --- |
| The frame's way | `--lightbox-step` | `--duration-medium-5` (300ms) | `--duration-short-4` (160ms): the old picture's fade, no travel |
| Its curve | `--lightbox-step-ease` | `--ease-default` | `--ease-standard` |
| The crossfade | `--lightbox-step-fade` | `--duration-short-6` (180ms) | `--duration-short-4` (160ms) |
| Its curve | `--lightbox-step-fade-ease` | `--ease-step-quick` | the same |

A lightbox does not set these. Only the example does, for its slow motion.

## The room for the picture

**A picture is fitted to what is free between the nav and the lightbox's own controls, and stands in the middle of that.** Nothing
lies over it, at any size of the screen. One element is that room, `.lightbox-area` (`src/components/lightbox/area.css`), on every
page of every lightbox. Nothing else sizes or places a picture: no `vw`, no `dvh`, no breakpoint of a lightbox's own.

| Edge | What sets it |
| --- | --- |
| Top | the nav's lower edge (`--nav-edge-top`) and `--lightbox-gap` (12px), or `--lightbox-above`, whichever is lower on the screen |
| Foot | the same with a phone's dock (`--nav-edge-bottom`) and `--lightbox-below` |
| Sides | `--lightbox-beside`, or the page gutter. One number for both, so that the middle stays the middle |
| At most | `--lightbox-max-w`, `--lightbox-max-h`: a share of the screen, for a large one |

- **The nav's edges** are in `globals.css` beside its other geometry, made of the tokens the bar itself stands on: a change of its
  height, inset or scale moves the pictures with it. They are painted px; a lightbox inside a zoomed layer says so (`--lightbox-px`).
- **A lightbox's own controls** place themselves by the same variables that it makes `--lightbox-above` and `-below` of, so the
  button and the room cannot part.
- **A nav that leaves** while the lightbox is open (a phone's dock) takes no room: set `--nav-edge-bottom: 0px` next to that rule's
  condition. Do not send it away to win room.
- **Two ways to use it.** In CSS, `lightbox-fit` on the frame, with `--picture-w` and `--picture-h` (container units of the
  room). In a script, `fitArea(picture, measureArea(element))`: the canvas needs numbers for its WebGL plane, and the viewer's
  frames take the same ones, so plane and frame are one box, also after a resize.
- **Everything that moves goes to or from the frame at rest** (open, close, step, swipe), so it needs no number of its own.

| Lightbox | Above | Below | At most |
| --- | --- | --- | --- |
| Case study | close button, 5dvh at least | the dots' band | 92% by 90% |
| Work Playground | close button; on a phone the breadcrumb | the caption's chip | 88% by 80% of the panel, past 768 never under 736px wide while the gutters allow; the page gutter on a phone |
| The example | close button | the dots, over a phone's dock | 92% by 90% |

On its side a phone has no height to give: there the case-study picture keeps clear of the close button at the sides.

**Why (pf-5lp.73).** The pictures were fitted to a share of the window (80% or 90% of its height) and centred in it. The nav does not
shrink below 0.89 of its size, so its lower edge stays at 96px: on a screen under about 950px high the tenth left above the
picture is less than that. At 1366x650 the nav lay 20px over the picture on the canvas, and the case-study picture 57px over the nav.

## Adopting it

```tsx
const { pages, pageProps, reset, turn } = useLightboxSwitch({
  open,
  rootRef, // the element with data-lightbox-switch
  trackRef, // the element the pages are in
  closingRef, // true from the start of a close
  pictureAt: (index) => items[index], // width, height, focal
});

<dialog ref={rootRef} data-lightbox-switch="">
  <div ref={trackRef}>
    {pages.map((page) => (
      <div key={page.id} className="page" {...pageProps(page)}>
        <div className="lightbox-area">
          <div className="frame lightbox-fit" data-switch-frame="" style={…--picture-w, --picture-h…}>
            …items[page.index]…
          </div>
        </div>
      </div>
    ))}
  </div>
</dialog>
```

1. Copy the shape of `lightbox-demo.tsx`, the smallest one.
2. The page is as large as the screen (`position: absolute; inset: 0`), with the room in it and the frame in the room: import
   `area.css` and say where your controls are (above). The frame has the picture's shape, `overflow: hidden` and `--radius-lg`. Put no transition, transform or opacity of your own on either
   while a step is on its way.
3. `reset(index, count, { loop })` in the handler that opens it. `turn(1)` and `turn(-1)` step, and go round both ends.
4. Ignore `event.repeat`: a held key is one step.
5. A clip is its poster until `turning` is false, then plays; the one that leaves stops at once.
6. To close from the middle of a step: `backToSeen()`, set `closingRef`, then `flyHome(target, timing)` when `active()`, or fade the
   track. The example only fades.
7. Add the file to `one-switch.test.ts`. It fails for any dialog that takes the arrow keys without the hook.

| Also returned | For |
| --- | --- |
| `strip`, `placeOf(page)` | which item is current, and where a page stands beside its neighbours (a swipe) |
| `dispatch`, `read` | the strip's own actions (`viewer-swipe.ts`), and the state ahead of the render |
| `adjust` | `dispatch` for a change derived while rendering |
| `isSeen()`, `backToSeen()` | is the current item the one on screen; if not, make it so |
| `land()`, `comeBack(timing)` | end a step at once; take a `flyHome` back |
| `catchFlight` (an option) | a step goes on from an open flight, or from what the open left on screen |

## How it is drawn

State: `turn.ts`. Motion: `morph.ts`. Geometry: `pose.ts`, also the case-study lightbox's open and close flight.

- **How one frame is drawn by two.** Each piece draws the same moving frame: one scale for both axes, so that its picture
  covers it on the focal point, and a `clip-path: inset(… round …)` to it. The clip's edges and corners are divided by the
  scale, so on screen the corners stay `--radius-lg`, 12px (`restRadius`). Transform, clip-path and opacity only: no
  width, no height, no layout.
- **Never stretched.** Frame and picture each move in a straight line between two boxes; a mix of two boxes of one shape has
  that shape. The new picture ends whole, at scale 1: pixel for pixel the one that opens on its own.
- **The curve.** `ease` does at most 13% of the way in one 60Hz frame, about the opening flight's 11%, answers in the first
  frame and is half way at 88ms. `--ease-emphasized-standard` and `--ease-step-quick` do 23% and 18%: the lurch the flight
  was retuned away from. An ease-in-out falls behind on quick presses (15 to 28% done after 80ms, against 44%).
- **One clock, one write per frame (pf-3x9.176).** The clock is a Web Animation with no keyframes (its easing, its end); on
  each frame a script reads it and writes `transform` and `clip-path` of both pieces together. **Never as keyframes:**
  Chrome plays an animated `clip-path` off the main thread by rastering each clip, while the transform moves at once. The
  clip then came frames late, at random, and the picture jumped or bulged out of its frame: up to 10px at normal
  speed and 14px at 6x slow CPU on /work/personal. `getComputedStyle` does not show it: both values are right on the main thread. Only composited frames do (a screencast, its pixels measured). The opacities stay keyframes.
  The price: a busy main thread holds the frame for that long, both layers together, and it goes on from the right place.
- **The old piece keeps the shared frame** until it is let go of, or it could show at its own size for one frame.
- **Never empty.** The old picture stays at full strength below until the new one covers it, then lets go: 100% cover in
  every frame. It lets go rather than vanishing because of a file that is missing and a picture one can see through.
- **No slide, also between two pieces of one size:** that step is the same morph with nothing to change, a plain 180ms
  crossfade. Compared with keeping round 2's 20px slide there: the slide shows two edges 20px apart all the way, against one,
  and would need a rule for "the same size" (647 and 648px wide stand side by side on /work/personal).
- **The old picture holds** until the new one's image (a clip's poster) is decoded, 250ms at most, the open flight's cap. The
  dots and the live region answer at the key.
- **Zoomed surfaces.** The drawer is fitted with css `zoom` (fit-scale.md): rects are screen px, styles are layout px. `onPage` is
  the one crossing.

## What interrupts what

Everything goes on from the frame on screen, wherever it has got to. Nothing queues, and two frames at most are mounted for it.

| While a step is on its way | What happens |
| --- | --- |
| A step back to the piece that is leaving | the two turn round, the same one on top |
| A step on to a third | the piece that shows the least is dropped; the other is at full strength at once and goes to its own size until the third is ready |
| A close | the frame on screen goes home with both pictures in it. Early on, while the old piece shows the most, to that one's place |
| A finger | takes hold of the piece that shows the most; its frame finishes on the way |
| A resize | the step lands at once: the places it moves between have moved |
| A step while a swipe is landing | joins the swipe; that is the host's (`use-zoom-swipe.ts`, `joinSwipe` in `focus-viewer.tsx`) |

## Known limits

- **A picture that takes over 250ms to decode** comes in as its blur or its poster and sharpens when it is there. Neighbours are
  not loaded ahead for the keys: that would cost a transfer for each work nobody steps to.
- **The first step in a fresh browser** can lose 50 to 110ms once, while the GPU builds the shaders for a clipped, fading layer
  (a trace shows no script in it). The browser keeps them. The same frame was lost before the switch, under the snap.
- **A busy main thread** holds the frame for that long: the price of one write per frame.
- **Dragging the window** across 1024 or 768 closes the case-study lightbox: the columns of the page behind are dealt anew and
  take the open figure with them. It did so before the switch.
- **The frame has the picture's own shape at rest.** One that crops its picture is not supported.
- Drawn pixels are measured in Chromium only. Real phones are not.

## Measuring a change

Computed styles cannot show this class of bug. Record composited frames (`Page.startScreencast`), find the picture's four edges in
each, and compare them with the straight way between the first and the last: more than 2.5px off is a bad frame. Pictures need a
pattern: flat test colours hide a stretch.

| 1440x900, 9 steps in the Work Playground viewer | 1x | 4x slow CPU | 6x slow CPU |
| --- | --- | --- | --- |
| Before: largest share of the way in one frame (median) | 100% | 100% | 100% |
| Before: frames off, worst | 9 of 289, 200px | 7 of 341, 121px | 12 of 318, 310px |
| After: largest share of the way in one frame (median) | 9% | 12% | 14% |
| After: frames off, worst | 0 of 391, 2px | 0 of 459, 2px | 0 of 444, 2px |

Tests: `turn.test.ts`, `morph.test.ts`, `pose.test.ts`, `area.test.ts`, `one-switch.test.ts` beside the source, and each lightbox's own.
