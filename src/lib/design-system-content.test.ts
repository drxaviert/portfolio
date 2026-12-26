import { describe, expect, it } from "vitest";
import {
  SECTIONS,
  TOKEN_NAMES,
  sectionMarkdown,
  shownValue,
  toPx,
} from "./design-system-content";

/** What a browser gives back for the drawer's own --text-xs at a fit of 0.89. */
const probe = {
  length: () => "13.4831px",
  color: () => "oklab(0.9 -0.02 -0.03)",
};

describe("the values /design-system shows", () => {
  it("shows a plain value as it is written", () => {
    for (const raw of [
      "0.875rem",
      "#0d0d0d",
      " cubic-bezier(0.4, 0, 0.2, 1)",
    ]) {
      expect(shownValue("--any", raw, probe)).toBe(raw.trim());
    }
  });

  it("shows a length formula as its px", () => {
    // The two small type steps on a fit surface (globals.css).
    for (const raw of [
      "calc(0.75rem / max(.89, min(1, tan(atan2(100vw, 1440px)))))",
      "max(0.8125rem, calc(0.75rem / 0.89))",
    ]) {
      const value = shownValue("--text-xs", raw, probe);

      expect(value).toBe("13.48px");
      expect(toPx(value)).toBe("13.48px");
    }
  });

  it("shows a mixed colour as the colour", () => {
    expect(
      shownValue(
        "--tracker-1",
        "color-mix(in oklab, #e4eff9, #cde2f4 65%)",
        probe,
      ),
    ).toBe("oklab(0.9 -0.02 -0.03)");
  });

  it("falls back to the text when nothing resolves it", () => {
    const none = { length: () => "", color: () => "" };

    expect(shownValue("--a", "calc(1px * 2)", none)).toBe("calc(1px * 2)");
    expect(shownValue("--a", "color-mix(in oklab, red, blue)", none)).toBe(
      "color-mix(in oklab, red, blue)",
    );
  });

  it("copies resolved values into the markdown", () => {
    const type = SECTIONS.find(({ id }) => id === "type")!;
    const markdown = sectionMarkdown(type, (token) =>
      shownValue(
        token,
        token === "--text-xs" ? "calc(0.75rem / 0.89)" : "1rem",
        probe,
      ),
    );

    expect(TOKEN_NAMES).toContain("--leading-prose");
    expect(markdown).toContain(
      "| `--text-xs` | `text-xs` | 13.48px | 13.48px |",
    );
    expect(markdown).not.toContain("calc(");
  });
});
