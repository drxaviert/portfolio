import { act, cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listWork } from "@/lib/work";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { ProjectNav } from "./parts";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the footer's hover box", () => {
  it("is the text alone with a mouse", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/project-nav.css"),
      "utf8",
    ).replace(/\r\n/g, "\n");
    const mouse = css.slice(
      css.indexOf("@media (hover: hover) and (pointer: fine)"),
    );

    expect(mouse).toMatch(/\.wd-projlink \{[^}]*pointer-events: none;/);
    expect(mouse).toMatch(/\.wd-projlink-hit \{[^}]*pointer-events: auto;/);
    expect(mouse).toMatch(/\.wd-projlink-clip \{[^}]*pointer-events: auto;/);
    expect(mouse).not.toMatch(/::after \{[^}]*pointer-events: auto;/);
  });

  it("sizes each fact to its own text, one gap apart", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/project-nav.css"),
      "utf8",
    ).replace(/\r\n/g, "\n");

    expect(css).toMatch(
      /\.wd-intro \.wd-cells \{[^}]*gap: clamp\(var\(--gap-text\), [^}]*var\(--gap-figure\)\);/,
    );
    expect(css).toMatch(
      /:last-child \{\n  flex: 0 1000 auto;\n  min-width: 0;/,
    );
  });

  it("lines up the two sides' rows", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/project-nav.css"),
      "utf8",
    ).replace(/\r\n/g, "\n");

    expect(css).toMatch(/nav\.wd-projnav \{[^}]*align-items: baseline;/);
    expect(css).toMatch(
      /\.wd-kicker \{\n  line-height: calc\(var\(--text-xs\)/,
    );
    expect(css).toMatch(/link \{\n  line-height: calc\(var\(--text-base\)/);
  });

  it("caps a phone's names, and keeps the cap under reduced motion", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/project-nav.css"),
      "utf8",
    ).replace(/\r\n/g, "\n");
    const phone = css.slice(css.indexOf("@media (max-width: 767.98px)"));

    expect(phone).toMatch(/max-width: var\(--wd-projlink-cap\);/);
    expect(phone).toMatch(
      /\[data-whole\] \.wd-projlink-title \{\n    max-width: none;/,
    );
    expect(css).toMatch(
      /\(min-width: 768px\) and \(prefers-reduced-motion: reduce\) \{\n  \.wd-projlink-title/,
    );
  });

  it("says when a phone's name shows whole", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "never",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.spyOn(window, "getComputedStyle").mockImplementation(
      (el: Element) =>
        ({
          width: el.classList.contains("wd-projlink-text") ? "300px" : "100px",
          getPropertyValue: () => "120px",
        }) as unknown as CSSStyleDeclaration,
    );
    // Previous is 110px of text, Next 300px, in 200px sides.
    Range.prototype.getClientRects = function (this: Range) {
      const long = this.startContainer.textContent === "London Public Library";
      return [{ width: long ? 300 : 110 }] as unknown as DOMRectList;
    };
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 200,
    } as DOMRect);
    const [work] = listWork();
    render(
      <ThemeProvider>
        <ProjectNav
          prev={{ ...work, title: "Klaris" }}
          next={{ ...work, title: "London Public Library" }}
        />
      </ThemeProvider>,
    );
    await act(async () => {});

    const [prev, next] = document.querySelectorAll(".wd-projlink");
    expect(prev).toHaveAttribute("data-whole");
    expect(next).not.toHaveAttribute("data-whole");
    Reflect.deleteProperty(Range.prototype, "getClientRects");
  });

  it("gives a title shorter than its label its own text as the target", () => {
    const work = { ...listWork()[0], title: "Cellixir" };
    render(
      <ThemeProvider>
        <ProjectNav prev={work} next={work} />
      </ThemeProvider>,
    );

    for (const side of document.querySelectorAll(".wd-projlink")) {
      // The title text is its own inline box inside the underlined span, and
      // the label its own mouse-only link: no box as wide as the label covers
      // the title's row.
      const text = side.querySelector(".wd-projlink-title .wd-projlink-text");
      expect(text).toHaveTextContent("Cellixir");
      const hit = side.querySelector("a.wd-projlink-hit")!;
      expect(hit).toHaveAttribute("tabindex", "-1");
      expect(hit).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("ticks only a title wider than its share, read out once", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.spyOn(window, "getComputedStyle").mockImplementation(
      (el: Element) =>
        ({
          width:
            el.textContent === "London Public Library" &&
            el.classList.contains("wd-projlink-text")
              ? "300px"
              : "100px",
        }) as CSSStyleDeclaration,
    );
    const [work] = listWork();
    render(
      <ThemeProvider>
        <ProjectNav
          prev={{ ...work, title: "London Public Library" }}
          next={{ ...work, title: "Klaris" }}
        />
      </ThemeProvider>,
    );
    await act(async () => {});

    const [prev, next] = document.querySelectorAll(".wd-projlink-title");
    expect(prev).toHaveAttribute("data-overflow", "true");
    expect(prev.querySelectorAll(".wd-projlink-text")).toHaveLength(2);
    expect(prev.querySelectorAll("[aria-hidden]")).toHaveLength(1);
    expect(next).not.toHaveAttribute("data-overflow");
    expect(prev.closest("a")).toHaveAttribute(
      "aria-label",
      "Previous project: London Public Library",
    );
  });

  it("insets the box to a wrapped title's widest line", async () => {
    // A 200px side whose widest line of text is 150px.
    Range.prototype.getClientRects = () =>
      [{ width: 150 }] as unknown as DOMRectList;
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 200,
    } as DOMRect);

    const [prev, next] = listWork();
    render(
      <ThemeProvider>
        <ProjectNav prev={prev} next={next} />
      </ThemeProvider>,
    );
    await act(async () => {});

    for (const side of document.querySelectorAll<HTMLElement>(".wd-projlink")) {
      expect(side.style.getPropertyValue("--wd-projlink-empty")).toBe("50px");
    }
    Reflect.deleteProperty(Range.prototype, "getClientRects");
  });
});
