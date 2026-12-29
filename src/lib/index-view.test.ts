import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getIndexLayout,
  getIndexView,
  setIndexView,
  subscribeIndexView,
} from "./index-view";
import { INDEX_VIEW_KEY, INDEX_VIEW_SCRIPT } from "./index-view-script";

const root = document.documentElement;
const boot = () => new Function(INDEX_VIEW_SCRIPT)();
const reset = () => {
  window.localStorage.clear();
  delete root.dataset.indexView;
  delete root.dataset.indexLayout;
};

beforeEach(reset);
afterEach(() => {
  vi.unstubAllGlobals();
  reset();
});

describe("the boot script", () => {
  it.each([
    [null, "list"],
    ["grid", "grid"],
    ["list", "list"],
    ["tiles", "list"],
  ])("%s in storage lays the page out as %s", (stored, view) => {
    if (stored) window.localStorage.setItem(INDEX_VIEW_KEY, stored);
    boot();
    expect(getIndexView()).toBe(view);
    expect(getIndexLayout()).toBe(view);
  });

  it("falls back to the list when storage is blocked", () => {
    vi.stubGlobal("window", {
      get localStorage() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    expect(boot).not.toThrow();
    expect(root.dataset.indexView).toBe("list");
  });
});

describe("the choice", () => {
  it("is remembered and told to every page that asks, once per change", () => {
    const heard = vi.fn();
    const stop = subscribeIndexView(heard);
    setIndexView("grid");
    setIndexView("grid");
    expect(heard).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(INDEX_VIEW_KEY)).toBe("grid");
    // The layout follows when the view change swaps it.
    expect(getIndexLayout()).toBe("list");
    stop();
    setIndexView("list");
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("lasts for the visit when it cannot be stored", () => {
    const set = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("full", "QuotaExceededError");
      });
    setIndexView("grid");
    expect(getIndexView()).toBe("grid");
    set.mockRestore();
  });
});
