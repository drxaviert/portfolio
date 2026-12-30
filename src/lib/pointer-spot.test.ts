import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PointerSpot } from "./pointer-spot";

let view: HTMLElement;
let changed: ReturnType<typeof vi.fn<(moved: boolean) => void>>;
let spot: PointerSpot;
let stop: () => void;
let hovers = true;
const item = () => view.querySelector<HTMLElement>("li")!;
const over = () => spot.over(view, "li");
const send = (
  type: "pointerMove" | "pointerOver" | "pointerOut" | "pointerDown",
  init: object = {},
) => {
  // jsdom's event has no pointer type of its own.
  const { pointerType = "mouse", ...rest } = init as { pointerType?: string };
  const event = new MouseEvent(type.toLowerCase(), { bubbles: true, ...rest });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  fireEvent(item(), event);
};
/** The browser's own word for what is under the pointer. */
const hovered = (yes: boolean) => {
  const find = view.querySelector.bind(view);
  view.querySelector = ((selector: string) =>
    selector.endsWith(":hover")
      ? yes
        ? find("li")
        : null
      : find(selector)) as typeof view.querySelector;
};

beforeEach(() => {
  hovers = true;
  vi.stubGlobal("matchMedia", () => ({ matches: hovers }));
  document.body.innerHTML = "<div><ul><li></li></ul></div>";
  view = document.body.querySelector("div")!;
  document.elementFromPoint = (x) => (x < 100 ? item() : document.body);
  changed = vi.fn<(moved: boolean) => void>();
  spot = new PointerSpot(changed);
  stop = spot.watch();
  // Each case starts from a mouse, whatever the last one ended on.
  send("pointerMove", { clientX: 1 });
  stop();
  changed.mockClear();
  spot = new PointerSpot(changed);
  stop = spot.watch();
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

it("knows a pointer that has not moved since the page came up", () => {
  expect(over()).toBeNull();
  hovered(true);
  expect(over()).toBe(item());
  view.setAttribute("inert", "");
  expect(over()).toBeNull();
});

it("tells a move from a page that changed under a still pointer", () => {
  send("pointerOver", { clientX: 10, clientY: 10 });
  expect(changed).toHaveBeenLastCalledWith(false);
  expect(over()).toMatchObject({ x: 10, y: 10 });
  send("pointerMove", { clientX: 10, clientY: 10 });
  expect(changed).toHaveBeenLastCalledWith(false);
  send("pointerMove", { clientX: 12, clientY: 10 });
  expect(changed).toHaveBeenLastCalledWith(true);
});

it("is nowhere in the view when it is elsewhere, or out of the window", () => {
  send("pointerMove", { clientX: 200 });
  expect(over()).toBeNull();
  send("pointerMove", { clientX: 10 });
  expect(over()).not.toBeNull();
  hovered(true);
  send("pointerOut", { relatedTarget: null });
  expect(over()).toBeNull();
});

it("asks the browser again when the window comes back", () => {
  send("pointerOut", { relatedTarget: null });
  hovered(true);
  changed.mockClear();
  fireEvent.focus(window);
  expect(changed).toHaveBeenCalledWith(false);
  expect(over()).toBe(item());
});

it("never counts a finger, nor what a tap leaves behind", () => {
  hovered(true);
  send("pointerMove", { clientX: 10 });
  send("pointerDown", { clientX: 10, pointerType: "touch" });
  expect(over()).toBeNull();
  // The mouse event a browser makes up after the tap.
  send("pointerOver", { clientX: 10 });
  expect(over()).toBeNull();
  // The mouse itself is heard at once.
  send("pointerMove", { clientX: 11 });
  expect(over()).toMatchObject({ x: 11 });
});

it("does not trust a stuck :hover where nothing can hover", () => {
  hovers = false;
  hovered(true);
  expect(over()).toBeNull();
});
