import { afterEach, describe, expect, it } from "vitest";
import { parseEase, parseMs, readMs, readToken } from "./motion-tokens";

afterEach(() => document.documentElement.removeAttribute("style"));

describe("parseMs", () => {
  it("reads both CSS time units, zero included", () => {
    expect(parseMs("300ms")).toBe(300);
    expect(parseMs(" 0.3s ")).toBe(300);
    expect(parseMs("0ms")).toBe(0);
  });

  it("is null for anything that is not one time", () => {
    for (const raw of ["", "300", "var(--x)", "300ms, 200ms", "ease"]) {
      expect(parseMs(raw), raw).toBeNull();
    }
  });
});

describe("parseEase", () => {
  it("reads keywords and cubic-bezier alike", () => {
    // A computed `transition-timing-function: ease` stays the keyword.
    expect(parseEase("ease")).toEqual([0.25, 0.1, 0.25, 1]);
    expect(parseEase("cubic-bezier(0.55, 0, 0.1, 1)")).toEqual([
      0.55, 0, 0.1, 1,
    ]);
  });

  it("is null for a curve it cannot name", () => {
    for (const raw of ["", "steps(1)", "cubic-bezier(1, 2)", "toString"]) {
      expect(parseEase(raw), raw).toBeNull();
    }
  });
});

describe("readToken", () => {
  it("reads the root by default, and is empty or null when unset", () => {
    document.documentElement.style.setProperty("--t", "160ms");
    expect(readToken("--t")).toBe("160ms");
    expect(readMs("--t")).toBe(160);
    expect(readToken("--missing")).toBe("");
    expect(readMs("--missing")).toBeNull();
  });
});
