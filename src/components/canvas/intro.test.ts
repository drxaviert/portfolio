import { describe, expect, it } from "vitest";
import {
  INTRO,
  INTRO_MS,
  introCameraZ,
  introEnded,
  introGapProgress,
  introGray,
  introPlaneOpacity,
  introSegment,
  introVideosReady,
  introZoom,
  power3InOut,
  power3Out,
  power4InOut,
  reducedIntroEnded,
  reducedOpacity,
} from "./intro";

describe("intro eases", () => {
  it("hits both ends and stays inside them", () => {
    for (const ease of [power3Out, power3InOut, power4InOut]) {
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
      expect(ease(-1)).toBe(0);
      expect(ease(2)).toBe(1);
    }
  });

  it("gives the reference's halfway shapes", () => {
    // power3.out is fast first: 1 - .5^3.
    expect(power3Out(0.5)).toBeCloseTo(0.875, 6);
    expect(power3InOut(0.5)).toBeCloseTo(0.5, 6);
    expect(power4InOut(0.5)).toBeCloseTo(0.5, 6);
  });

  it("is monotonic through the segment", () => {
    let previous = -1;
    for (let i = 0; i <= 20; i += 1) {
      const value = introSegment(i * 100, 0, 2000, power3InOut);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });
});

describe("the reference's choreography, on our clock", () => {
  // The reference's own ms, as read from its bundle.
  const REFERENCE = {
    cameraDelayMs: 1300,
    cameraDurationMs: 2000,
    gapDelayMs: 1500,
    gapDurationMs: 2000,
    opacityDelayMinMs: 500,
    opacityDelayMaxMs: 1250,
    opacityDurationMs: 2000,
    grayDurationMs: 900,
    zoomDelayMs: 1250,
    zoomDurationMs: 2250,
    endMs: 3500,
  } as const;

  it("takes 1.9s", () => {
    expect(INTRO.endMs).toBe(INTRO_MS);
    expect(INTRO_MS).toBe(1900);
  });

  it("keeps every beat at its place in the whole, to the ms", () => {
    for (const [name, at] of Object.entries(REFERENCE)) {
      const ours = INTRO[name as keyof typeof REFERENCE];
      expect(
        Math.abs(ours - (at / REFERENCE.endMs) * INTRO_MS),
        name,
      ).toBeLessThanOrEqual(0.5);
    }
  });
});

describe("intro camera", () => {
  it("holds at 700 until its beat, passes 600 halfway, and lands at 500", () => {
    const { cameraDelayMs: from, cameraDurationMs: length } = INTRO;
    expect(introCameraZ(0)).toBe(INTRO.cameraFromZ);
    expect(introCameraZ(from)).toBe(INTRO.cameraFromZ);
    expect(introCameraZ(from + length / 2)).toBeCloseTo(600, 6);
    expect(introCameraZ(from + length)).toBe(INTRO.cameraToZ);
  });
});

describe("intro grid gap", () => {
  it("moves from 8 to the final gap over the back half", () => {
    const { gapDelayMs: from, gapDurationMs: length } = INTRO;
    expect(introGapProgress(0)).toBe(0);
    expect(introGapProgress(from)).toBe(0);
    expect(introGapProgress(from + length / 2)).toBeCloseTo(0.5, 6);
    expect(introGapProgress(from + length)).toBe(1);
  });
});

describe("intro plane values", () => {
  it("staggers opacity by its per-plane delay", () => {
    const { opacityDelayMinMs: from, opacityDurationMs: length } = INTRO;
    expect(introPlaneOpacity(0, from)).toBe(0);
    expect(introPlaneOpacity(from, from)).toBe(0);
    expect(introPlaneOpacity(from + length / 2, from)).toBeCloseTo(0.875, 6);
    expect(introPlaneOpacity(from + length, from)).toBe(1);
  });

  it("takes each tile from grayscale to colour from its own delay", () => {
    const { grayDurationMs: length } = INTRO;
    for (const from of [INTRO.opacityDelayMinMs, INTRO.opacityDelayMaxMs]) {
      expect(introGray(0, from)).toBe(1);
      expect(introGray(from, from)).toBe(1);
      // Halfway through power3.out is 1 - .5^3 = .875 of the way to colour.
      expect(introGray(from + length / 2, from)).toBeCloseTo(0.125, 6);
      expect(introGray(from + length, from)).toBe(0);
    }
  });

  it("ends with the last tween: nothing is cut off, nothing waits", () => {
    expect(INTRO.endMs).toBe(INTRO.zoomDelayMs + INTRO.zoomDurationMs);
    expect(INTRO.endMs).toBeGreaterThanOrEqual(
      INTRO.gapDelayMs + INTRO.gapDurationMs,
    );
    expect(INTRO.endMs).toBeGreaterThanOrEqual(
      INTRO.opacityDelayMaxMs + INTRO.opacityDurationMs,
    );
  });

  it("settles the texture zoom from 1.3 to 1", () => {
    expect(introZoom(0)).toBe(INTRO.zoomFrom);
    expect(introZoom(INTRO.zoomDelayMs)).toBe(INTRO.zoomFrom);
    expect(introZoom(INTRO.zoomDelayMs + INTRO.zoomDurationMs / 2)).toBeCloseTo(
      1.15,
      6,
    );
    expect(introZoom(INTRO.endMs)).toBe(1);
  });

  it("marks the end and the video start at their boundaries", () => {
    expect(introEnded(INTRO.endMs - 1)).toBe(false);
    expect(introEnded(INTRO.endMs)).toBe(true);
    expect(introVideosReady(INTRO.videoStartMs - 1)).toBe(false);
    expect(introVideosReady(INTRO.videoStartMs)).toBe(true);
  });
});

describe("reduced motion", () => {
  it("uses only a 200ms opacity fade", () => {
    expect(reducedOpacity(0)).toBe(0);
    expect(reducedOpacity(100)).toBeCloseTo(0.5, 6);
    expect(reducedOpacity(200)).toBe(1);
    expect(reducedIntroEnded(199)).toBe(false);
    expect(reducedIntroEnded(200)).toBe(true);
  });
});
