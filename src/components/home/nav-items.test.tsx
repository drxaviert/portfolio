import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NAV_LABEL_EM, NavItems } from "./nav-items";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
});

const HOW =
  'Measure it in the browser: render the label at `font: 500 1000px "Work Sans"`, ' +
  "divide its width by 1000, and add it to NAV_LABEL_EM in nav-items.tsx.";

function renderedLabels(): { item: HTMLElement; label: string }[] {
  const { container } = render(<NavItems />);

  return [...container.querySelectorAll<HTMLElement>(".nav-item")].map(
    (item) => ({ item, label: item.getAttribute("aria-label") ?? "" }),
  );
}

describe("nav label reserved widths", () => {
  it("reserves a Work Sans width for every rendered label", () => {
    const labels = renderedLabels();

    expect(labels.length).toBeGreaterThan(0);

    for (const { item, label } of labels) {
      const em = NAV_LABEL_EM[label];

      expect(
        em,
        `Nav label "${label}" has no reserved width, so it would shift when Work Sans loads. ${HOW}`,
      ).toBeDefined();
      // jsdom rounds the serialised number, so compare it, not the string.
      const written = /^calc\(([\d.]+)em \+ 1rem\)$/.exec(item.style.width);

      expect(written, `Unexpected width "${item.style.width}"`).not.toBeNull();
      expect(Number(written?.[1])).toBeCloseTo(em ?? 0, 4);
    }
  });

  it("has no stale entries for labels that are gone", () => {
    const rendered = new Set(renderedLabels().map(({ label }) => label));

    for (const label of Object.keys(NAV_LABEL_EM)) {
      expect(
        rendered.has(label),
        `NAV_LABEL_EM has "${label}" but no nav item renders it. Remove or rename the entry.`,
      ).toBe(true);
    }
  });
});
