import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { topFade, useShowTop } from "./use-show-top";

/** jsdom has no layout, so the scroll box is a plain object with a height. */
function scrollBox(clientHeight: number, scrollHeight = 5000): HTMLElement {
  const element = document.createElement("div");
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    value: scrollHeight,
  });
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    value: clientHeight,
  });

  return element;
}

function scrollTo(element: HTMLElement, top: number) {
  act(() => {
    element.scrollTop = top;
    element.dispatchEvent(new Event("scroll"));
  });
}

describe("useShowTop", () => {
  it("is false while the reader is at the top", () => {
    const { result } = renderHook(() => useShowTop(scrollBox(600)));

    expect(result.current).toBe(false);
  });

  it("is true once the reader is more than one screen down", async () => {
    const element = scrollBox(600);
    const { result } = renderHook(() => useShowTop(element));

    scrollTo(element, 601);

    await waitFor(() => expect(result.current).toBe(true));
  });

  it("is false again back inside the first screen, where the fade is 0", async () => {
    const element = scrollBox(600);
    const { result } = renderHook(() => useShowTop(element));

    scrollTo(element, 601);
    await waitFor(() => expect(result.current).toBe(true));

    scrollTo(element, 300);

    await waitFor(() => expect(result.current).toBe(false));
  });

  it("stays false until the scroll container exists", async () => {
    const element = scrollBox(600);
    const { result, rerender } = renderHook(
      ({ scrollEl }: { scrollEl: HTMLElement | null }) => useShowTop(scrollEl),
      { initialProps: { scrollEl: null as HTMLElement | null } },
    );

    expect(result.current).toBe(false);

    rerender({ scrollEl: element });
    scrollTo(element, 601);

    await waitFor(() => expect(result.current).toBe(true));
  });

  it("writes the scroll-linked fade to the button, 0 to 1 over the ramp after one screen", async () => {
    const element = scrollBox(600);
    const button = document.createElement("button");
    const ref = { current: button };
    renderHook(() => useShowTop(element, 1, ref));

    await waitFor(() =>
      expect(button.style.getPropertyValue("--top-fade")).toBe("0"),
    );

    scrollTo(element, 600 + 105);
    await waitFor(() =>
      expect(button.style.getPropertyValue("--top-fade")).toBe("0.5"),
    );

    scrollTo(element, 900 + 100);
    await waitFor(() =>
      expect(button.style.getPropertyValue("--top-fade")).toBe("1"),
    );
  });
});

describe("topFade", () => {
  it("is 0 when the page cannot scroll", () => {
    expect(topFade(0, 800, 800, 1)).toBe(0);
  });

  it("starts at one screen and reaches 1 after the ramp", () => {
    expect(topFade(800, 800, 5000, 1)).toBe(0);
    expect(topFade(800 + 140, 800, 5000, 1)).toBeCloseTo(0.5);
    expect(topFade(800 + 280, 800, 5000, 1)).toBe(1);
  });

  it("reaches 1 at the bottom of a short page (max scroll 200 < 1 screen)", () => {
    expect(topFade(100, 800, 1000, 1)).toBe(0);
    expect(topFade(150, 800, 1000, 1)).toBeCloseTo(0.5);
    expect(topFade(200, 800, 1000, 1)).toBe(1);
  });

  it("is 0, not NaN, when the container has no height", () => {
    expect(topFade(10, 0, 500, 1)).toBe(0);
  });
});
