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
  fireEvent.pointerMove(window, { clientX: 100, clientY: 0, pointerId: 1 });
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
    fireEvent.pointerMove(window, { clientX: 80, clientY: 0, pointerId: 2 });

    expect(host.dataset.slingPhase).toBe("return");
  });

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
