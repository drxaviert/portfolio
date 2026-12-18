import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeCarousel } from "./home-carousel";
import type { CarouselItem } from "./home-carousel";

const ITEMS: CarouselItem[] = [
  { kind: "work", slug: "ai-agents-google", title: "Systems" },
  { kind: "work", slug: "klaris", title: "Titles" },
  { kind: "work", slug: "shapes-in-motion", title: "Type" },
  { kind: "work", slug: "niod", title: "Skin" },
  { kind: "placeholder", title: "More work soon" },
];

type Recorded = {
  target: Element;
  keyframes: Record<string, unknown[]>;
  onfinish: (() => void) | null;
};
let recorded: Recorded[] = [];

function stubMatchMedia(opts: { reduce?: boolean; hover?: boolean } = {}) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches:
        (!!opts.reduce && query.includes("prefers-reduced-motion")) ||
        (!!opts.hover && query.includes("hover: hover")) ||
        (!!opts.hover && query.includes("pointer: fine")),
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
  stubMatchMedia();
  Element.prototype.animate = function animate(
    this: Element,
    keyframes: Recorded["keyframes"],
  ) {
    const record = {
      target: this,
      keyframes,
      onfinish: null,
      cancel: vi.fn(),
    } as Recorded;
    recorded.push(record);
    return record as unknown as Animation;
  } as unknown as typeof Element.prototype.animate;
});

afterEach(() => {
  vi.unstubAllGlobals();
  // @ts-expect-error jsdom has no animate; remove the stub
  delete Element.prototype.animate;
});

const slides = () =>
  screen
    .getAllByRole("group")
    .filter((el) => el.dataset.slot !== undefined && !el.dataset.ghost);

const title = (el: Element) => el.getAttribute("aria-label")!.split(": ")[1];
const frontTitle = () => title(slides().find((el) => el.dataset.slot === "0")!);
const hostOf = (name: string) =>
  slides()
    .find((el) => title(el) === name)!
    .querySelector<HTMLElement>(".car-host")!;

describe("vertical HomeCarousel markup", () => {
  it("is a carousel of three visible slots with the rest waiting", () => {
    const { container } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );

    const region = screen.getByRole("region", { name: "Selected work" });
    expect(region).toHaveAttribute("aria-roledescription", "carousel");
    expect(region).toHaveAttribute("data-orientation", "vertical");
    expect(region.className).toContain("md:hidden");
    expect(container.querySelector(".car-row")).toHaveAttribute(
      "data-orientation",
      "vertical",
    );
    expect(container.querySelector(".car-row")).not.toHaveAttribute(
      "data-slots",
    );
    expect(container.querySelectorAll(".car-guide > div")).toHaveLength(3);

    const bySlot = slides().sort(
      (a, b) => Number(a.dataset.slot) - Number(b.dataset.slot),
    );
    expect(bySlot.map(title)).toEqual([
      "Systems",
      "Titles",
      "Type",
      "Skin",
      "More work soon",
    ]);
    // Slots 3+ wait off the stack and are not reachable.
    expect(bySlot.filter((el) => el.hasAttribute("inert"))).toHaveLength(2);
    expect(bySlot[3]).toHaveAttribute("data-offscreen");
  });

  it("keeps the main card a link and turns the small ones into buttons", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    const main = hostOf("Systems");
    expect(main).toHaveAttribute("href", "/work/ai-agents-google");
    expect(main).toHaveAttribute("aria-label", "Systems");
    expect(main).not.toHaveAttribute("role");

    for (const name of ["Titles", "Type"]) {
      const sliver = hostOf(name);
      expect(sliver).toHaveAttribute("role", "button");
      expect(sliver).toHaveAttribute("aria-label", `Show ${name}`);
    }
    expect(slides().some((el) => el.getAttribute("aria-hidden"))).toBe(false);
  });

  it("answers Space on a small card like a button", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    fireEvent.keyDown(hostOf("Titles"), { key: " " });
    expect(frontTitle()).toBe("Titles");
  });

  it("lays out only the slots a short list fills", () => {
    const { container, rerender } = render(
      <HomeCarousel items={ITEMS.slice(0, 2)} orientation="vertical" />,
    );
    expect(container.querySelector(".car-row")).toHaveAttribute(
      "data-slots",
      "2",
    );
    expect(container.querySelectorAll(".car-guide > div")).toHaveLength(2);

    rerender(<HomeCarousel items={ITEMS.slice(0, 3)} orientation="vertical" />);
    // Three items fill the stack's three slots.
    expect(container.querySelector(".car-row")).not.toHaveAttribute(
      "data-slots",
    );
    expect(container.querySelectorAll(".car-guide > div")).toHaveLength(3);
  });

  it("never renders the hover peek, even for a pointer that hovers", () => {
    stubMatchMedia({ hover: true });
    const { container } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );
    expect(container.querySelector(".car-peek")).toBeNull();
    expect(container.querySelector("[data-peek-blur]")).toBeNull();
  });

  it("leaves the horizontal row as it was", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);

    expect(container.querySelectorAll(".car-guide > div")).toHaveLength(4);
    expect(screen.getByRole("region")).toHaveAttribute(
      "data-orientation",
      "horizontal",
    );
    expect(hostOf("Titles")).not.toHaveAttribute("role");
    expect(hostOf("Titles")).toHaveAttribute("aria-label", "Titles");
  });
});

describe("vertical stepping", () => {
  it("steps by the tapped card's slot and cancels its navigation", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    expect(fireEvent.click(hostOf("Type"))).toBe(false);
    expect(frontTitle()).toBe("Type");
  });

  it("lets the main card's link open", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    expect(fireEvent.click(hostOf("Systems"))).toBe(true);
    expect(recorded).toHaveLength(0);
  });

  it("steps with Up and Right forward, Down and Left back", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);
    const region = screen.getByRole("region");

    fireEvent.keyDown(region, { key: "ArrowUp" });
    expect(frontTitle()).toBe("Titles");
    fireEvent.keyDown(region, { key: "ArrowRight" });
    expect(frontTitle()).toBe("Type");
    fireEvent.keyDown(region, { key: "ArrowDown" });
    expect(frontTitle()).toBe("Titles");
    fireEvent.keyDown(region, { key: "ArrowLeft" });
    expect(frontTitle()).toBe("Systems");
  });

  it("does not take Up and Down on the horizontal row", () => {
    render(<HomeCarousel items={ITEMS} />);

    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowUp" });
    expect(frontTitle()).toBe("Systems");
  });

  it("plays the step on the height axis, with the engine's own clock", () => {
    const { container } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowUp" });

    const moved = recorded.filter((r) => "--car-x" in r.keyframes);
    expect(moved.length).toBeGreaterThan(0);
    // The card box is written on the height, never the width.
    const slide = container.querySelector<HTMLElement>("[data-clipped]")!;
    expect(slide.style.width).toBe("");
    expect(slide.style.getPropertyValue("--car-r")).not.toBe("");
    expect(recorded.some((r) => r.target.classList.contains("car-row"))).toBe(
      true,
    );
  });

  it("crossfades under reduced motion: no card moves", () => {
    stubMatchMedia({ reduce: true });
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowUp" });
    expect(frontTitle()).toBe("Titles");
    expect(recorded.some((r) => "--car-x" in r.keyframes)).toBe(false);
    expect(recorded.some((r) => "opacity" in r.keyframes)).toBe(true);
  });

  it("wraps backward past the first card", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowDown" });
    expect(frontTitle()).toBe("More work soon");
    const ghosts = screen
      .getAllByRole("group", { hidden: true })
      .filter((el) => el.hasAttribute("data-ghost"));
    // A seam copy is plain DOM, hidden from assistive tech.
    for (const ghost of ghosts) {
      expect(ghost).toHaveAttribute("aria-hidden", "true");
      expect(ghost).toHaveAttribute("inert");
    }
  });

  it("settles a step on the clock's finish and lands every card", () => {
    const { container } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowUp" });
    const clock = recorded.filter((r) =>
      r.target.classList.contains("car-row"),
    );
    act(() => clock.at(-1)?.onfinish?.());

    expect(container.querySelector(".car-row")).not.toHaveAttribute(
      "data-stepping",
    );
    expect(frontTitle()).toBe("Titles");
  });
});

/** A pointer event jsdom can dispatch (see carousel-swipe.test.ts). */
function pointer(
  type: string,
  target: Element,
  at: { x: number; y: number; t: number },
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: at.x,
    clientY: at.y,
  });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    isPrimary: { value: true },
    pointerType: { value: "touch" },
    timeStamp: { value: at.t },
  });
  act(() => {
    target.dispatchEvent(event);
  });
}

function swipe(target: Element, from: [number, number], to: [number, number]) {
  pointer("pointerdown", target, { x: from[0], y: from[1], t: 0 });
  for (let i = 1; i <= 6; i++) {
    pointer("pointermove", target, {
      x: from[0] + ((to[0] - from[0]) * i) / 6,
      y: from[1] + ((to[1] - from[1]) * i) / 6,
      t: i * 50,
    });
  }
  pointer("pointerup", target, { x: to[0], y: to[1], t: 300 });
}

describe("vertical swipe", () => {
  it("steps forward on a downward swipe that starts on a small card", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    swipe(hostOf("Titles"), [100, 100], [100, 190]);
    expect(frontTitle()).toBe("Titles");
    // A step is one card, however far the finger went.
    swipe(hostOf("Type"), [100, 190], [100, 100]);
    expect(frontTitle()).toBe("Systems");
  });

  it("steps on a horizontal swipe anywhere, the main card included", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    swipe(hostOf("Systems"), [100, 300], [190, 300]);
    expect(frontTitle()).toBe("Titles");
    swipe(hostOf("Titles"), [190, 300], [100, 300]);
    expect(frontTitle()).toBe("Systems");
  });

  it("leaves a vertical drag over the main card to the page", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    swipe(hostOf("Systems"), [100, 300], [100, 420]);
    expect(frontTitle()).toBe("Systems");
  });

  it("swallows the click after a drag so it does not open or jump", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    swipe(hostOf("Systems"), [100, 300], [100, 312]);
    // A drag of 12px steps nothing (under 40px, slow) and swallows its click.
    expect(frontTitle()).toBe("Systems");
    expect(fireEvent.click(hostOf("Systems"))).toBe(false);
    // The next, plain click opens as before.
    expect(fireEvent.click(hostOf("Systems"))).toBe(true);
  });

  it("does not bind a swipe on the horizontal row", () => {
    render(<HomeCarousel items={ITEMS} />);

    swipe(hostOf("Titles"), [100, 100], [100, 190]);
    expect(frontTitle()).toBe("Systems");
  });
});
