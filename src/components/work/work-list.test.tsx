import { fireEvent, render, waitFor } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listWork } from "@/lib/work";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { WorkList } from "./work-list";
import { INDEX_SCROLL_ID } from "./work-index-ids";

const works = listWork();

function renderList() {
  return render(
    <ThemeProvider>
      <WorkList works={works} />
    </ThemeProvider>,
  );
}

/**
 * A cached route, the way the router holds `/work`: Activity hides the segment
 * instead of unmounting it, so its DOM and state survive while its effects are
 * torn down and run again when it is shown.
 */
function CachedList({ visible }: { visible: boolean }) {
  return (
    <Activity mode={visible ? "visible" : "hidden"}>
      <ThemeProvider>
        <WorkList works={works} />
      </ThemeProvider>
    </Activity>
  );
}

/**
 * jsdom has no layout, so the placement code's rects are stubbed. The clip
 * spans 1440x900 while the window is 1024x768, so a row hover near the right
 * and bottom edges exercises the flip.
 */
function mockNarrowGeometry() {
  const rect = (left: number, top: number, width: number, height: number) =>
    ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;

  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const element = this as HTMLElement;

      if (element.classList.contains("wd-work-thumb-clip")) {
        return rect(0, 0, 1440, 900);
      }

      if (element.id === INDEX_SCROLL_ID) return rect(100, 16, 1140, 884);

      if (element.classList.contains("wd-work-list-column")) {
        return rect(132, 160, 976, 400);
      }

      if (element.classList.contains("wd-work-row-item")) {
        const index = Number(element.dataset.workIndex);

        return rect(132, 160 + index * 100, 976, 100);
      }

      return rect(0, 0, 0, 0);
    },
  );
}

/**
 * The wide case: surface at 16, list at 744. The follow preview is the one
 * treatment at every width. The first row's top is 221 and the nav's visible
 * top is 120.
 */
function mockWideGeometry() {
  const rect = (left: number, top: number, width: number, height: number) =>
    ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;

  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const element = this as HTMLElement;

      if (element.classList.contains("wd-work-thumb-clip")) {
        return rect(0, 0, 2560, 1400);
      }

      if (element.id === INDEX_SCROLL_ID) return rect(16, 16, 2513, 1368);

      if (element.classList.contains("wd-work-list-column")) {
        return rect(744, 221, 1056, 318);
      }

      if (element.classList.contains("wd-work-row-item")) {
        const index = Number(element.dataset.workIndex);

        return rect(744, 221 + index * 106, 1056, 106);
      }

      return rect(0, 0, 0, 0);
    },
  );
}

function hoverRow(container: HTMLElement, index: number, clientY = 500) {
  const row =
    container.querySelectorAll<HTMLElement>(".wd-work-row-item")[index];

  fireEvent.pointerMove(row.querySelector<HTMLElement>(".wd-work-row")!, {
    clientX: 700,
    clientY,
  });
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      // The list only shows a thumbnail on a fine pointer; reduced motion off.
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
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("work list", () => {
  it("renders one linked row per study with optional year, title, summary and role", () => {
    const { container } = renderList();
    const rows = [...container.querySelectorAll(".wd-work-row-item")];

    expect(rows).toHaveLength(works.length);

    rows.forEach((row, index) => {
      const work = works[index];
      const link = row.querySelector<HTMLAnchorElement>(".wd-work-row");

      expect(row).toHaveAttribute("data-work-index", String(index));
      expect(link).toHaveAttribute("href", `/work/${work.slug}`);
      expect(link).toHaveAccessibleName(
        work.year
          ? `${work.title}, ${work.year}, ${work.role}`
          : `${work.title}, ${work.role}`,
      );
      if (work.year) {
        expect(row.querySelector(".wd-work-year")).toHaveTextContent(work.year);
        expect(link).not.toHaveAttribute("data-work-no-year");
      } else {
        expect(row.querySelector(".wd-work-year")).toBeNull();
        expect(link).toHaveAttribute("data-work-no-year", "");
      }
      expect(row.querySelector(".wd-work-title")).toHaveTextContent(work.title);
      expect(row.querySelector(".wd-work-summary")).toHaveTextContent(
        work.summary,
      );
      // Shown under the title again, with the two-line clamp.
      expect(row.querySelector(".wd-work-summary")).not.toHaveClass(
        "wd-work-summary-off",
      );
      expect(row.querySelector(".wd-work-role")).toHaveTextContent(work.role);
    });
  });

  it("shows Current in the year cell for an ongoing study", () => {
    const { container } = renderList();
    const personal = works.find((work) => work.slug === "personal");

    expect(personal).toBeDefined();
    const link = container.querySelector<HTMLAnchorElement>(
      'a.wd-work-row[href="/work/personal"]',
    );

    expect(link).not.toBeNull();
    expect(link).not.toHaveAttribute("data-work-no-year");
    expect(link).toHaveAccessibleName(
      `${personal!.title}, Current, ${personal!.role}`,
    );
    expect(link?.querySelector(".wd-work-year")).toHaveTextContent("Current");
  });

  it("keeps the drawer's scroll id on the new list", () => {
    const { container } = renderList();
    const scroll = container.querySelector<HTMLElement>(`#${INDEX_SCROLL_ID}`);

    expect(scroll).toHaveClass("wd-index-scroll");
    expect(scroll?.querySelector(".wd-work-list")).not.toBeNull();
  });

  it("portals the thumbnail above the nav and keeps it hidden until hover", () => {
    const { container } = renderList();
    const clip = document.body.querySelector<HTMLElement>(
      ".wd-work-thumb-clip",
    );

    expect(clip).not.toBeNull();
    expect(clip?.parentElement).toBe(document.body);
    expect(container.querySelector(".wd-work-thumb-clip")).toBeNull();
    expect(clip).not.toHaveAttribute("data-work-active");
  });

  it("uses the cursor-follow thumbnail at wide widths too, with no margin panel", async () => {
    mockWideGeometry();

    const { container } = renderList();
    const clip = document.body.querySelector<HTMLElement>(
      ".wd-work-thumb-clip",
    )!;
    const thumb = clip.querySelector<HTMLElement>(".wd-work-thumb")!;

    expect(clip.querySelector(".wd-work-panel")).toBeNull();
    expect(thumb).not.toBeNull();

    hoverRow(container, 1);

    expect(clip).toHaveAttribute("data-work-active");
    await waitFor(() => expect(thumb.style.transform).not.toBe(""));
  });

  it("places the thumbnail below-right of the cursor, flipping at the edge", async () => {
    mockNarrowGeometry();

    const { container } = renderList();
    const clip = document.body.querySelector<HTMLElement>(
      ".wd-work-thumb-clip",
    )!;
    const thumb = clip.querySelector<HTMLElement>(".wd-work-thumb")!;
    const group = container.querySelector<HTMLElement>(".wd-work-group")!;

    expect(clip.querySelector(".wd-work-panel")).toBeNull();
    expect(thumb).not.toBeNull();

    hoverRow(container, 1, 500);

    // 480 design px wide, 270 tall at row 1's 16:9 (inside the 66vw and
    // half-height caps of the 1024x768 viewport). Right and below would both
    // overflow, so it flips: 700 - 20 - 480 = 200; 500 - 20 - 270 = 210.
    await waitFor(() =>
      expect(thumb.style.transform).toBe("translate3d(200px, 210px, 0px)"),
    );
    expect(thumb.style.width).toBe("480px");
    expect(group).toHaveAttribute("data-work-dim");
  });

  it("drops a stale hover when a cached view is revealed again", () => {
    mockWideGeometry();

    const view = render(<CachedList visible />);
    const group = view.container.querySelector<HTMLElement>(".wd-work-group")!;
    const clip = document.body.querySelector<HTMLElement>(
      ".wd-work-thumb-clip",
    )!;
    const first =
      view.container.querySelector<HTMLElement>(".wd-work-row-item")!;

    hoverRow(view.container, 0);

    expect(clip).toHaveAttribute("data-work-active");
    expect(group).toHaveAttribute("data-work-dim");

    // The route is hidden while a study shows, then revealed: no pointer event
    // happens between the two, so only the reveal itself can clear the hover.
    view.rerender(<CachedList visible={false} />);
    view.rerender(<CachedList visible />);

    expect(clip).not.toHaveAttribute("data-work-active");
    expect(group).not.toHaveAttribute("data-work-dim");
    expect(first).not.toHaveAttribute("data-work-current");
  });

  it("dims the other rows only while a row is hovered, cursor kept", () => {
    mockNarrowGeometry();

    const { container } = renderList();
    const group = container.querySelector<HTMLElement>(".wd-work-group")!;
    const list = container.querySelector<HTMLElement>(".wd-work-list-column")!;
    const first = container.querySelector<HTMLElement>(".wd-work-row-item")!;
    const link = first.querySelector<HTMLElement>(".wd-work-row")!;

    fireEvent.pointerMove(link, { clientX: 100, clientY: 100 });

    expect(first).toHaveAttribute("data-work-current");
    expect(group).toHaveAttribute("data-work-dim");
    expect(
      document.body
        .querySelector(".wd-work-thumb-clip")
        ?.hasAttribute("data-work-active"),
    ).toBe(true);

    fireEvent.pointerLeave(list);

    expect(first).not.toHaveAttribute("data-work-current");
    expect(group).not.toHaveAttribute("data-work-dim");
    expect(
      document.body
        .querySelector(".wd-work-thumb-clip")
        ?.hasAttribute("data-work-active"),
    ).toBe(false);
  });
});

describe("work list entrance stagger", () => {
  it("tags every row in index order, on screen or not", () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(884);
    mockNarrowGeometry();

    const { container } = render(
      <div className="wd-expand-layer" data-phase="open">
        <ThemeProvider>
          <WorkList works={works} />
        </ThemeProvider>
      </div>,
    );
    const rows = Array.from(
      container.querySelectorAll<HTMLElement>(".wd-work-row-item"),
    );

    expect(rows.length).toBeGreaterThan(12);
    rows.forEach((row, index) => {
      expect(row).toHaveAttribute("data-work-enter");
      expect(row.style.getPropertyValue("--work-enter-i")).toBe(String(index));
    });
  });

  it("counts the stagger from the first row in view, rows above stay put", () => {
    const rect = (top: number, height: number) =>
      ({
        top,
        height,
        bottom: top + height,
        left: 0,
        right: 0,
        width: 0,
        x: 0,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;

    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const el = this as HTMLElement;

        if (el.id === INDEX_SCROLL_ID) return rect(0, 900);
        if (el.classList.contains("wd-work-row-item")) {
          const all = Array.from(
            document.querySelectorAll(".wd-work-row-item"),
          );

          // Rows 0-4 are scrolled off above the list's top edge.
          return rect((all.indexOf(el) - 5) * 100 + 40, 100);
        }

        return rect(0, 0);
      },
    );

    // The list remembers where it was left (a module-level offset, set by a
    // scroll event on the drawer's list); a list at the top skips the rect reads
    // entirely, so this case needs a remembered offset.
    const remember = (top: number) => {
      const scrollTop = vi
        .spyOn(HTMLElement.prototype, "scrollTop", "get")
        .mockReturnValue(top);
      const first = render(
        <div className="wd-expand-layer" data-phase="open">
          <ThemeProvider>
            <WorkList works={works} />
          </ThemeProvider>
        </div>,
      );

      fireEvent.scroll(first.container.querySelector("#" + INDEX_SCROLL_ID)!);
      first.unmount();
      scrollTop.mockRestore();
    };

    window.history.pushState({}, "", "/work");
    remember(500);

    const { container, unmount } = render(
      <div className="wd-expand-layer" data-phase="open">
        <ThemeProvider>
          <WorkList works={works} />
        </ThemeProvider>
      </div>,
    );
    const rows = Array.from(
      container.querySelectorAll<HTMLElement>(".wd-work-row-item"),
    );

    try {
      rows.forEach((row, index) => {
        if (index < 5) {
          expect(row).not.toHaveAttribute("data-work-enter");
        } else {
          expect(row).toHaveAttribute("data-work-enter");
          expect(row.style.getPropertyValue("--work-enter-i")).toBe(
            String(index - 5),
          );
        }
      });
    } finally {
      unmount();
      remember(0);
      window.history.pushState({}, "", "/");
    }
  });

  it("a list restored scrolled down arms in flight without the lead", () => {
    vi.spyOn(HTMLElement.prototype, "scrollTop", "get").mockReturnValue(500);

    const { container } = render(
      <div className="wd-expand-layer" data-phase="opening">
        <ThemeProvider>
          <WorkList works={works} />
        </ThemeProvider>
      </div>,
    );
    const column = container.querySelector<HTMLElement>(".wd-work-column")!;

    expect(column).toHaveAttribute("data-work-anim", "on");
    expect(column).not.toHaveAttribute("data-work-lead");
  });

  it("a list at the top keeps the lead while the drawer opens", () => {
    const { container } = render(
      <div className="wd-expand-layer" data-phase="opening">
        <ThemeProvider>
          <WorkList works={works} />
        </ThemeProvider>
      </div>,
    );

    expect(container.querySelector(".wd-work-column")).toHaveAttribute(
      "data-work-lead",
    );
  });
});

describe("work list under a close", () => {
  it("clears the hover preview and the dim, and leaves the entrance playing", async () => {
    const { container } = render(
      <div className="wd-expand-layer" data-phase="opening">
        <ThemeProvider>
          <WorkList works={works} />
        </ThemeProvider>
      </div>,
    );
    const layer = container.querySelector<HTMLElement>(".wd-expand-layer")!;
    const group = container.querySelector(".wd-work-group")!;
    const column = container.querySelector(".wd-work-column")!;
    const beats = () =>
      [...container.querySelectorAll<HTMLElement>(".wd-work-row-item")].map(
        (row) => row.style.getPropertyValue("--work-enter-i"),
      );

    layer.dataset.phase = "open";
    hoverRow(container, 1);
    await waitFor(() => expect(group).toHaveAttribute("data-work-dim"));
    const before = beats();

    layer.dataset.phase = "closing";
    await waitFor(() => expect(group).not.toHaveAttribute("data-work-dim"));
    expect(container.querySelector("[data-work-current]")).toBeNull();
    expect(column).toHaveAttribute("data-work-anim", "on");

    // Turned round: the same entrance, on the same beats and the same lead.
    layer.dataset.phase = "opening";
    await waitFor(() => expect(column).toHaveAttribute("data-work-lead"));
    expect(column).toHaveAttribute("data-work-anim", "on");
    expect(beats()).toEqual(before);
  });
});

describe("work list scroll memory", () => {
  function renderOpen() {
    return render(
      <div className="wd-expand-layer" data-phase="open">
        <ThemeProvider>
          <WorkList works={works} />
        </ThemeProvider>
      </div>,
    );
  }

  afterEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("records a jump to the top while the drawer is open, so ↑ Top is kept", () => {
    // Under reduced motion the rail's "↑ Top" is one instant jump, not a
    // smooth run of events: it must still be the position the list returns to.
    window.history.replaceState({}, "", "/work");

    const first = renderOpen();
    const scroll = first.container.querySelector<HTMLElement>(
      `#${INDEX_SCROLL_ID}`,
    )!;

    scroll.scrollTop = 900;
    fireEvent.scroll(scroll);
    scroll.scrollTop = 0;
    fireEvent.scroll(scroll);
    first.unmount();

    const second = renderOpen();
    const restored = second.container.querySelector<HTMLElement>(
      `#${INDEX_SCROLL_ID}`,
    )!;

    expect(restored.scrollTop).toBe(0);
  });

  it("keeps the saved place when the route leaves the drawer", () => {
    // Going home hides the index and its box resets to 0; that reset is not
    // the visitor's position and must not become the place it returns to.
    window.history.replaceState({}, "", "/work");

    const first = renderOpen();
    const scroll = first.container.querySelector<HTMLElement>(
      `#${INDEX_SCROLL_ID}`,
    )!;

    scroll.scrollTop = 900;
    fireEvent.scroll(scroll);

    window.history.replaceState({}, "", "/");
    scroll.scrollTop = 0;
    fireEvent.scroll(scroll);
    first.unmount();

    window.history.replaceState({}, "", "/work");
    const second = renderOpen();
    const restored = second.container.querySelector<HTMLElement>(
      `#${INDEX_SCROLL_ID}`,
    )!;

    expect(restored.scrollTop).toBe(900);

    // Leave the module's saved place at the top for the next test.
    restored.scrollTop = 0;
    fireEvent.scroll(restored);
  });
});
