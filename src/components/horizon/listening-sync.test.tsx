import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setListeningForced } from "./listening-tuning";
import { ListeningSync, listeningRampMs } from "./listening-sync";

const root = document.documentElement;

describe("ListeningSync ramp window", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false }) as unknown as MediaQueryList),
    );
  });

  afterEach(() => {
    act(() => setListeningForced(false));
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("only marks the root as ramping for the length of a flip", () => {
    const { unmount } = render(<ListeningSync />);

    // Idle on mount: nothing to ramp, so the edge blur tracks the viewport.
    expect(root.dataset.listeningRamp).toBeUndefined();

    act(() => setListeningForced(true));
    expect(root.dataset.listening).toBe("true");
    expect(root.dataset.listeningRamp).toBe("in");

    act(() => vi.advanceTimersByTime(listeningRampMs(true, false)));
    expect(root.dataset.listeningRamp).toBeUndefined();
    expect(root.dataset.listening).toBe("true");

    act(() => setListeningForced(false));
    expect(root.dataset.listening).toBeUndefined();
    expect(root.dataset.listeningRamp).toBe("out");

    act(() => vi.advanceTimersByTime(listeningRampMs(false, false)));
    expect(root.dataset.listeningRamp).toBeUndefined();

    unmount();
  });

  it("restarts the window when the direction flips mid-ramp", () => {
    const { unmount } = render(<ListeningSync />);

    act(() => setListeningForced(true));
    act(() => vi.advanceTimersByTime(1000));
    act(() => setListeningForced(false));
    expect(root.dataset.listeningRamp).toBe("out");

    // The in ramp's timer must not cut the out ramp short.
    act(() => vi.advanceTimersByTime(listeningRampMs(false, false) - 50));
    expect(root.dataset.listeningRamp).toBe("out");

    unmount();
    expect(root.dataset.listeningRamp).toBeUndefined();
  });

  it("holds a flip made under a drawer and lands it when the cover lifts", async () => {
    const { unmount } = render(<ListeningSync />);

    act(() => setListeningForced(true));
    act(() => vi.advanceTimersByTime(listeningRampMs(true, false)));
    expect(root.dataset.listening).toBe("true");

    root.dataset.overlayOpen = "true";
    await act(async () => {});

    // Pause under the drawer: no state change, no ramp, nothing drawn.
    act(() => setListeningForced(false));
    expect(root.dataset.listening).toBe("true");
    expect(root.dataset.listeningRamp).toBeUndefined();

    delete root.dataset.overlayOpen;
    await act(async () => {});

    // The flip lands on the visible page and ramps as a normal one.
    expect(root.dataset.listening).toBeUndefined();
    expect(root.dataset.listeningRamp).toBe("out");

    unmount();
  });

  it("plays nothing when a toggle pair under a drawer nets to no change", async () => {
    const { unmount } = render(<ListeningSync />);

    act(() => setListeningForced(true));
    act(() => vi.advanceTimersByTime(listeningRampMs(true, false)));

    root.dataset.overlayOpen = "true";
    await act(async () => {});
    act(() => setListeningForced(false));
    act(() => setListeningForced(true));
    delete root.dataset.overlayOpen;
    await act(async () => {});

    expect(root.dataset.listening).toBe("true");
    expect(root.dataset.listeningRamp).toBeUndefined();

    unmount();
  });

  it("holds the ramp window under a cover and runs out the remainder after", async () => {
    const { unmount } = render(<ListeningSync />);
    const total = listeningRampMs(true, false);

    act(() => setListeningForced(true));
    act(() => vi.advanceTimersByTime(1000));

    root.dataset.overlayOpen = "true";
    await act(async () => {});

    // Longer than the whole window: still ramping, the cover stopped its clock.
    act(() => vi.advanceTimersByTime(total * 2));
    expect(root.dataset.listeningRamp).toBe("in");

    delete root.dataset.overlayOpen;
    await act(async () => {});
    act(() => vi.advanceTimersByTime(total - 1000 - 50));
    expect(root.dataset.listeningRamp).toBe("in");
    act(() => vi.advanceTimersByTime(100));
    expect(root.dataset.listeningRamp).toBeUndefined();

    unmount();
  });

  it("does not defer the first state", async () => {
    root.dataset.overlayOpen = "true";
    act(() => setListeningForced(true));

    const { unmount } = render(<ListeningSync />);

    // Mounted under a cover with music already on: no earlier look to hold.
    expect(root.dataset.listening).toBe("true");

    unmount();
    delete root.dataset.overlayOpen;
  });

  it("uses the reduced-motion duration in both directions", () => {
    expect(listeningRampMs(true, true)).toBe(listeningRampMs(false, true));
    expect(listeningRampMs(true, true)).toBeLessThan(
      listeningRampMs(false, false),
    );
  });
});
