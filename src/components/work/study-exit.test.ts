import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXIT_WAIT_CAP_MS, holdStudyExit } from "./study-exit";

/** Frames driven by hand, so a slow one can be told from a flowing one. */
let pending: FrameRequestCallback | null = null;
let now = 0;

function frame(after: number): void {
  const run = pending;
  pending = null;
  now += after;
  run?.(now);
}

beforeEach(() => {
  now = 0;
  pending = null;
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => {
    pending = run;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    pending = null;
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("holdStudyExit (pf-h2p.67)", () => {
  const held = () => document.createElement("div");

  it("holds through slow frames and starts once they flow", () => {
    const copy = held();
    holdStudyExit(copy, () => true);

    for (let i = 0; i < 4; i += 1) frame(105);
    expect(copy).toHaveAttribute("data-wait");

    frame(16);
    frame(16);
    expect(copy).toHaveAttribute("data-wait");
    frame(16);
    expect(copy).not.toHaveAttribute("data-wait");
  });

  it("does not start before the destination is drawn", () => {
    const copy = held();
    let drawn = false;
    holdStudyExit(copy, () => drawn);

    for (let i = 0; i < 20; i += 1) frame(16);
    expect(copy).toHaveAttribute("data-wait");

    drawn = true;
    for (let i = 0; i < 4; i += 1) frame(16);
    expect(copy).not.toHaveAttribute("data-wait");
  });

  it("gives up waiting on a device or a page that never settles", () => {
    const slow = held();
    holdStudyExit(slow, () => true);
    for (let i = 0; i < 42; i += 1) frame(60);
    expect(slow).not.toHaveAttribute("data-wait");

    const never = held();
    holdStudyExit(never, () => false);
    frame(16);
    frame(EXIT_WAIT_CAP_MS);
    expect(never).not.toHaveAttribute("data-wait");
  });

  it("stops asking for frames when cancelled", () => {
    holdStudyExit(held(), () => false)();
    expect(pending).toBeNull();
  });
});
