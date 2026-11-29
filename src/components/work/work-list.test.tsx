import { fireEvent, render, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listWork } from "@/lib/work";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { WorkList } from "./work-list";
import { INDEX_SCROLL_ID, INDEX_TITLE_ID } from "./work-index-ids";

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
 * jsdom has no layout, so the placement code's rects are stubbed. This is the
 * narrow case: the list leaves 16px of margin once the panel's gutters are
 * taken, so the cursor thumbnail is the treatment.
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
 * The wide case: surface at 16, list at 744, so the margin is 680px after the
 * 16px gutter and 32px gap. The panel caps at 600 and right-aligns to the
 * list. The first row's top is 221 and the nav's visible top is 120.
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

  it("keeps the drawer's scroll and title ids on the new list", () => {
    const { container } = renderList();
    const scroll = container.querySelector<HTMLElement>(`#${INDEX_SCROLL_ID}`);
    const title = container.querySelector<HTMLElement>(`#${INDEX_TITLE_ID}`);

    expect(scroll).toHaveClass("wd-index-scroll");
    expect(scroll?.querySelector(".wd-work-list")).not.toBeNull();
    expect(title).toHaveTextContent("Work");
    expect(title).toHaveAttribute("tabindex", "-1");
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
    expect(container.querySelector(".wd-work-group")).not.toHaveAttribute(
      "data-work-pointer",
    );
  });

  it("shows the margin panel in the empty left margin without moving the list", async () => {
    mockWideGeometry();

    const { container } = renderList();
    const group = container.querySelector<HTMLElement>(".wd-work-group")!;
    const clip = document.body.querySelector<HTMLElement>(
      ".wd-work-thumb-clip",
    )!;
    const panel = clip.querySelector<HTMLElement>(".wd-work-panel")!;
    const rows = container.querySelectorAll<HTMLElement>(".wd-work-row-item");
    const front = () =>
      panel.querySelector<HTMLElement>(".wd-work-thumb-img[data-front]");

    // The list is still just the list: the panel is a fixed box in the clip.
    expect(group.children).toHaveLength(1);
    expect(container.querySelector(".wd-work-panel")).toBeNull();
    expect(clip.querySelector(".wd-work-thumb")).toBeNull();
    expect(panel).not.toHaveAttribute("data-work-active");

    hoverRow(container, 1);

    expect(panel).toHaveAttribute("data-work-active");
    expect(group).toHaveAttribute("data-work-dim");
    expect(group).not.toHaveAttribute("data-work-pointer");
    expect(rows[1]).toHaveAttribute("data-work-current");
    expect(front()?.firstElementChild).not.toBeNull();

    // 680px of margin -> capped at 600, right-aligned to the list (744 - 32).
    await waitFor(() => expect(panel.style.width).toBe("600px"));
    // Row 1's media is 16:9, so the box takes that ratio rather than 4:3.
    expect(panel.style.height).toBe("337.5px");
    expect(panel.style.transform).toBe("translate3d(112px, 221px, 0px)");

    const firstFront = front();

    hoverRow(container, 2);

    // The same two-layer crossfade: the front slot moved to the other layer.
    expect(front()).not.toBe(firstFront);
    expect(container.querySelectorAll(".wd-work-row-item")[2]).toHaveAttribute(
      "data-work-current",
    );
  });

  it("falls back to the cursor thumbnail below the panel's gate", async () => {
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

    await waitFor(() =>
      expect(thumb.style.transform).toBe("translate3d(460px, 365px, 0px)"),
    );
    expect(group).toHaveAttribute("data-work-dim");
    expect(group).toHaveAttribute("data-work-pointer");
  });

  it("gives the fallback a fresh thumb when the margin gate closes", async () => {
    mockWideGeometry();

    const { container } = renderList();
    const panel = () =>
      document.body.querySelector<HTMLElement>(".wd-work-panel");

    hoverRow(container, 1);
    await waitFor(() => expect(panel()?.style.width).toBe("600px"));
    const panelHeight = panel()!.style.height;

    // A resize moves the list until the margin is too small: the panel yields
    // to the shipped thumb, which must not inherit the panel's inline size.
    mockNarrowGeometry();
    fireEvent(window, new Event("resize"));

    await waitFor(() =>
      expect(document.body.querySelector(".wd-work-thumb")).not.toBeNull(),
    );

    const thumb = document.body.querySelector<HTMLElement>(".wd-work-thumb")!;

    expect(document.body.querySelector(".wd-work-panel")).toBeNull();
    expect(thumb.style.width).toBe("");
    // The thumb's own height lands on the next frame (480 x the 9/16 ratio), so
    // right after it mounts it is either unset or that value, never the panel's.
    // Asserting "" alone raced that frame whenever the machine was busy.
    expect(panelHeight).not.toBe("");
    expect(thumb.style.height).not.toBe(panelHeight);
    expect(["", "270px"]).toContain(thumb.style.height);
  });

  it("swaps the panel media on the 1s expo-out fade", () => {
    renderList();

    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "work-list.css"),
      "utf8",
    );

    expect(css).toMatch(
      /\.wd-work-panel \.wd-work-thumb-img \{[^}]*transition-duration: var\(--duration-long-4\);[^}]*transition-timing-function: var\(--ease-expo-out\);/,
    );
    // Reduced motion swaps on the same frame.
    expect(css).toMatch(
      /prefers-reduced-motion: reduce[\s\S]*?\.wd-work-panel \.wd-work-thumb-img \{\s*transition: none;/,
    );
  });

  it("drops a stale hover when a cached view is revealed again", () => {
    mockWideGeometry();

    const view = render(<CachedList visible />);
    const group = view.container.querySelector<HTMLElement>(".wd-work-group")!;
    const panel = document.body.querySelector<HTMLElement>(".wd-work-panel")!;
    const first =
      view.container.querySelector<HTMLElement>(".wd-work-row-item")!;

    hoverRow(view.container, 0);

    expect(panel).toHaveAttribute("data-work-active");
    expect(group).toHaveAttribute("data-work-dim");

    // The route is hidden while a study shows, then revealed: no pointer event
    // happens between the two, so only the reveal itself can clear the hover.
    view.rerender(<CachedList visible={false} />);
    view.rerender(<CachedList visible />);

    expect(panel).not.toHaveAttribute("data-work-active");
    expect(group).not.toHaveAttribute("data-work-dim");
    expect(first).not.toHaveAttribute("data-work-current");
  });

  it("hides the cursor and dims the other rows only while a row is hovered", () => {
    mockNarrowGeometry();

    const { container } = renderList();
    const group = container.querySelector<HTMLElement>(".wd-work-group")!;
    const list = container.querySelector<HTMLElement>(".wd-work-list-column")!;
    const first = container.querySelector<HTMLElement>(".wd-work-row-item")!;
    const link = first.querySelector<HTMLElement>(".wd-work-row")!;

    fireEvent.pointerMove(link, { clientX: 100, clientY: 100 });

    expect(first).toHaveAttribute("data-work-current");
    expect(group).toHaveAttribute("data-work-pointer");
    expect(group).toHaveAttribute("data-work-dim");
    expect(
      document.body
        .querySelector(".wd-work-thumb-clip")
        ?.hasAttribute("data-work-active"),
    ).toBe(true);

    fireEvent.pointerLeave(list);

    expect(first).not.toHaveAttribute("data-work-current");
    expect(group).not.toHaveAttribute("data-work-pointer");
    expect(group).not.toHaveAttribute("data-work-dim");
    expect(
      document.body
        .querySelector(".wd-work-thumb-clip")
        ?.hasAttribute("data-work-active"),
    ).toBe(false);
  });
});

describe("work list entrance below the fold", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(884);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500);
    mockNarrowGeometry();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function renderOpen() {
    return render(
      <div className="wd-expand-layer" data-phase="open">
        <ThemeProvider>
          <WorkList works={works} />
        </ThemeProvider>
      </div>,
    );
  }

  const rows = (c: HTMLElement) =>
    Array.from(c.querySelectorAll<HTMLElement>(".wd-work-row-item"));

  const scrollIndex = (c: HTMLElement) => {
    fireEvent.scroll(c.querySelector(`#${INDEX_SCROLL_ID}`)!);
    vi.advanceTimersByTime(20);
  };

  it("holds the rows below the fold; the top rows keep their stagger", () => {
    const { container } = renderOpen();
    const all = rows(container);
    const waiting = all.filter((r) => r.hasAttribute("data-work-wait"));
    const entering = all.filter((r) => r.hasAttribute("data-work-enter"));

    expect(entering.length).toBeGreaterThan(0);
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.length + entering.length).toBe(all.length);
    expect(entering[0].style.getPropertyValue("--work-enter-i")).toBe("0");
  });

  it("starts the held rows that are in view on a scroll, stepped in reading order", () => {
    const { container } = renderOpen();
    const waiting = rows(container).filter((r) =>
      r.hasAttribute("data-work-wait"),
    );

    scrollIndex(container);

    // The geometry stub puts rows 0-7 in the 884px scroller.
    const inView = waiting.filter(
      (r) => Number(r.dataset.workIndex) <= 7,
    );
    const below = waiting.filter((r) => Number(r.dataset.workIndex) > 7);

    expect(inView.length).toBeGreaterThan(1);
    inView.forEach((row, index) => {
      expect(row).toHaveAttribute("data-work-late");
      expect(row).toHaveAttribute("data-work-enter");
      expect(row).not.toHaveAttribute("data-work-wait");
      expect(row.style.getPropertyValue("--work-enter-i")).toBe(
        String(Math.min(index, 4)),
      );
    });
    for (const row of below) expect(row).toHaveAttribute("data-work-wait");
  });

  it("restarts a top row still inside its stagger delay so nothing waits invisible in view", () => {
    const { container } = renderOpen();
    const top = rows(container).find(
      (r) => r.hasAttribute("data-work-enter") && r.dataset.workIndex === "3",
    )!;
    const timing = { delay: 400 };
    const animation = {
      currentTime: 50,
      effect: {
        getTiming: () => timing,
        updateTiming: (t: { delay: number }) => Object.assign(timing, t),
      },
    };

    top.getAnimations = () => [animation] as unknown as Animation[];

    scrollIndex(container);

    expect(timing.delay).toBeLessThan(400);
    expect(animation.currentTime).toBe(0);
    expect(top).toHaveAttribute("data-work-late");
  });

  it("leaves a top row alone when it is already due sooner", () => {
    const { container } = renderOpen();
    const fake = (delay: number, currentTime: number) => {
      const timing = { delay };
      return {
        timing,
        animation: {
          currentTime,
          effect: {
            getTiming: () => timing,
            updateTiming: (t: { delay: number }) => Object.assign(timing, t),
          },
        },
      };
    };
    const [first, second] = ["0", "1"].map(
      (i) =>
        rows(container).find(
          (r) => r.hasAttribute("data-work-enter") && r.dataset.workIndex === i,
        )!,
    );
    const far = fake(800, 0);
    const near = fake(70, 40);

    first.getAnimations = () => [far.animation] as unknown as Animation[];
    second.getAnimations = () => [near.animation] as unknown as Animation[];

    scrollIndex(container);

    // The first restarts at step 0; the second is due in 30ms, before its
    // step-1 slot (40ms), so it keeps its place.
    expect(far.timing.delay).toBe(0);
    expect(near.timing.delay).toBe(70);
    expect(near.animation.currentTime).toBe(40);
  });

  it("releases every held row, unanimated, when the window ends", () => {
    const { container } = renderOpen();

    vi.advanceTimersByTime(5000);

    for (const row of rows(container)) {
      expect(row).not.toHaveAttribute("data-work-wait");
      expect(row).not.toHaveAttribute("data-work-late");
    }

    scrollIndex(container);

    expect(
      rows(container).filter((r) => r.hasAttribute("data-work-late")),
    ).toHaveLength(0);
  });

  it("holds nothing under reduced motion", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    const { container } = renderOpen();

    expect(container.querySelector("[data-work-wait]")).toBeNull();
  });

  it("is hidden only by a rule JS sets, and only in the no-preference query", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/work-list.css"),
      "utf8",
    );

    expect(css).toMatch(
      /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\.wd-work-row-item\[data-work-wait\] \{\s*opacity: 0;/,
    );
    expect(css).toMatch(
      /\[data-work-late\] \{\s*--work-enter-delay: calc\(\s*var\(--work-enter-i, 0\) \* var\(--duration-stagger-1\)/,
    );
  });
});
