import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { useDrawerEntrance } from "./use-drawer-entrance";

function Probe({ playOnRest }: { playOnRest: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useDrawerEntrance(ref, {
    play: (root) => {
      root.dataset.played = "yes";
    },
    reset: (root) => {
      delete root.dataset.played;
    },
    playOnRest,
  });

  return <div ref={ref} data-testid="root" />;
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
    const { layer, root } = mount("opening", false);

    expect(root.dataset.played).toBeUndefined();
    layer.dataset.phase = "open";
    await act(async () => {});
    expect(root.dataset.played).toBe("yes");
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
