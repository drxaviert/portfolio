import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DRAWER_TITLE_ID } from "./drawer-title";
import { PageHeader } from "./page-header";

const read = (path: string) =>
  readFileSync(join(process.cwd(), "src", path), "utf8");
const labels = () =>
  [...document.querySelectorAll(".wd-cell dt")].map((dt) => dt.textContent);

describe("page header", () => {
  it("is the page's one h1, and the drawer's title unless told otherwise", () => {
    const { rerender } = render(<PageHeader title="Linksys" />);
    const title = screen.getByRole("heading", { level: 1, name: "Linksys" });
    expect(title).toHaveAttribute("id", DRAWER_TITLE_ID);
    expect(title).toHaveAttribute("tabindex", "-1");

    // Another dialog names itself; a page that names nothing opts out.
    rerender(<PageHeader title="Linksys" titleId="t" />);
    expect(title).toHaveAttribute("id", "t");

    rerender(<PageHeader title="Gone" kicker="404" titleId={null} />);
    expect(title).not.toHaveAttribute("id");
    expect(screen.getByRole("heading", { level: 1 })).not.toHaveAttribute(
      "tabindex",
    );
    expect(document.querySelector(".wd-page-kicker")).toHaveTextContent("404");
  });

  it("draws no meta row without facts, and leaves empty ones out", () => {
    const { rerender } = render(<PageHeader title="About" />);
    expect(document.querySelector(".wd-cells")).toBeNull();

    const facts = (role?: string, year?: string | null, client?: string) => [
      { name: "role", label: "Type", value: role },
      { name: "year", label: "Year", value: year },
      { name: "client", label: "Client", value: client },
    ];
    rerender(<PageHeader title="A" meta={facts("Web", "2025", "Deciem")} />);
    expect(labels()).toEqual(["Type", "Year", "Client"]);
    rerender(<PageHeader title="A" meta={facts("Web", null, "Deciem")} />);
    expect(labels()).toEqual(["Type", "Client"]);
    rerender(<PageHeader title="A" meta={facts("", undefined, "  ")} />);
    expect(document.querySelector(".wd-cells")).toBeNull();
  });

  it("spaces the top of every phone page with one pair of tokens (pf-ay5.34)", () => {
    const globals = read("app/globals.css");
    const px = (source: string, name: string) =>
      Number(source.match(new RegExp(`${name}: (\\d+)px;`))![1]);

    // The page's own top (the phone nav block), then the pair.
    const page = Number(
      globals.match(
        /--nav-top-space: calc\(var\(--nav-top-clear\) \+ (\d+)px\);/,
      )![1],
    );
    const phone = globals.match(
      /@media \(max-width: 767\.98px\) \{\s*:root \{\s*--wd-intro-gap: \d+px;\s*--wd-crumb-gap: \d+px;\s*\}\s*\}/,
    )![0];
    const intro = px(phone, "--wd-intro-gap");
    const crumb = px(phone, "--wd-crumb-gap");
    const row = px(
      read("components/work/breadcrumb.css").match(
        /\.breadcrumb-list \{[^}]*\}/,
      )![0],
      "height",
    );
    expect(page + intro).toBe(24);
    expect(crumb + intro).toBe(12);
    expect(page + row + crumb + intro).toBe(60);

    // The desktop's pair is untouched.
    expect(globals).toMatch(/--wd-intro-gap: 40px;\s*--wd-crumb-gap: 12px;/);

    // Those count to the capitals: the header's first line gives up the air
    // above them, at any size. Only /about sets its own top (next test).
    expect(globals).toContain("--cap-air: calc(0.5lh - 0.3165em);");
    expect(read("components/work/page-header.css")).toMatch(
      /@media \(max-width: 767\.98px\) \{[\s\S]*?\.wd-page-header > :first-child \{\s*margin-top: calc\(-1 \* var\(--cap-air\)\);/,
    );
  });

  it("groups /about's title with its portrait on a phone only (pf-ay5.37)", () => {
    const globals = read("app/globals.css");
    const about = read("components/about/about-reader.css");
    const phone = about.match(
      /@media \(max-width: 767\.98px\) \{\s*\.about-reader \{[\s\S]*?\n\}/,
    )![0];

    // Steps of the phone rhythm, not numbers: 16 + 32 above, 24 below, the
    // lower one counted from the baseline as the upper is to the capitals.
    expect(phone).toContain("--wd-intro-gap: var(--gap-section);");
    expect(phone).toContain("--page-header-gap: var(--gap-figure);");
    expect(phone).toContain("margin-bottom: calc(-1 * var(--baseline-air));");
    expect(globals).toContain("--baseline-air: calc(0.5lh - 0.3435em);");
    expect(read("components/work/page-header.css")).toContain(
      "margin-bottom: var(--page-header-gap, var(--gap-section));",
    );

    // A sentence, so one step under the shared title, which keeps its size.
    expect(phone).toContain("--title-fluid: var(--text-title-xs);");
    expect(phone).toContain("line-height: var(--text-title-xs--line-height);");
    expect(phone).toContain("font-weight: var(--text-title-xs--font-weight);");
    expect(globals).toMatch(
      /--text-title-xs: 1\.75rem;\s*--text-title-xs--line-height: 1\.1;\s*--text-title-xs--font-weight: 700;/,
    );

    // Nowhere else: not from 768, not on another page.
    expect(about.replace(phone, "")).not.toMatch(
      /--(?:wd-intro-gap|page-header-gap|title-fluid):/,
    );
  });

  it("owns the phone title: one size and one tracking, set by tokens", () => {
    const globals = read("app/globals.css");
    expect(globals).toMatch(
      /--title-fluid: clamp\(1\.75rem, 0\.15rem \+ 8vw, 2rem\);\s*--title-fluid-tracking: -0\.02em;/,
    );
    expect(globals).toMatch(
      /--title-fluid: 2\.5rem;\s*--title-fluid-tracking: -0\.01em;/,
    );
    render(<PageHeader title="A" />);
    expect(screen.getByRole("heading")).toHaveClass("text-title-fluid");

    // No page restyles it, or the body copy, on a phone.
    for (const path of [
      "components/about/about-reader.css",
      "components/about/read-more.css",
      "components/work/reader.css",
    ]) {
      const phone = [
        ...read(path).matchAll(
          /@media \(max-width: 767\.98px\) \{([\s\S]*?)\n\}/g,
        ),
      ].map((match) => match[1]);
      expect(phone.join("\n"), path).not.toMatch(
        /(?:title|lead|\.wd-p)\b[^{}]*\{[^}]*font-size/,
      );
    }
  });
});
