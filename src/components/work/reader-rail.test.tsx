import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mq } from "@/lib/breakpoints";
import { DRAWER_TITLE_ID } from "./drawer-title";
import { READER_SCROLL_ID } from "./parts";
import { IndexRail, ReaderMobileActions, ReaderRail } from "./reader-rail";
import { INDEX_SCROLL_ID } from "./work-index-ids";

let scroll: HTMLElement;
let title: HTMLElement;

function stubMatchMedia(reduced: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduced && query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

beforeEach(() => {
  stubMatchMedia(false);

  scroll = document.createElement("div");
  scroll.id = READER_SCROLL_ID;
  Object.defineProperty(scroll, "clientHeight", {
    configurable: true,
    value: 600,
  });
  Object.defineProperty(scroll, "scrollHeight", {
    configurable: true,
    value: 5000,
  });
  scroll.scrollTo = vi.fn();

  title = document.createElement("h1");
  title.id = DRAWER_TITLE_ID;
  title.tabIndex = -1;

  document.body.append(scroll, title);
});

afterEach(() => {
  vi.unstubAllGlobals();
  scroll.remove();
  title.remove();
});

/** The reach-to-top control is quiet until scrolled more than one screen. */
async function scrollPastOneScreen() {
  scroll.scrollTop = 601;
  fireEvent.scroll(scroll);

  await waitFor(() =>
    expect(screen.getByLabelText("Back to top")).not.toHaveAttribute("inert"),
  );
}

describe('where "↑ Top" shows (pf-3x9.169)', () => {
  const read = (file: string) =>
    readFileSync(join(process.cwd(), "src", file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\s+/g, " ");
  const globals = read("app/globals.css");
  const reader = read("components/work/reader.css");
  const index = read("components/work/work-index.css");

  it("is every width but the phone layout's, by one switch", () => {
    const uses = globals.match(/--wd-rail-display: \w+;/g);
    expect(uses).toEqual([
      "--wd-rail-display: flex;",
      "--wd-rail-display: none;",
    ]);
    // Off in the block that puts the nav at the foot, upright or on its side.
    expect(globals).toContain(
      `@media ${mq.phoneNav} { :root { --wd-rail-display: none;`,
    );
  });

  it("has no second condition of its own in either stylesheet", () => {
    expect(reader).toContain("display: var(--wd-rail-display);");
    for (const css of [reader, index]) {
      const rules = css.match(/[^{}]*\.wd-rail(?!-)[^{}]*\{[^}]*\}/g) ?? [];
      expect(rules).toHaveLength(1);
      expect(rules[0]).not.toMatch(/display: (none|flex)/);
      expect(css).not.toMatch(/@container [^{]*\{ [^}]*\.wd-rail/);
    }
  });

  it("gives a finger 44px on the glass and no hover to get stuck", () => {
    expect(reader).toMatch(
      /\.wd-rail-top::after \{ --target: max\(100%, 44px \/ var\(--fit\)\);/,
    );
    expect(reader).toContain(
      "@media (hover: hover) and (pointer: fine) { .wd-rail-top:hover {",
    );
    expect(reader.match(/\.wd-rail-top:hover/g)).toHaveLength(1);
  });
});

describe("ReaderRail", () => {
  it("stacks above the figures", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "reader.css"),
      "utf8",
    );

    // The xl rail is the only desktop rail; the drawer layer scales it by --fit.
    expect(css).toMatch(/\.wd-rail \{[^}]*position: absolute;[^}]*z-index: 1;/);
  });

  it("keeps only the reach-to-top control in the rail", () => {
    render(<ReaderRail />);

    // The way back is the shared Breadcrumb above the article now.
    expect(screen.queryByRole("link", { name: "Work" })).toBeNull();
    expect(screen.getByLabelText("Back to top")).toHaveClass("wd-rail-top");
  });

  it("hides Back to top until the reader is a screen down", async () => {
    render(<ReaderRail />);

    expect(screen.getByLabelText("Back to top")).toHaveAttribute("inert");

    await scrollPastOneScreen();
  });

  it("tweens to the top, then focuses the title", async () => {
    render(<ReaderRail />);

    await scrollPastOneScreen();
    fireEvent.click(screen.getByLabelText("Back to top"));

    await waitFor(() => expect(scroll.scrollTop).toBe(0), { timeout: 2000 });
    expect(scroll.scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(title);
  });

  it("jumps to the top under reduced motion", async () => {
    stubMatchMedia(true);
    render(<ReaderRail />);

    await scrollPastOneScreen();
    fireEvent.click(screen.getByLabelText("Back to top"));

    expect(scroll.scrollTop).toBe(0);
  });
});

describe("ReaderMobileActions", () => {
  it("keeps only the thumb-reach Back to top button", () => {
    render(<ReaderMobileActions />);

    expect(screen.getByLabelText("Back to top")).toHaveClass(
      "wd-reader-action",
    );
    expect(screen.queryByLabelText("Back to work")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("scrolls to the top and focuses the title", async () => {
    render(<ReaderMobileActions />);

    await scrollPastOneScreen();
    fireEvent.click(screen.getByLabelText("Back to top"));

    await waitFor(() => expect(scroll.scrollTop).toBe(0), { timeout: 2000 });
    expect(scroll.scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(title);
  });
});

describe("IndexRail", () => {
  it("scrolls the index panel and focuses its title", async () => {
    const indexScroll = document.createElement("div");
    indexScroll.id = INDEX_SCROLL_ID;
    Object.defineProperty(indexScroll, "clientHeight", {
      configurable: true,
      value: 600,
    });
    Object.defineProperty(indexScroll, "scrollHeight", {
      configurable: true,
      value: 5000,
    });
    indexScroll.scrollTo = vi.fn();
    document.body.append(indexScroll);

    render(<IndexRail />);
    const button = screen.getByLabelText("Back to top");
    expect(button).toHaveAttribute("inert");

    indexScroll.scrollTop = 601;
    fireEvent.scroll(indexScroll);
    await waitFor(() => expect(button).not.toHaveAttribute("inert"));

    fireEvent.click(button);
    await waitFor(() => expect(indexScroll.scrollTop).toBe(0), {
      timeout: 2000,
    });
    expect(scroll.scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(title);

    indexScroll.remove();
  });
});
