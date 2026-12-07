import {
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { listWork } from "@/lib/work";
import { DrawerActionsProvider } from "./drawer-actions";
import { WorkIndex } from "./work-index";

const works = listWork();

function renderIndex(exit = vi.fn(), close = vi.fn()) {
  render(
    <ThemeProvider>
      <DrawerActionsProvider close={close} stepBack={vi.fn()} exit={exit}>
        <WorkIndex works={works} />
      </DrawerActionsProvider>
    </ThemeProvider>,
  );

  return { exit, close };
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

describe("work index breadcrumb", () => {
  it("renders Home / Work at the top of the list", () => {
    renderIndex();

    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    const home = screen.getByRole("link", { name: "Home" });
    const work = screen.getByText("Work", {
      selector: ".breadcrumb-item span",
    });

    expect(nav).toBeInTheDocument();
    expect(nav.querySelector("ol")).not.toBeNull();
    expect(home).toHaveAttribute("href", "/");
    expect(home).toHaveClass("nav-item");
    expect(work).toHaveAttribute("aria-current", "page");
    expect(work.closest("a")).toBeNull();
    expect(home.closest(".wd-work-column")).not.toBeNull();
    expect(home.closest(".wd-work-list")).toBeNull();
    expect(document.querySelector(".nav-glide")).not.toBeNull();

    // Above the rows, so it is the list's first entrance beat and its first
    // focusable.
    const rows = document.querySelector(".wd-work-list");
    expect(
      home.compareDocumentPosition(rows!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("closes through the drawer's exit, not by routing", async () => {
    const user = userEvent.setup();
    const { exit, close } = renderIndex();

    await user.click(screen.getByRole("link", { name: "Home" }));

    // `exit` is Esc's gesture: the same lifecycle and burst guards. A plain
    // click must not also follow the fallback href.
    expect(exit).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it("leaves a modified click to the browser", () => {
    const { exit } = renderIndex();
    const home = screen.getByRole("link", { name: "Home" });
    const modified = createEvent.click(home, { metaKey: true });
    fireEvent(home, modified);

    expect(modified.defaultPrevented).toBe(false);
    expect(exit).not.toHaveBeenCalled();
  });

  it("is the panel's first Tab stop and opens with Enter", async () => {
    const user = userEvent.setup();
    const { exit } = renderIndex();

    await user.tab();
    expect(screen.getByRole("link", { name: "Home" })).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("keeps the nav item spec, the glide layer and the Soft-focus entrance", () => {
    renderIndex();

    const home = screen.getByRole("link", { name: "Home" });
    const list = readFileSync(
      join(process.cwd(), "src", "components", "work", "work-list.css"),
      "utf8",
    )
      .replace(/\s+/g, " ")
      .replace(/\( /g, "(")
      .replace(/ \)/g, ")");

    // The exact nav item geometry and type; the shared class is the contract.
    for (const token of [
      "nav-item",
      "h-8",
      "px-2",
      "rounded-md",
      "text-base",
      "leading-5",
      "font-medium",
    ]) {
      expect(home).toHaveClass(token);
    }
    expect(home).toHaveClass("focus-visible:outline-primary");
    expect(document.querySelector(".nav-glide")).not.toBeNull();
    expect(list).toMatch(
      /:is\(\.wd-work-column, \.about-entrance\)\[data-work-anim="on"\]\s*:is\(\.wd-breadcrumb, \.wd-work-pill, \.wd-work-row-item\[data-work-enter\], \.wd-section-copy\[data-work-enter\], .*?\) \{\s*animation:\s*wd-enter-fade/,
    );
  });
});

describe("work index filter pills", () => {
  const mount = () =>
    render(
      <ThemeProvider>
        <DrawerActionsProvider
          close={vi.fn()}
          stepBack={vi.fn()}
          exit={vi.fn()}
        >
          <WorkIndex works={works} />
        </DrawerActionsProvider>
      </ThemeProvider>,
    );
  const rowsOf = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLAnchorElement>(".wd-work-row")].map(
      (row) => row.getAttribute("href"),
    );
  const expected = (tag: string) =>
    works.filter((w) => w.tags.includes(tag)).map((w) => `/work/${w.slug}`);

  it("lists All, Curated, Web, Motion/3D in order, with All selected", () => {
    mount();
    const pills = within(
      screen.getByRole("group", { name: "Filter work" }),
    ).getAllByRole("button");

    expect(pills.map((p) => p.textContent)).toEqual([
      "All",
      "Curated",
      "Web",
      "Motion/3D",
    ]);
    expect(pills.map((p) => p.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);
  });

  it("shows each study under the pills it is tagged with", async () => {
    const user = userEvent.setup();
    const { container } = mount();

    expect(rowsOf(container)).toHaveLength(works.length);

    for (const name of ["Curated", "Web", "Motion/3D"]) {
      await user.click(screen.getByRole("button", { name }));
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      // Leaving rows stay mounted and inert while they rise and fade.
      await waitFor(() => expect(rowsOf(container)).toEqual(expected(name)));
    }

    // Work Playground is Curated and Web, and no longer Motion/3D.
    expect(rowsOf(container)).not.toContain("/work/work-playground");
    expect(expected("Curated")).toEqual(["/work/work-playground"]);
    expect(expected("Web")).toEqual(["/work/work-playground"]);

    await user.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => expect(rowsOf(container)).toHaveLength(works.length));
  });
});

describe("work index filter motion", () => {
  const mount = () =>
    render(
      <ThemeProvider>
        <DrawerActionsProvider
          close={vi.fn()}
          stepBack={vi.fn()}
          exit={vi.fn()}
        >
          <WorkIndex works={works} />
        </DrawerActionsProvider>
      </ThemeProvider>,
    );
  const items = (container: HTMLElement) => [
    ...container.querySelectorAll<HTMLElement>(".wd-work-row-item"),
  ];
  const kindOf = (container: HTMLElement, kind: string) =>
    items(container).filter((item) => item.dataset.workFilter === kind);
  const click = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));

  it("animates arrivals on a mixed swap, overlapping the exit", async () => {
    const { container } = mount();

    click("Curated");
    await waitFor(() => expect(items(container)).toHaveLength(1));
    await waitFor(() => expect(kindOf(container, "out")).toHaveLength(0));

    click("Motion/3D");

    // Work Playground leaves while every Motion/3D study arrives beside it.
    const leaving = kindOf(container, "out");
    const arriving = kindOf(container, "in");
    expect(leaving).toHaveLength(1);
    expect(leaving[0]).toHaveAttribute("inert");
    expect(arriving).toHaveLength(works.length - 1);
    // They start 40% into the exit, not after it.
    const lead = parseFloat(
      arriving[0].style.getPropertyValue("--work-filter-lead"),
    );
    expect(lead).toBeGreaterThan(100);
    expect(lead).toBeLessThan(260);

    // Once the exit ends the leaver is gone and the arrivals are still playing.
    await waitFor(() => expect(kindOf(container, "out")).toHaveLength(0));
    expect(items(container)).toHaveLength(works.length - 1);
    expect(kindOf(container, "in").length).toBeGreaterThan(0);
    await waitFor(() => expect(kindOf(container, "in")).toHaveLength(0), {
      timeout: 3000,
    });
  });

  it("fades back, never restarts from 0, when a leaving row is wanted again", async () => {
    const { container } = mount();

    // The pill's memory carries over from the test above: settle on All first.
    click("All");
    await waitFor(() => expect(kindOf(container, "in")).toHaveLength(0), {
      timeout: 3000,
    });
    click("Curated");
    expect(kindOf(container, "out")).toHaveLength(works.length - 1);

    click("All");
    // The rows that were leaving return on the short fade-back, not "in".
    expect(kindOf(container, "out")).toHaveLength(0);
    expect(kindOf(container, "in")).toHaveLength(0);
    expect(kindOf(container, "back")).toHaveLength(works.length - 1);
    expect(items(container)).toHaveLength(works.length);

    await waitFor(() => expect(kindOf(container, "back")).toHaveLength(0), {
      timeout: 3000,
    });
    expect(items(container)).toHaveLength(works.length);
  });

  it("clears every row's motion after a return then another change", async () => {
    const { container } = mount();

    click("All");
    await waitFor(() => expect(kindOf(container, "in")).toHaveLength(0), {
      timeout: 3000,
    });
    click("Curated");
    click("All");
    click("Motion/3D");

    await waitFor(
      () =>
        expect(items(container).filter((i) => i.dataset.workFilter)).toEqual(
          [],
        ),
      { timeout: 3000 },
    );
    expect(items(container)).toHaveLength(works.length - 1);
  });
});

describe("work index filter memory", () => {
  it("keeps the selected pill when the index is mounted again", async () => {
    const user = userEvent.setup();
    const mount = () =>
      render(
        <ThemeProvider>
          <DrawerActionsProvider
            close={vi.fn()}
            stepBack={vi.fn()}
            exit={vi.fn()}
          >
            <WorkIndex works={works} />
          </DrawerActionsProvider>
        </ThemeProvider>,
      );

    const first = mount();
    await user.click(screen.getByRole("button", { name: "Web" }));
    first.unmount();

    const second = mount();

    expect(screen.getByRole("button", { name: "Web" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(second.container.querySelectorAll(".wd-work-row")).toHaveLength(
      works.filter((w) => w.tags.includes("Web")).length,
    );

    // Leave the module memory as the other tests expect it.
    await user.click(screen.getByRole("button", { name: "All" }));
  });
});
