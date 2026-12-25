import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyParallax,
  PARALLAX_KEY,
  PARALLAX_SCRIPT,
  PARALLAX_OPTIONS,
} from "./parallax-script";

const travel = () =>
  document.documentElement.style.getPropertyValue("--parallax-travel");

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  document.documentElement.removeAttribute("style");
  history.replaceState(null, "", "/");
});

describe("the dev parallax option", () => {
  it.each([
    ["off", "0"],
    ["a", String(PARALLAX_OPTIONS.a.travel)],
    ["b", "0"],
    ["0.14", "0.14"],
    ["current", ""],
    ["9", ""],
    ["nonsense", ""],
    [null, ""],
  ])(
    "reads %s as %j, where nothing means the shipped token",
    (choice, want) => {
      applyParallax("off", PARALLAX_OPTIONS);
      applyParallax(choice, PARALLAX_OPTIONS);
      expect(travel()).toBe(want);
    },
  );

  it("keeps a choice from the URL for the tab, until reset", () => {
    const boot = (search: string) => {
      history.replaceState(null, "", `/about${search}`);
      new Function(PARALLAX_SCRIPT)();
    };

    boot("?parallax=a");
    boot("");
    expect(travel()).toBe("0.35");
    boot("?parallax");
    expect(sessionStorage.getItem(PARALLAX_KEY)).toBe("current");
    expect(travel()).toBe("");
    boot("?parallax=reset");
    expect(sessionStorage.getItem(PARALLAX_KEY)).toBeNull();
  });

  it("keeps the candidates' own code out of the site", () => {
    const users = ["app/layout.tsx", "components/work/media-parts.tsx"].map(
      (file) => readFileSync(join(process.cwd(), "src", file), "utf8"),
    );

    for (const source of users) expect(source).not.toMatch(/media\/drift/);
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
