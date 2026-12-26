import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { HomeNav } from "./home-nav";

const mocks = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}));

beforeEach(() => {
  mocks.pathname = "/";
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

function renderNav() {
  return render(
    <ThemeProvider>
      <HomeNav />
    </ThemeProvider>,
  );
}

describe("HomeNav", () => {
  it("links the logo home", () => {
    renderNav();

    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("lets the orb's eyes follow a fine pointer", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(hover: hover) and (pointer: fine)",
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    renderNav();

    const logo = screen.getByRole("link", { name: "Home" });
    const orb = logo.firstElementChild as HTMLElement;

    orb.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 100,
        width: 36,
        height: 36,
        right: 136,
        bottom: 136,
        x: 100,
        y: 100,
        toJSON: () => ({}),
      }) as DOMRect;

    // 42px right of the 36px head's centre, with the default 60px reach and
    // full strength: the eyes travel 70% of their 4.5px range.
    fireEvent.pointerMove(window, {
      clientX: 160,
      clientY: 118,
      pointerType: "mouse",
    });

    const eyes = orb.firstElementChild as HTMLElement;

    await waitFor(() => {
      expect(eyes.style.transform).toMatch(/translate3d\(3\.1[0-9]*px/);
    });
  });

  it("gives the orb a Home tooltip outside the accessibility tree", () => {
    renderNav();

    const logo = screen.getByRole("link", { name: "Home" });
    const tooltip = logo.querySelector(".nav-tooltip");

    // The accessible name stays the short "Home"; the tooltip is the visible
    // label, so a screen reader must not hear it twice.
    expect(tooltip).toHaveTextContent("Home");
    expect(tooltip).toHaveAttribute("aria-hidden", "true");
    expect(logo).toHaveAccessibleName("Home");
  });

  it("links Work to the work sheet", () => {
    renderNav();

    expect(screen.getByRole("link", { name: "Work" })).toHaveAttribute(
      "href",
      "/work",
    );
  });

  it("links Play and About to their sections", () => {
    renderNav();

    for (const [name, href] of [
      ["Play", "/play"],
      ["About", "/about"],
    ] as const) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    }
  });

  it("does not link the unfinished design system from the nav", () => {
    renderNav();

    expect(
      screen.queryByRole("link", { name: "Design system" }),
    ).not.toBeInTheDocument();
  });

  it("keeps a label on one line and exposes its full text", () => {
    renderNav();

    for (const [role, name] of [
      ["link", "Work"],
      ["link", "Play"],
      ["link", "About"],
    ] as const) {
      const control = screen.getByRole(role, { name });

      // No wrap out of the 32px item, and a label that can give way with an
      // ellipsis instead of widening the bar; the name is still the whole
      // string for assistive tech. A label that fits carries no clip, so its
      // resting pixels do not change either.
      expect(control).toHaveClass("min-w-0", "whitespace-nowrap");
      expect(control).toHaveAttribute("aria-label", name);
      expect(control).not.toHaveClass("overflow-hidden");
    }
  });

  it("gives the labels and the orb a 44px hit area", () => {
    renderNav();
    // 6px of the bar's padding on each edge: the 32px label becomes 44,
    // and the 36px orb 44 too. The pseudo-elements are transparent, so the
    // resting boxes, the capsule and the nav's look are untouched — and every
    // pointer gets them, not only a coarse one.
    const css = readFileSync(
      join(process.cwd(), "src", "components", "home", "nav-items.css"),
      "utf8",
    );

    expect(css).toMatch(/\.nav-item::before \{[^}]*inset: -6px 0;/);
    expect(css).toMatch(/\.nav-logo::before \{[^}]*inset: -4px;/);
    expect(css).not.toMatch(/@media \(pointer: coarse\)/);
    expect(screen.getByRole("link", { name: "Home" })).toHaveClass("nav-logo");
  });

  it("marks Work current only on the work route", () => {
    const home = renderNav();
    const work = () => screen.getByRole("link", { name: "Work" });

    // On the homepage the item must not wear the selected capsule; the `aria`
    // state and the resting fill both belong to /work.
    expect(work()).not.toHaveAttribute("aria-current");
    expect(work()).not.toHaveClass("bg-surface-container");
    home.unmount();

    mocks.pathname = "/work";
    renderNav();
    expect(work()).toHaveAttribute("aria-current", "page");
    expect(work()).toHaveClass("bg-surface-container");
  });

  it("keeps Work current inside a study of the work route", () => {
    mocks.pathname = "/work/ai-agents-google";
    renderNav();

    expect(screen.getByRole("link", { name: "Work" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("renders one active capsule that the hover capsule stacks over", () => {
    mocks.pathname = "/play";
    const { container } = renderNav();
    const capsules = container.querySelectorAll(".nav-glide");

    expect(capsules).toHaveLength(2);
    expect(capsules[0]).toHaveClass("nav-glide--current");
    expect(capsules[1]).not.toHaveClass("nav-glide--current");
  });

  it("warms the tooltip group only after the first label has opened", () => {
    vi.useFakeTimers();
    renderNav();

    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(nav).toHaveAttribute("data-tooltip-warm", "false");

    fireEvent.pointerEnter(nav);
    act(() => vi.advanceTimersByTime(299));
    expect(nav).toHaveAttribute("data-tooltip-warm", "false");

    act(() => vi.advanceTimersByTime(1));
    expect(nav).toHaveAttribute("data-tooltip-warm", "true");

    fireEvent.pointerLeave(nav);
    act(() => vi.advanceTimersByTime(300));
    expect(nav).toHaveAttribute("data-tooltip-warm", "false");
    vi.useRealTimers();
  });

  it("drops the tooltip's delay and fade while the group is warm", () => {
    const toggleCss = readFileSync(
      join(process.cwd(), "src", "components", "theme", "theme-toggle.css"),
      "utf8",
    );
    const itemsCss = readFileSync(
      join(process.cwd(), "src", "components", "home", "nav-items.css"),
      "utf8",
    );

    expect(toggleCss).toMatch(
      /\[data-tooltip-warm="true"\] \.segment:hover \.segment-tooltip \{\s*transition-duration: 0s;\s*transition-delay: 0s;/,
    );
    expect(itemsCss).toMatch(
      /\[data-tooltip-warm="true"\] \.nav-logo:hover \.nav-tooltip \{\s*transition-duration: 0s;\s*transition-delay: 0s;/,
    );
  });

  it("times the orb's tooltip entrance and release", () => {
    const itemsCss = readFileSync(
      join(process.cwd(), "src", "components", "home", "nav-items.css"),
      "utf8",
    );

    // The same 160ms entrance after the group's 300ms delay, and the same
    // 100ms release.
    expect(itemsCss).toMatch(
      /\.nav-logo:hover \.nav-tooltip \{[^}]*var\(--duration-short-4\) var\(--ease-emphasized-decelerate\)\s*var\(--duration-medium-5\)/,
    );
    expect(itemsCss).toMatch(
      /\.nav-logo:focus-visible \.nav-tooltip \{[^}]*opacity: 1;/,
    );
  });

  it("ships the neutral 5% hover fill", () => {
    const itemsCss = readFileSync(
      join(process.cwd(), "src", "components", "home", "nav-items.css"),
      "utf8",
    );

    // The chosen hover: the ink at 5% into the container, revealed at the
    // original 0.55 weight. The orb keeps its gradient unfiltered, so it gets
    // no fill of its own.
    const globals = readFileSync(
      join(process.cwd(), "src", "app", "globals.css"),
      "utf8",
    );
    expect(
      globals.match(
        /--nav-hover-fill: color-mix\(\s*in oklab,\s*var\(--on-surface\) 5%,\s*var\(--surface-container\)\s*\);/g,
      ),
    ).toHaveLength(4);
    expect(itemsCss).toMatch(
      /\.nav-glide \{[^}]*background-color: var\(--nav-hover-fill\);/,
    );
    expect(itemsCss).not.toMatch(/\.nav-logo:hover::after/);
  });

  it("bends the orb eyes into the smile instead of crossfading", () => {
    const itemsCss = readFileSync(
      join(process.cwd(), "src", "components", "home", "nav-items.css"),
      "utf8",
    );
    const orbSource = readFileSync(
      join(process.cwd(), "src", "components", "home", "gaze-orb.tsx"),
      "utf8",
    );

    // One element per eye: the bar itself squashes and widens into the dome,
    // so there is no second shape to fade in or out.
    expect(itemsCss).not.toMatch(/\.orb-eye-(open|happy)/);
    expect(orbSource).not.toMatch(/orb-eye-(open|happy)/);
    expect(itemsCss).toMatch(
      /\.nav-logo:hover \.orb-eye \{[^}]*scaleX\(1\.96\)[^}]*scaleY\(0\.5625\)/,
    );
    expect(itemsCss).toMatch(
      /transition:\s*transform var\(--duration-short-9\)[^}]*border-radius var\(--duration-short-9\)/,
    );
  });
});
