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
import { DRAWER_TITLE_ID } from "./drawer-title";

// The filter tests need one study alone under Curated and under Web, whatever the
// site has today.
const works = listWork().map((work) => ({
  ...work,
  tags: work.slug === "work-playground" ? ["Curated", "Web"] : ["Motion/3D"],
}));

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

/**
 * The setup's stub finishes nothing. The filter's rows leave and settle when
 * their animation does, so the filter tests run on one that finishes after its
 * delay and duration, as the browser's does, and records what it was asked.
 */
type Played = {
  el: Element;
  keyframes: Keyframe[];
  delay: number;
  duration: number;
  cancelled: boolean;
};
let played: Played[] = [];
const realAnimate = Element.prototype.animate;
function clockedAnimate(
  this: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
) {
  const entry: Played = {
    el: this,
    keyframes,
    delay: Number(options.delay ?? 0),
    duration: Number(options.duration ?? 0),
    cancelled: false,
  };
  played.push(entry);
  const anim = {
    onfinish: null as null | (() => void),
    cancel() {
      entry.cancelled = true;
      window.clearTimeout(id);
    },
    finished: Promise.resolve(),
  };
  const id = window.setTimeout(() => {
    if (!entry.cancelled) anim.onfinish?.();
  }, entry.delay + entry.duration);
  return anim as unknown as Animation;
}

beforeEach(() => {
  played = [];
  Element.prototype.animate = clockedAnimate as unknown as Element["animate"];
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
  Element.prototype.animate = realAnimate;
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

  it("opens with the shared page header, between the trail and the pills", () => {
    renderIndex();

    const title = screen.getByRole("heading", { level: 1, name: "Work" });
    const header = title.closest(".wd-page-header")!;

    // The panel's focus target and name; drawn below 768 only, like /play.
    expect(title).toHaveAttribute("id", DRAWER_TITLE_ID);
    expect(title).toHaveAttribute("tabindex", "-1");
    expect(header).toHaveAttribute("data-hidden-from-md");
    expect(document.querySelector(".wd-breadcrumb")).toHaveAttribute(
      "data-phone",
      "none",
    );
    expect(header.previousElementSibling).toHaveClass("wd-breadcrumb");
    expect(header.nextElementSibling).toHaveClass("wd-work-pills");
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
      /:is\(\.wd-work-column, \.about-entrance\)\[data-work-anim="on"\]\s*:is\(\.wd-breadcrumb, \.wd-index-header, \.wd-work-pill, \.wd-view-switch, \.wd-work-row-item\[data-work-enter\], \.wd-section-copy\[data-work-enter\], .*?\),\s*\.wd-work-column \.wd-work-list-column\[data-view-enter\] \.wd-work-row-item\[data-work-enter\] \{\s*animation:\s*wd-enter-fade [^;]*wd-enter-defocus/,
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
  });

  it("leaves out a pill that no study is tagged with", () => {
    render(
      <ThemeProvider>
        <WorkIndex works={works.filter(({ tags }) => !tags.includes("Web"))} />
      </ThemeProvider>,
    );

    expect(
      screen
        .getAllByRole("button", { pressed: false })
        .map((b) => b.textContent),
    ).toEqual(expect.not.arrayContaining(["Curated", "Web"]));
    expect(screen.getByRole("button", { name: "Motion/3D" })).toBeVisible();
  });

  it("takes the entrance off a row the filter moves, so the first click animates", async () => {
    const user = userEvent.setup();
    const { container } = mount();

    // The drawer entrance leaves data-work-enter on the first-viewport rows; its
    // selector outranks the filter's, so a row keeping it would swap unanimated.
    container
      .querySelectorAll<HTMLElement>(".wd-work-row-item")
      .forEach((row) => row.setAttribute("data-work-enter", ""));

    await user.click(screen.getByRole("button", { name: "Curated" }));

    const leaving = container.querySelectorAll('[data-work-filter="out"]');
    expect(leaving.length).toBeGreaterThan(0);
    leaving.forEach((row) =>
      expect(row).not.toHaveAttribute("data-work-enter"),
    );

    await user.click(screen.getByRole("button", { name: "All" }));
  });

  it("plays the entrance for arrivals on a mixed swap, after the exit", async () => {
    const user = userEvent.setup();
    const { container } = mount();
    const state = (name: string) =>
      container.querySelectorAll(`[data-work-filter="${name}"]`).length;

    await user.click(screen.getByRole("button", { name: "Curated" }));
    await waitFor(() => expect(rowsOf(container)).toEqual(expected("Curated")));
    await waitFor(() => expect(state("out") + state("in")).toBe(0));

    // Curated -> Motion/3D: one row leaves, the rest arrive.
    await user.click(screen.getByRole("button", { name: "Motion/3D" }));
    expect(state("out")).toBe(1);
    expect(state("in")).toBe(0);

    await waitFor(() => expect(state("in")).toBe(expected("Motion/3D").length));
    expect(state("out")).toBe(0);
    expect(rowsOf(container)).toEqual(expected("Motion/3D"));

    await waitFor(() => expect(state("in")).toBe(0), { timeout: 3000 });
    expect(rowsOf(container)).toEqual(expected("Motion/3D"));

    await user.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => expect(rowsOf(container)).toHaveLength(works.length));
  });
});

describe("work index filter interrupts", () => {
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

  it("keeps arriving rows animating when a click lands mid-entrance and they stay", async () => {
    const user = userEvent.setup();
    const { container } = mount();
    const state = (name: string) =>
      container.querySelectorAll(`[data-work-filter="${name}"]`).length;

    await user.click(screen.getByRole("button", { name: "Curated" }));
    await waitFor(() => expect(state("out") + state("in")).toBe(0), {
      timeout: 3000,
    });

    // Curated -> All: every other row arrives. Motion/3D mid-entrance keeps
    // them: only Playground leaves, and they must not lose their entrance
    // (a row without it paints at full opacity: a pop).
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(state("in")).toBe(works.length - 1);
    await user.click(screen.getByRole("button", { name: "Motion/3D" }));
    expect(state("out")).toBe(1);
    expect(state("in")).toBe(works.length - 1);

    // Through the exit, and once it is gone, until the entrance has finished.
    await waitFor(() => expect(state("out")).toBe(0));
    expect(state("in")).toBeGreaterThan(0);

    await waitFor(() => expect(state("in")).toBe(0), { timeout: 3000 });
  });

  it("turns rows that are still entering into an exit from where they are, not a cut", async () => {
    const user = userEvent.setup();
    const { container } = mount();
    const state = (name: string) =>
      container.querySelectorAll(`[data-work-filter="${name}"]`).length;

    await user.click(screen.getByRole("button", { name: "Curated" }));
    await waitFor(() => expect(state("out") + state("in")).toBe(0), {
      timeout: 3000,
    });

    played = [];
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(state("in")).toBe(works.length - 1);
    const entering = played.filter((p) => !p.cancelled);
    expect(entering).toHaveLength(works.length - 1);

    // Back to Curated before the entrance has played: each row's entrance is
    // cancelled and an exit starts at once (no stagger wait) in the same task.
    played = [];
    await user.click(screen.getByRole("button", { name: "Curated" }));
    expect(state("in")).toBe(0);
    expect(state("out")).toBe(works.length - 1);
    entering.forEach((p) => expect(p.cancelled).toBe(true));
    expect(played).toHaveLength(works.length - 1);
    played.forEach((p) => expect(p.delay).toBe(0));

    await waitFor(
      () =>
        expect(container.querySelectorAll(".wd-work-row-item")).toHaveLength(1),
      { timeout: 3000 },
    );
  });

  it("brings a leaving row back from where it is when it is wanted again", async () => {
    const user = userEvent.setup();
    const { container } = mount();
    const state = (name: string) =>
      container.querySelectorAll(`[data-work-filter="${name}"]`).length;

    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(screen.getByRole("button", { name: "Curated" }));
    expect(state("out")).toBe(works.length - 1);
    const leaving = played.filter((p) => !p.cancelled);
    // jsdom paints nothing: say the rows are a fifth of the way back to rest.
    container
      .querySelectorAll<HTMLElement>('[data-work-filter="out"]')
      .forEach((row) => (row.style.opacity = "0.8"));

    played = [];
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(state("out")).toBe(0);
    expect(state("in")).toBe(works.length - 1);
    leaving.forEach((p) => expect(p.cancelled).toBe(true));
    played.forEach((p) => {
      expect(p.delay).toBe(0);
      // A fifth of the range left: a fifth of the entrance, not all of it.
      expect(p.duration).toBeLessThanOrEqual(150);
      expect(p.keyframes[0].opacity).toBe(0.8);
    });
    expect(container.querySelectorAll(".wd-work-row-item")).toHaveLength(
      works.length,
    );
  });

  it("does not restart a row that is already leaving when another click keeps it leaving", async () => {
    const user = userEvent.setup();
    const { container } = mount();
    const out = () => container.querySelector('[data-work-filter="out"]');

    // The pill is remembered across mounts: start from All.
    await user.click(screen.getByRole("button", { name: "All" }));
    await waitFor(
      () =>
        expect(container.querySelectorAll("[data-work-filter]")).toHaveLength(
          0,
        ),
      { timeout: 3000 },
    );

    await user.click(screen.getByRole("button", { name: "Curated" }));
    const row = out();
    const first = played.filter((p) => p.el === row);
    expect(first).toHaveLength(1);

    // Web keeps only Playground too: the leaving rows carry on, unrestarted.
    await user.click(screen.getByRole("button", { name: "Web" }));
    expect(out()).toBe(row);
    expect(played.filter((p) => p.el === row)).toEqual(first);
    expect(first[0].cancelled).toBe(false);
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
