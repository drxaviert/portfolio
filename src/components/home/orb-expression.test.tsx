import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GazeOrb } from "./gaze-orb";
import { ORB_EXPRESSIONS, OrbExpressiveContext } from "./orb-expression";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe("orb expressions", () => {
  it("leaves the shipped orb DOM alone without the expressive context", () => {
    const { container } = render(<GazeOrb expression="scared-wide" />);
    const orb = container.firstElementChild as HTMLElement;

    expect(orb.hasAttribute("data-expression")).toBe(false);
    expect(container.querySelector(".orb-pupil")).toBeNull();
    expect(container.querySelector(".orb-sweat")).toBeNull();
  });

  it("sets the expression and renders the face parts in the expressive context", () => {
    const { container } = render(
      <OrbExpressiveContext.Provider value>
        <GazeOrb size={144} expression="scared-dart" />
      </OrbExpressiveContext.Provider>,
    );
    const orb = container.firstElementChild as HTMLElement;

    expect(orb.dataset.expression).toBe("scared-dart");
    expect(orb.style.getPropertyValue("--orb-u")).toBe("4px");
    expect(container.querySelectorAll(".orb-pupil")).toHaveLength(2);
    expect(container.querySelectorAll(".orb-brow")).toHaveLength(2);
  });

  it("defines a pose block and a reduced-motion stop for every expression", () => {
    const css = readFileSync(join(__dirname, "orb-expression.css"), "utf8");

    for (const { id } of ORB_EXPRESSIONS) {
      expect(css).toContain(`.gaze-orb[data-expression="${id}"] {`);
    }
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none/);
  });
});
