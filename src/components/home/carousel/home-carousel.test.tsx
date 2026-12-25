import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CAROUSEL_STEP_END,
  CAROUSEL_STEP_START,
  stepRunMs,
} from "../step-events";
import { stepDuration } from "./carousel-math";
import { DEFAULT_SETTINGS } from "./carousel-settings";
import { HomeCarousel } from "./home-carousel";
import type { CarouselItem } from "./home-carousel";

const ITEMS: CarouselItem[] = [
  { kind: "work", slug: "ai-agents-google", title: "Systems" },
  { kind: "work", slug: "klaris", title: "Titles" },
  { kind: "work", slug: "shapes-in-motion", title: "Type" },
  { kind: "placeholder", title: "More work soon" },
];

/** Property-indexed keyframes, or the array form (the title's). */
type Frames = Record<string, unknown[]> & { length?: number };

function hasProp(r: { keyframes: Frames }, key: string): boolean {
  return !Array.isArray(r.keyframes) && key in r.keyframes;
}

type Recorded = {
  target: Element;
  keyframes: Frames;
  options: { duration?: number; easing?: string; delay?: number };
  cancel: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  onfinish: (() => void) | null;
};

let recorded: Recorded[] = [];

function stubMatchMedia(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduce && query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

beforeEach(() => {
  window.history.pushState({}, "", "/");
  recorded = [];
  stubMatchMedia(false);
  Element.prototype.animate = function animate(
    this: Element,
    keyframes: Frames,
    options: Recorded["options"],
  ) {
    const record: Recorded = {
      target: this,
      keyframes,
      options,
      cancel: vi.fn(),
      pause: vi.fn(),
      onfinish: null,
    };
    recorded.push(record);
    return record as unknown as Animation;
  } as unknown as typeof Element.prototype.animate;
});

afterEach(() => {
  vi.unstubAllGlobals();
  // @ts-expect-error jsdom has no animate; remove the stub
  delete Element.prototype.animate;
});

function slides() {
  return screen
    .getAllByRole("group")
    .filter((el) => el.dataset.slot !== undefined);
}

/** Visible, non-ghost slides in slot order. */
function labels(): string[] {
  return slides()
    .filter((el) => !el.hasAttribute("data-ghost"))
    .map((el) => el.getAttribute("aria-label")!)
    .sort();
}

function frontTitle(): string {
  return (
    labels()
      .find((label) => label.startsWith("1 of"))
      ?.split(": ")[1] ?? ""
  );
}

function host(title: string): HTMLElement {
  const slide = slides().find(
    (el) =>
      !el.hasAttribute("data-ghost") &&
      el.getAttribute("aria-label")?.endsWith(`: ${title}`),
  )!;
  return slide.querySelector<HTMLElement>(".car-host")!;
}

function finishStep() {
  const clock = recorded.filter((r) => r.target.classList.contains("car-row"));
  act(() => clock.at(-1)?.onfinish?.());
}

describe("HomeCarousel markup", () => {
  it("is a carousel of four slides", () => {
    render(<HomeCarousel items={ITEMS} />);

    const region = screen.getByRole("region", { name: "Selected work" });
    expect(region).toHaveAttribute("aria-roledescription", "carousel");
    expect(labels()).toEqual([
      "1 of 4: Systems",
      "2 of 4: Titles",
      "3 of 4: Type",
      "4 of 4: More work soon",
    ]);
    for (const slide of slides()) {
      expect(slide).toHaveAttribute("aria-roledescription", "slide");
    }
  });

  it("gives only the first work the morph's hooks", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);

    const cards = container.querySelectorAll("[data-work-card]");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveAttribute("data-work-card", "ai-agents-google");
    expect(cards[0]).toHaveAttribute("href", "/work/ai-agents-google");
    // The card is empty, so its title is carried as the accessible name.
    expect(cards[0]).toHaveAttribute("aria-label", "Systems");
  });

  it("marks every work card with its study for focus return", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);

    expect(
      [...container.querySelectorAll("[data-work-slug]")].map((element) =>
        element.getAttribute("data-work-slug"),
      ),
    ).toEqual(["ai-agents-google", "klaris", "shapes-in-motion"]);
  });

  it("does not move anything on its own", () => {
    vi.useFakeTimers();
    render(<HomeCarousel items={ITEMS} />);
    vi.advanceTimersByTime(30_000);
    vi.useRealTimers();

    expect(recorded).toHaveLength(0);
  });

  it("lays out only the columns its items fill", () => {
    const { container, rerender } = render(
      <HomeCarousel items={ITEMS.slice(0, 2)} />,
    );

    const row = container.querySelector(".car-row");
    expect(row).toHaveAttribute("data-slots", "2");
    expect(container.querySelectorAll(".car-guide > div")).toHaveLength(2);
    expect(labels()).toEqual(["1 of 2: Systems", "2 of 2: Titles"]);

    rerender(<HomeCarousel items={ITEMS} />);

    // The full band is the shipped four-column grid, unchanged.
    expect(row).not.toHaveAttribute("data-slots");
    expect(container.querySelectorAll(".car-guide > div")).toHaveLength(4);
  });
});

describe("clicks", () => {
  it("steps a non-first card to the front and cancels its navigation", () => {
    render(<HomeCarousel items={ITEMS} />);

    const notPrevented = fireEvent.click(host("Type"));

    expect(notPrevented).toBe(false);
    expect(frontTitle()).toBe("Type");
    expect(labels()).toEqual([
      "1 of 4: Type",
      "2 of 4: More work soon",
      "3 of 4: Systems",
      "4 of 4: Titles",
    ]);
  });

  it("lets the first work's link navigate", () => {
    render(<HomeCarousel items={ITEMS} />);

    const notPrevented = fireEvent.click(host("Systems"));

    expect(notPrevented).toBe(true);
    expect(recorded).toHaveLength(0);
  });

  it("holds a running step still before the first card opens", () => {
    render(<HomeCarousel items={ITEMS} />);

    fireEvent.click(host("Titles"));
    const running = recorded.filter((r) => r.cancel.mock.calls.length === 0);
    expect(running.length).toBeGreaterThan(0);

    const notPrevented = fireEvent.click(host("Titles"));

    expect(notPrevented).toBe(true);
    for (const record of running) expect(record.pause).toHaveBeenCalled();
  });

  // pf-3x9.149: the browser's click count says which click is the second half
  // of a double-click, at whatever speed the reader's system allows.
  it("does not open the card a double-click brought forward", () => {
    render(<HomeCarousel items={ITEMS} />);
    fireEvent.click(host("Titles"), { detail: 1 });

    // Still on its way, and again once it has landed (a slow double-click).
    expect(fireEvent.click(host("Titles"), { detail: 2 })).toBe(false);
    finishStep();
    expect(fireEvent.click(host("Titles"), { detail: 2 })).toBe(false);

    // A separate click, a key, and a modified click are as ever.
    expect(fireEvent.click(host("Titles"), { detail: 1 })).toBe(true);
    expect(fireEvent.click(host("Titles"), { detail: 0 })).toBe(true);
    expect(fireEvent.click(host("Titles"), { detail: 2, ctrlKey: true })).toBe(
      true,
    );
  });

  it("leaves the placeholder inert in the first slot", () => {
    render(<HomeCarousel items={ITEMS} />);

    fireEvent.click(host("More work soon"));
    expect(frontTitle()).toBe("More work soon");
    const before = recorded.length;

    const notPrevented = fireEvent.click(host("More work soon"));

    expect(notPrevented).toBe(false);
    expect(frontTitle()).toBe("More work soon");
    expect(recorded).toHaveLength(before);
    expect(host("More work soon")).toHaveAttribute("aria-disabled", "true");
    expect(document.querySelectorAll("[data-work-card]")[0]).toBeUndefined();
  });
});

describe("keys", () => {
  it("steps by one with the arrow keys", () => {
    render(<HomeCarousel items={ITEMS} />);
    const first = host("Systems");

    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(frontTitle()).toBe("Titles");

    fireEvent.keyDown(first, { key: "ArrowLeft" });
    fireEvent.keyDown(first, { key: "ArrowLeft" });
    expect(frontTitle()).toBe("More work soon");
  });

  it("ignores other keys", () => {
    render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowDown" });

    expect(frontTitle()).toBe("Systems");
    expect(recorded).toHaveLength(0);
  });

  it("announces a pointer step politely", () => {
    render(<HomeCarousel items={ITEMS} />);

    // A click has a detail of 1; a keyboard activation has 0.
    fireEvent.click(host("Titles"), { detail: 1 });

    const region = screen.getByRole("region", { name: "Selected work" });
    expect(within(region).getByText("Showing Titles")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("does not announce a keyboard step: focus moves to the first card, which reads itself", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);
    const live = container.querySelector("[aria-live]")!;

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });
    expect(live.textContent).toBe("");

    // Enter on a card is a click with no pointer: the same.
    fireEvent.click(host("Type"), { detail: 0 });
    expect(live.textContent).toBe("");

    // A pointer step afterwards still announces.
    fireEvent.click(host("More work soon"), { detail: 1 });
    expect(live.textContent).toContain("Showing");
  });
});

// pf-3x9.155: a card is announced as what activating it does. One rule
// (clickAction) for every layout, so both run the same expectations.
describe.each([
  { orientation: "horizontal", slots: 4 },
  { orientation: "vertical", slots: 3 },
] as const)("roles and names, $orientation", ({ orientation, slots }) => {
  const WORKS: CarouselItem[] = ["A", "B", "C", "D", "E", "F"].map((title) => ({
    kind: "work",
    slug: title.toLowerCase(),
    title,
  }));

  /** What assistive tech is offered, front to back. */
  function exposed(): string[] {
    return slides()
      .filter((el) => !el.hasAttribute("inert") && !el.ariaHidden)
      .sort((a, b) => Number(a.dataset.slot) - Number(b.dataset.slot))
      .map((el) => {
        const card = el.querySelector(".car-host")!;
        return `${card.getAttribute("role") ?? "link"} ${card.getAttribute("aria-label")}`;
      });
  }
  const row = (...titles: string[]) =>
    titles
      .slice(0, slots)
      .map((title, slot) =>
        slot === 0 ? `link ${title}` : `button Show ${title}`,
      );

  it("switches as cards become or stop being the front one", () => {
    render(<HomeCarousel items={WORKS} orientation={orientation} />);
    const region = screen.getByRole("region", { name: "Selected work" });
    expect(exposed()).toEqual(row("A", "B", "C", "D"));

    fireEvent.click(host("C"), { detail: 0 });
    expect(exposed()).toEqual(row("C", "D", "E", "F"));
    finishStep();
    expect(exposed()).toEqual(row("C", "D", "E", "F"));

    // Reversed before it lands, then back through the wrap.
    fireEvent.keyDown(region, { key: "ArrowRight" });
    fireEvent.keyDown(region, { key: "ArrowLeft" });
    finishStep();
    finishStep();
    expect(exposed()).toEqual(row("C", "D", "E", "F"));
    for (let i = 0; i < 3; i++) {
      fireEvent.keyDown(region, { key: "ArrowLeft" });
      finishStep();
    }
    expect(exposed()).toEqual(row("F", "A", "B", "C"));
  });

  it("keeps every work card a real link to its study", () => {
    render(<HomeCarousel items={WORKS} orientation={orientation} />);

    for (const { title } of WORKS) {
      expect(host(title)).toHaveAttribute(
        "href",
        `/work/${title.toLowerCase()}`,
      );
    }
  });

  it("steps once per press of Space, and never scrolls or opens on its repeats", () => {
    render(<HomeCarousel items={WORKS} orientation={orientation} />);
    const card = host("B");
    card.focus();

    expect(fireEvent.keyDown(card, { key: " " })).toBe(false);
    expect(frontTitle()).toBe("B");
    // The same node, now a link: focus stayed on it.
    expect(document.activeElement).toBe(card);
    expect(card).not.toHaveAttribute("role");

    // The key is still down.
    expect(fireEvent.keyDown(card, { key: " ", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(card, { key: "Enter", repeat: true })).toBe(false);
    finishStep();
    expect(fireEvent.keyDown(card, { key: " ", repeat: true })).toBe(false);
    expect(frontTitle()).toBe("B");

    // A new press on the front link is the browser's: Space scrolls the page.
    expect(fireEvent.keyDown(card, { key: " " })).toBe(true);
    expect(fireEvent.keyDown(card, { key: " ", repeat: true })).toBe(true);
    expect(fireEvent.keyDown(card, { key: "Enter" })).toBe(true);
    expect(frontTitle()).toBe("B");
  });
});

describe("the wrap seam", () => {
  it("adds a plain copy while the leaving card exits, then drops it", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });

    const ghost = container.querySelector<HTMLElement>("[data-ghost]")!;
    expect(ghost).toBeInTheDocument();
    expect(ghost).toHaveAttribute("aria-hidden", "true");
    expect(ghost).toHaveAttribute("inert");
    expect(ghost.querySelector("a, button, [data-work-card]")).toBeNull();
    expect(ghost.getAttribute("aria-label")).toContain("Systems");
    expect(ghost.textContent).toBe("");

    finishStep();

    expect(container.querySelector("[data-ghost]")).toBeNull();
    expect(container.querySelectorAll(".car-slide")).toHaveLength(4);
  });

  it("moves and crops in one animation, as same-thread custom properties", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });

    // Regression: animating transform (compositor) and clip-path (main thread)
    // together let the crop lag the move, and a shrinking card's surface showed
    // across the gap. Position and crop are one animation of two custom
    // properties, never transform or clip-path themselves.
    const moves = recorded.filter((r) => hasProp(r, "--car-x"));
    expect(moves.length).toBeGreaterThan(0);
    for (const move of moves) {
      expect(
        Object.keys(move.keyframes)
          .filter((key) => key !== "filter")
          .sort(),
      ).toEqual(["--car-r", "--car-x"]);
      expect(move.target.hasAttribute("data-clipped")).toBe(true);
    }
    expect(recorded.some((r) => hasProp(r, "transform"))).toBe(false);
    expect(recorded.some((r) => hasProp(r, "clipPath"))).toBe(false);

    // Every card in the row is cropped while it moves.
    const cropped = container.querySelectorAll(".car-slide[data-clipped]");
    expect(cropped.length).toBeGreaterThan(0);
  });

  it("crops the card's whole box at its start, and uncrops it at rest", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });
    expect(container.querySelectorAll(".car-slide[data-clipped]")).toHaveLength(
      5,
    );

    finishStep();

    expect(container.querySelectorAll("[data-clipped]")).toHaveLength(0);
    for (const slide of container.querySelectorAll<HTMLElement>(".car-slide")) {
      expect(slide.style.getPropertyValue("--car-r")).toBe("0px");
    }
  });
});

describe("carousel CSS", () => {
  const css = readFileSync(
    resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
    "utf8",
  );

  it("crops the card element itself, so no painted layer can sit outside it", () => {
    // The card's box is the wider end; the host holds the width the card is
    // drawn at, so the fill, ring and shadow all end on the visible edge.
    expect(css).toMatch(
      /\.car-slide\[data-clipped\] \.car-host\s*\{\s*width:\s*calc\(100% - var\(--car-r\)\)/,
    );
    expect(css).toMatch(
      /\.car-slide\s*\{[^}]*transform:\s*translateX\(var\(--car-x\)\)/,
    );
  });

  it("clips the row close to the column edges while stepping, outset at rest", () => {
    expect(css).toMatch(/\.car-row\s*\{[^}]*clip-path:\s*inset\(-12px -6px\)/);
    // 4px on the right is the ring band and the shadow; the left outset is 0 so
    // the unmasked band past the row mask is clipped (pf-3x9.66). Enough that an edge card keeps its
    // border through a step, still inside the 12px gutter.
    expect(css).toMatch(
      /\.car-row\[data-stepping\]\s*\{\s*clip-path:\s*inset\(-12px -4px -12px 0\)/,
    );
  });

  it("edge treatment paints no colour: a mask only", () => {
    const start = css.indexOf("@property --car-fade");
    const end = css.indexOf(".car-row[data-stepping] {", start);
    const edge = css.slice(start, end);

    expect(edge).toMatch(/mask-image/);
    expect(edge).not.toMatch(
      /background|backdrop-filter|color-mix|var\(--surface/,
    );
    expect(css).not.toMatch(/\.car-edge/);
  });

  it("registers position as a non-inheriting and crop as an inherited length", () => {
    // `--car-r` inherits: the host reads it to hold the width the card is drawn
    // at. `--car-x` stays on the slide only.
    expect(css).toMatch(
      /@property --car-x\s*\{[^}]*syntax:\s*"<length>";[^}]*inherits:\s*false/,
    );
    expect(css).toMatch(
      /@property --car-r\s*\{[^}]*syntax:\s*"<length>";[^}]*inherits:\s*true/,
    );
  });
});

describe("easing and one timeline", () => {
  it("defaults to a 900ms quick-start ease-out curve", () => {
    render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });

    const card = recorded.find((r) => hasProp(r, "--car-x"))!;
    expect(card.options.duration).toBe(900);
    expect(card.options.easing).toBe("cubic-bezier(0.25, 0.8, 0.25, 1)");
  });

  it("runs every card and the wrap copy on the same duration and curve", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });

    const timeline = recorded.filter(
      (r) => !r.target.classList.contains("car-row"),
    );
    const ghost = container.querySelector("[data-ghost]")!;

    expect(timeline.length).toBeGreaterThan(0);
    expect(
      timeline.some((r) => ghost.contains(r.target) || r.target === ghost),
    ).toBe(true);
    for (const r of timeline) {
      expect(r.options.duration).toBe(900);
      expect(r.options.easing).toBe("cubic-bezier(0.25, 0.8, 0.25, 1)");
      expect(r.options.delay ?? 0).toBe(0);
    }
  });

  it("gives every slot one timing tuple and no delay: the row is not staggered", () => {
    render(<HomeCarousel items={ITEMS} />);

    // The reported case: a pointer click on a non-first card.
    fireEvent.click(host("Titles"), { detail: 1 });

    const moves = recorded.filter((r) => hasProp(r, "--car-x"));
    expect(moves.length).toBeGreaterThanOrEqual(4);
    const timings = new Set(
      moves.map(
        (r) =>
          `${r.options.duration}|${r.options.easing}|${r.options.delay ?? 0}`,
      ),
    );
    expect(timings).toEqual(
      new Set(["900|cubic-bezier(0.25, 0.8, 0.25, 1)|0"]),
    );
  });

  it("the responsive preset sets both the duration and the curve, and the retarget curve stays", async () => {
    window.history.pushState({}, "", "/?tune=1");
    render(<HomeCarousel items={ITEMS} />);

    const duration = await screen.findByLabelText(/Duration/);
    fireEvent.change(duration, { target: { value: "800" } });
    const first = host("Systems");
    fireEvent.keyDown(first, { key: "ArrowRight" });

    const move = recorded.find((r) => hasProp(r, "--car-x"))!;
    expect(move.options.duration).toBe(800);

    // An interrupt still takes the ease-out that carries speed.
    const before = recorded.length;
    fireEvent.keyDown(first, { key: "ArrowRight" });
    const retargeted = recorded
      .slice(before)
      .find((r) => hasProp(r, "--car-x"))!;
    // jsdom has no layout, so the interrupt cannot be planned from drawn poses: it lands the run and plays from rest on the configured ease (the spring is covered in carousel-retarget.test.ts).
    expect(retargeted.options.easing).toBe("cubic-bezier(0.25, 0.8, 0.25, 1)");
    expect(retargeted.options.duration).toBe(800);
  });

  it("tells the page when a step starts and ends, for things that follow the pointer", () => {
    const events: string[] = [];
    const start = () => events.push("start");
    const end = () => events.push("end");
    window.addEventListener(CAROUSEL_STEP_START, start);
    window.addEventListener(CAROUSEL_STEP_END, end);
    render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });
    expect(events).toEqual(["start"]);

    finishStep();
    expect(events).toEqual(["start", "end"]);

    window.removeEventListener(CAROUSEL_STEP_START, start);
    window.removeEventListener(CAROUSEL_STEP_END, end);
  });

  it("says how long the run is, a far step's included", () => {
    const runs: number[] = [];
    const start = (event: Event) => runs.push(stepRunMs(event));
    window.addEventListener(CAROUSEL_STEP_START, start);
    render(<HomeCarousel items={ITEMS} />);

    fireEvent.click(host("Titles"));
    finishStep();
    fireEvent.click(host("Systems"));
    expect(runs).toEqual([
      stepDuration(DEFAULT_SETTINGS.duration, 1),
      stepDuration(DEFAULT_SETTINGS.duration, 3),
    ]);

    window.removeEventListener(CAROUSEL_STEP_START, start);
  });

  it("names each slide's study by slug, copies included", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);
    fireEvent.keyDown(host("Systems"), { key: "ArrowLeft" });
    const ghosts = [...container.querySelectorAll<HTMLElement>("[data-ghost]")];
    expect(ghosts.length).toBeGreaterThan(0);
    for (const el of slides()) {
      const item = ITEMS.find(({ title }) =>
        el.getAttribute("aria-label")?.endsWith(`: ${title}`),
      )!;
      expect(el.dataset.item).toBe(
        item.kind === "work" ? item.slug : undefined,
      );
    }
  });

  it("drops the hover ring for the length of a step, and not for keyboard focus", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);
    const row = container.querySelector<HTMLElement>(".car-row")!;
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );

    expect(row).not.toHaveAttribute("data-ring-quench");

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });
    expect(row).toHaveAttribute("data-ring-quench");

    finishStep();
    expect(row).not.toHaveAttribute("data-ring-quench");

    // The ring goes at once (no transition), the frame and the glow only, and a
    // keyboard-focused host keeps its ring.
    const rule = css.match(
      /\.car-row\[data-ring-quench\]\s*([^{]*)\{([^}]*)\}/,
    );
    expect(rule?.[1]).toContain(":not(:focus-visible)");
    expect(rule?.[1]).toContain(":not(:has(:focus-visible))");
    expect(rule?.[1]).toMatch(/:is\(\.ring-frame, \.ring-glow\)/);
    expect(rule?.[2]).toMatch(/transition:\s*none/);
    expect(rule?.[2]).toMatch(/opacity:\s*0/);

    // The fill gives its hover growth back too, or the hovered card keeps a
    // 2.5px lip into the gutter while the row slides: the card boxes stay 12px
    // apart but the visible edge closes on the neighbour (pf-bw7).
    const surface = css.match(
      /\.car-row\[data-ring-quench\]\s*([^{]*\.ring-surface(?![\w-])[^{]*)\{([^}]*)\}/,
    );
    expect(surface?.[1]).toContain(":not(:focus-visible)");
    expect(surface?.[1]).toContain(":not(:has(:focus-visible))");
    expect(surface?.[2]).toMatch(/inset:\s*0/);
    expect(surface?.[2]).toMatch(/transition:\s*none/);
  });

  it("tells the page a step ended when the row unmounts mid-step", () => {
    const events: string[] = [];
    const start = () => events.push("start");
    const end = () => events.push("end");
    window.addEventListener(CAROUSEL_STEP_START, start);
    window.addEventListener(CAROUSEL_STEP_END, end);
    const { unmount } = render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });
    expect(events).toEqual(["start"]);

    unmount();

    expect(events).toEqual(["start", "end"]);

    window.removeEventListener(CAROUSEL_STEP_START, start);
    window.removeEventListener(CAROUSEL_STEP_END, end);
  });

  it("retargets a running step on an ease-out", () => {
    render(<HomeCarousel items={ITEMS} />);
    const first = host("Systems");

    fireEvent.keyDown(first, { key: "ArrowRight" });
    const before = recorded.length;
    fireEvent.keyDown(first, { key: "ArrowRight" });

    const retargeted = recorded
      .slice(before)
      .find((r) => hasProp(r, "--car-x"))!;
    // jsdom has no layout, so the interrupt cannot be planned from drawn poses: it lands the run and plays from rest on the configured ease (the spring is covered in carousel-retarget.test.ts).
    expect(retargeted.options.easing).toBe("cubic-bezier(0.25, 0.8, 0.25, 1)");
  });
});

describe("edge blur", () => {
  it("a step fades the row's edge mask, with no overlay elements", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);
    const row = container.querySelector<HTMLElement>(".car-row")!;
    expect(container.querySelector(".car-edge")).toBeNull();
    expect(recorded).toHaveLength(0);
    expect(row).not.toHaveAttribute("data-stepping");

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });

    expect(row).toHaveAttribute("data-stepping");
    const fades = recorded.filter(
      (r) =>
        r.target === row &&
        Array.isArray(r.keyframes) &&
        r.keyframes.length > 1,
    );
    expect(fades).toHaveLength(1);
    expect(fades[0].target).toBe(row);
    expect(fades[0].options.duration).toBe(900);
    expect(
      (fades[0].keyframes as unknown as { "--car-rm": number }[]).at(-1),
    ).toMatchObject({ "--car-rm": 0 });

    finishStep();
    expect(row).not.toHaveAttribute("data-stepping");
  });

  it("edge blurs only the cards coming in through the left end", () => {
    render(<HomeCarousel items={ITEMS} />);

    // A step back brings a card in through the left end: it blurs as a whole.
    fireEvent.keyDown(host("Systems"), { key: "ArrowLeft" });

    const blurred = recorded.filter((r) => hasProp(r, "filter"));
    expect(blurred.length).toBeGreaterThan(0);
    for (const r of blurred) {
      expect(r.target.classList).toContain("car-slide");
      const [from] = r.keyframes["--car-x"] as string[];
      expect(parseFloat(from)).toBeLessThan(0);
    }
  });

  it("gives a card crossing the right end the peek's right edge, nothing switched at the settle", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );

    fireEvent.keyDown(host("Systems"), { key: "ArrowRight" });

    // Its strength is animated on the card for the run, and the mask is the
    // peek's own right-edge rule (no whole-card blur, no per-card melt).
    const edgeCards = container.querySelectorAll(
      ".car-slide[data-edge-right]:not([data-ghost])",
    );
    const animated = recorded.filter(
      (r) =>
        Array.isArray(r.keyframes) &&
        (r.keyframes as Record<string, unknown>[]).some((k) => "--car-re" in k),
    );
    expect(animated.length).toBe(edgeCards.length);
    expect(recorded.some((r) => hasProp(r, "filter"))).toBe(false);
    expect(css).toMatch(
      /\.car-slide\[data-edge-right\]\s*\{\s*--car-fade:\s*var\(--car-re\)/,
    );
    expect(css).not.toMatch(
      /car-cross-r|car-cross-blur|data-cross-right|--car-xk|--car-xe/,
    );
  });

  it("fades a slim card's content at its right edge, the blur copies included", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );

    // The clip is the container the fade measures the drawn width against.
    expect(css).toMatch(/\.car-clip\s*\{\s*container-type:\s*size;?\s*\}/);
    const rule = css.match(/\.car-clip \.car-content\s*\{([^}]*)\}/)?.[1];
    // 28px at most, zero once the card is drawn at the wide slot's width.
    expect(rule).toMatch(
      /--se-f:\s*clamp\(0px,\s*calc\(var\(--car-wide, 100cqw\) - 100cqw\),\s*28px\)/,
    );
    expect(rule).toMatch(/mask-image:\s*linear-gradient\(\s*to right,/);
    expect(rule).toMatch(/transparent 100cqw\s*\)/);
    expect(css).not.toMatch(/data-slim-edge/);

    // The right edge's blur strip is a copy of the same content; it must sit
    // under the same rule, or it paints the slice back over the fade.
    const copy = container.querySelector(
      ".car-slide:not([data-ghost]) [data-peek-blur] > .car-peek-blur-copy > .car-content",
    );
    expect(copy).not.toBeNull();
    for (const content of container.querySelectorAll(".car-content")) {
      expect(content.closest(".car-clip")).not.toBeNull();
    }
  });

  it("caps the edge blur at 2.5px and promotes only the blurred cards, only during the step", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );

    fireEvent.keyDown(host("Systems"), { key: "ArrowLeft" });

    const blurred = recorded.filter((r) => hasProp(r, "filter"));
    for (const r of blurred) {
      expect(r.keyframes.filter?.some((f) => f === "blur(2.50px)")).toBe(true);
      expect(r.target).toHaveAttribute("data-edge-blur");
    }
    expect(container.querySelectorAll("[data-edge-blur]")).toHaveLength(
      blurred.length,
    );
    // The css hints will-change only while a step or a peek is on, never at
    // rest. (A step that lands in the peek arrangement runs without the row
    // mask, so it needs the promotion under [data-peeking] too.)
    expect(css).toMatch(
      /\.car-row\[data-stepping\] \.car-slide\[data-edge-blur\],\s*\.car-row\[data-peeking\] \.car-slide\[data-edge-blur\]\s*\{\s*will-change:\s*filter/,
    );
    expect(css).not.toMatch(/\.car-slide\s*\{[^}]*will-change/);

    finishStep();
    expect(container.querySelectorAll("[data-edge-blur]")).toHaveLength(0);
  });

  it("ignores the old ?blur= and ?sliver= switches: it is always crop and edge", () => {
    window.history.pushState({}, "", "/?blur=none&sliver=grey");
    const { container } = render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(host("Systems"), { key: "ArrowLeft" });

    // The row still masks and the leaving/entering cards still blur.
    const row = container.querySelector<HTMLElement>(".car-row")!;
    expect(row).toHaveAttribute("data-stepping");
    expect(
      recorded.filter((r) => r.target === row && Array.isArray(r.keyframes)),
    ).toHaveLength(1);
    expect(recorded.some((r) => hasProp(r, "filter"))).toBe(true);
    // No sliver fill layer exists at all any more.
    expect(container.querySelector(".car-grey, [data-car-grey]")).toBeNull();
  });
});

describe("interrupts", () => {
  it("retargets a running step without queueing another", () => {
    render(<HomeCarousel items={ITEMS} />);
    const first = host("Systems");

    fireEvent.keyDown(first, { key: "ArrowRight" });
    const firstRun = [...recorded];

    fireEvent.keyDown(first, { key: "ArrowRight" });

    // The first run was cancelled in place; there is one run at a time.
    for (const record of firstRun) expect(record.cancel).toHaveBeenCalled();
    expect(frontTitle()).toBe("Type");

    // A stale clock from the cancelled run cannot end the new one.
    firstRun
      .filter((r) => r.target.classList.contains("car-row"))
      .forEach((r) => r.onfinish?.());
    const live = recorded
      .slice(firstRun.length)
      .filter((r) => r.cancel.mock.calls.length === 0);
    expect(live.length).toBeGreaterThan(0);

    finishStep();
    for (const record of live) expect(record.cancel).toHaveBeenCalled();
  });
});

describe("keyboard focus across a wrap (pf-3x9.136)", () => {
  it("backward wrap: focus stays on a visible card during the run, lands on the real first card at settle", () => {
    render(<HomeCarousel items={ITEMS} />);
    const first = host("Systems");
    first.focus();

    // Back from the first card wraps "More work soon" in: a ghost enters slot 0
    // while the real card parks off the right end.
    fireEvent.keyDown(first, { key: "ArrowLeft" });
    expect(document.querySelector("[data-ghost]")).toBeInTheDocument();
    const parked = host("More work soon");
    expect(document.activeElement).not.toBe(parked);
    // Parked on the stable section, not left on a card that slides away.
    expect(document.activeElement).toBe(
      screen.getByRole("region", { name: "Selected work" }),
    );

    finishStep();
    expect(document.activeElement).toBe(host("More work soon"));
    expect(frontTitle()).toBe("More work soon");
  });

  it("forward wrap and a plain step still focus the arriving card at once", () => {
    render(<HomeCarousel items={ITEMS} />);
    const first = host("Systems");
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(document.activeElement).toBe(host("Titles"));
    finishStep();
    expect(document.activeElement).toBe(host("Titles"));
  });

  it("does not take focus at settle when a pointer step interrupted the keyboard one", () => {
    render(<HomeCarousel items={ITEMS} />);
    const first = host("Systems");
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowLeft" });
    fireEvent.click(host("Titles"), { detail: 1 });
    (document.activeElement as HTMLElement).blur();
    finishStep();
    expect(document.activeElement).toBe(document.body);
  });
});
