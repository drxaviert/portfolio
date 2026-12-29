import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LightboxDemo } from "./lightbox-demo";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const roles = () =>
  [...document.querySelectorAll("dialog [data-switch-page]")].map((page) => [
    page.querySelector("text")?.textContent,
    page.getAttribute("data-turn"),
  ]);
const pass = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });

describe("the lightbox switch example", () => {
  it("steps with the arrow keys and the dots, round both ends", async () => {
    render(<LightboxDemo />);
    fireEvent.click(screen.getByRole("button", { name: /"Portrait"/ }));
    expect(roles()).toEqual([["Portrait", null]]);

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(roles()).toEqual([
      ["Portrait", "hold"],
      ["Square", "wait"],
    ]);
    await pass();
    expect(roles()).toEqual([["Square", null]]);

    fireEvent.keyDown(document, { key: "ArrowLeft" });
    await pass();
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    await pass();
    expect(roles()).toEqual([["Tall, the same size", null]]);
    expect(document.querySelector("[aria-live]")).toHaveTextContent("6 of 6");
  });

  it("takes Escape before the drawer, and gives the focus back", async () => {
    render(<LightboxDemo />);
    const opener = screen.getByRole("button", { name: /"Wide"/ });
    fireEvent.click(opener);

    expect(fireEvent.keyDown(document, { key: "Escape" })).toBe(false);
    await pass();
    expect(document.querySelector("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });
});
