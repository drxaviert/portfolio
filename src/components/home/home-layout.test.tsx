import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CarouselItem } from "./carousel/home-carousel";
import { EMPTY_WORK_LABEL } from "./empty-work";
import { HomeLayout } from "./home-layout";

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

describe("HomeLayout", () => {
  it("renders one empty state and no band when there are no studies", () => {
    const { container } = render(<HomeLayout items={[]} />);

    // One line, in the band's place: no stand-in card and no empty column.
    expect(screen.getAllByText(EMPTY_WORK_LABEL)).toHaveLength(1);
    expect(container.querySelector(".car-row")).toBeNull();
    expect(container.querySelector(".car-title")).toBeNull();
    expect(
      screen.queryByRole("region", { name: "Selected work" }),
    ).not.toBeInTheDocument();
  });

  // pf-h2p.81: the column is centred, so a first paint that came before the nav
  // slot's markup drew it 38px low.
  it("holds the column's whole height from its first tag", () => {
    const item = { slug: "a", title: "A" } as CarouselItem;
    const column = (items: CarouselItem[]) => {
      const { container, unmount } = render(<HomeLayout items={items} />);
      const { className } = container
        .querySelector("[data-nav-slot]")!
        .closest(".my-auto")!;
      unmount();
      return className;
    };

    expect(column([item])).toContain("min-h-(--home-column-h)");
    // One line instead of the cards is shorter than that on a phone.
    expect(column([])).not.toContain("--home-column-h");
  });

  it("places the frame hairlines by the frame's own custom properties", () => {
    const { container } = render(<HomeLayout items={[]} />);
    const vertical = container.querySelector<HTMLElement>(
      '[data-frame-line="v"]',
    );
    const horizontals = container.querySelectorAll<HTMLElement>(
      '[data-frame-line="h"]',
    );

    // The verticals keep main's full-viewport length; only their x position
    // follows the composition. The horizontals sit on the box's top and last
    // pixel, so the verticals cross them at the frame corners.
    expect(vertical?.style.getPropertyValue("top")).toBe(
      "var(--frame-line-v-top)",
    );
    expect(vertical?.style.getPropertyValue("height")).toBe(
      "var(--frame-line-v-height)",
    );
    expect(horizontals[0]?.style.getPropertyValue("top")).toBe(
      "var(--frame-line-top)",
    );
    expect(horizontals[1]?.style.getPropertyValue("top")).toBe(
      "calc(var(--frame-line-top) + var(--frame-line-height) - 1px)",
    );

    const globals = readFileSync(
      join(process.cwd(), "src", "app", "globals.css"),
      "utf8",
    );
    const desktop = globals.slice(globals.indexOf("@media (min-width: 768px)"));

    // The verticals span the viewport, or the whole frame once the floor
    // makes it taller. Every frame is zoomed by its own --home-fit.
    expect(globals).toMatch(/--fit:\s*1;/);
    expect(globals).toMatch(/--home-fit:\s*1;/);
    expect(globals).toMatch(
      /--frame-line-v-height:\s*max\(100%,\s*calc\(100dvh \/ var\(--home-fit\)\)\)/,
    );
    expect(globals).toMatch(
      /--frame-line-v-top:\s*calc\(\(100% - var\(--frame-line-v-height\)\) \/ 2\)/,
    );
    expect(desktop).toMatch(
      /\[data-home-frame\]\s*\{[^}]*zoom:\s*var\(--home-fit\);/,
    );
  });

  it("floors the --fit at one --fit-min token (pf-5lp.33, pf-5lp.34)", () => {
    const globals = readFileSync(
      join(process.cwd(), "src", "app", "globals.css"),
      "utf8",
    );

    // One token, declared once; --fit reads it here and every home frame's
    // --home-fit reads it from the generated frame set (home-frames.test.ts).
    expect(globals.match(/--fit-min:\s*0\.89;/g)).toHaveLength(1);
    expect(globals).toMatch(/--fit:\s*max\(\s*var\(--fit-min\),\s*min\(/);
  });

  it("keeps the now-playing card in the top band at every width", () => {
    render(<HomeLayout items={[]} />);

    const player = screen.getByRole("group", { name: "Now playing" });

    // The breakpoints resize the one card through --card-w/--card-h (160 /
    // 220 / 275x276); none of them swaps the slot to the tracker.
    expect(player).toHaveClass("h-(--card-h)", "w-(--card-w)");
    expect(
      screen.queryByRole("img", { name: /Contribution tracker/ }),
    ).not.toBeInTheDocument();
  });

  it("renders a supplied Play card slot instead of the empty shell", () => {
    render(
      <HomeLayout
        items={[]}
        playCard={<div data-testid="play-card-slot">Daily painting</div>}
      />,
    );

    expect(screen.getByTestId("play-card-slot")).toBeInTheDocument();
  });
});
