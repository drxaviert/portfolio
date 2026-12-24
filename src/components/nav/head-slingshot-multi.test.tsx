import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { HeadSlingshot } from "./head-slingshot-host";
import { orbCount } from "./orb-world";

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

async function launch(link: HTMLElement) {
  fireEvent.pointerDown(link, { clientX: 0, clientY: 0, pointerId: 1 });
  fireEvent.pointerMove(window, {
    buttons: 1,
    clientX: 100,
    clientY: 0,
    pointerId: 1,
  });
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  fireEvent.pointerUp(window, { clientX: 100, clientY: 0, pointerId: 1 });
  await new Promise((resolve) => setTimeout(resolve, 100));
}

function setupTwo() {
  const { container } = render(
    <>
      <HeadSlingshot>
        <div className="orb-shell">
          <a href="#a" aria-label="Home A" className="nav-logo">
            a
          </a>
        </div>
      </HeadSlingshot>
      <HeadSlingshot>
        <div className="orb-shell">
          <a href="#b" aria-label="Home B" className="nav-logo">
            b
          </a>
        </div>
      </HeadSlingshot>
    </>,
  );
  const [a, b] = Array.from(
    container.querySelectorAll<HTMLElement>(".head-sling-host"),
  );

  return {
    a,
    b,
    linkA: screen.getByRole("link", { name: "Home A" }),
    linkB: screen.getByRole("link", { name: "Home B" }),
  };
}

describe("two slingshot hosts on one page (the case-study embed)", () => {
  it("slings one head without touching the other, each with its own clone and body", async () => {
    const { a, b, linkA } = setupTwo();

    expect(document.querySelectorAll(".head-sling-clone")).toHaveLength(2);
    expect(orbCount()).toBe(2);
    await launch(linkA);

    expect(a.dataset.headAway).toBe("true");
    expect(a.dataset.slingPhase).toBe("flight");
    expect(b.dataset.headAway).toBeUndefined();
    expect(b.dataset.slingPhase).toBe("idle");

    // Only the launched head's ring is armed.
    const rings = Array.from(
      document.querySelectorAll<SVGElement>(".head-sling-ring"),
    );

    expect(rings.filter((r) => r.dataset.away === "true")).toHaveLength(1);
  });

  it("Esc sends every away head home", async () => {
    const { a, b, linkA, linkB } = setupTwo();

    await launch(linkA);
    await launch(linkB);
    expect(a.dataset.slingPhase).toBe("flight");
    expect(b.dataset.slingPhase).toBe("flight");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(a.dataset.slingPhase).toBe("return");
    expect(b.dataset.slingPhase).toBe("return");
  });

  it("unmounting a host removes its head, ring layer and world body", async () => {
    const { linkA } = setupTwo();

    await launch(linkA);
    cleanup();

    expect(document.querySelectorAll(".head-sling-clone")).toHaveLength(0);
    expect(document.querySelectorAll(".head-sling-layer")).toHaveLength(0);
    expect(orbCount()).toBe(0);
  });
});
