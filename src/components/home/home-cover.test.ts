import { afterEach, describe, expect, it, vi } from "vitest";
import { guardHome, holdHomeCovered, isHomeCovered } from "./home-cover";

afterEach(() => {
  document.documentElement.removeAttribute("data-home-covered");
});

describe("home cover", () => {
  it("is covered while any holder holds it", () => {
    const a = holdHomeCovered();
    const b = holdHomeCovered();
    expect(isHomeCovered()).toBe(true);
    a();
    expect(isHomeCovered()).toBe(true);
    b();
    expect(isHomeCovered()).toBe(false);
  });

  it("drops a guarded call while covered and runs it once on uncover", () => {
    const handler = vi.fn();
    const guarded = guardHome(handler);

    guarded();
    expect(handler).toHaveBeenCalledTimes(1);

    const release = holdHomeCovered();
    guarded();
    guarded();
    expect(handler).toHaveBeenCalledTimes(1);

    release();
    expect(handler).toHaveBeenCalledTimes(2);
    guarded.dispose();
  });

  it("does not run a guard that was disposed", () => {
    const handler = vi.fn();
    const guarded = guardHome(handler);
    const release = holdHomeCovered();
    guarded();
    guarded.dispose();
    release();
    expect(handler).not.toHaveBeenCalled();
  });

  it("dispatches one resize on uncover only if the viewport changed", () => {
    const onResize = vi.fn();
    window.addEventListener("resize", onResize);
    let release = holdHomeCovered();
    release();
    expect(onResize).not.toHaveBeenCalled();

    release = holdHomeCovered();
    window.innerWidth += 40;
    release();
    expect(onResize).toHaveBeenCalledTimes(1);
    window.innerWidth -= 40;
    window.removeEventListener("resize", onResize);
  });
});
