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

describe("no progress bar (pf-3x9.115.2)", () => {
  it("draws no scrubber or clock, and no per-frame progress variable", () => {
    const video = document.createElement("video");
    const ref = createRef<HTMLVideoElement>();
    (ref as { current: HTMLVideoElement | null }).current = video;
    const view = render(
      <VideoControls
        videoRef={ref}
        onHold={vi.fn()}
        hasAudio
        label="clip"
      />,
    );
    expect(view.queryByRole("slider", { name: "Seek" })).toBeNull();
    expect(view.container.querySelector(".video-controls-time")).toBeNull();
    expect(view.getByRole("button", { name: "Play video clip" })).toBeTruthy();
    expect(view.getByRole("button", { name: /mute/i })).toBeTruthy();
    expect(view.getByRole("slider", { name: "Volume" })).toBeTruthy();
    const bar = view.container.querySelector(".video-controls") as HTMLElement;
    expect(bar.style.getPropertyValue("--vc-progress")).toBe("");
    expect(css).not.toMatch(/data-scrubbing|video-controls-time|video-controls-slider/);
  });

  it("does not run a rAF loop while the clip plays", () => {
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const video = document.createElement("video");
    const ref = createRef<HTMLVideoElement>();
    (ref as { current: HTMLVideoElement | null }).current = video;
    render(<VideoControls videoRef={ref} onHold={vi.fn()} hasAudio label="" />);
    const before = raf.mock.calls.length;
    fireEvent(video, new Event("play"));
    fireEvent(video, new Event("timeupdate"));
    expect(raf.mock.calls.length).toBe(before);
    raf.mockRestore();
  });
});
