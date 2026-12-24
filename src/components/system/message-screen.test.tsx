import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mq } from "@/lib/breakpoints";
import { MessageScreen } from "./message-screen";

const css = readFileSync(
  path.join(process.cwd(), "src/components/system/message-screen.css"),
  "utf8",
);

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("message screen", () => {
  it("fills the viewport without reserving a nav slot", () => {
    render(
      <MessageScreen kicker="404" title="This page doesn’t exist.">
        <p>Body</p>
      </MessageScreen>,
    );

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("data-message-screen");
    expect(main).toHaveClass("min-h-svh");
    expect(main).not.toHaveClass("min-h-screen");
    expect(document.querySelector("[data-nav-slot]")).toBeNull();
    // The one landmark is the phone's breadcrumb, never the site nav.
    expect(
      screen
        .getAllByRole("navigation")
        .map((nav) => nav.ariaLabel ?? nav.getAttribute("aria-label")),
    ).toEqual(["Breadcrumb"]);
  });

  it("opens with the shared trail and page header, the trail on phones only", () => {
    render(
      <MessageScreen kicker="404" title="This page doesn’t exist.">
        <p>Body</p>
      </MessageScreen>,
    );

    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveClass("wd-page-title");
    expect(title.closest(".wd-page-header")).toHaveTextContent("404");
    expect(document.querySelector(".wd-breadcrumb")).toHaveAttribute(
      "data-titled",
    );
    expect(css).toMatch(
      /@media \(min-width: 768px\) \{\s*\.wd-message-trail \{\s*display: none;/,
    );
  });

  it("keeps the phone dock, and hides the nav everywhere else", () => {
    const flat = css.replace(/\s+/g, " ");
    expect(flat).toContain(
      `@media ${mq.topNav} { :root:has([data-message-screen]) .wd-nav-dock { display: none;`,
    );
    expect(flat).toContain(
      `@media ${mq.phoneNav} { [data-message-screen] .wd-message-column { padding-bottom: calc(var(--nav-bottom-space)`,
    );
    // The top too: the shared token, never the desktop nav's own inset.
    expect(flat).toContain("padding-top: var(--nav-top-space);");
    expect(flat).not.toContain("--wd-nav-inset");
    expect(css).toMatch(
      /:root:has\(\[data-message-screen\]\) \.wd-nav-dock \{\s*display: none;/,
    );
  });
});
