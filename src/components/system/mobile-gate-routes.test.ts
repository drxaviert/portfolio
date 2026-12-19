import { describe, expect, it } from "vitest";
import {
  GATE_DEFAULT_ON,
  GATE_DEV_ON_KEY,
  GATE_OFF_ATTR,
  GATE_REVIEW_KEY,
  PHONE_READY,
  gateApplies,
  gateInitScript,
  isPhoneReady,
  isRelaxedGate,
  resolveGate,
} from "./mobile-gate-routes";

describe("mobile gate route rule (applies only when the gate is on)", () => {
  it("lifts the gate on / only", () => {
    expect(PHONE_READY).toEqual(["/"]);
    expect(gateApplies("/")).toBe(false);
  });

  it("handles query, hash and trailing slash as pathname semantics", () => {
    expect(isPhoneReady("/?x=1")).toBe(true);
    expect(isPhoneReady("/#top")).toBe(true);
    expect(isPhoneReady("//")).toBe(true);
    expect(isPhoneReady("/about/")).toBe(false);
  });

  it("keeps every other route gated (exact match, not prefix)", () => {
    for (const path of [
      "/about",
      "/music",
      "/work",
      "/work/some-slug",
      "/contact",
    ]) {
      expect(gateApplies(path)).toBe(true);
    }
  });

  it("keeps /dev ungated, even when forced", () => {
    expect(gateApplies("/dev/example")).toBe(false);
    expect(gateApplies("/dev", true)).toBe(false);
  });

  it("forced (dev ?gate=on) puts the gate back on /", () => {
    expect(gateApplies("/", true)).toBe(true);
  });
});

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));

  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("gate environment rule", () => {
  it("is relaxed everywhere while the master switch is off", () => {
    expect(GATE_DEFAULT_ON).toBe(false);
    expect(isRelaxedGate("production", "production")).toBe(true);
    expect(isRelaxedGate("production", "")).toBe(true);
    expect(isRelaxedGate("production", undefined)).toBe(true);
    expect(isRelaxedGate("development", undefined)).toBe(true);
    expect(isRelaxedGate("production", "preview")).toBe(true);
  });

  it("with the switch on, relaxes dev and non-production deploys only", () => {
    expect(isRelaxedGate("development", undefined, true)).toBe(true);
    expect(isRelaxedGate("production", "preview", true)).toBe(true);
    expect(isRelaxedGate("production", "development", true)).toBe(true);
    expect(isRelaxedGate("production", "production", true)).toBe(false);
    expect(isRelaxedGate("production", "", true)).toBe(false);
    expect(isRelaxedGate("production", undefined, true)).toBe(false);
  });
});

describe("gate review switch (production, switch on)", () => {
  const run = (param: string | null, store = memoryStore()) =>
    resolveGate(false, param, store, GATE_DEV_ON_KEY, GATE_REVIEW_KEY);

  it("does nothing without the param", () => {
    const store = memoryStore();
    expect(run(null, store)).toBe("default");
    expect(store.getItem(GATE_REVIEW_KEY)).toBeNull();
  });

  it("?gate=off sets the flag and ungates; it persists without the param", () => {
    const store = memoryStore();
    expect(run("off", store)).toBe("off");
    expect(store.getItem(GATE_REVIEW_KEY)).toBe("1");
    expect(run(null, store)).toBe("off");
  });

  it("?gate=on clears the flag", () => {
    const store = memoryStore({ [GATE_REVIEW_KEY]: "1" });
    expect(run("on", store)).toBe("default");
    expect(store.getItem(GATE_REVIEW_KEY)).toBeNull();
    expect(run(null, store)).toBe("default");
  });

  it("ignores other values and the dev flag", () => {
    expect(run("maybe")).toBe("default");
    expect(run(null, memoryStore({ [GATE_DEV_ON_KEY]: "1" }))).toBe("default");
  });

  it("survives blocked storage with the param alone", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(run("off", blocked)).toBe("off");
    expect(run(null, blocked)).toBe("default");
  });
});

describe("gate switch (default: production, dev, preview)", () => {
  const run = (param: string | null, store = memoryStore()) =>
    resolveGate(true, param, store, GATE_DEV_ON_KEY, GATE_REVIEW_KEY);

  it("is off by default; ?gate=on forces it back for the tab; off clears", () => {
    const store = memoryStore();
    expect(run(null, store)).toBe("off");
    expect(run("on", store)).toBe("on");
    expect(run(null, store)).toBe("on");
    expect(run("off", store)).toBe("off");
    expect(run(null, store)).toBe("off");
  });
});

describe("pre-paint script", () => {
  function runScript(relaxed: boolean, search: string, stored: object = {}) {
    const store = memoryStore(stored as Record<string, string>);
    const attrs: string[] = [];
    const fn = new Function(
      "window",
      "document",
      "URLSearchParams",
      gateInitScript(relaxed),
    );
    fn(
      { location: { search }, sessionStorage: store },
      { documentElement: { setAttribute: (n: string) => attrs.push(n) } },
      URLSearchParams,
    );

    return { attrs, store };
  }

  it("marks <html> from the same rule the component uses", () => {
    expect(runScript(false, "").attrs).toEqual([]);
    expect(runScript(false, "?gate=off")).toMatchObject({
      attrs: [GATE_OFF_ATTR],
    });
    expect(runScript(false, "", { [GATE_REVIEW_KEY]: "1" }).attrs).toEqual([
      GATE_OFF_ATTR,
    ]);
    expect(
      runScript(false, "?gate=on", { [GATE_REVIEW_KEY]: "1" }).attrs,
    ).toEqual([]);
    expect(
      runScript(isRelaxedGate("production", "production"), "").attrs,
    ).toEqual([GATE_OFF_ATTR]);
    expect(runScript(true, "").attrs).toEqual([GATE_OFF_ATTR]);
    expect(runScript(true, "?gate=on").attrs).toEqual([]);
  });
});
