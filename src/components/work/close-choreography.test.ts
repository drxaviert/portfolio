import { describe, expect, it } from "vitest";
import { CLOSE, closeCapMs, planClose, seedScrim } from "./close-choreography";

describe("planClose", () => {
  it("overlaps the flight with the content exit and lands on a dissolve", () => {
    const plan = planClose({ reduce: false, hasLayer: true, opening: false });

    expect(plan).toMatchObject({
      sequenced: true,
      leadMs: 100,
      dissolveMs: 110,
    });
    expect(plan.leadMs).toBeLessThan(CLOSE.contentMs);
  });

  it("a close during the open skips the content stage", () => {
    const plan = planClose({ reduce: false, hasLayer: true, opening: true });

    expect(plan.sequenced).toBe(true);
    expect(plan.leadMs).toBe(0);
  });

  it("reduced motion is never sequenced and never dissolves", () => {
    const plan = planClose({ reduce: true, hasLayer: true, opening: false });

    expect(plan.sequenced).toBe(false);
    expect(plan.dissolveMs).toBe(0);
  });

  it("caps a copy longer when it has a content stage", () => {
    const sequenced = planClose({
      reduce: false,
      hasLayer: true,
      opening: false,
    });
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
