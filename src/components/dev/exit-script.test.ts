import { afterEach, describe, expect, it } from "vitest";
import { EXIT_SCRIPT } from "./exit-script";

function load(search: string) {
  document.documentElement.removeAttribute("style");
  window.history.replaceState(null, "", `/work${search}`);
  new Function(EXIT_SCRIPT)();

  return document.documentElement.style.getPropertyValue("--wd-exit-override");
}

describe("?exit=<ms> (dev only)", () => {
  afterEach(() => {
    sessionStorage.clear();
    document.documentElement.removeAttribute("style");
  });

  it("sets the override, keeps it for the tab, and clears on reset", () => {
    expect(load("?exit=1000")).toBe("1000ms");
    expect(load("")).toBe("1000ms");
    expect(load("?exit=reset")).toBe("");
  });

  it("ignores values outside 50 to 5000", () => {
    for (const bad of ["10", "9000", "abc"]) {
      expect(load(`?exit=${bad}`)).toBe("");
    }
  });
});
