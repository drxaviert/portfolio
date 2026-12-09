import { describe, expect, it } from "vitest";
import { planClose, closeCapMs, closeSeconds } from "./close-choreography";
import {
  SLIDE_MS,
  catchTime,
  drawerTop,
  navBox,
  sampleTimes,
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
    expect(drawerTop(g, SLIDE_MS)).toBe(16);
  });

  it("holds the nav home until the edge is the settled gap above it", () => {
    const caught = catchTime(g)!;

    expect(drawerTop(g, caught)).toBeCloseTo(home.top - gap, 0);
    expect(navBox(g, caught * 0.5)!.top).toBe(home.top);
    expect(navBox(g, caught - 1)!.top).toBe(home.top);
  });

  it("then keeps exactly that gap to the landing", () => {
    for (let t = catchTime(g)! + 1; t <= SLIDE_MS; t += 25) {
      expect(navBox(g, t)!.top - drawerTop(g, t)).toBeCloseTo(gap, 6);
    }
    expect(navBox(g, SLIDE_MS)).toEqual(reader);
  });

  it("crosses a different x and width on the carried distance only", () => {
    const tablet = slideGeometry({
      restTop: 16,
      viewportHeight: 900,
      nav: { home: { ...home, left: 32, width: 704 }, reader },
    });

    expect(navBox(tablet, 0)!.width).toBe(704);
    expect(navBox(tablet, catchTime(tablet)!)!.width).toBeCloseTo(704, 0);
    expect(navBox(tablet, SLIDE_MS)!.width).toBe(reader.width);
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
    expect(navBox(above, SLIDE_MS)!.top).toBe(reader.top);
  });
});

describe("sampleTimes", () => {
  it("plays a close as the open's instants in reverse", () => {
    const open = sampleTimes(g, 0, SLIDE_MS).map((s) => s.t);
    const close = sampleTimes(g, SLIDE_MS, 0).map((s) => s.t);

    expect(close).toEqual([...open].reverse());
  });

  it("runs offsets from 0 to 1 from a mid-flight start", () => {
    const samples = sampleTimes(g, 200, 0);

    expect(samples[0]).toEqual({ t: 200, offset: 0 });
    expect(samples.at(-1)).toEqual({ t: 0, offset: 1 });
    samples.reduce((last, s) => {
      expect(s.offset).toBeGreaterThanOrEqual(last);
      return s.offset;
    }, 0);
  });
});

describe("planClose, slide variant", () => {
  it("takes as long as the drawer has travelled, with no lead or dissolve", () => {
    const plan = planClose({
      reduce: false,
      hasLayer: true,
      opening: true,
      slideFrom: 240,
    });

    expect(plan).toMatchObject({ leadMs: 0, dissolveMs: 0, slideFrom: 240 });
    expect(closeSeconds(plan)).toBe(0.24);
  });

  it("caps a Back copy past the whole slide", () => {
    const plan = planClose({
      reduce: false,
      hasLayer: true,
      opening: false,
      slideFrom: SLIDE_MS,
    });

    expect(closeCapMs(plan)).toBeGreaterThan(SLIDE_MS);
  });

  it("reduced motion ignores the variant", () => {
    const plan = planClose({
      reduce: true,
      hasLayer: true,
      opening: false,
      slideFrom: SLIDE_MS,
    });

    expect(plan.slideFrom).toBeNull();
  });
});
