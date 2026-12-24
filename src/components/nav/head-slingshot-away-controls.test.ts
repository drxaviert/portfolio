import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  join(process.cwd(), "src", "components", "nav", "head-slingshot.css"),
  "utf8",
);

/** Every rule whose selector targets data-head-away. */
function awayRules() {
  return [
    ...css.matchAll(/([^{}]*data-head-away="true"[^{}]*)\{([^}]*)\}/g),
  ].map((m) => ({ selector: m[1].trim(), body: m[2] }));
}

const HIDES =
  /opacity\s*:\s*0|pointer-events\s*:\s*none|visibility|display\s*:\s*none/;

describe("music control is independent of the away state (pf-5lp.55)", () => {
  it("never hides or disables the whole orb shell, which holds the satellite", () => {
    for (const { selector, body } of awayRules()) {
      if (/\.orb-shell\s*$/.test(selector)) expect(body).not.toMatch(HIDES);
    }
  });

  it("clears only the head link while away", () => {
    const rule = awayRules().find(
      (r) =>
        /\.orb-shell\s*>\s*\.nav-logo\s*$/.test(r.selector) &&
        /opacity\s*:\s*0/.test(r.body),
    );
    expect(rule).toBeDefined();
  });

  it("no away rule targets the satellite", () => {
    for (const { selector, body } of awayRules()) {
      if (selector.includes("orb-satellite")) expect(body).not.toMatch(HIDES);
    }
  });
});
