import { afterEach, describe, expect, it, vi } from "vitest";
import { capsuleBox } from "./use-morph";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("capsuleBox", () => {
  it("measures the capsule where it sits at home, not in the drawer's row", () => {
    document.body.innerHTML = `
      <div data-nav-slot></div>
      <div data-nav-dock data-nav-state="reader" style="top: 31px">
        <a href="/work" aria-label="Work">Work</a>
      </div>`;
    // The 768-1279 band: the two rows differ in x and size, not only height.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.matches("[data-nav-slot]")) return new DOMRect(0, 920, 0, 0);
        const home = this.closest('[data-nav-state="home"]') !== null;
        if (this.matches("a")) {
          return home
            ? new DOMRect(513, 936, 56, 32)
            : new DOMRect(659, 42, 39, 22);
        }
        return home ? new DOMRect(148, 920, 704, 64) : new DOMRect();
      },
    );

    expect(capsuleBox()).toEqual({
      left: 513,
      top: 936,
      width: 56,
      height: 32,
    });
    // The copy it measured is gone, and the real dock was not touched.
    expect(document.querySelectorAll("[data-nav-state]")).toHaveLength(1);
    expect(
      document.querySelector("[data-nav-dock]")!.getAttribute("data-nav-state"),
    ).toBe("reader");
  });
});
