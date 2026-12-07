import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRef } from "react";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VideoControls } from "./video-controls";

const css = readFileSync(join(__dirname, "video-controls.css"), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

describe("video controls visibility rules (pf-3x9.81)", () => {
  // jsdom has no cascade or :has(), so the reveal model is checked on the
  // stylesheet itself: it must be keyboard focus, never plain focus.
  it("uses :focus-within only inside the no-:has() fallback", () => {
    const idx = css.indexOf("@supports not selector(:has(*))");
    expect(idx).toBeGreaterThan(-1);
    const outside = css.slice(0, idx);
    expect(outside).not.toMatch(/:focus-within/);
  });

  it("never shares a rule between :has() and other selectors (old Firefox drops the whole list)", () => {
    for (const m of css.matchAll(/([^{}]+){/g)) {
      const parts = m[1].split(",");
      if (parts.length > 1 && m[1].includes(":has(")) {
        expect(parts.every((p) => p.includes(":has("))).toBe(true);
      }
    }
  });

  it("reveals on keyboard focus inside the frame, the zoom host and the volume pair", () => {
    expect(css).toContain(".media:has(:focus-visible) .video-controls");
    expect(css).toContain(".wd-zoom:has(:focus-visible) .video-controls");
    expect(css).toContain(
      ".video-controls-volume:has(:focus-visible) .video-controls-volume-slider",
    );
  });

  it("keeps the fade on the shared tokens and drops it under reduced motion", () => {
    expect(css).toContain(
      "transition: opacity var(--duration-short-5) var(--ease-decelerate);",
    );
    expect(css).toMatch(
      /prefers-reduced-motion: reduce\)\s*\{\s*\.video-controls\s*\{[^}]*transition: none/,
    );
  });
});

describe("scrub release", () => {
  function setup() {
    const video = document.createElement("video");
    const ref = createRef<HTMLVideoElement>();
    (ref as { current: HTMLVideoElement | null }).current = video;
    const onHold = vi.fn();
    const view = render(
      <VideoControls
        videoRef={ref}
        onHold={onHold}
        duration={30}
        hasAudio
        label="clip"
      />,
    );
    const slider = view.getByRole("slider", { name: "Seek" });
    slider.setPointerCapture = vi.fn();
    slider.hasPointerCapture = vi.fn(() => false);
    const bar = view.container.querySelector(".video-controls");
    return { slider, bar, onHold };
  }

  it("ends the scrub when pointer capture is lost without a pointerup", () => {
    const { slider, bar, onHold } = setup();
    fireEvent.pointerDown(slider, { pointerId: 1, button: 0 });
    expect(bar?.getAttribute("data-scrubbing")).toBe("true");
    fireEvent.lostPointerCapture(slider, { pointerId: 1 });
    expect(bar?.hasAttribute("data-scrubbing")).toBe(false);
    expect(onHold).toHaveBeenLastCalledWith({ scrubbing: false });
  });

  it("ends the scrub on pointerup outside the frame exactly once", () => {
    const { slider, bar, onHold } = setup();
    fireEvent.pointerDown(slider, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(slider, { pointerId: 1 });
    fireEvent.lostPointerCapture(slider, { pointerId: 1 });
    expect(bar?.hasAttribute("data-scrubbing")).toBe(false);
    expect(
      onHold.mock.calls.filter(([p]) => p.scrubbing === false),
    ).toHaveLength(1);
  });
});
