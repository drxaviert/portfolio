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
    expect(mouse).toMatch(/\.wd-projlink-text \{[^}]*pointer-events: auto;/);
    expect(mouse).not.toMatch(/::after \{[^}]*pointer-events: auto;/);
    expect(mouse).toMatch(/\.wd-projlink \{[^}]*justify-self: start;/);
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
      const text = side.querySelector(".wd-projlink-title > .wd-projlink-text");
      expect(text).toHaveTextContent("Cellixir");
      const hit = side.querySelector("a.wd-projlink-hit")!;
      expect(hit).toHaveAttribute("tabindex", "-1");
      expect(hit).toHaveAttribute("aria-hidden", "true");
    }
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
