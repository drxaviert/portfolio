import { act, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ENTER_WITH_PANEL, entersWithPanel } from "./enter-with-panel";
import { READER_SCROLL_ID } from "./parts";
import { ReaderStagger } from "./reader-stagger";
import { useDrawerEntrance } from "./use-drawer-entrance";
import { freezeEntrance } from "./view-snapshot";

const source = (file: string) =>
  readFileSync(join(process.cwd(), "src", "components", file), "utf8");
const css = source("work/entrance.css")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("the with-panel entrance (pf-3x9.150)", () => {
  it("has no lead and no beat, in one rule", () => {
    const rule = css.match(/ \.wd-enter-with-panel \{([^}]*)\}/)![1];

    expect(rule).toContain("--wd-enter-lead: 0ms;");
    expect(rule).toContain("--wd-enter-cap: 0;");
    expect(rule).toContain("--wd-enter-list-cap: 0;");
    // The read-more's reveal runs on the step, and the length is the shared one.
    expect(rule).not.toMatch(/--wd-enter-(step|duration)|--wd-swap-out/);
  });

  it("is worn by the case study and About, and by nothing else", () => {
    expect(source("work/reader.tsx")).toContain("${ENTER_WITH_PANEL}");
    expect(source("about/about-reader.tsx")).toContain("${ENTER_WITH_PANEL}");
    for (const file of [
      "play/play-reader.tsx",
      "work/canvas-reader.tsx",
      "work/section-panel.tsx",
      "work/work-list.tsx",
    ]) {
      expect(source(file), file).not.toMatch(
        /ENTER_WITH_PANEL|wd-enter-with-panel/,
      );
    }
    // No page numbers its own beats back in.
    expect(source("about/about-reader.css")).not.toContain("--work-enter-i");
  });

  it("does not count a page that is leaving", () => {
    const panel = document.createElement("div");
    panel.innerHTML = `<div class="wd-drawer-view" data-leave=""><div class="${ENTER_WITH_PANEL}"></div></div>`;
    expect(entersWithPanel(panel)).toBe(false);

    panel.innerHTML += `<div class="wd-drawer-view"><div class="${ENTER_WITH_PANEL}"></div></div>`;
    expect(entersWithPanel(panel)).toBe(true);
  });

  it("never holds a study for the bundle: it enters from first paint", () => {
    // Held until hydration, its title was readable 2.9s later on Slow 4G. The
    // one hold left is for a page whose beats a script numbers.
    expect(source("work/reader.tsx")).not.toContain("ReaderStagger");
    const holds = css.match(/html\[data-js\][^{]*\{/g) ?? [];
    expect(holds).toHaveLength(1);
    expect(holds[0]).toContain(
      ".wd-reader-scroll:not(.wd-enter-with-panel, [data-stagger])",
    );
  });

  it("fades every study block from 0.01, so its opening media counts for LCP", () => {
    expect(css).toMatch(
      /\.wd-enter-with-panel \.wd-prose:not\(\.about-prose\) > \*,[^{]*\{ animation-name: wd-enter-fade-lcp, wd-enter-defocus; \}/,
    );
  });

  it("leaves a Play study its beats", () => {
    document.body.innerHTML = `<div id="${READER_SCROLL_ID}"><h1 class="wd-intro-title"></h1><div class="wd-prose"><p></p></div></div>`;
    const host = document.body.appendChild(document.createElement("div"));
    render(<ReaderStagger slug="x" />, { container: host });

    const column = document.getElementById(READER_SCROLL_ID)!;
    expect(column.dataset.stagger).toBe("");
    expect(
      column.querySelector("p")!.style.getPropertyValue("--wd-enter-i"),
    ).toBe("1");
  });
});

describe("an interrupted entrance", () => {
  function Probe() {
    const ref = useRef<HTMLDivElement | null>(null);
    useDrawerEntrance(ref, {
      play: (root) => void (root.dataset.workAnim = "on"),
      reset: (root) => void delete root.dataset.workAnim,
      playOnRest: true,
    });

    return <div ref={ref} data-testid="root" />;
  }

  it.each([
    [ENTER_WITH_PANEL, "on"],
    ["", undefined],
  ])("in a column with class %j, a close leaves it %j", async (name, kept) => {
    const layer = document.createElement("div");
    layer.className = "wd-expand-layer";
    layer.dataset.phase = "opening";
    const column = document.createElement("div");
    column.className = name;
    layer.append(column);
    document.body.append(layer);
    const root = render(<Probe />, { container: column }).getByTestId("root");
    expect(root.dataset.workAnim).toBe("on");

    layer.dataset.phase = "closing";
    await act(async () => {});
    expect(root.dataset.workAnim).toBe(kept);

    // Off the screen it is undone either way, so the next open plays it.
    layer.dataset.phase = "closed";
    await act(async () => {});
    expect(root.dataset.workAnim).toBeUndefined();
  });

  it("keeps a drawn rule's state in a copy, and never draws it again", () => {
    const live = document.createElement("div");
    live.innerHTML = `<div class="${ENTER_WITH_PANEL}"><dl class="wd-cells"></dl></div>`;
    document.body.append(live);
    const copy = live.cloneNode(true) as HTMLElement;
    const native = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) =>
      pseudo === "::before"
        ? ({
            opacity: "0.5",
            transform: "scaleX(0.5)",
            filter: "none",
          } as never)
        : native(el),
    );
    live.getAnimations = () =>
      [
        {
          animationName: "wd-rule-enter",
          effect: {
            target: live.querySelector("dl"),
            pseudoElement: "::before",
          },
        },
      ] as unknown as Animation[];

    freezeEntrance(live, copy);

    const rule = copy.querySelector("dl")!;
    expect(rule.dataset.frozenRule).toBe("");
    expect(rule.style.getPropertyValue("--wd-frozen-opacity")).toBe("0.5");
    expect(rule.style.getPropertyValue("--wd-frozen-transform")).toBe(
      "scaleX(0.5)",
    );
    expect(source("work/drawer-shell.css")).toMatch(
      /:is\(\[data-leave\], \[data-exit-ghost\]\) \.wd-enter-with-panel \*::before \{\s*animation: none !important;/,
    );
  });

  it("is frozen on Back's copy at what each block shows", () => {
    const live = document.createElement("div");
    live.innerHTML = `<div class="${ENTER_WITH_PANEL}"><p style="opacity: 0.4"></p><p></p></div><p style="opacity: 0.4"></p>`;
    document.body.append(live);
    const copy = live.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("p").forEach((p) => p.removeAttribute("style"));
    const [entering, , outside] = live.querySelectorAll("p");
    live.getAnimations = () =>
      [entering, outside].map(
        (target) =>
          ({
            animationName: "wd-enter-fade",
            effect: { target, pseudoElement: null },
          }) as unknown as Animation,
      );

    freezeEntrance(live, copy);

    const copies = [...copy.querySelectorAll("p")].map((p) => p.style.opacity);
    expect(copies).toEqual(["0.4", "", ""]);
  });
});
