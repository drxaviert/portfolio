import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * pf-3x9.115.10: the scroll lock reads the scrollbar gutter from one cached
 * measurement kept by a ResizeObserver on <html>, not from a layout read taken
 * inside the open commit.
 */
describe("page scrollbar gutter", () => {
  let fire: () => void;
  let clientWidth: number;

  beforeEach(() => {
    vi.resetModules();
    clientWidth = 1425;
    vi.stubGlobal("innerWidth", 1440);
    vi.spyOn(document.documentElement, "clientWidth", "get").mockImplementation(
      () => clientWidth,
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          fire = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    Object.defineProperty(window, "ResizeObserver", {
      configurable: true,
      value: globalThis.ResizeObserver,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("measures directly until the observer has reported", async () => {
    const { pageScrollbarGutter } = await import("./page-scrollbar-gutter");
    expect(pageScrollbarGutter()).toBe(15);
  });

  it("serves the observed value without reading layout again", async () => {
    const { pageScrollbarGutter } = await import("./page-scrollbar-gutter");
    fire();
    const read = vi.spyOn(document.documentElement, "clientWidth", "get");
    read.mockClear();
    clientWidth = 1440; // would read 0 if asked now
    expect(pageScrollbarGutter()).toBe(15);
    expect(read).not.toHaveBeenCalled();
  });

  it("follows the page gaining and losing its scrollbar", async () => {
    const { pageScrollbarGutter } = await import("./page-scrollbar-gutter");
    clientWidth = 1440;
    fire();
    expect(pageScrollbarGutter()).toBe(0);
    clientWidth = 1425;
    fire();
    expect(pageScrollbarGutter()).toBe(15);
  });

  it("leaves the value alone while a lock holds the page", async () => {
    const { pageScrollbarGutter, holdPageScrollbarGutter } =
      await import("./page-scrollbar-gutter");
    fire();
    holdPageScrollbarGutter(true);
    clientWidth = 1440; // overflow hidden: the scrollbar is gone
    fire();
    expect(pageScrollbarGutter()).toBe(15);
    holdPageScrollbarGutter(false);
    fire();
    expect(pageScrollbarGutter()).toBe(0);
  });
});
