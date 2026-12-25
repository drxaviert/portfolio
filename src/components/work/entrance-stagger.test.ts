import { describe, expect, it } from "vitest";
import { tagStagger } from "./entrance-stagger";

const el = () => document.createElement("div");

describe("tagStagger", () => {
  it("numbers beats in order; elements of one beat share a number", () => {
    const [a, b1, b2, c] = [el(), el(), el(), el()];

    expect(tagStagger([[a], [b1, b2], [c]], { prop: "--i" })).toBe(3);
    expect(
      ["--i"].map((p) =>
        [a, b1, b2, c].map((n) => n.style.getPropertyValue(p)),
      ),
    ).toEqual([["0", "1", "1", "2"]]);
  });

  it("starts counting at `from`, leaving earlier beats untagged", () => {
    const [a, b, c] = [el(), el(), el()];

    expect(
      tagStagger([[a], [b], [c]], { prop: "--i", attr: "e", from: 1 }),
    ).toBe(2);
    expect(a.hasAttribute("data-e")).toBe(false);
    expect(b.style.getPropertyValue("--i")).toBe("0");
    expect(c.style.getPropertyValue("--i")).toBe("1");
  });
});
