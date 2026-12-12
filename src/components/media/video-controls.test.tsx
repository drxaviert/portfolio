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

describe("progress is compositor-only (pf-3x9.115.5)", () => {
  const rule = (selector: string) => {
    const m = css.match(
      new RegExp(`${selector.replace(/[.[\]]/g, "\\$&")}\\s*\\{([^}]*)\\}`),
    );
    expect(m, selector).not.toBeNull();
    return m![1];
  };

  it("positions the fill and thumb with no layout property or progress variable", () => {
    for (const sel of [".video-controls-fill", ".video-controls-thumb"]) {
      const body = rule(sel);
      expect(body).not.toMatch(
        /(^|[;\s])(left|width)\s*:\s*calc|--vc-progress/,
      );
      expect(body).toMatch(/transform:/);
    }
    expect(rule(".video-controls-thumb")).toMatch(/left:\s*0;/);
    expect(css).not.toContain("--vc-progress");
    expect(css).not.toContain("--vc-volume");
  });

  it("transitions no layout property on the thumb or fill", () => {
    const track = css.slice(css.indexOf(".video-controls-track"));
    const thumbs = track.slice(0, track.indexOf("@media (max-width: 480px)"));
    expect(thumbs).not.toMatch(/transition:[^;]*\b(left|width|height)\b/);
  });

  describe("rAF loop", () => {
    function harness(opts: { paused: boolean }) {
      const video = document.createElement("video");
      let paused = opts.paused;
      Object.defineProperty(video, "paused", { get: () => paused });
      Object.defineProperty(video, "duration", { get: () => 30 });
      const ref = createRef<HTMLVideoElement>();
      (ref as { current: HTMLVideoElement | null }).current = video;
      let io: ((e: { isIntersecting: boolean }[]) => void) | null = null;
      vi.stubGlobal(
        "IntersectionObserver",
        class {
          constructor(cb: typeof io) {
            io = cb;
          }
          observe() {}
          disconnect() {}
        },
      );
      let queued: FrameRequestCallback[] = [];
      const raf = vi
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation((cb) => queued.push(cb));
      vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {
        queued = [];
      });
      const view = render(
        <VideoControls
          videoRef={ref}
          onHold={vi.fn()}
          duration={30}
          hasAudio={false}
          label=""
        />,
      );
      const bar = view.container.querySelector<HTMLElement>(".video-controls")!;
      const tick = () => {
        const run = queued;
        queued = [];
        run.forEach((cb) => cb(0));
      };
      return {
        video,
        bar,
        raf,
        tick,
        view,
        setPaused: (v: boolean) => {
          paused = v;
        },
        intersect: (v: boolean) => io?.([{ isIntersecting: v }]),
        running: () => queued.length > 0,
        fill: () =>
          view.container.querySelector<HTMLElement>(".video-controls-fill")!,
        thumb: () =>
          view.container.querySelector<HTMLElement>(".video-controls-thumb")!,
      };
    }

    it("runs while playing, on screen and shown; writes transforms only", () => {
      const h = harness({ paused: false });
      expect(h.running()).toBe(true);
      h.video.currentTime = 15;
      h.tick();
      expect(h.fill().style.transform).toBe("scaleX(0.5)");
      expect(h.thumb().style.transform).toBe("translateX(-50%)");
      expect(h.bar.style.getPropertyValue("--vc-progress")).toBe("");
      expect(h.running()).toBe(true);
    });

    it("stops off-screen and resumes with the right position on return", () => {
      const h = harness({ paused: false });
      h.intersect(false);
      expect(h.running()).toBe(false);
      h.video.currentTime = 6;
      fireEvent(h.video, new Event("timeupdate"));
      expect(h.fill().style.transform).toBe("scaleX(0.2)");
      h.intersect(true);
      expect(h.running()).toBe(true);
    });

    it("stops while hidden and restarts when the bar fades back in", () => {
      const h = harness({ paused: false });
      h.bar.style.pointerEvents = "none";
      fireEvent(
        h.bar,
        Object.assign(new Event("transitionrun"), { propertyName: "opacity" }),
      );
      expect(h.running()).toBe(false);
      h.video.currentTime = 3;
      fireEvent(h.video, new Event("seeked"));
      expect(h.fill().style.transform).toBe("scaleX(0.1)");
      h.bar.style.pointerEvents = "auto";
      fireEvent(
        h.bar,
        Object.assign(new Event("transitionrun"), { propertyName: "opacity" }),
      );
      expect(h.running()).toBe(true);
    });

    it("does not run while paused, and starts on play", () => {
      const h = harness({ paused: true });
      expect(h.running()).toBe(false);
      h.setPaused(false);
      fireEvent(h.video, new Event("play"));
      expect(h.running()).toBe(true);
      h.setPaused(true);
      h.tick();
      expect(h.running()).toBe(false);
    });

    it("writes the time text only when the displayed second changes", () => {
      const h = harness({ paused: false });
      const now = h.view.container.querySelector(".video-controls-time span")!;
      h.video.currentTime = 1.2;
      h.tick();
      expect(now.textContent).toBe("0:01");
      const spy = vi.spyOn(now, "textContent", "set");
      h.video.currentTime = 1.6;
      h.tick();
      expect(spy).not.toHaveBeenCalled();
    });
  });
});
