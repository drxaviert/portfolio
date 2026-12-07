import { afterEach, describe, expect, it } from "vitest";
import { CLOSE, closeCapMs, planClose, seedScrim } from "./close-choreography";
import { closeVariant } from "./close-variant";

afterEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/");
});

describe("closeVariant", () => {
  it("defaults to the shipped close", () => {
    expect(closeVariant()).toBe("old");
  });

  it("latches ?close=new for the session, past the query", () => {
    window.history.replaceState({}, "", "/?close=new");
    expect(closeVariant()).toBe("new");

    window.history.replaceState({}, "", "/work");
    expect(closeVariant()).toBe("new");

    window.history.replaceState({}, "", "/work?close=old");
    expect(closeVariant()).toBe("old");
  });
});

describe("planClose", () => {
  it("old: content out fully, then the flight, then the cut", () => {
    const plan = planClose({ reduce: false, hasLayer: true, opening: false });

    expect(plan).toMatchObject({
      variant: "old",
      sequenced: true,
      leadMs: CLOSE.variants.old.leadMs,
      dissolveMs: 0,
    });
  });

  it("new: the flight overlaps the content exit and lands on a dissolve", () => {
    window.history.replaceState({}, "", "/?close=new");
    const plan = planClose({ reduce: false, hasLayer: true, opening: false });

    expect(plan.leadMs).toBe(100);
    expect(plan.dissolveMs).toBe(110);
    expect(plan.leadMs).toBeLessThan(CLOSE.contentMs);
  });

  it("a close during the open skips the content stage whatever the variant", () => {
    for (const variant of ["old", "new"]) {
      window.history.replaceState({}, "", `/?close=${variant}`);
      const plan = planClose({ reduce: false, hasLayer: true, opening: true });

      expect(plan.sequenced).toBe(true);
      expect(plan.leadMs).toBe(0);
    }
  });

  it("reduced motion is never sequenced and never dissolves", () => {
    window.history.replaceState({}, "", "/?close=new");
    const plan = planClose({ reduce: true, hasLayer: true, opening: false });

    expect(plan.sequenced).toBe(false);
    expect(plan.dissolveMs).toBe(0);
  });

  it("caps a copy longer when it has a content stage", () => {
    const sequenced = planClose({ reduce: false, hasLayer: true, opening: false });
    const opening = planClose({ reduce: false, hasLayer: true, opening: true });

    expect(closeCapMs(sequenced)).toBeGreaterThan(closeCapMs(opening));
  });
});

describe("seedScrim", () => {
  it("copies the live scrim opacity onto the closing layer", () => {
    const layer = document.createElement("div");
    const backdrop = document.createElement("div");
    backdrop.className = "wd-expand-backdrop";
    backdrop.style.opacity = "0.65";
    layer.append(backdrop);
    document.body.append(layer);

    seedScrim(layer, layer);

    expect(layer.style.getPropertyValue("--wd-scrim-from")).toBe("0.65");
    layer.remove();
  });
});
