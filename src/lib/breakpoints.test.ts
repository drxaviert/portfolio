import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BP, mq } from "./breakpoints";

const globals = readFileSync(
  join(process.cwd(), "src/app/globals.css"),
  "utf8",
);

describe("breakpoints", () => {
  it("matches the Tailwind @theme tokens in globals.css", () => {
    expect(globals).toContain(`--breakpoint-md: ${BP.md}px;`);
    expect(globals).toContain(`--breakpoint-xl: ${BP.xl}px;`);
  });

  it("builds queries that split at a fractional width", () => {
    expect(mq.belowMd).toBe("(max-width: 767.98px)");
    expect(mq.md).toBe("(min-width: 768px)");
    expect(mq.belowXl).toBe("(max-width: 1279.98px)");
    expect(mq.xl).toBe("(min-width: 1280px)");
  });
});
