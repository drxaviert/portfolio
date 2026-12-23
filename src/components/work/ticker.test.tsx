import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageHeader } from "./page-header";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  // Every box is 100px; a long value's text is 300px.
  vi.spyOn(window, "getComputedStyle").mockImplementation(
    (el: Element) =>
      ({
        width:
          el.classList.contains("wd-ticker-text") &&
          el.textContent!.length > 10
            ? "300px"
            : "100px",
      }) as CSSStyleDeclaration,
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a study's facts", () => {
  it("tick only when they overflow, with the copy hidden from assistive tech", async () => {
    render(
      <PageHeader
        title="Study"
        meta={[
          { name: "year", label: "Year", value: "2022" },
          { name: "client", label: "Client", value: "London Public Library" },
        ]}
      />,
    );
    await act(async () => {});

    const [year, client] = document.querySelectorAll("dd");
    expect(year).not.toHaveAttribute("data-overflow");
    expect(year.querySelectorAll(".wd-ticker-text")).toHaveLength(1);
    expect(client).toHaveAttribute("data-overflow", "true");
    const copies = client.querySelectorAll(".wd-ticker-text");
    expect(copies).toHaveLength(2);
    expect(copies[0]).not.toHaveAttribute("aria-hidden");
    expect(copies[1]).toHaveAttribute("aria-hidden", "true");
  });
});

describe("a ticker that rested", () => {
  it("does not play its finished fade again", async () => {
    // The fade has run its course; the slide loops for ever.
    const make = (playState: string) => ({
      playState,
      play: vi.fn(),
      pause: vi.fn(),
      cancel: vi.fn(),
    });
    const slide = make("running");
    const fade = make("finished");
    Element.prototype.animate = vi.fn((frames) =>
      "transform" in (frames as Keyframe[])[0] ? slide : fade,
    ) as unknown as Element["animate"];
    render(
      <PageHeader
        title="Study"
        meta={[
          { name: "client", label: "Client", value: "London Public Library" },
        ]}
      />,
    );
    await act(async () => {});

    document.dispatchEvent(new Event("visibilitychange"));

    expect(slide.play).toHaveBeenCalled();
    expect(fade.play).not.toHaveBeenCalled();
    Reflect.deleteProperty(Element.prototype, "animate");
  });
});
