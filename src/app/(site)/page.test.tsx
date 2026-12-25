import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { listWork } from "@/lib/work";
import Page from "./page";
import SiteLayout from "./layout";
import { ART_DATA_VERSION, getTodaysArt } from "@/lib/daily-art";

vi.mock("@/lib/daily-art", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/daily-art")>();

  return {
    ...actual,
    getTodaysArt: vi.fn(async () => actual.fallbackArt("2026-11-25")),
  };
});

async function renderPage() {
  const page = await SiteLayout({ children: <Page /> });

  return render(<ThemeProvider>{page}</ThemeProvider>);
}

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

/**
 * The page mounts the carousel in both orientations and css shows one (jsdom
 * has no css), so a test names the one it drives.
 */
function region(orientation: "horizontal" | "vertical"): HTMLElement {
  const found = screen
    .getAllByRole("region", { name: "Selected work" })
    .find((el) => el.dataset.orientation === orientation);
  if (!found) throw new Error(`no ${orientation} carousel`);
  return found;
}

describe("home page", () => {
  it("renders the promoted prototype layout", async () => {
    await renderPage();

    expect(vi.mocked(getTodaysArt)).toHaveBeenCalledWith(ART_DATA_VERSION);

    // Below md the stacked card and from md the carousel card both render
    // (CSS picks one), so the featured study appears twice in the markup.
    const cards = screen.getAllByRole("link", {
      name: "AI Agents | Google",
    });
    expect(cards.length).toBeGreaterThan(0);
    for (const link of cards) {
      expect(link).toHaveAttribute("href", "/work/ai-agents-google");
    }
    // The nav itself is one element in the root layout; the page reserves its
    // slot and nothing else.
    expect(document.querySelector("[data-nav-slot]")).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Primary" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Play Door to the Cosmos" }),
    ).toBeInTheDocument();
    // The home card receives a non-empty synopsis prop from the server entry.
    expect(
      screen.getAllByText(
        "A bundled stand-in while the Metropolitan Museum of Art is unavailable.",
      ).length,
    ).toBeGreaterThan(0);
  });

  it("mounts the edge blur bands from the site layout", async () => {
    const { container } = await renderPage();

    // The bands mount in the site layout (app/(site)/layout.tsx), so they
    // outlive the route flip of a drawer open or close. One stack per edge: the
    // listening ramp interpolates its radius and height directly.
    expect(container.querySelectorAll(".wd-edge-blur")).toHaveLength(2);
    expect(container.querySelector(".wd-edge-blur--top")).not.toBeNull();
    expect(container.querySelector(".wd-edge-blur--bottom")).not.toBeNull();
  });

  it("still steps with the arrow keys", async () => {
    await renderPage();

    const carousel = region("horizontal");
    const slides = carousel.querySelectorAll(".car-slide:not([data-ghost])");
    const front = () =>
      carousel
        .querySelector('[data-slot="0"] .car-host')
        ?.getAttribute("aria-label");

    // Every visible study but the two drawer-only ones; the carousel wraps, so
    // no placeholder closes the row.
    const titles = Array.from(slides, (s) =>
      s.getAttribute("aria-label")?.replace(/^\d+ of \d+: /, ""),
    );
    expect(titles).not.toContain("Work Playground");
    expect(titles).not.toContain("Personal");
    expect(slides).toHaveLength(listWork().length - 2);
    const at = (t: string) => titles.indexOf(t);
    expect(at("NIOD | Deciem")).toBeGreaterThan(-1);
    expect(at("NIOD | Deciem")).toBeLessThan(at("Cash Flow | Cash App"));
    expect(at("Cash Flow | Cash App")).toBeLessThan(at("Urban Decay"));
    expect(front()).toBe("AI Agents | Google");

    fireEvent.keyDown(carousel, { key: "ArrowRight" });
    expect(front()).toBe("Klaris");

    fireEvent.keyDown(carousel, { key: "ArrowLeft" });
    expect(front()).toBe("AI Agents | Google");
  });

  it("mounts the vertical stack for phones as the same carousel", async () => {
    await renderPage();

    const stack = region("vertical");
    // Three visible slots, none of them decorative: the static stack is gone.
    const visible = Array.from(
      stack.querySelectorAll<HTMLElement>(".car-slide:not([data-ghost])"),
    ).filter((slide) => Number(slide.dataset.slot) < 3);
    expect(visible).toHaveLength(3);
    expect(stack.className).toContain("md:hidden");
    expect(region("horizontal").className).toContain("hidden md:block");
    expect(
      document.querySelectorAll('[aria-hidden="true"].ring-host'),
    ).toHaveLength(0);

    // The small cards step the stack, so they are buttons; the main one links.
    const [main, ...small] = visible.sort(
      (a, b) => Number(a.dataset.slot) - Number(b.dataset.slot),
    );
    expect(main.querySelector(".car-host")).toHaveAttribute("href");
    expect(main.querySelector(".car-host")).not.toHaveAttribute("role");
    for (const slide of small) {
      const host = slide.querySelector(".car-host")!;
      expect(host).toHaveAttribute("role", "button");
      expect(host.getAttribute("aria-label")).toMatch(/^Show /);
    }

    fireEvent.keyDown(stack, { key: "ArrowUp" });
    expect(
      stack.querySelector('[data-slot="0"] .car-host')?.getAttribute("href"),
    ).not.toBe(main.querySelector(".car-host")?.getAttribute("href"));
  });

  it("does not render dev-only tools", async () => {
    await renderPage();

    expect(
      screen.queryByLabelText("Horizon glow tuner"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("radiogroup", { name: "Preview phase" }),
    ).not.toBeInTheDocument();
  });

  it("gives the carousel's four visible cards the entrance as items 3-6", async () => {
    await renderPage();

    const carousel = region("horizontal");
    const slides = Array.from(
      carousel.querySelectorAll<HTMLElement>(".car-slide:not([data-ghost])"),
    );
    const itemAt = (slot: number) =>
      slides
        .find((slide) => slide.dataset.slot === String(slot))
        ?.querySelector<HTMLElement>("[data-entrance-item]")?.dataset
        .entranceItem;

    expect([0, 1, 2, 3].map(itemAt)).toEqual(["3", "4", "5", "6"]);
    for (const slide of slides.filter((s) => Number(s.dataset.slot) >= 4)) {
      expect(slide.querySelector("[data-entrance-item]")).toBeNull();
    }
    // The row and the slides themselves never animate: only the card inside.
    expect(carousel.querySelector(".car-row")?.closest(".entrance-cell")).toBe(
      null,
    );
    for (const cell of carousel.querySelectorAll(".entrance-cell")) {
      expect(cell.getAttribute("data-entrance-row")).toBe("2");
      expect(cell.parentElement).toHaveClass("car-frame");
    }
  });
});
