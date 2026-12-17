import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GazeOrb } from "./gaze-orb";
import {
  CALM_SPEED,
  createPhaseDriver,
  ORB_EXIT_MS,
  ORB_EXPRESSIONS,
  ORB_PHASE_MAPS,
  OrbExpressiveContext,
  setOrbExpression,
  WAKE_SPEED,
} from "./orb-expression";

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

  it("maps phases to expressions and hands the pull to the flight with no neutral between", () => {
    const drive = createPhaseDriver(ORB_PHASE_MAPS.combo);
    const seen = [
      drive("idle", 0),
      drive("press", 0),
      drive("drag", 0),
      drive("drag", 0),
      // Release: the host's speed attribute is still stale (0) on the first frames.
      drive("flight", 0),
      drive("flight", 0),
      drive("flight", 900),
      drive("flight", 300),
    ];

    expect(seen).toEqual([
      undefined,
      undefined,
      "scared-cower",
      "scared-cower",
      "scared-wince",
      "scared-wince",
      "scared-wince",
      "scared-wince",
    ]);
  });

  it("relaxes a slow roll, re-scares on a bounce, and is neutral at rest", () => {
    const drive = createPhaseDriver(ORB_PHASE_MAPS.combo);

    drive("flight", 800);
    expect(drive("flight", CALM_SPEED - 1)).toBeUndefined();
    expect(drive("flight", WAKE_SPEED - 1)).toBeUndefined();
    expect(drive("flight", WAKE_SPEED)).toBe("scared-wince");
    expect(drive("rest", 0)).toBeUndefined();
    expect(drive("return", 0)).toBeUndefined();
  });

  it("keeps the loop attribute through the exit so its amplitude can ease out", () => {
    vi.useFakeTimers();
    const orb = document.createElement("div");

    setOrbExpression(orb, "scared-wince");
    setOrbExpression(orb, undefined);
    expect(orb.dataset.expression).toBeUndefined();
    expect(orb.dataset.loop).toBe("scared-wince");

    vi.advanceTimersByTime(ORB_EXIT_MS + 1);
    expect(orb.dataset.loop).toBeUndefined();

    // Re-entering during an exit cancels the pending drop.
    setOrbExpression(orb, "scared-cower");
    setOrbExpression(orb, undefined);
    setOrbExpression(orb, "scared-wince");
    vi.advanceTimersByTime(ORB_EXIT_MS + 1);
    expect(orb.dataset.loop).toBe("scared-wince");
    vi.useRealTimers();
  });

  it("defines a pose block and a reduced-motion stop for every expression", () => {
    const css = readFileSync(join(__dirname, "orb-expression.css"), "utf8");

    for (const { id } of ORB_EXPRESSIONS) {
      expect(css).toContain(`.gaze-orb[data-expression="${id}"] {`);
    }
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none/);
  });
});
