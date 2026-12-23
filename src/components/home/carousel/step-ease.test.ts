import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseBezier, STEP_QUICK_BEZIER } from "./carousel-math";
import { DEFAULT_SETTINGS } from "./carousel-settings";

const read = (file: string) =>
  readFileSync(join(process.cwd(), "src", file), "utf8");

describe("--ease-step-quick", () => {
  it("is the same curve in CSS and TS", () => {
    const value = /--ease-step-quick:\s*([^;]+);/.exec(read("app/globals.css"));

    expect(parseBezier(value?.[1] ?? "")).toEqual(STEP_QUICK_BEZIER);
    expect(DEFAULT_SETTINGS.custom).toBe(STEP_QUICK_BEZIER);
  });

  it("is the only spelling of the curve in the entrance stylesheets", () => {
    for (const file of [
      "components/work/entrance.css",
      "components/work/work-list.css",
      "components/about/read-more.css",
    ]) {
      expect(read(file)).not.toMatch(
        /cubic-bezier\(0\.25, 0\.8, 0\.25, 1\)\s*(;|\)|backwards)/,
      );
    }
  });
});
