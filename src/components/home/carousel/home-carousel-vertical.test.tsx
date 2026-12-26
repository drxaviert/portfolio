import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
  currentTime?: number;
  pause: ReturnType<typeof vi.fn>;
  play: ReturnType<typeof vi.fn>;
  effect: { updateTiming: ReturnType<typeof vi.fn> };
};
let recorded: Recorded[] = [];

function stubMatchMedia(
  opts: { reduce?: boolean; hover?: boolean; short?: boolean } = {},
) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches:
        (!!opts.reduce && query.includes("prefers-reduced-motion")) ||
        (!!opts.hover && query.includes("hover: hover")) ||
        (!!opts.hover && query.includes("pointer: fine")) ||
        (!!opts.short && query.includes("max-height")),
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
      pause: vi.fn(),
      play: vi.fn(),
      effect: { updateTiming: vi.fn() },
    } as unknown as Recorded;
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
    // No left-edge (peek) layer; the top card's right-edge layer is the stack's own.
    expect(
      container.querySelector('[data-peek-blur][data-edge="left"]'),
    ).toBeNull();
  });

  it("leaves the horizontal row's layout as it was", () => {
    const { container } = render(<HomeCarousel items={ITEMS} />);

    expect(container.querySelectorAll(".car-guide > div")).toHaveLength(4);
    expect(screen.getByRole("region")).toHaveAttribute(
      "data-orientation",
      "horizontal",
    );
    // Roles and names are one rule for both (home-carousel.test.tsx).
    expect(hostOf("Titles")).toHaveAttribute("role", "button");
    expect(hostOf("Titles")).toHaveAttribute("aria-label", "Show Titles");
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

describe("vertical far-end (top) edge treatment", () => {
  const layerOf = (el: Element) =>
    el.querySelector<HTMLElement>("[data-peek-blur]");

  it("puts the row's right-edge blur layer on the top card, decorative, nothing on the others", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    const top = slides().find((el) => el.dataset.slot === "2")!;
    const layer = layerOf(top)!;
    expect(layer).not.toBeNull();
    expect(layer).toHaveAttribute("data-edge", "right");
    expect(layer).toHaveAttribute("aria-hidden", "true");
    // The same layer the row's right end carries: one mechanism.
    expect(layer.className).toBe("car-peek-blur");
    for (const slot of ["0", "1", "3", "4"]) {
      const el = slides().find((s) => s.dataset.slot === slot)!;
      expect(layerOf(el)).toBeNull();
    }
    // Resting: no strength, so no visible edge until a card crosses.
    expect(top).not.toHaveAttribute("data-edge-right");
  });

  it("animates the strength and the layer together on every card crossing the top, and never filters the card", () => {
    const { container } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowUp" });

    const edgeCards = container.querySelectorAll(
      ".car-slide[data-edge-right]:not([data-ghost])",
    );
    const strength = recorded.filter((r) =>
      JSON.stringify(r.keyframes).includes("--car-re"),
    );
    expect(strength.length).toBe(edgeCards.length);
    // The whole-card filter is never the stack's edge treatment.
    expect(JSON.stringify(recorded.map((r) => r.keyframes))).not.toContain(
      '"filter"',
    );
    for (const card of edgeCards) {
      expect(layerOf(card)).not.toBeNull();
      expect(card.querySelector("[data-peek-blur]")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    }
  });

  it("runs every face's main-ness (--fc-m) on the step's own run, so it is scrubbed and cancelled with the cards", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);
    // The faces are portalled in by FeatureCards; stand one in per real card.
    for (const el of slides()) {
      const face = document.createElement("div");
      face.className = "fc-face";
      face.style.setProperty("--fc-m", el.dataset.slot === "0" ? "1" : "0");
      el.querySelector(".car-host")?.appendChild(face);
    }
    const faceOf = (name: string) =>
      slides()
        .find((el) => title(el) === name)!
        .querySelector<HTMLElement>(".fc-face")!;
    const leaving = faceOf(frontTitle());
    const entering = faceOf(
      title(slides().find((el) => el.dataset.slot === "1")!),
    );

    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowUp" });

    const runs = (el: Element) =>
      recorded.filter(
        (r) => r.target === el && "--fc-m" in (r.keyframes as object),
      );
    expect(runs(leaving).map((r) => r.keyframes["--fc-m"])).toEqual([
      ["1", "0"],
    ]);
    expect(runs(entering).map((r) => r.keyframes["--fc-m"])).toEqual([
      ["0", "1"],
    ]);
    // Nobody else changes.
    const moving = recorded.filter((r) => "--fc-m" in (r.keyframes as object));
    expect(moving).toHaveLength(2);
  });

  // pf-ay5.28: a backward step brings its card in as a seam copy, and the
  // copy's face is mounted later by the feature cards, so the step cannot
  // animate it. Its main-ness is on its slide (--fc-sm), which the face follows.
  it("runs the entering seam copy's main-ness (--fc-sm, on its slide) on the step's own run", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowDown" });

    const ghosts = screen
      .getAllByRole("group", { hidden: true })
      .filter((el) => el.hasAttribute("data-ghost"));
    const entering = ghosts.filter((g) =>
      recorded.some(
        (r) => r.target === g && "--fc-sm" in (r.keyframes as object),
      ),
    );
    expect(entering).toHaveLength(1);
    expect(
      recorded
        .filter(
          (r) =>
            r.target === entering[0] && "--fc-sm" in (r.keyframes as object),
        )
        .map((r) => r.keyframes["--fc-sm"]),
    ).toEqual([["0", "1"]]);
  });

  it("gives a wrap's seam copy no layer, as in the row", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowDown" });

    const ghosts = screen
      .getAllByRole("group", { hidden: true })
      .filter((el) => el.hasAttribute("data-ghost"));
    for (const ghost of ghosts) {
      expect(layerOf(ghost)).toBeNull();
      expect(ghost).not.toHaveAttribute("data-edge-right");
    }
  });

  it("plays no edge animation under reduced motion", () => {
    stubMatchMedia({ reduce: true });
    const { container } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowUp" });

    expect(container.querySelector("[data-edge-right]")).toBeNull();
    expect(
      recorded.some((r) => JSON.stringify(r.keyframes).includes("--car-re")),
    ).toBe(false);
  });

  // pf-h2p.81: the server's css must already be the geometry the script writes,
  // placed the same way. scripts/layout-shift.mjs measures it in a browser.
  it("stands in its final geometry before the script has measured", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    ).replace(/\r\n/g, "\n");
    const block = (selector: string) => {
      const at = css.indexOf(`\n${selector} {`);
      expect(at, selector).toBeGreaterThan(-1);
      return css.slice(at, css.indexOf("\n}", at));
    };

    // The faces' length comes from the slots, not from the script.
    const stack = block('.car-row[data-orientation="vertical"]');
    expect(stack).toContain("--car-len: var(--home-stack-h);");
    expect(stack).toContain("--car-wide: calc(var(--u) * var(--c0));");

    // Moved by --car-x, as the script does. `bottom: X` first and --car-x
    // later is the same place on screen, but Chrome scores the switch.
    const waiting = block(
      '.car-row[data-orientation="vertical"]:not([data-ready]) .car-slide[data-slot]',
    );
    expect(waiting).toContain("--car-x: var(--slot-x, 0px);");
    expect(waiting).toContain("height: var(--slot-w, auto);");
    expect(waiting).not.toContain("bottom:");

    // One table of slots, read by the row and the stack.
    expect(css.match(/--slot-w: calc\(/g)).toHaveLength(4);
    // A percentage has no place in --car-x (a length): it would read as 0.
    for (const rule of css.matchAll(/--c-off: ([^;]+);/g))
      expect(rule[1]).not.toContain("100%");
  });

  it("claims touch for the stack, and the page only in a short viewport", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );
    const row = '.car-row[data-orientation="vertical"] {';
    const at = css.indexOf(row, css.indexOf("The vertical stack"));
    // Vertical only (Dat, 2026-12-21): the stack claims the vertical drag
    // and leaves the sideways pan and pinch zoom to the browser.
    expect(css.slice(at, css.indexOf("}", at))).toContain(
      "touch-action: pan-x pinch-zoom",
    );
    expect(css).toMatch(/\.car-slide \{\s*touch-action: pan-x pinch-zoom;/);
    expect(css).toMatch(
      /@media \(max-height: 467\.98px\) \{[^@]*touch-action: manipulation/,
    );
    expect(css).toMatch(
      /@media \(max-width: 767\.98px\) \{\s*:root:not\(\[data-home-covered\]\):has\(\[data-home-root\]\),\s*:root:not\(\[data-home-covered\]\):has\(\[data-home-root\]\) body \{\s*overscroll-behavior: none;/,
    );
  });

  // pf-ay5.29: the bottom edge is the desktop BlurStack in a sibling box, never
  // a mask or clip on an ancestor of the video.
  it("softens the bottom edge with a sibling blur box, not a mask over the cards", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );
    const flat = css.replace(/\s+/g, " ");
    expect(flat).toMatch(
      /section\[data-orientation="vertical"\] > \.car-stack-blur \{ display: block; position: absolute;[^}]*pointer-events: none; visibility: hidden;/,
    );
    expect(flat).not.toMatch(/data-bottom-fade/);
    // The box carries no mask/clip of its own; only its bands do (a mask on the
    // box would make the bands a backdrop root and empty their backdrop).
    const box = flat.slice(
      flat.indexOf('section[data-orientation="vertical"] > .car-stack-blur {'),
    );
    expect(box.slice(0, box.indexOf("}"))).not.toMatch(/mask|clip-path/);
  });

  // pf-ay5.31: strength is the bands' own opacity (animated with the run), 0 at
  // rest; never a per-frame radius, an opacity on the box, or a hard on/off.
  it("fades the blur on the bands' opacity, not a radius or the box", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );
    const flat = css.replace(/\s+/g, " ");
    expect(flat).toMatch(/\.car-stack-blur \.wd-blur-band \{ opacity: 0; \}/);
    expect(flat).not.toMatch(/--car-bm/);
    const box = flat.slice(
      flat.indexOf('section[data-orientation="vertical"] > .car-stack-blur {'),
    );
    expect(box.slice(0, box.indexOf("}"))).not.toMatch(/opacity|transition/);
    expect(flat).toMatch(
      /prefers-reduced-motion: reduce\) \{ section\[data-orientation="vertical"\] > \.car-stack-blur \{ display: none;/,
    );
  });

  it("renders the blur box only on the phone stack", () => {
    const { container, unmount } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );
    expect(container.querySelector(".car-stack-blur")).not.toBeNull();
    for (const edge of ["top", "bottom"]) {
      expect(
        container.querySelector(
          `.car-stack-blur[data-edge="${edge}"] [class*="wd-blur-band"]`,
        ),
      ).not.toBeNull();
    }
    expect(
      container.querySelectorAll(".car-stack-blur .wd-blur-band"),
    ).toHaveLength(12);
    unmount();
    const horizontal = render(<HomeCarousel items={ITEMS} />);
    expect(horizontal.container.querySelector(".car-stack-blur")).toBeNull();
  });

  it("is the row's mechanism turned: top, to bottom, the same width tokens", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );
    const block = css
      .slice(css.lastIndexOf("The stack's far end"))
      .split("*/")
      .slice(1)
      .join("*/");
    expect(block).toMatch(
      /\[data-edge-right\] \.car-frame \{\s*top: var\(--car-r\);/,
    );
    // The frame is a video ancestor: no mask on it (pf-ay5.32, pf-ay5.25).
    expect(block).toMatch(
      /\.car-frame \{\s*top: var\(--car-r\);\s*right: 0;[^}]*mask-image: none;/,
    );
    expect(block).toMatch(/to bottom/);
    expect(block).toMatch(/--peek-fade-right/);
    expect(block).toMatch(/--car-ov/);
    expect(block).not.toMatch(/to left|to right/);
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

  // Decision (Dat, 2026-12-21, pf-h2p.32): the stack is vertical only.
  it("ignores a horizontal swipe anywhere, the main card included", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    swipe(hostOf("Systems"), [100, 300], [190, 300]);
    expect(frontTitle()).toBe("Systems");
    swipe(hostOf("Titles"), [190, 300], [100, 300]);
    expect(frontTitle()).toBe("Systems");
  });

  it("steps on a vertical drag over the main card (the page does not scroll)", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);

    swipe(hostOf("Systems"), [100, 300], [100, 420]);
    expect(frontTitle()).toBe("Titles");
  });

  it("leaves a vertical drag over the main card to the page in a short viewport", () => {
    stubMatchMedia({ short: true });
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

  it("a tap on a resting stack opens as before", () => {
    render(<HomeCarousel items={ITEMS} orientation="vertical" />);
    const main = hostOf("Systems");
    pointer("pointerdown", main, { x: 100, y: 300, t: 0 });
    pointer("pointerup", main, { x: 100, y: 300, t: 40 });
    expect(fireEvent.click(main, { detail: 1 })).toBe(true);
  });

  it("does not bind a swipe on the horizontal row", () => {
    render(<HomeCarousel items={ITEMS} />);

    swipe(hostOf("Titles"), [100, 100], [100, 190]);
    expect(frontTitle()).toBe("Systems");
  });
});

describe("vertical slide", () => {
  // The stack laid out: 360 x 600, slots measured off the guide from the
  // bottom edge (main 300 tall, then 140 and 60).
  const SLOTS = [
    { x: 0, h: 300 },
    { x: 312, h: 140 },
    { x: 464, h: 60 },
  ];
  const rect = (l: number, t: number, w: number, h: number) =>
    ({
      left: l,
      top: t,
      width: w,
      height: h,
      right: l + w,
      bottom: t + h,
      x: l,
      y: t,
      toJSON: () => ({}),
    }) as DOMRect;
  let original: typeof Element.prototype.getBoundingClientRect;

  beforeEach(() => {
    original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.classList.contains("car-row")) return rect(0, 0, 360, 600);
      if (this.parentElement?.classList.contains("car-guide")) {
        const slot =
          SLOTS[Array.from(this.parentElement.children).indexOf(this)];
        return slot
          ? rect(0, 600 - slot.x - slot.h, 360, slot.h)
          : rect(0, 0, 0, 0);
      }
      return rect(0, 0, 0, 0);
    };
  });
  afterEach(() => {
    Element.prototype.getBoundingClientRect = original;
  });

  const row = (container: HTMLElement) =>
    container.querySelector<HTMLElement>(".car-row")!;
  let frames: (() => void)[] = [];
  /** Runs the frame the gesture asked for (the scrub is once per frame). */
  const rafFlush = () =>
    act(() => {
      const run = frames;
      frames = [];
      run.forEach((cb) => cb());
    });

  function mount() {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => {
      frames[id - 1] = () => {};
    });
    return render(<HomeCarousel items={ITEMS} orientation="vertical" />);
  }

  /** The drag's animations: every one the slide planned, paused. */
  const planned = () => recorded.filter((r) => r.pause.mock.calls.length > 0);

  it("holds the planned step paused and scrubs every animation to the finger", () => {
    const { container } = mount();
    const small = hostOf("Titles");

    pointer("pointerdown", small, { x: 100, y: 200, t: 0 });
    pointer("pointermove", small, { x: 100, y: 212, t: 20 });
    rafFlush();
    expect(row(container)).toHaveAttribute("data-dragging");
    expect(planned().length).toBeGreaterThan(1);

    pointer("pointermove", small, { x: 100, y: 262, t: 60 });
    rafFlush();
    rafFlush();
    // 50px from the lock point over a travel of 312: every animation sits at
    // the same progress of the run.
    const times = new Set(planned().map((r) => r.currentTime));
    expect(times.size).toBe(1);
    const duration = 900;
    expect([...times][0]).toBeCloseTo((50 / 312) * duration, 0);
    // The target arrangement is announced only when it commits.
    expect(screen.queryByText(/Showing Titles/)).toBeNull();
  });

  it("commits at p 0.7: re-times the same animations from the drawn poses", () => {
    const { container } = mount();
    const small = hostOf("Titles");

    pointer("pointerdown", small, { x: 100, y: 100, t: 0 });
    pointer("pointermove", small, { x: 100, y: 110, t: 100 });
    rafFlush();
    pointer("pointermove", small, { x: 100, y: 330, t: 900 });
    rafFlush();
    pointer("pointerup", small, { x: 100, y: 330, t: 1500 });

    const run = planned();
    expect(frontTitle()).toBe("Titles");
    expect(row(container)).not.toHaveAttribute("data-dragging");
    // Every card animation takes the retarget curve from the drawn progress;
    // the clock (last) keeps its time and only moves on.
    const cards = run.filter((r) => r.effect.updateTiming.mock.calls.length);
    expect(cards.length).toBe(run.length - 1);
    expect(cards[0].effect.updateTiming.mock.calls[0][0].easing).toMatch(
      /^linear\(0\.7/,
    );
    expect(run.every((r) => r.play.mock.calls.length === 1)).toBe(true);
    expect(screen.getByText("Showing Titles")).toBeInTheDocument();

    // The clock finishing lands the step at rest.
    act(() => run[run.length - 1].onfinish?.());
    expect(row(container)).not.toHaveAttribute("data-stepping");
    expect(frontTitle()).toBe("Titles");
  });

  it("cancels at p 0.2: back to the same offset, nothing announced", () => {
    const { container } = mount();
    const small = hostOf("Titles");

    pointer("pointerdown", small, { x: 100, y: 100, t: 0 });
    pointer("pointermove", small, { x: 100, y: 110, t: 100 });
    rafFlush();
    pointer("pointermove", small, { x: 100, y: 172, t: 900 });
    rafFlush();
    pointer("pointerup", small, { x: 100, y: 172, t: 1500 });

    const run = planned();
    expect(frontTitle()).toBe("Systems");
    // The cancel runs the last 20% of the clock, down to 0.
    const clock = run[run.length - 1];
    expect(clock.currentTime).toBeCloseTo(900 * (1 - 62 / 312), 0);
    expect(run[0].effect.updateTiming.mock.calls[0][0].easing).toMatch(
      /^linear\(0\.1987 0%, 0\.1987 80\.1/,
    );
    expect(screen.queryByText(/Showing/)).toBeNull();

    act(() => clock.onfinish?.());
    expect(row(container)).not.toHaveAttribute("data-stepping");
    expect(frontTitle()).toBe("Systems");
  });

  it("commits a fast flick from a short drag", () => {
    mount();
    const small = hostOf("Titles");

    pointer("pointerdown", small, { x: 100, y: 100, t: 0 });
    pointer("pointermove", small, { x: 100, y: 110, t: 100 });
    rafFlush();
    pointer("pointermove", small, { x: 100, y: 120, t: 120 });
    rafFlush();
    pointer("pointermove", small, { x: 100, y: 130, t: 140 });
    rafFlush();
    pointer("pointerup", small, { x: 100, y: 130, t: 140 });
    expect(frontTitle()).toBe("Titles");
  });

  it("swallows the click after a slide", () => {
    mount();
    const small = hostOf("Titles");

    pointer("pointerdown", small, { x: 100, y: 100, t: 0 });
    pointer("pointermove", small, { x: 100, y: 110, t: 100 });
    rafFlush();
    pointer("pointermove", small, { x: 100, y: 140, t: 900 });
    rafFlush();
    pointer("pointerup", small, { x: 100, y: 140, t: 1500 });
    expect(fireEvent.click(small)).toBe(false);
  });

  it("turning back through the lock point plans the step the other way", () => {
    mount();
    const small = hostOf("Titles");

    pointer("pointerdown", small, { x: 100, y: 200, t: 0 });
    pointer("pointermove", small, { x: 100, y: 212, t: 20 });
    rafFlush();
    pointer("pointermove", small, { x: 100, y: 240, t: 40 });
    rafFlush();
    expect(frontTitle()).toBe("Titles");
    pointer("pointermove", small, { x: 100, y: 190, t: 60 });
    rafFlush();
    // Now the step back: the item before the first is the last one.
    expect(frontTitle()).toBe("More work soon");
    pointer("pointercancel", small, { x: 100, y: 190, t: 70 });
    expect(frontTitle()).toBe("Systems");
  });

  it("drops to the same offset on a second finger and on window blur", () => {
    for (const drop of [
      (el: Element) => pointer("pointerdown", el, { x: 150, y: 100, t: 60 }),
      () => window.dispatchEvent(new Event("blur")),
    ]) {
      const { unmount } = mount();
      const small = hostOf("Titles");
      pointer("pointerdown", small, { x: 100, y: 100, t: 0 });
      pointer("pointermove", small, { x: 100, y: 110, t: 20 });
      rafFlush();
      pointer("pointermove", small, { x: 100, y: 180, t: 40 });
      rafFlush();
      expect(frontTitle()).toBe("Titles");
      if (drop.length) {
        // A second finger: not primary.
        const event = new MouseEvent("pointerdown", { bubbles: true });
        Object.defineProperties(event, {
          pointerId: { value: 2 },
          isPrimary: { value: false },
          pointerType: { value: "touch" },
        });
        act(() => void small.dispatchEvent(event));
      }
      drop(small);
      expect(frontTitle()).toBe("Systems");
      unmount();
    }
  });

  it("a key during a slide lets it go and steps from where the cards are", () => {
    const { container } = mount();
    const small = hostOf("Titles");

    pointer("pointerdown", small, { x: 100, y: 100, t: 0 });
    pointer("pointermove", small, { x: 100, y: 110, t: 20 });
    rafFlush();
    pointer("pointermove", small, { x: 100, y: 140, t: 40 });
    rafFlush();
    expect(frontTitle()).toBe("Titles");
    act(() => {
      fireEvent.keyDown(screen.getByRole("region", { name: "Selected work" }), {
        key: "ArrowLeft",
      });
    });
    // ArrowLeft is back from the arrangement the slide started from.
    expect(frontTitle()).toBe("More work soon");
    expect(row(container)).not.toHaveAttribute("data-dragging");
  });

  it("slides on a vertical drag over the main card", () => {
    mount();
    const main = hostOf("Systems");

    pointer("pointerdown", main, { x: 100, y: 300, t: 0 });
    pointer("pointermove", main, { x: 100, y: 312, t: 20 });
    rafFlush();
    pointer("pointermove", main, { x: 100, y: 360, t: 60 });
    rafFlush();
    expect(planned().length).toBeGreaterThan(1);
  });

  it("leaves a vertical drag over the main card to the page in a short viewport: no plan", () => {
    stubMatchMedia({ short: true });
    mount();
    const main = hostOf("Systems");

    pointer("pointerdown", main, { x: 100, y: 300, t: 0 });
    pointer("pointermove", main, { x: 100, y: 360, t: 40 });
    rafFlush();
    expect(planned()).toHaveLength(0);
  });

  it("does not slide on a horizontal drag over the main card", () => {
    mount();
    const main = hostOf("Systems");

    pointer("pointerdown", main, { x: 100, y: 300, t: 0 });
    pointer("pointermove", main, { x: 112, y: 300, t: 20 });
    rafFlush();
    pointer("pointermove", main, { x: 150, y: 300, t: 60 });
    rafFlush();
    expect(frontTitle()).toBe("Systems");
    expect(planned()).toHaveLength(0);
  });

  it("does not bind a slide on the horizontal row", () => {
    render(<HomeCarousel items={ITEMS} />);
    const small = hostOf("Titles");

    pointer("pointerdown", small, { x: 100, y: 100, t: 0 });
    pointer("pointermove", small, { x: 100, y: 140, t: 40 });
    rafFlush();
    expect(planned()).toHaveLength(0);
  });
});

describe("vertical stack resize mid-run (pf-3x9.139)", () => {
  // A phone toolbar sliding changes 100dvh, so the stack's LENGTH changes while
  // a step plays. The run must play on and the stack be re-measured once it
  // lands, not cut to rest at the resize.
  const SLOTS = [
    { x: 0, h: 300 },
    { x: 312, h: 140 },
    { x: 464, h: 60 },
  ];
  const rect = (l: number, t: number, w: number, h: number) =>
    ({
      left: l,
      top: t,
      width: w,
      height: h,
      right: l + w,
      bottom: t + h,
      x: l,
      y: t,
      toJSON: () => ({}),
    }) as DOMRect;
  let original: typeof Element.prototype.getBoundingClientRect;
  let originalObserver: typeof ResizeObserver;
  let length = 600;
  let width = 360;
  let rowCallbacks: (() => void)[] = [];

  beforeEach(() => {
    length = 600;
    width = 360;
    rowCallbacks = [];
    original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.classList.contains("car-row")) return rect(0, 0, width, length);
      if (this.parentElement?.classList.contains("car-guide")) {
        const slot =
          SLOTS[Array.from(this.parentElement.children).indexOf(this)];
        return slot
          ? rect(0, length - slot.x - slot.h, width, slot.h)
          : rect(0, 0, 0, 0);
      }
      return rect(0, 0, 0, 0);
    };
    originalObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(private callback: () => void) {}
      observe(target: Element) {
        if (target.classList.contains("car-row"))
          rowCallbacks.push(this.callback);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });
  afterEach(() => {
    Element.prototype.getBoundingClientRect = original;
    globalThis.ResizeObserver = originalObserver;
  });

  const rowOf = (container: HTMLElement) =>
    container.querySelector<HTMLElement>(".car-row")!;

  it("lets a step play on when only the stack's length changes, and re-measures when it lands", () => {
    const { container } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );
    expect(rowOf(container).style.getPropertyValue("--car-row-w")).toBe(
      "600px",
    );

    fireEvent.keyDown(hostOf("Systems"), { key: "ArrowUp" });
    const run = recorded.slice();
    expect(run.length).toBeGreaterThan(1);
    expect(rowOf(container)).toHaveAttribute("data-stepping");

    // The toolbar slides: the stack is 54px shorter in the middle of the run.
    length = 546;
    act(() => rowCallbacks.forEach((cb) => cb()));
    expect(rowOf(container)).toHaveAttribute("data-stepping");
    expect(
      run.every(
        (r) =>
          (r as unknown as { cancel: { mock: { calls: unknown[] } } }).cancel
            .mock.calls.length === 0,
      ),
    ).toBe(true);
    expect(rowOf(container).style.getPropertyValue("--car-row-w")).toBe(
      "600px",
    );

    // The run lands, then the stack is measured once at its new length.
    act(() => run[run.length - 1].onfinish?.());
    expect(rowOf(container)).not.toHaveAttribute("data-stepping");
    expect(rowOf(container).style.getPropertyValue("--car-row-w")).toBe(
      "546px",
    );
    expect(frontTitle()).toBe("Titles");
  });

  it("still re-measures at once when the width changes, or when nothing is running", () => {
    const { container } = render(
      <HomeCarousel items={ITEMS} orientation="vertical" />,
    );

    length = 560;
    act(() => rowCallbacks.forEach((cb) => cb()));
    expect(rowOf(container).style.getPropertyValue("--car-row-w")).toBe(
      "560px",
    );

    fireEvent.keyDown(hostOf("Systems"), { key: "ArrowUp" });
    width = 400;
    act(() => rowCallbacks.forEach((cb) => cb()));
    expect(rowOf(container)).not.toHaveAttribute("data-stepping");
  });
});
