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

  it("uses the reduced-motion duration in both directions", () => {
    expect(listeningRampMs(true, true)).toBe(listeningRampMs(false, true));
    expect(listeningRampMs(true, true)).toBeLessThan(
      listeningRampMs(false, false),
    );
  });
});
