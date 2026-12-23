import { afterEach, describe, expect, it } from "vitest";
import { RETURN_SCRIPT } from "./return-script";

function load(search: string) {
  document.documentElement.removeAttribute("style");
  window.history.replaceState(null, "", `/work${search}`);
  new Function(RETURN_SCRIPT)();

  return document.documentElement.style.getPropertyValue(
    "--wd-return-override",
  );
}

describe("?return=<ms> (dev only)", () => {
  afterEach(() => {
    sessionStorage.clear();
    document.documentElement.removeAttribute("style");
  });

  it("sets the override, keeps it for the tab, and clears on reset", () => {
    expect(load("?return=1400")).toBe("1400ms");
    expect(load("")).toBe("1400ms");
    expect(load("?return=reset")).toBe("");
  });

  it("ignores values outside 200 to 3000", () => {
    for (const bad of ["50", "9000", "abc"]) {
      expect(load(`?return=${bad}`)).toBe("");
    }
  });
});
