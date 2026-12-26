import { act } from "@testing-library/react";
import { afterEach } from "vitest";

// Tests press in the future (`at`). A key press ends the gesture (press.ts), so
// the next test in the file does not start inside this one's double-click.
afterEach(() => {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift" }));
});

export type TestPress = {
  /** The browser's own click count; 1 for every tap on a phone. */
  detail?: number;
  x?: number;
  y?: number;
  /** When it goes down, in event time (ms). Its click is `HOLD` later. */
  at?: number;
  /** What the click lands on, when that is not what was pressed. */
  release?: Element;
  /** Where the pointer is let go, when that is not where it went down. */
  to?: { x: number; y: number };
  init?: MouseEventInit & { pointerType?: string };
};

/**
 * Now, on the clock events are stamped with. In a browser that is
 * `performance.now()`; jsdom's events run on a clock of their own.
 */
export function eventTime(): number {
  return new Event("now").timeStamp;
}

/** From the pointer going down to its click. */
const HOLD = 40;

/**
 * For tests: one press as a browser sends it (pointerdown, mousedown, pointerup,
 * mouseup, click). `fireEvent.click` is only the last of these, and with `detail`
 * 0 it reads as a key press, which no overlay rule judges.
 *
 * Returns whether the mousedown and the click were left alone (not prevented).
 */
export function pressOn(
  target: Element,
  { detail = 1, x = 0, y = 0, at, release = target, to, init }: TestPress = {},
): { mousedown: boolean; click: boolean } {
  const start = at ?? eventTime();
  const end = to ?? { x, y };
  const send = (
    on: Element,
    type: string,
    late: boolean,
    Kind: typeof MouseEvent,
  ) => {
    const point = late ? end : { x, y };
    const event = new Kind(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      detail: type.startsWith("pointer") ? 0 : detail,
      clientX: point.x,
      clientY: point.y,
      ...(Kind === MouseEvent ? {} : { isPrimary: true, pointerId: 1 }),
      ...init,
    } as PointerEventInit);
    Object.defineProperty(event, "timeStamp", {
      value: start + (late ? HOLD : 0),
    });
    let allowed = true;
    act(() => {
      allowed = on.dispatchEvent(event);
    });

    return allowed;
  };
  const button = init?.button ?? 0;

  send(target, "pointerdown", false, PointerEvent);
  const mousedown = send(target, "mousedown", false, MouseEvent);
  send(release, "pointerup", true, PointerEvent);
  send(release, "mouseup", true, MouseEvent);
  const click = send(
    release,
    button === 0 ? "click" : "auxclick",
    true,
    MouseEvent,
  );

  return { mousedown, click };
}
