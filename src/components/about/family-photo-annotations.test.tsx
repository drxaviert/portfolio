import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAMILY_FACES } from "./family-faces";
import { strokesFor } from "./annotation-strokes";

vi.mock("./annotation-font", () => ({
  markerFont: { style: { fontFamily: "Marker" } },
}));

let reduced = false;

vi.mock("@/components/home/use-reduced-motion", () => ({
  useReducedMotion: () => reduced,
}));

import { FamilyPhotoAnnotations } from "./family-photo-annotations";

const group = (container: HTMLElement, id: string) => {
  const i = FAMILY_FACES.findIndex((f) => f.id === id);

  return container.querySelectorAll<SVGGElement>(
    ".family-annotations__group",
  )[i];
};

describe("FamilyPhotoAnnotations", () => {
  beforeEach(() => {
    reduced = false;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    delete document.documentElement.dataset.phaseSwitching;
  });

  it("gives every face a labelled button", () => {
    render(
      <FamilyPhotoAnnotations>
        <div />
      </FamilyPhotoAnnotations>,
    );
    expect(screen.getAllByRole("button")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Dat: me" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Dat’s wife: mah wife" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Dat’s son: mini me" }),
    ).toBeInTheDocument();
  });

  it("a tap toggles the annotation and a tap elsewhere clears it", () => {
    const { container } = render(
      <FamilyPhotoAnnotations>
        <div />
      </FamilyPhotoAnnotations>,
    );
    const dad = screen.getByRole("button", { name: "Dat: me" });

    expect(group(container, "dad").dataset.phase).toBe("idle");
    fireEvent.click(dad);
    expect(group(container, "dad").dataset.phase).toBe("drawing");
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(group(container, "dad").dataset.phase).toBe("holding");

    fireEvent.pointerDown(document.body);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(group(container, "dad").dataset.phase).toBe("idle");

    fireEvent.click(dad);
    fireEvent.click(dad);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(group(container, "dad").dataset.phase).toBe("idle");
  });

  it("holding keeps the loop alive and idle stops it", () => {
    const raf = vi.spyOn(globalThis, "requestAnimationFrame");
    const { container } = render(
      <FamilyPhotoAnnotations>
        <div />
      </FamilyPhotoAnnotations>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Dat: me" }));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const held = raf.mock.calls.length;

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(raf.mock.calls.length).toBeGreaterThan(held);

    fireEvent.pointerDown(document.body);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const idle = raf.mock.calls.length;

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(raf.mock.calls.length).toBe(idle);
    expect(group(container, "dad").dataset.phase).toBe("idle");
  });

  it("ignores a pointer-leave during a phase crossfade", () => {
    const { container } = render(
      <FamilyPhotoAnnotations>
        <div />
      </FamilyPhotoAnnotations>,
    );
    const dad = screen.getByRole("button", { name: "Dat: me" });

    fireEvent.pointerEnter(dad, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    document.documentElement.dataset.phaseSwitching = "click";
    fireEvent.pointerLeave(dad, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(group(container, "dad").dataset.phase).toBe("holding");
  });

  it("reduced motion shows it fully drawn, instantly, and removes it instantly", () => {
    reduced = true;
    const { container } = render(
      <FamilyPhotoAnnotations>
        <div />
      </FamilyPhotoAnnotations>,
    );
    const dad = screen.getByRole("button", { name: "Dat: me" });

    fireEvent.click(dad);
    expect(group(container, "dad").dataset.phase).toBe("holding");
    const shaft = group(container, "dad").querySelector("path")!;

    expect(shaft.getAttribute("stroke-dashoffset")).toBe("0");
    expect(shaft.getAttribute("d")).toBe(strokesFor(FAMILY_FACES[0]).shaft[0]);
    fireEvent.click(dad);
    expect(group(container, "dad").dataset.phase).toBe("idle");
  });
});

describe("strokesFor", () => {
  it("is deterministic and gives distinct variants", () => {
    const a = strokesFor(FAMILY_FACES[0]);
    const b = strokesFor(FAMILY_FACES[0]);

    expect(a).toEqual(b);
    expect(new Set(a.shaft).size).toBe(3);
  });
});
