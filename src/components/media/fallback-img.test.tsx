import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FallbackImg } from "./fallback-img";

/** jsdom never loads: say what the browser would about the image. */
function imageState(complete: boolean, naturalWidth: number) {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(
    complete,
  );
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(
    naturalWidth,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const img = (root: HTMLElement) => root.querySelector("img")!;

describe("FallbackImg", () => {
  it("marks a failed load, and clears it for a new src", () => {
    imageState(false, 0);
    const view = render(<FallbackImg src="/a.jpg" alt="" />);
    expect(img(view.container)).not.toHaveAttribute("data-failed");

    fireEvent.error(img(view.container));
    expect(img(view.container)).toHaveAttribute("data-failed");

    view.rerender(<FallbackImg src="/b.jpg" alt="" />);
    expect(img(view.container)).not.toHaveAttribute("data-failed");
  });

  it("clears the mark when the image loads after all", () => {
    imageState(false, 0);
    const view = render(<FallbackImg src="/a.jpg" alt="" />);
    fireEvent.error(img(view.container));
    fireEvent.load(img(view.container));

    expect(img(view.container)).not.toHaveAttribute("data-failed");
  });

  it("catches a failure that happened before hydration", () => {
    imageState(true, 0);
    const view = render(<FallbackImg src="/a.jpg" alt="" />);

    expect(img(view.container)).toHaveAttribute("data-failed");
  });

  it("leaves an image with no src yet alone", () => {
    imageState(true, 0);
    const view = render(<FallbackImg alt="" />);

    expect(img(view.container)).not.toHaveAttribute("data-failed");
  });

  it("paints the case studies' tile and hides the broken image", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/media/media-tile.css"),
      "utf8",
    );

    expect(css).toMatch(
      /:has\(> img\[data-failed\]\) \{\s*background: var\(--surface-container-highest\);/,
    );
    expect(css).toMatch(/img\[data-failed\] \{\s*visibility: hidden;/);
  });
});
