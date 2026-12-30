import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { useDrawerEntrance } from "./use-drawer-entrance";

function Probe({
  playOnRest,
  playLate,
}: {
  playOnRest: boolean;
  playLate?: boolean;
}) {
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
    onClosing: () => {
      const root = ref.current!;
      root.dataset.closings = String(Number(root.dataset.closings ?? 0) + 1);
    },
    playOnRest,
    playLate,
  });

  return <div ref={ref} data-testid="root" data-work-pending="" />;
}

function mount(
  phase: string,
  swap: boolean,
  playOnRest = false,
  playLate = false,
) {
  const layer = document.createElement("div");
  layer.className = "wd-expand-layer";
  layer.dataset.phase = phase;
  const view = document.createElement("div");
  if (swap) view.dataset.enter = "";
  layer.append(view);
  document.body.append(layer);
  const utils = render(<Probe playOnRest={playOnRest} playLate={playLate} />, {
    container: view,
  });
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

describe("a close and a reopen (pf-3x9.151)", () => {
  const to = async (layer: HTMLElement, phase: string) => {
    layer.dataset.phase = phase;
    await act(async () => {});
  };

  it("plays on through a close, and a reopen does not play it again", async () => {
    const { layer, root } = mount("opening", false);

    await to(layer, "closing");
    expect(root.dataset.played).toBe("yes");
    expect(root.dataset.closings).toBe("1");

    await to(layer, "opening");
    await to(layer, "open");
    expect(root.dataset.plays).toBe("1");
  });

  it("is undone once the drawer is closed, so the next open plays it", async () => {
    const { layer, root } = mount("opening", false);

    await to(layer, "closing");
    await to(layer, "closed");
    expect(root.dataset.played).toBeUndefined();

    await to(layer, "opening");
    expect(root.dataset.plays).toBe("2");
  });

  it("does not play a page that arrives under a close until the drawer turns round", async () => {
    const { layer, root } = mount("closing", true);
    expect(root.dataset.played).toBeUndefined();

    await to(layer, "opening");
    expect(root.dataset.plays).toBe("1");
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

  it("does not play over markup the 3s release has already shown (pf-3x9.153)", async () => {
    document.documentElement.setAttribute("data-js-late", "");
    try {
      const { layer, root } = mount("open", false, true);
      expect(root.dataset.played).toBeUndefined();
      expect(root.dataset.workPending).toBeUndefined();

      // One that touches only what is off screen still arms (scroll reveal).
      expect(mount("open", false, true, true).root.dataset.played).toBe("yes");

      // The attribute stays set: later views and opens still enter.
      expect(mount("open", true, true).root.dataset.played).toBe("yes");
      layer.dataset.phase = "closed";
      await act(async () => {});
      layer.dataset.phase = "opening";
      await act(async () => {});
      expect(root.dataset.played).toBe("yes");
    } finally {
      document.documentElement.removeAttribute("data-js-late");
    }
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
