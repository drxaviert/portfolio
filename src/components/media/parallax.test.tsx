import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ContactSheet,
  Figure,
  StepFigure,
} from "@/components/work/media-parts";
import { getMedia } from "@/lib/media";
import type { MediaManifest } from "@/lib/media-types";
import { Media } from "./media";
import { canDrift, PARALLAX_FRAME, PARALLAX_LAYER } from "./parallax";

const read = (...path: string[]) =>
  readFileSync(join(process.cwd(), "src", ...path), "utf8").replace(
    /\s+/g,
    " ",
  );
const css = read("components", "media", "parallax.css");

const STILL = "celixir-01-v01a-7b1743d192";
const CLIP = "klaris-main-3a8b6c894a";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
});

describe("the parallax stylesheet", () => {
  /** Everything outside the two gates, which every reader gets. */
  const gate = css.indexOf("@supports");

  it("crops and moves only behind both gates", () => {
    expect(css.slice(gate)).toMatch(
      /^@supports \(animation-timeline: view\(\)\) and \(animation-range: entry\) \{ @media \(prefers-reduced-motion: no-preference\) \{/,
    );
    const open = css.slice(0, gate).replace(/\/\*.*?\*\//g, "");
    expect(open).not.toMatch(/animation|view-timeline|top:|height:|transform/);
  });

  it("drives the overscan and the slide from the one token", () => {
    const token = "var(--parallax-travel)";

    expect(css).toContain(`top: calc(-50% * ${token});`);
    expect(css).toContain(`height: calc(100% * (1 + ${token}));`);
    expect(css).toContain(
      `from { transform: translateY( calc(-50% * ${token} / (1 + ${token})) ); }`,
    );
    expect(css).toContain(
      `to { transform: translateY( calc(50% * ${token} / (1 + ${token})) ); }`,
    );
  });

  it.each([0, 0.1, 0.18, 0.4])(
    "covers the frame at both ends of a travel of %s",
    (travel) => {
      const frame = 640;
      const layer = frame * (1 + travel);
      const rest = -0.5 * travel * frame;
      const slide = (0.5 * travel * layer) / (1 + travel);

      for (const top of [rest - slide, rest + slide]) {
        expect(top).toBeLessThanOrEqual(1e-9);
        expect(top + layer).toBeGreaterThanOrEqual(frame - 1e-9);
      }
    },
  );

  it("ignores the reader's scroll padding, which would end the slide in view", () => {
    expect(css).toContain("view-timeline-inset: 0px;");
  });

  it("keeps running in the copy of a page that is leaving", () => {
    const shell = read("components", "work", "drawer-shell.css");

    expect(shell).toContain(
      `[data-leave] *:not(.${PARALLAX_LAYER}), [data-exit-ghost] .wd-drawer-view *:not(.${PARALLAX_LAYER}) { animation: none !important;`,
    );
  });
});

describe("canDrift", () => {
  const clip = getMedia(CLIP);

  it("is on by default and off by the manifest's word", () => {
    expect(canDrift(clip)).toBe(true);
    expect(canDrift({ ...clip, parallax: false })).toBe(false);
  });

  it("leaves a clip on native controls alone: they are drawn inside it", () => {
    const hls = { url: "https://x/master.m3u8", bytes: 1, levels: [] };

    expect(canDrift({ ...clip, hls } as MediaManifest)).toBe(false);
  });
});

describe("who drifts", () => {
  const parts = (root: HTMLElement) => ({
    frame: root.querySelector(`.media.${PARALLAX_FRAME}`),
    layer: root.querySelector(`.${PARALLAX_FRAME} > .${PARALLAX_LAYER}`),
  });

  it("a figure's image, as a layer directly inside its frame", () => {
    const { container } = render(<Figure media={STILL} />);
    const { frame, layer } = parts(container);

    expect(frame).not.toBeNull();
    expect(layer?.tagName).toBe("PICTURE");
    expect(layer?.querySelector("img")).not.toBeNull();
  });

  it("a figure's clip, with its transport bar outside the layer", () => {
    const { container } = render(
      <Figure media="metaview-keynote-video-f3caa0e422" />,
    );
    const { layer } = parts(container);
    const bar = container.querySelector(".video-controls");

    expect(layer?.tagName).toBe("VIDEO");
    expect(bar?.parentElement).toBe(layer?.parentElement);
  });

  it("not a step figure, a contact sheet or a bare <Media>", () => {
    const { container } = render(
      <>
        <StepFigure steps={["One"]} media={STILL} />
        <ContactSheet caption="Sheet" media={STILL} />
        <Media id={STILL} />
      </>,
    );

    expect(container.querySelectorAll(".media")).toHaveLength(3);
    expect(parts(container).frame).toBeNull();
  });

  // Judged from the real pieces (pf-3x9.165): type, UI or a mark inside the
  // strip the drift crops, and the row-mate that would drift beside one.
  it.each([
    "pub-eroxon-15s-hero-e5274dfd9c",
    "linksys-loop-original-9d7b76e593",
    "linksys-cloud-9e9fa67d4e",
    "linksys-web-58e4afe00a",
    "linksys-phone-01-original-bec7ee254c",
    "linksys-phone-02-original-c73a8a8b95",
    "cashapp-gio-snippet-bf054a7e03",
    "cashapp-bee-snippet-7f75afb6d5",
    "cashapp-kiran-snippet-3e4b4e565a",
  ])("not %s, which has something to read at its edges", (id) => {
    const { container } = render(<Figure media={id} />);

    expect(container.querySelector(".media")).not.toBeNull();
    expect(parts(container).frame).toBeNull();
  });
});
