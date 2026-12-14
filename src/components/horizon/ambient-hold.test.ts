import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AMBIENT_COVERED_FRAME_MS,
  ambientFrameMs,
  isAmbientHeld,
} from "./ambient-hold";

const root = document.documentElement;

function viewport(narrow: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: narrow,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete root.dataset.overlayOpen;
});

describe("ambient hold (pf-3x9.126)", () => {
  it("holds nothing while no drawer is open", () => {
    viewport(true);
    expect(isAmbientHeld()).toBe(false);
    expect(ambientFrameMs()).toBe(0);
  });

  it("holds frames under a drawer on a narrow viewport", () => {
    viewport(true);
    root.dataset.overlayOpen = "true";
    expect(isAmbientHeld()).toBe(true);
    expect(ambientFrameMs()).toBe(0);
  });

  it("keeps running, throttled, beside a drawer on a wide viewport", () => {
    viewport(false);
    root.dataset.overlayOpen = "true";
    expect(isAmbientHeld()).toBe(false);
    expect(ambientFrameMs()).toBe(AMBIENT_COVERED_FRAME_MS);
  });
});
