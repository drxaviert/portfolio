import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DrawerActionsProvider } from "./drawer-actions";
import { Breadcrumb } from "./breadcrumb";

const exit = vi.fn();
const close = vi.fn();
const stepBack = vi.fn();

/** The first measure is batched into a microtask (resize-step runInitial). */
async function renderBreadcrumb(title?: string) {
  render(
    <DrawerActionsProvider close={close} stepBack={stepBack} exit={exit}>
      <Breadcrumb title={title} />
    </DrawerActionsProvider>,
  );
  await act(async () => {});
}

beforeEach(() => {
  exit.mockReset();
  close.mockReset();
  stepBack.mockReset();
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
  vi.restoreAllMocks();
});

describe("Breadcrumb", () => {
  it("uses a labelled nav landmark with an ordered list", async () => {
    await renderBreadcrumb();

    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(nav.querySelector("ol")).not.toBeNull();
    expect(nav.querySelectorAll("ol > li").length).toBe(3);
  });

  it("index: Home is a link, Work is the current static segment", async () => {
    await renderBreadcrumb();

    const home = screen.getByRole("link", { name: "Home" });
    const work = screen.getByText("Work", {
      selector: ".breadcrumb-item span",
    });

    expect(home).toHaveAttribute("href", "/");
    expect(work).toHaveAttribute("aria-current", "page");
    expect(work.closest("a")).toBeNull();
    expect(screen.queryByRole("link", { name: "Work" })).toBeNull();
  });

  it("titled: a phone keeps one back link on a study and nothing on an index", () => {
    const { rerender } = render(<Breadcrumb title="Linksys" titled />);
    const trail = () => document.querySelector(".wd-breadcrumb");
    expect(trail()).toHaveAttribute("data-phone", "back");
    // The markup is whole at every width (the desktop draws it), so the server
    // can send it before anything knows the width.
    expect(document.querySelectorAll("ol > li").length).toBe(5);
    expect(document.querySelectorAll(".breadcrumb-parent a")).toHaveLength(1);

    rerender(<Breadcrumb section="Play" titled />);
    expect(trail()).toHaveAttribute("data-phone", "none");
    expect(document.querySelector(".breadcrumb-arrow")).toBeNull();

    // The canvas draws no title: its trail is untouched, on a phone too.
    rerender(<Breadcrumb title="Work Playground" />);
    expect(trail()).not.toHaveAttribute("data-phone");
    expect(document.querySelector(".breadcrumb-arrow")).toBeNull();
  });

  it("titled: the phone rules are CSS, and drop what they hide from focus too", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/breadcrumb.css"),
      "utf8",
    );
    // `display: none`, not opacity or a clip: no tab stop, nothing read out.
    expect(css).toMatch(
      /@media \(max-width: 767\.98px\) \{\s*\.wd-breadcrumb\[data-phone="none"\],\s*\.wd-breadcrumb\[data-phone="back"\] \.breadcrumb-item:not\(\.breadcrumb-parent\),\s*\.wd-breadcrumb\[data-phone="back"\] \.breadcrumb-sep \{\s*display: none;/,
    );
    // And the arrow and its words exist below 768 only.
    expect(css).toMatch(
      /\n\.breadcrumb-arrow,\s*\.breadcrumb-back-to \{\s*display: none;/,
    );
  });

  it("titled: the back link is the trail's own section link", () => {
    render(
      <DrawerActionsProvider close={close} stepBack={stepBack} exit={exit}>
        <Breadcrumb section="Play" title="Daily Art" titled />
      </DrawerActionsProvider>,
    );
    // No stylesheet here, so the phone's words are in the name; from 768 the
    // link is "Play" alone.
    const back = screen.getByRole("link", { name: "Back to Play" });
    expect(back).toHaveAttribute("href", "/play");
    expect(back.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    const modified = createEvent.click(back, { ctrlKey: true });
    fireEvent(back, modified);
    expect(modified.defaultPrevented).toBe(false);
    expect(stepBack).not.toHaveBeenCalled();

    fireEvent.click(back);
    expect(stepBack).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it("reader: Home and Work link, the title is the current static segment", async () => {
    await renderBreadcrumb("Systems in motion");

    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Work" })).toHaveAttribute(
      "href",
      "/work",
    );

    const title = screen
      .getByText("Systems in motion", {
        selector: ".breadcrumb-text",
      })
      .closest(".breadcrumb-current")!;
    expect(title).toHaveAttribute("aria-current", "page");
    expect(title.closest("a")).toBeNull();
    expect(title).toHaveAttribute("title", "Systems in motion");
  });

  it("runs the drawer actions for plain clicks only", async () => {
    await renderBreadcrumb("Systems in motion");
    const home = screen.getByRole("link", { name: "Home" });
    const work = screen.getByRole("link", { name: "Work" });

    fireEvent.click(work);
    expect(stepBack).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();

    const modified = new MouseEvent("click", { bubbles: true, metaKey: true });
    work.dispatchEvent(modified);
    expect(modified.defaultPrevented).toBe(false);

    fireEvent.click(home);
    expect(close).toHaveBeenCalledTimes(1);
    expect(stepBack).toHaveBeenCalledTimes(1);
  });

  it("index: Home runs the drawer's exit, not close", async () => {
    await renderBreadcrumb();

    fireEvent.click(screen.getByRole("link", { name: "Home" }));

    expect(exit).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it("shares the nav item classes and the Glide layer", async () => {
    await renderBreadcrumb("Systems in motion");
    const home = screen.getByRole("link", { name: "Home" });

    for (const token of [
      "nav-item",
      "h-8",
      "px-2",
      "rounded-md",
      "text-base",
      "leading-5",
      "font-medium",
      "focus-visible:outline-primary",
    ]) {
      expect(home).toHaveClass(token);
    }

    expect(document.querySelector(".nav-glide")).not.toBeNull();
  });

  it("shows the capsule on a fine pointer and not on touch", async () => {
    await renderBreadcrumb("Systems in motion");
    const home = screen.getByRole("link", { name: "Home" });
    const work = screen.getByRole("link", { name: "Work" });

    Object.defineProperty(home, "offsetWidth", { value: 40 });
    Object.defineProperty(home, "offsetLeft", { value: 0 });
    Object.defineProperty(work, "offsetWidth", { value: 40 });
    Object.defineProperty(work, "offsetLeft", { value: 56 });

    fireEvent.pointerEnter(home, { pointerType: "touch" });
    expect(document.querySelector(".nav-glide")).not.toHaveAttribute(
      "data-visible",
    );

    fireEvent.pointerEnter(home, { pointerType: "mouse" });
    expect(document.querySelector(".nav-glide")).toHaveAttribute(
      "data-visible",
    );

    fireEvent.pointerEnter(work, { pointerType: "mouse" });
    expect(document.querySelector(".nav-glide")).toHaveAttribute(
      "data-visible",
    );
  });

  it("keeps the current segment at the nav's weight, marked by an underline", async () => {
    await renderBreadcrumb("Systems in motion");

    const title = screen
      .getByText("Systems in motion", {
        selector: ".breadcrumb-text",
      })
      .closest(".breadcrumb-current")!;
    const home = screen.getByRole("link", { name: "Home" });

    // The current crumb is not a tab, but it carries no extra weight either:
    // it stays at the nav's `font-medium` (500) and breadcrumb.css underlines
    // it. The links keep the nav weight and stay un-underlined.
    expect(title).toHaveClass("font-medium");
    expect(title).not.toHaveClass("font-semibold");
    expect(title).not.toHaveClass("font-bold");
    expect(home).toHaveClass("font-medium");
    expect(home).toHaveClass("no-underline");
    expect(home).not.toHaveClass("font-semibold");
  });

  it("underlines only the current segment, at 1px and 4px offset", async () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "breadcrumb.css"),
      "utf8",
    );

    const rule = css.match(
      /\.breadcrumb-list \[aria-current="page"\] \{[^}]*\}/,
    )?.[0];

    expect(rule).toBeDefined();
    expect(rule).toMatch(/text-decoration-line: underline;/);
    expect(rule).toMatch(/text-decoration-thickness: 1px;/);
    expect(rule).toMatch(/text-underline-offset: 4px;/);
    expect(rule).toMatch(/text-decoration-skip-ink: auto;/);
    expect(rule).toMatch(/text-decoration-color: currentColor;/);
  });

  it("documents the 240px title clip and the separator token", async () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "breadcrumb.css"),
      "utf8",
    );

    // 240px, or less when the row has less room (a phone, pf-h2p.32).
    expect(css).toMatch(
      /\.breadcrumb-current \{[^}]*max-width: min\(240px, 100%\);/,
    );
    expect(css).toMatch(/\.breadcrumb-item:last-child \{[^}]*min-width: 0;/);
    expect(css).toMatch(
      /\.breadcrumb-sep \{[^}]*color: var\(--on-surface-variant\);[^}]*font-size: var\(--text-base\);[^}]*font-weight: 400;/,
    );
  });

  it("marks only an overflowing title and gives it one hidden ticker copy", async () => {
    const widths = { text: 100, clip: 224 };
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
      function (this: HTMLElement) {
        if (this.classList.contains("breadcrumb-text")) return widths.text;
        return this.classList.contains("breadcrumb-clip") ? widths.clip : 0;
      },
    );

    await renderBreadcrumb("Systems in motion");
    const title = screen
      .getByText("Systems in motion", { selector: ".breadcrumb-text" })
      .closest(".breadcrumb-current") as HTMLElement;
    expect(title).not.toHaveAttribute("data-overflow");
    expect(title.querySelectorAll(".breadcrumb-text")).toHaveLength(1);
    cleanup();

    widths.text = 344;
    await renderBreadcrumb("Tribeca Film Festival | December");
    const copies = screen.getAllByText("Tribeca Film Festival | December", {
      selector: ".breadcrumb-text",
    });
    const long = copies[0].closest(".breadcrumb-current") as HTMLElement;
    expect(long).toHaveAttribute("data-overflow", "true");
    // The ticker's second copy is hidden from assistive tech: read once.
    expect(copies).toHaveLength(2);
    expect(copies[1]).toHaveAttribute("aria-hidden", "true");
  });

  it("loops by the fractional unscaled width and marks the title measured", async () => {
    // offsetWidth is rounded (and the drawer scales its parent); the computed
    // width is the fractional layout width the loop must use.
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(344);
    vi.spyOn(window, "getComputedStyle").mockImplementation(
      (el: Element) =>
        ({
          width: el.classList.contains("breadcrumb-text") ? "343.6px" : "224px",
        }) as CSSStyleDeclaration,
    );
    const animate = vi.fn(() => ({
      play: vi.fn(),
      pause: vi.fn(),
      cancel: vi.fn(),
    }));
    Object.defineProperty(HTMLElement.prototype, "animate", {
      value: animate,
      configurable: true,
    });

    await renderBreadcrumb("Tribeca Film Festival | December");
    const title = screen
      .getAllByText("Tribeca Film Festival | December", {
        selector: ".breadcrumb-text",
      })[0]
      .closest(".breadcrumb-current") as HTMLElement;

    expect(title).toHaveAttribute("data-measured", "true");
    const calls = animate.mock.calls as unknown as [{ transform: string }[]][];
    expect(calls[0][0][1].transform).toBe("translateX(-375.6px)");
    Reflect.deleteProperty(HTMLElement.prototype, "animate");
  });

  it("fades an overflowing title from first paint with CSS alone", async () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/ticker.css"),
      "utf8",
    );
    const block = css.slice(css.indexOf("@supports (animation-timeline"));

    expect(block).toContain(".wd-ticker:not([data-measured]) .wd-ticker-clip");
    expect(block).toContain("mask-image: linear-gradient(");
    expect(block).toContain("animation-timeline: scroll(self inline);");
    expect(css).toContain("@keyframes wd-ticker-overflow-fade");
  });

  it("shows a long title whole under reduced motion, wrapped and unclipped", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/breadcrumb.css"),
      "utf8",
    );
    const reduced = css.slice(
      css.indexOf("@media (prefers-reduced-motion: reduce)"),
    );

    expect(reduced).toMatch(/\.breadcrumb-list \{[^}]*flex-wrap: wrap;/);
    expect(reduced).toMatch(
      /\.breadcrumb-current \{[^}]*max-width: 100%;[^}]*white-space: normal;/,
    );
    expect(reduced).toMatch(/\.breadcrumb-clip \{[^}]*overflow: visible;/);
  });
});
