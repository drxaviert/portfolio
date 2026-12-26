import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PositionDots } from "./position-dots";

const shown = () =>
  [...document.querySelectorAll<HTMLElement>(".position-dot")].filter(
    (dot) => dot.dataset.look !== "out",
  );
const looks = () => shown().map((dot) => dot.dataset.look);
const slide = () =>
  document.querySelector<HTMLElement>(".position-dots-row")!.style.transform;
const button = (name: string) => screen.getByRole("button", { name });

describe("PositionDots", () => {
  it("draws nothing for a single piece", () => {
    const { container } = render(
      <PositionDots count={1} index={0} onStep={() => {}} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("shows one dot a piece, and seven at most", () => {
    const { rerender } = render(
      <PositionDots count={3} index={1} onStep={() => {}} />,
    );
    expect(looks()).toEqual(["full", "on", "full"]);

    rerender(<PositionDots count={26} index={12} onStep={() => {}} />);
    expect(looks()).toEqual([
      "edge",
      "near",
      "full",
      "on",
      "full",
      "near",
      "edge",
    ]);
  });

  it("slides a step by keeping its dots, so the move can be caught", () => {
    const { rerender } = render(
      <PositionDots count={26} index={12} onStep={() => {}} />,
    );
    const lit = document.querySelector('[data-look="on"]');
    const next = lit?.nextElementSibling;
    const before = slide();

    rerender(<PositionDots count={26} index={13} onStep={() => {}} />);

    expect(slide()).not.toBe(before);
    expect(lit).toHaveAttribute("data-look", "full");
    expect(next).toHaveAttribute("data-look", "on");
    expect(next?.isConnected).toBe(true);
  });

  it("wraps in place: the row holds still and the light changes ends", () => {
    const { rerender } = render(
      <PositionDots count={26} index={25} onStep={() => {}} />,
    );
    const before = slide();
    const dots = shown();

    rerender(<PositionDots count={26} index={0} onStep={() => {}} />);

    expect(slide()).toBe(before);
    expect(shown()).toEqual(dots);
    expect(looks()).toEqual([
      "on",
      "full",
      "full",
      "full",
      "full",
      "near",
      "edge",
    ]);
  });

  it("steps back on the left of the current dot and forward on the right", () => {
    const onStep = vi.fn();
    render(<PositionDots count={5} index={1} onStep={onStep} />);

    fireEvent.click(button("Previous"));
    fireEvent.click(button("Next"));

    expect(onStep.mock.calls).toEqual([[-1], [1]]);
    // One dot lies left of the current one, three right of it.
    expect(button("Previous").style.getPropertyValue("--pd-reach")).toBe("1");
    expect(button("Next").style.getPropertyValue("--pd-reach")).toBe("3");
  });

  it("keeps every press on the row from its host", () => {
    const onHost = vi.fn();
    const onStep = vi.fn();
    render(
      <div onClick={onHost}>
        <PositionDots count={5} index={1} onStep={onStep} />
      </div>,
    );

    // The current dot's own place lies between the buttons.
    fireEvent.click(document.querySelector(".position-dots")!);
    fireEvent.click(button("Next"));

    expect(onHost).not.toHaveBeenCalled();
    expect(onStep).toHaveBeenCalledTimes(1);
  });

  it("adds no tab stop and nothing a screen reader reads as a position", () => {
    render(<PositionDots count={5} index={1} onStep={() => {}} />);

    for (const name of ["Previous", "Next"]) {
      expect(button(name)).toHaveAttribute("tabindex", "-1");
    }
    expect(document.querySelector(".position-dots-row")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(document.querySelector("[aria-live]")).toBeNull();
  });

  it("keeps each dot on a layer of its own, so a step never makes one", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/ui/position-dots.css"),
      "utf8",
    );
    const dot = css.match(/\n\.position-dot \{[^}]*\}/)![0];
    // Made at the start of a step, a layer can be on a phone's screen before it
    // is drawn: the row blinked out for the length of the step.
    expect(dot).toMatch(/will-change: transform, opacity;/);
  });
});
