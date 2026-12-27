# Input and layers: which layer a press or a key belongs to

A **layer** is a surface that comes and goes over (or in place of) another one: the drawer and each
page in it, a full-screen view, a menu. Three rules decide which layer gets the input. They live in
`src/components/overlay/`, every overlay runs through them, and no overlay carries a guard of its own
(pf-h2p.80).

| Rule | Where | What it stops |
| --- | --- | --- |
| A press acts only on the layer it started on | `press.ts` | the second click of a double-click, or tap of a double tap, acting on what the first one opened, closed or swapped |
| A press that dismisses a layer does only that | `use-light-dismiss.ts`, `spendPress` | the tap that closes a menu also opening the card under it |
| The topmost layer owns Tab | `tab-loop.ts` | focus stuck behind, or running out of, the open layer |

## A press acts on one layer

One listener on the window compares the layer a click lands on with the layer its gesture started on.
If they differ the click is dropped, and so are the focus and the word selection its mousedown would
have made. A layer that has moved counts as another one: the nav rides up with the drawer it opens, and
at 768 a different item is then under the pointer. Clicks that stay on one layer are never touched: a toggle, the carousel and the lightbox's
dots take presses as fast as they come.

What belongs to one gesture:

- up to three presses; a fourth is a new gesture, so whoever keeps clicking is answered;
- with a mouse, the browser's own count (`detail` 2 and 3), so at the speed set in the visitor's OS;
- a press on the same spot (`SAME_SPOT_PX`, 44px) within `REPEAT_MS` (350ms) of the last release. A
  phone gives every tap `detail` 1, so taps are counted here. Android's own double tap is 300ms, iOS's
  about 350ms, and nobody reads a new page and presses the same spot in less;
- the same, counted from the arrival of a page that took its time (`layerArrived`, called by the
  drawer), so an impatient second tap on "← Work" does not open the row that lands under it.

Never judged: a single press (a phone may aim it at a control next to the finger, on another layer),
the keyboard, a screen reader or a script (`detail` 0). A key press or a scroll in
between ends the gesture, so Esc and then a quick click is two things. Pointerdown is not stopped, so
a drag or a scroll always starts.

## A new overlay

- A `<dialog>` opened with `showModal()` is a layer with nothing to add.
- Anything else: `data-layer="<name>"` on its root. If its content is swapped in place, change the
  name with the content (the drawer uses the route, the nav is `nav`).
- A menu or a popover row: `useLightDismiss(open, [layer, trigger], onDismiss)`. It closes on the
  press, and a scroll or a drag that begins outside closes it and carries on. Give focus back with
  `returnFocusTo(trigger)` (`input-modality.ts`).
- A backdrop: dismiss only when `pressedOutside(event, box)`. The press has to begin and end outside
  the box, so a text selection let go past the edge is not a dismiss, and neither is a press on a
  panel that is still inert, which the browser hands to whatever is behind it (`pressThrough`).
- Tab: call `loopTab(event, [group, group])` with the layer's groups in Tab order. It joins the ends
  and leaves the rest to the browser. A layer that others can open over also checks `openDialog()`.
  Take stops from `tabStops`, never from a selector: in a radio group only the checked button is one.
- Put a backdrop's `onClick` on the backdrop itself, not on an ancestor: a phone aims a tap at the
  nearest element with a handler of its own.
- Do not add a click guard (`event.detail > 1`), a timer or a "just opened" flag to a component.

## Per layer

| Layer | Named by | Outside press | Tab |
| --- | --- | --- | --- |
| Drawer page | `data-layer` = its route | scrim: back to the index, or close | skip link → panel → nav → skip link |
| Nav | `data-layer="nav"` | — | part of the drawer's loop |
| Case-study lightbox | `<dialog>` | a click anywhere on it closes | the browser's own (specs/media-zoom.md) |
| Daily painting | `<dialog>` | backdrop closes | Close ↔ museum link |
| Phone theme menu, tablet phase row | inside the nav | closes, and only that | leaving the menu closes it |
| Home and everything else | the page (no name) | — | document order |

The Work Playground's viewer is part of its page: its tiles, swipes and Tab order are its own
(specs/work-playground.md). So are the nav slingshot and the home carousel's rule for the second click
of a double-click ([motion.md](./motion.md), "One guard for every pointer").

The drawer's content is inert until the panel lands, so no hover starts under a moving page. A click on
it before that still counts: `pressThrough` hands it to what is under the pointer, if that is at least
half faded in. A row that can be read can be clicked.

Tests: `press.test.ts`, `tab-loop.test.ts`, and "pf-h2p.80" in the drawer, lightbox, painting and theme
suites. In a test use `pressOn` (`test-press.ts`); a bare `fireEvent.click` has `detail` 0 and reads as a
key press.
