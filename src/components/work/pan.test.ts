import { beforeEach, describe, expect, it } from "vitest";
import { panActive, readPanVariant } from "./pan";

describe("pan variant", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("defaults to the capsule flight", () => {
    expect(readPanVariant()).toBe("capsule");
  });

  it("reads ?pan= and remembers it", () => {
    window.history.replaceState(null, "", "/?pan=grow");
    expect(readPanVariant()).toBe("grow");
    window.history.replaceState(null, "", "/");
    expect(readPanVariant()).toBe("grow");
  });

  it("ignores an unknown value", () => {
    window.history.replaceState(null, "", "/?pan=sideways");
    expect(readPanVariant()).toBe("capsule");
  });

  it("is off under reduced motion", () => {
    window.history.replaceState(null, "", "/?pan=below");
    expect(panActive(true)).toBeNull();
  });
});

describe("grow reads the motion tokens", () => {
  it("parses a time token and an easing token", async () => {
    const { parseEase, parseTime, panTiming } = await import("./pan");
    expect(parseTime("700ms")).toBeCloseTo(0.7);
    expect(parseTime(".4s")).toBeCloseTo(0.4);
    expect(parseEase("cubic-bezier(.23, 1, .32, 1)")).toEqual([
      0.23, 1, 0.32, 1,
    ]);
    expect(parseEase("ease")).toEqual([0.25, 0.1, 0.25, 1]);

    document.documentElement.style.setProperty("--duration-long-3", "500ms");
    expect(panTiming("grow", "open").duration).toBeCloseTo(0.5);
    document.documentElement.style.removeProperty("--duration-long-3");
  });
});

describe("grow open options", () => {
  it("defaults to C and reads ?growt=", async () => {
    const { readGrowOption, GROW_OPEN_TOKENS } = await import("./pan");
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
    expect(readGrowOption()).toBe("C");
    window.history.replaceState(null, "", "/?growt=b");
    expect(readGrowOption()).toBe("B");
    expect(GROW_OPEN_TOKENS.B.duration).toBe("--duration-long-4");
  });
});

describe("grow start scale", () => {
  it("defaults to 0.85, reads ?gscale= and ignores other values", async () => {
    const { readGrowScale } = await import("./pan");
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
    expect(readGrowScale()).toBe(0.85);
    window.history.replaceState(null, "", "/?gscale=0.8");
    expect(readGrowScale()).toBe(0.8);
    window.history.replaceState(null, "", "/?gscale=0.5");
    expect(readGrowScale()).toBe(0.8);
  });
});
