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
  it("is the link's ::after alone with a mouse", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/project-nav.css"),
      "utf8",
    ).replace(/\r\n/g, "\n");
    const mouse = css.slice(
      css.indexOf("@media (hover: hover) and (pointer: fine)"),
    );

    expect(mouse).toMatch(/\.wd-projlink \{[^}]*pointer-events: none;/);
    expect(mouse).toMatch(/\.wd-projlink-link::after \{[^}]*pointer-events: auto;/);
    expect(mouse).toMatch(/\.wd-projlink \{[^}]*justify-self: start;/);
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
