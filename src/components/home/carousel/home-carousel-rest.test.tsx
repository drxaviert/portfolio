import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OVERLAY_CLOSING_EVENT } from "@/components/work/overlay-exit";
import { STACK_TOLERANCE, cubicBezier } from "./carousel-math";
import { HomeCarousel } from "./home-carousel";
import type { CarouselItem } from "./home-carousel";

/**
 * Runs cut short, end to end (pf-3x9.144): the component on a small stand-in
 * for the Web Animations API, so every frame's drawn cards can be read. Two
 * rules hold at any instant: an input or a landing never changes what is drawn
 * (nothing jumps), and no two cards lie over each other.
 */
const ITEMS: CarouselItem[] = [
  "Systems",
  "Titles",
  "Type",
  "Skin",
  "Maps",
  "Sound",
  "Print",
].map((title) => ({ kind: "work", slug: title.toLowerCase(), title }));

// ------------------------------------------------- a Web Animations stand-in

type Keys = { offset: number; value: number; unit: string }[];
type Playing = {
  target: Element;
  props: Map<string, Keys>;
  duration: number;
  ease: (t: number) => number;
  currentTime: number;
  paused: boolean;
  onfinish: (() => void) | null;
};
let playing: Playing[] = [];

function parseEase(css = "linear"): (t: number) => number {
  const bezier = css.match(/^cubic-bezier\((.*)\)$/);
  if (bezier) {
    const [a, b, c, d] = bezier[1].split(",").map(Number);
    return cubicBezier(a, b, c, d);
  }
  const list = css.match(/^linear\((.*)\)$/);
  if (!list) return (t) => t;
  const stops = list[1].split(",").map((stop) => {
    const [value, at] = stop.trim().split(" ");
    return { value: Number(value), at: Number.parseFloat(at) / 100 };
  });
  return (t) => {
    const next = stops.findIndex((stop) => stop.at >= t);
    if (next <= 0) return stops[next === 0 ? 0 : stops.length - 1].value;
    const a = stops[next - 1];
    const b = stops[next];
    return a.value + ((b.value - a.value) * (t - a.at)) / (b.at - a.at || 1);
  };
}

function parseKeys(input: unknown): Map<string, Keys> {
  const props = new Map<string, Keys>();
  const add = (prop: string, offset: number, raw: unknown) => {
    const value = Number.parseFloat(String(raw));
    if (!Number.isFinite(value)) return;
    const unit = String(raw).endsWith("px") ? "px" : "";
    props.set(prop, [...(props.get(prop) ?? []), { offset, value, unit }]);
  };
  if (Array.isArray(input)) {
    input.forEach((frame: Record<string, unknown>, i) => {
      const offset = (frame.offset as number) ?? i / (input.length - 1);
      for (const [prop, raw] of Object.entries(frame))
        if (prop !== "offset") add(prop, offset, raw);
    });
  } else {
    for (const [prop, list] of Object.entries(input as object))
      (list as unknown[]).forEach((raw, i, all) =>
        add(prop, i / (all.length - 1), raw),
      );
  }
  return props;
}

function drawnValue(el: Element, prop: string): string | null {
  for (const run of playing.toReversed()) {
    const keys = run.target === el ? run.props.get(prop) : undefined;
    if (!keys) continue;
    const p = run.ease(Math.min(run.currentTime / run.duration, 1));
    const next = Math.max(
      1,
      keys.findIndex((key) => key.offset >= p),
    );
    const a = keys[next - 1];
    const b = keys[next];
    const t = (p - a.offset) / (b.offset - a.offset || 1);
    return `${a.value + (b.value - a.value) * t}${b.unit}`;
  }
  return null;
}

// ---------------------------------------------------------------- the layout

const LAYOUT = {
  vertical: {
    length: 804,
    slots: [
      [0, 580],
      [592, 136],
      [740, 64],
    ],
  },
  horizontal: {
    length: 1136,
    slots: [
      [0, 753],
      [765, 180],
      [957, 83],
      [1052, 84],
    ],
  },
} as const;
type Side = keyof typeof LAYOUT;

function rectOf(el: Element): DOMRect {
  const row = el.closest<HTMLElement>(".car-row");
  const side = (row?.dataset.orientation ?? "horizontal") as Side;
  const { length, slots } = LAYOUT[side];
  const box = (x: number, w: number) =>
    side === "vertical"
      ? new DOMRect(0, length - x - w, 380, w)
      : new DOMRect(x, 0, w, 412);
  if (el === row) return box(0, length);
  if (el.parentElement?.classList.contains("car-guide")) {
    const slot = slots[Array.from(el.parentElement.children).indexOf(el)];
    return box(slot[0], slot[1]);
  }
  return new DOMRect();
}

let frames: (() => void)[] = [];

beforeEach(() => {
  window.history.pushState({}, "", "/");
  playing = [];
  frames = [];
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => frames.push(cb));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    frames[id - 1] = () => {};
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return rectOf(this);
    },
  );
  const computed = window.getComputedStyle.bind(window);
  vi.stubGlobal("getComputedStyle", (el: Element) => {
    const style = computed(el);
    return {
      filter: "none",
      opacity: drawnValue(el, "opacity") ?? style.opacity,
      getPropertyValue: (prop: string) =>
        drawnValue(el, prop) ?? style.getPropertyValue(prop),
    };
  });
  Element.prototype.animate = function (
    this: Element,
    keyframes: unknown,
    options: { duration: number; easing?: string },
  ) {
    const run = {
      target: this,
      props: parseKeys(keyframes),
      duration: options.duration,
      ease: parseEase(options.easing),
      currentTime: 0,
      paused: false,
      onfinish: null,
      pause: () => void (run.paused = true),
      play: () => void (run.paused = false),
      cancel: () => void (playing = playing.filter((other) => other !== run)),
      effect: {
        updateTiming: (timing: { easing: string }) =>
          void (run.ease = parseEase(timing.easing)),
      },
    };
    playing.push(run);
    return run as unknown as Animation;
  } as typeof Element.prototype.animate;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  // @ts-expect-error jsdom has no animate; remove the stub
  delete Element.prototype.animate;
});

// --------------------------------------------------------------- the reading

type Card = { title: string; x: number; w: number };

function setup(side: Side) {
  const { container } = render(
    <HomeCarousel items={ITEMS} orientation={side} />,
  );
  const row = container.querySelector<HTMLElement>(".car-row")!;
  const { length, slots } = LAYOUT[side];

  /** The cards drawn inside the row, near end first. */
  const drawn = (): Card[] =>
    Array.from(row.querySelectorAll<HTMLElement>(".car-slide"))
      .filter((el) => el.style.visibility !== "hidden" && !el.dataset.side)
      .map((el) => {
        const read = (prop: string) =>
          Number.parseFloat(getComputedStyle(el).getPropertyValue(prop)) || 0;
        const box = side === "vertical" ? el.style.height : el.style.width;
        return {
          title: el.getAttribute("aria-label")!.split(": ")[1],
          x: read("--car-x"),
          w: Number.parseFloat(box) - read("--car-r"),
        };
      })
      .filter((card) => card.x < length - 0.5 && card.x + card.w > 0.5)
      .sort((a, b) => a.x - b.x);

  const separate = (label: string) => {
    const cards = drawn();
    for (let i = 1; i < cards.length; i++) {
      const over = cards[i - 1].x + cards[i - 1].w - cards[i].x;
      expect(
        over,
        `${label}: ${cards[i - 1].title} over ${cards[i].title}`,
      ).toBeLessThanOrEqual(STACK_TOLERANCE);
    }
  };

  /** Runs `input` and checks that what is drawn did not change under it. */
  const still = (label: string, input: () => void) => {
    const before = drawn();
    act(input);
    const after = drawn();
    expect(
      after.map((card) => card.title),
      `${label}: cards on screen`,
    ).toEqual(before.map((card) => card.title));
    after.forEach((card, i) => {
      expect(card.x, `${label}: ${card.title} moved`).toBeCloseTo(
        before[i].x,
        0,
      );
      expect(card.w, `${label}: ${card.title} cropped`).toBeCloseTo(
        before[i].w,
        0,
      );
    });
  };

  const play = (ms: number, label: string) => {
    for (let t = 0; t < ms; t += 8) {
      const done: Playing[] = [];
      for (const run of playing) {
        if (run.paused) continue;
        run.currentTime = Math.min(run.currentTime + 8, run.duration);
        if (run.currentTime >= run.duration && run.onfinish) done.push(run);
      }
      separate(`${label} +${t}ms`);
      for (const run of done)
        still(`${label} landing`, () => {
          const finish = run.onfinish;
          run.onfinish = null;
          finish?.();
        });
    }
  };

  // `at` is along the side's own swipe axis: up/down on the stack, else left/right.
  const pointer = (type: string, at: number, t: number) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: side === "vertical" ? 100 : at,
      clientY: side === "vertical" ? at : 100,
    });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      isPrimary: { value: true },
      pointerType: { value: "touch" },
      timeStamp: { value: t },
    });
    row.dispatchEvent(event);
  };
  /** A drag of `by` px that rests before it lifts (no flick). */
  const drag = (by: number, label: string) => {
    still(`${label} touch`, () => {
      pointer("pointerdown", 300, 0);
      pointer("pointermove", 300 + Math.sign(by) * 10, 20);
    });
    for (const t of [40, 400])
      act(() => pointer("pointermove", 300 + Math.sign(by) * 10 + by, t));
    act(() => frames.splice(0).forEach((frame) => frame()));
    separate(`${label} held`);
    still(`${label} release`, () =>
      pointer("pointerup", 300 + Math.sign(by) * 10 + by, 400),
    );
  };
  const press = (key: string, label: string) =>
    still(`${label} ${key}`, () => {
      fireEvent.keyDown(row, { key });
    });

  /** Everything has landed on `first`, exactly on the slots. */
  const atRest = (first: string) => {
    expect(row).not.toHaveAttribute("data-stepping");
    const start = ITEMS.findIndex((item) => item.title === first);
    expect(drawn()).toEqual(
      slots.map(([x, w], slot) => ({
        title: ITEMS[(start + slot) % ITEMS.length].title,
        x,
        w,
      })),
    );
  };

  /** Taps the card in `slot`; true when the browser would follow its link. */
  const tap = (slot: number): boolean => {
    const host = row.querySelector(
      `.car-slide[data-slot="${slot}"]:not([data-ghost]) .car-host`,
    )!;
    let opens = false;
    // The link itself goes nowhere in a test.
    const stop = (event: Event) => {
      opens = !event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener("click", stop);
    act(() => {
      const down = new MouseEvent("pointerdown", { bubbles: true });
      Object.defineProperty(down, "pointerType", { value: "touch" });
      host.dispatchEvent(down);
    });
    fireEvent.click(host, { detail: 1 });
    window.removeEventListener("click", stop);
    return opens;
  };

  return { row, drawn, play, drag, press, tap, atRest };
}

// ------------------------------------------------------------------ the runs

describe("a tap on the main card while it lands (pf-3x9.145)", () => {
  for (const slot of [1, 2])
    it(`catches until the card from slot ${slot} is within 8px of home, then opens`, () => {
      // One stack per moment: a tap that opens holds the run.
      const at = (ms: number) => {
        const stack = setup("vertical");
        stack.tap(slot);
        stack.play(ms, "step");
        const [main] = stack.drawn().filter((card) => card.w > 100);
        const away = Math.max(
          Math.abs(main.x),
          Math.abs(main.x + main.w - 580),
        );
        const opens = stack.tap(0);
        cleanup();
        playing = [];
        return { away, opens };
      };
      const moments = [96, 200, 304, 400, 504, 600, 704, 800, 880].map(at);
      for (const { away, opens } of moments) expect(opens).toBe(away <= 8);
      // Both sides of the line, and well before the run is over.
      expect(moments.some(({ opens }) => opens)).toBe(true);
      // An accidental double-tap comes within ~300ms.
      expect(moments.slice(0, 3).some(({ opens }) => opens)).toBe(false);
    });

  it("leaves the cards at rest and unmarked after a study opened on a landing card", () => {
    const stack = setup("vertical");
    stack.tap(1);
    stack.play(720, "step");
    expect(stack.tap(0)).toBe(true);
    act(() => void window.dispatchEvent(new Event(OVERLAY_CLOSING_EVENT)));
    stack.atRest("Titles");
    // Nothing half-way is left written on a face or a card.
    expect(stack.row.innerHTML).not.toMatch(/--fc-s?m/);
    expect(playing).toHaveLength(0);
  });
});

describe("a study that never opens over a glide home", () => {
  it("lets the held glide finish", async () => {
    const stack = setup("vertical");
    stack.drag(400, "swipe");
    stack.play(120, "swipe");
    stack.drag(-50, "catch");
    let waited = 0;
    while (!stack.tap(0)) {
      stack.play(16, "home");
      expect((waited += 16)).toBeLessThan(350);
    }
    // Back before the reader landed: no overlay events, only the pop.
    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate"));
      await new Promise((done) => window.setTimeout(done, 0));
    });
    stack.play(1000, "released");
    stack.atRest("Titles");
  });
});

/** Every carousel number the phone answers a finger with, at this stack. */
describe("how far a slow drag has to go (pf-3x9.145)", () => {
  for (const [by, first] of [
    [160, "Systems"],
    [172, "Titles"],
    [-160, "Systems"],
    [-172, "Print"],
  ] as const)
    it(`${by}px of 592 ends on ${first}`, () => {
      const stack = setup("vertical");
      stack.drag(by, "slow");
      stack.play(1500, "slow");
      stack.atRest(first);
    });
});

describe("a caught stack let go before it commits", () => {
  for (const first of [400, -400])
    for (const second of [50, -50])
      for (const caught of [40, 120, 240])
        it(`${first}px swipe, caught after ${caught}ms, let go at ${second}px`, () => {
          const stack = setup("vertical");
          stack.drag(first, "swipe");
          stack.play(caught, "swipe");
          stack.drag(second, "catch");
          stack.play(1000, "home");
          stack.atRest(first > 0 ? "Titles" : "Print");
        });

  it("holds through catch after catch", () => {
    const stack = setup("vertical");
    for (const by of [400, 60, -70, 400, -40, 60]) {
      stack.drag(by, `drag ${by}`);
      stack.play(90, `drag ${by}`);
    }
    stack.play(1500, "home");
    stack.atRest("Type");
  });
});

describe("a burst of arrows turned round", () => {
  const cases: [string, string][] = [
    ["RL", "Systems"],
    ["RRL", "Titles"],
    ["RRRL", "Type"],
    ["RRRRLL", "Type"],
    ["LR", "Systems"],
    ["LLR", "Print"],
    ["LLLR", "Sound"],
    ["LLLLRR", "Sound"],
  ];
  for (const [keys, first] of cases)
    for (const gap of [56, 80, 104, 152])
      it(`${keys}, ${gap}ms apart`, () => {
        const row = setup("horizontal");
        for (const key of keys) {
          row.press(key === "R" ? "ArrowRight" : "ArrowLeft", keys);
          row.play(gap, keys);
        }
        row.play(3000, keys);
        row.atRest(first);
      });
});

// pf-3x9.147: a landscape phone's row follows the finger on the same slide.
describe("the row follows a finger", () => {
  it("steps forward for a drag to the left, scrubbing the cards", () => {
    const row = setup("horizontal");
    row.drag(-400, "left");
    row.play(2000, "release");
    row.atRest("Titles");
  });

  it("goes back for a drag to the right, and springs back a short one", () => {
    const row = setup("horizontal");
    row.drag(40, "short");
    row.play(2000, "spring back");
    row.atRest("Systems");
    row.drag(400, "right");
    row.play(2000, "release");
    row.atRest("Print");
  });
});

// pf-3x9.159: an animation costs its card a style pass every frame, moving or
// not, and most of the ring is parked.
describe("the parked cards stay out of a step", () => {
  for (const side of ["horizontal", "vertical"] as const)
    it(`animates only the cards that move, on the ${side} run`, () => {
      const run = setup(side);
      const { slots } = LAYOUT[side];
      const real = () =>
        Array.from(
          run.row.querySelectorAll<HTMLElement>(".car-slide:not([data-ghost])"),
        );
      const check = (label: string) => {
        const moved = new Set(
          playing
            .filter(({ props }) => props.has("--car-x"))
            .map(({ target }) => target),
        );
        expect(moved.size, label).toBeGreaterThan(0);
        for (const { target, props } of playing) {
          const keys = props.get("--car-x");
          if (!keys || (target as HTMLElement).dataset.slot === "0") continue;
          const crop = props.get("--car-r")!;
          expect(
            keys.at(-1)!.value !== keys[0].value ||
              crop.at(-1)!.value !== crop[0].value,
            `${label}: ${target.getAttribute("aria-label")} goes nowhere`,
          ).toBe(true);
        }
        const still = real().filter((el) => !moved.has(el));
        for (const el of still) {
          expect(Number(el.dataset.slot)).toBeGreaterThanOrEqual(slots.length);
          const x = Number.parseFloat(el.style.getPropertyValue("--car-x"));
          const w = Number.parseFloat(
            side === "vertical" ? el.style.height : el.style.width,
          );
          expect(x >= LAYOUT[side].length || x + w <= 0).toBe(true);
          // At rest where it waits: nothing of an earlier run is left on it.
          expect(el.style.getPropertyValue("--car-r")).toBe("0px");
          expect(el.hasAttribute("data-clipped")).toBe(false);
        }
        return still.length;
      };

      // Seven cards: a step from rest leaves the ones past the arriving card.
      run.press("ArrowRight", "from rest");
      expect(check("from rest")).toBe(ITEMS.length - slots.length - 1);
      // Cut in on, both ways, and round the seam.
      for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft"]) {
        run.play(120, key);
        run.press(key, key);
        check(key);
      }
      run.play(3000, "land");
      run.press("ArrowLeft", "back");
      check("back");
      run.play(3000, "land");
      run.atRest("Titles");
    });
});
