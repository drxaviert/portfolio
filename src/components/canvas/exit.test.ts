import { describe, expect, it } from "vitest";
import {
  EXIT,
  escapeDecision,
  exitEnded,
  exitGray,
  exitOpacity,
  exitPose,
} from "./exit";
import { INTRO } from "./intro";

const REST = { cameraZ: INTRO.cameraToZ, gap: 1 };

describe("exit timeline", () => {
  it("is quicker than the intro and lands in the 600-700ms window", () => {
    expect(EXIT.endMs).toBeGreaterThanOrEqual(600);
    expect(EXIT.endMs).toBeLessThanOrEqual(700);
    expect(EXIT.endMs).toBeLessThan(INTRO.endMs);
    expect(EXIT.cameraDelayMs + EXIT.cameraDurationMs).toBe(EXIT.endMs);
    expect(EXIT.opacityDelayMs + EXIT.opacityDurationMs).toBe(EXIT.endMs);
    expect(EXIT.gapDelayMs + EXIT.gapDurationMs).toBeLessThanOrEqual(
      EXIT.endMs,
    );
  });

  it("lets the chrome lead: it starts before the grid moves and ends first", () => {
    expect(EXIT.gapDelayMs).toBeGreaterThan(0);
    expect(EXIT.chromeDurationMs).toBeLessThan(EXIT.opacityDelayMs);
  });

  it("starts exactly at the resting pose and ends at the intro's start", () => {
    expect(exitPose(0, REST, false)).toEqual(REST);
    expect(exitPose(EXIT.endMs, REST, false)).toEqual({
      cameraZ: INTRO.cameraFromZ,
      gap: 0,
    });
    expect(exitGray(0, 0, false)).toBe(0);
    expect(exitGray(EXIT.endMs, 0, false)).toBe(1);
    expect(exitOpacity(0, 1, false)).toBe(1);
    expect(exitOpacity(EXIT.endMs, 1, false)).toBe(0);
  });

  it("moves monotonically, camera back and tiles out", () => {
    let z: number = REST.cameraZ;
    let opacity = 1;

    for (let t = 0; t <= EXIT.endMs; t += 10) {
      const pose = exitPose(t, REST, false);
      const alpha = exitOpacity(t, 1, false);

      expect(pose.cameraZ).toBeGreaterThanOrEqual(z);
      expect(alpha).toBeLessThanOrEqual(opacity);
      z = pose.cameraZ;
      opacity = alpha;
    }
  });

  it("retargets from a mid-intro pose without a jump", () => {
    const midIntro = { cameraZ: 640, gap: 0.2 };

    expect(exitPose(0, midIntro, false)).toEqual(midIntro);
    expect(exitPose(1, midIntro, false).cameraZ).toBeCloseTo(640, 3);
    expect(exitGray(0, 0.7, false)).toBe(0.7);
    expect(exitOpacity(0, 0.35, false)).toBe(0.35);
    expect(exitOpacity(EXIT.endMs, 0.35, false)).toBe(0);
  });

  it("holds the pose under reduced motion and only fades, in 160-200ms", () => {
    expect(EXIT.reducedFadeMs).toBeGreaterThanOrEqual(160);
    expect(EXIT.reducedFadeMs).toBeLessThanOrEqual(200);
    expect(exitPose(90, REST, true)).toEqual(REST);
    expect(exitGray(90, 0, true)).toBe(0);
    expect(exitOpacity(90, 1, true)).toBeCloseTo(0.5, 5);
    expect(exitEnded(EXIT.reducedFadeMs, true)).toBe(true);
    expect(exitEnded(EXIT.reducedFadeMs, false)).toBe(false);
    expect(exitEnded(EXIT.endMs, false)).toBe(true);
  });
});

describe("Esc on the canvas", () => {
  const idle = { viewerOpen: false, tileSelected: false, leaving: false };

  it("exits from the idle grid", () => {
    expect(escapeDecision(idle)).toBe("exit");
  });

  it("only clears a selected tile", () => {
    expect(escapeDecision({ ...idle, tileSelected: true })).toBe("pass");
  });

  it("leaves Esc to an open viewer", () => {
    expect(escapeDecision({ ...idle, viewerOpen: true })).toBe("pass");
    expect(
      escapeDecision({ ...idle, viewerOpen: true, tileSelected: true }),
    ).toBe("pass");
  });

  it("swallows repeat presses while the exit plays", () => {
    expect(escapeDecision({ ...idle, leaving: true })).toBe("swallow");
  });
});
