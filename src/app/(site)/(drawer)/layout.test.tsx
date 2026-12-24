import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import SiteLayout from "../layout";
import Home from "../page";
import DrawerLayout from "./layout";

vi.mock("next/navigation", () => ({
  usePathname: () => "/work/ai-agents-google",
  useRouter: () => ({
    back: vi.fn(),
    replace: vi.fn(),
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

vi.mock("@/lib/daily-art", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/daily-art")>();

  return {
    ...actual,
    getTodaysArt: vi.fn(async () => actual.fallbackArt("2026-11-25")),
  };
});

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

describe("work layout", () => {
  it("keeps the homepage's edge blur mounted under the drawer", async () => {
    const layout = await SiteLayout({
      children: (
        <DrawerLayout>
          <p>study</p>
        </DrawerLayout>
      ),
    });
    const { container } = render(<ThemeProvider>{layout}</ThemeProvider>);

    // The bands live in the site layout so a close never pops them in: a
    // direct load of a study has them under the drawer, as `/` does.
    expect(screen.getByText("study")).toBeInTheDocument();
    expect(container.querySelectorAll(".wd-edge-blur")).toHaveLength(2);
  });
});

describe("shared HomeScreen", () => {
  it("keeps one HomeScreen instance across / and /work", async () => {
    const home = await SiteLayout({ children: <Home /> });
    const { container, rerender } = render(
      <ThemeProvider>{home}</ThemeProvider>,
    );
    const main = container.querySelector("main[data-entrance-shipped]");

    expect(main).not.toBeNull();
    expect(container.querySelector(".wd-edge-blur")).not.toBeNull();

    const work = await SiteLayout({
      children: (
        <DrawerLayout>
          <p>study</p>
        </DrawerLayout>
      ),
    });
    rerender(<ThemeProvider>{work}</ThemeProvider>);

    // Same node, not a second copy: the card, carousel and player keep their
    // state through the drawer instead of remounting.
    expect(screen.getByText("study")).toBeInTheDocument();
    expect(
      container.querySelectorAll("main[data-entrance-shipped]"),
    ).toHaveLength(1);
    expect(container.querySelector("main[data-entrance-shipped]")).toBe(main);
    expect(container.querySelectorAll(".wd-edge-blur")).toHaveLength(2);

    rerender(<ThemeProvider>{home}</ThemeProvider>);

    expect(container.querySelector("main[data-entrance-shipped]")).toBe(main);
  });
});

describe("work layout ownership", () => {
  it("leaves the homepage to the site layout so it never remounts", () => {
    const { container } = render(
      <ThemeProvider>
        <DrawerLayout>
          <p>study</p>
        </DrawerLayout>
      </ThemeProvider>,
    );

    // The card, carousel and player belong to the (site) layout's one
    // HomeScreen; a second copy here would remount them on every navigation.
    expect(screen.getByText("study")).toBeInTheDocument();
    expect(container.querySelector(".art-card")).toBeNull();
  });
});
