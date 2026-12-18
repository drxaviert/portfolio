import { describe, expect, it } from "vitest";
import {
  SLING_DEFAULTS,
  newBody,
  shapeFloorOffset,
  shapeMatrix,
  stepFlight,
} from "./head-slingshot";

/** Worst (lowest visual point - floor edge) over a flight, in px. >0 is sinking. */
function sweep(
  vx: number,
  vy: number,
  width: number,
  dt: number,
  grab: number,
) {
  const cfg = SLING_DEFAULTS;
  const bounds = { width, height: 500 };
  const body = newBody();
  let worst = -Infinity;

  body.x = width / 2;
  body.y = 100;
  body.vx = vx;
  body.vy = vy;

  for (let i = 0; i < 1200; i++) {
    const asleep = stepFlight(body, bounds, dt, cfg);
    const [, b, , d] = shapeMatrix(body, cfg);
    const low =
      body.y +
      cfg.radius * grab * Math.hypot(b, d) +
      shapeFloorOffset(body, bounds, cfg, grab);

    worst = Math.max(worst, low - bounds.height);
    if (asleep && i > 600) break;
  }

  return worst;
}

describe("floor contact", () => {
  it("the drawn ball never sinks below the floor", () => {
    const out: number[] = [];

    for (const vx of [-1500, -900, -300, 0, 300, 900, 1500])
      for (const vy of [-600, 0, 800, 1600])
        for (const w of [360, 800, 1600])
          for (const dt of [1 / 240, 1 / 60, 1 / 30])
            for (const grab of [1, 1.05, 1.1])
              out.push(sweep(vx, vy, w, dt, grab));

    expect(Math.max(...out)).toBeLessThanOrEqual(0.5);
  });
});
