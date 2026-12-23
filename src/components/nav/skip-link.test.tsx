import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useOverlayBehaviour } from "@/components/work/use-overlay-behaviour";
import { SkipLink } from "./skip-link";

const route = vi.hoisted(() => ({ path: "/work" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.path }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  route.path = "/work";
});

/** The layout's order: skip link, the overlay's panel, then the dock. */
function Page() {
  const panel = useRef<HTMLDivElement>(null);
  useOverlayBehaviour(panel, {
    lockScroll: false,
    lockHome: false,
    covered: false,
  });

  return (
    <>
      <SkipLink />
      <div ref={panel}>
        <h1 tabIndex={-1}>Work</h1>
        <a href="/a">first row</a>
        <a href="/b">last row</a>
      </div>
      <div data-nav-dock="">
        <a href="#home">Home</a>
        <a href="/about">About</a>
      </div>
    </>
  );
}

const tab = (shiftKey = false) =>
  fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey });
const link = (name: string) => screen.getByRole("link", { name });

/** jsdom lays nothing out, and the trap skips unrendered stops. */
function laidOut() {
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    {},
  ] as unknown as DOMRectList);
}

describe("SkipLink", () => {
  it("moves focus to the nav without changing the URL", () => {
    render(<Page />);
    const followed = fireEvent.click(link("Skip to navigation"));

    expect(followed).toBe(false);
    expect(link("Home")).toHaveFocus();
  });

  it("is the first stop from a landed heading and wraps from the nav", () => {
    laidOut();
    render(<Page />);
    screen.getByRole("heading").focus();
    tab();
    expect(link("Skip to navigation")).toHaveFocus();
    tab();
    expect(link("first row")).toHaveFocus();

    tab(true);
    expect(link("Skip to navigation")).toHaveFocus();
    tab(true);
    expect(link("About")).toHaveFocus();
    tab();
    expect(link("Skip to navigation")).toHaveFocus();
  });

  it("is not on the /dev prototypes", () => {
    route.path = "/dev/proto";
    render(<SkipLink />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
