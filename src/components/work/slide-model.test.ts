import { describe, expect, it } from "vitest";
import {
  CLOSE,
  closeCapMs,
  closeSeconds,
  planClose,
} from "./close-choreography";
import { CAROUSEL_OPEN_S, DRAWER_CLOSE_S } from "./carousel-step";
import {
  catchPoint,
  closeRun,
  drawerTop,
  navBox,
  openRun,
  sampleRun,
  slideGeometry,
} from "./slide-model";

const home = { left: 60, top: 780, width: 1136, height: 64 };
const reader = { left: 60, top: 44, width: 1136, height: 64 };
const g = slideGeometry({
  restTop: 16,
  viewportHeight: 900,
  nav: { home, reader },
});
const gap = reader.top - g.restTop;

describe("slide geometry", () => {
  it("starts fully below the viewport and ends at rest", () => {
    expect(drawerTop(g, 0)).toBe(900);
    expect(drawerTop(g, 1)).toBe(16);
  });

  it("holds the nav home until the edge is the settled gap above it", () => {
    const caught = catchPoint(g)!;

    expect(drawerTop(g, caught)).toBeCloseTo(home.top - gap, 6);
    expect(navBox(g, caught * 0.5)!.top).toBe(home.top);
    expect(navBox(g, caught)!.top).toBeCloseTo(home.top, 6);
  });

  it("then keeps exactly that gap to the landing", () => {
    for (let p = catchPoint(g)! + 0.001; p <= 1; p += 0.03) {
      expect(navBox(g, p)!.top - drawerTop(g, p)).toBeCloseTo(gap, 6);
    }
    expect(navBox(g, 1)).toEqual(reader);
  });

  it("crosses a different x and width on the carried distance only", () => {
    const tablet = slideGeometry({
      restTop: 16,
      viewportHeight: 900,
      nav: { home: { ...home, left: 32, width: 704 }, reader },
    });

    expect(navBox(tablet, 0)!.width).toBe(704);
    expect(navBox(tablet, catchPoint(tablet)!)!.width).toBeCloseTo(704, 6);
    expect(navBox(tablet, 1)!.width).toBe(reader.width);
  });

  it("starts lower when the nav sits below the fold, so it never jumps", () => {
    const low = slideGeometry({
      restTop: 16,
      viewportHeight: 600,
      nav: { home, reader },
    });

    expect(low.offTop).toBe(home.top - gap);
    expect(navBox(low, 0)!.top).toBe(home.top);
  });

  it("still lands a nav whose home is above the drawer's row", () => {
    const above = slideGeometry({
      restTop: 16,
      viewportHeight: 900,
      nav: { home: { ...home, top: -200 }, reader },
    });

    expect(navBox(above, 0)!.top).toBe(-200);
    expect(navBox(above, 1)!.top).toBe(reader.top);
  });
});

describe("runs", () => {
  it("opens on the shipped open's duration", () => {
    const run = openRun(0);

    expect(run.durationMs).toBe(CAROUSEL_OPEN_S * 1000);
    expect(run.at(0)).toBe(0);
    expect(run.at(run.durationMs)).toBe(1);
  });

  it("reopens from where the drawer is, for the time that is left", () => {
    const run = openRun(0.6);

    expect(run.at(0)).toBeCloseTo(0.6, 4);
    expect(run.durationMs).toBeLessThan(CAROUSEL_OPEN_S * 1000);
  });

  it("closes on the shipped close's duration from any position", () => {
    for (const from of [1, 0.4]) {
      const run = closeRun(from);

      expect(run.durationMs).toBe(DRAWER_CLOSE_S * 1000);
      expect(run.at(0)).toBe(from);
      expect(run.at(run.durationMs)).toBe(0);
    }
  });

  it("puts a keyframe on the catch, going up and coming down", () => {
    for (const run of [openRun(0), closeRun(1)]) {
      const samples = sampleRun(g, run);

      expect(
        Math.min(...samples.map((s) => Math.abs(s.p - catchPoint(g)!))),
      ).toBeLessThan(1e-4);
      expect(samples[0].offset).toBe(0);
      expect(samples.at(-1)!.offset).toBe(1);
    }
  });
});

describe("planClose, slide variant", () => {
  const scale = planClose({ reduce: false, hasLayer: true, opening: false });

  it("keeps the shipped close's timing, without the landing dissolve", () => {
    const plan = planClose({
      reduce: false,
      hasLayer: true,
      opening: false,
      slideFrom: 1,
    });

    expect(plan).toMatchObject({ leadMs: CLOSE.leadMs, dissolveMs: 0 });
    expect(closeSeconds(plan)).toBe(closeSeconds(scale));
    expect(closeCapMs(plan)).toBe(closeCapMs(scale));
  });

  it("skips the content stage when it interrupts the open", () => {
    const plan = planClose({
      reduce: false,
      hasLayer: true,
      opening: true,
      slideFrom: 0.5,
    });

    expect(plan).toMatchObject({ leadMs: 0, slideFrom: 0.5 });
  });

  it("reduced motion ignores the variant", () => {
    const plan = planClose({
      reduce: true,
      hasLayer: true,
      opening: false,
      slideFrom: 1,
    });

    expect(plan.slideFrom).toBeNull();
  });
});
