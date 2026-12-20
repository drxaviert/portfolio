import { afterEach, describe, expect, it, vi } from "vitest";
import { HOVER_QUERY, canHover, isHoverPointer } from "./hover-capable";

describe("hover capability", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks the media query for a precise, hovering primary input", () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    vi.stubGlobal("matchMedia", matchMedia);
    expect(canHover()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith(HOVER_QUERY);
    expect(HOVER_QUERY).toBe("(hover: hover) and (pointer: fine)");
  });

  it("is false on a touch-only device and when matchMedia is missing", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(canHover()).toBe(false);
    vi.stubGlobal("matchMedia", undefined);
    expect(canHover()).toBe(false);
  });

  it("never counts a finger as a hovering pointer", () => {
    expect(isHoverPointer({ pointerType: "touch" })).toBe(false);
    expect(isHoverPointer({ pointerType: "mouse" })).toBe(true);
    expect(isHoverPointer({ pointerType: "pen" })).toBe(true);
  });
});
