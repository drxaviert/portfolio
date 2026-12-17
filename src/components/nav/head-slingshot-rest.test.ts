import { describe, expect, it } from "vitest";
import {
  SLING_DEFAULTS,
  newBody,
  shapeMatrix,
  shapeSettled,
  snapShape,
  stepFlight,
  stepShape,
} from "./head-slingshot";

const BOUNDS = { width: 800, height: 500 };
const DT = 1 / 60;

function rollToRest(strength: number) {
  const cfg = { ...SLING_DEFAULTS, deformStrength: strength };
  const body = newBody();

  body.x = 400;
  body.y = 100;
  body.vx = 900;
  body.vy = -300;

  let frames = 0;
  let asleep = false;

  while (!asleep && frames < 6000) {
    asleep = stepFlight(body, BOUNDS, DT, cfg);
    frames++;
  }

  return { body, cfg, asleep };
}

describe("shape at rest", () => {
  for (const strength of [0.4, 2.5]) {
    it(`returns to the identity after rolling to a stop (strength ${strength})`, () => {
      const { body, cfg, asleep } = rollToRest(strength);

      expect(asleep).toBe(true);
      // Grounded and stopped: nothing may ask for a flattened shape.
      expect(body.grounded).toBe(true);

      let frames = 0;

      // The host keeps stepping the shape until it settles, then sleeps.
      while (!shapeSettled(body) && frames < 900) {
        stepShape(body, DT, cfg);
        frames++;
      }

      expect(shapeSettled(body)).toBe(true);
      expect(frames).toBeLessThan(900);
      snapShape(body);

      const [a, b, c, d] = shapeMatrix(body, cfg);

      expect(a).toBeCloseTo(1, 12);
      expect(d).toBeCloseTo(1, 12);
      expect(Math.abs(b)).toBe(0);
      expect(Math.abs(c)).toBe(0);
    });
  }

  it("roll flatten eases to 0 as the head slows", () => {
    const cfg = { ...SLING_DEFAULTS, deformStrength: 2.5 };
    const fast = newBody();
    const slow = newBody();

    fast.grounded = slow.grounded = true;
    fast.vx = 400;
    slow.vx = 0;

    for (let i = 0; i < 600; i++) {
      stepShape(fast, DT, cfg);
      stepShape(slow, DT, cfg);
    }

    expect(fast.p).toBeGreaterThan(0.05);
    expect(Math.abs(slow.p)).toBeLessThan(1e-9);
  });
});
