/* eslint-disable @next/next/no-html-link-for-pages -- DOM fixtures, not routes */
import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { useDrawerEntrance } from "./use-drawer-entrance";

function Probe({ playOnRest }: { playOnRest: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useDrawerEntrance(ref, {
    play: (root, inFlight) => {
      root.dataset.played = "yes";
      root.dataset.inFlight = String(inFlight);
      root.dataset.plays = String(Number(root.dataset.plays ?? 0) + 1);
    },
    reset: (root) => {
      delete root.dataset.played;
    },
    playOnRest,
  });

  return <div ref={ref} data-testid="root" data-work-pending="" />;
}

function mount(phase: string, swap: boolean, playOnRest = false) {
  const layer = document.createElement("div");
  layer.className = "wd-expand-layer";
  layer.dataset.phase = phase;
  const view = document.createElement("div");
  if (swap) view.dataset.enter = "";
  layer.append(view);
  document.body.append(layer);
  const utils = render(<Probe playOnRest={playOnRest} />, { container: view });
  return { layer, root: utils.getByTestId("root") };
}

describe("useDrawerEntrance", () => {
  it("plays when the drawer lands", async () => {
    const { layer, root } = mount("closed", false);

    expect(root.dataset.played).toBeUndefined();
    layer.dataset.phase = "open";
    await act(async () => {});
    expect(root.dataset.played).toBe("yes");
  });

  it("arms as the drawer starts opening, in flight, once", async () => {
    const { layer, root } = mount("opening", false);

    expect(root.dataset.played).toBe("yes");
    expect(root.dataset.inFlight).toBe("true");
    layer.dataset.phase = "open";
    await act(async () => {});
    expect(root.dataset.plays).toBe("1");
  });

  it("plays for a view mounted into an open drawer by a swap", () => {
    expect(mount("open", true).root.dataset.played).toBe("yes");
  });

  it("stays still for a view that rests in an open drawer", () => {
    expect(mount("open", false).root.dataset.played).toBeUndefined();
  });

  it("plays at rest when asked to", () => {
    expect(mount("open", false, true).root.dataset.played).toBe("yes");
  });
});

describe("direct load of an index or section (playOnRest)", () => {
  it("plays once for a view that mounts into an open drawer, not in flight", () => {
    const { root } = mount("open", false, true);

    expect(root.dataset.plays).toBe("1");
    expect(root.dataset.inFlight).toBe("false");
  });

  it("takes the server-render hold off as it arms, so the markup never shows before the entrance", () => {
    const { root } = mount("open", false, true);

    expect(root.dataset.played).toBe("yes");
    expect(root.dataset.workPending).toBeUndefined();
  });

  it("takes the hold off even when the view does not play (nothing stays hidden)", () => {
    expect(
      mount("open", false, false).root.dataset.workPending,
    ).toBeUndefined();
  });

  it("never plays under reduced motion", () => {
    const original = window.matchMedia;

    window.matchMedia = ((query: string) =>
      ({
        matches: true,
        media: query,
      }) as MediaQueryList) as typeof window.matchMedia;
    try {
      expect(mount("open", false, true).root.dataset.played).toBeUndefined();
    } finally {
      window.matchMedia = original;
    }
  });
});

describe("a return (the shell's data-return)", () => {
  function mountReturn(phase: string) {
    const layer = document.createElement("div");
    layer.className = "wd-expand-layer";
    layer.dataset.phase = phase;
    const view = document.createElement("div");
    view.dataset.enter = "";
    view.dataset.return = "";
    layer.append(view);
    document.body.append(layer);
    const utils = render(<Probe playOnRest />, { container: view });
    return { layer, root: utils.getByTestId("root") };
  }

  it("plays the return once, with no panel lead", () => {
    const { root } = mountReturn("open");

    expect(root.dataset.plays).toBe("1");
    expect(root.dataset.inFlight).toBe("false");
    expect(root.dataset.workReturn).toBe("");
    expect(root.dataset.workPending).toBeUndefined();
  });

  it("plays once, without the lead, for a return made in flight", async () => {
    const { layer, root } = mountReturn("opening");

    layer.dataset.phase = "open";
    await act(async () => {});
    expect(root.dataset.plays).toBe("1");
    expect(root.dataset.inFlight).toBe("false");
  });

  it("is an ordinary entrance once the drawer has closed and reopens", async () => {
    const { layer, root } = mountReturn("open");

    layer.dataset.phase = "closing";
    await act(async () => {});
    layer.dataset.phase = "opening";
    await act(async () => {});
    expect(root.dataset.plays).toBe("2");
    expect(root.dataset.inFlight).toBe("true");
    expect(root.dataset.workReturn).toBeUndefined();
  });

  it("holds the opened row still", () => {
    const layer = document.createElement("div");
    layer.className = "wd-expand-layer";
    layer.dataset.phase = "open";
    const view = document.createElement("div");
    view.dataset.return = "/work/a";
    layer.append(view);
    document.body.append(layer);

    function List() {
      const ref = useRef<HTMLUListElement | null>(null);
      useDrawerEntrance(ref, {
        play: () => {},
        reset: () => {},
        playOnRest: true,
      });

      return (
        <ul ref={ref}>
          <li>
            <a href="/work/a">a</a>
          </li>
          <li>
            <a href="/work/b">b</a>
          </li>
        </ul>
      );
    }

    const utils = render(<List />, { container: view });
    const rows = [...view.querySelectorAll("li")];

    expect(rows[0]).toHaveAttribute("data-work-stay");
    expect(rows[1]).not.toHaveAttribute("data-work-stay");
    utils.unmount();
    expect(rows[0]).not.toHaveAttribute("data-work-stay");
  });
});
