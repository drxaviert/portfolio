import { afterEach, describe, expect, it, vi } from "vitest";
import { TEARDOWN, deferTeardown } from "./teardown";

afterEach(() => {
  vi.useRealTimers();
});

describe("deferred GPU teardown", () => {
  it("waits past the /work entrance, then for an idle period", () => {
    vi.useFakeTimers();
    const release = vi.fn();
    const idle: { run: () => void; timeout: number }[] = [];

    deferTeardown(release, {
      setTimeout: (run, ms) => setTimeout(run, ms),
      requestIdleCallback: (run, options) => {
        idle.push({ run, timeout: options.timeout });
        return 1;
      },
    });

    // Nothing on the commit frame or during the entrance.
    expect(release).not.toHaveBeenCalled();
    vi.advanceTimersByTime(TEARDOWN.delayMs - 1);
    expect(idle).toHaveLength(0);

    vi.advanceTimersByTime(1);
    expect(idle).toHaveLength(1);
    expect(idle[0].timeout).toBe(TEARDOWN.idleTimeoutMs);
    expect(release).not.toHaveBeenCalled();

    idle[0].run();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("runs after the delay where there is no idle callback (Safari)", () => {
    vi.useFakeTimers();
    const release = vi.fn();

    deferTeardown(release, { setTimeout: (run, ms) => setTimeout(run, ms) });

    vi.advanceTimersByTime(TEARDOWN.delayMs);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("clears the /work entrance (700ms plus its stagger)", () => {
    expect(TEARDOWN.delayMs).toBeGreaterThanOrEqual(1000);
  });
});
