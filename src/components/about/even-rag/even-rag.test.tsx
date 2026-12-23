import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvenRag } from "./even-rag";

/* jsdom lays nothing out: a fixed column, 8px per character, and a paragraph
   height that agrees with the number of breaks drawn. */
let column = "160px";

beforeEach(() => {
  column = "160px";
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => {
    const style = real(el);
    return new Proxy(style, {
      get(target, key) {
        if (key === "width") return column;
        if (key === "fontSize") return "16px";
        if (key === "lineHeight") return "20px";
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "",
    measureText: (s: string) => ({ width: s.length * 8 }),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return 20 * (this.querySelectorAll(".even-rag-br").length + 1);
    },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TEXT = "I have worked at Good Form Studio and at Docebo for a while now.";

function Sample({ onClick }: { onClick?: () => void }) {
  return (
    <EvenRag className="wd-p">
      I have worked at{" "}
      <a href="#studio" onClick={onClick}>
        Good Form Studio
      </a>{" "}
      and at <em>Docebo</em> for a while now.
    </EvenRag>
  );
}

describe("EvenRag", () => {
  it("breaks lines, keeps the text, and keeps one working link", () => {
    const onClick = vi.fn();
    const { container } = render(<Sample onClick={onClick} />);
    const p = container.querySelector("p")!;
    expect(p.querySelectorAll(".even-rag-br").length).toBeGreaterThan(1);
    expect(p.textContent).toBe(TEXT);
    expect(p.querySelector("br")).toBeNull();
    const links = p.querySelectorAll("a");
    expect(links).toHaveLength(1);
    fireEvent.click(links[0]);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("keeps the same link node and its focus across a re-layout", async () => {
    const { container } = render(<Sample />);
    const link = container.querySelector("a")!;
    link.focus();
    const before = container.innerHTML;
    column = "260px";
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
      await new Promise((r) => requestAnimationFrame(() => r(undefined)));
    });
    expect(container.innerHTML).not.toBe(before);
    expect(container.querySelector("a")).toBe(link);
    expect(document.activeElement).toBe(link);
  });

  it("leaves a paragraph it cannot handle untouched", () => {
    const { container } = render(
      <EvenRag>
        Some words that would certainly wrap <button type="button">x</button>{" "}
        here.
      </EvenRag>,
    );
    expect(container.querySelector(".even-rag-br")).toBeNull();
    expect(container.querySelector("p")!.hasAttribute("data-even-rag")).toBe(
      false,
    );
  });

  it("stops listening on unmount", () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<Sample />);
    unmount();
    expect(remove).toHaveBeenCalledWith("resize", expect.any(Function));
  });

  async function hydrate(style: string) {
    const { renderToString } = await import("react-dom/server");
    const { hydrateRoot } = await import("react-dom/client");
    const container = document.body.appendChild(document.createElement("div"));
    container.setAttribute("style", style);
    container.innerHTML = renderToString(<Sample />);
    const root = await act(async () => hydrateRoot(container, <Sample />));
    const breaks = () => container.querySelectorAll(".even-rag-br").length;
    const frame = (event: Event, target: EventTarget) =>
      act(async () => {
        target.dispatchEvent(event);
        await new Promise((r) => requestAnimationFrame(() => r(undefined)));
      });
    const done = () => {
      act(() => root.unmount());
      container.remove();
    };
    return { breaks, frame, done };
  }

  it("leaves server text that is already visible plain until the width changes", async () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, "fonts", {
      value: fonts,
      configurable: true,
    });
    const { breaks, frame, done } = await hydrate("");
    expect(breaks()).toBe(0);
    // Same width: neither a resize nor a late font may re-break it.
    await frame(new Event("resize"), window);
    await frame(new Event("loadingdone"), fonts);
    expect(breaks()).toBe(0);
    column = "200px";
    await frame(new Event("resize"), window);
    expect(breaks()).toBeGreaterThan(0);
    done();
    Reflect.deleteProperty(document, "fonts");
  });

  it("evens server text that is still hidden when it hydrates", async () => {
    const { breaks, done } = await hydrate("opacity: 0");
    expect(breaks()).toBeGreaterThan(0);
    done();
  });

  it("stays plain when it replaces server text that was on screen", async () => {
    const { renderToString } = await import("react-dom/server");
    const server = document.body.appendChild(document.createElement("div"));
    server.innerHTML = renderToString(<Sample />);
    const { container } = render(<Sample />);
    expect(container.querySelector(".even-rag-br")).toBeNull();
    server.remove();
  });

  it("serves the plain paragraph from the server", async () => {
    const { renderToString } = await import("react-dom/server");
    const html = renderToString(<Sample />);
    expect(html).not.toContain("even-rag-br");
    expect(html).not.toContain("data-even-rag");
  });
});
