import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileGate } from "./mobile-gate";

const { route } = vi.hoisted(() => ({
  route: { current: "/dev/example" },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => route.current,
}));

beforeEach(() => {
  route.current = "/dev/example";
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mobile gate", () => {
  it("stays out of the dev route", () => {
    render(<MobileGate />);

    expect(document.querySelector("[data-mobile-gate]")).toBeNull();
  });

  it("still gates the normal site", () => {
    route.current = "/about";
    render(<MobileGate />);

    expect(document.querySelector("[data-mobile-gate]")).not.toBeNull();
  });
});

describe("mobile gate phone-ready routes", () => {
  it("is absent on / and present on a gated route", () => {
    route.current = "/";
    const { unmount } = render(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).toBeNull();
    unmount();

    route.current = "/about";
    render(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).not.toBeNull();
  });

  it("reacts to client navigation in both directions", () => {
    route.current = "/about";
    const { rerender } = render(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).not.toBeNull();

    route.current = "/";
    rerender(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).toBeNull();

    route.current = "/work/x";
    rerender(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).not.toBeNull();
  });

  it("does not apply the desktop bypass on /", () => {
    window.sessionStorage.setItem("mobile-gate:desktop", "1");
    route.current = "/";
    render(<MobileGate />);
    expect(document.documentElement.hasAttribute("data-desktop-view")).toBe(
      false,
    );
    window.sessionStorage.clear();
  });
});

describe("mobile gate in production semantics", () => {
  it("serves / without the dev bypass and gates the rest", async () => {
    vi.stubEnv("NODE_ENV", "production");
    window.sessionStorage.clear();

    route.current = "/";
    const a = render(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).toBeNull();
    a.unmount();

    route.current = "/music";
    render(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).not.toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("mobile gate review switch (production)", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    document.documentElement.removeAttribute("data-gate-off");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    document.documentElement.removeAttribute("data-gate-off");
  });

  it("?gate=off ungates a gated route without touching the viewport", () => {
    const meta = document.createElement("meta");
    meta.name = "viewport";
    meta.content = "width=device-width, initial-scale=1";
    document.head.append(meta);
    window.history.replaceState(null, "", "/about?gate=off");
    route.current = "/about";

    render(<MobileGate />);

    expect(document.querySelector("[data-mobile-gate]")).toBeNull();
    expect(document.documentElement.hasAttribute("data-gate-off")).toBe(true);
    expect(document.documentElement.hasAttribute("data-desktop-view")).toBe(
      false,
    );
    expect(meta.content).toBe("width=device-width, initial-scale=1");
    meta.remove();
  });

  it("stays ungated across client navigation and a remount", () => {
    window.history.replaceState(null, "", "/about?gate=off");
    route.current = "/about";
    const { rerender, unmount } = render(<MobileGate />);

    window.history.replaceState(null, "", "/music");
    route.current = "/music";
    rerender(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).toBeNull();

    unmount();
    route.current = "/work/x";
    render(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).toBeNull();
  });

  it("?gate=on restores the gate and clears the marker", () => {
    window.sessionStorage.setItem("mobile-gate:review-off", "1");
    window.history.replaceState(null, "", "/about?gate=on");
    route.current = "/about";

    render(<MobileGate />);

    expect(document.querySelector("[data-mobile-gate]")).not.toBeNull();
    expect(document.documentElement.hasAttribute("data-gate-off")).toBe(false);
  });

  it("without the param the public rule holds, and /dev stays ungated", () => {
    route.current = "/about";
    const a = render(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).not.toBeNull();
    a.unmount();

    window.history.replaceState(null, "", "/dev/x?gate=on");
    route.current = "/dev/x";
    render(<MobileGate />);
    expect(document.querySelector("[data-mobile-gate]")).toBeNull();
  });
});

describe("mobile gate on a preview deployment", () => {
  it("is ungated on every route", () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "preview");
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/about");
    route.current = "/about";

    return import("./mobile-gate").then(({ MobileGate: Preview }) => {
      render(<Preview />);
      expect(document.querySelector("[data-mobile-gate]")).toBeNull();
      vi.unstubAllEnvs();
    });
  });
});
