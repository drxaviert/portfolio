import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../carousel/carousel-settings";
import { AXIS, maxStep, stepDuration } from "../carousel/carousel-math";
import { announceStep } from "../step-events";
import { FeatureCards, HOLD_MARGIN_MS, holdFor } from "./feature-cards";

// Six empty cards of a four-slot row; `move` re-slots them as a step does.
// Two studies share a title on purpose: cards are told apart by slug.
const ITEMS = Array.from({ length: 6 }, (_, i) => ({
  kind: "work" as const,
  slug: `s${i}`,
  title: i < 2 ? "Same name" : `Study ${i}`,
}));
const covers = Object.fromEntries(
  ITEMS.map(({ slug }) => [
    slug,
    { poster: `/${slug}.jpg`, video: `/${slug}.mp4` },
  ]),
);

vi.mock("../home-layout", () => ({
  HomeLayout: () => (
    <div data-orientation="horizontal">
      {ITEMS.map((item, slot) => (
        <div
          key={item.slug}
          aria-roledescription="slide"
          data-item={item.slug}
          data-slot={slot}
        >
          <div className="car-content" />
        </div>
      ))}
    </div>
  ),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/components/work/warm-reader", () => ({ WarmReader: () => null }));

beforeEach(() => {
  vi.useFakeTimers();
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
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const mount = () =>
  render(<FeatureCards items={ITEMS} covers={covers} playCard={null} />)
    .container;

/** The slugs whose card has a <video> mounted. */
const clips = (root: HTMLElement) =>
  [...root.querySelectorAll("video")].map(
    (v) => v.closest<HTMLElement>("[data-item]")!.dataset.item,
  );

/** What the carousel does as a step of `k` starts: new slots, then the event. */
async function move(root: HTMLElement, offset: number, runMs: number) {
  await act(async () => {
    root.querySelectorAll<HTMLElement>("[data-item]").forEach((el, i) => {
      el.dataset.slot = String((i - offset + ITEMS.length) % ITEMS.length);
    });
    announceStep("start", runMs);
  });
}

const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));

describe("the card that left the front keeps its clip for its run", () => {
  it("outlasts every step the carousel can take, and is 1100ms for one card", () => {
    const base = DEFAULT_SETTINGS.duration;
    expect(holdFor(stepDuration(base, 1))).toBe(1100);
    for (const { slots } of Object.values(AXIS))
      for (let k = 1; k <= maxStep(slots); k++) {
        const run = stepDuration(base, k);
        expect(holdFor(run)).toBe(run + HOLD_MARGIN_MS);
      }
    // A held key's short run, and a move with no run at all.
    expect(holdFor(360)).toBe(1100);
    expect(holdFor(0)).toBe(1100);
  });

  it.each([
    [1, 900, 1100],
    [3, 1170, 1370],
  ])("a step of %i (%ims) lets go at %ims", async (k, run, hold) => {
    const root = mount();
    expect(clips(root)).toEqual(["s0"]);

    await wait(1000);
    await move(root, k, run);
    expect(clips(root)).toEqual(["s0", `s${k}`]);

    await wait(hold - 20);
    expect(clips(root)).toEqual(["s0", `s${k}`]);

    await wait(40);
    expect(clips(root)).toEqual([`s${k}`]);
  });

  it("tells two studies with one title apart", async () => {
    const root = mount();
    // Both are called "Same name": only the front one may play.
    expect(clips(root)).toEqual(["s0"]);
    await wait(1000);
    await move(root, 1, 900);
    await wait(1200);
    expect(clips(root)).toEqual(["s1"]);
    expect(
      [...root.querySelectorAll(".fc-title")]
        .slice(0, 3)
        .map((t) => t.textContent),
    ).toEqual(["Same name", "Same name", "Study 2"]);
  });
});
