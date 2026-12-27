import { isPhaseSwitching, skipPhaseSwitch } from "@/lib/theme";

/**
 * Keeps the whole page clickable through a theme crossfade.
 *
 * While a view transition runs, Chrome hit-tests the root element instead of
 * the live page, so a press on the picker, a link or a draggable surface lands
 * on <html> and does nothing. `pointer-events: none` on the pseudo-elements
 * does not restore it (the live content is hidden, so the press falls through
 * to <html>), but ending the transition does, and synchronously.
 *
 * So the first press that lands on <html> mid-crossfade is treated as input
 * the page has to answer:
 *
 *   1. end the crossfade (the document is already in its end state),
 *   2. find the element that was really under the pointer,
 *   3. hand it the press (pointerdown, mousedown) the browser gave to <html>,
 *   4. hand it the click that follows, which the browser also addresses to
 *      <html> because the press and the release had different targets.
 *
 * The original events are stopped at the window, so each listener sees one
 * press, not two. Only the primary button is re-routed: a synthetic click
 * cannot open a link in a new tab, so a middle press is left alone rather than
 * half-handled. Keyboard input is never blocked by a transition and is not
 * touched here.
 */

type Press = { element: Element };

/** Everything copied from the real event onto its replacement. */
function mouseInit(event: MouseEvent): MouseEventInit {
  return {
    bubbles: true,
    cancelable: true,
    composed: true,
    detail: event.detail,
    screenX: event.screenX,
    screenY: event.screenY,
    clientX: event.clientX,
    clientY: event.clientY,
    button: event.button,
    buttons: event.buttons,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    metaKey: event.metaKey,
  };
}

function pointerInit(event: PointerEvent): PointerEventInit {
  return {
    ...mouseInit(event),
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    isPrimary: event.isPrimary,
    width: event.width,
    height: event.height,
    pressure: event.pressure,
  };
}

/** The element a press would have reached had the page been hit-testable. */
function elementAt(x: number, y: number): Element | null {
  const element = document.elementFromPoint(x, y);

  if (
    !element ||
    element === document.documentElement ||
    element === document.body
  ) {
    return null;
  }

  return element;
}

/** Mousedown focuses what it lands on; a re-routed one has to do it by hand. */
function focusLikeMousedown(element: Element): void {
  const focusable = element.closest<HTMLElement>(
    'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="radio"]',
  );

  focusable?.focus({ preventScroll: true });
}

/**
 * Starts re-routing. Returns the cleanup. Safe to call once per page: the
 * ThemeProvider owns it.
 */
export function installPhaseSwitchInput(): () => void {
  let press: Press | null = null;
  /** Replacements this router dispatched, so it never re-routes its own. */
  const own = new WeakSet<Event>();

  const send = (target: Element, event: Event) => {
    own.add(event);
    target.dispatchEvent(event);

    return event;
  };

  const stop = (event: Event) => {
    event.stopImmediatePropagation();
  };

  const onDown = (event: Event) => {
    const down = event as PointerEvent | MouseEvent;

    if (own.has(event) || down.button !== 0) return;

    if (event.type === "pointerdown") {
      press = null;

      if (event.target !== document.documentElement) return;
      if (!isPhaseSwitching()) return;

      // End the fade first: hit testing is live again from here on.
      skipPhaseSwitch();

      const element = elementAt(down.clientX, down.clientY);

      if (!element) return;

      press = { element };
      stop(event);
      send(
        element,
        new PointerEvent("pointerdown", pointerInit(down as PointerEvent)),
      );

      return;
    }

    // The compatibility mousedown follows the pointerdown's target, so it is
    // also addressed to <html> when the pointerdown was.
    if (!press || event.target !== document.documentElement) return;

    stop(event);

    const mousedown = send(
      press.element,
      new MouseEvent("mousedown", mouseInit(down)),
    );

    // A prevented copy prevents the original too, or the browser still selects a
    // word on <html> for a double-click the page has dropped (press.ts).
    if (mousedown.defaultPrevented) event.preventDefault();
    else focusLikeMousedown(press.element);
  };

  const onClick = (event: Event) => {
    const click = event as MouseEvent;

    if (own.has(event) || !press || click.button !== 0) return;

    const armed = press;

    press = null;

    // Only a click the browser addressed to <html> is re-routed; one that
    // already found its element (touch taps are hit-tested afresh) is real.
    if (event.target !== document.documentElement) return;

    const released = elementAt(click.clientX, click.clientY);

    if (!released) return;

    // The browser clicks the nearest common ancestor of the press and the
    // release; the press landed on <html>, so this restores what it would have
    // chosen. A release somewhere else is a drag, not a click.
    const target = armed.element.contains(released)
      ? armed.element
      : released.contains(armed.element)
        ? released
        : null;

    if (!target) return;

    stop(event);
    send(target, new MouseEvent("click", mouseInit(click)));
  };

  const onCancel = () => {
    press = null;
  };

  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("mousedown", onDown, true);
  window.addEventListener("click", onClick, true);
  window.addEventListener("pointercancel", onCancel, true);

  return () => {
    window.removeEventListener("pointerdown", onDown, true);
    window.removeEventListener("mousedown", onDown, true);
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("pointercancel", onCancel, true);
  };
}
