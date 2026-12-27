/**
 * One rule for every overlay on the site: a press acts on one layer only, the
 * one it started on (pf-h2p.80).
 *
 * A layer is a surface that comes and goes over (or in place of) another one:
 * the drawer and each page in it, a full-screen view, a menu. When a click
 * opens, closes or swaps a layer, whatever is now under the pointer was not
 * what the visitor pressed. Three presses used to act on it anyway:
 *
 *   - the second click of a double-click, or the second tap of a double tap;
 *   - the click of a press that has just dismissed a layer by landing outside
 *     it (use-light-dismiss.ts calls `spendPress`);
 *   - a click whose press began on a layer that has gone since.
 *
 * A layer that has moved counts as another one: the nav takes another shape and
 * place with the drawer it opens, and a different item is then under the pointer.
 *
 * All three are the same comparison, made once for the whole page in a window
 * capture listener: the layer the click lands on against the layer its gesture
 * started on. If they differ, the click is dropped before anything sees it. A
 * click on the same layer is never touched, so a toggle can be double-clicked
 * and a carousel stepped as fast as the visitor likes.
 *
 * A new overlay gets this for free when it is a `<dialog>`. Anything else says
 * what it is with `data-layer="<name>"` on its root; a layer whose content is
 * swapped in place (the drawer) changes the name with the content. The rest of
 * the document is one layer, the page.
 *
 * Only pointers are judged. A click from the keyboard, a screen reader or a
 * script has `detail` 0 and always goes through.
 *
 * Installed at import, from the nav (always mounted), like input-modality.ts:
 * the first click of a double-click comes before the overlay's code has loaded.
 */

/**
 * How soon a second press on the same spot still belongs to the first. The
 * browser counts a mouse's clicks itself, at the speed set in the visitor's OS
 * (`detail` 2 and 3). A phone does not: every tap there has `detail` 1, so taps
 * are counted here. From the release to the next press; Android's own double tap
 * is 300ms and iOS's about 350ms. Nobody sees a new page, decides and presses
 * the same spot in less.
 */
export const REPEAT_MS = 350;

/** How far apart two such presses may land: one touch target. */
export const SAME_SPOT_PX = 44;

/** How far a layer may drift and still be where it was: rounding, no more. */
const MOVED_PX = 4;

type Point = { x: number; y: number };

/** A layer as it was at one moment: its element, its name and its box. */
type Layer = {
  root: Element | null;
  name: string | null;
  box: DOMRect | null;
};

/** The press in progress, from its pointerdown to its click. */
type Press = Point & {
  target: EventTarget | null;
  layer: Layer;
  /** It follows the last click on the same spot, within REPEAT_MS. */
  repeat: boolean;
  /** It has dismissed a layer: that was its whole effect. */
  spent: boolean;
};

const LAYER_SELECTOR = "dialog, [data-layer]";

/** Matches no layer: what a gesture that has spent itself started on. */
const SPENT: Layer = { root: null, name: "spent", box: null };

let press: Press | null = null;
/** The last click that was let through (or spent), which a repeat follows. */
let last: (Point & { layer: Layer; at: number }) | null = null;
/** When a layer last arrived later than the click that asked for it. */
let arrivedAt = Number.NEGATIVE_INFINITY;
/** When the browser saw the press that the crossfade's router hands on. */
let handedOnAt: number | null = null;
/** Where the click being handled was pressed (`pressedOutside`). */
let clickStart: Point | null = null;

function layerOf(target: EventTarget | null): Layer {
  const root =
    target instanceof Element ? target.closest(LAYER_SELECTOR) : null;

  return {
    root,
    name: root?.getAttribute("data-layer") ?? null,
    box: root?.getBoundingClientRect() ?? null,
  };
}

/** Its edges are where they were. The nav keeps its corner and changes height. */
function sameBox(a: DOMRect | null, b: DOMRect | null): boolean {
  if (!a || !b) return a === b;

  return (["left", "top", "right", "bottom"] as const).every(
    (edge) => Math.abs(a[edge] - b[edge]) <= MOVED_PX,
  );
}

function sameLayer(a: Layer, b: Layer): boolean {
  return a.root === b.root && a.name === b.name && sameBox(a.box, b.box);
}

/**
 * While the theme crossfades the browser addresses input to <html>, and
 * phase-switch-input.ts hands it on to the element that was really pressed. The
 * copy it dispatches comes through here again; the original is not judged.
 */
function isRerouted(event: Event): boolean {
  return event.target === document.documentElement;
}

function follows(event: MouseEvent): boolean {
  if (!last) return false;

  const at = handedOnAt ?? event.timeStamp;

  return (
    at - Math.max(last.at, arrivedAt) < REPEAT_MS &&
    Math.hypot(event.clientX - last.x, event.clientY - last.y) <= SAME_SPOT_PX
  );
}

/**
 * The layer the gesture behind this event started on. Null when there is nothing
 * to compare: a click with no press of its own (an assistive tool), or one let go
 * on the very thing it pressed, which may have moved meanwhile.
 */
function origin(event: MouseEvent): Layer | null {
  // A double and a triple click are the gestures there are. A fourth click is a
  // new one, so somebody who keeps clicking is answered again.
  const counted = event.detail === 2 || event.detail === 3;

  if ((press?.repeat || counted) && last) return last.layer;

  return press && press.target !== event.target ? press.layer : null;
}

function drop(event: Event): void {
  event.preventDefault();
  event.stopImmediatePropagation();
}

function onPointerDown(event: PointerEvent): void {
  if (!event.isPrimary) return;

  if (isRerouted(event)) {
    press = null;
    handedOnAt = event.timeStamp;
    return;
  }
  // The copy comes at once, from a script; a press of the visitor's own is new.
  if (event.isTrusted) handedOnAt = null;

  // The mouse's Back and Forward buttons change the page by themselves.
  if (event.button > 2) last = null;

  press = {
    target: event.target,
    layer: layerOf(event.target),
    x: event.clientX,
    y: event.clientY,
    repeat: follows(event),
    spent: false,
  };
  handedOnAt = null;
}

/**
 * What a press does before its click: move focus and, on a double-click, select
 * a word. A drag that starts here is a pointer gesture and is not stopped.
 */
function onMouseDown(event: MouseEvent): void {
  if (isRerouted(event)) return;

  if (press?.spent) {
    event.preventDefault();
    return;
  }

  const from = origin(event);

  if (from && !sameLayer(from, layerOf(event.target))) drop(event);
}

function onClick(event: MouseEvent): void {
  if (event.detail === 0 || event.button > 1 || isRerouted(event)) return;

  const spent = press?.spent ?? false;
  const from = origin(event);
  const layer = layerOf(event.target);

  clickStart = press && { x: press.x, y: press.y };
  press = null;

  if (!spent && from && !sameLayer(from, layer)) {
    drop(event);
    return;
  }

  last = {
    x: event.clientX,
    y: event.clientY,
    layer: spent ? SPENT : layer,
    at: event.timeStamp,
  };

  if (spent) drop(event);
}

/** Anything else the visitor does ends the gesture. */
function onOtherInput(): void {
  last = null;
}

function onPointerCancel(): void {
  // The press became a scroll.
  press = null;
  last = null;
}

if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", onPointerDown, true);
  window.addEventListener("mousedown", onMouseDown, true);
  window.addEventListener("click", onClick, true);
  // The middle button: it opens links in a new tab.
  window.addEventListener("auxclick", onClick, true);
  window.addEventListener("pointercancel", onPointerCancel, true);
  window.addEventListener("keydown", onOtherInput, true);
}

/**
 * The press in progress has dismissed a layer, so its click does nothing more,
 * and neither does a second press of the same double tap. Dragging or scrolling
 * on from it still works.
 */
export function spendPress(): void {
  if (press) press.spent = true;
}

/**
 * A layer the visitor asked for has just arrived, some time after the click (a
 * route change). An impatient second press on the same spot is still the first
 * one's until REPEAT_MS after this.
 */
export function layerArrived(): void {
  arrivedAt = performance.now();
}

/** How far a press may drift and still be one on a single thing. */
const DRIFT_PX = 10;

/** Content fainter than this has not arrived yet, and nobody aimed at it. */
const SHOWN = 0.5;

function opacityWithin(element: Element, root: Element): number {
  let opacity = 1;

  for (
    let node: Element | null = element;
    node && node !== root;
    node = node.parentElement
  ) {
    opacity *= Number(getComputedStyle(node).opacity || 1);
  }

  return opacity;
}

/**
 * Hands a click to what is under it inside `content`, which is on screen but was
 * inert when the press began, so the browser gave it to whatever is behind. Only
 * to something that can be seen, a block that has not faded in is not there yet,
 * and only a press that stayed where it was, not a drag.
 */
export function pressThrough(
  event: MouseEvent,
  content: HTMLElement | null,
): void {
  if (!content) return;

  const { clientX: x, clientY: y } = event;
  if (clickStart && Math.hypot(x - clickStart.x, y - clickStart.y) > DRIFT_PX) {
    return;
  }

  // Hit testing skips what is inert; it comes back before anything is painted.
  const { inert } = content;
  content.inert = false;
  const target = document.elementFromPoint(x, y);
  content.inert = inert;

  if (!target || !content.contains(target)) return;
  if (opacityWithin(target, content) < SHOWN) return;

  target.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      composed: true,
      detail: event.detail,
      clientX: x,
      clientY: y,
      screenX: event.screenX,
      screenY: event.screenY,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      metaKey: event.metaKey,
    }),
  );
}

/**
 * Whether a click is a press on the outside of `box`: it began and ended there.
 * Selecting text in a box and letting go past its edge is not one, and neither is
 * a press on a box that cannot take presses yet, which the browser hands to
 * whatever is behind it.
 */
export function pressedOutside(
  event: Pick<MouseEvent, "clientX" | "clientY">,
  box: Element | null,
): boolean {
  const rect = box?.getBoundingClientRect();
  if (!rect) return true;

  const within = ({ x, y }: Point) =>
    x > rect.left && x < rect.right && y > rect.top && y < rect.bottom;
  const end = { x: event.clientX, y: event.clientY };

  return !within(end) && !within(clickStart ?? end);
}
