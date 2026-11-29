import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "work-list.css"), "utf8");
const layout = readFileSync(join(__dirname, "../../app/layout.tsx"), "utf8");

describe("server-markup entrance hold", () => {
  it("only applies once script is running and releases when it is late", () => {
    expect(css).toContain(
      "html[data-js]:not([data-js-late]) .wd-work-column[data-work-pending]",
    );
    expect(css).not.toMatch(/^\s*\.wd-work-column\[data-work-pending\]/m);
  });

  it("sets the flag and the failsafe from the root layout head", () => {
    expect(layout).toContain('setAttribute("data-js","")');
    expect(layout).toContain('setAttribute("data-js-late","")');
  });
});
