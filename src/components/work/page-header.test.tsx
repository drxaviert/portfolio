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
