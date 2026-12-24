import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { HeadSlingshot, SLOT_AWAY_LABEL } from "./head-slingshot-host";

// jsdom has no PointerEvent; the host only reads pointerId and the coordinates.
beforeAll(() => {
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;

    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? "mouse";
    }
  }

  vi.stubGlobal("PointerEvent", TestPointerEvent);
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
    onchange: null,
  })) as typeof window.matchMedia;
});

afterEach(cleanup);

function setup() {
  const { container } = render(
    <HeadSlingshot data-testid="host">
      <div className="orb-shell">
        <a href="#home" aria-label="Home" className="nav-logo">
          head
        </a>
      </div>
    </HeadSlingshot>,
  );
  const host = container.firstElementChild as HTMLElement;
  const link = screen.getByRole("link", { name: "Home" });

  return { host, link };
}

/** Pull the head 100px and release: it goes away and flies. */
async function launch(link: HTMLElement) {
  fireEvent.pointerDown(link, { clientX: 0, clientY: 0, pointerId: 1 });
  fireEvent.pointerMove(window, {
    buttons: 1,
    clientX: 100,
    clientY: 0,
    pointerId: 1,
  });
  // The pull is applied on the next frame, not in the event.
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  fireEvent.pointerUp(window, { clientX: 100, clientY: 0, pointerId: 1 });
  // The click that follows a drag is swallowed for 80ms; a real tap comes later.
  await new Promise((resolve) => setTimeout(resolve, 100));
}

describe("empty slot reset", () => {
  it("a click on the empty slot sends the head home through the return phase", async () => {
    const { host, link } = setup();

    await launch(link);
    expect(host.dataset.headAway).toBe("true");
    expect(host.dataset.slingPhase).toBe("flight");

    // The slot reads as a button with its own label while the head is away.
    expect(link).toHaveAttribute("aria-label", SLOT_AWAY_LABEL);
    expect(link).toHaveAttribute("role", "button");

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });

    link.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(host.dataset.slingPhase).toBe("return");
  });

  it("does not restart the return on a rapid second click", async () => {
    const { host, link } = setup();

    await launch(link);
    fireEvent.click(link);
    expect(host.dataset.slingPhase).toBe("return");

    const second = new MouseEvent("click", { bubbles: true, cancelable: true });

    link.dispatchEvent(second);

    // Still returning, and still never a navigation while the head is away.
    expect(host.dataset.slingPhase).toBe("return");
    expect(second.defaultPrevented).toBe(true);
  });

  it("Space on the focused slot resets, like Enter's click", async () => {
    const { host, link } = setup();

    await launch(link);
    link.focus();
    fireEvent.keyDown(link, { key: " " });

    expect(host.dataset.slingPhase).toBe("return");
  });

  it("pressing the empty slot never starts a slingshot", async () => {
    const { host, link } = setup();

    await launch(link);
    fireEvent.click(link);

    // Away and returning: a press-drag on the slot must not grab anything.
    fireEvent.pointerDown(link, { clientX: 0, clientY: 0, pointerId: 2 });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 80,
      clientY: 0,
      pointerId: 2,
    });

    expect(host.dataset.slingPhase).toBe("return");
  });

  it("a tap on the slot (jitter under the threshold) sends the head home", async () => {
    const { host, link } = setup();

    await launch(link);
    fireEvent.pointerDown(link, { clientX: 5, clientY: 5, pointerId: 3 });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 7,
      clientY: 6,
      pointerId: 3,
    });
    fireEvent.pointerUp(window, { clientX: 7, clientY: 6, pointerId: 3 });
    fireEvent.click(link);

    expect(host.dataset.slingPhase).toBe("return");
  });

  it("a drag that starts on the slot and ends on it does nothing", async () => {
    const { host, link } = setup();

    await launch(link);
    fireEvent.pointerDown(link, { clientX: 5, clientY: 5, pointerId: 3 });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 60,
      clientY: 5,
      pointerId: 3,
    });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 5,
      clientY: 5,
      pointerId: 3,
    });
    fireEvent.pointerUp(window, { clientX: 5, clientY: 5, pointerId: 3 });

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });

    link.dispatchEvent(click);

    expect(host.dataset.slingPhase).toBe("flight");
    expect(click.defaultPrevented).toBe(true);

    // The verdict is spent: a later click (keyboard Enter) goes home as before.
    fireEvent.click(link);
    expect(host.dataset.slingPhase).toBe("return");
  });
});

describe("away head: tap vs drag (pf-5lp.53)", () => {
  const clone = () => screen.getByTestId("sling-head");

  it("a tap on the away head sends it home", async () => {
    const { host, link } = setup();

    await launch(link);
    fireEvent.pointerDown(clone(), { clientX: 50, clientY: 50, pointerId: 4 });
    // The catch freezes it: held, not flying.
    expect(host.dataset.slingPhase).toBe("press");
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 52,
      clientY: 51,
      pointerId: 4,
    });
    fireEvent.pointerUp(window, { clientX: 52, clientY: 51, pointerId: 4 });

    expect(host.dataset.slingPhase).toBe("return");
  });

  it("a press then a drag is a pull, never a return, even with no launch", async () => {
    const { host, link } = setup();

    await launch(link);
    fireEvent.pointerDown(clone(), { clientX: 50, clientY: 50, pointerId: 4 });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 58,
      clientY: 50,
      pointerId: 4,
    });
    expect(host.dataset.slingPhase).toBe("drag");

    // Back to the start and release: still a drag, it drops where it hangs.
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 50,
      clientY: 50,
      pointerId: 4,
    });
    fireEvent.pointerUp(window, { clientX: 50, clientY: 50, pointerId: 4 });

    expect(host.dataset.headAway).toBe("true");
    expect(host.dataset.slingPhase).toBe("flight");
  });

  const frame = () =>
    new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

  /** Grab the away head and pull it 100px, past minPull, with a frame drawn. */
  async function pull(link: HTMLElement) {
    await launch(link);
    fireEvent.pointerDown(clone(), { clientX: 50, clientY: 50, pointerId: 4 });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 150,
      clientY: 50,
      pointerId: 4,
    });
    await frame();
    await frame();
  }

  const launched = (host: HTMLElement) =>
    host.dataset.slingPhase === "flight" &&
    Number(host.dataset.slingSpeed) > 500;

  it("pointercancel past minPull still launches with the last pull", async () => {
    const { host, link } = setup();

    await pull(link);
    fireEvent.pointerCancel(window, { pointerId: 4 });
    await frame();

    expect(host.dataset.headAway).toBe("true");
    expect(launched(host)).toBe(true);
  });

  it("a downward pull from a slot at the viewport bottom launches at full v1 power (pf-5lp.54)", async () => {
    const { host, link } = setup();
    const shell = host.querySelector(".orb-shell") as HTMLElement;
    const y = window.innerHeight - 30;

    shell.getBoundingClientRect = () =>
      ({
        x: 100,
        y: y - 18,
        left: 100,
        top: y - 18,
        width: 36,
        height: 36,
        right: 136,
        bottom: y + 18,
        toJSON() {},
      }) as DOMRect;
    fireEvent.pointerDown(link, { clientX: 118, clientY: y, pointerId: 4 });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 118,
      clientY: y + 150,
      pointerId: 4,
    });
    await frame();
    fireEvent.pointerUp(window, {
      clientX: 118,
      clientY: y + 150,
      pointerId: 4,
    });
    await frame();

    expect(host.dataset.slingPhase).toBe("flight");
    expect(Number(host.dataset.slingSpeed)).toBeGreaterThan(1500);
  });

  it("releasing outside the window launches (pointerup lands on window)", async () => {
    const { host, link } = setup();

    await pull(link);
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: -50,
      clientY: 9999,
      pointerId: 4,
    });
    expect(host.dataset.slingPhase).toBe("drag");
    fireEvent.pointerUp(window, { clientX: -50, clientY: 9999, pointerId: 4 });
    await frame();

    expect(launched(host)).toBe(true);
  });

  it("lostpointercapture alone does not end the pull", async () => {
    const { host, link } = setup();

    await pull(link);
    fireEvent(clone(), new Event("lostpointercapture", { bubbles: true }));
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 160,
      clientY: 50,
      pointerId: 4,
    });

    expect(host.dataset.slingPhase).toBe("drag");
  });

  it("a button-up seen only as a move with no buttons, or a blur, launches", async () => {
    const a = setup();

    await pull(a.link);
    fireEvent.pointerMove(window, {
      buttons: 0,
      clientX: 160,
      clientY: 50,
      pointerId: 4,
    });
    await frame();
    expect(launched(a.host)).toBe(true);
    cleanup();

    const b = setup();

    await pull(b.link);
    fireEvent.blur(window);
    await frame();
    expect(launched(b.host)).toBe(true);
  });

  it("Esc during a pull still goes home", async () => {
    const { host, link } = setup();

    await launch(link);
    fireEvent.pointerDown(clone(), { clientX: 50, clientY: 50, pointerId: 4 });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientX: 120,
      clientY: 50,
      pointerId: 4,
    });
    fireEvent.keyDown(window, { key: "Escape" });

    expect(host.dataset.slingPhase).toBe("return");
  });
});

describe("home link", () => {
  it("with the head home the link is untouched and a click is not intercepted", async () => {
    const { host, link } = setup();
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });

    // jsdom does not navigate; the point is that nothing prevented it.
    link.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    link.dispatchEvent(click);

    expect(host.dataset.headAway).toBeUndefined();
    expect(link).toHaveAttribute("aria-label", "Home");
    expect(link).not.toHaveAttribute("role");
    expect(host.dataset.slingPhase).toBe("idle");
  });
});
