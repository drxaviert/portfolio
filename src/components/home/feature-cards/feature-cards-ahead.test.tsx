import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { posterAhead, posterNear } from "./face";
import { FeatureCards } from "./feature-cards";

// The covers are filled into whatever slides the layout draws: eleven empty
// cards of a four-slot row stand in for it.
const SLOT_COUNT = 11;
vi.mock("../home-layout", () => ({
  HomeLayout: () => (
    <div data-orientation="horizontal">
      {Array.from({ length: SLOT_COUNT }, (_, slot) => (
        <div
          key={slot}
          aria-roledescription="slide"
          aria-label={`${slot + 1} of ${SLOT_COUNT}: W${slot}`}
          data-slot={slot}
        >
          <div className="car-clip">
            <div className="car-content" />
          </div>
        </div>
      ))}
    </div>
  ),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/components/work/warm-reader", () => ({ WarmReader: () => null }));

const covers = Object.fromEntries(
  Array.from({ length: SLOT_COUNT }, (_, i) => [
    `W${i}`,
    { poster: `/p${i}.jpg` },
  ]),
);

let saveData = false;
let complete = false;

beforeEach(() => {
  saveData = false;
  complete = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("min-width"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => {
    run(0);
    return 0;
  });
  Object.defineProperty(navigator, "connection", {
    configurable: true,
    get: () => ({ saveData }),
  });
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockImplementation(
    () => complete,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const mount = () =>
  render(<FeatureCards items={[]} covers={covers} playCard={null} />).container;
const fetched = (root: HTMLElement) =>
  [...root.querySelectorAll("img")].flatMap((img) =>
    img.getAttribute("src")
      ? [Number(img.getAttribute("src")!.replace(/\D/g, ""))]
      : [],
  );
const poster = (root: HTMLElement, i: number) =>
  root.querySelector<HTMLImageElement>(`img[src="/p${i}.jpg"]`)!;

describe("posters a step ahead (pf-3x9.146)", () => {
  it("reaches as far as the furthest step, both ways, on every layout", () => {
    for (const slots of [3, 4]) {
      const total = 18;
      const reach = Array.from({ length: total }, (_, slot) => slot).filter(
        (slot) => posterAhead(slot, total, slots),
      );
      // The furthest click (slots - 1) shows slots up to 2 * slots - 2.
      expect(reach).toEqual(
        Array.from({ length: total }, (_, slot) => slot).filter(
          (slot) => slot <= 2 * slots - 2 || slot >= total - (slots - 1),
        ),
      );
      for (let slot = 0; slot < total; slot++)
        if (posterNear(slot, total, slots))
          expect(posterAhead(slot, total, slots)).toBe(true);
    }
  });

  it("waits for the front poster, then fetches the rest of the reach", () => {
    const root = mount();
    expect(fetched(root)).toEqual([0, 1, 2, 3, 4, 10]);

    act(() => {
      complete = true;
      poster(root, 0).dispatchEvent(new Event("load"));
    });
    expect(fetched(root)).toEqual([0, 1, 2, 3, 4, 5, 6, 8, 9, 10]);
    // Outright, so a parked card does not wait to be seen; behind the front.
    expect(poster(root, 5).getAttribute("loading")).toBe("eager");
    expect(poster(root, 5).getAttribute("fetchpriority")).toBe("low");
    expect(poster(root, 0).getAttribute("fetchpriority")).toBeNull();
  });

  it("goes ahead when the front poster fails", () => {
    const root = mount();
    act(() => {
      complete = true;
      poster(root, 0).dispatchEvent(new Event("error"));
    });
    expect(fetched(root)).toContain(6);
  });

  it("fetches nothing ahead on a Save-Data connection", () => {
    saveData = true;
    complete = true;
    const root = mount();
    act(() => void poster(root, 0).dispatchEvent(new Event("load")));
    expect(fetched(root)).toEqual([0, 1, 2, 3, 4, 10]);
  });
});
