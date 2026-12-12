import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { useScenePause } from "./use-scene-pause";

const root = document.documentElement;

function Shot({ id }: { id: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useScenePause(ref);

  return <div ref={ref} data-testid={id} className="fu-shot" />;
}

const flushObservers = () => act(async () => {});

afterEach(() => {
  root.removeAttribute("data-overlay-open");
});

describe("useScenePause cover hold", () => {
  it("holds a shot under the covered main while the overlay is open", async () => {
    const { getByTestId, unmount } = render(
      <main>
        <Shot id="a" />
      </main>,
    );

    expect(getByTestId("a").hasAttribute("data-paused")).toBe(false);

    root.setAttribute("data-overlay-open", "true");
    await flushObservers();
    expect(getByTestId("a").hasAttribute("data-paused")).toBe(true);

    root.removeAttribute("data-overlay-open");
    await flushObservers();
    expect(getByTestId("a").hasAttribute("data-paused")).toBe(false);

    unmount();
  });

  it("holds a shot mounted while the overlay is already open", () => {
    root.setAttribute("data-overlay-open", "true");

    const { getByTestId } = render(
      <main>
        <Shot id="a" />
      </main>,
    );

    expect(getByTestId("a").hasAttribute("data-paused")).toBe(true);
  });

  it("never holds a shot outside main (a reader's own shot)", async () => {
    const { getByTestId } = render(<Shot id="a" />);

    root.setAttribute("data-overlay-open", "true");
    await flushObservers();
    expect(getByTestId("a").hasAttribute("data-paused")).toBe(false);
  });

  it("stops observing once the last shot unmounts", async () => {
    const { getByTestId, unmount } = render(
      <main>
        <Shot id="a" />
      </main>,
    );
    const el = getByTestId("a");

    unmount();
    root.setAttribute("data-overlay-open", "true");
    await flushObservers();
    expect(el.hasAttribute("data-paused")).toBe(false);
  });
});
