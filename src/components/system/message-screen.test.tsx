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
    // No landmark of its own: the way around is the phone's dock.
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("opens with the shared page header and no trail", () => {
    render(
      <MessageScreen kicker="404" title="This page doesn’t exist.">
        <p>Body</p>
      </MessageScreen>,
    );

    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveClass("wd-page-title");
    expect(title.closest(".wd-page-header")).toHaveTextContent("404");
    expect(document.querySelector(".wd-breadcrumb")).toBeNull();
  });

  it("keeps the phone dock, and hides the nav everywhere else", () => {
    const flat = css.replace(/\s+/g, " ");
    expect(flat).toContain(
      `@media ${mq.topNav} { :root:has([data-message-screen]) .wd-nav-dock { display: none;`,
    );
    expect(flat).toContain(
      `@media ${mq.phoneNav} { [data-message-screen] .wd-message-column { padding-bottom: calc(var(--nav-bottom-space)`,
    );
    // The top too: the shared phone header distance (globals.css), never the
    // desktop nav's own inset.
    expect(flat).toContain(
      "padding-top: calc(var(--nav-top-space) + var(--wd-intro-gap));",
    );
    expect(flat).not.toContain("--wd-nav-inset");
    expect(css).toMatch(
      /:root:has\(\[data-message-screen\]\) \.wd-nav-dock \{\s*display: none;/,
    );
  });
});
