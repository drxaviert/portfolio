import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BEAT_MS, TOTAL_BEATS } from "@/components/home/home-entrance";
import {
  ENTRANCE_BEAT_SCRIPT,
  ENTRANCE_BEATS,
  ENTRANCE_KEY,
  ENTRANCE_QUIET_ID,
  ENTRANCE_SHIPPED_BEAT,
} from "./entrance-beat-script";
import { EntranceCompare } from "./entrance-compare";

const root = document.documentElement;
const beat = () => root.style.getPropertyValue("--entrance-beat");

const quiet = () => document.querySelectorAll(`#${ENTRANCE_QUIET_ID}`);

/** A page load: the head script on a fresh document. */
function load(address: string) {
  window.history.replaceState(null, "", address);
  quiet().forEach((style) => style.remove());
  root.style.removeProperty("--entrance-beat");
  window.eval(ENTRANCE_BEAT_SCRIPT);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  Object.defineProperty(document, "getAnimations", {
    configurable: true,
    value: () => [],
  });
  root.dataset.entrancePlayed = "true";
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "getAnimations");
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
  root.removeAttribute("style");
  quiet().forEach((style) => style.remove());
  delete root.dataset.entrancePlayed;
  delete root.dataset.entranceStart;
});

describe("the entrance speed switch (dev only, pf-5lp.66)", () => {
  it("offers 2420, 1980, 1650 and 1320ms, and starts on the shipped one", () => {
    expect(ENTRANCE_SHIPPED_BEAT).toBe(BEAT_MS);
    expect(ENTRANCE_BEATS).toContain(BEAT_MS);
    expect(ENTRANCE_BEATS.map((ms) => ms * TOTAL_BEATS)).toEqual([
      2420, 1980, 1650, 1320,
    ]);
  });

  it("does nothing without ?entrance", () => {
    load("/");
    expect(beat()).toBe("");
    const { container } = render(<EntranceCompare />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets the one beat before paint, and keeps the choice over a reload", () => {
    load("/?entrance");
    expect(beat()).toBe("150ms");
    load("/?entrance=220");
    expect(beat()).toBe("220ms");
    load("/?entrance");
    expect(beat()).toBe("220ms");
    load("/");
    expect(beat()).toBe("220ms");
    load("/?entrance=off");
    expect(beat()).toBe("");
    expect(window.localStorage.getItem(ENTRANCE_KEY)).toBeNull();
  });

  it("ignores a speed it does not know", () => {
    load("/?entrance=7");
    expect(beat()).toBe("150ms");
  });

  it("replays at the picked speed: keys 1 to 4, the buttons, and R", async () => {
    load("/?entrance");
    render(<EntranceCompare />);

    fireEvent.keyDown(window, { key: "4" });
    expect(beat()).toBe("120ms");
    expect(root.dataset.entrancePlayed).toBeUndefined();
    expect(root.dataset.entranceStart).toBeDefined();
    expect(window.localStorage.getItem(ENTRANCE_KEY)).toBe("120");

    // The gate runs on the live beat only in development; here it is the shipped one.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TOTAL_BEATS * BEAT_MS);
    });
    expect(root.dataset.entrancePlayed).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: /^150ms beat/ }));
    expect(beat()).toBe("150ms");
    expect(root.dataset.entrancePlayed).toBeUndefined();
    fireEvent.keyDown(window, { key: "r" });
    expect(beat()).toBe("150ms");
  });

  it("leaves nothing behind when it is turned off", () => {
    load("/?entrance=120");
    expect(quiet()).toHaveLength(1);
    const { container } = render(<EntranceCompare />);
    expect(window.location.search).toBe("?entrance");
    fireEvent.click(screen.getByRole("button", { name: /off/ }));
    expect(container).toBeEmptyDOMElement();
    expect(quiet()).toHaveLength(0);
    expect(beat()).toBe("");
    expect(window.location.search).toBe("");
    expect(window.localStorage.getItem(ENTRANCE_KEY)).toBeNull();
  });

  it("is only ever reached through a NODE_ENV test", () => {
    const read = (file: string) =>
      readFileSync(join(process.cwd(), "src", file), "utf8");
    expect(read("components/home/home-entrance.tsx")).toMatch(
      /process\.env\.NODE_ENV === "development"\s*\? dynamic\(\s*\(\) =>\s*import\("@\/components\/dev\/entrance-compare"\)/,
    );
    expect(read("app/layout.tsx")).toMatch(
      /ENTRANCE_BEAT_SCRIPT: string = DEV\s*\? require\(/,
    );
  });
});
