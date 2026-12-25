import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyParallax,
  PARALLAX_KEY,
  PARALLAX_SCRIPT,
  PARALLAX_STRENGTHS,
} from "./parallax-script";

const travel = () =>
  document.documentElement.style.getPropertyValue("--parallax-travel");

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  document.documentElement.removeAttribute("style");
  history.replaceState(null, "", "/");
});

describe("the dev parallax strength", () => {
  it.each([
    ["off", "0"],
    ["strong", String(PARALLAX_STRENGTHS.strong)],
    ["0.14", "0.14"],
    ["subtle", ""],
    ["9", ""],
    ["nonsense", ""],
    [null, ""],
  ])(
    "reads %s as %j, where nothing means the shipped token",
    (choice, want) => {
      applyParallax("off", PARALLAX_STRENGTHS);
      applyParallax(choice, PARALLAX_STRENGTHS);
      expect(travel()).toBe(want);
    },
  );

  it("keeps a choice from the URL for the tab, until reset", () => {
    const boot = (search: string) => {
      history.replaceState(null, "", `/about${search}`);
      new Function(PARALLAX_SCRIPT)();
    };

    boot("?parallax=strong");
    boot("");
    expect(travel()).toBe("0.18");
    boot("?parallax");
    expect(sessionStorage.getItem(PARALLAX_KEY)).toBe("subtle");
    expect(travel()).toBe("");
    boot("?parallax=reset");
    expect(sessionStorage.getItem(PARALLAX_KEY)).toBeNull();
  });
});

describe("the root layout", () => {
  it("loads it in development only", () => {
    const layout = readFileSync(
      join(process.cwd(), "src", "app", "layout.tsx"),
      "utf8",
    ).replace(/\s+/g, " ");

    expect(layout).toContain(
      'const DEV = process.env.NODE_ENV === "development";',
    );
    for (const name of ["parallax-script", "parallax-switch"]) {
      expect(layout.split(`dev/${name}`)).toHaveLength(2);
      expect(layout).toContain(`= DEV ? require("@/components/dev/${name}")`);
    }
  });
});
