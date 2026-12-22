import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { getWork } from "@/lib/work";
import { DRAWER_TITLE_ID } from "./drawer-title";
import { Reader } from "./reader";
import { DrawerActionsProvider } from "./drawer-actions";

const { push, replace } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));
const stepBack = vi.fn();
const close = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
}));

// The only observable difference between push and replace is the prop Next's
// Link receives; a plain anchor keeps the assertion version-independent.
vi.mock("next/link", () => ({
  default: ({
    href,
    replace,
    children,
    ...rest
  }: {
    href: string;
    replace?: boolean;
    children: ReactNode;
  } & Record<string, unknown>) => (
    <a href={href} data-replace={replace ? "true" : "false"} {...rest}>
      {children}
    </a>
  ),
}));

function workMeta(slug = "ai-agents-google") {
  const meta = getWork(slug);
  if (!meta) throw new Error("missing fixture");
  return meta;
}

function renderReader(children: ReactNode, meta = workMeta()) {
  return render(
    <ThemeProvider>
      <DrawerActionsProvider close={close} stepBack={stepBack} exit={vi.fn()}>
        <Reader meta={meta}>{children}</Reader>
      </DrawerActionsProvider>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  push.mockReset();
  replace.mockReset();
  stepBack.mockReset();
  close.mockReset();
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

function reader() {
  return readFileSync(
    join(process.cwd(), "src", "components", "work", "reader.css"),
    "utf8",
  );
}

describe("reader content", () => {
  it("is content only: the drawer's panel owns the dialog", () => {
    renderReader(<p>Case-study body</p>);

    // The panel, its role and its label belong to DrawerShell now; a study just
    // fills it.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.getElementById(DRAWER_TITLE_ID)).toBeInTheDocument();
  });

  it("renders the header band: Type, Year and Client cells under the title", () => {
    renderReader(<p>Case-study body</p>);

    const meta = workMeta();
    const cells = [...document.querySelectorAll(".wd-cells > .wd-cell")];

    expect(cells.map((cell) => cell.querySelector("dt")?.textContent)).toEqual([
      "Type",
      "Year",
      "Client",
    ]);
    expect(cells[0]).toHaveClass("wd-cell-role");
    expect(cells[0]).toHaveTextContent(meta.role);
    expect(cells[1]).toHaveClass("wd-cell-year");
    expect(cells[1]).toHaveTextContent(meta.year!);
    expect(cells[2]).toHaveClass("wd-cell-client");
    expect(cells[2]).toHaveTextContent(meta.subtitle);
    expect(document.querySelector(".wd-intro-meta")).toBeNull();
  });

  it("shows Current in the Year cell for an ongoing study", () => {
    renderReader(<p>Case-study body</p>, workMeta("personal"));

    expect(document.querySelector(".wd-cell-year")).toHaveTextContent("Current");
  });

  it("puts the shared Breadcrumb above the article, before the column", () => {
    renderReader(<p>Case-study body</p>);

    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    const home = screen.getByRole("link", { name: "Home" });
    const work = screen.getByRole("link", { name: "Work" });
    const title = screen
      .getByText("AI Agents | Google", {
        selector: ".breadcrumb-text",
      })
      .closest(".breadcrumb-current")!;
    const row = document.querySelector(".wd-reader-back-row");
    const column = document.querySelector(".wd-reader-column");

    expect(nav).toHaveTextContent("Home/Work/AI Agents | Google");
    expect(home).toHaveAttribute("href", "/");
    expect(work).toHaveAttribute("href", "/work");
    expect(title).toHaveAttribute("aria-current", "page");
    expect(title.closest("a")).toBeNull();
    expect(nav.closest(".wd-reader-back-row")).toBe(row);
    expect(
      row!.compareDocumentPosition(column!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const workClick = createEvent.click(work);
    fireEvent(work, workClick);
    expect(workClick.defaultPrevented).toBe(true);
    expect(stepBack).toHaveBeenCalledTimes(1);

    const homeClick = createEvent.click(home);
    fireEvent(home, homeClick);
    expect(homeClick.defaultPrevented).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("no longer puts the way back in the rail or the thumb pair", () => {
    renderReader(<p>Case-study body</p>);

    const rail = document.querySelector<HTMLElement>(".wd-rail");
    const thumb = document.querySelector<HTMLElement>(".wd-reader-actions");

    expect(rail?.querySelector("a")).toBeNull();
    expect(thumb?.querySelector("a")).toBeNull();
    expect(rail?.querySelector(".wd-rail-top")).not.toBeNull();
    expect(thumb?.querySelector(".wd-reader-action")).not.toBeNull();
  });

  it("anchors the reach-to-top rail to the whole column", () => {
    renderReader(<p>Case-study body</p>);

    const rail = document.querySelector<HTMLElement>(".wd-rail");
    const column = document.querySelector<HTMLElement>(".wd-reader-column");

    // The rail must span the article for the sticky "↑ Top" to hold at the
    // foot while the study scrolls. The way back lives above the column now.
    expect(rail?.parentElement).toBe(column);
  });

  it("does not render a second nav inside the study", () => {
    renderReader(<p>Case-study body</p>);

    expect(
      screen.queryByRole("navigation", { name: "Primary" }),
    ).not.toBeInTheDocument();
  });

  it("links the next study, so Back returns to this one", () => {
    renderReader(<p>Case-study body</p>);

    const next = screen.getByRole("link", {
      name: "Next project: Klaris",
    });

    expect(next).toHaveAttribute("href", "/work/klaris");
    expect(next).toHaveAttribute("data-replace", "false");
  });

  it("links the previous study next to the next one, in the same footer", () => {
    renderReader(<p>Case-study body</p>);

    const prev = screen.getByRole("link", { name: /^Previous project: / });
    const next = screen.getByRole("link", { name: /^Next project: / });

    expect(prev.getAttribute("href")).toMatch(/^\/work\/.+/);
    expect(prev.closest("nav")).toBe(next.closest("nav"));
    expect(prev.closest(".wd-projlink")).toHaveClass("wd-projlink-prev");
    expect(next.closest(".wd-projlink")).toHaveClass("wd-projlink-next");
  });

  it("puts the next study's still between the two links, for a finger only", () => {
    renderReader(<p>Case-study body</p>);

    const next = screen.getByRole("link", { name: "Next project: Klaris" });
    const prev = screen.getByRole("link", { name: /^Previous project: / });

    const still = document.querySelector<HTMLElement>(".wd-projnav-still")!;

    expect(still.previousElementSibling).toBe(prev.closest("section"));
    expect(still.nextElementSibling).toBe(next.closest("section"));
    expect(still).toHaveAttribute("href", next.getAttribute("href"));
    expect(still.querySelector("img")).toHaveAttribute(
      "src",
      expect.stringMatching(/^\/thumbs\/klaris-main-/),
    );
    // The named Next link is the one the keyboard and a screen reader get.
    expect(still).toHaveAttribute("aria-hidden", "true");
    expect(still).toHaveAttribute("tabindex", "-1");
  });

  it("shows each side's picture on a mouse hover, never for a finger", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(hover: hover) and (pointer: fine)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    renderReader(<p>Case-study body</p>);

    const clip = document.body.querySelector(".wd-work-thumb-clip")!;
    const prev = screen.getByRole("link", { name: /^Previous project: / });
    const next = screen.getByRole("link", { name: "Next project: Klaris" });
    const touch = createEvent.pointerMove(next);
    Object.defineProperty(touch, "pointerType", { value: "touch" });

    fireEvent(next, touch);
    expect(clip).not.toHaveAttribute("data-work-active");

    fireEvent.pointerMove(prev, { clientX: 100, clientY: 500 });
    expect(clip).toHaveAttribute("data-work-active");

    fireEvent.pointerMove(next, { clientX: 900, clientY: 500 });
    expect(clip).toHaveAttribute("data-work-active");
    expect(clip.querySelector("[data-front] video")).toHaveAttribute(
      "poster",
      expect.stringContaining("klaris-main"),
    );

    fireEvent.pointerLeave(next.closest("nav")!);
    expect(clip).not.toHaveAttribute("data-work-active");
  });

  it("shares one hairline, stacked below 768px and a 12-column subgrid from it", () => {
    const css = reader();
    const nav = css.match(/\.wd-projnav \{[^}]*\}/)?.[0] ?? "";
    const wide =
      css.match(/@media \(min-width: 768px\) \{\n  \.wd-projnav[\s\S]*?\n\}\n/)?.[0] ?? "";

    expect(nav).toContain("border-top: 1px solid");
    expect(nav).not.toContain("grid-template-columns");
    expect(css).not.toContain("wd-projlink-arrow");

    // v4 (pf-3x9.18): the nav spans columns 1-12 and subgrids them; Previous
    // takes 1-4 and Next 9-12, so Next's right edge is the column 12 line.
    expect(wide).toMatch(/\.wd-projnav \{[^}]*grid-column: 1 \/ -1;/);
    expect(wide).toMatch(/\.wd-projnav \{[^}]*grid-template-columns: subgrid;/);
    // pf-7mp: the shared 12 columns; Previous c1-4, Next c9-12.
    expect(wide).toMatch(/\.wd-projlink-prev \{\s*grid-column: 1 \/ span 4;/);
    expect(wide).toMatch(/\.wd-projlink-next \{\s*grid-column: 9 \/ span 4;/);

    // Never the 6-column span on the nav itself (the prototype's collision that
    // left the hairline over half the width).
    const navRules = css.match(/[^{}]*\.wd-projnav\s*\{[^}]*\}/g) ?? [];
    for (const rule of navRules) expect(rule).not.toContain("span 6");

    // The tracks it inherits are minmax(0, 1fr), so a long title cannot widen one.
    expect(css).toMatch(
      /\.wd-reader-main \{[^}]*grid-template-columns: var\(--wd-grid-cols\)/,
    );
  });

  it("does not intercept the next-study link", () => {
    // The drawer stays and its content cross-fades (drawer-shell.tsx): the link
    // is a plain push, with no fade of its own to schedule.
    const fade = vi.spyOn(Element.prototype, "animate");
    renderReader(<p>Case-study body</p>);

    const next = screen.getByRole("link", {
      name: "Next project: Klaris",
    });
    const click = createEvent.click(next);
    fireEvent(next, click);

    expect(click.defaultPrevented).toBe(false);
    expect(fade).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("has no hero image above the title", () => {
    renderReader(<p>Case-study body</p>);

    expect(document.querySelector(".wd-hero")).toBeNull();
    const column = document.querySelector(".wd-reader-main")!;
    expect(column.firstElementChild).toHaveClass("wd-intro");
  });

  it("gives the back row the column's box so the edges line up", () => {
    const css = reader();
    const box = css.match(
      /\.wd-reader-back-row,\s*\.wd-reader-column \{[^}]*\}/,
    )?.[0];

    // One shared left edge, column 1: both boxes take the grid's width plus the
    // gutters the breadcrumb's first letter is measured from.
    expect(box).toMatch(/--reader-grid-w: var\(--wd-grid-w\);/);
    expect(box).toMatch(
      /max-width: calc\(var\(--reader-grid-w\) \+ var\(--reader-gutter\) \* 2\)/,
    );
    // Below 768 both are the one centred column.
    expect(css.match(/\.wd-reader-back-row \{[^}]*\}/)?.[0]).toMatch(
      /max-width: var\(--reading-column\);/,
    );
  });

  it("snaps figures to whole spans and keeps the old breakout geometry out", () => {
    const css = reader();

    expect(css).toMatch(
      /\.wd-prose > :is\(\.wd-fig-wide, \.wd-fig-row, \.wd-contact\) \{\s*grid-column: 1 \/ -1;/,
    );
    // Header all 12 columns, body c3-9, margin notes c10-12.
    expect(css).toMatch(/\.wd-intro \{\s*grid-column: 1 \/ -1;/);
    expect(css).toMatch(/\.wd-prose > \* \{\s*grid-column: 3 \/ span 7;/);
    expect(css).toMatch(/\.wd-note \{\s*grid-column: 10 \/ span 3;/);
    // The 880px centred breakout and the 170px rail width are gone.
    expect(css).not.toContain("880px");
    expect(css).not.toContain("--reading-rail");
  });

  it("hides descriptions only in the case-study prose", () => {
    renderReader(<p>Case-study body</p>);

    expect(document.querySelector(".wd-prose")).toHaveClass("wd-prose-case");

    const css = reader();
    expect(css).toMatch(/\.wd-prose-case > \.wd-p \{\s*display: none;/);
    expect(css).not.toMatch(/^\.wd-prose > \.wd-p \{/m);
  });

  it("lets no base display on the prose compete with the grid's display: contents", () => {
    // Same specificity, so source order decides: a media rule placed before a
    // base display lost, and every block collapsed into column 1. The prose has
    // no base display: a phone needs the plain block (reader-spacing.test.ts).
    const css = reader();

    expect(css).toContain(".wd-prose {\n    display: contents;");
    expect(css).not.toMatch(/^\.wd-prose \{[^}]*display:/m);
  });

  it("parks the Top rail in the right margin and hugs its label", () => {
    const css = reader();
    const rail = css.match(
      /@media \(min-width: 768px\) \{\s*\.wd-rail \{[^}]*\}/,
    )?.[0];

    expect(rail).toMatch(/left: calc\(100% - var\(--reader-gutter\)/);
    expect(css.match(/\.wd-rail \{[^}]*\}/)?.[0]).toMatch(
      /width: max-content;\s*min-width: 44px;/,
    );
  });

  it("caps the body measure without narrowing the rest of the column", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "reader.css"),
      "utf8",
    );
    const paragraph = css.match(/^\.wd-p \{[^}]*\}/m)?.[0];

    expect(paragraph).toMatch(/max-width: 68ch;/);

    // Headings and the intro block are not capped to the body measure.
    expect(css).not.toMatch(/\.wd-h2 \{[^}]*max-width: 68ch/);
    expect(css).not.toMatch(/\.wd-intro-title \{[^}]*max-width: 68ch/);
  });
});
