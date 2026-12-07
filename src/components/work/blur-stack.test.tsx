import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlurStack } from "./blur-stack";

describe("BlurStack", () => {
  it("renders six decorative bands", () => {
    const { container } = render(<BlurStack height="72px" />);
    const bands = container.querySelectorAll(".wd-blur-band");

    expect(bands).toHaveLength(6);
    for (const band of bands) {
      expect(band).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("takes its height from the nav's bottom edge", () => {
    const { container } = render(
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />,
    );
    const stack = container.firstElementChild as HTMLElement;

    expect(stack.style.height).toBe(
      "calc(var(--wd-nav-inset) + var(--wd-nav-height))",
    );
  });

  it("keeps page content under the stack: scroll boxes are isolated, stack is z-index 1", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "blur-stack.css"),
      "utf8",
    );

    expect(css).toMatch(/\.wd-blur-stack \{[^}]*z-index: 1;/s);
    const rule = css.match(
      /\.wd-reader-scroll,\s*\.wd-index-scroll \{[^}]*\}/s,
    )?.[0];
    expect(rule).toContain("isolation: isolate;");
  });
});
