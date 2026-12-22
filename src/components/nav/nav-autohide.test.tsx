import { act, cleanup, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mq } from "@/lib/breakpoints";
import {
  AUTOHIDE,
  pageScroller,
  stepAutohide,
  useNavAutohide,
} from "./nav-autohide";
import type { AutohideState } from "./nav-autohide";

const MAX = 1000;

/** Feed a run of scroll positions through the reducer. */
function run(
  tops: number[],
  { max = MAX, held = false, from = null as AutohideState | null } = {},
) {
  return tops.reduce<AutohideState | null>(
    (state, top) => stepAutohide(state, { top, max, held }),
    from,
  )!;
}

describe("stepAutohide", () => {
  it("hides after travelling down, shows after travelling up", () => {
    expect(run([0, 20, 31]).hidden).toBe(true);
    expect(run([100, 100 + AUTOHIDE.hideAfter - 1]).hidden).toBe(false);
    const hidden = run([100, 200]);
    expect(run([200 - AUTOHIDE.showAfter + 1], { from: hidden }).hidden).toBe(
      true,
    );
    expect(run([200 - AUTOHIDE.showAfter], { from: hidden }).hidden).toBe(
      false,
    );
  });

  it("ignores jitter either way, however long it goes on", () => {
    const jitter = Array.from({ length: 40 }, (_, i) => 300 + (i % 2) * 10);
    expect(run(jitter).hidden).toBe(false);
    expect(run(jitter, { from: { turn: 300, hidden: true } }).hidden).toBe(
      true,
    );
  });

  it("counts from the turning point, not from where it last changed", () => {
    // Hidden at 200, on down to 600, then 12 up shows it at once.
    expect(run([100, 200, 400, 600, 588]).hidden).toBe(false);
  });

  it("shows at both ends, rubber band included", () => {
    expect(run([400, 500, -30]).hidden).toBe(false);
    expect(run([0, -40, -10, 0]).hidden).toBe(false);
    expect(run([400, 500, MAX + 60, MAX + 20, MAX]).hidden).toBe(false);
  });

  it("never hides on a short page or while the nav is in use", () => {
    expect(run([10, 90], { max: 119 }).hidden).toBe(false);
    expect(run([0, 500], { held: true }).hidden).toBe(false);
  });

  it("takes the first reading of a page as its start", () => {
    expect(run([700]).hidden).toBe(false);
  });
});

describe("pageScroller", () => {
  afterEach(() => (document.body.innerHTML = ""));

  it("accepts the live page boxes and nothing else that scrolls", () => {
    document.body.innerHTML = `
      <div data-leave=""><div class="wd-index-scroll" id="copy"></div></div>
      <div class="wd-reader-scroll" id="live"><pre id="code"></pre></div>`;
    const el = (id: string) => document.getElementById(id);
    expect(pageScroller(el("live"))).toBe(el("live"));
    expect(pageScroller(el("copy"))).toBeNull();
    expect(pageScroller(el("code"))).toBeNull();
  });
});

describe("useNavAutohide", () => {
  let landscape = true;

  function Host({ pathname }: { pathname: string }) {
    const ref = useRef<HTMLDivElement>(null);
    useNavAutohide(ref, pathname);
    return (
      <>
        <div ref={ref}>
          <a href="#x">Work</a>
        </div>
        <div className="wd-reader-scroll" />
      </>
    );
  }

  const hidden = () => document.documentElement.hasAttribute("data-nav-hidden");
  const scrollTo = (top: number) => {
    const box = document.querySelector<HTMLElement>(".wd-reader-scroll")!;
    Object.defineProperty(box, "scrollHeight", {
      value: MAX,
      configurable: true,
    });
    box.scrollTop = top;
    box.dispatchEvent(new Event("scroll"));
  };

  beforeEach(() => {
    landscape = true;
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        get matches() {
          return query === mq.phoneLandscape && landscape;
        },
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("hides on the way down, and a new page brings the nav back", () => {
    const view = render(<Host pathname="/work" />);
    scrollTo(100);
    scrollTo(300);
    expect(hidden()).toBe(true);
    view.rerender(<Host pathname="/about" />);
    expect(hidden()).toBe(false);
    // The restored position of the new page only anchors.
    scrollTo(500);
    expect(hidden()).toBe(false);
  });

  it("does nothing off a landscape phone and cleans up after itself", () => {
    landscape = false;
    const view = render(<Host pathname="/work" />);
    scrollTo(100);
    scrollTo(300);
    expect(hidden()).toBe(false);
    landscape = true;
    scrollTo(100);
    scrollTo(300);
    expect(hidden()).toBe(true);
    view.unmount();
    expect(hidden()).toBe(false);
  });

  it("comes back for a head left out of its slot", () => {
    const view = render(<Host pathname="/work" />);
    scrollTo(100);
    scrollTo(300);
    act(() => {
      view.container.querySelector("a")!.parentElement!.dataset.headAway =
        "true";
    });
    scrollTo(400);
    expect(hidden()).toBe(false);
  });
});
