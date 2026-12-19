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

const gate = () => document.querySelector("[data-mobile-gate]");

function reset() {
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  document.documentElement.removeAttribute("data-gate-off");
  document.documentElement.removeAttribute("data-desktop-view");
}

describe("mobile gate (default: off for everyone)", () => {
  beforeEach(reset);
  afterEach(() => {
    vi.unstubAllEnvs();
    reset();
  });

  it("is absent on every route in production, including /dev", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "production");

    for (const path of ["/", "/about", "/work/x", "/music", "/dev/example"]) {
      route.current = path;
      const { unmount } = render(<MobileGate />);
      expect(gate()).toBeNull();
      unmount();
    }
  });

  it("does not run its side effects (desktop bypass, viewport meta)", () => {
    vi.stubEnv("NODE_ENV", "production");
    window.sessionStorage.setItem("mobile-gate:desktop", "1");
    const meta = document.createElement("meta");
    meta.name = "viewport";
    meta.content = "width=device-width, initial-scale=1";
    document.head.append(meta);
    route.current = "/about";

    render(<MobileGate />);

    expect(document.documentElement.hasAttribute("data-desktop-view")).toBe(
      false,
    );
    expect(meta.content).toBe("width=device-width, initial-scale=1");
    expect(document.documentElement.hasAttribute("data-gate-off")).toBe(true);
    meta.remove();
  });

  it("?gate=on forces it back for the tab (even in production); ?gate=off clears", () => {
    vi.stubEnv("NODE_ENV", "production");
    window.history.replaceState(null, "", "/about?gate=on");
    route.current = "/about";
    const a = render(<MobileGate />);
    expect(gate()).not.toBeNull();
    expect(document.documentElement.hasAttribute("data-gate-off")).toBe(false);
    a.unmount();

    window.history.replaceState(null, "", "/work/x");
    route.current = "/work/x";
    const b = render(<MobileGate />);
    expect(gate()).not.toBeNull();
    b.unmount();

    window.history.replaceState(null, "", "/work/x?gate=off");
    render(<MobileGate />);
    expect(gate()).toBeNull();
    expect(document.documentElement.hasAttribute("data-gate-off")).toBe(true);
  });

  it("?gate=on never covers /dev", () => {
    window.history.replaceState(null, "", "/dev/x?gate=on");
    route.current = "/dev/x";
    render(<MobileGate />);
    expect(gate()).toBeNull();
  });

  it("is ungated on a preview deployment too", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "preview");
    route.current = "/about";
    render(<MobileGate />);
    expect(gate()).toBeNull();
  });
});

describe("mobile gate re-enabled (GATE_DEFAULT_ON = true)", () => {
  async function load() {
    vi.resetModules();
    vi.doMock("./mobile-gate-routes", async (importOriginal) => {
      const orig =
        await importOriginal<typeof import("./mobile-gate-routes")>();

      return {
        ...orig,
        isRelaxedGate: (n: string | undefined, v: string | undefined) =>
          orig.isRelaxedGate(n, v, true),
      };
    });

    return (await import("./mobile-gate")).MobileGate;
  }

  beforeEach(() => {
    reset();
    vi.stubEnv("NODE_ENV", "production");
  });
  afterEach(() => {
    vi.doUnmock("./mobile-gate-routes");
    vi.unstubAllEnvs();
    reset();
  });

  it("gates every route but / and /dev, and ?gate=off ungates", async () => {
    const Gate = await load();

    for (const [path, expected] of [
      ["/", false],
      ["/about", true],
      ["/work/x", true],
      ["/dev/x", false],
    ] as const) {
      route.current = path;
      const { unmount } = render(<Gate />);
      expect(gate() !== null).toBe(expected);
      unmount();
    }

    window.history.replaceState(null, "", "/about?gate=off");
    route.current = "/about";
    render(<Gate />);
    expect(gate()).toBeNull();
  });
});
