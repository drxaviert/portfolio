import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  FILTER_TIMING,
  blurOf,
  filterOutEndMs,
  readFilterTiming,
} from "./work-filter";

const read = (path: string) =>
  readFileSync(join(process.cwd(), "src", path), "utf8");
const globals = read("app/globals.css");
const entrance = read("components/work/entrance.css");

/** A token's value in the desktop block or the phone block, aliases followed. */
function token(name: string, block: "desktop" | "phone"): string {
  const phoneAt = entrance.indexOf("--wd-open-duration: ");
  const [first, second] = [entrance.slice(0, phoneAt), entrance.slice(phoneAt)];
  const find = (css: string) =>
    new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1];
  const raw =
    (block === "phone" ? find(second) : undefined) ??
    find(first) ??
    find(globals);
  const alias = /^var\((--[\w-]+)\)$/.exec(raw ?? "")?.[1];

  return alias ? token(alias, block) : (raw ?? "");
}

const ms = (name: string, block: "desktop" | "phone" = "desktop") =>
  parseFloat(token(name, block));

/** The whole of one change, the exit then the arrivals, with a full viewport. */
function total(block: "desktop" | "phone"): number {
  const cap = ms("--wd-index-enter-cap", block);

  return (
    ms("--wd-filter-out-duration", block) +
    cap * ms("--wd-filter-out-step", block) +
    ms("--wd-filter-in-duration", block) +
    cap * ms("--wd-filter-in-step", block)
  );
}

afterEach(() => document.body.replaceChildren());

describe("filter timing", () => {
  it("has the stylesheet as its source; the TS fallback only mirrors it", () => {
    expect(FILTER_TIMING).toEqual({
      outMs: ms("--wd-filter-out-duration"),
      outStepMs: ms("--wd-filter-out-step"),
      inMs: ms("--wd-filter-in-duration"),
      inStepMs: ms("--wd-filter-in-step"),
      cap: ms("--wd-index-enter-cap"),
      glideMs: ms("--wd-filter-glide-duration"),
      reducedMs: ms("--duration-short-3"),
      blurPx: blurOf(token("--wd-defocus-out", "desktop")),
    });
  });

  it.each(["desktop", "phone"] as const)(
    "leaves faster than it arrives, and lands the glide with the arrivals (%s)",
    (block) => {
      const cap = ms("--wd-index-enter-cap", block);
      const last =
        ms("--wd-filter-in-duration", block) +
        cap * ms("--wd-filter-in-step", block);

      expect(ms("--wd-filter-out-duration", block)).toBeLessThan(
        ms("--wd-filter-in-duration", block),
      );
      expect(ms("--wd-filter-glide-duration", block)).toBeLessThanOrEqual(last);
      // A change inside the page is not longer than opening the page.
      expect(total(block)).toBeLessThan(block === "phone" ? 700 : 1000);
      expect(ms("--wd-filter-in-duration", block)).toBeLessThanOrEqual(
        ms("--wd-index-enter-duration", block),
      );
    },
  );

  it("reads what is in force on the list, falling back where a token is unset", () => {
    const list = document.body.appendChild(document.createElement("div"));
    list.style.setProperty("--wd-filter-out-duration", "160ms");
    list.style.setProperty("--wd-index-enter-cap", "4");
    list.style.setProperty("--wd-defocus-out", "none");

    expect(readFilterTiming(list)).toEqual({
      ...FILTER_TIMING,
      outMs: 160,
      cap: 4,
      blurPx: 0,
    });
    expect(readFilterTiming(null)).toBe(FILTER_TIMING);
  });

  it("ends the exit with its last staggered row, the cap included", () => {
    expect(filterOutEndMs(FILTER_TIMING, 1, false)).toBe(240);
    expect(filterOutEndMs(FILTER_TIMING, 4, false)).toBe(288);
    expect(filterOutEndMs(FILTER_TIMING, 19, false)).toBe(336);
    expect(filterOutEndMs(FILTER_TIMING, 19, true)).toBe(150);
  });
});
