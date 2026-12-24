import { describe, expect, it } from "vitest";
import { tagStagger } from "./entrance-stagger";

function el(display = "block"): HTMLElement {
  const node = document.createElement("div");

  node.style.display = display;
  document.body.appendChild(node);

  return node;
}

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

  it("skips hidden beats so they leave no gap", () => {
    const [a, hidden, c] = [el(), el("none"), el()];

    tagStagger([[a], [hidden], [c]], { prop: "--i", skipHidden: true });

    expect(a.style.getPropertyValue("--i")).toBe("0");
    expect(hidden.style.getPropertyValue("--i")).toBe("");
    expect(c.style.getPropertyValue("--i")).toBe("1");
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
